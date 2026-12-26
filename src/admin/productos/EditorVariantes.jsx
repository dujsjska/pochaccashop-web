// src/admin/productos/EditorVariantes.jsx
import { useState, useEffect } from "react";
import { entero } from "../utilidades.js";
import { btn, btnLinea, campo } from "../estilos.js";
import { comprimir } from "../imagen.js";

export default function EditorVariantes({ productoId, api }) {
  const [lista, setLista] = useState([]);
  const [error, setError] = useState("");
  const [ocupada, setOcupada] = useState(null);

  useEffect(() => {
    if (!productoId) return;
    api("listar_variantes", { producto_id: productoId })
      .then((d) => setLista(d.variantes.map((v) => ({ ...v, k: v.id, stockBase: v.stock }))))
      .catch((e) => setError(e.message));
  }, [productoId, api]);

  const cambiar = (k, datos) => setLista((l) => l.map((v) => (v.k === k ? { ...v, ...datos } : v)));
  const ejecutar = async (k, tarea) => {
    setOcupada(k);
    setError("");
    try { await tarea(); } catch (e) { setError(e.message); } finally { setOcupada(null); }
  };
  const guardar = (v, extra = {}) => ejecutar(v.k, async () => {
    const { stock, stockBase, ...resto } = { ...v, ...extra };
    // En variantes ya guardadas el stock solo se envía si se modificó, para no pisar ventas recientes
    const variante = !v.id || entero(stock) !== entero(stockBase) ? { ...resto, stock } : resto;
    const d = await api("guardar_variante", { producto_id: productoId, variante });
    cambiar(v.k, { ...d.variante, stockBase: d.variante.stock, sucia: false });
  });
  const subir = (v, file) => file && ejecutar(v.k, async () => {
    const d = await api("subir_imagen", { nombre: file.name, data: await comprimir(file) });
    cambiar(v.k, { imagen_url: d.publicUrl, sucia: true });
  });

  if (!productoId) return <p className="text-sm text-slate-500">Para agregar variantes, guarda el producto y vuelve a abrirlo con Editar.</p>;

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Variantes</p>
      <p className="text-xs text-slate-500">Cada variante se guarda con su propio botón. Si hay variantes activas, la tienda usa su stock y no el del producto. Precio vacío = precio del producto.</p>
      {lista.map((v) => (
        <div key={v.k} className={`space-y-2 rounded-xl border p-3 ${v.activo ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50"}`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["nombre", "Nombre", "text", "col-span-2"], ["precio", "Precio", "number", ""], ["stock", "Stock", "number", ""]].map(([campoV, titulo, tipo, ancho]) => (
              <label key={campoV} className={`text-xs font-semibold ${ancho}`}>{titulo}
                <input className={campo} type={tipo} min="0" value={v[campoV] ?? ""} onChange={(e) => cambiar(v.k, { [campoV]: e.target.value, sucia: true })} />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {v.imagen_url && <img src={/^https?:/i.test(v.imagen_url) ? v.imagen_url : undefined} alt="" className="h-10 w-10 rounded object-contain" />}
            <label className="cursor-pointer text-sm font-semibold text-blue-800 underline">
              {v.imagen_url ? "Cambiar foto" : "Subir foto"}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { subir(v, e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {v.imagen_url && <button type="button" className="text-sm text-red-600 underline" onClick={() => cambiar(v.k, { imagen_url: "", sucia: true })}>Quitar foto</button>}
            <span className="ml-auto" />
            {v.id && <button type="button" className={btnLinea} disabled={ocupada !== null} onClick={() => guardar(v, { activo: !v.activo })}>{v.activo ? "Desactivar" : "Activar"}</button>}
            <button type="button" className={btn} disabled={ocupada !== null || (v.id && !v.sucia)} onClick={() => guardar(v)}>{ocupada === v.k ? "Guardando..." : "Guardar variante"}</button>
          </div>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="button" className={btnLinea} onClick={() => setLista((l) => [...l, { k: `n${Date.now()}`, nombre: "", precio: "", stock: 0, imagen_url: "", activo: true }])}>+ Agregar variante</button>
    </div>
  );
}
