// api/crear-pedido.js — Vercel Serverless Function (ESM)
// Crea un pedido real en Supabase pagado por Transferencia SPEI.
// Los precios y el stock se leen SIEMPRE desde la tabla `productos` en el servidor
// (o desde `producto_variantes` cuando el ítem trae `variante_id`).
// El precio de mayoreo se recalcula aquí con `precios_mayoreo`, por línea (producto o variante).
// El stock NO se descuenta aquí: se aparta por unas horas y se descuenta cuando se confirme el pago.
// Tras registrar el pedido se envía (best effort) un correo de confirmación con Resend.
import { createClient } from "@supabase/supabase-js";
import { usuarioDeLaPeticion } from "./_usuario.js";
import { randomInt } from "node:crypto";
import { UUID, normalizarVarianteId, llaveLinea, cargarVariantes, resolverLinea } from "./_variantes.js";
import { validarDireccion } from "./_direccion.js";
import { calcularMayoreo } from "../src/utils/mayoreo.js";
import { consultarCupon, normalizarCodigo, rechazoDeBase } from "./_cupones.js";
import { reservarStock } from "./_reserva.js";
import { cambioDeTotal } from "./_total.js";
import {
  enviarCorreo,
  plantillaPedidoSPEI,
  normalizarCorreo,
  correoDeUsuario,
  datosSPEIdeEntorno,
} from "./_correo.js";

// Reglas de envío (mantenlas iguales a las de src/config/tienda.js)
const ENVIO_GRATIS = 1500;
const COSTO_ENVIO = 99;

