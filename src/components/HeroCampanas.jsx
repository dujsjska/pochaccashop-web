import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Destello } from "./Kawaii";
import { Foto } from "./CategoriasGrid";
import { mxn } from "../config/tienda";

const TONOS = ["bg-sky-300", "bg-pink-300", "bg-teal-300", "bg-amber-300"];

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
  const flecha = "absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white text-[#0B1D3A] shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 sm:grid";

  return (
    <>
      <section className="mx-auto max-w-7xl px-4 pt-4">
        {/* Los textos van dentro de la imagen; el h1 oculto los conserva para buscadores y lectores de pantalla */}
        <h1 className="sr-only">PochaccaShop: todo lo útil en un lugar. MercadoLíder Gold, +10,000 ventas. Envío gratis desde {mxn(envioGratis)}</h1>
        <div className="relative">
          <img src="/hero-banner.webp" alt="" width="2500" height="1153" fetchPriority="high" className="block h-auto w-full" />
          {/* Botón transparente sobre el "Ver productos" dibujado en la imagen */}
          <button type="button" onClick={onVer} aria-label="Ver productos" className="absolute left-[5.6%] top-[65.3%] h-[11.1%] w-[21.4%] rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 after:absolute after:-inset-x-1 after:-inset-y-3 sm:after:hidden" />
        </div>
      </section>

      {campanas.length > 0 && (
        <section aria-label="Categorías destacadas" className="mx-auto max-w-7xl px-4 pt-8">
          <div className="relative">
            <div ref={riel} className="sin-barra flex snap-x gap-3 md:gap-4 overflow-x-auto py-1">
              {campanas.map(({ c, total, p }, i) => (
                <button key={c} onClick={() => onElegir(c)} className={`relative flex w-52 shrink-0 snap-start flex-col rounded-[28px] p-4 text-left lg:w-[calc(25%-0.75rem)] focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#0B1D3A] ${TONOS[i % TONOS.length]}`}>
                  <Destello size={12} color="#FFFFFF" className="absolute right-4 top-4" />
                  <span className="pocha-marca truncate pr-4 text-xl font-extrabold text-[#0B1D3A]">{c}</span>
                  <span className="text-xs font-semibold text-[#0B1D3A]">{total} {total === 1 ? "producto" : "productos"}</span>
                  <span className={`my-4 block overflow-hidden rounded-3xl border-4 border-white bg-white shadow-lg ${i % 2 ? "rotate-2" : "-rotate-2"}`}>
                    <Foto key={p.foto} p={p} mostrarNombre={false} className="aspect-square w-full" />
                  </span>
                  <span className="rounded-full bg-white py-2 text-center text-xs font-extrabold text-[#0B1D3A] shadow-sm">Ver {total} {total === 1 ? "producto" : "productos"}</span>
                  <span className="mt-2 text-center text-xs font-medium text-[#0B1D3A]">Hasta agotar existencias</span>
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
