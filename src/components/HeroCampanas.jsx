import { ChevronRight, Truck } from "lucide-react";
import { mxn } from "../config/tienda";

// Banner principal (imagen). Las categorías viven solo en CategoriasGrid.
export default function HeroCampanas({ onVer, envioGratis }) {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-4">
      {/* Escritorio: los textos van dibujados en la imagen (el h1 queda solo para buscadores y lectores).
          Móvil: imagen vertical sin texto, con los textos y el botón en HTML encima. */}
      <div className="relative mx-auto sm:max-w-[38rem] max-sm:max-w-sm max-sm:overflow-hidden max-sm:rounded-[28px] max-sm:border-4 max-sm:border-marino">
        <picture>
          <source media="(min-width: 640px)" srcSet="/hero-banner.webp" width="2500" height="1153" />
          <img src="/hero-banner-movil.webp" alt="" width="780" height="1200" fetchPriority="high" className="block h-auto w-full" />
        </picture>

        <div className="absolute inset-x-0 top-0 flex flex-col items-center px-3 pt-4 text-center text-marino sm:sr-only">
          <p className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[0.7rem] font-bold">MercadoLíder Gold • +10,000 ventas</p>
          <h1 className="pocha-marca mt-2 text-[clamp(1.6rem,8.5vw,2.25rem)] font-extrabold leading-[1.05]">
            PochaccaShop: <span className="block text-rosa-marca">todo lo útil</span> en un lugar
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold"><Truck size={16} aria-hidden="true" />Envío gratis desde {mxn(envioGratis)}</p>
          <button type="button" onClick={onVer} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-300 px-6 text-sm font-extrabold shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 sm:hidden">
            Ver productos <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Escritorio: botón transparente sobre el "Ver productos" dibujado en la imagen */}
        <button type="button" onClick={onVer} aria-label="Ver productos" className="absolute left-[5.6%] top-[65.3%] hidden h-[11.1%] w-[21.4%] rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 sm:block" />
      </div>
    </section>
  );
}
