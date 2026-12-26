// api/_total.js — Compara el total que vio el cliente con el calculado en el servidor,
// compartido por crear-pedido.js y crear-pago.js (el guion bajo evita publicarlo como endpoint)

const aCentavos = (n) => Math.round((Number(n) + Number.EPSILON) * 100);

// null si coincide; si no, el cuerpo de la respuesta 409. El total del cliente nunca se usa para cobrar.
// Sin total_esperado (pestaña abierta con la versión anterior de la tienda) no se compara.
export function cambioDeTotal(body, total) {
  let d = body;
  if (typeof d === "string") {
    try { d = JSON.parse(d); } catch { d = null; }
  }
  const esperado = d?.total_esperado;
  if (esperado === undefined || esperado === null) return null;
  if (aCentavos(esperado) === aCentavos(total)) return null;
  const monto = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(total);
  return {
    ok: false,
    codigo: "TOTAL_CAMBIO",
    total,
    error: `El total de tu pedido cambió: ahora es ${monto}. Revisa los precios antes de pagar.`,
  };
}
