import { useEffect, useMemo, useRef, useState } from "react";
import { Pata } from "./components/CategoriasGrid";
import { Panuelo } from "./components/Kawaii";
import { alClicEnlace, rutaPromocion } from "./hooks/useRuta";
import { BadgePercent, ChevronLeft, ChevronRight, Clock, Sparkles, Truck } from "lucide-react";

// ───────────── Configuración (edítala aquí) ─────────────
const TOPE_COMPLEMENTO = 200; // "Completa tu envío gratis": productos de hasta este precio
const MIN_PRODUCTOS_CAMPANA = 2; // con menos, no se muestra la tarjeta grande (la píldora y el enlace siguen)
// Vigencia en formato AAAA-MM-DD. Pasada esa fecha la campaña se oculta sola. Sin "hasta" = sin fecha límite.
// `estilo` es el fondo del boleto y el color de su texto. `icono` es solo decorativo.
export const CAMPANAS = [
  { id: "ofertas", slug: "fin-de-ano", icono: BadgePercent, estilo: "bg-marino text-white", hasta: "2026-12-31", titulo: "Ofertas de fin de año", sub: (s) => `Hasta ${s.maxDesc}% de descuento en productos seleccionados` },
  { id: "desc20", slug: "descuento-20", icono: Sparkles, estilo: "bg-rosa-marca text-marino", hasta: "2026-12-31", titulo: "20% o más de descuento", sub: () => "Los mayores ahorros del catálogo" },
  { id: "completa", slug: "envio-gratis", icono: Truck, estilo: "bg-celeste text-marino", titulo: "Completa tu envío gratis", sub: (s) => `Complementos de hasta ${mxn(TOPE_COMPLEMENTO)} para llegar a ${mxn(s.envioGratis)}` },
  { id: "ultimas", slug: "ultimas-piezas", icono: Clock, estilo: "bg-dorado text-marino", titulo: "Últimas piezas", sub: () => "Quedan pocas unidades de estos productos" },
];

const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n);
export const descuento = (p) => (p.antes ? Math.round((1 - p.precio / p.antes) * 100) : 0);

// ───────────── Reglas: la misma lógica sirve para contar y para filtrar el catálogo ─────────────
const REGLAS = {
  ofertas: (p) => !!p.antes,
  desc20: (p) => descuento(p) >= 20,
  bajo100: (p) => p.precio < 100,
  ultimas: (p) => p.stock >= 1 && p.stock <= 5,
  completa: (p) => p.precio <= TOPE_COMPLEMENTO,
};
const ETIQUETAS = { ofertas: "Todas las ofertas", desc20: "20% o más", bajo100: "Menos de $100", ultimas: "Últimas piezas", completa: "Complementos para tu envío gratis" };

// Una promo con prefijo "tag:" viene de la columna opcional `promo` de tu hoja
export const pasaPromo = (id, p) => p.stock > 0 && (id.startsWith("tag:") ? (p.promos || []).includes(id.slice(4)) : !!REGLAS[id]?.(p));
export const nombrePromo = (id) => (id.startsWith("tag:") ? id.slice(4) : ETIQUETAS[id] || id);

