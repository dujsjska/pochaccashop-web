// api/crear-pago.js
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { usuarioDeLaPeticion } from "./_usuario.js";
import { resumenEnvio } from "./_direccion.js";
import { consultarCupon } from "./_cupones.js";
import { buscarPedidoPendiente } from "./_pedidoPendiente.js";
import { reservarStock } from "./_reserva.js";
import { cambioDeTotal } from "./_total.js";
import { ErrorNoAplica, leerOrden, sinCuerpo } from "./_mp.js";
import {
  ErrorPedido,
  validarEntrada,
  cotizarCarrito,
  partida,
  costoEnvio,
  calcularTotal,
  insertarPedido,
} from "./_pedidos.js";

const MP_ORDERS_URL = "https://api.mercadopago.com/v1/orders";
// Entre las dos llamadas suman 15 s como máximo; el resto de maxDuration (30 s, en vercel.json)
// queda para Supabase y para revertir el pedido antes de que Vercel corte la función
const TIMEOUT_CONSULTA_MP = 5000;
const TIMEOUT_CREAR_ORDEN_MP = 10000;
const MENSAJE_TIMEOUT_MP = "Mercado Pago está tardando demasiado en responder. Inténtalo de nuevo en unos minutos.";
const MENSAJE_SIN_CONEXION_MP = "No pudimos conectar con Mercado Pago. Inténtalo de nuevo.";
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const aCentavos = (n) => Math.round((Number(n) + Number.EPSILON) * 100);
const aMonto = (centavos) => (centavos / 100).toFixed(2);

// Reglas propias del pago con Mercado Pago: el correo es obligatorio
function validarPropios(d) {
  const cliente_correo = String(d.cliente_correo ?? "").trim().toLowerCase();
  if (!CORREO.test(cliente_correo) || cliente_correo.length > 128) {
    throw new ErrorPedido(400, "Escribe un correo válido.");
  }
  return { cliente_correo };
}

function urlBase(req) {
  const fija = String(process.env.SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(fija)) return fija;
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!host) throw new Error("No se pudo determinar el dominio del sitio (define SITE_URL)");
  const esLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${esLocal ? "http" : "https"}://${host}`;
}

async function revertirPedido(supabase, pedidoId) {
  const { error: e1 } = await supabase.from("pedido_items").delete().eq("pedido_id", pedidoId);
  if (e1) console.error("crear-pago: no se pudieron borrar las partidas", pedidoId, e1);
  const { error: e2 } = await supabase.from("pedidos").delete().eq("id", pedidoId);
  if (e2) console.error("crear-pago: no se pudo revertir el pedido", pedidoId, e2);
}

// Estado en Mercado Pago de la última orden de un pedido pendiente (null si no hay o no existe)
async function ordenAnterior(referencia) {
  if (!String(referencia ?? "").startsWith("ORD")) return null;
  try {
    return await leerOrden(referencia, { timeoutMs: TIMEOUT_CONSULTA_MP });
  } catch (e) {
    if (e instanceof ErrorNoAplica) return null;
    console.error("crear-pago: no se pudo consultar la orden anterior", referencia, e);
    throw errorConexionMP(e.cause ?? e);
  }
}

// 504 si se agotó el tiempo, 502 para cualquier otro fallo de red
function errorConexionMP(e) {
  const agotado = e?.name === "TimeoutError";
  return new ErrorPedido(agotado ? 504 : 502, agotado ? MENSAJE_TIMEOUT_MP : MENSAJE_SIN_CONEXION_MP, { causa: e?.message });
}

