import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { CAMPANAS, maxDescuento, pasaPromo, textoVigencia, vigente } from "../PromocionesSection";
import { Destello } from "./Kawaii";
import ProductoCard from "./ProductoCard";
import { cantidadEnCarrito } from "../hooks/useProductos";
import { alClicEnlace } from "../hooks/useRuta";
import { ENVIO_GRATIS, btn, mxn } from "../config/tienda";

// ProductoCard no muestra mayoreo: se agrega una línea debajo sin modificar la tarjeta.
// El escalón se cuenta por opción (no se mezclan variantes), y solo se anuncia si baja el precio.
function NotaMayoreo({ p }) {
  const precios = p.variantes.length ? p.variantes.map((v) => v.precio) : [p.precio];
  const tope = Math.max(...precios);
  const escalon = p.precios_mayoreo.find((e) => e.precio_unitario < tope);
  if (!escalon) return null;
  return (
    <p className="mt-2 rounded-2xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-center text-xs font-bold text-blue-900">
      Mayoreo: {mxn(escalon.precio_unitario)} c/u desde {escalon.cantidad_minima} pzas{p.variantes.length ? " por opción" : ""}
    </p>
  );
}

function Aviso({ texto, boton, onClick }) {
  return (
    <div className="py-16 text-center">
      <p className="mb-4">{texto}</p>
      <button className={btn} onClick={onClick}>{boton}</button>
    </div>
  );
}

// Subpágina de una campaña: /promocion/:slug
export default function PromocionPage({ slug, productos, estado, carrito, onVolver, onInicio, onIrCatalogo, onReintentar, onVista, onAgregar }) {
  const campana = CAMPANAS.find((c) => c.slug === slug);
  const activa = Boolean(campana && vigente(campana));
  const lista = activa ? productos.filter((p) => pasaPromo(campana.id, p)) : [];

  useEffect(() => {
    if (!campana) return;
    const previo = document.title;
    document.title = `${campana.titulo} | PochaccaShop`;
    return () => { document.title = previo; };
  }, [campana]);

  const Icono = campana?.icono;
  const claro = Boolean(campana?.claro);

  return (
    <main className="mx-auto max-w-7xl px-4 pb-10 pt-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onVolver} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-blue-900 shadow-sm hover:border-sky-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60">
          <ArrowLeft size={16} aria-hidden="true" />Volver
        </button>
        <nav aria-label="Ruta de navegación" className="flex items-center gap-2 text-sm text-slate-500">
          <a href="/" onClick={(e) => alClicEnlace(e, onInicio)} className="font-bold text-blue-800 hover:underline">Inicio</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{campana?.titulo || "Promoción"}</span>
        </nav>
      </div>

      {!activa ? (
        <Aviso texto={campana ? "Esta promoción ya terminó." : "No encontramos esta promoción."} boton="Ver el catálogo" onClick={onIrCatalogo} />
      ) : (
        <>
          <header className={`relative isolate mb-6 overflow-hidden rounded-[32px] border p-6 sm:p-10 ${campana.estilo} ${claro ? "border-amber-700/25" : "border-amber-300/40"}`}>
            <span aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${claro ? "bg-gradient-to-br from-white/55 via-transparent to-amber-600/20" : "bg-gradient-to-br from-white/15 via-transparent to-black/30"}`} />
            <span aria-hidden="true" className={`pointer-events-none absolute -right-12 -top-12 -z-10 h-56 w-56 rounded-full blur-2xl ${claro ? "bg-white/50" : "bg-white/15"}`} />
            <Destello size={16} color={claro ? "#FFFFFF" : "#FDE68A"} className="pocha-brillo absolute right-6 top-6" />
            <Destello size={11} color={claro ? "#FFFFFF" : "#F9A8C9"} className="pocha-brillo absolute right-16 top-16" />

            <span className={`grid h-11 w-11 place-items-center rounded-full ring-1 ${claro ? "bg-slate-900/10 ring-slate-900/15" : "bg-white/15 ring-white/35"}`}>
              <Icono size={22} aria-hidden="true" />
            </span>
            <h1 className="pocha-marca mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">{campana.titulo}</h1>
            <p className={`mt-2 text-sm sm:text-base ${claro ? "text-slate-800" : "opacity-90"}`}>{campana.sub({ maxDesc: maxDescuento(productos), envioGratis: ENVIO_GRATIS })}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-bold">
              {estado === "listo" && <span className="rounded-full bg-white px-3 py-1.5 text-slate-900 shadow-sm">{lista.length} {lista.length === 1 ? "producto" : "productos"}</span>}
              <span className={`rounded-full px-3 py-1.5 ring-1 ${claro ? "bg-slate-900/10 ring-slate-900/15" : "bg-white/15 ring-white/35"}`}>{textoVigencia(campana)}</span>
            </div>
          </header>

          {estado === "cargando" ? (
            <p role="status" className="animate-pulse py-16 text-center font-semibold text-blue-800">Cargando productos...</p>
          ) : estado === "error" ? (
            <div role="alert"><Aviso texto="No se pudo cargar el inventario. Revisa tu conexión e inténtalo de nuevo." boton="Reintentar" onClick={onReintentar} /></div>
          ) : lista.length === 0 ? (
            <Aviso texto="Por ahora no hay productos en esta promoción." boton="Ver el catálogo" onClick={onIrCatalogo} />
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
              {lista.map((p) => (
                <div key={p.id} className="flex flex-col [&>article]:flex-1">
                  <ProductoCard p={p} enCarrito={cantidadEnCarrito(carrito, p)} onVista={onVista} onAgregar={onAgregar} />
                  <NotaMayoreo p={p} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
