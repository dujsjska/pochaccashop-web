// src/tienda/Toast.jsx — aviso breve en la parte inferior
import { CheckCircle2 } from "lucide-react";

export default function Toast({ toast }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 right-4 z-50 flex justify-center">
      {toast && <div className="flex items-center gap-2 rounded-2xl border-2 border-white bg-marino px-4 py-3 text-sm font-semibold text-white shadow-[4px_4px_0_#EC4899]"><CheckCircle2 size={18} className="shrink-0 text-dorado" />{toast}</div>}
    </div>
  );
}
