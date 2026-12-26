// src/admin/productos/StockEditor.jsx
import { useState, useEffect } from "react";
import { btn } from "../estilos.js";

export default function StockEditor({ p, onGuardar }) {
  const [v, setV] = useState(String(p.stock));
  const [g, setG] = useState(false);
  useEffect(() => { setV(String(p.stock)); }, [p.stock]);
  const n = Math.max(0, Math.floor(Number(v) || 0));
  const sucio = n !== p.stock;
  const guardar = async () => {
    setG(true);
    try { await onGuardar(p, n); } finally { setG(false); }
  };
  return (
    <div className="flex items-center gap-1">
      <button className="h-9 w-9 rounded-lg border border-slate-300 font-bold" aria-label="Restar uno" onClick={() => setV(String(Math.max(0, n - 1)))}>−</button>
      <input
        type="number"
        min="0"
        inputMode="numeric"
        aria-label={`Stock de ${p.nombre}`}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && sucio) guardar(); }}
        className="h-9 w-16 rounded-lg border border-slate-300 text-center"
      />
      <button className="h-9 w-9 rounded-lg border border-slate-300 font-bold" aria-label="Sumar uno" onClick={() => setV(String(n + 1))}>+</button>
      {sucio && <button className={`${btn} h-9 px-3 py-0 text-sm`} onClick={guardar} disabled={g}>{g ? "..." : "Guardar"}</button>}
    </div>
  );
}
