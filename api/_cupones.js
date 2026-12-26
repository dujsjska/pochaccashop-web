// api/_cupones.js — Reglas de cupones compartidas por validar-cupon.js, crear-pedido.js y crear-pago.js
// El uso se cuenta en la base (trigger cupon_usos_pedido); aquí solo se valida y se calcula el descuento.

export const CODIGO_VALIDO = /^[A-Z0-9_-]{3,30}$/;
// Lo mínimo que se cobra por los productos aunque el cupón valga más (Mercado Pago no acepta cobros en $0)
export const MINIMO_COBRO = 10;

export const normalizarCodigo = (v) => String(v ?? "").toUpperCase().replace(/\s+/g, "");

const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
const rechazo = (mensaje) => ({ valido: false, descuento: 0, mensaje });

export function evaluarCupon(c, subtotal) {
  if (!c) return rechazo("Ese cupón no existe.");
  if (!c.activo) return rechazo("Este cupón no está activo.");
  if (c.fecha_expiracion && new Date(c.fecha_expiracion) <= new Date()) return rechazo("Este cupón ya venció.");
  if (c.limite_usos != null && c.usos_actuales >= c.limite_usos) return rechazo("Este cupón ya alcanzó su límite de usos.");
  const minimo = Number(c.minimo_compra) || 0;
  if (subtotal < minimo) {
    return rechazo(`Compra mínima de ${mxn(minimo)} en productos. Te faltan ${mxn(redondear(minimo - subtotal))}.`);
  }
  const bruto = c.tipo === "porcentaje" ? (subtotal * Number(c.valor)) / 100 : Number(c.valor);
  const descuento = redondear(Math.max(0, Math.min(bruto, subtotal - MINIMO_COBRO)));
  if (!(descuento > 0)) return rechazo("Este cupón no aplica a una compra tan pequeña.");
  return { valido: true, descuento, mensaje: `Cupón aplicado: ahorras ${mxn(descuento)}.` };
}

// usoPropio: el pedido que se está reintentando ya apartó un uso, que no debe contar en su contra
export async function consultarCupon(supabase, codigo, subtotal, { usoPropio = false } = {}) {
  const limpio = normalizarCodigo(codigo);
  if (!CODIGO_VALIDO.test(limpio)) return { codigo: limpio, ...rechazo("Ese cupón no existe.") };
  const { data, error } = await supabase.from("cupones").select("*").eq("codigo", limpio).maybeSingle();
  if (error) throw error;
  const cupon = data && usoPropio ? { ...data, usos_actuales: data.usos_actuales - 1 } : data;
  return { codigo: limpio, ...evaluarCupon(cupon, subtotal) };
}
