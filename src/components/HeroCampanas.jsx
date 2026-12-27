import { ChevronRight, Truck } from "lucide-react";
import { Corazon, Destello } from "./Kawaii";
import { mxn } from "../config/tienda";

// Banner principal: dos "calcomanías" (mensaje + mascota). Las categorías viven solo en CategoriasGrid.
export default function HeroCampanas({ onVer, envioGratis }) {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-2 sm:pt-3">
      <div className="grid gap-5 md:grid-cols-[1.35fr_1fr] md:gap-6">
        {/* ---- Mensaje ---- */}
        <div className="costura relative flex flex-col items-start justify-center overflow-hidden rounded-[30px] border-[3px] border-marino bg-marino px-6 py-8 text-white shadow-pk-rosa sm:px-10 sm:py-10 lg:min-h-[25rem] lg:px-14">
          <Destello size={26} color="#FFD43B" className="pocha-brillo absolute right-7 top-7" />
          <Destello size={14} color="#F9A8D4" className="pocha-brillo absolute right-16 top-16" />
          <Corazon size={90} color="#EC4899" className="pointer-events-none absolute -bottom-6 -right-4 -rotate-12 opacity-90" />

          <h1 className="pocha-marca relative text-[clamp(2.1rem,9vw,2.75rem)] font-extrabold leading-[1] sm:text-[clamp(2.75rem,4.8vw,4.25rem)]">
            PochaccaShop:
            <span className="mt-2 block">
              <span className="inline-block -rotate-1 rounded-2xl bg-dorado px-3 pb-1 text-marino">todo lo útil</span>
            </span>
            <span className="mt-1 block text-rosa-suave">en un lugar</span>
          </h1>
          <p className="relative mt-4 flex items-center gap-2 text-sm font-semibold sm:text-lg">
            <Truck size={20} aria-hidden="true" className="shrink-0 text-dorado" />Envío gratis desde {mxn(envioGratis)}
          </p>
          <button
            type="button"
            onClick={onVer}
            className="pocha-marca relative mt-5 inline-flex min-h-12 items-center gap-2 rounded-full border-[3px] border-marino bg-dorado px-7 text-lg font-extrabold text-marino shadow-[4px_4px_0_#EC4899] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#EC4899] focus:outline-none focus-visible:ring-4 focus-visible:ring-white active:translate-y-0.5 active:shadow-[2px_2px_0_#EC4899] motion-reduce:transition-none"
          >
            Ver productos <ChevronRight size={20} strokeWidth={3} aria-hidden="true" />
          </button>
        </div>

        {/* ---- Mascota ---- (la foto es hero-banner-movil.webp: perrito sobre fondo rosa) */}
        <div className="relative">
          <div className="relative h-full min-h-72 overflow-hidden rounded-t-[10rem] rounded-b-[30px] border-[3px] border-marino bg-pastel-rosa shadow-pk sm:min-h-96">
            <img src="/hero-banner-movil.webp" alt="" width="780" height="1200" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover object-[50%_80%]" />
          </div>
          <p className="pocha-marca pocha-flota absolute -left-2 top-6 -rotate-6 rounded-2xl border-[3px] border-marino bg-white px-3 py-2 text-center text-sm font-extrabold leading-tight text-marino shadow-pk-sm sm:-left-4 sm:top-10 sm:text-base">
            MercadoLíder Gold
            <span className="block text-rosa-marca">+10,000 ventas</span>
          </p>
        </div>
      </div>
    </section>
  );
}
