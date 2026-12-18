// api/webhook-mp.js — Vercel Serverless Function (ESM)
// Recibe las notificaciones Webhook de Mercado Pago (evento `order`, y `payment` por compatibilidad),
// consulta el estado REAL en la API de Mercado Pago y, si está aprobado, marca el pedido como
// 'pagado', guarda la referencia de pago y descuenta el stock.
//
// Seguridad: no se confía en nada del cuerpo de la notificación excepto el ID. El estado, la
// referencia externa y el monto se leen con GET usando MP_ACCESS_TOKEN, y el monto debe coincidir
// con el total del pedido en Supabase.
import { createClient } from "@supabase/supabase-js";

const MP_API = "https://api.mercadopago.com";
const FOLIO = /^PS-[A-Z0-9]{5}$/;
const ID_MP = /^[A-Za-z0-9_-]{5,64}$/;

// Estados que significan "pago aprobado"
const APROBADOS = new Set(["approved", "processed", "paid"]);
// Estados de una orden que significan que ya no se va a pagar
const CERRADOS = new Set(["canceled", "cancelled", "expired"]);

const texto = (v) => String(v ?? "").trim();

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

// Normaliza una orden (API de Orders) a { folio, aprobado, cerrado, monto, referencia }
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
    .select("id, folio, estado, total, metodo_pago")
    .eq("folio", info.folio)
    .maybeSingle();
  if (errPedido) throw errPedido;
  if (!pedido) {
    console.error(`webhook-mp: llegó ${tipo} ${id} para el folio ${info.folio}, pero no existe el pedido`);
    return;
  }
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
  if (!reclamado?.length) return;

  // 4) Descuenta el stock (solo lo hace quien ganó el paso anterior)
  await descontarStock(supabase, pedido.id, pedido.folio);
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
