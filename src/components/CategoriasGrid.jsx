import { useState } from "react";
import { Baby, Bike, HeartPulse, House, LayoutGrid, PartyPopper, PawPrint, NotebookPen, Shirt, Sparkles, Watch, Wrench } from "lucide-react";
import { Huellita, FotoVacia } from "./Kawaii";
import { normal } from "../config/tienda";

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

// Icono de cada categoría (nombre sin acentos ni mayúsculas). Una categoría nueva usa la huella.
const ICONOS = {
  accesorios: Watch,
  "autos y ciclismo": Bike,
  bebes: Baby,
  belleza: Sparkles,
  ferreteria: Wrench,
  fiestas: PartyPopper,
  hogar: House,
  mascotas: PawPrint,
  papeleria: NotebookPen,
  "ropa interior": Shirt,
  salud: HeartPulse,
};
const TONOS = ["bg-pastel-azul", "bg-pastel-rosa", "bg-pastel-menta", "bg-pastel-crema"];

// Columnas: 3 en móvil, 4 en tablet, 6 en escritorio. "Ver todo" ocupa lo que sobre de la última fila.
// Las clases van completas para que Tailwind las genere.
const ANCHO_MOVIL = { 1: "col-span-1", 2: "col-span-2", 3: "col-span-3" };
const ANCHO_TABLET = { 1: "sm:col-span-1", 2: "sm:col-span-2", 3: "sm:col-span-3", 4: "sm:col-span-4" };
const ANCHO_ESCRITORIO = { 1: "lg:col-span-1", 2: "lg:col-span-2", 3: "lg:col-span-3", 4: "lg:col-span-4", 5: "lg:col-span-5", 6: "lg:col-span-6" };
const sobrante = (n, columnas) => columnas - (n % columnas);

const tarjeta = "flex min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-1 py-2.5 text-center shadow-sm transition hover:border-sky-300 hover:bg-sky-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
const nombre = "block max-w-full break-words text-xs font-extrabold leading-tight text-marino sm:text-sm";

export default function CategoriasGrid({ productos, onElegir, onVerTodo }) {
  const categorias = [...new Set(productos.map((p) => p.categoria))];
  if (categorias.length === 0) return null;
  const n = categorias.length;

  return (
    <section aria-labelledby="titulo-categorias" className="mx-auto max-w-7xl px-4 pt-6 sm:pt-10">
      <h2 id="titulo-categorias" className="pocha-marca mb-3 flex items-center gap-2 text-xl font-extrabold text-marino"><Huellita size={18} />Compra por categoría</h2>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
        {categorias.map((c, i) => {
          const Icono = ICONOS[normal(c)] || Pata;
          return (
            <button key={c} type="button" onClick={() => onElegir(c)} className={tarjeta}>
              <span className={`grid h-10 w-10 place-items-center rounded-full text-marino ${TONOS[i % TONOS.length]}`}>
                <Icono aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className={nombre}>{c}</span>
            </button>
          );
        })}
        <button type="button" onClick={onVerTodo} className={`${tarjeta} ${ANCHO_MOVIL[sobrante(n, 3)]} ${ANCHO_TABLET[sobrante(n, 4)]} ${ANCHO_ESCRITORIO[sobrante(n, 6)]}`}>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-amber-300 text-marino">
            <LayoutGrid aria-hidden="true" className="h-5 w-5" />
          </span>
          <span className={nombre}>Ver todo</span>
        </button>
      </div>
    </section>
  );
}
