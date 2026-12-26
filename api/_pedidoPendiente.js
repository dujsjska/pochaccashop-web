// api/_pedidoPendiente.js — Busca el pedido de Mercado Pago sin pagar que corresponde a este mismo
// carrito, para que crear-pago.js lo reutilice en vez de duplicarlo (el guion bajo evita publicarlo).

// Cubre la vigencia habitual de una ficha de OXXO
const HORAS_REUTILIZABLE = 72;
const MAX_CANDIDATOS = 10;

const centavos = (n) => Math.round((Number(n) || 0) * 100);

// Huella de un carrito: mismas líneas, cantidades y precios, sin importar el orden
const huella = (lineas) =>
  lineas
    .map((l) => [l.producto_id, l.variante_id ?? "", Number(l.cantidad), centavos(l.precio_unitario)].join(":").toLowerCase())
    .sort()
    .join("|");

/** Devuelve el pedido 'pendiente' más reciente del usuario con las mismas líneas y cupón, o null. */
export async function buscarPedidoPendiente(supabase, { user_id, lineas, cupon_codigo }) {
  const desde = new Date(Date.now() - HORAS_REUTILIZABLE * 3600 * 1000).toISOString();
  const { data: pedidos, error } = await supabase
    .from("pedidos")
    .select("id, folio, total, descuento_mxn, cupon_codigo, referencia_pago")
    .eq("user_id", user_id)
    .eq("metodo_pago", "tarjeta")
    .eq("estado", "pendiente")
    .gte("created_at", desde)
    .order("created_at", { ascending: false })
    .limit(MAX_CANDIDATOS);
  if (error) throw error;

  const candidatos = (pedidos ?? []).filter((p) => (p.cupon_codigo || "") === (cupon_codigo || ""));
  if (!candidatos.length) return null;

  const { data: partidas, error: errPartidas } = await supabase
    .from("pedido_items")
    .select("pedido_id, producto_id, variante_id, cantidad, precio_unitario")
    .in("pedido_id", candidatos.map((p) => p.id));
  if (errPartidas) throw errPartidas;

  const buscada = huella(lineas);
  return candidatos.find((p) => huella((partidas ?? []).filter((i) => i.pedido_id === p.id)) === buscada) ?? null;
}
