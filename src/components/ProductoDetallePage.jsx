import { useState } from "react";
import { ArrowLeft, ShoppingBag, Truck } from "lucide-react";
import { Galeria, Cantidad } from "./VistaRapidaModal";
import { InsigniaStock } from "./ProductoCard";
import { Corazon, Huellita } from "./Kawaii";
import { ENVIO_GRATIS, mxn } from "../config/tienda";
import { infoStock } from "../hooks/useProductos";
import { alClicEnlace, rutaCategoria } from "../hooks/useRuta";

const enlace = "rounded hover:text-blue-900 hover:underline focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";

export default function ProductoDetallePage({ p, sinCatalogo, enCarrito, agregar, onVolver, onInicio, onCategoria, onReintentar }) {
  const [n, setN] = useState(1);

  if (!p) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center" aria-live="polite">
        <h1 className="text-2xl font-extrabold text-[#0B1D3A]">{sinCatalogo ? "Cargando producto…" : "No encontramos este producto"}</h1>
        <p className="mt-2 text-slate-600">{sinCatalogo ? "Si tarda demasiado, vuelve a intentarlo." : "Puede que ya no esté disponible."}</p>
        <div className="mt-6 flex justify-center gap-3">
          {sinCatalogo && <button onClick={onReintentar} className="rounded-full border border-slate-300 bg-white px-5 py-2.5 font-bold">Reintentar</button>}
          <button onClick={onInicio} className="rounded-full bg-[#0B1D3A] px-5 py-2.5 font-bold text-white">Ir al inicio</button>
        </div>
      </main>
    );
  }

  const info = infoStock(p, enCarrito);
  const cant = Math.min(Math.max(1, n), Math.max(1, info.disp));

  return (
    <main className="mx-auto max-w-6xl px-4 py-4">
      <nav aria-label="Ruta de navegación" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
        <button onClick={onVolver} className="mr-2 inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 font-bold text-[#0B1D3A] hover:border-sky-300 hover:bg-sky-50">
          <ArrowLeft size={16} aria-hidden="true" /> Volver
        </button>
        <a href="/" onClick={(e) => alClicEnlace(e, onInicio)} className={enlace}>Inicio</a>
        <span aria-hidden="true">/</span>
        <a href={rutaCategoria(p.categoria)} onClick={(e) => alClicEnlace(e, () => onCategoria(p.categoria))} className={enlace}>{p.categoria}</a>
        <span aria-hidden="true">/</span>
        <span className="max-w-[14rem] truncate text-slate-700" aria-current="page">{p.nombre}</span>
      </nav>

      <article className="mt-4 grid overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_16px_40px_-24px_rgba(11,29,58,.4)] md:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0 md:border-r md:border-slate-100">
          <Galeria p={p} alto="h-80 sm:h-[30rem]" />
        </div>
        <div className="flex min-w-0 flex-col gap-4 p-5 sm:p-8">
          <p className="flex items-center gap-1.5 text-sm font-bold text-blue-700"><Huellita size={14} />{p.categoria}</p>
          <h1 className="text-2xl font-extrabold leading-tight text-[#0B1D3A] sm:text-3xl">{p.nombre}</h1>
          <div aria-live="polite"><InsigniaStock info={info} /></div>
          <div>
            {p.antes && <s className="text-slate-400">{mxn(p.antes)}</s>}
            <p className="text-4xl font-extrabold text-[#0B1D3A]">{mxn(p.precio)}</p>
            {p.antes && <p className="flex items-center gap-1 text-sm font-semibold text-green-700"><Corazon size={12} />Ahorras {mxn(p.antes - p.precio)}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {!info.agotado && <Cantidad valor={cant} cambiar={setN} max={info.disp} />}
            <button
              onClick={() => { agregar(p, cant); setN(1); }}
              disabled={info.agotado}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 px-6 py-3 font-extrabold text-[#0B1D3A] hover:from-amber-200 hover:to-amber-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/70 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-500"
            >
              <ShoppingBag size={18} aria-hidden="true" />{info.agotado ? "Agotado" : "Agregar al carrito"}
            </button>
          </div>
          <p className="flex items-center gap-2 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-slate-700">
            <Truck size={18} className="shrink-0 text-blue-800" aria-hidden="true" />Envío gratis en compras desde {mxn(ENVIO_GRATIS)}
          </p>
          {p.desc && (
            <section className="border-t border-pink-100 pt-4">
              <h2 className="font-extrabold text-[#0B1D3A]">Descripción</h2>
              <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-600">{p.desc}</p>
            </section>
          )}
        </div>
      </article>
    </main>
  );
}
