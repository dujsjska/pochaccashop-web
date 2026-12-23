import { BadgePercent, Clock, Gift, Heart } from "lucide-react";

// Banner de campaña de /promocion/:slug. Mismo esqueleto para todas; el tema cambia colores según el slug.
const MARINO = "#0B1D3A";
const ROSA = "#F9A8D4";
const DORADO = "#FACC15";

// Campañas de fondo oscuro: texto blanco y decoraciones en rosa pastel y dorado
const temaOscuro = ({ desde, hasta, halo, textoPill = hasta, ...extra }) => ({
  desde,
  hasta,
  halo,
  textoPill,
  texto: "#FFFFFF",
  deco: { principal: ROSA, destello: DORADO, liston: ROSA, suave: DORADO },
  titulo: [ROSA, DORADO],
  circulo: "border-white/40 bg-white/10",
  icono: ROSA,
  vigencia: "border-white/30 bg-white/15",
  ...extra,
});

const PROMO_THEMES = {
  "fin-de-ano": temaOscuro({ desde: "#0B1D3A", hasta: "#163A70", halo: "249,168,212", textoPill: MARINO }),
  "descuento-20": temaOscuro({ desde: "#D81B60", hasta: "#9B0D3B", halo: "249,168,212", icono: "#FFFFFF" }),
  "envio-gratis": temaOscuro({
    desde: "#0F766E",
    hasta: "#065F46",
    halo: "249,168,212",
    circulo: "border-[#F9A8D4] bg-white/10",
    icono: "#FFFFFF",
    iconoPill: Gift,
    corazon: true,
  }),
  "ultimas-piezas": {
    desde: "#FACC15",
    hasta: "#EAB308",
    halo: "255,255,255",
    texto: MARINO,
    textoPill: MARINO,
    deco: { principal: ROSA, destello: MARINO, liston: MARINO, suave: "#FFFFFF" },
    titulo: [ROSA, "#FFFFFF"],
    circulo: "border-white/50 bg-white/25",
    icono: MARINO,
    iconoPill: Clock,
    vigencia: "border-[#0B1D3A]/30 bg-[#0B1D3A]/15",
  },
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
function Decoraciones({ viewBox, className, colores }) {
  const { principal, destello, liston, suave } = colores;
  return (
    <svg aria-hidden="true" focusable="false" viewBox={viewBox} preserveAspectRatio="xMaxYMid meet" className={`pointer-events-none absolute ${className}`}>
      {/* Puntos */}
      <g fill={destello}>
        <circle cx="1002" cy="27" r="3.5" opacity=".7" />
        <circle cx="1184" cy="101" r="3.5" opacity=".7" />
        <circle cx="1461" cy="273" r="4" opacity=".6" />
        <circle cx="1420" cy="423" r="3.5" opacity=".7" />
      </g>
      <g fill={principal}>
        <circle cx="1087" cy="88" r="3" opacity=".4" />
        <circle cx="1439" cy="50" r="5" opacity=".8" />
        <circle cx="1456" cy="527" r="3.5" opacity=".5" />
      </g>

      {/* Listones y serpentinas */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1209 72c10 10 30 9 40-2s-1-22-11-13c-10 10-2 29 16 40" stroke={suave} strokeWidth="4" opacity=".4" />
        <path d="M1298 281c-4-24 11-38 27-33s14 24 1 22-9-27 9-35 23 9 12 12-13-20 1-30c6-4 12-6 15-5" stroke={liston} strokeWidth="6.5" />
        <path d="M1443 312c-14-7-26-22-23-34s18-11 16 0-19 9-17-3c1-6 5-9 9-10" stroke={suave} strokeWidth="4" opacity=".4" />
        <path d="M1278 511c24 6 36 24 32 42s-22 29-20 14 27-27 43-17c10 7 8 19 10 29" stroke={suave} strokeWidth="6" opacity=".65" />
        <path d="M1240 594c1-6 10-4 8 3s-14 8-18-2 6-20 18-17 15 19 3 28" stroke={liston} strokeWidth="4" opacity=".6" />
      </g>

      {/* Destellos */}
      <Estrella x={1044} y={59} r={14} color={principal} opacidad={0.3} />
      <Brillante x={1154} y={38} r={14} color={principal} />
      <Brillante x={1364} y={76} r={35} color={principal} retraso={0.4} />
      <Brillante x={1414} y={114} r={21} color={destello} retraso={1.1} />
      <Estrella x={1323} y={132} r={14} color={destello} opacidad={0.65} />
      <Estrella x={1380} y={163} r={9} color={principal} opacidad={0.4} />
      <Brillante x={1384} y={326} r={21} color={destello} retraso={0.8} />
      <Estrella x={1416} y={386} r={9} color={principal} opacidad={0.4} />
      <Brillante x={1305} y={464} r={13} color={principal} retraso={1.6} />
      <Brillante x={1454} y={456} r={14} color={destello} retraso={0.2} />
      <Estrella x={1262} y={541} r={7} color={principal} opacidad={0.5} />
      <Estrella x={1076} y={605} r={9} color={principal} opacidad={0.3} />
      <Cruz x={1422} y={185} color={destello} />
      <Cruz x={1185} y={565} color={destello} />

      <Huella x={1240} y={178} giro={-18} color={principal} />
      <Huella x={1383} y={503} giro={20} color={principal} />
      <path d="M1440 612c-28-16-24-37-10-37 6 0 10 4 11 8 3-7 9-10 14-9 13 3 11 24-15 38Z" fill={principal} />
    </svg>
  );
}

export default function PromocionBanner({ slug, titulo, subtitulo, totalProductos, vigencia, icono: Icono = BadgePercent }) {
  const tema = PROMO_THEMES[slug] || PROMO_THEMES["fin-de-ano"];
  const { halo, deco } = tema;
  const [brilloA, brilloB] = tema.titulo;
  const IconoPill = tema.iconoPill || Icono;
  const fondo = [
    `radial-gradient(38% 75% at 0% 100%, rgba(${halo},.24), transparent 70%)`,
    `radial-gradient(34% 70% at 100% 0%, rgba(${halo},.26), transparent 70%)`,
    `linear-gradient(135deg, ${tema.desde}, ${tema.hasta})`,
  ].join(",");

  return (
    // Las medidas en cqw conservan las proporciones del diseño en cualquier ancho
    <div className="@container mb-6">
      <header
        className="relative isolate flex min-h-64 flex-col justify-center overflow-hidden rounded-[28px] border border-white/15 px-6 py-8 shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_16px_36px_-18px_rgba(11,29,58,.6)] sm:min-h-[27cqw] sm:rounded-[32px] sm:px-[5.75cqw] sm:py-[2.5cqw]"
        style={{ backgroundColor: tema.desde, backgroundImage: fondo, color: tema.texto }}
      >
        {/* Pantallas chicas: solo el racimo superior, en la esquina */}
        <Decoraciones viewBox="1130 0 340 200" className="right-2 top-3 -z-10 h-[5.3rem] w-36 sm:hidden" colores={deco} />
        <Decoraciones viewBox="980 0 513 640" className="inset-y-0 right-0 -z-10 hidden h-full w-[34.4%] sm:block" colores={deco} />

        <span
          className={`grid h-14 w-14 place-items-center rounded-full border-2 sm:h-[5.4cqw] sm:w-[5.4cqw] ${tema.circulo}`}
          style={{ color: tema.icono, boxShadow: `0 0 28px rgba(${halo},.35), inset 0 0 16px rgba(255,255,255,.12)` }}
        >
          <span className="relative block h-7 w-7 sm:h-[2.8cqw] sm:w-[2.8cqw]">
            <Icono aria-hidden="true" strokeWidth={2.2} className="h-full w-full" />
            {tema.corazon && <Heart aria-hidden="true" fill={ROSA} stroke="none" className="absolute left-[18%] top-[27%] h-[32%] w-[32%]" />}
          </span>
        </span>

        <h1 className="pocha-marca mt-5 text-[2rem] font-extrabold leading-[1.1] sm:mt-[1.4cqw] sm:max-w-[68cqw] sm:text-[length:clamp(1.75rem,4.4cqw,3.5rem)]">
          <span className="relative inline-block">
            <svg aria-hidden="true" focusable="false" viewBox="-14 -14 40 52" className="pointer-events-none absolute -left-[.42em] bottom-[-.2em] h-[.65em] w-[.5em]">
              <Brillante x={-4} y={-2} r={8} color={brilloA} />
              <Brillante x={8} y={22} r={12} color={brilloB} retraso={0.9} />
            </svg>
            {titulo}
            <svg aria-hidden="true" focusable="false" viewBox="0 0 56 64" className="pointer-events-none absolute -right-[.4em] -top-[.22em] h-[.8em] w-[.7em]">
              <Brillante x={10} y={10} r={9} color={brilloB} retraso={0.5} />
              <Brillante x={32} y={24} r={17} color={brilloA} retraso={1.3} />
              <Brillante x={46} y={53} r={9} color={brilloA} retraso={0.2} />
            </svg>
          </span>
        </h1>

        {subtitulo && (
          <p className="mt-3 text-sm font-medium opacity-95 sm:mt-[1cqw] sm:max-w-[66cqw] sm:text-[length:clamp(.875rem,1.8cqw,1.4rem)]">{subtitulo}</p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-bold sm:mt-[1.6cqw] sm:gap-[1cqw] sm:text-[length:clamp(.75rem,1.3cqw,1.05rem)]">
          {totalProductos != null && (
            <span className="inline-flex items-center gap-[.45em] rounded-full border-2 border-white bg-white px-[1.2em] py-[.6em] shadow-md" style={{ color: tema.textoPill }}>
              <IconoPill aria-hidden="true" className="h-[1.2em] w-[1.2em]" />
              {totalProductos} {totalProductos === 1 ? "producto" : "productos"}
            </span>
          )}
          {vigencia && <span className={`rounded-full border-2 px-[1.2em] py-[.6em] ${tema.vigencia}`}>{vigencia}</span>}
        </div>
      </header>
    </div>
  );
}
