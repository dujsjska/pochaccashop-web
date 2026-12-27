import { useState } from "react";
import { Baby, Bike, HeartPulse, House, LayoutGrid, PartyPopper, PawPrint, NotebookPen, Shirt, Sparkles, Watch, Wrench } from "lucide-react";
import { FotoVacia, Panuelo } from "./Kawaii";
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
// Fondo de cada ficha y color de su icono (se repiten en orden)
const TONOS = ["bg-celeste", "bg-white", "bg-rosa-suave", "bg-pastel-crema", "bg-white"];
const ADORNOS = ["text-marino/80", "text-rosa-marca", "text-marino/80", "text-marino/80", "text-blue-500"];

// Columnas: 3 en móvil, 4 en tablet, 6 en escritorio. "Ver todo" ocupa lo que sobre de la última fila.
// Las clases van completas para que Tailwind las genere.
const ANCHO_MOVIL = { 1: "col-span-1", 2: "col-span-2", 3: "col-span-3" };
const ANCHO_TABLET = { 1: "sm:col-span-1", 2: "sm:col-span-2", 3: "sm:col-span-3", 4: "sm:col-span-4" };
const ANCHO_ESCRITORIO = { 1: "lg:col-span-1", 2: "lg:col-span-2", 3: "lg:col-span-3", 4: "lg:col-span-4", 5: "lg:col-span-5", 6: "lg:col-span-6" };
const sobrante = (n, columnas) => columnas - (n % columnas);

const tarjeta = "group relative flex min-h-24 min-w-0 flex-col items-start justify-end overflow-hidden rounded-[22px] border-[2.5px] border-marino p-2.5 text-left shadow-pk-sm transition duration-200 hover:-translate-y-1 hover:shadow-pk-rosa focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 motion-reduce:transition-none sm:min-h-32 sm:p-3.5";
const nombre = "pocha-marca relative block max-w-full break-words text-[0.85rem] font-extrabold leading-[1.05] sm:text-lg";
const adorno = "absolute right-1.5 top-1.5 h-11 w-11 rotate-12 transition duration-300 group-hover:rotate-0 group-hover:scale-110 motion-reduce:transition-none sm:right-2 sm:top-2 sm:h-16 sm:w-16";

export default function CategoriasGrid({ productos, onElegir, onVerTodo }) {
  const categorias = [...new Set(productos.map((p) => p.categoria))];
  if (categorias.length === 0) return null;
  const n = categorias.length;

  return (
    <section aria-labelledby="titulo-categorias" className="mx-auto max-w-7xl px-4 pt-12 sm:pt-16">
      <h2 id="titulo-categorias" className="pocha-marca mb-5 flex items-center gap-3 text-2xl font-extrabold text-marino sm:text-3xl"><Panuelo />Compra por categoría</h2>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
        {categorias.map((c, i) => {
          const Icono = ICONOS[normal(c)] || Pata;
          return (
            <button key={c} type="button" onClick={() => onElegir(c)} className={`${tarjeta} text-marino ${TONOS[i % TONOS.length]}`}>
              <Icono aria-hidden="true" strokeWidth={1.6} className={`${adorno} ${ADORNOS[i % ADORNOS.length]}`} />
              <span className={nombre}>{c}</span>
            </button>
          );
        })}
        <button type="button" onClick={onVerTodo} className={`${tarjeta} costura bg-marino text-dorado ${ANCHO_MOVIL[sobrante(n, 3)]} ${ANCHO_TABLET[sobrante(n, 4)]} ${ANCHO_ESCRITORIO[sobrante(n, 6)]}`}>
          <LayoutGrid aria-hidden="true" strokeWidth={1.6} className={`${adorno} text-rosa-suave`} />
          <span className={nombre}>Ver todo</span>
        </button>
      </div>
    </section>
  );
}
