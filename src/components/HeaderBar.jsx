// src/components/HeaderBar.jsx
import { useEffect, useRef, useState } from "react";
import { Search, ChevronRight, Settings, LogOut } from "lucide-react";
import { alClicEnlace } from "../hooks/useRuta";
import { Corazon } from "./Kawaii";

/* ---------- Detalles decorativos ---------- */

/* ---------- Imagen con fallback SVG ---------- */
// Si el archivo falta o cambia la ruta, onError cambia a un SVG y el diseño no se rompe.
function ImgSegura({ src, alt = "", className = "", fallback }) {
  const [fallo, setFallo] = useState(false);
  if (fallo) return <span className={`inline-flex items-center justify-center ${className}`} aria-hidden={alt ? undefined : "true"}>{fallback}</span>;
  return <img src={src} alt={alt} className={`object-contain ${className}`} loading="eager" decoding="async" draggable="false" onError={() => setFallo(true)} />;
}

const SvgMascota = (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <ellipse cx="14" cy="26" rx="6" ry="14" fill="#1E293B" transform="rotate(12 14 26)" />
    <ellipse cx="50" cy="30" rx="6" ry="12" fill="#1E293B" transform="rotate(-18 50 30)" />
    <ellipse cx="32" cy="38" rx="21" ry="19" fill="#fff" />
    <circle cx="24" cy="38" r="2.4" fill="#0F172A" />
    <circle cx="40" cy="38" r="2.4" fill="#0F172A" />
    <ellipse cx="32" cy="43" rx="3" ry="2.2" fill="#0F172A" />
    <ellipse cx="18" cy="58" rx="7" ry="4" fill="#fff" />
    <ellipse cx="46" cy="58" rx="7" ry="4" fill="#fff" />
  </svg>
);

const SvgCuenta = (
  <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden="true" fill="none" stroke="#0B1D3A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 22c-4 0-5 6-1 9M38 22c4 0 5 6 1 9" stroke="#93C5FD" />
    <path d="M13 24c0-8 5-13 11-13s11 5 11 13-5 14-11 14-11-6-11-14Z" />
    <circle cx="20" cy="26" r="1.2" fill="#0B1D3A" />
    <circle cx="28" cy="26" r="1.2" fill="#0B1D3A" />
    <ellipse cx="24" cy="29.5" rx="1.6" ry="1.1" fill="#0B1D3A" stroke="none" />
  </svg>
);

const SvgBolsa = (
  <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 17h30l-2 24H11L9 17Z" />
    <path d="M17 17v-3a7 7 0 0 1 14 0v3" />
    <path d="M24 35s-6-3.6-7.4-7.2c-1-2.8.7-5 3-5 1.6 0 3 .9 4.4 2.4 1.4-1.5 2.8-2.4 4.4-2.4 2.3 0 4 2.2 3 5C30 31.4 24 35 24 35Z" fill="#F9A8C9" stroke="none" />
  </svg>
);

/* ---------- Header ---------- */

/**
 * Props (toda la lógica sigue en App.jsx / AuthContext):
 *  user, perfil       → de useAuth()
 *  piezas             → conteo real de artículos del carrito
 *  busqueda, setBusqueda
 *  onBuscar           → Enter o clic en la lupa (baja al catálogo)
 *  onCuenta           → sin sesión: abre CuentaModal (con sesión se muestra el menú)
 *  onConfiguracion    → abre la página /cuenta/configuracion
 *  onCerrarSesion     → cierra la sesión
 *  onCarrito          → abre el carrito
 *  onInicio           → scroll al inicio al tocar el logo
 *  menu               → [[texto, accion, activo?], ...] para la barra secundaria
 *  ubicacion          → selector "Enviar a …" que va en la franja bajo la barra azul
 */
