// api/conciliar-mp.js — Conciliación de pagos (SOLO LECTURA, no modifica nada).
// GET con header x-admin-password (misma clave que api/admin.js) y uno de:
//   ?folio=PS-XXXXX   |   ?payment_id=123456   |   ?order_id=ORD...
// Compara el pedido en Supabase contra lo que reporta Mercado Pago.
import { createHash, timingSafeEqual } from "node:crypto";
import {
  FOLIO,
  ID_MP,
  ErrorNoAplica,
  texto,
  log,
  datosSupabase,
  crearSupabase,
  consultarMP,
  leerOrden,
  leerPago,
  normalizarPago,
} from "./_mp.js";

const SVC = "conciliar-mp";
const CAMPOS = "folio, estado, metodo_pago, total, referencia_pago, stock_descontado, created_at";
const hash = (s) => createHash("sha256").update(String(s)).digest();

// Consulta que puede no existir en Mercado Pago: devuelve null en vez de fallar
async function opcional(promesa) {
  try {
    return await promesa;
  } catch (e) {
    if (e instanceof ErrorNoAplica) return null;
    throw e;
  }
}

const resumen = (tipo, i) => ({ tipo, id: i.referencia, folio: i.folio, estado: i.estado, aprobado: i.aprobado, monto: i.monto });

function diagnosticar(pedido, movimientos) {
  if (!movimientos.length) return ["Mercado Pago no reporta movimientos para esta consulta."];
  const aprobados = movimientos.filter((m) => m.aprobado);
  if (!pedido) return [aprobados.length ? "REVISAR: hay un pago aprobado sin pedido." : "Sin pedido y sin pago aprobado."];

  const d = [];
  const pagado = ["pagado", "enviado", "entregado"].includes(pedido.estado);
  if (aprobados.length && pedido.estado === "pendiente") {
    d.push("REVISAR: pago aprobado pero el pedido sigue pendiente (reenvía la notificación desde Mercado Pago).");
  }
  if (aprobados.length && pedido.estado === "cancelado") d.push("REVISAR: pago aprobado en un pedido cancelado.");
  if (!aprobados.length && pagado) d.push("REVISAR: pedido pagado sin pago aprobado en Mercado Pago.");
  if (aprobados.some((m) => !(Math.abs(m.monto - Number(pedido.total)) <= 0.01))) {
    d.push("REVISAR: el monto aprobado no coincide con el total del pedido.");
  }
  if (pagado && pedido.stock_descontado === false) d.push("REVISAR: pedido pagado sin stock descontado.");
  // Una orden y su pago representan el mismo cobro: solo varios del mismo tipo son un posible doble cargo
  for (const tipo of ["order", "payment"]) {
    if (aprobados.filter((m) => m.tipo === tipo).length > 1) d.push(`REVISAR: más de un ${tipo} aprobado (posible doble cobro).`);
  }
  return d.length ? d : ["Conciliado: sin diferencias."];
}

async function conciliar({ folio, paymentId, orderId }) {
  const supabase = crearSupabase();
  const movimientos = [];
  let pedido = null;

  if (paymentId || orderId) {
    const tipo = orderId ? "order" : "payment";
    const info = await opcional(orderId ? leerOrden(orderId) : leerPago(paymentId));
    if (info) movimientos.push(resumen(tipo, info));
    const columna = info && FOLIO.test(info.folio) ? ["folio", info.folio] : ["referencia_pago", orderId || paymentId];
    pedido = datosSupabase(await supabase.from("pedidos").select(CAMPOS).eq(...columna).maybeSingle(), "leer pedido");
  } else {
    pedido = datosSupabase(await supabase.from("pedidos").select(CAMPOS).eq("folio", folio).maybeSingle(), "leer pedido");
    const busqueda = await consultarMP(`/v1/payments/search?external_reference=${encodeURIComponent(folio)}`);
    for (const p of busqueda.results ?? []) movimientos.push(resumen("payment", normalizarPago(p, "")));
    // Las órdenes (API de Orders) se consultan con la referencia guardada en el pedido
    const ref = texto(pedido?.referencia_pago);
    if (ref.startsWith("ORD") && ID_MP.test(ref)) {
      const orden = await opcional(leerOrden(ref));
      if (orden) movimientos.push(resumen("order", orden));
    }
  }

  return { pedido, mercadopago: movimientos, diagnostico: diagnosticar(pedido, movimientos) };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }

  const clave = process.env.ADMIN_PASSWORD;
  const enviada = req.headers["x-admin-password"];
  if (!clave) return res.status(500).json({ ok: false, error: "Falta ADMIN_PASSWORD." });
  if (typeof enviada !== "string" || !timingSafeEqual(hash(enviada), hash(clave))) {
    await new Promise((r) => setTimeout(r, 400)); // frena un poco los intentos por fuerza bruta
    return res.status(401).json({ ok: false, error: "No autorizado." });
  }

  const folio = texto(req.query?.folio).toUpperCase();
  const paymentId = texto(req.query?.payment_id);
  const orderId = texto(req.query?.order_id);
  if (!(FOLIO.test(folio) || ID_MP.test(paymentId) || ID_MP.test(orderId))) {
    return res.status(400).json({ ok: false, error: "Indica folio, payment_id u order_id válido." });
  }

  try {
    const r = await conciliar(
      ID_MP.test(orderId) ? { orderId } : ID_MP.test(paymentId) ? { paymentId } : { folio }
    );
    return res.status(200).json({ ok: true, ...r });
  } catch (e) {
    log(SVC, "error", "fallo_conciliacion", { folio: folio || undefined, mp_id: orderId || paymentId || undefined, error: e });
    return res.status(503).json({ ok: false, error: "No se pudo consultar. Inténtalo de nuevo." });
  }
}
