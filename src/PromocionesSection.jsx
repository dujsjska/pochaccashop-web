import { useEffect, useMemo, useRef, useState } from "react";
import { Pata } from "./components/CategoriasGrid";
import { alClicEnlace, rutaPromocion } from "./hooks/useRuta";
import { BadgePercent, ChevronLeft, ChevronRight, Clock, Sparkles, Truck } from "lucide-react";

// ───────────── Configuración (edítala aquí) ─────────────
const TOPE_COMPLEMENTO = 200; // "Completa tu envío gratis": productos de hasta este precio
// Vigencia en formato AAAA-MM-DD. Pasada esa fecha la campaña se oculta sola. Sin "hasta" = sin fecha límite.
// `claro: true` = tarjeta de fondo claro (texto oscuro). `icono` es solo decorativo.
export const CAMPANAS = [
  { id: "ofertas", slug: "fin-de-ano", icono: BadgePercent, estilo: "bg-blue-900 text-white", hasta: "2026-12-31", titulo: "Ofertas de fin de año", sub: (s) => `Hasta ${s.maxDesc}% de descuento en productos seleccionados` },
  { id: "desc20", slug: "descuento-20", icono: Sparkles, estilo: "bg-rose-700 text-white", hasta: "2026-12-31", titulo: "20% o más de descuento", sub: () => "Los mayores ahorros del catálogo" },
  { id: "completa", slug: "envio-gratis", icono: Truck, estilo: "bg-emerald-800 text-white", titulo: "Completa tu envío gratis", sub: (s) => `Complementos de hasta ${mxn(TOPE_COMPLEMENTO)} para llegar a ${mxn(s.envioGratis)}` },
  { id: "ultimas", slug: "ultimas-piezas", icono: Clock, estilo: "bg-amber-400 text-slate-900", claro: true, titulo: "Últimas piezas", sub: () => "Quedan pocas unidades de estos productos" },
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

// Destello de 4 puntas, sutil y sin interacción
function Destello({ className = "", color = "#FDE68A", size = 12 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={`promo-brillo pointer-events-none absolute ${className}`}>
      <path d="M12 0c.8 6.6 5.4 11.2 12 12-6.6.8-11.2 5.4-12 12-.8-6.6-5.4-11.2-12-12C6.6 11.2 11.2 6.6 12 0Z" fill={color} />
    </svg>
  );
}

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

  const campanas = CAMPANAS.filter((c) => vigente(c) && grupos[c.id]?.length);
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

  const flecha = "absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-amber-300/70 bg-white text-blue-900 shadow-lg transition hover:bg-amber-50 focus:outline-none focus:ring-4 focus:ring-blue-300 md:flex";

  return (
    <section aria-label="Promociones" className="mx-auto max-w-7xl px-4 pt-8 sm:pt-10">
      <style>{`
        @keyframes promo-brillo{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1.1)}}
        .promo-brillo{animation:promo-brillo 2.8s ease-in-out infinite}
        @media (prefers-reduced-motion:reduce){.promo-brillo{animation:none}}
      `}</style>

      {pills.length > 0 && (
        <div className="mb-8">
          <h2 className="pocha-marca mb-3 flex items-center gap-2 text-xl font-extrabold text-[#0B1D3A]">
            <Pata className="h-5 w-5 text-sky-300" />Aprovecha tus promociones
          </h2>
          <div className="flex flex-wrap gap-3">
            {pills.map((id, n) => {
              const on = activa === id || (!activa && id === "ofertas");
              const Icono = id === "completa" ? Truck : Pata;
              return (
                <button key={id} onClick={() => onElegir(id)} aria-pressed={activa === id}
                  className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold text-[#0B1D3A] shadow-sm transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 ${on ? "border-amber-300 bg-amber-100" : "border-slate-200 bg-white hover:border-sky-300"}`}>
                  <Icono size={18} aria-hidden="true" className={`h-[18px] w-[18px] ${on ? "text-amber-500" : ["text-pink-300", "text-sky-300", "text-teal-300"][n % 3]}`} />
                  {nombrePromo(id)}
                  <span className="text-xs font-semibold text-slate-500">{grupos[id].length}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {campanas.length > 0 && (
        <div className="relative">
          <div ref={riel} onScroll={medir} className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-4 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {campanas.map((c) => {
              const lista = grupos[c.id];
              const fotos = lista.filter((p) => p.foto).slice(0, 2);
              const Icono = c.icono;
              const claro = !!c.claro;
              return (
                <a key={c.id} href={rutaPromocion(c.slug)} onClick={(e) => alClicEnlace(e, () => onAbrirCampana(c.slug))}
                  className={`group relative isolate flex min-h-72 w-[82%] flex-none snap-start flex-col overflow-hidden rounded-[28px] border p-5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_10px_24px_-12px_rgba(8,20,58,.55)] transition duration-300 hover:-translate-y-1 hover:shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_18px_32px_-12px_rgba(8,20,58,.6)] focus:outline-none focus:ring-4 focus:ring-blue-300 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:w-80 ${c.estilo} ${claro ? "border-amber-700/25" : "border-amber-300/40"}`}>
                  {/* Profundidad: brillo superior + sombra inferior + orbe suave */}
                  <span aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${claro ? "bg-gradient-to-br from-white/55 via-transparent to-amber-600/20" : "bg-gradient-to-br from-white/15 via-transparent to-black/30"}`} />
                  <span aria-hidden="true" className={`pointer-events-none absolute -right-12 -top-12 -z-10 h-40 w-40 rounded-full blur-2xl ${claro ? "bg-white/50" : "bg-white/15"}`} />
                  <Destello className="right-5 top-5" size={14} color={claro ? "#FFFFFF" : "#FDE68A"} />
                  <Destello className="right-12 top-12" size={9} color={claro ? "#FFFFFF" : "#F9A8C9"} />

                  <span className={`grid h-9 w-9 place-items-center rounded-full ring-1 ${claro ? "bg-slate-900/10 ring-slate-900/15" : "bg-white/15 ring-white/35"}`}>
                    <Icono size={18} aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight">{c.titulo}</h3>
                  <p className={`mt-1.5 text-sm ${claro ? "text-slate-800" : "opacity-90"}`}>{c.sub(stats)}</p>

                  {/* Zona inferior: el collage y el botón van en filas separadas, nunca se encimen */}
                  <div className="mt-auto pt-4">
                    {fotos.length > 0 && (
                      <div className="mb-3 flex h-24 items-center justify-center px-2">
                        {fotos.map((p, i) => (
                          <MiniFoto key={p.id} p={p} className={`h-20 w-20 flex-none transition duration-300 group-hover:scale-105 sm:h-24 sm:w-24 ${i ? "-ml-4 rotate-6" : "-rotate-3"}`} />
                        ))}
                      </div>
                    )}
                    <span className={`flex w-full items-center justify-center rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-900 shadow-md transition group-hover:shadow-lg ${claro ? "ring-1 ring-amber-700/20" : "ring-1 ring-amber-300/60"}`}>
                      Ver {plural(lista.length)}
                    </span>
                    <p className={`mt-3 text-center text-xs ${claro ? "text-slate-800" : "opacity-80"}`}>{textoVigencia(c)}</p>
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
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-3xl border border-amber-300/60 bg-lime-100 px-4 py-3 text-sm shadow-sm">
          <Truck size={20} className="text-blue-800" />
          <p className="font-semibold">Te faltan {mxn(faltante)} para envío gratis.</p>
          <button onClick={() => onElegir("completa")} className="ml-auto font-bold text-blue-800 underline hover:text-blue-900 focus:outline-none focus:ring-4 focus:ring-blue-300">Ver complementos</button>
        </div>
      )}
    </section>
  );
}
