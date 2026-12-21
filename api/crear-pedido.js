import { createClient } from "@supabase/supabase-js";
import { usuarioDeLaPeticion } from "./_usuario.js";
import { randomInt } from "node:crypto";
import {
  enviarCorreo,
  plantillaPedidoSPEI,
  normalizarCorreo,
  correoDeUsuario,
  datosSPEIdeEntorno,
} from "./_correo.js";

const ENVIO_GRATIS = 1500;
const COSTO_ENVIO = 99;

const MAX_ITEMS = 50;
const MAX_CANTIDAD = 999;
const LARGO_FOLIO = 5;
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class ErrorPedido extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function generarFolio() {
  let s = "";
  for (let i = 0; i < LARGO_FOLIO; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return `PS-${s}`;
}

function validarEntrada(body) {
  let d = body;
  if (typeof d === "string") {
    try { d = JSON.parse(d); } catch { d = null; }
  }
  if (!d || typeof d !== "object") throw new ErrorPedido(400, "Solicitud inválida.");

  const cliente_nombre = String(d.cliente_nombre ?? "").replace(/\s+/g, " ").trim();
  if (cliente_nombre.length < 3 || cliente_nombre.length > 100) {
    throw new ErrorPedido(400, "Escribe tu nombre completo.");
  }

  const cliente_telefono = String(d.cliente_telefono ?? "").replace(/\D/g, "");
  if (cliente_telefono.length !== 10) {
    throw new ErrorPedido(400, "El teléfono debe tener 10 dígitos.");
  }

  if (d.metodo_pago !== "spei") {
    throw new ErrorPedido(400, "Por ahora solo está disponible la transferencia SPEI.");
  }

  if (!Array.isArray(d.items) || d.items.length === 0 || d.items.length > MAX_ITEMS) {
    throw new ErrorPedido(400, "Tu carrito está vacío o tiene demasiados productos.");
  }

  const cliente_correo = normalizarCorreo(d.cliente_correo ?? d.correo ?? d.email);

  const acumulado = new Map();
  for (const it of d.items) {
    const producto_id = String(it?.producto_id ?? "").toLowerCase();
    const rawVar = it?.variante_id;
    const variante_id = rawVar == null || rawVar === "" ? null : String(rawVar).toLowerCase();
    const cantidad = Number(it?.cantidad);
    if (!UUID.test(producto_id) || (variante_id !== null && !UUID.test(variante_id)) || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD) {
      throw new ErrorPedido(400, "Hay un producto inválido en tu carrito.");
    }
    const clave = variante_id ? `${producto_id}:${variante_id}` : producto_id;
    const actual = acumulado.get(clave);
    acumulado.set(clave, {
      producto_id,
      variante_id,
      cantidad: (actual?.cantidad ?? 0) + cantidad,
    });
  }
  const items = [...acumulado.values()];

  return { cliente_nombre, cliente_telefono, cliente_correo, items };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }

  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !llave) {
    console.error("crear-pedido: faltan VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
    return res.status(500).json({ ok: false, error: "El servidor no está configurado. Inténtalo más tarde." });
  }

  const supabase = createClient(url, llave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const user_id = await usuarioDeLaPeticion(req, supabase);
    if (!user_id) throw new ErrorPedido(401, "Inicia sesión para completar tu compra.");

    const { cliente_nombre, cliente_telefono, cliente_correo, items } = validarEntrada(req.body);

    const ids = [...new Set(items.map((i) => i.producto_id))];
    const { data: productos, error: errProductos } = await supabase
      .from("productos")
      .select("id, nombre, precio, stock, activo")
      .in("id", ids);
    if (errProductos) throw errProductos;

    const varIds = [...new Set(items.map((i) => i.variante_id).filter(Boolean))];
    const porVariante = new Map();
    if (varIds.length > 0) {
      const { data: variantes, error: errVariantes } = await supabase
        .from("producto_variantes")
        .select("id, producto_id, nombre, precio, stock, activo")
        .in("id", varIds);
      if (errVariantes) throw errVariantes;
      for (const v of variantes ?? []) {
        porVariante.set(String(v.id).toLowerCase(), v);
      }
    }

    const porId = new Map((productos ?? []).map((p) => [String(p.id).toLowerCase(), p]));
    const problemas = [];
    const lineas = [];
    const lineasCorreo = [];
    let subtotal = 0;

    for (const it of items) {
      const p = porId.get(it.producto_id);
      const precioBase = Number(p?.precio);
      if (!p || !p.activo || !Number.isFinite(precioBase) || precioBase <= 0) {
        problemas.push("un producto de tu carrito ya no está disponible");
        continue;
      }

      let varianteIdFinal = null;
      let varianteNombreFinal = null;
      let precioEfectivo = precioBase;
      let stockEfectivo = Math.max(0, Math.floor(Number(p.stock) || 0));

      if (it.variante_id) {
        const v = porVariante.get(it.variante_id);
        if (!v || !v.activo || String(v.producto_id).toLowerCase() !== it.producto_id) {
          problemas.push(`${p.nombre}: variante no disponible`);
          continue;
        }
        varianteIdFinal = v.id;
        varianteNombreFinal = String(v.nombre || "").trim() || null;
        stockEfectivo = Math.max(0, Math.floor(Number(v.stock) || 0));
        if (v.precio !== null && v.precio !== undefined) {
          const pv = Number(v.precio);
          if (!Number.isFinite(pv) || pv <= 0) {
            problemas.push(`${p.nombre}: precio de variante inválido`);
            continue;
          }
          precioEfectivo = pv;
        }
      }

      if (stockEfectivo < it.cantidad) {
        const etiqueta = varianteNombreFinal ? `${p.nombre} — ${varianteNombreFinal}` : p.nombre;
        problemas.push(stockEfectivo === 0 ? `${etiqueta}: agotado` : `${etiqueta}: solo quedan ${stockEfectivo}`);
        continue;
      }

      subtotal += precioEfectivo * it.cantidad;
      lineas.push({
        producto_id: it.producto_id,
        variante_id: varianteIdFinal,
        variante_nombre: varianteNombreFinal,
        cantidad: it.cantidad,
        precio_unitario: precioEfectivo,
      });
      lineasCorreo.push({
        nombre: varianteNombreFinal ? `${p.nombre} — ${varianteNombreFinal}` : p.nombre,
        cantidad: it.cantidad,
        precio_unitario: precioEfectivo,
      });
    }

    if (problemas.length) {
      throw new ErrorPedido(409, `Cambió el inventario: ${[...new Set(problemas)].join("; ")}. Revisa tu carrito.`);
    }

    subtotal = redondear(subtotal);
    const envio = subtotal >= ENVIO_GRATIS ? 0 : COSTO_ENVIO;
    const total = redondear(subtotal + envio);

    let pedido = null;
    for (let intento = 0; intento < 5; intento++) {
      const { data, error } = await supabase
        .from("pedidos")
        .insert({
          folio: generarFolio(),
          cliente_nombre,
          cliente_telefono,
          metodo_pago: "spei",
          estado: "pendiente",
          total,
          user_id,
        })
        .select("id, folio")
        .single();
      if (!error) { pedido = data; break; }
      if (error.code !== "23505") throw error;
    }
    if (!pedido) throw new Error("No se pudo generar un folio único");

    const { error: errItems } = await supabase
      .from("pedido_items")
      .insert(lineas.map((l) => ({ pedido_id: pedido.id, ...l })));
    if (errItems) {
      const { error: errBorrado } = await supabase.from("pedidos").delete().eq("id", pedido.id);
      if (errBorrado) console.error("crear-pedido: no se pudo revertir el pedido", pedido.id, errBorrado);
      throw errItems;
    }

    try {
      const destino = cliente_correo ?? (await correoDeUsuario(supabase, user_id));
      if (destino) {
        const correo = plantillaPedidoSPEI({
          folio: pedido.folio,
          nombre: cliente_nombre,
          items: lineasCorreo,
          subtotal,
          envio,
          total,
          spei: datosSPEIdeEntorno(),
        });
        const r = await enviarCorreo({
          to: destino,
          ...correo,
          idempotencyKey: `pedido-spei-${pedido.folio}`,
        });
        if (!r.ok) console.error(`crear-pedido: correo no enviado para ${pedido.folio}: ${r.error}`);
      }
    } catch (e) {
      console.error(`crear-pedido: error inesperado al enviar correo de ${pedido.folio}`, e);
    }

    return res.status(201).json({ ok: true, folio: pedido.folio, total, pedido_id: pedido.id });
  } catch (e) {
    if (e instanceof ErrorPedido) {
      return res.status(e.status).json({ ok: false, error: e.message });
    }
    console.error("crear-pedido:", e);
    return res.status(500).json({
      ok: false,
      error: "No se pudo registrar tu pedido. Inténtalo de nuevo.",
      ...(process.env.DEBUG_PAGOS === "1"
        ? { debug: { name: e?.name, message: e?.message, code: e?.code, details: e?.details, hint: e?.hint } }
        : {}),
    });
  }
}
