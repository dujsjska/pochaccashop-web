// src/components/MasVendidosPage.jsx — "Lo más vendido" (/mas-vendidos y /mas-vendidos/:categoria)
import { useEffect, useRef, useState } from "react";
import { Foto } from "./CategoriasGrid";
import { Corazon, Destello } from "./Kawaii";
import Estrellas from "./Estrellas";
import { EsqueletoProductos } from "./Esqueletos";
import { mxn } from "../config/tienda";
import { supabase } from "../lib/supabase";
import { alClicEnlace, rutaMasVendidos, rutaProducto } from "../hooks/useRuta";

const TODAS = "Cualquier categoría";
const TANDA = 10; // puestos que se agregan a la lista cada vez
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

// Color de cada escalón: oro, celeste y rosa. En escritorio se acomodan 2 · 1 · 3
const ESCALONES = [
  { bloque: "h-24 bg-dorado sm:h-32", lugar: "col-span-2 mx-auto w-2/3 sm:order-2 sm:col-span-1 sm:w-full", foto: "shadow-pk-rosa" },
  { bloque: "h-16 bg-celeste sm:h-20", lugar: "sm:order-1", foto: "shadow-pk-sm" },
  { bloque: "h-16 bg-rosa-suave sm:h-14", lugar: "sm:order-3", foto: "shadow-pk-sm" },
];

const sinExistencias = (p) => !p.variantesSinConfirmar && p.stock <= 0; // sin variantes cargadas el stock base no dice nada

function Precio({ p, className = "" }) {
  const { precio, antes, desde } = precioTarjeta(p);
  return (
    <div className={className}>
      {antes > precio && <s className="block text-xs text-slate-500">{mxn(antes)}</s>}
      <p className="whitespace-nowrap text-base font-extrabold text-marino sm:text-lg">
        {desde && <span className="mr-1 text-xs font-bold text-slate-500">Desde</span>}
        {mxn(precio)}
      </p>
      {sinExistencias(p) && <p className="text-xs font-bold text-slate-500">Agotado</p>}
    </div>
  );
}

function Resenas({ datos, className = "" }) {
  if (!(datos?.resenas > 0)) return null;
  return (
    <p className={`flex items-center gap-1 text-xs text-slate-600 ${className}`}>
      <Estrellas valor={Number(datos.estrellas)} size={14} />
      <span>{datos.resenas}</span>
    </p>
  );
}

function Escalon({ p, puesto, datos, onVer }) {
  const { bloque, lugar, foto } = ESCALONES[puesto - 1];
  return (
    <li className={`flex min-w-0 flex-col justify-end ${lugar}`}>
      <a href={rutaProducto(p.id)} onClick={(e) => alClicEnlace(e, () => onVer(p))} className={`group flex min-w-0 flex-col items-center rounded-3xl text-center ${foco}`}>
        <div className="relative w-full">
          {puesto === 1 && (
            <>
              <img src="/pochacco-header.png" alt="" className="absolute -right-2 -top-9 z-10 h-16 w-16 rotate-12 object-contain sm:-right-5 sm:-top-11 sm:h-20 sm:w-20" />
              <Destello color="#FFD43B" size={22} className="absolute -left-2 -top-3 z-10" />
              <Corazon size={18} color="#EC4899" className="absolute -left-4 top-1/2 z-10 -rotate-12" />
            </>
          )}
          <div className={`aspect-square w-full rounded-3xl border-2 border-marino bg-white p-2 transition group-hover:-translate-y-1 motion-reduce:transition-none sm:p-3 ${foto}`}>
            <Foto key={p.foto} p={p} mostrarNombre={false} className={`h-full w-full rounded-2xl ${sinExistencias(p) ? "opacity-60 grayscale" : ""}`} />
          </div>
        </div>
        <h3 title={p.nombre} className="[font-family:inherit] mt-3 line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-900 group-hover:underline">{p.nombre}</h3>
        <Resenas datos={datos} className="mt-1" />
        <Precio p={p} className="mt-1" />
      </a>
      <div aria-hidden="true" className={`pocha-marca mt-2 grid place-items-center rounded-t-2xl border-2 border-b-4 border-marino text-4xl font-extrabold text-marino sm:text-5xl ${bloque}`}>
        {puesto}
      </div>
      <span className="sr-only">Puesto {puesto}</span>
    </li>
  );
}

