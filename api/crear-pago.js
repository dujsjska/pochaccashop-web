// api/crear-pago.js — Vercel Serverless Function (ESM)
// Crea un pedido real en Supabase (metodo_pago: 'tarjeta', estado: 'pendiente') y una orden
// de Checkout Pro en Mercado Pago (API de Orders: POST /v1/orders).
// Los precios y el stock se leen SIEMPRE desde la tabla `productos` en el servidor.
// El stock NO se descuenta aquí: lo descuenta api/webhook-mp.js cuando Mercado Pago confirma el pago.
import { createClient } from "@supabase/supabase-js";
import { randomInt, randomUUID } from "node:crypto";
import { usuarioDeLaPeticion } from "./_usuario.js";

// Reglas de envío (mantenlas iguales a las de src/App.jsx y api/crear-pedido.js)
const ENVIO_GRATIS = 1500;
const COSTO_ENVIO = 99;

const MP_ORDERS_URL = "https://api.mercadopago.com/v1/orders";
const MAX_ITEMS = 50; // productos distintos por pedido
const MAX_CANTIDAD = 999; // piezas por producto (el stock real manda)
const LARGO_FOLIO = 5;
// Sin 0, O, 1 ni I para evitar confusiones al dictar o copiar el folio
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

// Todo el dinero se maneja en centavos enteros para que total_amount == suma(items) exactamente
const aCentavos = (n) => Math.round((Number(n) + Number.EPSILON) * 100);
const aMonto = (centavos) => (centavos / 100).toFixed(2); // "1234.50", formato que pide Mercado Pago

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

  // Mercado Pago exige el correo del comprador en Checkout Pro
  const cliente_correo = String(d.cliente_correo ?? "").trim().toLowerCase();
  if (!CORREO.test(cliente_correo) || cliente_correo.length > 128) {
    throw new ErrorPedido(400, "Escribe un correo válido.");
  }

  if (!Array.isArray(d.items) || d.items.length === 0 || d.items.length > MAX_ITEMS) {
    throw new ErrorPedido(400, "Tu carrito está vacío o tiene demasiados productos.");
  }

  // Une líneas repetidas del mismo producto y descarta cualquier otro dato (p. ej. precios del cliente)
  const acumulado = new Map();
  for (const it of d.items) {
    const id = String(it?.producto_id ?? "").toLowerCase();
    const cantidad = Number(it?.cantidad);
    if (!UUID.test(id) || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD) {
      throw new ErrorPedido(400, "Hay un producto inválido en tu carrito.");
    }
    acumulado.set(id, (acumulado.get(id) ?? 0) + cantidad);
  }
  const items = [...acumulado].map(([producto_id, cantidad]) => ({ producto_id, cantidad }));

  return { cliente_nombre, cliente_telefono, cliente_correo, items };
}

// URL pública del sitio para las URLs de retorno. Define SITE_URL en Vercel para fijarla
// (ej. https://pochaccashop.com); si no, se deduce del dominio al que llegó la petición.
function urlBase(req) {
  const fija = String(process.env.SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(fija)) return fija;
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!host) throw new Error("No se pudo determinar el dominio del sitio (define SITE_URL)");
  const esLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${esLocal ? "http" : "https"}://${host}`;
}

