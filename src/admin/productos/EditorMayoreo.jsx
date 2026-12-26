// src/admin/productos/EditorMayoreo.jsx — escalones de precios de mayoreo
import { btnLinea, campo } from "../estilos.js";

export default function EditorMayoreo({ escalones, cambiarEscalones }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Precios de mayoreo</p>
      {escalones.map((e) => (
        <div key={e.k} className="flex items-end gap-2">
          {[["cantidad_minima", "Cantidad mínima", "1"], ["precio_unitario", "Precio unitario (MXN)", "0.01"]].map(([c, titulo, paso]) => (
            <label key={c} className="min-w-0 flex-1 text-xs font-semibold">{titulo}
              <input className={campo} type="number" min="0" step={paso} value={e[c]} onChange={(ev) => cambiarEscalones((l) => l.map((x) => (x.k === e.k ? { ...x, [c]: ev.target.value } : x)))} />
            </label>
          ))}
          <button type="button" className="pb-2 text-sm text-red-600 underline" onClick={() => cambiarEscalones((l) => l.filter((x) => x.k !== e.k))}>Quitar</button>
        </div>
      ))}
      <button type="button" className={btnLinea} onClick={() => cambiarEscalones((l) => [...l, { k: `n${Date.now()}`, cantidad_minima: "", precio_unitario: "" }])}>+ Agregar escalón</button>
    </div>
  );
}