export default function HeaderBar({ user, perfil, piezas = 0, busqueda, setBusqueda, onBuscar, onCuenta, onConfiguracion, onCerrarSesion, onCarrito, onInicio, menu = [], ubicacion = null }) {
  const nombre = user ? (perfil?.nombre || user.email || "").split(/[\s@]/)[0] : "";
  const titulo = user ? `Hola, ${nombre || "de nuevo"}` : "Iniciar sesión";
  const textoPiezas = piezas > 99 ? "99+" : String(piezas);

  const nombreCompleto = user ? perfil?.nombre || user.user_metadata?.nombre || user.user_metadata?.full_name || nombre : "";

  // Menú rápido de cuenta: se cierra con clic fuera, Escape, botón Atrás o al perder la sesión
  const [menuCuenta, setMenuCuenta] = useState(false);
  const zonaBotones = useRef(null);
  const botonCuenta = useRef(null);
  useEffect(() => { setMenuCuenta(false); }, [user?.id]);
  useEffect(() => {
    if (!menuCuenta) return;
    const cerrar = () => setMenuCuenta(false);
    const alPulsar = (e) => { if (!zonaBotones.current?.contains(e.target)) cerrar(); };
    const alTeclear = (e) => { if (e.key === "Escape") { cerrar(); botonCuenta.current?.focus(); } };
    document.addEventListener("pointerdown", alPulsar);
    document.addEventListener("keydown", alTeclear);
    window.addEventListener("popstate", cerrar);
    return () => {
      document.removeEventListener("pointerdown", alPulsar);
      document.removeEventListener("keydown", alTeclear);
      window.removeEventListener("popstate", cerrar);
    };
  }, [menuCuenta]);
  const elegir = (accion) => () => { setMenuCuenta(false); accion?.(); };
  const opcion = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";

  const boton =
    "relative flex min-w-0 items-center rounded-2xl border-2 border-marino transition duration-150 " +
    "hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 focus:outline-none focus-visible:ring-4 motion-reduce:transition-none";

  return (
    <header className="sticky top-0 z-30 bg-fondo">
      {/* ---- Toldo marino ---- */}
      <div className="relative bg-marino text-marino">
        <div className="mx-auto max-w-7xl px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5 max-[359px]:gap-x-1 sm:gap-x-4 lg:flex-nowrap">
            {/* ---- Izquierda: mascota + marca ---- */}
            <a
              href="/"
              onClick={(e) => alClicEnlace(e, onInicio)}
              aria-label="PochaccaShop, ir al inicio"
              className="relative flex min-w-0 shrink-0 items-center gap-2 rounded-2xl text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-dorado sm:gap-3"
            >
              <span className="grid h-11 w-11 shrink-0 -rotate-6 place-items-center rounded-full border-[3px] border-rosa-marca bg-white max-[359px]:hidden sm:h-14 sm:w-14 lg:h-16 lg:w-16">
                <ImgSegura src="/mascota-perrito.webp" alt="" className="h-9 w-9 translate-y-px sm:h-12 sm:w-12 lg:h-14 lg:w-14" fallback={SvgMascota} />
              </span>
              <span className="relative">
                <span className="pocha-marca block text-[clamp(1.05rem,5vw,1.4rem)] font-extrabold leading-none tracking-tight text-white sm:text-[1.6rem] lg:text-[1.9rem]">
                  Pochacca<span className="text-rosa-suave">Shop</span>
                </span>
                <Corazon size={13} color="#EC4899" className="absolute -right-3 -top-2 rotate-12 sm:-right-4" />
              </span>
            </a>

            {/* ---- Buscador (desktop en línea, móvil en segunda fila) ---- */}
            <form
              role="search"
              onSubmit={(e) => { e.preventDefault(); onBuscar?.(); }}
              className="relative order-last w-full lg:order-none lg:mx-4 lg:w-auto lg:flex-1"
            >
              <input
                type="search"
                enterKeyHint="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                aria-label="Buscar productos"
                placeholder="¿Qué estás buscando?"
                className="h-11 w-full rounded-full border-[3px] border-rosa-suave bg-white pl-5 pr-14 text-sm font-medium text-marino placeholder:text-slate-500 focus:outline-none focus:ring-4 focus:ring-dorado/80 sm:h-12 sm:text-base"
              />
              <button
                type="submit"
                aria-label="Buscar"
                className="absolute right-1.5 top-1/2 grid h-8 w-11 -translate-y-1/2 place-items-center rounded-full bg-dorado text-marino transition hover:bg-amber-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-marino/40 sm:h-9"
              >
                <Search size={19} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </form>

            {/* ---- Botones ---- */}
            <div ref={zonaBotones} className="relative ml-auto flex min-w-0 items-center gap-1.5 sm:gap-3">
              {/* Cuenta */}
              <button
                ref={botonCuenta}
                type="button"
                onClick={() => { if (user) setMenuCuenta((v) => !v); else onCuenta?.(); }}
                aria-label={user ? "Menú de mi cuenta" : "Iniciar sesión o crear cuenta"}
                aria-expanded={user ? menuCuenta : undefined}
                aria-controls={user && menuCuenta ? "menu-cuenta" : undefined}
                className={`${boton} group h-11 min-w-11 justify-center gap-2 bg-celeste px-1.5 shadow-[3px_3px_0_#EC4899] focus-visible:ring-dorado sm:h-12 sm:px-3 lg:min-w-[12.5rem]`}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-marino bg-white">
                  <ImgSegura src="/mascota-perrito.webp" alt="" className="h-6 w-6 translate-y-px" fallback={SvgCuenta} />
                </span>
                <span className="hidden min-w-0 flex-1 flex-col text-left leading-tight md:flex">
                  <span className="truncate text-sm font-extrabold">{titulo}</span>
                  <span className="truncate text-xs font-semibold text-marino/75">Mi cuenta</span>
                </span>
                <ChevronRight size={18} aria-hidden="true" className="hidden shrink-0 transition group-hover:translate-x-0.5 md:block" />
              </button>

              {user && menuCuenta && (
                <div id="menu-cuenta" className="absolute right-0 top-full z-40 mt-3 w-64 rounded-2xl border-2 border-marino bg-white p-2 shadow-pk-rosa">
                  <p className="truncate border-b-2 border-dashed border-rosa-suave px-3 pb-2.5 pt-1.5 text-base font-extrabold text-marino">{nombreCompleto}</p>
                  <button type="button" onClick={elegir(onConfiguracion)} className={`${opcion} mt-1 text-slate-700 hover:bg-celeste hover:text-marino`}>
                    <Settings size={18} aria-hidden="true" />Configuración
                  </button>
                  <button type="button" onClick={elegir(onCerrarSesion)} className={`${opcion} text-red-700 hover:bg-red-50`}>
                    <LogOut size={18} aria-hidden="true" />Cerrar sesión
                  </button>
                </div>
              )}

              {/* Carrito */}
              <button
                type="button"
                onClick={onCarrito}
                aria-label={`Abrir carrito, ${piezas} ${piezas === 1 ? "artículo" : "artículos"}`}
                className={`${boton} h-11 shrink-0 gap-1.5 bg-dorado px-1.5 shadow-[3px_3px_0_#EC4899] focus-visible:ring-white sm:h-12 sm:px-3`}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-marino">
                  <ImgSegura src="/icon-bolsa-kawaii.png" alt="" className="h-7 w-7" fallback={SvgBolsa} />
                </span>
                <span className="hidden text-sm font-extrabold md:block">Mi bolsa</span>
                {/* Badge en HTML/CSS: crece con el número, nunca se recorta */}
                <span
                  aria-live="polite"
                  className="grid h-7 min-w-7 shrink-0 place-items-center rounded-full border-2 border-marino bg-white px-1.5 text-sm font-extrabold leading-none"
                >
                  {textoPiezas}
                </span>
              </button>
            </div>
          </div>
        </div>
        <div aria-hidden="true" className="feston pointer-events-none absolute inset-x-0 top-full" />
      </div>

      {/* ---- Franja: ubicación + navegación secundaria (en escritorio van en la misma línea) ---- */}
      {/* En escritorio, dos columnas iguales a los lados dejan el menú siempre al centro */}
      <div className="mx-auto max-w-7xl px-1 pb-2 pt-3.5 sm:px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-x-2">
        {ubicacion && (
          <div className="mb-1 flex min-w-0 lg:mb-0">{ubicacion}</div>
        )}
        <nav aria-label="Principal" className="lg:col-start-2">
          <div className="flex flex-wrap justify-center gap-0.5 min-[400px]:gap-1 sm:gap-2">
            {menu.map(([t, accion, activo]) => (
              <button key={t} type="button" onClick={accion} aria-current={activo ? "page" : undefined} className={`pocha-marca whitespace-nowrap rounded-full border-2 px-1.5 py-0.5 text-[0.75rem] font-bold min-[400px]:px-2.5 min-[400px]:text-[0.8rem] text-marino transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 sm:px-4 sm:py-1 sm:text-[0.95rem] ${activo ? "border-marino bg-rosa-suave shadow-[2px_2px_0_#0B1D3A]" : "border-transparent hover:border-marino hover:bg-white"}`}>
                {t}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </header>
  );
}
