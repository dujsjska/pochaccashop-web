// api/webhook-mp.js — Vercel Serverless Function (ESM)
// Recibe las notificaciones Webhook de Mercado Pago (evento `order`, y `payment` por compatibilidad),
// consulta el estado REAL en la API de Mercado Pago y, si está aprobado, marca el pedido como
// 'pagado', guarda la referencia de pago, descuenta el stock y envía el correo de pago confirmado.
//
// Seguridad: no se confía en nada del cuerpo de la notificación excepto el ID. El estado, la
// referencia externa y el monto se leen con GET usando MP_ACCESS_TOKEN, y el monto debe coincidir
// con el total del pedido en Supabase. Si existe MP_WEBHOOK_SECRET además se exige x-signature.
//
// Respuestas (deciden si Mercado Pago reintenta):
//   200  procesado, ya estaba aplicado o no aplica
//   401  firma inválida
//   503  fallo temporal (red, timeout, 5xx de Mercado Pago o Supabase, configuración) → reintentar
//   500  excepción no controlada → reintentar
import { enviarCorreo, plantillaPagoConfirmado, normalizarCorreo, correoDeUsuario } from "./_correo.js";
import {
  FOLIO,
  ID_MP,
  ErrorTemporal,
  ErrorNoAplica,
  texto,
  log,
  datosSupabase,
  crearSupabase,
  leerOrden,
  leerPago,
  firmaValida,
} from "./_mp.js";

const SVC = "webhook-mp";
const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function leerCuerpo(body) {
  if (typeof body === "string") {
    try { return JSON.parse(body); } catch { return {}; }
  }
  return body && typeof body === "object" ? body : {};
}

// Descuenta stock (producto o variante). La RPC es idempotente (pedidos.stock_descontado),
// así que si falla se puede repetir en el reintento de Mercado Pago sin descontar dos veces.
async function descontarStock(supabase, pedido) {
  const ajustes = datosSupabase(
    await supabase.rpc("descontar_stock_pedido", { p_pedido: String(pedido.id) }),
    "descontar_stock_pedido"
  );
  for (const a of ajustes ?? []) {
    if (a.antes < a.cantidad) log(SVC, "error", "stock_insuficiente", { revisar: true, folio: pedido.folio, ...a });
  }
}

// Envía el correo de pago confirmado. NUNCA lanza: cualquier fallo solo se registra,
// porque el pago ya quedó aplicado y un reintento de Mercado Pago no debe depender del correo.
async function enviarCorreoPago(supabase, pedido, info) {
  try {
    const destino = normalizarCorreo(info.correo) ?? (await correoDeUsuario(supabase, pedido.user_id));
    if (!destino) {
      log(SVC, "warn", "correo_sin_destinatario", { folio: pedido.folio });
      return;
    }

    // Partidas con el precio unitario guardado al crear el pedido
    const { data: partidas, error: errPartidas } = await supabase
      .from("pedido_items")
      .select("*")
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
      nombre: (nombres.get(p.producto_id) ?? "Producto") + (p.variante_nombre ? ` — ${p.variante_nombre}` : ""),
      cantidad: Number(p.cantidad) || 0,
      precio_unitario: Number(p.precio_unitario) || 0,
    }));

    const total = redondear(Number(pedido.total));
    const sumaItems = redondear(items.reduce((s, i) => s + i.precio_unitario * i.cantidad, 0));
    const descuento = Number(pedido.descuento_mxn) || 0;
    const antesDeCupon = redondear(total + descuento);
    const subtotal = items.length ? Math.min(sumaItems, antesDeCupon) : antesDeCupon;
    const envio = Math.max(0, redondear(antesDeCupon - subtotal));

    const correo = plantillaPagoConfirmado({
      folio: pedido.folio,
      nombre: pedido.cliente_nombre,
      items,
      subtotal,
      envio,
      descuento,
      cupon: pedido.cupon_codigo,
      total,
    });
    const r = await enviarCorreo({
      to: destino,
      ...correo,
      idempotencyKey: `pago-${pedido.folio}`,
    });
    if (!r.ok) log(SVC, "warn", "correo_no_enviado", { folio: pedido.folio, error: r.error });
  } catch (e) {
    log(SVC, "warn", "correo_error", { folio: pedido.folio, error: e });
  }
}

