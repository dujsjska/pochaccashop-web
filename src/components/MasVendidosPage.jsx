// src/components/MasVendidosPage.jsx — "Lo más vendido" (/mas-vendidos y /mas-vendidos/:categoria)
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { Foto } from "./CategoriasGrid";
import { Huellita } from "./Kawaii";
import { mxn } from "../config/tienda";
import { supabase } from "../lib/supabase";
import { alClicEnlace, rutaMasVendidos, rutaProducto } from "../hooks/useRuta";

const TODAS = "Cualquier categoría";
const TOPE_FILA = 10; // productos por carrusel en la vista general
const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";

// Se conserva entre visitas para que "Volver" desde un producto regrese al mismo punto sin parpadeo
let cacheRanking = null;

// Map producto_id → { puesto, estrellas, resenas }. null = cargando; Map vacío = no se pudo consultar.
function useRanking() {
  const [ranking, setRanking] = useState(cacheRanking);
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const { data, error } = await supabase.rpc("obtener_mas_vendidos");
        if (error) throw error;
        cacheRanking = new Map(data.map((f) => [String(f.producto_id), f]));
        if (vivo) setRanking(cacheRanking);
      } catch {
        if (vivo) setRanking((previo) => previo ?? new Map());
      }
    })();
    return () => { vivo = false; };
  }, []);
  return ranking;
}

// Precio visible: con variantes de precios distintos se muestra "Desde" el menor
function precioTarjeta(p) {
  if (!p.variantes?.length) return { precio: p.precio, antes: p.antes, desde: false };
  const precios = p.variantes.map((v) => v.precio);
  const precio = Math.min(...precios);
  const usaBase = p.variantes.every((v) => !v.precioPropio);
  return { precio, antes: usaBase ? p.antes : null, desde: new Set(precios).size > 1 };
}

function Tarjeta({ p, puesto, datos, onVer, className = "" }) {
  const { precio, antes, desde } = precioTarjeta(p);
  const agotado = p.stock <= 0;
  return (
    <a
      href={rutaProducto(p.id)}
      onClick={(e) => alClicEnlace(e, () => onVer(p))}
      className={`group relative flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-slate-200 bg-white transition hover:border-sky-300 hover:shadow-[0_16px_32px_-18px_rgba(11,29,58,.45)] ${foco} ${className}`}
    >
      {puesto && (
        <span
          className={`absolute left-0 top-0 z-10 rounded-br-2xl px-3 py-1 text-sm font-extrabold ${
            puesto === 1 ? "bg-amber-300 text-[#0B1D3A]" : "bg-[#0B1D3A] text-white"
          }`}
        >
          #{puesto}
        </span>
      )}
      <div className={`aspect-square w-full p-3 ${agotado ? "opacity-60 grayscale" : ""}`}>
        <Foto key={p.foto} p={p} mostrarNombre={false} className="h-full w-full" />
      </div>
      <div className="flex flex-1 flex-col gap-1 border-t border-slate-100 p-3">
        <h3 title={p.nombre} className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-900">{p.nombre}</h3>
        {datos?.resenas > 0 && (
          <p className="flex items-center gap-1 text-xs text-slate-600">
            <span className="inline-flex" role="img" aria-label={`${datos.estrellas} de 5 estrellas`}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Star key={i} size={13} aria-hidden="true" className={i <= Math.round(datos.estrellas) ? "fill-amber-400 text-amber-400" : "text-slate-300"} />
              ))}
            </span>
            <span>({datos.resenas})</span>
          </p>
        )}
        <div className="mt-auto">
          {antes > precio && <s className="block text-xs text-slate-400">{mxn(antes)}</s>}
          <p className="text-lg font-extrabold text-[#0B1D3A]">
            {desde && <span className="mr-1 text-xs font-bold text-slate-500">Desde</span>}
            {mxn(precio)}
          </p>
          {agotado && <p className="text-xs font-bold text-slate-500">Agotado</p>}
        </div>
      </div>
    </a>
  );
}

