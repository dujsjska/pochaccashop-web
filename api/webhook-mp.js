// api/webhook-mp.js — Vercel Serverless Function (ESM)
// Recibe las notificaciones Webhook de Mercado Pago (evento `order`, y `payment` por compatibilidad),
// consulta el estado REAL en la API de Mercado Pago y, si está aprobado, marca el pedido como
// 'pagado', guarda la referencia de pago, descuenta el stock y envía el correo de pago confirmado.
//
// Seguridad: no se confía en nada del cuerpo de la notificación excepto el ID. El estado, la
// referencia externa y el monto se leen con GET usando MP_ACCESS_TOKEN, y el monto debe coincidir
// con el total del pedido en Supabase.
import { createClient } from "@supabase/supabase-js";
import {
  enviarCorreo,
  plantillaPagoConfirmado,
  normalizarCorreo,
  correoDeUsuario,
} from "./_correo.js";

const MP_API = "https://api.mercadopago.com";
const FOLIO = /^PS-[A-Z0-9]{5}$/;
const ID_MP = /^[A-Za-z0-9_-]{5,64}$/;

// Estados que significan "pago aprobado"
const APROBADOS = new Set(["approved", "processed", "paid"]);
// Estados de una orden que significan que ya no se va a pagar
const CERRADOS = new Set(["canceled", "cancelled", "expired"]);

const texto = (v) => String(v ?? "").trim();
const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function leerCuerpo(body) {
  if (typeof body === "string") {
    try { return JSON.parse(body); } catch { return {}; }
  }
  return body && typeof body === "object" ? body : {};
}

