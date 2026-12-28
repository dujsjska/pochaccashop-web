// src/components/ProductoCard.jsx
import { useState } from "react";
import { Gift, ShoppingBag } from "lucide-react";
import { Corazon } from "./Kawaii";
import { mxn } from "../config/tienda";
import { infoStock } from "../hooks/useProductos";
import { alClicEnlace, rutaProducto } from "../hooks/useRuta";
import useListaRegalos from "../hooks/useListaRegalos";
import Estrellas from "./Estrellas";

// Color de fondo de la tarjeta según la categoría (crema si es una categoría nueva)
const COLOR_CATEGORIA = {
  "Belleza": "#FCE7F3",
  "Ferretería": "#DCEBFF",
  "Bebés": "#D1FAE5",
  "Papelería": "#FFF3C4",
  "Accesorios": "#EDE4FF",
  "Salud": "#D5F5F6",
  "Fiestas": "#FFE4D1",
  "Ropa Interior": "#F9D5E8",
  "Mascotas": "#E7F6C8",
  "Hogar": "#FFEFD0",
  "Autos y Ciclismo": "#D9E2F5",
};

// Sin foto: la inicial del producto en grande, sobre el color de su categoría
function SinFoto({ nombre, agotado }) {
  const inicial = nombre.match(/\p{L}/u)?.[0]?.toUpperCase() ?? "?";
  return (
    <div role="img" aria-label={`${nombre} (sin foto)`} className="absolute inset-0 grid place-items-center">
      <span
        aria-hidden="true"
        className={`pocha-marca -rotate-[8deg] select-none text-[6.5rem] font-extrabold leading-none text-white sm:text-[9rem] ${agotado ? "opacity-40" : ""}`}
        style={{ WebkitTextStroke: "3px #0B1D3A", paintOrder: "stroke fill" }}
      >
        {inicial}
      </span>
    </div>
  );
}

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
      className="relative m-1 mb-0 block overflow-hidden rounded-[13px] focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60"
      style={{ background: COLOR_CATEGORIA[p.categoria] ?? "#FFF3C4" }}
    >
      <div className={`relative aspect-square w-full transition duration-500 ${validas.length ? "group-hover:scale-105" : ""} ${validas.length && agotado ? "grayscale opacity-60" : ""}`}>
        {validas.length === 0 ? (
          <SinFoto nombre={p.nombre} agotado={agotado} />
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
        <span className="pocha-marca absolute left-0 top-3 rounded-r-[10px] border-2 border-l-0 border-marino bg-dorado px-3 py-0.5 text-base font-extrabold leading-6 text-marino shadow-[2px_3px_0_#0B1D3A]">
          -{Math.round((1 - p.precio / p.antes) * 100)}%
        </span>
      )}
      {agotado && (
        <span className="pocha-marca pointer-events-none absolute -left-[20%] -right-[20%] top-[42%] -rotate-[9deg] bg-marino py-1 text-center text-base font-extrabold uppercase tracking-[0.12em] text-white">
          Agotado
        </span>
      )}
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
    <article className="group relative flex flex-col rounded-[22px] border-2 border-marino bg-white transition duration-200 hover:-translate-y-1 hover:shadow-pk-rosa focus-within:shadow-pk-rosa motion-reduce:transition-none">
      <div className="relative">
        <ImagenTarjeta p={p} abrir={() => onVista(p)} agotado={info.agotado} />
        <button
          type="button"
          onClick={() => (conOpciones ? onVista(p) : alternar(p.id))}
          disabled={info.sinConfirmar && !enLista}
          aria-pressed={conOpciones ? undefined : enLista}
          aria-label={conOpciones ? `Elegir opción de ${p.nombre} para tu lista de regalos` : `${enLista ? "Quitar de" : "Guardar en"} la lista de regalos: ${p.nombre}`}
          title={conOpciones ? "Elige una opción para regalar" : enLista ? "Quitar de la lista de regalos" : "Guardar en la lista de regalos"}
          className={`absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-xl border-2 border-marino text-marino transition hover:scale-110 focus:outline-none focus-visible:ring-4 focus-visible:ring-pink-300 motion-reduce:transition-none ${
            enLista ? "bg-rosa-marca" : "bg-white hover:bg-rosa-suave"
          }`}
        >
          <Gift size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
        <p className="truncate text-[0.7rem] font-extrabold uppercase tracking-wider text-pink-700">{p.categoria}</p>
        {/* Alto mínimo del bloque: así la línea de corte y los precios quedan alineados entre tarjetas */}
        <div className="min-h-[4.25rem]">
          <a href={rutaProducto(p.id)} onClick={(e) => alClicEnlace(e, () => onVista(p))} className="mt-1.5 block cursor-pointer rounded-md text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60">
            <h3 title={p.nombre} className="[font-family:inherit] line-clamp-2 text-sm font-bold leading-5 text-marino underline-offset-2 transition hover:text-blue-700 hover:underline group-hover:text-blue-900">{p.nombre}</h3>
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
        <p className={`mt-1 flex items-center gap-1.5 text-xs font-bold ${info.agotado || info.sinConfirmar ? "text-slate-600" : info.disp > 5 ? "text-green-700" : "text-amber-800"}`}>
          <i className={`h-2 w-2 shrink-0 rounded-full ${info.punto}`} aria-hidden="true" />
          {info.texto}
        </p>
        {/* Línea de corte del boleto, con una muesca en cada orilla */}
        <div aria-hidden="true" className="relative -mx-3 mt-3 border-t-2 border-dashed border-[#B9C7E3] sm:-mx-3.5">
          <i className="absolute -left-[10px] -top-[9px] h-4 w-4 rounded-full border-2 border-marino bg-fondo [clip-path:inset(0_0_0_50%)]" />
          <i className="absolute -right-[10px] -top-[9px] h-4 w-4 rounded-full border-2 border-marino bg-fondo [clip-path:inset(0_50%_0_0)]" />
        </div>
        <div className="mb-3 mt-3">
          <s className="block h-4 text-xs leading-4 text-slate-500">{p.antes ? mxn(p.antes) : ""}</s>
          <span className="pocha-marca block text-2xl font-extrabold leading-7 text-marino sm:text-[1.75rem]">{mxn(p.precio)}</span>
          <p className="flex h-4 items-center gap-1 text-xs font-semibold leading-4 text-green-700">
            {p.antes && <><Corazon size={10} />Ahorras {mxn(p.antes - p.precio)}</>}
          </p>
        </div>
        <button
          onClick={() => onAgregar(p)}
          disabled={info.agotado || info.sinConfirmar}
          className={`mt-auto inline-flex w-full items-center justify-center gap-1.5 rounded-[14px] border-2 px-2 py-2.5 text-xs font-extrabold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 sm:text-sm ${
            info.agotado || info.sinConfirmar
              ? "cursor-not-allowed border-slate-300 bg-slate-200 text-slate-600"
              : "border-marino bg-dorado text-marino shadow-pk-sm hover:bg-amber-300 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
          }`}
        >
          {!info.agotado && !info.sinConfirmar && <ShoppingBag size={16} aria-hidden="true" className="hidden shrink-0 min-[420px]:block" />}
          {info.sinConfirmar ? "No disponible por ahora" : info.agotado ? "Agotado" : "Agregar al carrito"}
        </button>
      </div>
    </article>
  );
}
