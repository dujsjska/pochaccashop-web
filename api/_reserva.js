// api/_reserva.js — Reserva temporal de stock, compartida por crear-pedido.js y crear-pago.js
// (el guion bajo evita que Vercel lo publique como endpoint).
// La validación y el apartado ocurren en la base, en una sola transacción (reservar_stock_pedido).

// Horas que un pedido sin pagar mantiene apartadas sus piezas
export const HORAS_RESERVA = { spei: 24, tarjeta: 24 };

/**
 * Aparta el stock de las partidas ya guardadas del pedido.
 * `lineas`: [{ producto_id, variante_id?, titulo }] para nombrar lo que falte.
 * Devuelve null si quedó apartado, o el texto de lo que ya no alcanza. Lanza si la base falla.
 */
export async function reservarStock(supabase, pedidoId, metodo, lineas) {
  const { data, error } = await supabase.rpc("reservar_stock_pedido", {
    p_pedido: pedidoId,
    p_horas: HORAS_RESERVA[metodo],
  });
  if (error) throw error;
  if (data?.ok) return null;

  const llave = (l) => `${l.producto_id}:${l.variante_id ?? ""}`.toLowerCase();
  const titulos = new Map(lineas.map((l) => [llave(l), l.titulo]));
  return (data?.faltantes ?? [])
    .map((f) => {
      const titulo = titulos.get(llave(f)) ?? "un producto de tu carrito";
      return f.disponible > 0 ? `${titulo}: solo quedan ${f.disponible}` : `${titulo}: agotado`;
    })
    .join("; ");
}
