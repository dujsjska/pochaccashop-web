import { useState } from "react";
import { Huellita, FotoVacia } from "./Kawaii";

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

// Huella que toma el color del texto
export function Pata({ className = "" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <circle cx="5" cy="10" r="2.4" /><circle cx="9.5" cy="5" r="2.4" /><circle cx="15" cy="5" r="2.4" /><circle cx="19.5" cy="10" r="2.4" />
      <path d="M12 11c3 0 6 4 6 7s-3 3-6 2c-3 1-6 1-6-2s3-7 6-7Z" />
    </svg>
  );
}

const PATAS = ["text-sky-300", "text-pink-300", "text-teal-300", "text-amber-300"];

export default function CategoriasGrid({ productos, onElegir }) {
  const categorias = [...new Set(productos.map((p) => p.categoria))];
  const destacadas = categorias.map((c) => ({ c, p: productos.find((x) => x.categoria === c && x.foto) }));

  if (destacadas.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 pt-10">
      <h2 className="pocha-marca mb-4 flex items-center gap-2 text-xl font-extrabold text-[#0B1D3A]"><Huellita size={18} />Compra por categoría</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {destacadas.map(({ c, p }, i) => (
          <button
            key={c}
            onClick={() => onElegir(c)}
            className="flex min-h-24 min-w-0 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-sky-300 hover:bg-sky-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60"
          >
            <span className="min-w-0">
              <Pata className={`mb-2 h-6 w-6 ${PATAS[i % PATAS.length]}`} />
              <span className="block text-xs font-extrabold leading-tight text-[#0B1D3A] sm:text-sm">{c}</span>
            </span>
            {p ? (
              <span className="block h-16 w-16 shrink-0 overflow-hidden rounded-xl sm:h-20 sm:w-20">
                <Foto key={p.foto} p={p} compacta mostrarNombre={false} className="h-full w-full" />
              </span>
            ) : (
              <Pata className="h-12 w-12 shrink-0 text-slate-100" />
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