function Renglon({ p, puesto, datos, onVer }) {
  return (
    <li>
      <a href={rutaProducto(p.id)} onClick={(e) => alClicEnlace(e, () => onVer(p))} className={`group flex items-center gap-3 px-3 py-3 transition hover:bg-celeste/50 sm:gap-4 sm:px-5 ${foco}`}>
        {puesto && <span className="pocha-marca w-8 shrink-0 text-center text-2xl font-extrabold text-marino sm:w-10">{puesto}</span>}
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-marino bg-white p-1 sm:h-20 sm:w-20">
          <Foto key={p.foto} p={p} mostrarNombre={false} compacta className={`h-full w-full rounded-xl ${sinExistencias(p) ? "opacity-60 grayscale" : ""}`} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 title={p.nombre} className="[font-family:inherit] line-clamp-2 text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-900 group-hover:underline">{p.nombre}</h3>
          <Resenas datos={datos} className="mt-1" />
        </div>
        <Precio p={p} className="shrink-0 text-right" />
      </a>
    </li>
  );
}

// Podio con los 3 primeros y lista con los demás. Sin ranking no hay podio ni números.
function Clasificacion({ lista, ranking, conBadges, onVer }) {
  const [cuantos, setCuantos] = useState(TANDA);
  const enPodio = conBadges ? 3 : 0;
  const podio = lista.slice(0, enPodio);
  const resto = lista.slice(enPodio);
  const datos = (p) => ranking.get(String(p.id));

  return (
    <div className="min-w-0 space-y-6">
      {podio.length > 0 && (
        <ol className="grid grid-cols-2 items-end gap-x-3 gap-y-6 px-2 pt-10 sm:grid-cols-3 sm:gap-x-5 sm:px-5">
          {podio.map((p, i) => <Escalon key={p.id} p={p} puesto={i + 1} datos={datos(p)} onVer={onVer} />)}
        </ol>
      )}
      {resto.length > 0 && (
        <ol start={enPodio + 1} className="divide-y-2 divide-dashed divide-rosa-suave/60 overflow-hidden rounded-3xl border-2 border-marino bg-white shadow-pk-sm">
          {resto.slice(0, cuantos).map((p, i) => <Renglon key={p.id} p={p} puesto={conBadges ? enPodio + i + 1 : null} datos={datos(p)} onVer={onVer} />)}
        </ol>
      )}
      {resto.length > cuantos && (
        <div className="text-center">
          <button type="button" onClick={() => setCuantos((n) => n + TANDA)} className={`pocha-marca rounded-full border-2 border-marino bg-dorado px-6 py-2 font-bold text-marino shadow-pk-sm transition hover:-translate-y-0.5 ${foco}`}>
            Ver más puestos
          </button>
        </div>
      )}
    </div>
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
    <nav aria-label="Categorías" className="min-w-0 lg:sticky lg:top-40 lg:self-start lg:rounded-3xl lg:border-2 lg:border-marino lg:bg-white lg:p-3 lg:shadow-pk-sm">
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
                  on ? "border-marino bg-rosa-suave text-marino" : "border-slate-200 bg-white text-slate-700 hover:bg-celeste hover:text-marino"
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
  const categorias = [...new Set(ordenados.map((p) => p.categoria))].sort((a, b) => a.localeCompare(b, "es"));
  const seleccion = categoria ? ordenados.filter((p) => p.categoria === categoria) : ordenados;

  return (
    <main className="mx-auto max-w-7xl px-4 py-4">
      <nav aria-label="Ruta de navegación" className="flex items-center gap-2 text-sm text-slate-500">
        <a href="/" onClick={(e) => alClicEnlace(e, onInicio)} className={`rounded font-bold text-blue-800 hover:underline ${foco}`}>Inicio</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Lo más vendido</span>
      </nav>

      <header className="mt-3 text-center">
        <h1 className="pocha-marca text-3xl font-extrabold text-marino sm:text-4xl">
          Lo más vendido{categoria && <> en <span className="text-rosa-marca">{categoria}</span></>}
        </h1>
      </header>

      {estado === "error" && !productos.length ? (
        <div className="py-16 text-center">
          <p className="font-bold text-[#0B1D3A]">No pudimos cargar los productos.</p>
          <button type="button" onClick={onReintentar} className={`mt-4 rounded-full bg-[#0B1D3A] px-5 py-2.5 font-bold text-white ${foco}`}>Reintentar</button>
        </div>
      ) : cargando || (productos.length > 0 && !ranking) ? (
        <EsqueletoProductos cuantos={4} className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4" />
      ) : !listo ? (
        <p className="py-16 text-center text-slate-600">Aún no hay productos disponibles.</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <Filtro categorias={categorias} activa={categoria} onElegir={onElegirCategoria} />
          {seleccion.length ? (
            <Clasificacion key={categoria || TODAS} lista={seleccion} ranking={ranking} conBadges={conBadges} onVer={onVerProducto} />
          ) : (
            <p className="py-10 text-center text-slate-600">No hay productos en esta categoría.</p>
          )}
        </div>
      )}
    </main>
  );
}
