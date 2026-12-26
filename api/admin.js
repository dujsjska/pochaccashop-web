// api/admin.js — Backoffice de PochaccaShop (Vercel Serverless Function, ESM)
// Todas las peticiones son POST con JSON { action, ...datos } y el header x-admin-password.
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { enviarCorreo, plantillaPagoConfirmado, correoDeUsuario, normalizarCorreo } from "./_correo.js";
import { accionesImportar } from "./_importar.js";
import { CODIGO_VALIDO, normalizarCodigo } from "./_cupones.js";

const BUCKET = "productos-fotos";
const ESTADOS = ["pendiente", "pagado", "enviado", "entregado", "cancelado"];
// Columna de `productos` que apunta a la tabla `categorias` (la tienda lee categorias(nombre, slug)).
const COL_CATEGORIA = "categoria_id";
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB por imagen ya decodificada
const MAX_FOTOS = 10;
const LOTE = 100; // ids por consulta .in() para no exceder el largo de la URL
const BUCKET_RESENAS = "resenas-fotos";
const TIPOS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const SELECT_PRODUCTO = "*, categorias(nombre, slug), precios_mayoreo(cantidad_minima, precio_unitario)";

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
  const { categorias, precios_mayoreo, ...resto } = f;
  const cat = Array.isArray(categorias) ? categorias[0] : categorias;
  return {
    ...resto,
    categoria: cat?.nombre || "",
    precios_mayoreo: [...(precios_mayoreo || [])].sort((a, b) => a.cantidad_minima - b.cantidad_minima),
  };
}

// Vacío = null; si no, entero mayor a 1
function limpiarPiezas(v) {
  if (String(v ?? "").trim() === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 1) throw fallo(400, "Piezas por caja debe ser un entero mayor a 1, o quedar vacío.");
  return n;
}

