// src/admin/productos/ProductosTab.jsx — productos e inventario
import { useState, useEffect, useMemo, useCallback } from "react";
import ImportarProductos from "../../components/ImportarProductos.jsx";
import { STOCK_BAJO } from "../constantes.js";
import { mxn, normal } from "../utilidades.js";
import { btn, btnLinea, campo } from "../estilos.js";
import { comprimir } from "../imagen.js";
import InsigniaStock from "./InsigniaStock.jsx";
import StockEditor from "./StockEditor.jsx";
import ProductoModal from "./ProductoModal.jsx";

export default function ProductosTab({ api, avisar }) {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [soloBajo, setSoloBajo] = useState(false);
  const [editando, setEditando] = useState(null); // null | {} (nuevo) | producto
  const [importando, setImportando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const d = await api("listar_productos");
      setProductos(d.productos || []);
      setCategorias(d.categorias || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  const existencias = (p) => Number(p.variantes_activas ? p.stock_variantes : p.stock) || 0;

  const visibles = useMemo(() => {
    const t = normal(q.trim());
    return productos.filter((p) => (!soloBajo || existencias(p) <= STOCK_BAJO) && (!t || normal(`${p.nombre} ${p.categoria} ${p.sku || ""}`).includes(t)));
  }, [productos, q, soloBajo]);
  const bajos = productos.filter((p) => existencias(p) <= STOCK_BAJO).length;

  const guardarStock = async (p, stock) => {
    try {
      const d = await api("actualizar_stock", { id: p.id, stock });
      setProductos((l) => l.map((x) => (x.id === p.id ? d.producto : x)));
      avisar(`Stock actualizado: ${p.nombre}`);
    } catch (e) {
      avisar(e.message, true);
    }
  };

  const eliminar = async (p) => {
    if (!window.confirm(`¿Eliminar "${p.nombre}"? Esta acción no se puede deshacer.`)) return;
    try {
      const d = await api("eliminar_producto", { id: p.id });
      if (d.desactivado) {
        setProductos((l) => l.map((x) => (x.id === p.id ? { ...x, activo: false } : x)));
        avisar("Tiene pedidos asociados: se ocultó de la tienda en lugar de borrarse.");
      } else {
        setProductos((l) => l.filter((x) => x.id !== p.id));
        avisar("Producto eliminado");
      }
    } catch (e) {
      avisar(e.message, true);
    }
  };

  const alGuardar = (prod, esNuevo) => {
    setProductos((l) => (esNuevo ? [prod, ...l] : l.map((x) => (x.id === prod.id ? prod : x))));
    if (prod.categoria && !categorias.includes(prod.categoria)) setCategorias((c) => [...c, prod.categoria].sort());
    setEditando(null);
    avisar(esNuevo ? "Producto creado" : "Producto actualizado");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${campo} sm:max-w-xs`} type="search" placeholder="Buscar producto o categoría" aria-label="Buscar productos" value={q} onChange={(e) => setQ(e.target.value)} />
        <button
          onClick={() => setSoloBajo((v) => !v)}
          aria-pressed={soloBajo}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${soloBajo ? "bg-amber-400 text-slate-900" : "border border-slate-200 bg-white hover:border-amber-400"}`}
        >
          Stock bajo ({bajos})
        </button>
        <button className={btnLinea} onClick={cargar} disabled={cargando}>{cargando ? "Cargando..." : "Actualizar"}</button>
        <button className={`${btnLinea} ml-auto`} onClick={() => setImportando(true)}>Importar .xlsx</button>
        <button className={btn} onClick={() => setEditando({})}>+ Nuevo producto</button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!cargando && !error && visibles.length === 0 && <p className="py-10 text-center text-slate-500">No hay productos que mostrar.</p>}

      <div className="space-y-2">
        {visibles.map((p) => (
          <article key={p.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border bg-white p-3 ${p.activo === false ? "border-dashed border-slate-300 opacity-70" : "border-slate-200"}`}>
            <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
              {p.imagenes?.[0] ? <img src={p.imagenes[0]} alt="" className="h-full w-full object-contain" loading="lazy" /> : <div className="flex h-full items-center justify-center text-[10px] text-slate-400">Sin foto</div>}
            </div>
            <div className="min-w-0 flex-1 basis-48">
              <p className="line-clamp-2 text-sm font-semibold">{p.nombre}</p>
              <p className="text-xs text-slate-500">{p.categoria || "Sin categoría"}{p.activo === false ? " · Oculto" : ""}</p>
              <p className="text-sm font-bold">
                {mxn(p.precio)} {p.precio_anterior ? <s className="font-normal text-slate-400">{mxn(p.precio_anterior)}</s> : null}
              </p>
            </div>
            <div className="flex flex-col items-start gap-1">
              <InsigniaStock stock={existencias(p)} />
              {p.variantes_activas
                ? <p className="text-sm">{p.stock_variantes} pzas en {p.variantes_activas} variante(s)</p>
                : <StockEditor p={{ ...p, stock: Number(p.stock) || 0 }} onGuardar={guardarStock} />}
            </div>
            <div className="flex gap-2">
              <button className={btnLinea} onClick={() => setEditando(p)}>Editar</button>
              <button className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50" onClick={() => eliminar(p)}>Eliminar</button>
            </div>
          </article>
        ))}
      </div>

      {importando && <ImportarProductos api={api} comprimir={comprimir} cerrar={() => setImportando(false)} alTerminar={cargar} />}

      {editando && (
        <ProductoModal key={editando.id || "nuevo"} producto={editando} categorias={categorias} api={api} cerrar={() => { setEditando(null); cargar(); }} alGuardar={(prod, esNuevo) => { alGuardar(prod, esNuevo); cargar(); }} />
      )}
    </div>
  );
}