const conDebug = process.env.DEBUG_PAGOS === "1";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }

  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const tokenMP = process.env.MP_ACCESS_TOKEN;
  if (!url || !llave || !tokenMP) {
    console.error("crear-pago: faltan VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o MP_ACCESS_TOKEN");
    return res.status(500).json({ ok: false, error: "El servidor no está configurado. Inténtalo más tarde." });
  }

  const supabase = createClient(url, llave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const user_id = await usuarioDeLaPeticion(req, supabase);
    if (!user_id) throw new ErrorPedido(401, "Inicia sesión para completar tu compra.");

    const { cliente_nombre, cliente_telefono, cliente_correo, direccion_envio, items, cupon_codigo } = validarEntrada(req.body, validarPropios);

    // En centavos: es lo que se le manda a Mercado Pago
    let subtotalC = 0;
    const lineas = (await cotizarCarrito(supabase, items)).map((c) => {
      const precioC = aCentavos(c.precioUnitario);
      subtotalC += precioC * c.item.cantidad;
      return { ...partida(c, precioC / 100), _nombre: String(c.titulo || "Producto"), _precioC: precioC };
    });

    const envio = costoEnvio(subtotalC / 100);
    const envioC = envio * 100;
    // Idempotencia: si volvió de Mercado Pago sin pagar, se reutiliza su pedido pendiente
    let previo = await buscarPedidoPendiente(supabase, { user_id, lineas, cupon_codigo });
    const orden = previo ? await ordenAnterior(previo.referencia_pago) : null;
    if (orden?.aprobado) {
      throw new ErrorPedido(409, `Ya recibimos el pago del pedido ${previo.folio} y lo estamos confirmando. No vuelvas a pagarlo.`);
    }
    if (orden?.cerrado) previo = null; // orden vencida o cancelada: se empieza un pedido nuevo

    let descuentoC = 0;
    if (cupon_codigo) {
      const cupon = await consultarCupon(supabase, cupon_codigo, subtotalC / 100, { usuario: user_id, pedidoPropio: previo?.id });
      if (!cupon.valido) throw new ErrorPedido(422, cupon.mensaje);
      descuentoC = aCentavos(cupon.descuento);
    }
    const total = calcularTotal(subtotalC / 100, descuentoC / 100, envio);
    const totalC = aCentavos(total);
    // Antes de escribir o cobrar: si el cliente vio otro total, debe revisarlo
    const cambio = cambioDeTotal(req.body, total);
    if (cambio) return res.status(409).json(cambio);

    // El total puede diferir si cambiaron el cupón o el envío: entonces ya no es el mismo pedido
    if (previo && (aCentavos(previo.total) !== totalC || aCentavos(previo.descuento_mxn) !== descuentoC)) previo = null;

    let pedido = null;
    if (previo) {
      // Se actualizan contacto y dirección; el filtro por estado evita tocar un pedido recién pagado
      const { data, error } = await supabase
        .from("pedidos")
        .update({ cliente_nombre, cliente_telefono, direccion_envio })
        .eq("id", previo.id)
        .eq("estado", "pendiente")
        .select("id, folio")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new ErrorPedido(409, `El pedido ${previo.folio} acaba de cambiar. Revisa su estado antes de pagar de nuevo.`);
      pedido = data;
    }
    const reutilizado = Boolean(pedido);
    // Solo se revierte un pedido creado en esta solicitud, nunca el reutilizado
    const revertir = () => (reutilizado ? null : revertirPedido(supabase, pedido.id));

    pedido ??= await insertarPedido(supabase, {
      cliente_nombre,
      cliente_telefono,
      metodo_pago: "tarjeta",
      total,
      user_id,
      direccion_envio,
      ...(cupon_codigo ? { cupon_codigo, descuento_mxn: descuentoC / 100 } : {}),
    });

    const { error: errItems } = reutilizado
      ? { error: null }
      : await supabase
          .from("pedido_items")
          .insert(lineas.map(({ _nombre, _precioC, ...l }) => ({ pedido_id: pedido.id, ...l })));
    if (errItems) {
      await revertir();
      throw errItems;
    }

    // Validación atómica y apartado antes de crear la orden de cobro; también renueva al reintentar
    let faltante;
    try {
      faltante = await reservarStock(supabase, pedido.id, "tarjeta",
        lineas.map((l) => ({ producto_id: l.producto_id, variante_id: l.variante_id, titulo: l._nombre })));
    } catch (e) {
      await revertir();
      throw e;
    }
    if (faltante) {
      await revertir();
      throw new ErrorPedido(409, `Cambió el inventario: ${faltante}. Revisa tu carrito.`);
    }

    let base;
    try { base = urlBase(req); } catch (e) { await revertir(); throw e; }
    const retorno = (estado) => `${base}/?pago=${estado}&folio=${encodeURIComponent(pedido.folio)}`;

    // Con cupón se manda una sola línea ya descontada: así la suma cuadra al centavo con total_amount
    const itemsMP = descuentoC > 0
      ? [{
          title: `Pedido ${pedido.folio} con cupón ${cupon_codigo}`.slice(0, 256),
          quantity: 1,
          unit_price: aMonto(subtotalC - descuentoC),
        }]
      : lineas.map((l) => ({
          title: l._nombre.slice(0, 256),
          quantity: l.cantidad,
          unit_price: aMonto(l._precioC),
        }));
    if (envioC > 0) itemsMP.push({ title: "Envío", quantity: 1, unit_price: aMonto(envioC) });

    const partes = cliente_nombre.split(" ");
    const ordenMP = {
      type: "online",
      processing_mode: "manual",
      total_amount: aMonto(totalC),
      external_reference: pedido.folio,
      description: `Pedido ${pedido.folio} - PochaccaShop${resumenEnvio(direccion_envio)}`.slice(0, 150),
      payer: {
        email: cliente_correo,
        first_name: partes[0].slice(0, 50),
        ...(partes.length > 1 ? { last_name: partes.slice(1).join(" ").slice(0, 50) } : {}),
      },
      config: {
        online: {
          success_url: retorno("exito"),
          pending_url: retorno("pendiente"),
          failure_url: retorno("fallo"),
          auto_return: "approved",
        },
      },
      items: itemsMP,
    };

    let respMP, datosMP;
    try {
      respMP = await fetch(MP_ORDERS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenMP}`,
          "X-Idempotency-Key": randomUUID(),
        },
        body: JSON.stringify(ordenMP),
        signal: AbortSignal.timeout(TIMEOUT_CREAR_ORDEN_MP),
      });
      datosMP = await respMP.json().catch(sinCuerpo);
    } catch (e) {
      // Aunque Mercado Pago llegara a crear la orden, el cliente nunca recibió su checkout_url y no
      // puede pagarla: es seguro borrar el pedido nuevo. El folio queda en el log para rastrearla.
      await revertir();
      console.error("crear-pago: no se obtuvo respuesta de Mercado Pago", pedido.folio, e);
      throw errorConexionMP(e);
    }

    const checkoutUrl = datosMP?.checkout_url;
    if (!respMP.ok || typeof checkoutUrl !== "string" || !/^https:\/\//i.test(checkoutUrl)) {
      await revertir();
      console.error("crear-pago: Mercado Pago rechazó la orden", respMP.status, JSON.stringify(datosMP));
      throw new ErrorPedido(502, "No pudimos iniciar el pago con Mercado Pago. Inténtalo de nuevo.", {
        status: respMP.status,
        mercadopago: datosMP,
      });
    }

    const { error: errRef } = await supabase
      .from("pedidos")
      .update({ referencia_pago: String(datosMP.id ?? "") || null })
      .eq("id", pedido.id);
    if (errRef) console.error("crear-pago: no se pudo guardar referencia_pago", pedido.id, errRef);

    return res.status(reutilizado ? 200 : 201).json({
      ok: true,
      folio: pedido.folio,
      total,
      pedido_id: pedido.id,
      checkout_url: checkoutUrl,
    });
  } catch (e) {
    if (e instanceof ErrorPedido) {
      return res.status(e.status).json({
        ok: false,
        error: e.message,
        ...(conDebug && e.debug ? { debug: e.debug } : {}),
      });
    }
    console.error("crear-pago:", e);
    return res.status(500).json({
      ok: false,
      error: "No se pudo registrar tu pedido. Inténtalo de nuevo.",
      ...(conDebug
        ? { debug: { name: e?.name, message: e?.message, code: e?.code, details: e?.details, hint: e?.hint } }
        : {}),
    });
  }
}
