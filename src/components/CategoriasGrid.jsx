import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Destello, FotoVacia } from "./Kawaii";

// Cantidad de columnas que deja la última fila lo más llena posible (evita una tarjeta huérfana)
export function columnasBalanceadas(n, max) {
  if (n <= max) return Math.max(1, n);
  let mejor = max;
  let mejorPuntaje = -1;
  for (let c = max; c >= Math.max(2, Math.ceil(max / 2)); c--) {
    const puntaje = n % c === 0 ? 2 : (n % c) / c;
    if (puntaje > mejorPuntaje) { mejor = c; mejorPuntaje = puntaje; }
  }
  return mejor;
}

// Foto con fallback kawaii. También la usa el carrito (miniaturas con `compacta`).
export function Foto({ p, className, mostrarNombre = true, compacta = false }) {
  const [error, setError] = useState(false);
  if (error || !p.foto) return <FotoVacia nombre={p.nombre} mostrarNombre={mostrarNombre} compacta={compacta} className={className} />;
  return <img src={p.foto} alt={p.nombre} loading="lazy" onError={() => setError(true)} className={`${className} object-contain bg-white`} />;
}

export default function CategoriasGrid({ productos, onElegir }) {
  const categorias = [...new Set(productos.map((p) => p.categoria))];
  const destacadas = categorias.map((c) => ({ c, p: productos.find((x) => x.categoria === c && x.foto) || productos.find((x) => x.categoria === c) }));

  if (destacadas.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 pt-10">
      <h2 className="pocha-marca mb-5 text-center text-2xl font-extrabold text-[#0B1B4A]">
        <span className="relative inline-block px-7">
          Compra por categoría
          <Destello size={12} color="#93C5FD" className="pocha-brillo absolute left-0 top-0" />
          <Destello size={10} color="#FDE68A" className="pocha-brillo absolute bottom-0 right-1" />
        </span>
      </h2>
      <div
        className="cat-grid"
        style={{
          "--c-base": columnasBalanceadas(destacadas.length, 2),
          "--c-sm": columnasBalanceadas(destacadas.length, 3),
          "--c-lg": columnasBalanceadas(destacadas.length, 5),
        }}
      >
        {destacadas.map(({ c, p }) => (
          <button
            key={c}
            onClick={() => onElegir(c)}
            className="group relative rounded-[26px] text-center focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60"
          >
            <div className="relative overflow-hidden rounded-[26px] border border-slate-200/80 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,.04),0_8px_18px_-12px_rgba(30,64,175,.22)] transition duration-300 group-hover:-translate-y-1 group-hover:border-sky-200 group-hover:shadow-[0_16px_30px_-14px_rgba(11,27,74,.35)]">
              <div className="overflow-hidden rounded-[19px] bg-slate-50">
                <Foto key={p.foto} p={p} mostrarNombre={false} className="aspect-square w-full transition duration-500 group-hover:scale-105" />
              </div>
              <span className="mb-1 mt-2.5 flex items-center justify-center gap-1 px-1 text-sm font-extrabold text-[#0B1B4A] transition group-hover:text-blue-800 sm:text-base">
                <span className="truncate">{c}</span>
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
              </span>
              <Destello size={10} color="#FDE68A" className="pocha-brillo absolute right-3.5 top-3.5 opacity-0 transition group-hover:opacity-100" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
