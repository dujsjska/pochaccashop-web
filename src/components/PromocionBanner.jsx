import { BadgePercent } from "lucide-react";

// Banner de campaña de /promocion/:slug. Base azul marino fija; la variante solo cambia los acentos.
const BASE = "#0B1D3A";
const ROSA = "#F9A8D4";
const DORADO = "#FBCF3B";

const VARIANTES = {
  rosa: { acento: ROSA, detalle: DORADO, halo: "249,168,212" },
  coral: { acento: "#FDA4AF", detalle: "#FDBA74", halo: "251,113,133" },
  menta: { acento: "#86EFCA", detalle: DORADO, halo: "52,211,153" },
  dorado: { acento: "#FCD34D", detalle: ROSA, halo: "251,191,36" },
};

const ESTRELLA = "M0-1C.07-.33.33-.07 1 0 .33.07.07.33 0 1-.07.33-.33.07-1 0-.33-.07-.07-.33 0-1Z";

// Destello fijo de 4 puntas: (x, y) es el centro y r el radio
function Estrella({ x, y, r, color, opacidad = 1 }) {
  return <path d={ESTRELLA} fill={color} opacity={opacidad} transform={`translate(${x} ${y}) scale(${r})`} />;
}

// Destello animado: la animación usa `transform` (CSS), por eso la posición va en un grupo aparte
function Brillante({ x, y, r, color, retraso = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r})`}>
      <path d={ESTRELLA} fill={color} className="pocha-brillo" style={{ animationDelay: `${retraso}s` }} />
    </g>
  );
}

function Huella({ x, y, giro, color }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${giro})`} fill={color}>
      <ellipse cx="-27" cy="-6" rx="9" ry="12" transform="rotate(-28 -27 -6)" />
      <ellipse cx="-10" cy="-24" rx="9.5" ry="13" transform="rotate(-8 -10 -24)" />
      <ellipse cx="13" cy="-23" rx="9.5" ry="13" transform="rotate(12 13 -23)" />
      <ellipse cx="28" cy="-3" rx="9" ry="11.5" transform="rotate(32 28 -3)" />
      <path d="M0-6c13 0 25 17 25 28 0 12-13 11-25 7-12 4-25 5-25-7C-25 11-13-6 0-6Z" />
    </g>
  );
}

function Cruz({ x, y, color }) {
  return <path d={`M${x} ${y - 16}v9M${x} ${y + 7}v9M${x - 16} ${y}h9M${x + 7} ${y}h9`} stroke={color} strokeWidth="4" strokeLinecap="round" fill="none" />;
}

// Coordenadas tomadas del diseño de referencia (lienzo de 1493 × 640)
function Decoraciones({ viewBox, className, acento, detalle }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox={viewBox} preserveAspectRatio="xMaxYMid meet" className={`pointer-events-none absolute ${className}`}>
      {/* Puntos */}
      <g fill={detalle}>
        <circle cx="1002" cy="27" r="3.5" opacity=".7" />
        <circle cx="1184" cy="101" r="3.5" opacity=".7" />
        <circle cx="1461" cy="273" r="4" opacity=".6" />
        <circle cx="1420" cy="423" r="3.5" opacity=".7" />
      </g>
      <g fill={acento}>
        <circle cx="1087" cy="88" r="3" opacity=".4" />
        <circle cx="1439" cy="50" r="5" opacity=".8" />
        <circle cx="1456" cy="527" r="3.5" opacity=".5" />
      </g>

      {/* Listones y serpentinas */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1209 72c10 10 30 9 40-2s-1-22-11-13c-10 10-2 29 16 40" stroke={detalle} strokeWidth="4" opacity=".4" />
        <path d="M1298 281c-4-24 11-38 27-33s14 24 1 22-9-27 9-35 23 9 12 12-13-20 1-30c6-4 12-6 15-5" stroke={acento} strokeWidth="6.5" />
        <path d="M1443 312c-14-7-26-22-23-34s18-11 16 0-19 9-17-3c1-6 5-9 9-10" stroke={acento} strokeWidth="4" opacity=".4" />
        <path d="M1278 511c24 6 36 24 32 42s-22 29-20 14 27-27 43-17c10 7 8 19 10 29" stroke={detalle} strokeWidth="6" opacity=".65" />
        <path d="M1240 594c1-6 10-4 8 3s-14 8-18-2 6-20 18-17 15 19 3 28" stroke={acento} strokeWidth="4" opacity=".6" />
      </g>

      {/* Destellos */}
      <Estrella x={1044} y={59} r={14} color={acento} opacidad={0.3} />
      <Brillante x={1154} y={38} r={14} color={acento} />
      <Brillante x={1364} y={76} r={35} color={acento} retraso={0.4} />
      <Brillante x={1414} y={114} r={21} color={detalle} retraso={1.1} />
      <Estrella x={1323} y={132} r={14} color={detalle} opacidad={0.65} />
      <Estrella x={1380} y={163} r={9} color={acento} opacidad={0.4} />
      <Brillante x={1384} y={326} r={21} color={detalle} retraso={0.8} />
      <Estrella x={1416} y={386} r={9} color={acento} opacidad={0.4} />
      <Brillante x={1305} y={464} r={13} color={acento} retraso={1.6} />
      <Brillante x={1454} y={456} r={14} color={detalle} retraso={0.2} />
      <Estrella x={1262} y={541} r={7} color={acento} opacidad={0.5} />
      <Estrella x={1076} y={605} r={9} color={acento} opacidad={0.3} />
      <Cruz x={1422} y={185} color={detalle} />
      <Cruz x={1185} y={565} color={detalle} />

      <Huella x={1240} y={178} giro={-18} color={acento} />
      <Huella x={1383} y={503} giro={20} color={acento} />
      <path d="M1440 612c-28-16-24-37-10-37 6 0 10 4 11 8 3-7 9-10 14-9 13 3 11 24-15 38Z" fill={acento} />
    </svg>
  );
}