// Quita el pedido (y sus partidas) cuando no se pudo crear la orden de pago, para no dejarlo huérfano
async function revertirPedido(supabase, pedidoId) {
  const { error: e1 } = await supabase.from("pedido_items").delete().eq("pedido_id", pedidoId);
  if (e1) console.error("crear-pago: no se pudieron borrar las partidas", pedidoId, e1);
  const { error: e2 } = await supabase.from("pedidos").delete().eq("id", pedidoId);
  if (e2) console.error("crear-pago: no se pudo revertir el pedido", pedidoId, e2);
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

  // La service role salta RLS: solo vive en el servidor, nunca en el navegador
  const supabase = createClient(url, llave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    // Comprar requiere cuenta: sin un token válido no se lee ni se escribe nada más
    const user_id = await usuarioDeLaPeticion(req, supabase);
    if (!user_id) throw new ErrorPedido(401, "Inicia sesión para completar tu compra.");

    const { cliente_nombre, cliente_telefono, cliente_correo, items } = validarEntrada(req.body);

    // 1) Lee precios y stock reales desde la base de datos
    const ids = items.map((i) => i.producto_id);
    const { data: productos, error: errProductos } = await supabase
      .from("productos")
      .select("id, nombre, precio, stock, activo")
      .in("id", ids);
    if (errProductos) throw errProductos;

    const porId = new Map((productos ?? []).map((p) => [String(p.id).toLowerCase(), p]));
    const problemas = [];
    const lineas = [];
    let subtotalC = 0;

    for (const it of items) {
      const p = porId.get(it.producto_id);
      const precio = Number(p?.precio);
      if (!p || !p.activo || !Number.isFinite(precio) || precio <= 0) {
        problemas.push("un producto de tu carrito ya no está disponible");
        continue;
      }
      const stock = Math.max(0, Math.floor(Number(p.stock) || 0));
      if (stock < it.cantidad) {
        problemas.push(stock === 0 ? `${p.nombre}: agotado` : `${p.nombre}: solo quedan ${stock}`);
        continue;
      }
      const precioC = aCentavos(precio);
      subtotalC += precioC * it.cantidad;
      lineas.push({
        producto_id: it.producto_id,
        cantidad: it.cantidad,
        precio_unitario: precioC / 100,
        _nombre: String(p.nombre ?? "Producto").trim() || "Producto",
        _precioC: precioC,
      });
    }

    if (problemas.length) {
      throw new ErrorPedido(409, `Cambió el inventario: ${[...new Set(problemas)].join("; ")}. Revisa tu carrito.`);
    }

    // 2) Total calculado en el servidor (subtotal + envío)
    const envioC = subtotalC >= ENVIO_GRATIS * 100 ? 0 : COSTO_ENVIO * 100;
    const totalC = subtotalC + envioC;
    const total = totalC / 100;

    // 3) Inserta el pedido con folio único (reintenta si el folio ya existe)
    let pedido = null;
    for (let intento = 0; intento < 5; intento++) {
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
        })
        .select("id, folio")
        .single();
      if (!error) { pedido = data; break; }
      if (error.code !== "23505") throw error; // 23505 = folio duplicado
    }
    if (!pedido) throw new Error("No se pudo generar un folio único");

    // 4) Inserta las partidas; si falla, elimina el pedido para no dejarlo huérfano
    const { error: errItems } = await supabase
      .from("pedido_items")
      .insert(lineas.map(({ producto_id, cantidad, precio_unitario }) => ({
        pedido_id: pedido.id, producto_id, cantidad, precio_unitario,
      })));
    if (errItems) {
      await revertirPedido(supabase, pedido.id);
      throw errItems;
    }

    // 5) Crea la orden de Checkout Pro en Mercado Pago (API de Orders, processing_mode "manual")
    let base;
    try { base = urlBase(req); } catch (e) { await revertirPedido(supabase, pedido.id); throw e; }
    const retorno = (estado) => `${base}/?pago=${estado}&folio=${encodeURIComponent(pedido.folio)}`;

    const itemsMP = lineas.map((l) => ({
      title: l._nombre.slice(0, 256),
      quantity: l.cantidad,
      unit_price: aMonto(l._precioC),
    }));
    if (envioC > 0) itemsMP.push({ title: "Envío", quantity: 1, unit_price: aMonto(envioC) });

    const partes = cliente_nombre.split(" ");
    const ordenMP = {
      type: "online",
      processing_mode: "manual",
      total_amount: aMonto(totalC), // debe ser igual a la suma de unit_price × quantity
      external_reference: pedido.folio, // máx. 64 caracteres: letras, números, "-" y "_"
      description: `Pedido ${pedido.folio} - PochaccaShop`,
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
        signal: AbortSignal.timeout(20000),
      });
      datosMP = await respMP.json().catch(() => null);
    } catch (e) {
      await revertirPedido(supabase, pedido.id);
      console.error("crear-pago: no se pudo conectar con Mercado Pago", e);
      throw new ErrorPedido(502, "No pudimos conectar con Mercado Pago. Inténtalo de nuevo.", { causa: e?.message });
    }

    const checkoutUrl = datosMP?.checkout_url;
    if (!respMP.ok || typeof checkoutUrl !== "string" || !/^https:\/\//i.test(checkoutUrl)) {
      await revertirPedido(supabase, pedido.id);
      console.error("crear-pago: Mercado Pago rechazó la orden", respMP.status, JSON.stringify(datosMP));
      throw new ErrorPedido(502, "No pudimos iniciar el pago con Mercado Pago. Inténtalo de nuevo.", {
        status: respMP.status,
        mercadopago: datosMP,
      });
    }

    // 6) Guarda el ID de la orden de Mercado Pago (no es crítico: el webhook localiza el pedido por folio)
    const { error: errRef } = await supabase
      .from("pedidos")
      .update({ referencia_pago: String(datosMP.id ?? "") || null })
      .eq("id", pedido.id);
    if (errRef) console.error("crear-pago: no se pudo guardar referencia_pago", pedido.id, errRef);

    // El stock NO se descuenta todavía: se hará en api/webhook-mp.js al confirmarse el pago
    return res.status(201).json({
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
