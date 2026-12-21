import { useRef } from "react";
import { ChevronLeft, ChevronRight, Truck } from "lucide-react";
import { Destello, Huellita, Corazon } from "./Kawaii";
import { Foto } from "./CategoriasGrid";
import { mxn } from "../config/tienda";

const TONOS = ["bg-sky-200", "bg-pink-200", "bg-teal-200", "bg-amber-200"];

// Hero suave + carrusel de campañas. Las campañas salen del catálogo: categorías con más productos.
export default function HeroCampanas({ productos, onElegir, onVer, envioGratis, mascota = "/pochacco-header.png" }) {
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
    <section className="mx-auto max-w-7xl px-4 pt-4">
      <div className={`grid gap-4 rounded-[32px] bg-gradient-to-br from-sky-50 via-white to-pink-50 p-4 sm:p-6 ${campanas.length ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : ""}`}>
        <div className="relative flex min-w-0 items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-[#0B1D3A]">MercadoLíder Gold • +10,000 ventas</p>
            <h1 className="pocha-marca mt-3 text-3xl font-extrabold leading-tight text-[#0B1D3A] xl:text-4xl">
              PochaccaShop: <span className="block text-pink-500">todo lo útil <span className="text-[#0B1D3A]">en un lugar</span></span>
            </h1>
            <p className="mt-2 text-sm text-slate-600">Con la trayectoria de POCHACCA2013, MercadoLíder Gold.</p>
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-[#0B1D3A]"><Truck size={18} className="text-sky-500" />Envío gratis desde {mxn(envioGratis)}</p>
            <button onClick={onVer} className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 px-6 py-3 text-sm font-extrabold text-[#0B1D3A] shadow-md hover:from-amber-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300">
              Ver productos <Huellita size={14} />
            </button>
          </div>
          <img src={mascota} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="w-24 shrink-0 object-contain sm:w-36" />
          <Destello size={14} color="#FDE68A" className="pocha-brillo absolute right-2 top-2" />
          <Corazon size={14} className="absolute bottom-2 right-4" />
        </div>

        {campanas.length > 0 && (
          <div className="relative min-w-0 self-center">
            <div ref={riel} className="sin-barra flex snap-x gap-3 overflow-x-auto py-1">
              {campanas.map(({ c, total, p }, i) => (
                <button key={c} onClick={() => onElegir(c)} className={`flex w-40 shrink-0 snap-start flex-col rounded-3xl p-3 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#0B1D3A] ${TONOS[i % TONOS.length]}`}>
                  <span className="pocha-marca truncate text-lg font-extrabold text-[#0B1D3A]">{c}</span>
                  <span className="text-xs font-semibold text-slate-700">{total} {total === 1 ? "producto" : "productos"}</span>
                  <span className="my-3 block overflow-hidden rounded-2xl bg-white">
                    <Foto key={p.foto} p={p} mostrarNombre={false} className="aspect-square w-full" />
                  </span>
                  <span className="rounded-full bg-white py-2 text-center text-xs font-extrabold text-[#0B1D3A]">Ver {total === 1 ? "producto" : "productos"}</span>
                </button>
              ))}
            </div>
            <button type="button" aria-label="Campañas anteriores" onClick={() => mover(-1)} className={`${flecha} -left-3`}><ChevronLeft size={20} /></button>
            <button type="button" aria-label="Más campañas" onClick={() => mover(1)} className={`${flecha} -right-3`}><ChevronRight size={20} /></button>
          </div>
        )}
      </div>
    </section>
  );
}
