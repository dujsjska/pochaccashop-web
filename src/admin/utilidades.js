// src/admin/utilidades.js — formato y lectura de datos

export const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n) || 0);
export const fecha = (iso) => (iso ? new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : "");
export const entero = (v) => Math.max(0, Math.floor(Number(v) || 0));
export const normal = (t) =>String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const metodoTexto = (m) => {
  const v = String(m || "").toLowerCase();
  if (v === "spei") return "Transferencia SPEI";
  if (v === "tarjeta" || v === "mp" || v === "mercadopago") return "Tarjeta / OXXO (Mercado Pago)";
  return m || "—";
};
// Checkout de Mercado Pago iniciado y sin pago confirmado (un SPEI pendiente sí requiere atención)
export const esperaPagoMP = (p) => p.estado === "pendiente" && ["tarjeta", "mp", "mercadopago"].includes(String(p.metodo_pago || "").toLowerCase());
export const SIN_PAGAR = "sin_pagar"; // filtro "Pendientes de pago"
// Dirección del pedido: jsonb nuevo; en pedidos viejos, el texto antiguo si existe
export function leerEnvio(p) {
  const d = p.direccion_envio;
  if (!d || typeof d !== "object") {
    const texto = String(d || p.direccion || "").trim();
    return { nombre: "", telefono: "", lineas: [texto || "Sin dirección registrada"], falta: !texto };
  }
  const t = (k) => String(d[k] ?? "").trim();
  return {
    nombre: t("nombre"),
    telefono: t("telefono"),
    lineas: [
      [t("calle"), t("exterior") && `Ext. ${t("exterior")}`, t("interior") && `Int. ${t("interior")}`].filter(Boolean).join(", "),
      t("colonia") && `Col. ${t("colonia")}`,
      [t("municipio"), t("estado"), t("cp") && `C.P. ${t("cp")}`].filter(Boolean).join(", "),
      t("referencias") && `Referencias: ${t("referencias")}`,
    ].filter(Boolean),
    falta: false,
  };
}
