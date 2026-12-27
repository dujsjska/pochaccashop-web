// src/components/ProductoCard.jsx
import { useState } from "react";
import { Gift, ShoppingBag } from "lucide-react";
import { Corazon, Huellita, FotoVacia } from "./Kawaii";
import { mxn } from "../config/tienda";
import { infoStock } from "../hooks/useProductos";
import { alClicEnlace, rutaProducto } from "../hooks/useRuta";
import useListaRegalos from "../hooks/useListaRegalos";
import Estrellas from "./Estrellas";

// Insignia de existencias: punto de color + texto (misma forma en todas las tarjetas)
export function InsigniaStock({ info }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold leading-5 ${info.clase}`}>
      <i className={`h-1.5 w-1.5 rounded-full ${info.punto}`} aria-hidden="true" />
      {info.texto}
    </span>
  );
}

export function ImagenTarjeta({ p, abrir, agotado }) {
  const [rotas, setRotas] = useState({});
  const [i, setI] = useState(0);
  const validas = (p.imagenes || []).filter((u) => !rotas[u]);
  const multi = validas.length > 1;
  const activa = Math.min(i, Math.max(0, validas.length - 1));

  return (
    <a
      href={rutaProducto(p.id)}
      onClick={(e) => alClicEnlace(e, abrir)}
      onPointerEnter={(e) => { if (e.pointerType === "mouse" && multi) setI(1); }}
      onPointerLeave={() => setI(0)}
      aria-label={`Ver detalle de ${p.nombre}`}
      className="relative block overflow-hidden bg-white focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-sky-300/60"
    >
      <div className={`relative aspect-square w-full transition duration-500 ${validas.length ? "group-hover:scale-105" : ""} ${agotado ? "grayscale opacity-60" : ""}`}>
        {validas.length === 0 ? (
          // Sin foto: marco interno centrado, separado del borde de la tarjeta
          <FotoVacia nombre={p.nombre} className="absolute inset-2 rounded-xl border border-[#AFC2E3]" />
        ) : (
          validas.slice(0, 2).map((u, k) => (
            <img
              key={u}
              src={u}
              alt={k === 0 ? p.nombre : ""}
              loading="lazy"
              onError={() => setRotas((r) => ({ ...r, [u]: true }))}
              className={`absolute inset-0 h-full w-full bg-white object-contain transition-opacity duration-300 ${k === activa ? "opacity-100" : "opacity-0"}`}
            />
          ))
        )}
      </div>
      {p.antes && (
        <span
          className="absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[0.7rem] font-extrabold leading-5 text-marino shadow-sm"
          style={{ background: "radial-gradient(circle at 35% 30%, #FFF3B0 0%, #FDE68A 55%, #FACC15 100%)" }}
        >
          -{Math.round((1 - p.precio / p.antes) * 100)}%
        </span>
      )}
      {agotado && <span className="absolute right-3 top-3 rounded-full bg-marino px-2.5 py-0.5 text-[0.7rem] font-bold leading-5 text-white shadow-sm">Agotado</span>}
      {multi && (
        <span className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-slate-900/35 px-1.5 py-1 backdrop-blur-sm">
          {validas.slice(0, 5).map((_, k) => <i key={k} className={`h-1.5 rounded-full transition-all ${k === activa ? "w-3.5 bg-amber-300" : "w-1.5 bg-white/80"}`} />)}
        </span>
      )}
    </a>
  );
}

// Tarjeta del catálogo. `enCarrito` = unidades de este producto ya en el carrito.
export default function ProductoCard({ p, enCarrito, onVista, onAgregar }) {
  const info = infoStock(p, enCarrito);
  const { items, alternar } = useListaRegalos();
  const enLista = items.some((x) => x.producto_id === String(p.id));
  // Con opciones se elige en el detalle; sin opciones se guarda o quita aquí mismo
  const conOpciones = Boolean(p.variantes?.length);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#C7D5EA] bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-[#0B1D3A]/60 hover:shadow-md">
      <div className="relative">
        <ImagenTarjeta p={p} abrir={() => onVista(p)} agotado={info.agotado} />
        <button
          type="button"
          onClick={() => (conOpciones ? onVista(p) : alternar(p.id))}
          disabled={info.sinConfirmar && !enLista}
          aria-pressed={conOpciones ? undefined : enLista}
          aria-label={conOpciones ? `Elegir opción de ${p.nombre} para tu lista de regalos` : `${enLista ? "Quitar de" : "Guardar en"} la lista de regalos: ${p.nombre}`}
          title={conOpciones ? "Elige una opción para regalar" : enLista ? "Quitar de la lista de regalos" : "Guardar en la lista de regalos"}
          className={`absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-full border shadow-sm transition focus:outline-none focus-visible:ring-4 focus-visible:ring-pink-300/70 ${
            enLista ? "border-pink-400 bg-pink-400 text-white" : "border-pink-100 bg-white/95 text-pink-500 hover:bg-pink-50"
          }`}
        >
          <Gift size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-1 flex-col border-t border-[#E4EBF5] p-3 sm:p-3.5">
        <p className="flex items-center gap-1 text-[0.7rem] font-bold uppercase tracking-wide text-blue-800">
          <Huellita size={11} className="shrink-0" />
          <span className="truncate">{p.categoria}</span>
        </p>
        <div className="mt-1.5"><InsigniaStock info={info} /></div>
        {/* Alto mínimo del bloque: las estrellas van pegadas al nombre y los precios quedan alineados */}
        <div className="min-h-[3.75rem]">
          <a href={rutaProducto(p.id)} onClick={(e) => alClicEnlace(e, () => onVista(p))} className="mt-1.5 block cursor-pointer rounded-md text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60">
            <h3 title={p.nombre} className="[font-family:inherit] line-clamp-2 text-sm font-semibold leading-5 text-[#0B1D3A] underline-offset-2 transition hover:text-blue-700 hover:underline group-hover:text-blue-900">{p.nombre}</h3>
          </a>
          <div className="mt-1 flex h-4 items-center gap-1 text-xs leading-4 text-slate-600">
            {p.resenas > 0 && (
              <>
                <Estrellas valor={p.promedio} size={14} />
                <span aria-label={`${p.resenas} ${p.resenas === 1 ? "opinión" : "opiniones"}`}>{p.resenas}</span>
              </>
            )}
          </div>
        </div>
        <div className="mb-3 mt-2">
          <s className="block h-4 text-xs leading-4 text-slate-500">{p.antes ? mxn(p.antes) : ""}</s>
          <span className="block text-xl font-extrabold leading-7 text-marino sm:text-2xl">{mxn(p.precio)}</span>
          <p className="flex h-4 items-center gap-1 text-xs font-semibold leading-4 text-green-700">
            {p.antes && <><Corazon size={10} />Ahorras {mxn(p.antes - p.precio)}</>}
          </p>
        </div>
        <button
          onClick={() => onAgregar(p)}
          disabled={info.agotado || info.sinConfirmar}
          className={`mt-auto inline-flex w-full items-center justify-center gap-1.5 rounded-full px-2 py-2.5 text-xs font-extrabold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/70 sm:text-sm ${
            info.agotado || info.sinConfirmar
              ? "cursor-not-allowed bg-slate-200 text-slate-600"
              : "bg-gradient-to-b from-amber-300 to-amber-400 text-marino shadow-[0_4px_10px_-4px_rgba(217,119,6,.6),inset_0_1px_0_rgba(255,255,255,.55)] hover:from-amber-200 hover:to-amber-300 active:translate-y-px"
          }`}
        >
          {!info.agotado && !info.sinConfirmar && <ShoppingBag size={16} aria-hidden="true" className="hidden shrink-0 min-[420px]:block" />}
          {info.sinConfirmar ? "No disponible por ahora" : info.agotado ? "Agotado" : "Agregar al carrito"}
        </button>
      </div>
    </article>
  );
}
