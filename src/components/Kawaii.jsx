/* Piezas decorativas compartidas con el lenguaje visual del HeaderBar.
 * Solo presentación: no toca datos, carrito ni Supabase. */

// Destello de 4 puntas. Para posicionarlo, pasa "absolute ..." en className.
export function Destello({ className = "", color = "#FDE68A", size = 14 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={`pointer-events-none ${className}`}>
      <path d="M12 0c.8 6.6 5.4 11.2 12 12-6.6.8-11.2 5.4-12 12-.8-6.6-5.4-11.2-12-12C6.6 11.2 11.2 6.6 12 0Z" fill={color} />
    </svg>
  );
}

export function Corazon({ className = "", size = 14, color = "#F9A8C9" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={className}>
      <path d="M12 21s-7.5-4.6-9.5-9.2C1 8.2 3.2 5 6.3 5c1.9 0 3.5 1 4.5 2.5h2.4C14.2 6 15.8 5 17.7 5c3.1 0 5.3 3.2 3.8 6.8C19.5 16.4 12 21 12 21Z" fill={color} />
    </svg>
  );
}

export function Huellita({ className = "", size = 16, color = "#93C5FD" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={className}>
      <g fill={color}>
        <ellipse cx="6" cy="9" rx="2.2" ry="2.8" />
        <ellipse cx="11" cy="5.5" rx="2.2" ry="2.8" />
        <ellipse cx="17" cy="7" rx="2" ry="2.6" />
        <ellipse cx="20" cy="12.5" rx="1.9" ry="2.4" />
        <path d="M12.5 11c3 0 6 3.4 6 6.2 0 2.2-2 3-3.6 2.6-1.1-.3-1.6-.6-2.4-.6s-1.3.3-2.4.6c-1.6.4-3.6-.4-3.6-2.6 0-2.8 3-6.2 6-6.2Z" />
      </g>
    </svg>
  );
}

// Pañuelo de la mascota: la marca que encabeza cada sección
export function Panuelo({ className = "h-9 w-9" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 44" className={`shrink-0 ${className}`}>
      <path d="M3 5c14 6 28 6 42 0L27 40c-1.300 2.500-4.700 2.500-6 0Z" fill="#0B1D3A" />
      <path d="M8.500 11.500c10 3.500 21 3.500 31 0L25.500 37c-.6 1-2.4 1-3 0Z" fill="none" stroke="#F9A8D4" strokeWidth="1.4" strokeDasharray="3 3" />
      <g fill="#F9A8D4">
        <circle cx="18.500" cy="20" r="2" /><circle cx="22" cy="17" r="2" /><circle cx="26.500" cy="17" r="2" /><circle cx="30" cy="20" r="2" />
        <path d="M24.200 20.500c3 0 5.500 3 5.500 5.200 0 2.500-3 2.300-5.500 1.500-2.500.8-5.500 1-5.500-1.500 0-2.200 2.500-5.200 5.500-5.200Z" />
      </g>
    </svg>
  );
}

/**
 * Fallback cuando un producto no tiene foto (o falla al cargar).
 *  - mostrarNombre: escribe el nombre del producto (pequeño, máx. 3 líneas)
 *  - compacta: para miniaturas (carrito): solo texto chico, sin círculo de ícono
 */
export function FotoVacia({ nombre = "", className = "", mostrarNombre = true, compacta = false }) {
  // En el CSS de Tailwind `.relative` gana sobre `.absolute`: solo se agrega si quien llama no posiciona.
  const posicion = className.split(" ").includes("absolute") ? "" : "relative";
  return (
    <div
      role="img"
      aria-label={nombre ? `${nombre} (sin foto)` : "Sin foto"}
      className={`${posicion} flex flex-col items-center justify-center gap-1.5 overflow-hidden p-2 text-center ${className}`}
      style={{ background: "radial-gradient(120% 120% at 15% 0%, #F0F7FF 0%, #DBEAFE 55%, #C7DDFB 100%)" }}
    >
      {/* Huella grande y tenue de fondo */}
      <Huellita size={64} color="#93C5FD" className="pointer-events-none absolute -bottom-2 -right-2 h-2/5 w-2/5 rotate-12 opacity-30" />
      <Destello size={12} color="#FDE68A" className="pocha-brillo absolute left-[12%] top-[12%]" />
      {!compacta && <Corazon size={11} className="absolute bottom-[14%] left-[12%] opacity-80" />}

      {!compacta && (
        <span
          className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80 shadow-sm ring-1 ring-sky-200/70 sm:h-11 sm:w-11"
          aria-hidden="true"
        >
          <Huellita size={22} />
        </span>
      )}

      {mostrarNombre && nombre && (
        <span
          className={`relative max-w-full font-semibold leading-snug text-blue-900/80 ${
            compacta ? "line-clamp-4 text-[0.65rem]" : "line-clamp-3 px-1 text-[0.7rem] sm:text-xs"
          }`}
        >
          {nombre}
        </span>
      )}
      {!mostrarNombre && !compacta && (
        <span className="relative text-[0.65rem] font-bold uppercase tracking-wider text-blue-700/60">Pronto foto</span>
      )}
    </div>
  );
}
