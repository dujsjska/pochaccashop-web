// src/tienda/Toast.jsx — aviso breve en la parte inferior
import { CheckCircle2 } from "lucide-react";

export default function Toast({ toast }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 right-4 z-50 flex justify-center">
      {toast && <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"><CheckCircle2 size={18} className="text-amber-400" />{toast}</div>}
    </div>
  );
}
