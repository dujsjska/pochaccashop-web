// src/components/PasosCompra.jsx — Indicador de avance de la compra (solo presentación).
import { Check } from "lucide-react";

const PASOS = ["Carrito", "Pago", "Datos", "Confirmación"];

/** actual → índice (0-3) del paso en curso; con 4 todos aparecen completos */
export default function PasosCompra({ actual }) {
  return (
    <ol aria-label="Avance de tu compra" className="flex items-start">
      {PASOS.map((texto, i) => {
        const hecho = i < actual;
        const activo = i === actual;
        return (
          <li key={texto} aria-current={activo ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
            {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-[15px] h-1 w-full ${i <= actual ? "bg-rosa-marca" : "bg-[#C5D6F2]"}`} />}
            <span aria-hidden="true" className={`relative z-10 grid h-8 w-8 place-items-center rounded-full border-2 text-sm font-extrabold transition ${activo ? "border-marino bg-dorado text-marino shadow-pk-sm" : hecho ? "border-marino bg-marino text-white" : "border-[#C5D6F2] bg-white text-slate-500"}`}>
              {hecho ? <Check size={16} strokeWidth={3} /> : i + 1}
            </span>
            <span className={`text-xs ${activo ? "font-extrabold text-marino" : "font-semibold text-slate-600"}`}>
              {texto}{hecho && <span className="sr-only"> (completado)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
