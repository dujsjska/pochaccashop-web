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

// Mensajes para los rechazos del trigger cupon_usos_pedido (null si el error es otro)
export function rechazoDeBase(error) {
  if (error?.message?.includes("CUPON_LIMITE_CLIENTE")) {
    return "Ya usaste este cupón el máximo de veces permitido. Si tienes un pedido sin pagar con él, se libera cuando ese pedido venza.";
  }
  if (error?.message?.includes("CUPON_NO_DISPONIBLE")) return "Tu cupón se agotó o dejó de estar disponible. Quítalo o usa otro.";
  return null;
}

// Vista previa del límite por cliente, con la misma cuenta que hace el trigger (quien manda es el trigger)
async function limiteDelCliente(supabase, cupon, usuario, pedidoPropio) {
  let consulta = supabase
    .from("pedidos")
    .select("id, folio, estado")
    .eq("user_id", usuario)
    .eq("cupon_codigo", cupon.codigo)
    .neq("estado", "cancelado")
    .gte("created_at", cupon.created_at);
  if (pedidoPropio) consulta = consulta.neq("id", pedidoPropio);
  const { data, error } = await consulta;
  if (error) throw error;
  if (data.length < cupon.limite_usos_por_cliente) return null;
  const pendiente = data.find((p) => p.estado === "pendiente");
  return rechazo(pendiente
    ? `Ya tienes el pedido ${pendiente.folio} sin pagar con este cupón. Págalo, o espera a que venza para volver a usarlo.`
    : "Ya usaste este cupón el máximo de veces permitido.");
}

// usuario: id del cliente con sesión (sin él no se revisa su límite personal)
// pedidoPropio: el pedido que se está reintentando ya apartó un uso, que no debe contar en su contra
export async function consultarCupon(supabase, codigo, subtotal, { usuario = null, pedidoPropio = null } = {}) {
  const limpio = normalizarCodigo(codigo);
  if (!CODIGO_VALIDO.test(limpio)) return { codigo: limpio, ...rechazo("Ese cupón no existe.") };
  const { data, error } = await supabase.from("cupones").select("*").eq("codigo", limpio).maybeSingle();
  if (error) throw error;
  const cupon = data && pedidoPropio ? { ...data, usos_actuales: data.usos_actuales - 1 } : data;
  const resultado = evaluarCupon(cupon, subtotal);
  if (resultado.valido && usuario && cupon.limite_usos_por_cliente != null) {
    const tope = await limiteDelCliente(supabase, cupon, usuario, pedidoPropio);
    if (tope) return { codigo: limpio, ...tope };
  }
  return { codigo: limpio, ...resultado };
}
