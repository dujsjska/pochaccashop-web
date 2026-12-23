// src/components/ImportarProductos.jsx — Carga masiva de productos (.xlsx + .zip de fotos)
import { useEffect, useState } from "react";
import { crearLibro, catalogoAHojas, descargar, leerLibro, leerZip, emparejarFotos } from "../lib/excelProductos.js";

const boton = "rounded-xl bg-amber-400 px-4 py-2 font-bold text-slate-900 hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500";
const botonLinea = "rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold hover:border-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const ETIQUETA = { crear: ["Crear", "bg-green-100 text-green-800"], actualizar: ["Actualizar", "bg-blue-100 text-blue-800"], sin_cambios: ["Sin cambios", "bg-slate-100 text-slate-600"], error: ["Con error", "bg-red-100 text-red-700"] };
const LOTE = 100;

// Lo que viaja al servidor: celdas, sin los archivos
const paraServidor = ({ archivos, bloqueado, variantes, ...p }) => ({ ...p, variantes: variantes.map(({ archivo, ...v }) => v) });

export default function ImportarProductos({ api, comprimir, cerrar, alTerminar }) {
  const [xlsx, setXlsx] = useState(null);
  const [zip, setZip] = useState(null);
  const [vista, setVista] = useState(null);
  const [ocupado, setOcupado] = useState("");
  const [error, setError] = useState("");
  const [avance, setAvance] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [incluirStock, setIncluirStock] = useState(false);

  useEffect(() => {
    if (ocupado !== "importar") return;
    const aviso = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [ocupado]);

  const ejecutar = async (nombre, tarea) => {
    setOcupado(nombre);
    setError("");
    try { await tarea(); } catch (e) { setError(e.message); } finally { setOcupado(""); }
  };
  const elegir = (guardar) => (e) => { guardar(e.target.files?.[0] ?? null); setVista(null); setResumen(null); setError(""); };

  const bajar = (conCatalogo) => ejecutar("descargar", async () => {
    const d = await api("importar_catalogo");
    const libro = await crearLibro(d.categorias, conCatalogo ? catalogoAHojas(d.productos, incluirStock) : undefined);
    descargar(libro, conCatalogo ? "catalogo_pochaccashop.xlsx" : "plantilla_productos.xlsx");
  });

  const previsualizar = () => ejecutar("validar", async () => {
    setResumen(null);
    const libro = await leerLibro(xlsx);
    const fotos = emparejarFotos(libro.productos, await leerZip(zip));
    if (!libro.productos.length && !libro.errores.length) throw new Error("No hay productos en el archivo (las filas EJEMPLO se ignoran).");
    const resultados = [];
    for (let i = 0; i < libro.productos.length; i += LOTE) {
      const d = await api("importar_validar", { productos: libro.productos.slice(i, i + LOTE).map(paraServidor) });
      resultados.push(...d.resultados);
    }
    const locales = [...libro.errores, ...fotos.errores];
    const filas = libro.productos.map((p, i) => {
      const r = resultados[i];
      const errores = [...r.errores, ...locales.filter((e) => e.sku && e.sku.toLowerCase() === p.sku.toLowerCase())];
      return { ...r, errores, origen: p, estado: errores.length ? "error" : r.accion };
    });
    const sueltos = locales.filter((e) => !e.sku || !libro.productos.some((p) => p.sku.toLowerCase() === e.sku.toLowerCase()));
    setVista({ filas, sueltos, sinUsar: fotos.sinUsar });
  });

  // Los "sin cambios" con fotos en el zip ya cuentan como actualizar en el servidor
  const pendientes = vista?.filas.filter((f) => f.estado === "crear" || f.estado === "actualizar") ?? [];

  const subirFoto = async (file) => (await api("importar_foto", { data: await comprimir(file) })).publicUrl;

  const importar = () => ejecutar("importar", async () => {
    const hechos = { crear: 0, actualizar: 0, sin_cambios: 0 };
    const fallos = [];
    for (let i = 0; i < pendientes.length; i++) {
      const { sku, origen } = pendientes[i];
      setAvance({ n: i, total: pendientes.length, sku });
      try {
        const imagenes = [];
        for (const f of origen.archivos) imagenes.push(await subirFoto(f));
        const fotosVariantes = {};
        for (const v of origen.variantes) if (v.archivo) fotosVariantes[v.nombre] = await subirFoto(v.archivo);
        const d = await api("importar_producto", { producto: paraServidor(origen), imagenes, fotosVariantes });
        hechos[d.accion]++;
      } catch (e) {
        fallos.push({ sku, mensaje: e.message });
      }
      setAvance({ n: i + 1, total: pendientes.length, sku });
    }
    setResumen({ ...hechos, fallos });
    setVista(null);
    setAvance(null);
    alTerminar();
  });

  const cuenta = (estado) => vista?.filas.filter((f) => f.estado === estado).length ?? 0;
  const libre = !ocupado;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" style={{ background: "rgba(15,23,42,.6)" }}>
      <div role="dialog" aria-modal="true" aria-label="Importar productos" className="w-full max-w-4xl overflow-y-auto rounded-t-3xl bg-white sm:rounded-3xl" style={{ maxHeight: "94vh" }}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-3">
          <h3 className="text-lg font-extrabold">Importar productos</h3>
          <button className="rounded-full px-3 py-1 text-xl hover:bg-slate-100 disabled:opacity-30" aria-label="Cerrar" disabled={ocupado === "importar"} onClick={cerrar}>×</button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <button className={botonLinea} disabled={!libre} onClick={() => bajar(false)}>Descargar plantilla</button>
            <button className={botonLinea} disabled={!libre} onClick={() => bajar(true)}>Descargar catálogo actual</button>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={incluirStock} onChange={(e) => setIncluirStock(e.target.checked)} />
              incluir stock (si se venden piezas mientras editas, se sobrescribe)
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Archivo .xlsx
              <input type="file" accept=".xlsx" disabled={!libre} onChange={elegir(setXlsx)} className="mt-1 block w-full text-sm font-normal" />
            </label>
            <label className="block text-sm font-semibold">Fotos .zip (opcional)
              <input type="file" accept=".zip" disabled={!libre} onChange={elegir(setZip)} className="mt-1 block w-full text-sm font-normal" />
              <span className="text-xs font-normal text-slate-500">SKU_1.jpg … SKU_10.jpg (JPG, PNG, WebP; no HEIC)</span>
            </label>
          </div>
          <button className={boton} disabled={!xlsx || !libre} onClick={previsualizar}>{ocupado === "validar" ? "Revisando..." : "Previsualizar"}</button>

          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          {avance && (
            <div>
              <progress className="w-full" value={avance.n} max={avance.total} />
              <p className="text-sm">{avance.n} de {avance.total} · {avance.sku}. No cierres esta pestaña.</p>
            </div>
          )}

          {resumen && (
            <div className="rounded-xl bg-slate-50 p-3 text-sm">
              <p className="font-bold">Creados: {resumen.crear} · Actualizados: {resumen.actualizar} · Sin cambios: {resumen.sin_cambios} · Fallaron: {resumen.fallos.length}</p>
              {resumen.fallos.map((f) => <p key={f.sku} className="text-red-700">{f.sku}: {f.mensaje}</p>)}
            </div>
          )}

          {vista && !avance && (
            <>
              <p className="text-sm font-semibold">Crear: {cuenta("crear")} · Actualizar: {cuenta("actualizar")} · Sin cambios: {cuenta("sin_cambios")} · Con error: {cuenta("error")}</p>
              {vista.sueltos.map((e, i) => <p key={i} className="text-sm text-red-700">{e.hoja} fila {e.fila}{e.sku ? ` (${e.sku})` : ""}: {e.mensaje}</p>)}
              {vista.sinUsar.length > 0 && <p className="text-sm text-amber-700">Fotos del .zip sin usar ({vista.sinUsar.length}): {vista.sinUsar.slice(0, 8).join(", ")}{vista.sinUsar.length > 8 ? "…" : ""}</p>}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50"><tr>{["Fila", "SKU", "Producto", "Acción", "Detalle"].map((t) => <th key={t} className="px-3 py-2">{t}</th>)}</tr></thead>
                  <tbody>
                    {vista.filas.map((f) => (
                      <tr key={f.fila} className="border-t align-top">
                        <td className="px-3 py-2">{f.fila}</td>
                        <td className="px-3 py-2 font-semibold">{f.sku}</td>
                        <td className="px-3 py-2">{f.nombre}</td>
                        <td className="px-3 py-2"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${ETIQUETA[f.estado][1]}`}>{ETIQUETA[f.estado][0]}</span></td>
                        <td className="px-3 py-2">
                          {f.errores.map((e, i) => <p key={i} className="text-red-700">{e.hoja} fila {e.fila}: {e.mensaje}</p>)}
                          {f.avisos.map((a, i) => <p key={i} className="text-amber-700">{a}</p>)}
                          {f.estado !== "error" && f.cambios.map((c, i) => <p key={i} className="text-slate-600">{c}</p>)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button className={boton} disabled={!pendientes.length || !libre} onClick={importar}>Importar {pendientes.length} producto(s)</button>
              {cuenta("error") > 0 && <p className="text-xs text-slate-500">Los productos con error no se importan.</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
