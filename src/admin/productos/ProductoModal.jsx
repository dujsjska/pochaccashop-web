// src/admin/productos/ProductoModal.jsx — alta y edición de un producto
import { useState } from "react";
import { MAX_FOTOS } from "../constantes.js";
import { entero } from "../utilidades.js";
import { btn, btnLinea, campo } from "../estilos.js";
import { comprimir } from "../imagen.js";
import { leerSecciones } from "./caracteristicas.js";
import EditorCaracteristicas from "./EditorCaracteristicas.jsx";
import EditorVariantes from "./EditorVariantes.jsx";
import EditorMayoreo from "./EditorMayoreo.jsx";
import GaleriaFotos from "./GaleriaFotos.jsx";

export default function ProductoModal({ producto, categorias, api, cerrar, alGuardar }) {
  const nuevo = !producto?.id;
  const [form, setForm] = useState(() => ({
    nombre: producto?.nombre || "",
    categoria: producto?.categoria || "",
    precio: producto?.precio ?? "",
    precio_anterior: producto?.precio_anterior ?? "",
    stock: producto?.stock ?? 0,
    descripcion: producto?.descripcion || "",
    activo: producto?.activo !== false,
    fotos: Array.isArray(producto?.imagenes) ? producto.imagenes.filter(Boolean) : [],
  }));
  const [subiendo, setSubiendo] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [secciones, setSecciones] = useState(() => leerSecciones(producto?.caracteristicas));
  const [tocadas, setTocadas] = useState(false);
  const [piezasCaja, setPiezasCaja] = useState(producto?.piezas_por_caja ?? "");
  const [escalones, setEscalones] = useState(() => (producto?.precios_mayoreo || []).map((e, i) => ({ ...e, k: `e${i}` })));
  const [mayoreoTocado, setMayoreoTocado] = useState(false);
  const cambiarEscalones = (fn) => { setEscalones(fn); setMayoreoTocado(true); setError(""); };

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setError(""); };

  const subir = async (lista) => {
    const archivos = [...lista].filter((f) => f.type.startsWith("image/"));
    if (!archivos.length) return setError("Selecciona archivos de imagen.");
    const cupo = MAX_FOTOS - form.fotos.length;
    if (cupo <= 0) return setError(`Máximo ${MAX_FOTOS} fotos por producto.`);
    const aSubir = archivos.slice(0, cupo);
    setError(archivos.length > cupo ? `Solo se subirán ${cupo} (máximo ${MAX_FOTOS} fotos).` : "");
    setSubiendo((s) => s + aSubir.length);
    for (const f of aSubir) {
      try {
        const data = await comprimir(f);
        const d = await api("subir_imagen", { nombre: f.name, data });
        setForm((x) => ({ ...x, fotos: [...x.fotos, d.publicUrl] }));
      } catch (e) {
        setError(e.message);
      } finally {
        setSubiendo((s) => s - 1);
      }
    }
  };

  const mover = (i, j) => {
    if (j < 0 || j >= form.fotos.length || i === j) return;
    setForm((f) => {
      const fotos = [...f.fotos];
      const [x] = fotos.splice(i, 1);
      fotos.splice(j, 0, x);
      return { ...f, fotos };
    });
  };
  const quitar = (i) => setForm((f) => ({ ...f, fotos: f.fotos.filter((_, k) => k !== i) }));

  const guardar = async () => {
    if (form.nombre.trim().length < 2) return setError("Escribe el nombre del producto.");
    if (!form.categoria.trim()) return setError("Escribe o elige una categoría.");
    if (!(Number(form.precio) > 0)) return setError("El precio debe ser mayor a 0.");
    if (form.precio_anterior !== "" && Number(form.precio_anterior) > 0 && Number(form.precio_anterior) <= Number(form.precio)) {
      return setError("El precio anterior debe ser mayor al precio actual (o déjalo vacío).");
    }
    if (secciones.some((s) => s.items.some((i) => !i.nombre.trim() !== !i.valor.trim()))) {
      return setError("Hay una característica incompleta: llena Nombre y Valor, o quita la fila.");
    }
    if (piezasCaja !== "" && !(Number.isInteger(Number(piezasCaja)) && Number(piezasCaja) > 1)) {
      return setError("Piezas por caja debe ser un entero mayor a 1, o quedar vacío.");
    }
    const cantidades = escalones.map((e) => Number(e.cantidad_minima));
    if (cantidades.some((c) => !Number.isInteger(c) || c <= 1)) return setError("Cada escalón necesita una cantidad entera mayor a 1.");
    if (new Set(cantidades).size !== cantidades.length) return setError("Hay cantidades mínimas repetidas.");
    if (escalones.some((e) => !(Number(e.precio_unitario) > 0 && Number(e.precio_unitario) < Number(form.precio)))) {
      return setError("Cada precio de mayoreo debe ser mayor a 0 y menor al precio normal.");
    }
    setGuardando(true);
    setError("");
    try {
      const d = await api("guardar_producto", {
        producto: {
          id: producto?.id,
          nombre: form.nombre,
          categoria: form.categoria,
          precio: form.precio,
          precio_anterior: form.precio_anterior,
          descripcion: form.descripcion,
          // Al editar, solo se envía si se modificó respecto al valor con el que se abrió el formulario
          stock: nuevo || entero(form.stock) !== entero(producto.stock) ? form.stock : undefined,
          imagenes: form.fotos,
          activo: form.activo,
          // Solo se envía si se editó; el servidor limpia filas vacías
          caracteristicas: tocadas ? secciones : undefined,
          piezas_por_caja: piezasCaja,
          precios_mayoreo: mayoreoTocado ? escalones.map(({ cantidad_minima, precio_unitario }) => ({ cantidad_minima, precio_unitario })) : undefined,
        },
      });
      if (d.aviso) window.alert(d.aviso);
      alGuardar(d.producto, nuevo);
    } catch (e) {
      setError(e.message);
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" style={{ background: "rgba(15,23,42,.6)" }} onClick={cerrar}>
      <div role="dialog" aria-modal="true" className="relative w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white sm:rounded-3xl" style={{ maxHeight: "94vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-3">
          <h3 className="text-lg font-extrabold">{nuevo ? "Nuevo producto" : "Editar producto"}</h3>
          <button className="rounded-full px-3 py-1 text-xl hover:bg-slate-100" aria-label="Cerrar" onClick={cerrar}>×</button>
        </div>

        <div className="space-y-4 p-5">
          <label className="block text-sm font-semibold">Nombre
            <input className={`${campo} mt-1 font-normal`} value={form.nombre} onChange={(e) => set("nombre", e.target.value)} />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Categoría
              <input className={`${campo} mt-1 font-normal`} list="lista-categorias" value={form.categoria} onChange={(e) => set("categoria", e.target.value)} placeholder="Elige o escribe una nueva" />
              <datalist id="lista-categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <label className="block text-sm font-semibold">Stock
              <input className={`${campo} mt-1 font-normal`} type="number" min="0" inputMode="numeric" value={form.stock} onChange={(e) => set("stock", e.target.value)} />
            </label>
            <label className="block text-sm font-semibold">Precio (MXN)
              <input className={`${campo} mt-1 font-normal`} type="number" min="0" step="0.01" inputMode="decimal" value={form.precio} onChange={(e) => set("precio", e.target.value)} />
            </label>
            <label className="block text-sm font-semibold">Precio anterior (opcional)
              <input className={`${campo} mt-1 font-normal`} type="number" min="0" step="0.01" inputMode="decimal" value={form.precio_anterior} onChange={(e) => set("precio_anterior", e.target.value)} />
            </label>
          </div>

          <label className="block text-sm font-semibold">Descripción
            <textarea className={`${campo} mt-1 font-normal`} rows={4} value={form.descripcion} onChange={(e) => set("descripcion", e.target.value)} />
          </label>

          <label className="block text-sm font-semibold">Piezas por caja (opcional)
            <input className={`${campo} mt-1 font-normal`} type="number" min="2" step="1" inputMode="numeric" value={piezasCaja} onChange={(e) => { setPiezasCaja(e.target.value); setError(""); }} />
          </label>

          <EditorMayoreo escalones={escalones} cambiarEscalones={cambiarEscalones} />

          <EditorCaracteristicas secciones={secciones} cambiar={(s) => { setSecciones(s); setTocadas(true); setError(""); }} />

          <EditorVariantes productoId={producto?.id} api={api} />

          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-4 w-4 accent-blue-800" checked={form.activo} onChange={(e) => set("activo", e.target.checked)} />
            Visible en la tienda
          </label>

          <GaleriaFotos fotos={form.fotos} subiendo={subiendo} subir={subir} mover={mover} quitar={quitar} />

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button className={btnLinea} onClick={cerrar} disabled={guardando}>Cancelar</button>
            <button className={btn} onClick={guardar} disabled={guardando || subiendo > 0}>
              {guardando ? "Guardando..." : subiendo > 0 ? "Subiendo fotos..." : "Guardar producto"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