function limpiarEscalones(lista, precioBase) {
  if (!Array.isArray(lista)) throw fallo(400, "Escalones de mayoreo no válidos.");
  const vistas = new Set();
  return lista.map((e) => {
    const cantidad_minima = num(e?.cantidad_minima);
    const precio_unitario = Math.round(num(e?.precio_unitario) * 100) / 100;
    if (!Number.isInteger(cantidad_minima) || cantidad_minima <= 1) throw fallo(400, "La cantidad mínima debe ser un entero mayor a 1.");
    if (!(precio_unitario > 0)) throw fallo(400, "El precio de mayoreo debe ser mayor a 0.");
    if (precio_unitario >= precioBase) throw fallo(400, "El precio de mayoreo debe ser menor al precio normal.");
    if (vistas.has(cantidad_minima)) throw fallo(400, `La cantidad mínima ${cantidad_minima} está repetida.`);
    vistas.add(cantidad_minima);
    return { cantidad_minima, precio_unitario };
  });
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

// ── Cupones ──
const vacio = (v) => v === null || v === undefined || String(v).trim() === "";

// Valida solo los campos recibidos; vacío = sin mínimo / sin límite / sin fecha
function camposCupon(c) {
  const fila = {};
  if (c.minimo_compra !== undefined) {
    if (vacio(c.minimo_compra)) fila.minimo_compra = null;
    else {
      const n = num(c.minimo_compra);
      if (!(n >= 0)) throw fallo(400, "La compra mínima no es válida.");
      fila.minimo_compra = n || null;
    }
  }
  if (c.limite_usos !== undefined) {
    if (vacio(c.limite_usos)) fila.limite_usos = null;
    else {
      const n = Number(c.limite_usos);
      if (!Number.isInteger(n) || n < 1) throw fallo(400, "La cantidad de usos debe ser un entero mayor a 0.");
      fila.limite_usos = n;
    }
  }
  if (c.limite_usos_por_cliente !== undefined) {
    if (vacio(c.limite_usos_por_cliente)) fila.limite_usos_por_cliente = null;
    else {
      const n = Number(c.limite_usos_por_cliente);
      if (!Number.isInteger(n) || n < 1) throw fallo(400, "Los usos por cliente deben ser un entero mayor a 0.");
      fila.limite_usos_por_cliente = n;
    }
  }
  if (c.fecha_expiracion !== undefined) {
    if (vacio(c.fecha_expiracion)) fila.fecha_expiracion = null;
    else {
      const d = new Date(c.fecha_expiracion);
      if (Number.isNaN(d.getTime())) throw fallo(400, "La fecha de vencimiento no es válida.");
      fila.fecha_expiracion = d.toISOString();
    }
  }
  if (c.activo !== undefined) fila.activo = c.activo === true;
  return fila;
}

/**
- Correo de "Pago confirmado" al cliente. Best effort: NUNCA lanza.
- Si falta correo, partidas o falla Resend, solo se registra en consola; el estado y el stock ya quedaron guardados.
- Devuelve { enviado, motivo? } (informativo; el panel puede ignorarlo).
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
    const filas = datos(await sb.from("pedido_items").select("*").eq("pedido_id", pedido.id)) || [];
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
      nombre: (nombres[i.producto_id] || "Producto") + (i.variante_nombre ? ` — ${i.variante_nombre}` : ""),
      cantidad: Number(i.cantidad) || 0,
      precio_unitario: Number(i.precio_unitario) || 0,
    }));

    // 3) Importes: subtotal de las partidas; total/envío del pedido si existen, si no se derivan
    const subtotal = items.reduce((s, i) => s + i.precio_unitario * i.cantidad, 0);
    const totalPedido = pedido.total != null ? num(pedido.total) : 0;
    // Acota el subtotal al total del pedido para que redondeos nunca produzcan un envío negativo o un desglose que no cuadre
    const subtotalAcotado = totalPedido > 0 ? Math.min(subtotal, totalPedido) : subtotal;
    const descuento = num(pedido.descuento_mxn);
    const subtotalReal = descuento > 0 ? subtotal : subtotalAcotado;
    const envio = pedido.envio != null ? Math.max(0, num(pedido.envio)) : totalPedido > 0 ? Math.max(0, Math.round((totalPedido + descuento - subtotalReal) * 100) / 100) : 0;
    const total = totalPedido > 0 ? totalPedido : subtotalReal - descuento + envio;

    const nombre = pedido.nombre ?? pedido.cliente_nombre ?? "";
    const { subject, html, text } = plantillaPagoConfirmado({ folio, nombre, items, subtotal: subtotalReal, envio, total, descuento, cupon: pedido.cupon_codigo });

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
            variante_id: i.variante_id ?? null,
            variante_nombre: i.variante_nombre || "",
            nombre: nombres[i.producto_id] || "(producto eliminado)",
            cantidad: Number(i.cantidad) || 0,
            precio_unitario: Number(i.precio_unitario) || 0,
          })),
      })),
    };
  },

  // La transición se valida y el stock se mueve en la base, en una sola transacción (cambiar_estado_pedido)
  async cambiar_estado(sb, b) {
    if (!idValido(b.id)) throw fallo(400, "Falta el id del pedido.");
    if (!ESTADOS.includes(b.estado)) throw fallo(400, "Estado no válido.");
    const r = datos(
      await sb.rpc("cambiar_estado_pedido", {
        p_pedido: b.id,
        p_estado: b.estado,
        p_esperado: ESTADOS.includes(b.estado_actual) ? b.estado_actual : null,
      })
    );
    if (r.resultado === "no_encontrado") throw fallo(404, "Pedido no encontrado.");
    if (r.resultado === "conflicto") throw fallo(409, "El pedido cambió mientras lo editabas. Recarga la lista.");
    if (r.resultado === "transicion_invalida") throw fallo(409, `No se puede pasar un pedido de "${r.estado_actual}" a "${b.estado}".`);

    const pedido = r.pedido;
    const ajustes = r.ajustes || [];

    // Correo de pago confirmado: solo si este request fue el que realmente cambió el estado a "pagado"
    // (con el pedido bloqueado en la base, un doble clic recibe "sin_cambio").
    let correo = { enviado: false, motivo: "no_aplica" };
    if (r.resultado === "ok" && b.estado === "pagado") {
      correo = await enviarCorreoPagoConfirmado(sb, pedido);
    }

    return {
      pedido,
      stock_descontado: ajustes.length > 0,
      ajustes,
      stock_repuesto: (r.repuestos || []).length > 0,
      sin_reponer: r.sin_reponer || 0,
      correo,
    };
  },

  async listar_productos(sb) {
    const filas = datos(await sb.from("productos").select(SELECT_PRODUCTO).order("created_at", { ascending: false })) || [];
    const categorias = datos(await sb.from("categorias").select("nombre").order("nombre", { ascending: true })) || [];
    const v = await sb.from("producto_variantes").select("producto_id, stock").eq("activo", true);
    if (v.error && !["42P01", "PGRST205"].includes(v.error.code)) datos(v);
    const resumen = {};
    for (const x of v.data || []) {
      const r = (resumen[x.producto_id] ||= { variantes_activas: 0, stock_variantes: 0 });
      r.variantes_activas++;
      r.stock_variantes += Number(x.stock) || 0;
    }
    return { productos: filas.map((f) => ({ ...salidaProducto(f), ...resumen[f.id] })), categorias: categorias.map((c) => c.nombre) };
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

    // Se validan antes de escribir nada. undefined = no se tocan
    const piezas = p.piezas_por_caja === undefined ? undefined : limpiarPiezas(p.piezas_por_caja);
    const escalones = p.precios_mayoreo === undefined ? undefined : limpiarEscalones(p.precios_mayoreo, precio);

    const fila = {
      nombre,
      precio,
      precio_anterior: anterior > precio ? anterior : null,
      descripcion: String(p.descripcion || "").trim(),
      imagenes,
      activo: p.activo !== false,
      [COL_CATEGORIA]: await resolverCategoria(sb, p.categoria),
    };

    // Al editar, el stock solo llega si se modificó en el formulario: así no se pisan ventas recientes
    if (p.stock !== undefined || !idValido(p.id)) fila.stock = Math.max(0, Math.floor(num(p.stock)));

    // Si el panel no la envía, se conserva lo que ya está guardado
    if (p.caracteristicas !== undefined) fila.caracteristicas = limpiarCaracteristicas(p.caracteristicas);
    if (piezas !== undefined) fila.piezas_por_caja = piezas;

    const q = idValido(p.id) ? sb.from("productos").update(fila).eq("id", p.id) : sb.from("productos").insert(fila);
    const base = datos(await q.select("id").maybeSingle());
    if (!base) throw fallo(404, "Producto no encontrado.");

    let aviso;
    if (escalones !== undefined) {
      try {
        // Primero crea/actualiza y después borra los quitados
        if (escalones.length) {
          datos(await sb.from("precios_mayoreo").upsert(
            escalones.map((e) => ({ ...e, producto_id: base.id })),
            { onConflict: "producto_id,cantidad_minima" }
          ));
        }
        let borrar = sb.from("precios_mayoreo").delete().eq("producto_id", base.id);
        if (escalones.length) {
          const lista = escalones.map((e) => e.cantidad_minima).join(",");
          borrar = borrar.not("cantidad_minima", "in", `(${lista})`);
        }
        datos(await borrar);
      } catch (e) {
        // El producto ya se guardó: avisar en vez de fallar evita duplicarlo al reintentar
        console.error("[admin] error guardando mayoreo", e.message);
        aviso = "El producto se guardó, pero el mayoreo no. Ábrelo con Editar y revísalo.";
      }
    }

    const guardado = datos(await sb.from("productos").select(SELECT_PRODUCTO).eq("id", base.id).single());
    return { producto: salidaProducto(guardado), aviso };
  },

  async listar_variantes(sb, b) {
    if (!idValido(b.producto_id)) throw fallo(400, "Falta el id del producto.");
    return { variantes: datos(await sb.from("producto_variantes").select("*").eq("producto_id", b.producto_id).order("created_at")) || [] };
  },

  // Crea, edita, activa o desactiva una variante. Precio vacío = usa el del producto.
  async guardar_variante(sb, b) {
    const v = b.variante || {};
    if (!idValido(b.producto_id)) throw fallo(400, "Falta el id del producto.");
    const nombre = String(v.nombre || "").replace(/\s+/g, " ").trim();
    if (!nombre) throw fallo(400, "Escribe el nombre de la variante.");
    const vacio = String(v.precio ?? "").trim() === "";
    if (!vacio && !(num(v.precio) > 0)) throw fallo(400, "El precio debe ser mayor a 0 o quedar vacío.");
    const fila = {
      producto_id: b.producto_id,
      nombre,
      precio: vacio ? null : num(v.precio),
      imagen_url: String(v.imagen_url || "").trim() || null,
      activo: v.activo !== false,
    };
    // Igual que en el producto: sin stock en la petición, se conserva el de la base
    if (v.stock !== undefined || !v.id) fila.stock = Math.max(0, Math.floor(num(v.stock)));
    const t = sb.from("producto_variantes");
    const q = v.id ? t.update(fila).eq("id", v.id).eq("producto_id", b.producto_id) : t.insert(fila);
    const guardada = datos(await q.select("*").maybeSingle());
    if (!guardada) throw fallo(404, "La variante ya no existe.");
    return { variante: guardada };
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
    const r = datos(await sb.from("resenas").select("id, user_id, imagenes").eq("id", b.id).maybeSingle());
    if (!r) throw fallo(404, "La reseña ya no existe.");
    // Primero las fotos: si fallan, la reseña se conserva y se puede reintentar.
    // Las URLs las escribe el cliente: solo se borra lo que está en SU carpeta, nunca fotos de otra persona.
    const rutas = (r.imagenes || []).map(rutaResena).filter((ruta) => ruta && ruta.startsWith(`${r.user_id}/`) && !ruta.includes(".."));
    if (rutas.length) {
      const { error } = await sb.storage.from(BUCKET_RESENAS).remove(rutas);
      if (error) throw fallo(500, `No se pudieron borrar las fotos: ${error.message}`);
    }
    datos(await sb.from("resenas").delete().eq("id", b.id));
    return { eliminada: true };
  },

  async listar_cupones(sb) {
    return { cupones: datos(await sb.from("cupones").select("*").order("created_at", { ascending: false })) || [] };
  },

  async crear_cupon(sb, b) {
    const c = b.cupon || {};
    const codigo = normalizarCodigo(c.codigo);
    if (!CODIGO_VALIDO.test(codigo)) throw fallo(400, "El código debe tener de 3 a 30 letras, números, guion o guion bajo.");
    if (!["porcentaje", "fijo"].includes(c.tipo)) throw fallo(400, "Tipo de descuento no válido.");
    const valor = num(c.valor);
    if (!(valor > 0)) throw fallo(400, "El valor del descuento debe ser mayor a 0.");
    if (c.tipo === "porcentaje" && valor > 100) throw fallo(400, "El porcentaje no puede pasar de 100.");
    const { data, error } = await sb.from("cupones").insert({ codigo, tipo: c.tipo, valor, ...camposCupon(c) }).select("*").single();
    if (error?.code === "23505") throw fallo(409, "Ya existe un cupón con ese código.");
    return { cupon: datos({ data, error }) };
  },

  async editar_cupon(sb, b) {
    if (!idValido(b.id)) throw fallo(400, "Falta el id del cupón.");
    const fila = camposCupon(b.cambios || {});
    if (!Object.keys(fila).length) throw fallo(400, "No hay cambios que guardar.");
    const cupon = datos(await sb.from("cupones").update(fila).eq("id", b.id).select("*").maybeSingle());
    if (!cupon) throw fallo(404, "El cupón ya no existe.");
    return { cupon };
  },

  async eliminar_cupon(sb, b) {
    if (!idValido(b.id)) throw fallo(400, "Falta el id del cupón.");
    datos(await sb.from("cupones").delete().eq("id", b.id));
    return { eliminado: true };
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

// Carga masiva desde Excel (api/_importar.js)
Object.assign(acciones, accionesImportar({ datos, fallo, slug }));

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