function Fila({ categoria, lista, ranking, conBadges, onVerMas, onVer }) {
  const riel = useRef(null);
  const [bordes, setBordes] = useState({ inicio: true, fin: true });

  const medir = () => {
    const el = riel.current;
    if (!el) return;
    const inicio = el.scrollLeft <= 2;
    const fin = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setBordes((b) => (b.inicio === inicio && b.fin === fin ? b : { inicio, fin }));
  };
  useEffect(() => {
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(riel.current);
    return () => obs.disconnect();
  }, [lista.length]);

  const mover = (d) => riel.current.scrollBy({ left: d * riel.current.clientWidth * 0.85, behavior: "smooth" });

  return (
    <section className="min-w-0 rounded-[28px] border border-slate-200 bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <h2 className="text-lg font-extrabold text-[#0B1D3A] sm:text-xl">Los más vendidos en {categoria}</h2>
          <a href={rutaMasVendidos(categoria)} onClick={(e) => alClicEnlace(e, () => onVerMas(categoria))} aria-label={`Ver más en ${categoria}`} className={`rounded text-sm font-bold text-blue-800 hover:underline ${foco}`}>Ver más</a>
        </div>
        {!(bordes.inicio && bordes.fin) && (
          <div className="flex gap-2">
            {[[-1, ChevronLeft, "Anterior", bordes.inicio], [1, ChevronRight, "Siguiente", bordes.fin]].map(([d, Icono, texto, tope]) => (
              <button key={d} type="button" onClick={() => mover(d)} disabled={tope} aria-label={`${texto} en ${categoria}`} className={`rounded-full border border-slate-300 p-2 text-[#0B1D3A] hover:bg-sky-50 disabled:opacity-30 ${foco}`}>
                <Icono size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div ref={riel} onScroll={medir} className="sin-barra mt-4 flex snap-x gap-3 overflow-x-auto p-1">
        {lista.slice(0, TOPE_FILA).map((p, i) => (
          <Tarjeta key={p.id} p={p} puesto={conBadges ? i + 1 : null} datos={ranking.get(String(p.id))} onVer={onVer} className="w-40 shrink-0 snap-start sm:w-52" />
        ))}
      </div>
    </section>
  );
}

function Filtro({ categorias, activa, onElegir }) {
  const riel = useRef(null);
  // En móvil, deja a la vista la opción elegida (p. ej. al entrar por un enlace directo)
  useEffect(() => {
    const caja = riel.current;
    const chip = caja?.querySelector("[aria-current]");
    if (chip) caja.scrollLeft = chip.offsetLeft - (caja.clientWidth - chip.offsetWidth) / 2;
  }, [activa, categorias.length]);

  return (
    <nav aria-label="Categorías" className="min-w-0 lg:sticky lg:top-40 lg:self-start lg:rounded-[28px] lg:border lg:border-slate-200 lg:bg-white lg:p-3">
      <ul ref={riel} className="sin-barra relative flex gap-2 overflow-x-auto p-1 lg:max-h-[65vh] lg:flex-col lg:gap-1 lg:overflow-y-auto">
        {["", ...categorias].map((c) => {
          const on = activa === c;
          return (
            <li key={c || TODAS} className="shrink-0">
              <a
                href={rutaMasVendidos(c)}
                onClick={(e) => alClicEnlace(e, () => onElegir(c))}
                aria-current={on ? "page" : undefined}
                className={`block whitespace-nowrap rounded-full border px-4 py-2 text-sm font-bold lg:whitespace-normal lg:rounded-xl lg:border-0 lg:px-3 ${
                  on ? "border-[#0B1D3A] bg-[#0B1D3A] text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-sky-50 hover:text-blue-900"
                } ${foco}`}
              >
                {c || TODAS}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default function MasVendidosPage({ productos, estado, categoria, onElegirCategoria, onVerProducto, onInicio, onReintentar }) {
  const ranking = useRanking();
  const cargando = estado === "cargando" && !productos.length;
  const listo = productos.length > 0 && ranking;
  const conBadges = Boolean(ranking?.size); // sin ranking no se inventan puestos

  // Orden global: puesto del servidor; si no hay dato, primero con existencias y luego lo más nuevo
  const puesto = (p) => ranking?.get(String(p.id))?.puesto ?? Infinity;
  const ordenados = [...productos].sort(
    (a, b) => (puesto(a) === puesto(b) ? (b.stock > 0) - (a.stock > 0) || b.orden - a.orden : puesto(a) - puesto(b)),
  );
  const porCategoria = new Map(); // las categorías quedan en orden de su producto mejor colocado
  for (const p of ordenados) {
    if (!porCategoria.has(p.categoria)) porCategoria.set(p.categoria, []);
    porCategoria.get(p.categoria).push(p);
  }
  const categorias = [...porCategoria.keys()].sort((a, b) => a.localeCompare(b, "es"));
  const seleccion = categoria ? porCategoria.get(categoria) : null;

  return (
    <main className="mx-auto max-w-7xl px-4 py-4">
      <nav aria-label="Ruta de navegación" className="flex items-center gap-2 text-sm text-slate-500">
        <a href="/" onClick={(e) => alClicEnlace(e, onInicio)} className={`rounded font-bold text-blue-800 hover:underline ${foco}`}>Inicio</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Lo más vendido</span>
      </nav>

      <header
        className="mt-3 rounded-[28px] px-5 py-6 text-white sm:px-8"
        style={{ background: "radial-gradient(120% 160% at 0% 0%, #12275f 0%, #0B1D3A 45%, #08143a 100%)" }}
      >
        <h1 className="pocha-marca text-2xl font-extrabold sm:text-3xl">
          Lo más vendido en PochaccaShop <Huellita size={22} className="inline-block align-middle" />
        </h1>
        <p className="mt-1 text-sm text-sky-200">Nuestros productos más populares en función de las ventas. Actualizado frecuentemente.</p>
      </header>

      {estado === "error" && !productos.length ? (
        <div className="py-16 text-center">
          <p className="font-bold text-[#0B1D3A]">No pudimos cargar los productos.</p>
          <button type="button" onClick={onReintentar} className={`mt-4 rounded-full bg-[#0B1D3A] px-5 py-2.5 font-bold text-white ${foco}`}>Reintentar</button>
        </div>
      ) : cargando || (productos.length > 0 && !ranking) ? (
        <div role="status" aria-label="Cargando" className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-[22px] bg-slate-200" />)}
        </div>
      ) : !listo ? (
        <p className="py-16 text-center text-slate-600">Aún no hay productos disponibles.</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <Filtro categorias={categorias} activa={categoria} onElegir={onElegirCategoria} />
          <div className="min-w-0 space-y-4">
            {!categoria ? (
              [...porCategoria].map(([c, lista]) => (
                <Fila key={c} categoria={c} lista={lista} ranking={ranking} conBadges={conBadges} onVerMas={onElegirCategoria} onVer={onVerProducto} />
              ))
            ) : seleccion ? (
              <section>
                <h2 className="mb-3 text-xl font-extrabold text-[#0B1D3A]">Los más vendidos en {categoria}</h2>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                  {seleccion.map((p, i) => (
                    <Tarjeta key={p.id} p={p} puesto={conBadges ? i + 1 : null} datos={ranking.get(String(p.id))} onVer={onVerProducto} />
                  ))}
                </div>
              </section>
            ) : (
              <p className="py-10 text-center text-slate-600">No hay productos en esta categoría.</p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