// Devuelve { resultado, ... } si la notificación quedó resuelta (200). Cualquier fallo se lanza.
async function procesar(req, ctx) {
  const cuerpo = leerCuerpo(req.body);
  const q = req.query ?? {};

  // Orders:   body { type: "order",   action: "order.processed", data: { id: "ORD..." } }
  // Payments: body { type: "payment", data: { id: "123" } }  o  ?topic=payment&id=123
  const tipo = texto(cuerpo?.type ?? q.type ?? q.topic).toLowerCase();
  const id = texto(cuerpo?.data?.id ?? q["data.id"] ?? q.id);
  Object.assign(ctx, { tipo: tipo.slice(0, 40), mp_id: ID_MP.test(id) ? id : undefined });
  if (!id || !ID_MP.test(id)) return { resultado: "sin_id" };
  if (tipo !== "order" && tipo !== "payment") return { resultado: "evento_ignorado" }; // chargebacks, etc.

  const supabase = crearSupabase();

  // 1) Estado real en Mercado Pago
  const info = tipo === "order" ? await leerOrden(id) : await leerPago(id);
  ctx.estado_mp = info.estado;
  if (!FOLIO.test(info.folio)) return { resultado: "ajeno_a_la_tienda" };
  ctx.folio = info.folio;

  // 2) Busca el pedido por folio (external_reference)
  const pedido = datosSupabase(
    await supabase.from("pedidos").select("*").eq("folio", info.folio).maybeSingle(),
    "leer pedido"
  );
  if (!pedido) return { resultado: "sin_pedido", revisar: info.aprobado };
  if (pedido.metodo_pago !== "tarjeta") return { resultado: "pedido_no_es_tarjeta", revisar: info.aprobado };

  // Antiduplicados #1: si ya no está 'pendiente' no se vuelve a marcar ni a enviar correo
  if (pedido.estado !== "pendiente") {
    if (info.aprobado && pedido.estado === "cancelado") return { resultado: "pagado_pero_cancelado", revisar: true };
    // Un intento anterior marcó 'pagado' pero falló al descontar stock: se completa aquí
    if (info.aprobado && pedido.stock_descontado === false) {
      await descontarStock(supabase, pedido);
      return { resultado: "stock_completado" };
    }
    return { resultado: "ya_aplicado" };
  }

  // 3a) Orden cancelada o vencida sin pago: cancela el pedido pendiente
  if (!info.aprobado && info.cerrado) {
    datosSupabase(
      await supabase.from("pedidos").update({ estado: "cancelado" }).eq("id", pedido.id).eq("estado", "pendiente"),
      "cancelar pedido"
    );
    return { resultado: "cancelado" };
  }
  if (!info.aprobado) return { resultado: "sin_aprobar" }; // creada, en proceso, rechazada con reintento, etc.

  // 3b) Pago aprobado: el monto debe coincidir con el total guardado en el servidor
  if (!Number.isFinite(info.monto) || Math.abs(info.monto - Number(pedido.total)) > 0.01) {
    return { resultado: "monto_distinto", revisar: true, monto_mp: info.monto, total_pedido: Number(pedido.total) };
  }

  // Reclama el pedido de forma atómica: si dos notificaciones llegan a la vez, solo una gana
  const reclamado = datosSupabase(
    await supabase
      .from("pedidos")
      .update({ estado: "pagado", referencia_pago: info.referencia })
      .eq("id", pedido.id)
      .eq("estado", "pendiente")
      .select("id"),
    "marcar pagado"
  );
  if (!reclamado?.length) {
    // Antiduplicados #2: otra cosa cambió el pedido entre la lectura y el reclamo. Se reintenta
    // para evaluar el estado nuevo (puede haber quedado 'cancelado' con el pago aprobado).
    throw new ErrorTemporal("El pedido cambió mientras se marcaba como pagado");
  }

  // 4) Stock y 5) correo. Solo quien ganó el reclamo envía correo, así los reintentos no lo duplican;
  //    si el stock falla, el correo sale igual y el error se relanza para que Mercado Pago reintente.
  try {
    await descontarStock(supabase, pedido);
  } finally {
    await enviarCorreoPago(supabase, pedido, info);
  }
  return { resultado: "pagado" };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(200).json({ ok: true });

  const ctx = { request_id: texto(req.headers?.["x-request-id"]).slice(0, 80) || undefined };
  const inicio = Date.now();
  const responder = (status, nivel, evento, datos) => {
    log(SVC, nivel, evento, { ...ctx, ...datos, status, ms: Date.now() - inicio });
    return res.status(status).json({ ok: status === 200 });
  };

  try {
    if (!firmaValida(req)) return responder(401, "warn", "firma_invalida");
    // se espera a terminar: Vercel congela la función al responder
    const r = await procesar(req, ctx);
    return responder(200, r.revisar ? "error" : "info", r.resultado, r);
  } catch (e) {
    if (e instanceof ErrorNoAplica) {
      return responder(200, "warn", "mp_no_encontrado", { revisar: true, mp_status: e.status, error: e });
    }
    if (e instanceof ErrorTemporal) return responder(503, "error", "fallo_temporal", { error: e });
    return responder(500, "error", "excepcion_no_controlada", { error: e });
  }
}
