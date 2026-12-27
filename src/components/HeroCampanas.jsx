import { ChevronRight, Truck } from "lucide-react";
import { mxn } from "../config/tienda";

// Banner principal (imagen). Las categorías viven solo en CategoriasGrid.
export default function HeroCampanas({ onVer, envioGratis }) {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-4">
      {/* Móvil: imagen vertical sin texto, con los textos y el botón encima.
          Escritorio: banner bajo a todo lo ancho; el perrito es un recorte de hero-banner.webp. */}
      <div className="relative overflow-hidden rounded-[28px] border-4 border-marino max-sm:mx-auto max-sm:max-w-sm sm:h-72 sm:bg-linear-to-r sm:from-sky-100 sm:via-pink-50 sm:to-pink-100">
        <img src="/hero-banner-movil.webp" alt="" width="780" height="1200" fetchPriority="high" className="block h-auto w-full sm:hidden" />

        <div aria-hidden="true" className="absolute inset-y-0 right-[6%] hidden aspect-[750/669] overflow-hidden mask-radial-from-55% mask-radial-to-72% md:block">
          <img src="/hero-banner.webp" alt="" className="absolute left-[-220%] top-[-29.3%] w-[333.3%] max-w-none" />
        </div>

        <div className="absolute inset-x-0 top-0 flex flex-col items-center px-3 pt-4 text-center text-marino sm:inset-y-0 sm:right-auto sm:items-start sm:justify-center sm:px-10 sm:pt-0 sm:text-left">
          <p className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[0.7rem] font-bold sm:text-sm">MercadoLíder Gold • +10,000 ventas</p>
          <h1 className="pocha-marca mt-2 text-[clamp(1.6rem,8.5vw,2.25rem)] font-extrabold leading-[1.05] sm:text-[clamp(2rem,4vw,3rem)]">
            PochaccaShop: <span className="block text-rosa-marca">todo lo útil <span className="text-marino max-sm:block">en un lugar</span></span>
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold sm:text-base"><Truck size={16} aria-hidden="true" />Envío gratis desde {mxn(envioGratis)}</p>
          <button type="button" onClick={onVer} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-300 px-6 text-sm font-extrabold shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 sm:mt-3">
            Ver productos <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
