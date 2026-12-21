// api/admin.js — Backoffice de PochaccaShop (Vercel Serverless Function, ESM)
// Todas las peticiones son POST con JSON { action, ...datos } y el header x-admin-password.
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { enviarCorreo, plantillaPagoConfirmado, correoDeUsuario, normalizarCorreo } from "./_correo.js";

const BUCKET = "productos-fotos";
const ESTADOS = ["pendiente", "pagado", "enviado", "entregado", "cancelado"];
// Columna de `productos` que apunta a la tabla `categorias` (la tienda lee categorias(nombre, slug)).
const COL_CATEGORIA = "categoria_id";
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB por imagen ya decodificada
const MAX_FOTOS = 10;
const LOTE = 100; // ids por consulta .in() para no exceder el largo de la URL
const BUCKET_RESENAS = "resenas-fotos";
const TIPOS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const SELECT_PRODUCTO = "*, categorias(nombre, slug)";
const UUID_VAR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fallo = (status, mensaje) => Object.assign(new Error(mensaje), { status });
const datos = ({ data, error }) => {
  if (error) throw Object.assign(new Error(error.message || "Error de base de datos"), { status: 500, code: error.code });
  return data;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (s) => createHash("sha256").update(String(s)).digest();
const iguales = (a, b) => timingSafeEqual(hash(a), hash(b));
const num = (v) => Number(String(v ?? "").replace(/[$,\s]/g, "")) || 0;
const lotes = (arr, n) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};
const slug = (t) =>
  String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "otros";
const idValido = (id) => (typeof id === "string" && id.trim()) || typeof id === "number";

function salidaProducto(f) {
  const { categorias, ...resto } = f;
  const cat = Array.isArray(categorias) ? categorias[0] : categorias;
  return { ...resto, categoria: cat?.nombre || "" };
}

// Deja solo filas completas; devuelve null si no queda ninguna
function limpiarCaracteristicas(lista) {
  const txt = (v) => String(v ?? "").trim();
  const secciones = (Array.isArray(lista) ? lista : [])
    .map((s) => ({
      titulo: txt(s?.titulo) || "General",
      items: (Array.isArray(s?.items) ? s.items : [])
        .map((i) => ({ nombre: txt(i?.nombre), valor: txt(i?.valor) }))
        .filter((i) => i.nombre && i.valor),
    }))
    .filter((s) => s.items.length);
  return secciones.length ? secciones : null;
}

// Ruta dentro del bucket a partir de una URL pública (o de una ruta ya relativa). null si es externa.
function rutaResena(u) {
  const s = String(u || "").trim();
  const marca = `/${BUCKET_RESENAS}/`;
  if (s.includes(marca)) return decodeURIComponent(s.split(marca)[1].split("?")[0]);
  return s && !/^[a-z]+:/i.test(s) ? s.replace(/^\/+/, "") : null;
}

async function resolverCategoria(sb, nombre) {
  const limpio = String(nombre || "").replace(/\s+/g, " ").trim();
  if (!limpio) throw fallo(400, "La categoría es obligatoria.");
  const todas = datos(await sb.from("categorias").select("id, nombre"));
  const clave = limpio.toLowerCase();
  const existente = todas.find((c) => String(c.nombre).trim().toLowerCase() === clave);
  if (existente) return existente.id;
  const nueva = datos(await sb.from("categorias").insert({ nombre: limpio, slug: slug(limpio) }).select("id").single());
  return nueva.id;
}

/**
 * Correo de "Pago confirmado" al cliente. Best effort: NUNCA lanza.
 * Si falta correo, partidas o falla Resend, solo se registra en consola; el estado y el stock ya quedaron guardados.
 * Devuelve { enviado, motivo? } (informativo; el panel puede ignorarlo).
 */