export const vigente = (c) => !c.hasta || new Date(`${c.hasta}T23:59:59`) >= new Date();
export const textoVigencia = (c) => (c.hasta ? `Válido hasta el ${new Date(`${c.hasta}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}` : "Hasta agotar existencias");
export const maxDescuento = (productos) => Math.max(0, ...productos.filter((p) => p.stock > 0).map(descuento));
const plural = (n) => `${n} ${n === 1 ? "producto" : "productos"}`;

/* ───────────── Detalles decorativos (mismo lenguaje que el header) ───────────── */

function MiniFoto({ p, className }) {
  const [error, setError] = useState(false);
  if (error || !p.foto) return null;
  return <img src={p.foto} alt="" loading="lazy" onError={() => setError(true)} className={`${className} rounded-2xl bg-white object-contain p-1 shadow-lg ring-2 ring-white`} />;
}

export default function PromocionesSection({ productos, activa, onElegir, onAbrirCampana, subtotal = 0, envioGratis = 0 }) {
  const riel = useRef(null);
  const [borde, setBorde] = useState({ izq: false, der: true });

  const { grupos, tags, maxDesc } = useMemo(() => {
    const tags = [...new Set(productos.flatMap((p) => p.promos || []))];
    const ids = [...Object.keys(REGLAS), ...tags.map((t) => `tag:${t}`)];
    const grupos = Object.fromEntries(ids.map((id) => [id, productos.filter((p) => pasaPromo(id, p))]));
    const maxDesc = maxDescuento(productos);
    return { grupos, tags, maxDesc };
  }, [productos]);

  const campanas = CAMPANAS.filter((c) => vigente(c) && grupos[c.id]?.length >= MIN_PRODUCTOS_CAMPANA);
  const pills = ["ofertas", "desc20", "bajo100", "ultimas", "completa", ...tags.map((t) => `tag:${t}`)].filter((id) => grupos[id]?.length);

  const medir = () => {
    const el = riel.current;
    if (el) setBorde({ izq: el.scrollLeft > 8, der: el.scrollLeft + el.clientWidth < el.scrollWidth - 8 });
  };
  useEffect(() => {
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [campanas.length]);
  const mover = (dir) => riel.current?.scrollBy({ left: dir * riel.current.clientWidth * 0.8, behavior: "smooth" });

  if (!campanas.length && !pills.length) return null;
  const faltante = subtotal > 0 && subtotal < envioGratis ? envioGratis - subtotal : 0;
  const stats = { maxDesc, envioGratis };

  const flecha = "absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border-[2.5px] border-marino bg-white text-marino shadow-pk-sm transition hover:bg-dorado focus:outline-none focus:ring-4 focus:ring-sky-400 md:flex";
  // Muescas del boleto: medios círculos del color de la página a cada lado de la perforación
  const muesca = "absolute top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border-[2.5px] border-marino bg-fondo";

  return (
    <section aria-label="Promociones" className="mx-auto max-w-7xl px-4 pt-12 sm:pt-16">
      {pills.length > 0 && (
        <div className="mb-6">
          <h2 className="pocha-marca mb-5 flex items-center gap-3 text-2xl font-extrabold text-marino sm:text-3xl">
            <Panuelo />Aprovecha tus promociones
          </h2>
          <div className="sin-barra -mx-4 flex gap-3 overflow-x-auto px-4 py-1.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-1">
            {pills.map((id) => {
              const on = activa === id;
              const Icono = id === "completa" ? Truck : Pata;
              return (
                <button key={id} onClick={() => onElegir(id)} aria-pressed={on}
                  className={`flex shrink-0 items-stretch overflow-hidden whitespace-nowrap rounded-xl border-2 border-marino text-sm font-bold text-marino transition hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 motion-reduce:transition-none ${on ? "bg-dorado shadow-pk-rosa" : "bg-white shadow-pk-sm"}`}>
                  <span className="flex items-center gap-2 px-3.5 py-2.5">
                    <Icono size={18} aria-hidden="true" className="h-[18px] w-[18px] text-rosa-marca" />
                    {nombrePromo(id)}
                  </span>
                  <span className="pocha-marca grid min-w-11 place-items-center border-l-2 border-dashed border-marino bg-celeste px-2 text-base font-extrabold">{grupos[id].length}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {campanas.length > 0 && (
        <div className="relative">
          <div ref={riel} onScroll={medir} className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-1 pb-4 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {campanas.map((c) => {
              const lista = grupos[c.id];
              const fotos = lista.filter((p) => p.foto).slice(0, 2);
              const Icono = c.icono;
              return (
                <a key={c.id} href={rutaPromocion(c.slug)} onClick={(e) => alClicEnlace(e, () => onAbrirCampana(c.slug))}
                  className={`group relative isolate flex min-h-80 w-[82%] flex-none snap-start flex-col overflow-hidden rounded-[26px] border-[2.5px] border-marino text-left shadow-pk transition duration-200 hover:-translate-y-1 hover:shadow-pk-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:w-80 lg:w-auto lg:min-w-[19rem] lg:flex-1 ${c.estilo}`}>
                  {/* Icono gigante de fondo */}
                  <Icono aria-hidden="true" strokeWidth={1.4} className="pointer-events-none absolute -right-6 -top-6 -z-10 h-40 w-40 rotate-12 opacity-20" />

                  <div className="p-5 pb-3">
                    <h3 className="max-w-[14rem] text-[1.75rem] font-extrabold leading-[1.05]">{c.titulo}</h3>
                    <p className="mt-2 text-sm font-semibold">{c.sub(stats)}</p>
                  </div>

                  {/* Zona inferior: el collage y el botón van en filas separadas, nunca se encimen */}
                  <div className="mt-auto">
                    {fotos.length > 0 && (
                      <div className="flex items-center justify-center px-4">
                        {fotos.map((p, i) => (
                          <MiniFoto key={p.id} p={p} className={`aspect-square min-w-0 border-2 border-marino transition duration-300 group-hover:scale-105 ${fotos.length === 1 ? "w-[85%] max-w-64 -rotate-3" : i ? "-ml-3 w-1/2 max-w-48 rotate-6" : "w-1/2 max-w-48 -rotate-6"}`} />
                        ))}
                      </div>
                    )}
                    {/* Perforación */}
                    <div aria-hidden="true" className="relative h-7">
                      <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-current opacity-60" />
                      <span className={`${muesca} -left-3.5`} />
                      <span className={`${muesca} -right-3.5`} />
                    </div>
                    <div className="px-5 pb-4 pt-1">
                      <span className="pocha-marca flex w-full items-center justify-center rounded-full border-2 border-marino bg-white px-4 py-1.5 text-sm font-extrabold text-marino transition group-hover:bg-dorado">
                        Ver {plural(lista.length)}
                      </span>
                      <p className="mt-2 text-center text-xs font-semibold">{textoVigencia(c)}</p>
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
          {borde.izq && <button onClick={() => mover(-1)} aria-label="Promociones anteriores" className={`${flecha} -left-2`}><ChevronLeft /></button>}
          {borde.der && <button onClick={() => mover(1)} aria-label="Más promociones" className={`${flecha} -right-2`}><ChevronRight /></button>}
        </div>
      )}

      {faltante > 0 && grupos.completa?.length > 0 && activa !== "completa" && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border-[2.5px] border-marino bg-pastel-crema px-4 py-3 text-sm text-marino shadow-pk-sm">
          <Truck size={22} aria-hidden="true" className="text-rosa-marca" />
          <p className="font-bold">Te faltan {mxn(faltante)} para envío gratis.</p>
          <button onClick={() => onElegir("completa")} className="ml-auto rounded-full border-2 border-marino bg-dorado px-4 py-1.5 font-extrabold hover:bg-white focus:outline-none focus:ring-4 focus:ring-sky-400">Ver complementos</button>
        </div>
      )}
    </section>
  );
}