export default function PromocionBanner({ titulo, subtitulo, totalProductos, vigencia, icono: Icono = BadgePercent, varianteColor = "rosa" }) {
  const { acento, detalle, halo } = VARIANTES[varianteColor] || VARIANTES.rosa;
  const fondo = [
    `radial-gradient(38% 75% at 0% 100%, rgba(${halo},.34), transparent 70%)`,
    `radial-gradient(34% 70% at 100% 0%, rgba(${halo},.30), transparent 70%)`,
    "radial-gradient(62% 100% at 45% 52%, rgba(29,62,137,.95), transparent 75%)",
  ].join(",");

  return (
    // Las medidas en cqw conservan las proporciones del diseño en cualquier ancho
    <div className="@container mx-auto mb-6 max-w-4xl">
      <header
        className="relative isolate flex min-h-64 flex-col justify-center overflow-hidden rounded-[28px] border border-white/15 px-6 py-8 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.22),inset_0_0_32px_rgba(147,180,255,.12),0_16px_36px_-18px_rgba(11,29,58,.7)] sm:min-h-[42.9cqw] sm:rounded-[32px] sm:px-[5.75cqw] sm:py-[5cqw]"
        style={{ backgroundColor: BASE, backgroundImage: fondo }}
      >
        {/* Pantallas chicas: solo el racimo superior, en la esquina */}
        <Decoraciones viewBox="1130 0 340 200" className="right-2 top-3 -z-10 h-[5.3rem] w-36 sm:hidden" acento={acento} detalle={detalle} />
        <Decoraciones viewBox="980 0 513 640" className="inset-y-0 right-0 -z-10 hidden h-full w-[34.4%] sm:block" acento={acento} detalle={detalle} />

        <span
          className="grid h-14 w-14 place-items-center rounded-full border-2 border-white/40 bg-white/10 sm:h-[7.5cqw] sm:w-[7.5cqw]"
          style={{ color: acento, boxShadow: `0 0 28px rgba(${halo},.35), inset 0 0 16px rgba(255,255,255,.12)` }}
        >
          <Icono aria-hidden="true" strokeWidth={2.2} className="h-7 w-7 sm:h-[3.8cqw] sm:w-[3.8cqw]" />
        </span>

        <h1 className="pocha-marca mt-5 text-[2rem] font-extrabold leading-[1.1] sm:mt-[2.8cqw] sm:max-w-[68cqw] sm:text-[length:clamp(2rem,5.4cqw,4.5rem)]">
          <span className="relative inline-block">
            <svg aria-hidden="true" focusable="false" viewBox="-14 -14 40 52" className="pointer-events-none absolute -left-[.42em] bottom-[-.2em] h-[.65em] w-[.5em]">
              <Brillante x={-4} y={-2} r={8} color={acento} />
              <Brillante x={8} y={22} r={12} color={detalle} retraso={0.9} />
            </svg>
            {titulo}
            <svg aria-hidden="true" focusable="false" viewBox="0 0 56 64" className="pointer-events-none absolute -right-[.4em] -top-[.22em] h-[.8em] w-[.7em]">
              <Brillante x={10} y={10} r={9} color={detalle} retraso={0.5} />
              <Brillante x={32} y={24} r={17} color={acento} retraso={1.3} />
              <Brillante x={46} y={53} r={9} color={acento} retraso={0.2} />
            </svg>
          </span>
        </h1>

        {subtitulo && (
          <p className="mt-3 text-sm font-medium text-white/95 sm:mt-[2cqw] sm:max-w-[66cqw] sm:text-[length:clamp(.9rem,2.4cqw,2rem)]">{subtitulo}</p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-bold sm:mt-[2.6cqw] sm:gap-[1.25cqw] sm:text-[length:clamp(.75rem,1.8cqw,1.45rem)]">
          {totalProductos != null && (
            <span className="inline-flex items-center gap-[.45em] rounded-full border-2 border-white bg-white px-[1.2em] py-[.6em] text-[#0B1D3A] shadow-md">
              <Icono aria-hidden="true" className="h-[1.2em] w-[1.2em]" />
              {totalProductos} {totalProductos === 1 ? "producto" : "productos"}
            </span>
          )}
          {vigencia && <span className="rounded-full border-2 border-white/30 bg-white/15 px-[1.2em] py-[.6em] text-white">{vigencia}</span>}
        </div>
      </header>
    </div>
  );
}
