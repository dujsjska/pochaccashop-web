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

export default function CategoriasGrid({ productos, onElegir }) {
  const categorias = [...new Set(productos.map((p) => p.categoria))];
  const destacadas = categorias.map((c) => ({ c, p: productos.find((x) => x.categoria === c && x.foto) || productos.find((x) => x.categoria === c) }));

  if (destacadas.length === 0) return null;

  return (
    <section className="min-w-0">
      <h2 className="pocha-marca mb-3 flex items-center gap-2 text-lg font-extrabold text-[#0B1D3A]"><Huellita size={18} />Compra por categoría</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {destacadas.map(({ c, p }) => (
          <button
            key={c}
            onClick={() => onElegir(c)}
            title={c}
            className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2 text-left transition hover:border-sky-300 hover:bg-sky-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60"
          >
            <span className="min-w-0 text-xs font-extrabold leading-tight text-[#0B1D3A]">{c}</span>
            <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-xl">
              <Foto key={p.foto} p={p} compacta mostrarNombre={false} className="h-12 w-12" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
