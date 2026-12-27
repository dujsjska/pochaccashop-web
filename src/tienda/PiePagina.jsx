// src/tienda/PiePagina.jsx
import { POLITICAS } from "../config/tienda";
import { Corazon } from "../components/Kawaii";
import DatosContacto from "./DatosContacto";

const enlace = "block rounded py-1 text-left font-medium hover:text-dorado focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400";
const titulo = "mb-2 text-lg font-extrabold text-rosa-suave";

export default function PiePagina({ menu, onPolitica }) {
  return (
    <footer className="relative mt-4 bg-marino text-celeste">
      <div aria-hidden="true" className="feston feston-arriba pointer-events-none absolute inset-x-0 bottom-full text-marino" />
      <div className="mx-auto grid max-w-7xl gap-8 px-4 pb-8 pt-10 text-sm sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <span className="mb-3 grid h-20 w-20 -rotate-6 place-items-center rounded-full border-[3px] border-rosa-marca bg-white">
            <img src="/pochacco-header.png" alt="" loading="lazy" className="h-[4.5rem] w-[4.5rem] object-contain" />
          </span>
          <p className="pocha-marca text-3xl font-extrabold text-white">Pochacca<span className="text-rosa-suave">Shop</span></p>
          <p className="mt-2 max-w-xs">Tienda multidepartamento respaldada por POCHACCA2013.</p>
        </div>
        <div>
          <h3 className={titulo}>Enlaces</h3>
          {menu.map(([t, accion]) => <button key={t} onClick={accion} className={enlace}>{t}</button>)}
        </div>
        <div>
          <h3 className={titulo}>Políticas</h3>
          {Object.keys(POLITICAS).map((t) => <button key={t} onClick={() => onPolitica(t)} className={enlace}>{t}</button>)}
        </div>
        <div className="text-left">
          <h3 className={titulo}>Medios de contacto</h3>
          <DatosContacto />
        </div>
      </div>
      <p className="flex items-center justify-center gap-2 border-t-2 border-dashed border-rosa-suave/50 px-4 py-4 text-center text-xs">
        <Corazon size={11} color="#EC4899" className="shrink-0" />
        © {new Date().getFullYear()} PochaccaShop. Todos los derechos reservados.
      </p>
    </footer>
  );
}
