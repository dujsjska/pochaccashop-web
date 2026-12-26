// src/admin/constantes.js — constantes compartidas del panel

export const ESTADOS = ["pendiente", "pagado", "enviado", "entregado", "cancelado"];
// Solo para el selector: quien valida es la base (función cambiar_estado_pedido)
export const TRANSICIONES = { pendiente: ["pagado", "cancelado"], pagado: ["enviado", "cancelado"], enviado: ["entregado", "cancelado"] };
export const COLOR_ESTADO = {
  pendiente: "bg-amber-100 text-amber-800",
  pagado: "bg-green-100 text-green-800",
  enviado: "bg-blue-100 text-blue-800",
  entregado: "bg-slate-200 text-slate-700",
  cancelado: "bg-red-100 text-red-700",
};
export const STOCK_BAJO = 5;
export const MAX_FOTOS = 10;
