// src/components/CatalogoSection.jsx
import { useState, useEffect, useRef } from "react";
import { BadgePercent, ChevronLeft, ChevronRight, X } from "lucide-react";
import { pasaPromo, nombrePromo } from "../PromocionesSection";
import { Destello } from "./Kawaii";
import ProductoCard from "./ProductoCard";
import { cantidadEnCarrito } from "../hooks/useProductos";
import { btn, normal } from "../config/tienda";

// Píldoras de categoría: cápsula clara, sin barra gris; flechas discretas y bordes difuminados al haber más opciones
function FiltroCategorias({ categorias, activa, elegir }) {
  const riel = useRef(null);
  const [borde, setBorde] = useState({ izq: false, der: false });

  const medir = () => {
    const el = riel.current;
    if (!el) return;
    const izq = el.scrollLeft > 4;
    const der = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setBorde((b) => (b.izq === izq && b.der === der ? b : { izq, der }));
  };

  useEffect(() => {
    medir();
    const el = riel.current;
    if (!el) return;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    ro?.observe(el);
    window.addEventListener("resize", medir);
    return () => { ro?.disconnect(); window.removeEventListener("resize", medir); };
  }, [categorias.length]);

  // Centra la píldora activa dentro de la barra, sin mover el scroll de la página
  useEffect(() => {
    const el = riel.current;
    const b = el?.querySelector('[aria-pressed="true"]');
    if (!el || !b) return;
    el.scrollTo({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
  }, [activa]);

  const mover = (d) => riel.current?.scrollBy({ left: d * riel.current.clientWidth * 0.7, behavior: "smooth" });
  const flecha = "absolute top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-blue-900 shadow-sm transition hover:bg-amber-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 sm:grid";

  return (
    <div className="relative mb-5">
      <div className="rounded-full border border-slate-200/80 bg-white/70 p-1.5 shadow-[0_2px_10px_-6px_rgba(11,27,74,.25)] backdrop-blur">
        <div ref={riel} onScroll={medir} role="group" aria-label="Filtrar por categoría" className="sin-barra relative flex gap-1.5 overflow-x-auto px-0.5">
          {categorias.map((c) => {
            const on = activa === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => elegir(c)}
                aria-pressed={on}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 ${
                  on ? "border-transparent text-white shadow-md" : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-blue-900"
                }`}
                style={on ? { background: "radial-gradient(120% 160% at 0% 0%, #12275f 0%, #0B1D3A 55%, #08143a 100%)", boxShadow: "0 6px 14px -6px rgba(8,20,58,.55), inset 0 1px 0 rgba(255,255,255,.12)" } : undefined}
              >
                {on && <i className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />}
                {c}
              </button>
            );
          })}
        </div>
      </div>
      {borde.izq && (
        <>
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-1.5 left-1.5 w-12 rounded-l-full bg-gradient-to-r from-white via-white/90 to-transparent" />
          <button type="button" aria-label="Ver categorías anteriores" onClick={() => mover(-1)} className={`${flecha} left-2`}><ChevronLeft size={18} /></button>
        </>
      )}
      {borde.der && (
        <>
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-1.5 right-1.5 w-12 rounded-r-full bg-gradient-to-l from-white via-white/90 to-transparent" />
          <button type="button" aria-label="Ver más categorías" onClick={() => mover(1)} className={`${flecha} right-2`}><ChevronRight size={18} /></button>
        </>
      )}
    </div>
  );
}

const POR_PAGINA = 12; // 3 filas de 4 columnas en escritorio

// Números a mostrar: todos si son pocos; si no, primera, última y vecinas de la actual con "…"
function numerosDePagina(actual, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (actual <= 4) return [1, 2, 3, 4, 5, "…fin", total];
  if (actual >= total - 3) return [1, "…ini", total - 4, total - 3, total - 2, total - 1, total];
  return [1, "…ini", actual - 1, actual, actual + 1, "…fin", total];
}

function Paginador({ actual, total, desde, hasta, cuantos, onCambiar }) {
  const base = "inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-full border px-3 text-sm font-bold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
  const reposo = "border-[#D6E0EE] bg-white text-[#0B1D3A] shadow-sm hover:border-[#0B1D3A]/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#D6E0EE]";
  return (
    <div className="mt-8 flex flex-col items-center gap-3">
      {total > 1 && (
        <nav aria-label="Páginas del catálogo" className="flex flex-wrap items-center justify-center gap-1.5">
          <button type="button" onClick={() => onCambiar(actual - 1)} disabled={actual === 1} className={`${base} ${reposo}`}>
            <ChevronLeft size={16} aria-hidden="true" /><span className="sr-only sm:not-sr-only">Anterior</span>
          </button>
          {numerosDePagina(actual, total).map((n) =>
            typeof n === "string" ? (
              <span key={n} className="px-1 text-slate-500" aria-hidden="true">…</span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => onCambiar(n)}
                aria-label={`Página ${n}`}
                aria-current={n === actual ? "page" : undefined}
                className={`${base} ${n === actual ? "border-[#0B1D3A] bg-[#0B1D3A] text-white shadow-md" : reposo}`}
              >
                {n}
              </button>
            )
          )}
          <button type="button" onClick={() => onCambiar(actual + 1)} disabled={actual === total} className={`${base} ${reposo}`}>
            <span className="sr-only sm:not-sr-only">Siguiente</span><ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}
      <p role="status" className="text-xs font-medium text-slate-600">
        Mostrando {desde}–{hasta} de {cuantos} {cuantos === 1 ? "producto" : "productos"}
      </p>
    </div>
  );
}

/**
 * Catálogo completo: filtro de categorías, banner de promoción activa, encabezado, orden, grilla y paginación.
 * El estado de filtros (categoria, promo, busqueda) vive en App porque lo comparten el header,
 * CategoriasGrid y PromocionesSection. `orden` y `pagina` solo se usan aquí, así que viven aquí.
 */
export default function CatalogoSection({
  productos, estado, carrito,
  categoria, onCategoria, sinFiltro = false,
  promo, onQuitarPromo,
  busqueda, onLimpiar,
  onReintentar, onVista, onAgregar,
  catalogoRef,
}) {
  const [orden, setOrden] = useState("destacados");

  const categorias = ["Todos", ...new Set(productos.map((p) => p.categoria))];
  const terminos = normal(busqueda).split(/\s+/).filter(Boolean);
  const visibles = productos
    .filter((p) => {
      if (categoria !== "Todos" && p.categoria !== categoria) return false;
      if (promo && !pasaPromo(promo, p)) return false;
      if (!terminos.length) return true;
      const texto = normal(`${p.nombre} ${p.desc} ${p.sku} ${p.categoria}`);
      return terminos.every((t) => texto.includes(t));
    })
    .sort((a, b) => (orden === "menor" ? a.precio - b.precio : orden === "mayor" ? b.precio - a.precio : a.orden - b.orden));

  // Al cambiar categoría, promoción, búsqueda u orden se vuelve a la página 1
  const filtros = JSON.stringify([categoria, promo, terminos, orden]);
  const [pagina, setPagina] = useState(1);
  const [filtrosPrevios, setFiltrosPrevios] = useState(filtros);
  if (filtros !== filtrosPrevios) {
    setFiltrosPrevios(filtros);
    setPagina(1);
  }
  const totalPaginas = Math.max(1, Math.ceil(visibles.length / POR_PAGINA));
  const actual = Math.min(pagina, totalPaginas); // por si el inventario se recarga con menos productos
  const inicio = (actual - 1) * POR_PAGINA;
  const enPagina = visibles.slice(inicio, inicio + POR_PAGINA);

  const cambiarPagina = (n) => {
    setPagina(n);
    // Se espera a que se pinte la nueva página antes de subir.
    // Se descuenta la altura real del header fijo (en celular es más alto) para que no tape el título.
    requestAnimationFrame(() => {
      const el = catalogoRef.current;
      if (!el) return;
      const header = document.querySelector("header")?.offsetHeight ?? 0;
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - header, behavior: "smooth" });
    });
  };

  return (
    <main ref={catalogoRef} className="mx-auto max-w-7xl scroll-mt-44 px-4 py-8 sm:scroll-mt-32 sm:pt-10">
      <div className="mb-3">
        <h2 className="pocha-marca flex flex-wrap items-center gap-x-2 text-xl font-extrabold text-[#0B1D3A]">
          {categoria === "Todos" ? "Catálogo" : categoria}
          {estado === "listo" && <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-sans text-xs font-bold text-blue-900">{visibles.length} productos</span>}
        </h2>
      </div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        {!sinFiltro && (
          <div className="min-w-0 flex-1 [&>div]:mb-0">
            <FiltroCategorias categorias={categorias} activa={categoria} elegir={onCategoria} />
          </div>
        )}
        <select value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Ordenar productos" className="sm:ml-auto rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-sky-300 focus:outline-none focus:ring-4 focus:ring-amber-300/60">
          <option value="destacados">Destacados</option>
          <option value="menor">Menor precio</option>
          <option value="mayor">Mayor precio</option>
        </select>
      </div>
      {promo && (
        <div className="relative mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden rounded-[28px] border border-amber-300/70 bg-gradient-to-r from-amber-50 via-white to-amber-50 px-3 py-2.5 shadow-[0_6px_18px_-10px_rgba(217,119,6,.45)] sm:rounded-full sm:px-4">
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#0B1D3A]"
            style={{ background: "radial-gradient(circle at 35% 30%, #FFF3B0 0%, #FDE68A 55%, #FACC15 100%)", boxShadow: "0 2px 8px rgba(250,204,21,.45), inset 0 -2px 4px rgba(217,119,6,.25)" }}
            aria-hidden="true"
          >
            <BadgePercent size={18} />
          </span>
          <p className="min-w-0 flex-1 text-sm leading-tight text-slate-700">
            <span className="block text-[0.7rem] font-bold uppercase tracking-wider text-amber-700">Promoción:</span>
            <b className="font-extrabold text-[#0B1D3A]">{nombrePromo(promo)}</b>
            <span className="text-slate-500"> · {visibles.length} {visibles.length === 1 ? "producto" : "productos"}</span>
          </p>
          <button
            onClick={onQuitarPromo}
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-blue-900/15 bg-white px-3 py-1.5 text-xs font-bold text-blue-900 transition hover:border-blue-800 hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/60"
          >
            <X size={14} />Quitar filtro
          </button>
          <Destello size={10} color="#FDE68A" className="pocha-brillo absolute right-24 top-1.5 hidden sm:block" />
        </div>
      )}
      {estado === "cargando" ? (
        <p role="status" className="animate-pulse py-16 text-center font-semibold text-blue-800">Cargando productos...</p>
      ) : estado === "error" ? (
        <div role="alert" className="py-16 text-center">
          <p className="mb-4">No se pudo cargar el inventario. Revisa tu conexión e inténtalo de nuevo.</p>
          <button className={btn} onClick={onReintentar}>Reintentar</button>
        </div>
      ) : productos.length === 0 ? (
        <div className="py-16 text-center">
          <p className="mb-4">Por ahora no hay productos disponibles. Vuelve pronto.</p>
          <button className={btn} onClick={onReintentar}>Actualizar</button>
        </div>
      ) : visibles.length === 0 ? (
        <div className="py-16 text-center">
          <p className="mb-4">No hay productos con esa búsqueda en esta categoría.</p>
          <button className={btn} onClick={onLimpiar}>Ver todos los productos</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {enPagina.map((p) => (
              <ProductoCard key={p.id} p={p} enCarrito={cantidadEnCarrito(carrito, p)} onVista={onVista} onAgregar={onAgregar} />
            ))}
          </div>
          <Paginador actual={actual} total={totalPaginas} desde={inicio + 1} hasta={inicio + enPagina.length} cuantos={visibles.length} onCambiar={cambiarPagina} />
        </>
      )}
    </main>
  );
}
