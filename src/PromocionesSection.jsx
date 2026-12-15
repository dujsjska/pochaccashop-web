import { useEffect, useMemo, useRef, useState } from "react";
import { BadgePercent, ChevronLeft, ChevronRight, Truck } from "lucide-react";

// ───────────── Configuración (edítala aquí) ─────────────
const TOPE_COMPLEMENTO = 200; // "Completa tu envío gratis": productos de hasta este precio
// Vigencia en formato AAAA-MM-DD. Pasada esa fecha la campaña se oculta sola. Sin "hasta" = sin fecha límite.
const CAMPANAS = [
  { id: "ofertas", estilo: "bg-blue-900 text-white", hasta: "2026-12-31", titulo: "Ofertas de fin de año", sub: (s) => `Hasta ${s.maxDesc}% de descuento en productos seleccionados` },
  { id: "desc20", estilo: "bg-rose-700 text-white", hasta: "2026-12-31", titulo: "20% o más de descuento", sub: () => "Los mayores ahorros del catálogo" },
  { id: "completa", estilo: "bg-emerald-800 text-white", titulo: "Completa tu envío gratis", sub: (s) => `Complementos de hasta ${mxn(TOPE_COMPLEMENTO)} para llegar a ${mxn(s.envioGratis)}` },
  { id: "ultimas", estilo: "bg-amber-400 text-slate-900", titulo: "Últimas piezas", sub: () => "Quedan pocas unidades de estos productos" },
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

const vigente = (c) => !c.hasta || new Date(`${c.hasta}T23:59:59`) >= new Date();
const textoVigencia = (c) => (c.hasta ? `Válido hasta el ${new Date(`${c.hasta}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}` : "Hasta agotar existencias");
const plural = (n) => `${n} ${n === 1 ? "producto" : "productos"}`;

function MiniFoto({ p, className }) {
  const [error, setError] = useState(false);
  if (error || !p.foto) return null;
  return <img src={p.foto} alt="" loading="lazy" onError={() => setError(true)} className={`${className} rounded-xl bg-white object-contain shadow-lg`} />;
}

export default function PromocionesSection({ productos, activa, onElegir, subtotal = 0, envioGratis = 0 }) {
  const riel = useRef(null);
  const [borde, setBorde] = useState({ izq: false, der: true });

  const { grupos, tags, maxDesc } = useMemo(() => {
    const tags = [...new Set(productos.flatMap((p) => p.promos || []))];
    const ids = [...Object.keys(REGLAS), ...tags.map((t) => `tag:${t}`)];
    const grupos = Object.fromEntries(ids.map((id) => [id, productos.filter((p) => pasaPromo(id, p))]));
    const maxDesc = Math.max(0, ...productos.filter((p) => p.stock > 0).map(descuento));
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

  return (
    <section aria-label="Promociones" className="mx-auto max-w-7xl px-4 pt-8">
      {campanas.length > 0 && (
        <div className="relative">
          <div ref={riel} onScroll={medir} className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {campanas.map((c) => {
              const lista = grupos[c.id];
              const on = activa === c.id;
              return (
                <button key={c.id} onClick={() => onElegir(c.id)} aria-pressed={on}
                  className={`group flex min-h-72 w-[80%] flex-none snap-start flex-col rounded-2xl p-5 text-left transition duration-300 hover:-translate-y-1 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-blue-300 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:w-72 ${c.estilo} ${on ? "ring-4 ring-amber-400" : ""}`}>
                  <h3 className="text-2xl font-extrabold leading-tight">{c.titulo}</h3>
                  <p className="mt-2 text-sm opacity-90">{c.sub(stats)}</p>
                  <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                    <div className="flex -space-x-7">
                      {lista.filter((p) => p.foto).slice(0, 2).map((p, i) => (
                        <MiniFoto key={p.id} p={p} className={`h-24 w-24 transition duration-300 group-hover:scale-105 ${i ? "rotate-6" : "-rotate-3"}`} />
                      ))}
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-900">{on ? "Viendo ahora" : `Ver ${plural(lista.length)}`}</span>
                  </div>
                  <p className="mt-3 text-xs opacity-80">{textoVigencia(c)}</p>
                </button>
              );
            })}
          </div>
          {borde.izq && <button onClick={() => mover(-1)} aria-label="Promociones anteriores" className="absolute -left-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-lg hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-300 md:flex"><ChevronLeft /></button>}
          {borde.der && <button onClick={() => mover(1)} aria-label="Más promociones" className="absolute -right-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-lg hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-300 md:flex"><ChevronRight /></button>}
        </div>
      )}

      {pills.length > 0 && (
        <>
          <h2 className="mb-3 mt-6 text-xl font-extrabold">Aprovecha tus promociones</h2>
          <div className="flex snap-x gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {pills.map((id) => {
              const on = activa === id;
              const primera = id === "ofertas";
              return (
                <button key={id} onClick={() => onElegir(id)} aria-pressed={on}
                  className={`flex h-24 w-40 flex-none snap-start flex-col justify-between rounded-2xl p-3 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-4 focus:ring-blue-300 motion-reduce:transition-none ${on ? "bg-blue-800 text-white" : primera ? "bg-amber-400 text-slate-900" : "border border-slate-200 bg-white"}`}>
                  <span className="flex items-start gap-1 text-sm font-extrabold leading-tight">{primera && <BadgePercent size={18} className="mt-0.5 flex-none" />}{nombrePromo(id)}</span>
                  <span className={`text-xs ${on ? "text-blue-100" : "text-slate-600"}`}>{plural(grupos[id].length)}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {faltante > 0 && grupos.completa?.length > 0 && activa !== "completa" && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-lime-100 px-4 py-3 text-sm">
          <Truck size={20} className="text-blue-800" />
          <p className="font-semibold">Te faltan {mxn(faltante)} para envío gratis.</p>
          <button onClick={() => onElegir("completa")} className="ml-auto font-bold text-blue-800 underline hover:text-blue-900 focus:outline-none focus:ring-4 focus:ring-blue-300">Ver complementos</button>
        </div>
      )}
    </section>
  );
}
