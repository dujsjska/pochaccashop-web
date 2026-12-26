// src/admin/productos/EditorCaracteristicas.jsx
import { normal } from "../utilidades.js";
import { campo } from "../estilos.js";
import { filaVacia, seccionNueva, SUGERIDAS } from "./caracteristicas.js";

export default function EditorCaracteristicas({ secciones, cambiar }) {
  const editar = (id, fn) => cambiar(secciones.map((s) => (s.id === id ? fn(s) : s)));
  const quitarSeccion = (s) => {
    if (s.items.some((i) => i.nombre.trim() || i.valor.trim()) && !window.confirm("¿Eliminar esta sección y todas sus filas?")) return;
    cambiar(secciones.filter((x) => x.id !== s.id));
  };
  const libres = SUGERIDAS.filter((t) => !secciones.some((s) => normal(s.titulo) === normal(t)));
  const chip = "rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-semibold text-[#0B1D3A] hover:border-amber-400";

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold">Características del producto <span className="font-normal text-slate-500">(opcional)</span></p>
        <p className="text-xs text-slate-500">Agrupa los datos por sección. Ejemplo: Material → Plástico.</p>
      </div>

      {secciones.map((s) => (
        <fieldset key={s.id} className="space-y-2 rounded-2xl border border-pink-200 bg-pink-50 p-3">
          <div className="flex gap-2">
            <input className={`${campo} bg-white font-bold`} aria-label="Nombre de la sección" placeholder="Nombre de la sección" value={s.titulo} onChange={(e) => editar(s.id, (x) => ({ ...x, titulo: e.target.value }))} />
            <button type="button" onClick={() => quitarSeccion(s)} className="whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-100">Quitar sección</button>
          </div>
          {s.items.map((i) => (
            <div key={i.id} className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                {[["nombre", "Nombre (ej. Material)"], ["valor", "Valor (ej. Plástico)"]].map(([k, texto]) => (
                  <input key={k} className={`${campo} bg-white`} aria-label={texto} placeholder={texto} value={i[k]} onChange={(e) => editar(s.id, (x) => ({ ...x, items: x.items.map((f) => (f.id === i.id ? { ...f, [k]: e.target.value } : f)) }))} />
                ))}
              </div>
              <button type="button" aria-label="Quitar fila" onClick={() => editar(s.id, (x) => ({ ...x, items: x.items.filter((f) => f.id !== i.id) }))} className="h-10 w-10 rounded-xl text-xl text-red-600 hover:bg-red-100">×</button>
            </div>
          ))}
          <button type="button" onClick={() => editar(s.id, (x) => ({ ...x, items: [...x.items, filaVacia()] }))} className={chip}>+ Agregar fila</button>
        </fieldset>
      ))}

      <div className="flex flex-wrap gap-2">
        {libres.map((t) => <button key={t} type="button" className={chip} onClick={() => cambiar([...secciones, seccionNueva(t)])}>+ {t}</button>)}
        <button type="button" className={chip} onClick={() => cambiar([...secciones, seccionNueva()])}>+ Otra sección</button>
      </div>
    </div>
  );
}
