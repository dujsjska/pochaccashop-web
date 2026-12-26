// src/tienda/PiePagina.jsx
import { POLITICAS } from "../config/tienda";
import DatosContacto from "./DatosContacto";

export default function PiePagina({ menu, onPolitica }) {
  return (
    <footer className="bg-slate-900 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm md:grid-cols-4">
        <div>
          <p className="text-xl font-extrabold text-white">Pochacca<span className="text-amber-400">Shop</span></p>
          <p className="mt-2">Tienda multidepartamento respaldada por POCHACCA2013.</p>
        </div>
        <div>
          <h3 className="mb-2 font-bold text-white">Enlaces</h3>
          {menu.map(([t, accion]) => <button key={t} onClick={accion} className="block py-1 hover:text-amber-400">{t}</button>)}
        </div>
        <div>
          <h3 className="mb-2 font-bold text-white">Políticas</h3>
          {Object.keys(POLITICAS).map((t) => <button key={t} onClick={() => onPolitica(t)} className="block py-1 text-left hover:text-amber-400">{t}</button>)}
        </div>
        <div className="text-left">
          <h3 className="mb-2 font-bold text-white">Medios de contacto</h3>
          <DatosContacto />
        </div>
      </div>
      <p className="border-t border-slate-700 py-4 text-center text-xs">© {new Date().getFullYear()} PochaccaShop. Todos los derechos reservados.</p>
    </footer>
  );
}
