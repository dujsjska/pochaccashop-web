import { useRef } from "react";
import { ChevronLeft, ChevronRight, Truck } from "lucide-react";
import { Destello } from "./Kawaii";
import { Foto } from "./CategoriasGrid";
import { mxn } from "../config/tienda";

const TONOS = ["bg-pastel-azul", "bg-pastel-rosa", "bg-pastel-menta", "bg-pastel-crema"];

// Banner principal (imagen) y, debajo, tarjetas sticker con las categorías que tienen más productos.
export default function HeroCampanas({ productos, onElegir, onVer, envioGratis }) {
  const riel = useRef(null);
  const campanas = [...new Set(productos.map((p) => p.categoria))]
    .map((c) => {
      const lista = productos.filter((p) => p.categoria === c);
      return { c, total: lista.length, p: lista.find((p) => p.foto) || lista[0] };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);
  const mover = (d) => riel.current?.scrollBy({ left: d * riel.current.clientWidth * 0.8, behavior: "smooth" });
  const flecha = "absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white text-marino shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 sm:grid";

  return (
    <>
      <section className="mx-auto max-w-7xl px-4 pt-4">
        {/* Escritorio: los textos van dibujados en la imagen (el h1 queda solo para buscadores y lectores).
            Móvil: imagen vertical sin texto, con los textos y el botón en HTML encima. */}
        <div className="relative max-sm:mx-auto max-sm:max-w-sm max-sm:overflow-hidden max-sm:rounded-[28px] max-sm:border-4 max-sm:border-marino">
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

      {campanas.length > 0 && (
        <section aria-label="Categorías destacadas" className="mx-auto max-w-7xl px-4 pt-8">
          <div className="relative">
            <div ref={riel} className="sin-barra flex snap-x gap-3 md:gap-4 overflow-x-auto py-1">
              {campanas.map(({ c, total, p }, i) => (
                <button key={c} onClick={() => onElegir(c)} className={`relative flex w-52 shrink-0 snap-start flex-col rounded-[28px] p-4 text-left lg:w-[calc(25%-0.75rem)] focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-marino ${TONOS[i % TONOS.length]}`}>
                  <Destello size={12} color="#EC4899" className="absolute right-4 top-4" />
                  <span className="pocha-marca truncate pr-4 text-xl font-extrabold text-marino">{c}</span>
                  <span className="text-xs font-semibold text-marino">{total} {total === 1 ? "producto" : "productos"}</span>
                  <span className={`my-4 block overflow-hidden rounded-3xl border-4 border-white bg-white shadow-lg ${i % 2 ? "rotate-2" : "-rotate-2"}`}>
                    <Foto key={p.foto} p={p} mostrarNombre={false} className="aspect-square w-full" />
                  </span>
                  <span className="rounded-full bg-white py-2 text-center text-xs font-extrabold text-marino shadow-sm">Ver {total} {total === 1 ? "producto" : "productos"}</span>
                  <span className="mt-2 text-center text-xs font-medium text-marino">Hasta agotar existencias</span>
                </button>
              ))}
            </div>
            <button type="button" aria-label="Categorías anteriores" onClick={() => mover(-1)} className={`${flecha} -left-3`}><ChevronLeft size={20} /></button>
            <button type="button" aria-label="Más categorías" onClick={() => mover(1)} className={`${flecha} -right-3`}><ChevronRight size={20} /></button>
          </div>
        </section>
      )}
    </>
  );
}
