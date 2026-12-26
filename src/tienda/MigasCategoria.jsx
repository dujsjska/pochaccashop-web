// src/tienda/MigasCategoria.jsx — ruta de navegación de una categoría
import { alClicEnlace } from "../hooks/useRuta";

export default function MigasCategoria({ categoria, onInicio }) {
  return (
      <nav aria-label="Ruta de navegación" className="mx-auto flex max-w-7xl items-center gap-2 px-4 pt-4 text-sm text-slate-500">
        <a href="/" onClick={(e) => alClicEnlace(e, onInicio)} className="font-bold text-blue-800 hover:underline">Inicio</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{categoria}</span>
      </nav>
  );
}
