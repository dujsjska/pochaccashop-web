// api/crear-pago.js
import { createClient } from "@supabase/supabase-js";
import { randomInt, randomUUID } from "node:crypto";
import { usuarioDeLaPeticion } from "./_usuario.js";
import { cargarVariantes, resolverLinea } from "./_variantes.js";
import { validarDireccion, resumenEnvio } from "./_direccion.js";
import { calcularMayoreo } from "../src/utils/mayoreo.js";
import { consultarCupon, normalizarCodigo } from "./_cupones.js";
import { buscarPedidoPendiente } from "./_pedidoPendiente.js";
import { reservarStock } from "./_reserva.js";
import { cambioDeTotal } from "./_total.js";
import { ErrorNoAplica, leerOrden, sinCuerpo } from "./_mp.js";

const ENVIO_GRATIS = 1500;
const COSTO_ENVIO = 99;

const MP_ORDERS_URL = "https://api.mercadopago.com/v1/orders";
// Entre las dos llamadas suman 15 s como máximo; el resto de maxDuration (30 s, en vercel.json)
// queda para Supabase y para revertir el pedido antes de que Vercel corte la función
const TIMEOUT_CONSULTA_MP = 5000;
const TIMEOUT_CREAR_ORDEN_MP = 10000;
const MENSAJE_TIMEOUT_MP = "Mercado Pago está tardando demasiado en responder. Inténtalo de nuevo en unos minutos.";
const MENSAJE_SIN_CONEXION_MP = "No pudimos conectar con Mercado Pago. Inténtalo de nuevo.";
const MAX_ITEMS = 50;
const MAX_CANTIDAD = 999;
const LARGO_FOLIO = 5;
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class ErrorPedido extends Error {
  constructor(status, mensaje, debug) {
    super(mensaje);
    this.status = status;
    this.debug = debug;
  }
}

const aCentavos = (n) => Math.round((Number(n) + Number.EPSILON) * 100);
const aMonto = (centavos) => (centavos / 100).toFixed(2);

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

  const cliente_correo = String(d.cliente_correo ?? "").trim().toLowerCase();
  if (!CORREO.test(cliente_correo) || cliente_correo.length > 128) {
    throw new ErrorPedido(400, "Escribe un correo válido.");
  }

  if (!Array.isArray(d.items) || d.items.length === 0 || d.items.length > MAX_ITEMS) {
    throw new ErrorPedido(400, "Tu carrito está vacío o tiene demasiados productos.");
  }

  const { direccion: direccion_envio, problema } = validarDireccion(d.direccion_envio);
  if (problema) throw new ErrorPedido(400, problema);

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

  // Solo se toma el código: el descuento lo calcula el servidor
  const cupon_codigo = normalizarCodigo(d.cupon_codigo);

  return { cliente_nombre, cliente_telefono, cliente_correo, direccion_envio, items, cupon_codigo };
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

    const { cliente_nombre, cliente_telefono, cliente_correo, direccion_envio, items, cupon_codigo } = validarEntrada(req.body);

    const ids = [...new Set(items.map((i) => i.producto_id))];
    const { data: productos, error: errProductos } = await supabase
      .from("productos")
      .select("id, nombre, precio, stock, activo, precios_mayoreo(cantidad_minima, precio_unitario)")
      .in("id", ids);
    if (errProductos) throw errProductos;

    const variantesPorProducto = await cargarVariantes(supabase, ids);

    const porId = new Map((productos ?? []).map((p) => [String(p.id).toLowerCase(), p]));
    const problemas = [];
    const lineas = [];
    let subtotalC = 0;

    for (const it of items) {
      const p = porId.get(it.producto_id);
      const precioBase = Number(p?.precio);
      if (!p || !p.activo || !Number.isFinite(precioBase) || precioBase <= 0) {
        problemas.push("un producto de tu carrito ya no está disponible");
        continue;
      }

      // Mismas reglas que crear-pedido.js (incluye exigir opción si hay variantes activas)
      const r = resolverLinea(p, variantesPorProducto.get(it.producto_id) ?? [], it);
      if (r.problema) {
        problemas.push(r.problema);
        continue;
      }
      if (r.stock < it.cantidad) {
        problemas.push(r.stock === 0 ? `${r.titulo}: agotado` : `${r.titulo}: solo quedan ${r.stock}`);
        continue;
      }

      // Escalón según las piezas de ESTA línea; nunca sube el precio base
      const { precioUnitario } = calcularMayoreo({
        precioBase: r.precio,
        precios_mayoreo: p.precios_mayoreo,
        cantidad: it.cantidad,
      });
      const precioC = aCentavos(precioUnitario);
      subtotalC += precioC * it.cantidad;
      lineas.push({
        producto_id: it.producto_id,
        cantidad: it.cantidad,
        precio_unitario: precioC / 100,
        ...(r.variante ? { variante_id: r.variante.id, variante_nombre: r.variante.nombre } : {}),
        _nombre: String(r.titulo || "Producto"),
        _precioC: precioC,
      });
    }

    if (problemas.length) {
      throw new ErrorPedido(409, `Cambió el inventario: ${[...new Set(problemas)].join("; ")}. Revisa tu carrito.`);
    }

    const envioC = subtotalC >= ENVIO_GRATIS * 100 ? 0 : COSTO_ENVIO * 100;
    // Idempotencia: si volvió de Mercado Pago sin pagar, se reutiliza su pedido pendiente
    let previo = await buscarPedidoPendiente(supabase, { user_id, lineas, cupon_codigo });
    const orden = previo ? await ordenAnterior(previo.referencia_pago) : null;
    if (orden?.aprobado) {
      throw new ErrorPedido(409, `Ya recibimos el pago del pedido ${previo.folio} y lo estamos confirmando. No vuelvas a pagarlo.`);
    }
    if (orden?.cerrado) previo = null; // orden vencida o cancelada: se empieza un pedido nuevo

    let descuentoC = 0;
    if (cupon_codigo) {
      const cupon = await consultarCupon(supabase, cupon_codigo, subtotalC / 100, { usoPropio: Boolean(previo) });
      if (!cupon.valido) throw new ErrorPedido(422, cupon.mensaje);
      descuentoC = aCentavos(cupon.descuento);
    }
    // El envío gratis se decide con el subtotal antes del cupón
    const totalC = subtotalC - descuentoC + envioC;
    const total = totalC / 100;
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

    for (let intento = 0; !pedido && intento < 5; intento++) {
      const { data, error } = await supabase
        .from("pedidos")
        .insert({
          folio: generarFolio(),
          cliente_nombre,
          cliente_telefono,
          metodo_pago: "tarjeta",
          estado: "pendiente",
          total,
          user_id,
          direccion_envio,
          ...(cupon_codigo ? { cupon_codigo, descuento_mxn: descuentoC / 100 } : {}),
        })
        .select("id, folio")
        .single();
      if (!error) { pedido = data; break; }
      // El trigger de la base rechaza el pedido si el cupón se agotó justo ahora
      if (error.message?.includes("CUPON_NO_DISPONIBLE")) throw new ErrorPedido(422, "Tu cupón se agotó o dejó de estar disponible. Quítalo o usa otro.");
      if (error.code !== "23505") throw error;
    }
    if (!pedido) throw new Error("No se pudo generar un folio único");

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
