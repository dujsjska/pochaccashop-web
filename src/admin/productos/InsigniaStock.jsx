// src/admin/productos/InsigniaStock.jsx
import { STOCK_BAJO } from "../constantes.js";

export default function InsigniaStock({ stock }) {
  if (stock <= 0) return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">Agotado</span>;
  if (stock <= STOCK_BAJO) return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">Stock bajo</span>;
  return null;
}
