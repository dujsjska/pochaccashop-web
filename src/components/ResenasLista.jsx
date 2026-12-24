// src/components/ResenasLista.jsx
// Buscador, orden y filtros de opiniones. Todo en memoria sobre las reseñas ya cargadas.
import { useState } from "react";
import { Search, X } from "lucide-react";
import Estrellas from "./Estrellas";
import { FotosResena } from "./ResenaFotos";

const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
const etiqueta = "block min-w-0 text-xs font-extrabold uppercase tracking-wide text-[#0B1D3A]";
// text-base en móvil evita el zoom automático de iOS al enfocar
const campo = `w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-semibold normal-case tracking-normal text-[#0B1D3A] sm:text-sm ${foco}`;
const fecha = (iso) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
// Sin acentos ni mayúsculas: "tamano" encuentra "Tamaño"
const normalizar = (s) => (s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

const tieneTexto = (r) => Boolean(r.comentario?.trim());
const tieneFotos = (r) => Boolean(r.imagenes?.length);
const recientes = (a, b) => new Date(b.created_at) - new Date(a.created_at);
// No hay votos de utilidad: pesan más las fotos y luego el texto
const utilidad = (r) => (tieneFotos(r) ? 2 : 0) + (tieneTexto(r) ? 1 : 0);

const ORDENES = {
  principales: ["Opiniones principales", (a, b) => utilidad(b) - utilidad(a) || recientes(a, b)],
  recientes: ["Más recientes", recientes],
  altas: ["Calificación más alta", (a, b) => b.estrellas - a.estrellas || recientes(a, b)],
  bajas: ["Calificación más baja", (a, b) => a.estrellas - b.estrellas || recientes(a, b)],
};

const CONTENIDOS = {
  todo: ["Todo el texto e imágenes", () => true],
  fotos: ["Solo con fotos", tieneFotos],
  texto: ["Solo con texto", tieneTexto],
};

export default function ResenasLista({ resenas }) {
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState("principales");
  const [estrellas, setEstrellas] = useState(0); // 0 = todas
  const [contenido, setContenido] = useState("todo");

  const total = resenas.length;
  if (!total) return null;

  const q = normalizar(busqueda);
  const filtrando = Boolean(q) || estrellas > 0 || contenido !== "todo";
  const visibles = resenas
    .filter((r) =>
      (!estrellas || r.estrellas === estrellas) &&
      CONTENIDOS[contenido][1](r) &&
      (!q || normalizar(`${r.comentario ?? ""} ${r.autor_nombre ?? ""}`).includes(q)))
    .sort(ORDENES[orden][1]);

  const limpiar = () => {
    setBusqueda("");
    setEstrellas(0);
    setContenido("todo");
  };

  // Ya se filtra al escribir; Enter o "Buscar" solo cierran el teclado en móvil
  const buscar = (e) => {
    e.preventDefault();
    e.currentTarget.querySelector("input").blur();
  };

  return (
    <div>
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
        <form role="search" onSubmit={buscar} className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar reseñas de clientes"
              aria-label="Buscar reseñas de clientes"
              className={`w-full rounded-full border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-base text-slate-900 sm:text-sm ${foco}`}
            />
            {busqueda && (
              <button type="button" onClick={() => setBusqueda("")} aria-label="Limpiar búsqueda" className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:bg-slate-100 ${foco}`}>
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          <button type="submit" className={`shrink-0 rounded-full bg-[#0B1D3A] px-4 py-2.5 text-sm font-extrabold text-white hover:bg-blue-900 sm:px-5 ${foco}`}>Buscar</button>
        </form>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <label className={etiqueta}>
            Ordenar por
            <select value={orden} onChange={(e) => setOrden(e.target.value)} className={`${campo} mt-1`}>
              {Object.entries(ORDENES).map(([id, [texto]]) => <option key={id} value={id}>{texto}</option>)}
            </select>
          </label>
          <fieldset className="min-w-0">
            <legend className={etiqueta}>Filtrar por</legend>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              <select value={estrellas} onChange={(e) => setEstrellas(Number(e.target.value))} aria-label="Filtrar por estrellas" className={campo}>
                <option value={0}>Todas las estrellas</option>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>Solo {n} {n === 1 ? "estrella" : "estrellas"}</option>)}
              </select>
              <select value={contenido} onChange={(e) => setContenido(e.target.value)} aria-label="Filtrar por tipo de contenido" className={campo}>
                {Object.entries(CONTENIDOS).map(([id, [texto]]) => <option key={id} value={id}>{texto}</option>)}
              </select>
            </div>
          </fieldset>
        </div>
      </div>

      <p role="status" className="mt-3 text-sm font-semibold text-slate-600">
        {filtrando
          ? `Mostrando ${visibles.length} de ${total} ${total === 1 ? "opinión" : "opiniones"}`
          : `${total} ${total === 1 ? "opinión" : "opiniones"} de clientes`}
      </p>

      {!visibles.length && (
        <div className="mt-3 rounded-2xl bg-pink-50 p-5 text-center">
          <p className="text-sm text-slate-700">No encontramos opiniones con esos filtros.</p>
          <button type="button" onClick={limpiar} className={`mt-3 rounded-full bg-[#0B1D3A] px-5 py-2 text-sm font-extrabold text-white ${foco}`}>Limpiar filtros</button>
        </div>
      )}

      <ul className="mt-2 divide-y divide-pink-100">
        {visibles.map((r) => (
          <li key={r.id} className="py-4">
            <div className="flex flex-wrap items-center gap-x-3">
              <Estrellas valor={r.estrellas} />
              <b className="text-sm text-[#0B1D3A]">{r.autor_nombre}</b>
              <time dateTime={r.created_at} className="text-xs text-slate-500">{fecha(r.created_at)}</time>
            </div>
            {tieneTexto(r) && <p className="mt-1 whitespace-pre-line break-words text-slate-700">{r.comentario}</p>}
            <FotosResena urls={r.imagenes} />
          </li>
        ))}
      </ul>
    </div>
  );
}
