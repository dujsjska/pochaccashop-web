import { useRef } from "react";
import { ChevronLeft, ChevronRight, Truck } from "lucide-react";
import { FotoVacia } from "./Kawaii";
import { ENVIO_GRATIS, mxn } from "../config/tienda";
import { alClicEnlace, rutaProducto } from "../hooks/useRuta";

const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";

function Riel({ titulo, children, extra }) {
  const ref = useRef(null);
  const mover = (d) => ref.current.scrollBy({ left: d * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <section className="rounded-[28px] border border-slate-200 bg-white p-5 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold text-[#0B1D3A]">{titulo}</h2>
        <div className="hidden gap-2 md:flex">
          {[[-1, ChevronLeft, "Anterior"], [1, ChevronRight, "Siguiente"]].map(([d, Icono, texto]) => (
            <button key={d} onClick={() => mover(d)} aria-label={texto} className={`rounded-full border border-slate-300 p-2 text-[#0B1D3A] hover:bg-sky-50 ${foco}`}><Icono size={18} /></button>
          ))}
        </div>
      </div>
      <div ref={ref} className="mt-4 flex snap-x gap-3 overflow-x-auto scroll-smooth pb-2">{children}</div>
      {extra}
    </section>
  );
}

function Tarjeta({ p, onVer, horizontal }) {
  return (
    <a href={rutaProducto(p.id)} onClick={(e) => alClicEnlace(e, () => onVer(p))} className={`flex shrink-0 snap-start gap-3 rounded-2xl border border-slate-200 p-3 hover:border-sky-300 ${horizontal ? "w-72" : "w-44 flex-col sm:w-52"} ${foco}`}>
      <div className={`relative shrink-0 ${horizontal ? "h-24 w-24" : "aspect-square w-full"}`}>
        {p.imagenes?.[0] ? <img src={p.imagenes[0]} alt="" loading="lazy" className="h-full w-full object-contain" /> : <FotoVacia nombre={p.nombre} className="absolute inset-0" />}
      </div>
      <div className="min-w-0">
        <h3 className="[font-family:inherit] line-clamp-2 text-sm font-semibold text-slate-900">{p.nombre}</h3>
        {p.antes > p.precio && (
          <p className="mt-1 text-xs"><s className="text-slate-500">{mxn(p.antes)}</s> <b className="text-green-700">{Math.round((1 - p.precio / p.antes) * 100)}% OFF</b></p>
        )}
        <p className="text-lg font-extrabold text-[#0B1D3A]">{mxn(p.precio)}</p>
        {p.precio >= ENVIO_GRATIS && <p className="flex items-center gap-1 text-xs font-bold text-green-700"><Truck size={13} aria-hidden="true" />Envío gratis</p>}
      </div>
    </a>
  );
}

export default function Carruseles({ actual, productos, onVer, onTodos }) {
  const otros = productos.filter((p) => p.id !== actual.id && p.stock > 0);
  const misma = otros.filter((p) => p.categoria === actual.categoria);
  const similares = [...misma, ...otros.filter((p) => p.categoria !== actual.categoria && p.imagenes?.[0])].slice(0, 8);
  // Primero los que no salen en "similares", para no repetir
  const tienda = [...otros.filter((p) => !similares.includes(p)), ...similares].slice(0, 10);
  if (!otros.length) return null;
  return (
    <>
      <Riel titulo="Más productos de la tienda" extra={<a href="/" onClick={(e) => alClicEnlace(e, onTodos)} className={`mt-2 inline-block rounded font-bold text-blue-800 hover:underline ${foco}`}>Ver más productos</a>}>
        {tienda.map((p) => <Tarjeta key={p.id} p={p} onVer={onVer} horizontal />)}
      </Riel>
      <Riel titulo="Productos similares">
        {similares.map((p) => <Tarjeta key={p.id} p={p} onVer={onVer} />)}
      </Riel>
    </>
  );
}
