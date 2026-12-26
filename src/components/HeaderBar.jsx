// src/components/HeaderBar.jsx
import { useEffect, useRef, useState } from "react";
import { Search, ChevronRight, Settings, LogOut } from "lucide-react";
import { alClicEnlace } from "../hooks/useRuta";

/* ---------- Detalles decorativos ---------- */

// Destello de 4 puntas
function Destello({ className = "", color = "#FDE68A", size = 14 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={`pointer-events-none absolute ${className}`}>
      <path d="M12 0c.8 6.6 5.4 11.2 12 12-6.6.8-11.2 5.4-12 12-.8-6.6-5.4-11.2-12-12C6.6 11.2 11.2 6.6 12 0Z" fill={color} />
    </svg>
  );
}

function Corazon({ className = "", size = 14, color = "#F9A8C9" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={className}>
      <path d="M12 21s-7.5-4.6-9.5-9.2C1 8.2 3.2 5 6.3 5c1.9 0 3.5 1 4.5 2.5h2.4C14.2 6 15.8 5 17.7 5c3.1 0 5.3 3.2 3.8 6.8C19.5 16.4 12 21 12 21Z" fill={color} />
    </svg>
  );
}

function Huellita({ className = "", size = 16 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={className}>
      <g fill="#93C5FD">
        <ellipse cx="6" cy="9" rx="2.2" ry="2.8" />
        <ellipse cx="11" cy="5.5" rx="2.2" ry="2.8" />
        <ellipse cx="17" cy="7" rx="2" ry="2.6" />
        <ellipse cx="20" cy="12.5" rx="1.9" ry="2.4" />
        <path d="M12.5 11c3 0 6 3.4 6 6.2 0 2.2-2 3-3.6 2.6-1.1-.3-1.6-.6-2.4-.6s-1.3.3-2.4.6c-1.6.4-3.6-.4-3.6-2.6 0-2.8 3-6.2 6-6.2Z" />
      </g>
    </svg>
  );
}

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
  <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 22c-4 0-5 6-1 9M38 22c4 0 5 6 1 9" stroke="#93C5FD" />
    <path d="M13 24c0-8 5-13 11-13s11 5 11 13-5 14-11 14-11-6-11-14Z" />
    <circle cx="20" cy="26" r="1.2" fill="#fff" />
    <circle cx="28" cy="26" r="1.2" fill="#fff" />
    <ellipse cx="24" cy="29.5" rx="1.6" ry="1.1" fill="#fff" stroke="none" />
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

  const glassBase =
    "group relative flex min-w-0 items-center overflow-hidden rounded-full border backdrop-blur-md transition duration-200 " +
    "hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus-visible:ring-4";

  return (
    <header className="sticky top-0 z-30 px-4 pt-2 sm:pt-4" style={{ background: "linear-gradient(#F3F6FB calc(100% - 12px), rgba(243,246,251,0))" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&display=swap');
        .pocha-marca{font-family:'Baloo 2','Plus Jakarta Sans',system-ui,sans-serif}
        @keyframes pocha-brillo{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1.1)}}
        .pocha-brillo{animation:pocha-brillo 2.8s ease-in-out infinite}
        @media (prefers-reduced-motion:reduce){.pocha-brillo{animation:none}}`}</style>

      <div
        className="mx-auto max-w-[78rem] rounded-[24px] px-2 py-2 sm:rounded-[36px] sm:px-5 sm:py-3"
        style={{
          background: "radial-gradient(120% 160% at 0% 0%, #12275f 0%, #0B1D3A 45%, #08143a 100%)",
          boxShadow: "0 12px 32px -10px rgba(8,20,58,.55), 0 2px 8px rgba(8,20,58,.25), inset 0 1px 0 rgba(255,255,255,.08)",
        }}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 max-[359px]:gap-x-1 sm:gap-x-3 lg:flex-nowrap">
          {/* ---- Izquierda: mascota + marca ---- */}
          <a
            href="/"
            onClick={(e) => alClicEnlace(e, onInicio)}
            aria-label="PochaccaShop, ir al inicio"
            className="relative flex min-w-0 shrink-0 items-end gap-1.5 rounded-2xl pr-2 text-left min-[400px]:pr-3 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 sm:gap-2"
          >
            <ImgSegura src="/pochacco-header.png" alt="" className="h-10 w-10 shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,.45)] max-[359px]:hidden sm:h-16 sm:w-16" fallback={SvgMascota} />
            <Corazon size={12} className="absolute -left-0.5 top-4 max-[359px]:hidden sm:top-7" />
            <span className="relative pb-1.5 sm:pb-2">
              <Destello className="-top-2 left-0 pocha-brillo" color="#93C5FD" size={12} />
              <span className="pocha-marca block -skew-x-6 text-[clamp(1.05rem,5vw,1.4rem)] font-extrabold leading-none tracking-tight text-white sm:text-[1.9rem]">
                Pochacca<span className="text-[#F9A8C9]">Shop</span>
              </span>
              <Huellita size={14} className="absolute -right-4 -top-2 sm:-right-5 sm:-top-3" />
              <Destello className="-bottom-2 -left-4 pocha-brillo" color="#FDE68A" size={10} />
            </span>
          </a>

          {/* ---- Buscador (desktop en línea, móvil en segunda fila) ---- */}
          <form
            role="search"
            onSubmit={(e) => { e.preventDefault(); onBuscar?.(); }}
            className="relative order-last w-full lg:order-none lg:mx-3 lg:w-auto lg:flex-1"
          >
            <input
              type="search"
              enterKeyHint="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-label="Buscar productos"
              placeholder="¿Qué estás buscando?"
              className="w-full rounded-full border border-white/10 bg-white/95 py-2.5 pl-5 pr-12 text-sm text-slate-900 shadow-inner placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-amber-300/70"
            />
            <button
              type="submit"
              aria-label="Buscar"
              className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-blue-900 transition hover:bg-amber-300/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/70"
            >
              <Search size={20} aria-hidden="true" />
            </button>
          </form>

          {/* ---- Botones ---- */}
          <div ref={zonaBotones} className="relative ml-auto flex min-w-0 items-center gap-1 min-[360px]:gap-1.5 sm:gap-3">
            {/* Cuenta */}
            <button
              ref={botonCuenta}
              type="button"
              onClick={() => { if (user) setMenuCuenta((v) => !v); else onCuenta?.(); }}
              aria-label={user ? "Menú de mi cuenta" : "Iniciar sesión o crear cuenta"}
              aria-expanded={user ? menuCuenta : undefined}
              aria-controls={user && menuCuenta ? "menu-cuenta" : undefined}
              className={`${glassBase} h-11 min-w-11 justify-center gap-2 border-sky-200/60 px-1.5 focus-visible:ring-sky-300/50 sm:h-14 sm:gap-3 sm:px-4 lg:min-w-[15rem]`}
              style={{
                background: "linear-gradient(160deg, rgba(96,165,250,.30) 0%, rgba(30,64,175,.35) 55%, rgba(12,30,90,.55) 100%)",
                boxShadow: "0 0 0 1px rgba(191,219,254,.25), 0 0 20px rgba(96,165,250,.35), inset 0 1px 1px rgba(255,255,255,.45), inset 0 -6px 12px rgba(147,197,253,.12)",
              }}
            >
              <Destello className="left-1.5 top-0.5 pocha-brillo" size={14} />
              <ImgSegura src="/icon-cuenta-kawaii.png" alt="" className="h-7 w-7 shrink-0 sm:h-10 sm:w-10" fallback={SvgCuenta} />
              <span className="hidden h-8 shrink-0 border-l border-dotted border-white/40 sm:block" aria-hidden="true" />
              <span className="hidden min-w-0 flex-1 flex-col text-left leading-tight sm:flex">
                <span className="truncate text-[0.95rem] font-semibold text-white lg:text-base">{titulo}</span>
                <span className="flex items-center gap-1 truncate text-[0.8rem] font-semibold text-sky-300 lg:text-sm">
                  / Mi cuenta <Corazon size={12} className="shrink-0" />
                </span>
              </span>
              <ChevronRight size={20} aria-hidden="true" className="hidden shrink-0 text-white transition group-hover:translate-x-0.5 sm:block" />
              <Destello className="bottom-0.5 right-2 pocha-brillo" size={10} />
            </button>

            {user && menuCuenta && (
              <div id="menu-cuenta" className="absolute right-0 top-full z-40 mt-3 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                <p className="truncate border-b border-slate-100 px-3 pb-2.5 pt-1.5 text-base font-extrabold text-[#0B1D3A]">{nombreCompleto}</p>
                <button type="button" onClick={elegir(onConfiguracion)} className={`${opcion} mt-1 text-slate-700 hover:bg-amber-50 hover:text-blue-900`}>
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
              className={`${glassBase} h-11 shrink-0 gap-1 border-amber-300/70 px-1.5 focus-visible:ring-amber-300/50 sm:h-14 sm:gap-3 sm:px-4`}
              style={{
                background: "linear-gradient(160deg, rgba(253,230,138,.18) 0%, rgba(30,41,90,.35) 55%, rgba(12,24,70,.6) 100%)",
                boxShadow: "0 0 0 1px rgba(252,211,77,.2), 0 0 20px rgba(251,191,36,.28), inset 0 1px 1px rgba(255,255,255,.4), inset 0 -6px 12px rgba(251,191,36,.10)",
              }}
            >
              <ImgSegura src="/icon-bolsa-kawaii.png" alt="" className="h-7 w-7 shrink-0 sm:h-10 sm:w-10" fallback={SvgBolsa} />
              <span className="hidden h-8 shrink-0 border-l border-dotted border-white/40 sm:block" aria-hidden="true" />
              <span className="hidden text-base font-semibold text-white sm:block">Mi bolsa</span>
              {/* Badge en HTML/CSS: crece con el número, nunca se recorta */}
              <span
                aria-live="polite"
                className={`relative grid h-7 min-w-7 shrink-0 place-items-center rounded-full px-1.5 text-sm font-extrabold leading-none text-[#0B1D3A] sm:h-10 sm:min-w-10 sm:px-2 sm:text-lg ${piezas === 0 ? "opacity-70" : ""}`}
                style={{ background: "radial-gradient(circle at 35% 30%, #FFF3B0 0%, #FDE68A 55%, #FACC15 100%)", boxShadow: "0 2px 8px rgba(250,204,21,.45), inset 0 -2px 4px rgba(217,119,6,.25)" }}
              >
                {textoPiezas}
              </span>
              <Destello className="right-1 top-0.5 pocha-brillo" size={10} />
            </button>
          </div>
        </div>
      </div>

      {/* ---- Franja: ubicación + navegación secundaria (en escritorio van en la misma línea) ---- */}
      <div className="relative mx-auto mt-1 max-w-[78rem] bg-transparent">
        {ubicacion && (
          <div className="flex px-2 lg:absolute lg:inset-y-0 lg:left-2 lg:z-10 lg:max-w-[14rem] lg:items-center xl:max-w-[17rem] lg:px-0">{ubicacion}</div>
        )}
        <nav aria-label="Principal">
          <div className="flex flex-wrap justify-center gap-x-4 px-2 sm:gap-x-8 sm:px-4">
            {menu.map(([t, accion, activo]) => (
              <button key={t} type="button" onClick={accion} aria-current={activo ? "page" : undefined} className={`whitespace-nowrap border-b-[3px] pb-2 pt-2.5 text-xs font-extrabold uppercase tracking-wide text-[#0B1D3A] transition focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-sky-300/60 sm:text-[0.8rem] ${activo ? "border-amber-400" : "border-transparent hover:border-[#0B1D3A]/30"}`}>
                {t}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </header>
  );
}
