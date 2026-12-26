// src/admin/resenas/ResenasTab.jsx
import { useState, useEffect, useCallback } from "react";
import { fecha } from "../utilidades.js";
import { btnLinea } from "../estilos.js";

export default function ResenasTab({ api, avisar }) {
  const [resenas, setResenas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [borrando, setBorrando] = useState(null);
  const [foto, setFoto] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const d = await api("listar_resenas");
      setResenas(d.resenas || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    if (!foto) return;
    const tecla = (e) => { if (e.key === "Escape") setFoto(null); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [foto]);

  const eliminar = async (r) => {
    if (!window.confirm(`¿Eliminar la reseña de ${r.autor_nombre || "este cliente"} y sus fotos? No se puede deshacer.`)) return;
    setBorrando(r.id);
    try {
      await api("eliminar_resena", { id: r.id });
      setResenas((l) => l.filter((x) => x.id !== r.id));
      avisar("Reseña eliminada");
    } catch (e) {
      avisar(e.message, true);
    } finally {
      setBorrando(null);
    }
  };

  return (
    <div className="space-y-4">
      <button className={btnLinea} onClick={cargar} disabled={cargando}>{cargando ? "Cargando..." : "Actualizar"}</button>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!cargando && !error && resenas.length === 0 && <p className="py-10 text-center text-slate-500">Todavía no hay reseñas.</p>}

      <div className="grid gap-3 lg:grid-cols-2">
        {resenas.map((r) => {
          const n = Math.min(5, Math.max(0, Number(r.estrellas) || 0));
          return (
            <article key={r.id} className="space-y-2 rounded-2xl border border-sky-200 bg-white p-4">
              <p className="font-bold text-[#0B1D3A]">{r.producto}</p>
              <p className="text-lg text-amber-500" aria-label={`${n} de 5 estrellas`}>{"★".repeat(n)}<span className="text-slate-300">{"★".repeat(5 - n)}</span></p>
              <p className="whitespace-pre-wrap break-words text-sm">{r.comentario || <span className="text-slate-400">Sin comentario</span>}</p>
              {r.imagenes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {r.imagenes.map((u, i) => (
                    <button key={u} onClick={() => setFoto(u)} aria-label={`Ver foto ${i + 1} en grande`} className="h-16 w-16 overflow-hidden rounded-lg border border-slate-200">
                      <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-end justify-between gap-3">
                <p className="text-xs text-slate-500">{r.autor_nombre || "Anónimo"}<br />{fecha(r.created_at)}</p>
                <button disabled={borrando === r.id} onClick={() => eliminar(r)} className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50">{borrando === r.id ? "Eliminando..." : "Eliminar"}</button>
              </div>
            </article>
          );
        })}
      </div>
      {resenas.length >= 200 && <p className="text-center text-xs text-slate-500">Se muestran las 200 reseñas más recientes.</p>}

      {foto && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1D3A]/90 p-4" onClick={() => setFoto(null)}>
          <img src={foto} alt="Foto de la reseña" className="max-h-full max-w-full rounded-xl object-contain" />
          <button autoFocus aria-label="Cerrar" className="absolute right-4 top-4 h-10 w-10 rounded-full bg-white text-xl">×</button>
        </div>
      )}
    </div>
  );
}
