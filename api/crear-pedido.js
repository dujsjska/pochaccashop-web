// api/crear-pedido.js — Vercel Serverless Function (ESM)
// Crea un pedido real en Supabase pagado por Transferencia SPEI.
// Los precios y el stock se leen SIEMPRE desde la tabla `productos` en el servidor
// (o desde `producto_variantes` cuando el ítem trae `variante_id`).
// El precio de mayoreo se recalcula aquí con `precios_mayoreo`, por línea (producto o variante).
// El stock NO se descuenta aquí: se aparta por unas horas y se descuenta cuando se confirme el pago.
// Tras registrar el pedido se envía (best effort) un correo de confirmación con Resend.
import { createClient } from "@supabase/supabase-js";
import { usuarioDeLaPeticion } from "./_usuario.js";
import { consultarCupon } from "./_cupones.js";
import { reservarStock } from "./_reserva.js";
import { cambioDeTotal } from "./_total.js";
import {
  ErrorPedido,
  redondear,
  validarEntrada,
  cotizarCarrito,
  partida,
  costoEnvio,
  calcularTotal,
  insertarPedido,
} from "./_pedidos.js";
import {
  enviarCorreo,
  plantillaPedidoSPEI,
  normalizarCorreo,
  correoDeUsuario,
  datosSPEIdeEntorno,
} from "./_correo.js";

// Reglas propias de SPEI: el correo es opcional
function validarPropios(d) {
  if (d.metodo_pago !== "spei") {
    throw new ErrorPedido(400, "Por ahora solo está disponible la transferencia SPEI.");
  }
  // Si viene inválido NO se rechaza el pedido, simplemente no se enviará correo al capturado
  return { cliente_correo: normalizarCorreo(d.cliente_correo ?? d.correo ?? d.email) };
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

    const { cliente_nombre, cliente_telefono, cliente_correo, direccion_envio, items, cupon_codigo } = validarEntrada(req.body, validarPropios);

    // 1) Lee precios y stock reales desde la base de datos
    const cotizadas = await cotizarCarrito(supabase, items);
    const lineas = cotizadas.map((c) => partida(c, c.precioUnitario));
    // Solo para el correo (nombre legible); no se inserta en la BD
    const lineasCorreo = cotizadas.map(({ item, variante, titulo, precioUnitario }) => (
      { producto_id: item.producto_id, variante_id: variante?.id, nombre: titulo, cantidad: item.cantidad, precio_unitario: precioUnitario }
    ));

    // 2) Total calculado en el servidor (subtotal + envío)
    const subtotal = redondear(cotizadas.reduce((s, c) => s + c.precioUnitario * c.item.cantidad, 0));
    const envio = costoEnvio(subtotal);
    let descuento = 0;
    if (cupon_codigo) {
      const cupon = await consultarCupon(supabase, cupon_codigo, subtotal, { usuario: user_id });
      if (!cupon.valido) throw new ErrorPedido(422, cupon.mensaje);
      descuento = cupon.descuento;
    }
    const total = calcularTotal(subtotal, descuento, envio);
    // Antes de escribir nada: si el cliente vio otro total, debe revisarlo
    const cambio = cambioDeTotal(req.body, total);
    if (cambio) return res.status(409).json(cambio);

    // 3) Inserta el pedido con folio único
    const pedido = await insertarPedido(supabase, {
      cliente_nombre,
      cliente_telefono,
      metodo_pago: "spei",
      total,
      user_id,
      direccion_envio,
      ...(cupon_codigo ? { cupon_codigo, descuento_mxn: descuento } : {}),
    });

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

    // Los mismos datos bancarios van al correo y a la pantalla de confirmación
    const spei = datosSPEIdeEntorno();
    if (!spei.banco || !spei.titular || !spei.clabe) console.error("crear-pedido: faltan SPEI_BANCO, SPEI_TITULAR o SPEI_CLABE");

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
          spei,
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

    return res.status(201).json({ ok: true, folio: pedido.folio, total, pedido_id: pedido.id, spei });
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