async function enviarCorreoPagoConfirmado(sb, pedido) {
  try {
    const folio = String(pedido.folio ?? pedido.id);

    // 1) Destinatario: correo guardado en el pedido (si la tabla lo tiene) o, en su defecto, el de la cuenta del cliente.
    let destino = null;
    for (const campo of ["correo", "email", "cliente_email", "cliente_correo"]) {
      destino = normalizarCorreo(pedido[campo]);
      if (destino) break;
    }
    if (!destino && pedido.user_id) destino = await correoDeUsuario(sb, pedido.user_id);
    if (!destino) {
      console.error(`[admin] pedido ${folio}: sin correo válido, no se envió confirmación de pago`);
      return { enviado: false, motivo: "sin_correo" };
    }

    // 2) Partidas reales del pedido + nombres de producto
    const filas = datos(await sb.from("pedido_items").select("producto_id, cantidad, precio_unitario").eq("pedido_id", pedido.id)) || [];
    if (!filas.length) {
      console.error(`[admin] pedido ${folio}: sin partidas en pedido_items, no se envió confirmación de pago`);
      return { enviado: false, motivo: "sin_partidas" };
    }
    const prodIds = [...new Set(filas.map((i) => i.producto_id).filter(Boolean))];
    const nombres = {};
    for (const lote of lotes(prodIds, LOTE)) {
      for (const p of datos(await sb.from("productos").select("id, nombre").in("id", lote)) || []) nombres[p.id] = p.nombre;
    }
    const items = filas.map((i) => ({
      nombre: nombres[i.producto_id] || "Producto",
      cantidad: Number(i.cantidad) || 0,
      precio_unitario: Number(i.precio_unitario) || 0,
    }));

    // 3) Importes: subtotal de las partidas; total/envío del pedido si existen, si no se derivan
    const subtotal = items.reduce((s, i) => s + i.precio_unitario * i.cantidad, 0);
    const totalPedido = pedido.total != null ? num(pedido.total) : 0;
    // Acota el subtotal al total del pedido para que redondeos nunca produzcan un envío negativo o un desglose que no cuadre
    const subtotalAcotado = totalPedido > 0 ? Math.min(subtotal, totalPedido) : subtotal;
    const envio = pedido.envio != null ? Math.max(0, num(pedido.envio)) : totalPedido > 0 ? Math.max(0, totalPedido - subtotalAcotado) : 0;
    const total = totalPedido > 0 ? totalPedido : subtotalAcotado + envio;

    const nombre = pedido.nombre ?? pedido.cliente_nombre ?? "";
    const { subject, html, text } = plantillaPagoConfirmado({ folio, nombre, items, subtotal: subtotalAcotado, envio, total });

    // 4) Envío con await (Vercel congela la función al responder) e idempotencia por folio
    const r = await enviarCorreo({ to: destino, subject, html, text, idempotencyKey: `pago-${folio}` });
    if (!r.ok) {
      console.error(`[admin] pedido ${folio}: no se pudo enviar la confirmación de pago: ${r.error}`);
      return { enviado: false, motivo: "fallo_envio" };
    }
    return { enviado: true };
  } catch (e) {
    console.error("[admin] error preparando el correo de pago confirmado", e?.message ?? e);
    return { enviado: false, motivo: "error" };
  }
}

