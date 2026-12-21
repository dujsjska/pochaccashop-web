import { useRef } from "react";
import { ChevronLeft, ChevronRight, Truck } from "lucide-react";
import { Destello, Huellita, Corazon } from "./Kawaii";
import { Foto } from "./CategoriasGrid";
import { mxn } from "../config/tienda";

const TONOS = ["bg-sky-300", "bg-pink-300", "bg-teal-300", "bg-amber-300"];

// Hero a todo lo ancho y, debajo, tarjetas sticker con las categorías que tienen más productos.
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
    <>
      <section className="mx-auto max-w-7xl px-4 pt-4">
        <div className="relative flex items-center gap-3 overflow-hidden rounded-[32px] bg-gradient-to-r from-sky-100 via-white to-pink-100 p-5 sm:p-10">
          <div className="relative z-10 min-w-0 flex-1">
            <p className="inline-block rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-bold text-[#0B1D3A]">MercadoLíder Gold • +10,000 ventas</p>
            <h1 className="pocha-marca mt-4 text-3xl font-extrabold leading-tight text-[#0B1D3A] sm:text-5xl">
              PochaccaShop: <span className="block"><span className="text-pink-500">todo lo útil</span> en un lugar</span>
            </h1>
            <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-[#0B1D3A] sm:text-base">
              <Truck size={20} className="shrink-0 text-sky-500" />Envío gratis desde {mxn(envioGratis)}{/\.\d{2}/.test(mxn(envioGratis)) ? "" : ".00"}
            </p>
            <button onClick={onVer} className="mt-5 inline-flex items-center gap-3 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 px-8 py-3 text-sm font-extrabold text-[#0B1D3A] shadow-md hover:from-amber-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300">
              Ver productos <Huellita size={16} />
            </button>
          </div>
          <img src={mascota} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="w-24 shrink-0 object-contain drop-shadow-xl sm:w-56 lg:mr-12 lg:w-72" />
          <Destello size={16} color="#FDE68A" className="pocha-brillo absolute right-6 top-6" />
          <Destello size={11} color="#F9A8C9" className="pocha-brillo absolute bottom-8 right-1/3" />
          <Corazon size={18} className="absolute bottom-5 right-6" />
        </div>
      </section>

      {campanas.length > 0 && (
        <section aria-label="Categorías destacadas" className="mx-auto max-w-7xl px-4 pt-8">
          <div className="relative">
            <div ref={riel} className="sin-barra flex snap-x gap-4 overflow-x-auto py-1">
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
