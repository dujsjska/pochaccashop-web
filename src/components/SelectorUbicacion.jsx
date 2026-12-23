// Selector compacto "Enviar a …" de la franja bajo el header. Comparte la selección con el checkout (useCheckout).
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, MapPin } from "lucide-react";

const resumenLugar = (d) => [d.municipio, d.cp].filter(Boolean).join(" ");
const primerNombre = (n) => String(n ?? "").trim().split(/\s+/)[0];

/**
 * Props:
 *  checkout → retorno de useCheckout()
 *  usuarioId, vista → para volver a leer la libreta al cambiar de cuenta o de página
 *  onEntrar → sin sesión: abre CuentaModal
 */
export default function SelectorUbicacion({ checkout, usuarioId, vista, onEntrar }) {
  const {
    conSesion, guardadas, elegida, setSeleccion, dir, enviando,
    setErroresEnvio, setErrorPedido, cargarDirecciones, avisoDirecciones,
  } = checkout;
  const [abierto, setAbierto] = useState(false);
  const caja = useRef(null);
  const boton = useRef(null);

  // Se relee al cambiar de página o al abrir, por si las direcciones cambiaron en Configuración
  useEffect(() => { cargarDirecciones(); }, [usuarioId, vista, abierto]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setAbierto(false); }, [usuarioId, vista, enviando]);

  useEffect(() => {
    if (!abierto) return;
    const cerrar = () => setAbierto(false);
    const alPulsar = (e) => { if (!caja.current?.contains(e.target)) cerrar(); };
    const alTeclear = (e) => { if (e.key === "Escape") { cerrar(); boton.current?.focus(); } };
    document.addEventListener("pointerdown", alPulsar);
    document.addEventListener("keydown", alTeclear);
    window.addEventListener("popstate", cerrar);
    return () => {
      document.removeEventListener("pointerdown", alPulsar);
      document.removeEventListener("keydown", alTeclear);
      window.removeEventListener("popstate", cerrar);
    };
  }, [abierto]);

  const elegir = (id) => {
    setSeleccion(id);
    setErroresEnvio({});
    setErrorPedido("");
    setAbierto(false);
    boton.current?.focus();
  };

  const cargando = conSesion && guardadas === null;
  const destino = elegida ?? (resumenLugar(dir) ? dir : null); // guardada, o la que ya se capturó para este pedido
  let texto = "Elige dónde recibir tu pedido";
  if (!conSesion) texto = "Inicia sesión para elegir tu dirección";
  else if (cargando) texto = "Cargando tu dirección…";
  else if (destino) texto = `Enviar a ${[primerNombre(destino.nombre), resumenLugar(destino)].filter(Boolean).join(" · ")}`;
  else if (guardadas.length) texto = "Enviar a otra dirección";

  const opcion = (activa) => `flex w-full items-start gap-2 rounded-xl border-2 p-2.5 text-left transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 ${activa ? "border-amber-400 bg-amber-50" : "border-transparent hover:bg-sky-50"}`;

  return (
    <div ref={caja} className="relative min-w-0">
      <button
        ref={boton}
        type="button"
        disabled={enviando}
        onClick={() => (conSesion ? setAbierto((v) => !v) : onEntrar())}
        aria-expanded={conSesion ? abierto : undefined}
        aria-controls={abierto ? "menu-ubicacion" : undefined}
        className="flex max-w-full items-center gap-1 rounded-full px-2 py-1 text-xs font-bold text-[#0B1D3A] transition hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 disabled:opacity-50"
      >
        <MapPin size={15} className="shrink-0 text-blue-800" aria-hidden="true" />
        <span className="truncate">{texto}</span>
        <ChevronDown size={14} className={`shrink-0 transition ${abierto ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {abierto && conSesion && (
        <div id="menu-ubicacion" className="absolute left-0 top-full z-40 mt-2 max-h-[55vh] w-80 max-w-[calc(100vw-1.5rem)] space-y-1 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-sm shadow-xl">
          <p className="px-2.5 py-1 font-extrabold text-[#0B1D3A]">Elige dónde recibir</p>
          {cargando && <p className="flex items-center gap-2 px-2.5 py-2 text-slate-500"><Loader2 size={15} className="animate-spin" />Cargando…</p>}
          {avisoDirecciones && <p role="status" className="px-2.5 py-1 text-amber-800">No pudimos cargar tus direcciones.</p>}
          {guardadas?.map((x) => {
            const activa = elegida?.id === x.id;
            return (
              <button key={x.id} type="button" aria-pressed={activa} onClick={() => elegir(x.id)} className={opcion(activa)}>
                <span className="min-w-0 flex-1 break-words text-slate-600">
                  <span className="block font-bold text-[#0B1D3A]">{x.nombre}</span>
                  {x.calle} {x.exterior}{x.interior && `, int. ${x.interior}`}, Col. {x.colonia}, C.P. {x.cp}, {x.municipio}, {x.estado}
                  {x.predeterminada && <span className="block text-xs font-bold text-amber-700">Predeterminada</span>}
                </span>
                {activa && <Check size={16} className="mt-0.5 shrink-0 text-[#0B1D3A]" aria-hidden="true" />}
              </button>
            );
          })}
          {guardadas && (
            <button type="button" aria-pressed={!elegida} onClick={() => elegir("otra")} className={opcion(!elegida)}>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-[#0B1D3A]">Usar otra dirección</span>
                <span className="block text-slate-500">Solo para este pedido · la capturas al pagar</span>
              </span>
              {!elegida && <Check size={16} className="mt-0.5 shrink-0 text-[#0B1D3A]" aria-hidden="true" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
