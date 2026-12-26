// src/admin/productos/GaleriaFotos.jsx — subida y orden de las fotos del producto
import { useState, useRef } from "react";
import { MAX_FOTOS } from "../constantes.js";

export default function GaleriaFotos({ fotos, subiendo, subir, mover, quitar }) {
  const [arrastrando, setArrastrando] = useState(false);
  const dragIdx = useRef(null);
  const inputFotos = useRef(null);

  return (
    <div>
      <p className="mb-1 text-sm font-semibold">Fotos <span className="font-normal text-slate-500">({fotos.length}/{MAX_FOTOS}) · la primera es la principal</span></p>
      <div
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setArrastrando(true); } }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { if (e.dataTransfer.files?.length) { e.preventDefault(); setArrastrando(false); subir(e.dataTransfer.files); } }}
        onClick={() => inputFotos.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center text-sm transition ${arrastrando ? "border-blue-700 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-blue-400"}`}
      >
        <p className="font-semibold">Arrastra fotos aquí o toca para elegirlas</p>
        <p className="text-xs text-slate-500">Se reducen y se suben solas a la tienda</p>
        <input ref={inputFotos} type="file" accept="image/*" multiple hidden onChange={(e) => { subir(e.target.files); e.target.value = ""; }} />
      </div>

      {(fotos.length > 0 || subiendo > 0) && (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {fotos.map((u, i) => (
            <div
              key={u}
              draggable
              onDragStart={() => { dragIdx.current = i; }}
              onDragOver={(e) => { if (dragIdx.current !== null) e.preventDefault(); }}
              onDrop={(e) => { if (dragIdx.current !== null) { e.preventDefault(); mover(dragIdx.current, i); dragIdx.current = null; } }}
              onDragEnd={() => { dragIdx.current = null; }}
              className="relative overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <img src={u} alt={`Foto ${i + 1}`} className="aspect-square w-full object-contain" />
              {i === 0 && <span className="absolute left-1 top-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold">Principal</span>}
              <button type="button" aria-label="Quitar foto" onClick={() => quitar(i)} className="absolute right-1 top-1 h-6 w-6 rounded-full bg-slate-900/80 text-sm leading-6 text-white">×</button>
              <div className="flex justify-between border-t bg-white/90 text-sm">
                <button type="button" aria-label="Mover a la izquierda" disabled={i === 0} onClick={() => mover(i, i - 1)} className="flex-1 py-1 disabled:opacity-25">←</button>
                <button type="button" aria-label="Mover a la derecha" disabled={i === fotos.length - 1} onClick={() => mover(i, i + 1)} className="flex-1 py-1 disabled:opacity-25">→</button>
              </div>
            </div>
          ))}
          {Array.from({ length: subiendo }).map((_, k) => (
            <div key={`s${k}`} className="flex aspect-square animate-pulse items-center justify-center rounded-xl bg-slate-100 text-xs font-semibold text-slate-500">Subiendo...</div>
          ))}
        </div>
      )}
    </div>
  );
}
