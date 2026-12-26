// src/tienda/AvisoVariantes.jsx — no cargaron las opciones de los productos
export default function AvisoVariantes({ estado, recargar }) {
  return (
      <div role="alert" className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">
        <p>No pudimos cargar las opciones de los productos (color, modelo, talla). Puedes ver el catálogo, pero para comprar hay que reintentar.</p>
        <button type="button" onClick={recargar} disabled={estado === "cargando"} className="rounded-full bg-slate-900 px-4 py-2 font-bold text-white disabled:opacity-50">
          {estado === "cargando" ? "Reintentando…" : "Reintentar"}
        </button>
      </div>
  );
}