async function consultarMP(ruta) {
  const resp = await fetch(`${MP_API}${ruta}`, {
    headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` },
    signal: AbortSignal.timeout(15000),
  });
  const datos = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(`Mercado Pago respondió ${resp.status} en ${ruta}: ${JSON.stringify(datos)}`);
  }
  return datos;
}

// Normaliza una orden (API de Orders) a { folio, aprobado, cerrado, monto, referencia, correo }
async function leerOrden(id) {
  const o = await consultarMP(`/v1/orders/${encodeURIComponent(id)}`);
  const estado = texto(o?.status).toLowerCase();
  const pagado = Number(o?.total_paid_amount);
  const monto = Number.isFinite(pagado) && pagado > 0 ? pagado : Number(o?.total_amount);
  return {
    folio: texto(o?.external_reference),
    aprobado: APROBADOS.has(estado),
    cerrado: CERRADOS.has(estado),
    monto,
    referencia: texto(o?.id) || id,
    estado,
    correo: normalizarCorreo(o?.payer?.email),
  };
}

// Normaliza un pago (API de Payments, notificaciones antiguas) al mismo formato
async function leerPago(id) {
  const p = await consultarMP(`/v1/payments/${encodeURIComponent(id)}`);
  const estado = texto(p?.status).toLowerCase();
  return {
    folio: texto(p?.external_reference),
    aprobado: APROBADOS.has(estado),
    cerrado: false,
    monto: Number(p?.transaction_amount),
    referencia: texto(p?.id) || id,
    estado,
    correo: normalizarCorreo(p?.payer?.email),
  };
}

// Descuenta el stock de cada partida del pedido. Usa un UPDATE condicionado al stock leído
// (control optimista) para no pisar ventas simultáneas; nunca deja el stock en negativo.
async function descontarStock(supabase, pedidoId, folio) {
  const { data: partidas, error } = await supabase
    .from("pedido_items")
    .select("producto_id, cantidad")
    .eq("pedido_id", pedidoId);
  if (error) throw error;

  const porProducto = new Map();
  for (const it of partidas ?? []) {
    porProducto.set(it.producto_id, (porProducto.get(it.producto_id) ?? 0) + (Number(it.cantidad) || 0));
  }

  for (const [productoId, cantidad] of porProducto) {
    try {
      let hecho = false;
      for (let intento = 0; intento < 6 && !hecho; intento++) {
        const { data: prod, error: errLectura } = await supabase
          .from("productos")
          .select("stock")
          .eq("id", productoId)
          .single();
        if (errLectura) throw errLectura;

        const actual = Math.max(0, Math.floor(Number(prod.stock) || 0));
        const nuevo = Math.max(0, actual - cantidad);
        if (actual < cantidad) {
          console.error(`webhook-mp: REVISAR ${folio}: producto ${productoId} sin stock suficiente (había ${actual}, se vendieron ${cantidad})`);
        }
        if (nuevo === actual) { hecho = true; break; } // nada que descontar (stock ya en 0)

        const { data: actualizado, error: errUpdate } = await supabase
          .from("productos")
          .update({ stock: nuevo })
          .eq("id", productoId)
          .eq("stock", prod.stock) // si alguien lo cambió mientras tanto, no actualiza y se reintenta
          .select("id");
        if (errUpdate) throw errUpdate;
        hecho = Boolean(actualizado?.length);
      }
      if (!hecho) console.error(`webhook-mp: REVISAR ${folio}: no se pudo descontar stock de ${productoId} (${cantidad} pzas)`);
    } catch (e) {
      console.error(`webhook-mp: REVISAR ${folio}: error al descontar stock de ${productoId}`, e);
    }
  }
}

// Envía el correo de pago confirmado. NUNCA lanza: cualquier fallo solo se registra,
// para que el webhook siga respondiendo 200 y Mercado Pago no reintente.
async function enviarCorreoPago(supabase, pedido, info) {
  try {
    const destino = info.correo ?? (await correoDeUsuario(supabase, pedido.user_id));
    if (!destino) {
      console.error(`webhook-mp: ${pedido.folio} pagado, pero no hay correo del comprador para notificar`);
      return;
    }

    // Partidas con el precio unitario guardado al crear el pedido
    const { data: partidas, error: errPartidas } = await supabase
      .from("pedido_items")
      .select("producto_id, cantidad, precio_unitario")
      .eq("pedido_id", pedido.id);
    if (errPartidas) throw errPartidas;

    // Nombres de producto (consulta aparte para no depender de relaciones embebidas)
    const ids = [...new Set((partidas ?? []).map((p) => p.producto_id))];
    const nombres = new Map();
    if (ids.length) {
      const { data: prods, error: errProds } = await supabase.from("productos").select("id, nombre").in("id", ids);
      if (errProds) throw errProds;
      for (const p of prods ?? []) nombres.set(p.id, p.nombre);
    }

    const items = (partidas ?? []).map((p) => ({
      nombre: nombres.get(p.producto_id) ?? "Producto",
      cantidad: Number(p.cantidad) || 0,
      precio_unitario: Number(p.precio_unitario) || 0,
    }));

    const total = redondear(Number(pedido.total));
    const sumaItems = redondear(items.reduce((s, i) => s + i.precio_unitario * i.cantidad, 0));
    const subtotal = items.length ? Math.min(sumaItems, total) : total;
    const envio = Math.max(0, redondear(total - subtotal));

    const correo = plantillaPagoConfirmado({
      folio: pedido.folio,
      nombre: pedido.cliente_nombre,
      items,
      subtotal,
      envio,
      total,
    });
    const r = await enviarCorreo({
      to: destino,
      ...correo,
      idempotencyKey: `pago-${pedido.folio}`,
    });
    if (!r.ok) console.error(`webhook-mp: correo de pago no enviado para ${pedido.folio}: ${r.error}`);
  } catch (e) {
    console.error(`webhook-mp: error al preparar/enviar correo de ${pedido.folio}`, e);
  }
}

async function procesar(req) {
  const cuerpo = leerCuerpo(req.body);
  const q = req.query ?? {};

  // Orders:   body { type: "order",   action: "order.processed", data: { id: "ORD..." } }
  // Payments: body { type: "payment", data: { id: "123" } }  o  ?topic=payment&id=123
  const tipo = texto(cuerpo?.type ?? q.type ?? q.topic).toLowerCase();
  const id = texto(cuerpo?.data?.id ?? q["data.id"] ?? q.id);
  if (!id || !ID_MP.test(id)) return;

  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !llave || !process.env.MP_ACCESS_TOKEN) {
    console.error("webhook-mp: faltan VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o MP_ACCESS_TOKEN");
    return;
  }
  const supabase = createClient(url, llave, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1) Estado real en Mercado Pago
  let info;
  if (tipo === "order") info = await leerOrden(id);
  else if (tipo === "payment") info = await leerPago(id);
  else return; // otros eventos (chargebacks, etc.) se ignoran

  if (!FOLIO.test(info.folio)) return; // no es un pedido de esta tienda

  // 2) Busca el pedido por folio (external_reference)
  const { data: pedido, error: errPedido } = await supabase
    .from("pedidos")
    .select("id, folio, estado, total, metodo_pago, user_id, cliente_nombre")
    .eq("folio", info.folio)
    .maybeSingle();
  if (errPedido) throw errPedido;
  if (!pedido) {
    console.error(`webhook-mp: llegó ${tipo} ${id} para el folio ${info.folio}, pero no existe el pedido`);
    return;
  }
  // Antidupicados #1: si ya no está 'pendiente' (ya pagado/cancelado) se sale sin hacer nada ni enviar correo
  if (pedido.metodo_pago !== "tarjeta" || pedido.estado !== "pendiente") return; // ya procesado: idempotente

  // 3a) Orden cancelada o vencida sin pago: cancela el pedido pendiente
  if (!info.aprobado && info.cerrado) {
    const { error } = await supabase
      .from("pedidos")
      .update({ estado: "cancelado" })
      .eq("id", pedido.id)
      .eq("estado", "pendiente");
    if (error) throw error;
    return;
  }
  if (!info.aprobado) return; // creada, en proceso, rechazada con reintento posible, etc.

  // 3b) Pago aprobado: el monto debe coincidir con el total guardado en el servidor
  if (!Number.isFinite(info.monto) || Math.abs(info.monto - Number(pedido.total)) > 0.01) {
    console.error(`webhook-mp: REVISAR ${pedido.folio}: monto pagado ${info.monto} distinto del total ${pedido.total}`);
    return;
  }

  // Reclama el pedido de forma atómica: si dos notificaciones llegan a la vez, solo una gana
  const { data: reclamado, error: errUpdate } = await supabase
    .from("pedidos")
    .update({ estado: "pagado", referencia_pago: info.referencia })
    .eq("id", pedido.id)
    .eq("estado", "pendiente")
    .select("id");
  if (errUpdate) throw errUpdate;
  if (!reclamado?.length) return; // Antiduplicados #2: otra notificación ganó el reclamo

  // 4) Descuenta el stock (solo lo hace quien ganó el paso anterior)
  await descontarStock(supabase, pedido.id, pedido.folio);

  // 5) Correo de pago confirmado: solo lo envía quien ganó el reclamo, así los reintentos de MP no duplican.
  //    Los errores se absorben dentro de la función, nunca llegan al catch del handler.
  await enviarCorreoPago(supabase, pedido, info);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  // Se responde 200 SIEMPRE para que Mercado Pago no reintente sin fin; los errores quedan en los logs de Vercel
  if (req.method === "POST") {
    try {
      await procesar(req); // se espera a terminar: Vercel congela la función al responder
    } catch (e) {
      console.error("webhook-mp:", e);
    }
  }
  return res.status(200).json({ ok: true });
}