const acciones = {
  // Sirve para validar la contraseña desde la pantalla de login
  async login() {
    return {};
  },

  async listar_pedidos(sb) {
    const pedidos = datos(await sb.from("pedidos").select("*").order("created_at", { ascending: false }).limit(200)) || [];
    const ids = pedidos.map((p) => p.id);
    let items = [];
    for (const lote of lotes(ids, LOTE)) {
      items = items.concat(datos(await sb.from("pedido_items").select("*").in("pedido_id", lote)) || []);
    }
    const prodIds = [...new Set(items.map((i) => i.producto_id).filter(Boolean))];
    const nombres = {};
    for (const lote of lotes(prodIds, LOTE)) {
      for (const p of datos(await sb.from("productos").select("id, nombre").in("id", lote)) || []) nombres[p.id] = p.nombre;
    }
    return {
      pedidos: pedidos.map((p) => ({
        ...p,
        items: items
          .filter((i) => i.pedido_id === p.id)
          .map((i) => ({
            producto_id: i.producto_id,
            variante_id: i.variante_id || null,
            variante_nombre: i.variante_nombre || null,
            nombre: nombres[i.producto_id] || "(producto eliminado)",
            cantidad: Number(i.cantidad) || 0,
            precio_unitario: Number(i.precio_unitario) || 0,
          })),
      })),
    };
  },

  async cambiar_estado(sb, b) {
    if (!idValido(b.id)) throw fallo(400, "Falta el id del pedido.");
    if (!ESTADOS.includes(b.estado)) throw fallo(400, "Estado no válido.");
    const actual = datos(await sb.from("pedidos").select("id, estado").eq("id", b.id).maybeSingle());
    if (!actual) throw fallo(404, "Pedido no encontrado.");
    if (actual.estado === b.estado) return { pedido: actual, stock_descontado: false, ajustes: [] };

    // El filtro .eq("estado", actual.estado) evita descontar dos veces si se hace doble clic
    const pedido = datos(
      await sb.from("pedidos").update({ estado: b.estado }).eq("id", b.id).eq("estado", actual.estado).select("*").maybeSingle()
    );
    if (!pedido) throw fallo(409, "El pedido cambió mientras lo editabas. Recarga la lista.");

    const ajustes = [];
    if (actual.estado === "pendiente" && b.estado === "pagado") {
      const items = datos(await sb.from("pedido_items").select("producto_id, variante_id, cantidad").eq("pedido_id", b.id)) || [];
      const porVariante = new Map();
      const porProducto = new Map();
      for (const i of items) {
        if (!i.producto_id) continue;
        const cant = Number(i.cantidad) || 0;
        if (i.variante_id) {
          porVariante.set(i.variante_id, (porVariante.get(i.variante_id) || 0) + cant);
        } else {
          porProducto.set(i.producto_id, (porProducto.get(i.producto_id) || 0) + cant);
        }
      }
      for (const [varianteId, cantidad] of porVariante) {
        const varRow = datos(await sb.from("producto_variantes").select("id, producto_id, stock").eq("id", varianteId).maybeSingle());
        if (!varRow) continue;
        const antes = Math.max(0, Math.floor(num(varRow.stock)));
        const despues = Math.max(0, antes - cantidad);
        datos(await sb.from("producto_variantes").update({ stock: despues }).eq("id", varianteId));
        ajustes.push({ producto_id: varRow.producto_id, variante_id: varianteId, antes, despues });
      }
      for (const [productoId, cantidad] of porProducto) {
        const prod = datos(await sb.from("productos").select("id, stock").eq("id", productoId).maybeSingle());
        if (!prod) continue;
        const antes = Math.max(0, Math.floor(num(prod.stock)));
        const despues = Math.max(0, antes - cantidad);
        datos(await sb.from("productos").update({ stock: despues }).eq("id", productoId));
        ajustes.push({ producto_id: productoId, antes, despues });
      }
    }

    // Correo de pago confirmado: solo si este request fue el que realmente cambió el estado a "pagado"
    // (el update condicionado de arriba garantiza que un doble clic no llegue hasta aquí dos veces).
    let correo = { enviado: false, motivo: "no_aplica" };
    if (b.estado === "pagado" && actual.estado !== "pagado") {
      correo = await enviarCorreoPagoConfirmado(sb, pedido);
    }

    return { pedido, stock_descontado: ajustes.length > 0, ajustes, correo };
  },

  async listar_productos(sb) {
    const filas = datos(await sb.from("productos").select(SELECT_PRODUCTO).order("created_at", { ascending: false })) || [];
    const categorias = datos(await sb.from("categorias").select("nombre").order("nombre", { ascending: true })) || [];
    const ids = filas.map((f) => f.id).filter(Boolean);
    const variantesMap = new Map();
    for (const lote of lotes(ids, LOTE)) {
      const { data: vars, error: errVar } = await sb
        .from("producto_variantes")
        .select("*")
        .in("producto_id", lote)
        .order("created_at", { ascending: true });
      if (!errVar && Array.isArray(vars)) {
        for (const v of vars) {
          const arr = variantesMap.get(String(v.producto_id)) || [];
          arr.push(v);
          variantesMap.set(String(v.producto_id), arr);
        }
      }
    }
    return {
      productos: filas.map((f) => ({ ...salidaProducto(f), variantes: variantesMap.get(String(f.id)) || [] })),
      categorias: categorias.map((c) => c.nombre),
    };
  },

  async guardar_variante(sb, b) {
    const v = b.variante || {};
    const producto_id = String(v.producto_id || "").trim();
    if (!UUID_VAR.test(producto_id)) throw fallo(400, "Falta el id del producto.");
    const nombre = String(v.nombre || "").replace(/\s+/g, " ").trim();
    if (!nombre) throw fallo(400, "El nombre de la variante es obligatorio.");
    const precioRaw = v.precio;
    const precio = precioRaw === "" || precioRaw === null || precioRaw === undefined ? null : num(precioRaw);
    if (precio !== null && !(precio > 0)) throw fallo(400, "El precio de la variante debe ser mayor a 0 o vacío.");
    const stock = Math.max(0, Math.floor(num(v.stock)));
    const imagen_url = v.imagen_url ? String(v.imagen_url).trim() : null;
    const activo = v.activo !== false;

    const fila = { producto_id, nombre, precio, stock, imagen_url, activo };
    const q = v.id && UUID_VAR.test(String(v.id))
      ? sb.from("producto_variantes").update(fila).eq("id", v.id)
      : sb.from("producto_variantes").insert(fila);
    const variante = datos(await q.select("*").single());
    return { variante };
  },

  async eliminar_variante(sb, b) {
    if (!b.id || !UUID_VAR.test(String(b.id))) throw fallo(400, "Falta el id de la variante.");
    const { error } = await sb.from("producto_variantes").delete().eq("id", b.id);
    if (error) {
      if (error.code === "23503") {
        const variante = datos(await sb.from("producto_variantes").update({ activo: false }).eq("id", b.id).select("*").single());
        return { desactivada: true, variante };
      }
      throw fallo(500, error.message);
    }
    return { eliminada: true };
  },

  async guardar_producto(sb, b) {
    const p = b.producto || {};
    const nombre = String(p.nombre || "").replace(/\s+/g, " ").trim();
    if (nombre.length < 2) throw fallo(400, "El nombre es obligatorio.");
    const precio = num(p.precio);
    if (!(precio > 0)) throw fallo(400, "El precio debe ser mayor a 0.");
    const anterior = num(p.precio_anterior);
    const imagenes = (Array.isArray(p.imagenes) ? p.imagenes : [])
      .map((u) => String(u || "").trim())
      .filter(Boolean)
      .slice(0, MAX_FOTOS);

    const fila = {
      nombre,
      precio,
      precio_anterior: anterior > precio ? anterior : null,
      descripcion: String(p.descripcion || "").trim(),
      stock: Math.max(0, Math.floor(num(p.stock))),
      imagenes,
      activo: p.activo !== false,
      [COL_CATEGORIA]: await resolverCategoria(sb, p.categoria),
    };

    // Si el panel no la envía, se conserva lo que ya está guardado
    if (p.caracteristicas !== undefined) fila.caracteristicas = limpiarCaracteristicas(p.caracteristicas);

    const q = idValido(p.id) ? sb.from("productos").update(fila).eq("id", p.id) : sb.from("productos").insert(fila);
    const guardado = datos(await q.select(SELECT_PRODUCTO).maybeSingle());
    if (!guardado) throw fallo(404, "Producto no encontrado.");
    return { producto: salidaProducto(guardado) };
  },

  async actualizar_stock(sb, b) {
    if (!idValido(b.id)) throw fallo(400, "Falta el id del producto.");
    const stock = Math.max(0, Math.floor(num(b.stock)));
    const row = datos(await sb.from("productos").update({ stock }).eq("id", b.id).select(SELECT_PRODUCTO).maybeSingle());
    if (!row) throw fallo(404, "Producto no encontrado.");
    return { producto: salidaProducto(row) };
  },

  async eliminar_producto(sb, b) {
    if (!idValido(b.id)) throw fallo(400, "Falta el id del producto.");
    const { error } = await sb.from("productos").delete().eq("id", b.id);
    if (error) {
      // 23503 = tiene pedidos asociados: no se puede borrar sin perder historial, así que se oculta de la tienda
      if (error.code === "23503") {
        datos(await sb.from("productos").update({ activo: false }).eq("id", b.id));
        return { desactivado: true };
      }
      throw fallo(500, error.message);
    }
    return { eliminado: true };
  },

  async listar_resenas(sb) {
    const filas = datos(await sb.from("resenas").select("*").order("created_at", { ascending: false }).limit(200)) || [];
    const ids = [...new Set(filas.map((r) => r.producto_id).filter(Boolean))];
    const nombres = {};
    for (const lote of lotes(ids, LOTE)) {
      for (const p of datos(await sb.from("productos").select("id, nombre").in("id", lote)) || []) nombres[p.id] = p.nombre;
    }
    const publica = (u) => (/^https?:/i.test(u) ? u : sb.storage.from(BUCKET_RESENAS).getPublicUrl(u).data.publicUrl);
    return {
      resenas: filas.map((r) => ({
        ...r,
        producto: nombres[r.producto_id] || "(producto eliminado)",
        imagenes: (r.imagenes || []).filter(Boolean).map(publica),
      })),
    };
  },

  async eliminar_resena(sb, b) {
    if (!idValido(b.id)) throw fallo(400, "Falta el id de la reseña.");
    const r = datos(await sb.from("resenas").select("id, imagenes").eq("id", b.id).maybeSingle());
    if (!r) throw fallo(404, "La reseña ya no existe.");
    // Primero las fotos: si fallan, la reseña se conserva y se puede reintentar
    const rutas = (r.imagenes || []).map(rutaResena).filter(Boolean);
    if (rutas.length) {
      const { error } = await sb.storage.from(BUCKET_RESENAS).remove(rutas);
      if (error) throw fallo(500, `No se pudieron borrar las fotos: ${error.message}`);
    }
    datos(await sb.from("resenas").delete().eq("id", b.id));
    return { eliminada: true };
  },

  async subir_imagen(sb, b) {
    const crudo = String(b.data || "");
    const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(crudo);
    const tipo = m ? m[1] : String(b.tipo || "");
    const base64 = m ? m[2] : crudo;
    const ext = TIPOS[tipo];
    if (!ext) throw fallo(400, "Formato no permitido. Usa JPG, PNG, WebP o GIF.");
    const buffer = Buffer.from(base64, "base64");
    if (!buffer.length) throw fallo(400, "La imagen está vacía.");
    if (buffer.length > MAX_BYTES) throw fallo(413, "La imagen pesa más de 5 MB.");

    const ruta = `${new Date().toISOString().slice(0, 10)}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(ruta, buffer, { contentType: tipo, cacheControl: "31536000", upsert: false });
    if (error) throw fallo(500, `No se pudo subir la imagen: ${error.message}`);
    const { data } = sb.storage.from(BUCKET).getPublicUrl(ruta);
    return { publicUrl: data.publicUrl, ruta };
  },
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }

  const clave = process.env.ADMIN_PASSWORD;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!clave || !url || !service) {
    return res.status(500).json({ ok: false, error: "Faltan variables de entorno en el servidor (ADMIN_PASSWORD, SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY)." });
  }

  const enviada = req.headers["x-admin-password"];
  if (typeof enviada !== "string" || !iguales(enviada, clave)) {
    await sleep(400); // frena un poco los intentos por fuerza bruta
    return res.status(401).json({ ok: false, error: "No autorizado." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== "object") return res.status(400).json({ ok: false, error: "JSON no válido." });

  const accion = Object.prototype.hasOwnProperty.call(acciones, body.action) ? acciones[body.action] : null;
  if (!accion) return res.status(400).json({ ok: false, error: "Acción no válida." });

  try {
    const sb = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const resultado = await accion(sb, body);
    return res.status(200).json({ ok: true, ...resultado });
  } catch (e) {
    console.error("[admin]", body.action, e);
    return res.status(e.status || 500).json({ ok: false, error: e.message || "Error del servidor." });
  }
}