const MAX_ITEMS = 50; // productos distintos por pedido
const MAX_CANTIDAD = 999; // piezas por producto (el stock real manda)
const LARGO_FOLIO = 5;
// Sin 0, O, 1 ni I para evitar confusiones al dictar o copiar el folio
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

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

  const { direccion: direccion_envio, problema } = validarDireccion(d.direccion_envio);
  if (problema) throw new ErrorPedido(400, problema);

  // Correo opcional: si viene inválido NO se rechaza el pedido, simplemente no se enviará correo al capturado
  const cliente_correo = normalizarCorreo(d.cliente_correo ?? d.correo ?? d.email);

  // Une líneas repetidas del mismo producto + variante y descarta cualquier otro dato (p. ej. precios del cliente)
  const acumulado = new Map();
  for (const it of d.items) {
    const id = String(it?.producto_id ?? "").toLowerCase();
    const variante_id = normalizarVarianteId(it?.variante_id); // null = producto simple, false = inválido
    const cantidad = Number(it?.cantidad);
    if (!UUID.test(id) || variante_id === false || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD) {
      throw new ErrorPedido(400, "Hay un producto inválido en tu carrito.");
    }
    const llave = llaveLinea(id, variante_id);
    acumulado.set(llave, { producto_id: id, variante_id, cantidad: (acumulado.get(llave)?.cantidad ?? 0) + cantidad });
  }
  const items = [...acumulado.values()];

  // Solo se toma el código: el descuento lo calcula el servidor
  const cupon_codigo = normalizarCodigo(d.cupon_codigo);

  return { cliente_nombre, cliente_telefono, cliente_correo, direccion_envio, items, cupon_codigo };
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

  // La service role salta RLS: solo vive en el servidor, nunca en el navegador
  const supabase = createClient(url, llave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    // Comprar requiere cuenta: sin un token válido no se lee ni se escribe nada más
    const user_id = await usuarioDeLaPeticion(req, supabase);
    if (!user_id) throw new ErrorPedido(401, "Inicia sesión para completar tu compra.");

    const { cliente_nombre, cliente_telefono, cliente_correo, direccion_envio, items, cupon_codigo } = validarEntrada(req.body);

    // 1) Lee precios y stock reales desde la base de datos (productos, mayoreo y, si aplica, variantes)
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
    const lineasCorreo = []; // solo para el correo (nombre legible); no se inserta en la BD
    let subtotal = 0;

    for (const it of items) {
      const p = porId.get(it.producto_id);
      const precioBase = Number(p?.precio);
      if (!p || !p.activo || !Number.isFinite(precioBase) || precioBase <= 0) {
        problemas.push("un producto de tu carrito ya no está disponible");
        continue;
      }
      // Precio y stock salen de la variante (si el ítem la trae) o del producto; nunca del cliente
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
      subtotal += precioUnitario * it.cantidad;
      lineas.push({
        producto_id: it.producto_id,
        cantidad: it.cantidad,
        precio_unitario: precioUnitario,
        // Solo las líneas con variante llevan estas columnas: los productos simples se insertan igual que antes
        ...(r.variante ? { variante_id: r.variante.id, variante_nombre: r.variante.nombre } : {}),
      });
      lineasCorreo.push({ producto_id: it.producto_id, variante_id: r.variante?.id, nombre: r.titulo, cantidad: it.cantidad, precio_unitario: precioUnitario });
    }

    if (problemas.length) {
      throw new ErrorPedido(409, `Cambió el inventario: ${[...new Set(problemas)].join("; ")}. Revisa tu carrito.`);
    }

    // 2) Total calculado en el servidor (subtotal + envío)
    subtotal = redondear(subtotal);
    const envio = subtotal >= ENVIO_GRATIS ? 0 : COSTO_ENVIO;
    let descuento = 0;
    if (cupon_codigo) {
      const cupon = await consultarCupon(supabase, cupon_codigo, subtotal, { usuario: user_id });
      if (!cupon.valido) throw new ErrorPedido(422, cupon.mensaje);
      descuento = cupon.descuento;
    }
    // El envío gratis se decide con el subtotal antes del cupón
    const total = redondear(subtotal - descuento + envio);
    // Antes de escribir nada: si el cliente vio otro total, debe revisarlo
    const cambio = cambioDeTotal(req.body, total);
    if (cambio) return res.status(409).json(cambio);

    // 3) Inserta el pedido con folio único (reintenta si el folio ya existe)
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
          direccion_envio,
          ...(cupon_codigo ? { cupon_codigo, descuento_mxn: descuento } : {}),
        })
        .select("id, folio")
        .single();
      if (!error) { pedido = data; break; }
      // El trigger de la base rechaza el pedido si el cupón se agotó o el cliente llegó a su límite
      const sinCupon = rechazoDeBase(error);
      if (sinCupon) throw new ErrorPedido(422, sinCupon);
      if (error.code !== "23505") throw error; // 23505 = folio duplicado
    }
    if (!pedido) throw new Error("No se pudo generar un folio único");

    // 4) Inserta las partidas; si falla, elimina el pedido para no dejarlo huérfano
    const revertir = async () => {
      const { error } = await supabase.from("pedidos").delete().eq("id", pedido.id);
      if (error) console.error("crear-pedido: no se pudo revertir el pedido", pedido.id, error);
    };
    const { error: errItems } = await supabase
      .from("pedido_items")
      .insert(lineas.map((l) => ({ pedido_id: pedido.id, ...l })));
    if (errItems) {
      await revertir();
      throw errItems;
    }

    // 5) Valida y aparta el stock en una sola transacción. El descuento se hará al confirmar el pago
    let faltante;
    try {
      faltante = await reservarStock(supabase, pedido.id, "spei",
        lineasCorreo.map((l) => ({ producto_id: l.producto_id, variante_id: l.variante_id, titulo: l.nombre })));
    } catch (e) {
      await revertir();
      throw e;
    }
    if (faltante) {
      await revertir();
      throw new ErrorPedido(409, `Cambió el inventario: ${faltante}. Revisa tu carrito.`);
    }

    // 6) Correo de confirmación (best effort): cualquier fallo se registra y NO afecta al pedido ya creado.
    //    Se espera (await) porque Vercel congela la función en cuanto se envía la respuesta.
    try {
      const destino = cliente_correo ?? (await correoDeUsuario(supabase, user_id));
      if (destino) {
        const correo = plantillaPedidoSPEI({
          folio: pedido.folio,
          nombre: cliente_nombre,
          items: lineasCorreo,
          subtotal,
          envio,
          descuento,
          cupon: cupon_codigo,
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
      // El detalle interno solo sale con DEBUG_PAGOS=1, igual que en crear-pago.js
      ...(process.env.DEBUG_PAGOS === "1"
        ? { debug: { name: e?.name, message: e?.message, code: e?.code, details: e?.details, hint: e?.hint } }
        : {}),
    });
  }
}
