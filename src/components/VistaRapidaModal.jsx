import { useState, useEffect, useRef } from "react";
import { X, Plus, Minus, ChevronLeft, ChevronRight } from "lucide-react";
import { FotoVacia } from "./Kawaii";
import { ZOOM_NIVEL, mxn, btn } from "../config/tienda";
import { infoStock } from "../hooks/useProductos";

// Ícono de lupa en SVG (con "+" para acercar o "−" para volver a 1x)
function IconoLupa({ mas = true, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
      <line x1="8" y1="11" x2="14" y2="11" />
      {mas && <line x1="11" y1="8" x2="11" y2="14" />}
    </svg>
  );
}

export function Galeria({ p, alto = "h-64 sm:h-80" }) {
  const [rotas, setRotas] = useState({});
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // desplazamiento en px (antes de escalar)
  const [arrastrando, setArrastrando] = useState(false);
  const caja = useRef(null);
  const gesto = useRef(null); // gesto de arrastre / toque en curso
  const ultimoToque = useRef(0); // para detectar doble clic / doble toque
  const validas = (p.imagenes || []).filter((u) => !rotas[u]);
  const n = validas.length;
  const activa = Math.min(i, Math.max(0, n - 1));
  const ir = (d) => setI((activa + d + n) % n);

  const reiniciarZoom = () => { setZoom(false); setPos({ x: 0, y: 0 }); setArrastrando(false); gesto.current = null; };
  const alternarZoom = () => { setPos({ x: 0, y: 0 }); setZoom((z) => !z); };

  // Al cambiar de imagen se vuelve a 1x. (Al cerrar el modal, Galeria se desmonta y todo el estado se descarta.)
  useEffect(() => { reiniciarZoom(); }, [activa]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (n < 2) return;
    const tecla = (e) => { if (e.key === "ArrowLeft") ir(-1); if (e.key === "ArrowRight") ir(1); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  // Limita el paneo para que nunca se vea fuera de la imagen
  const limitar = (x, y) => {
    const r = caja.current?.getBoundingClientRect();
    if (!r) return { x, y };
    const mx = (r.width * (ZOOM_NIVEL - 1)) / (2 * ZOOM_NIVEL);
    const my = (r.height * (ZOOM_NIVEL - 1)) / (2 * ZOOM_NIVEL);
    return { x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) };
  };

  const alBajar = (e) => {
    if (n === 0 || (e.pointerType === "mouse" && e.button !== 0)) return;
    gesto.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, movido: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    if (zoom) setArrastrando(true);
  };
  const alMover = (e) => {
    const g = gesto.current;
    if (!g || !zoom) return;
    const dx = e.clientX - g.sx;
    const dy = e.clientY - g.sy;
    if (Math.hypot(dx, dy) > 4) g.movido = true;
    if (g.movido) setPos(limitar(g.ox + dx / ZOOM_NIVEL, g.oy + dy / ZOOM_NIVEL));
  };
  const alSoltar = (e) => {
    const g = gesto.current;
    gesto.current = null;
    setArrastrando(false);
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    if (!g || g.movido || e.type === "pointercancel") return;
    // Toque simple sin movimiento: dos seguidos en menos de 300 ms = doble clic / doble toque
    const ahora = Date.now();
    if (ahora - ultimoToque.current < 300) {
      ultimoToque.current = 0;
      alternarZoom();
    } else {
      ultimoToque.current = ahora;
    }
  };

  // Evita que los botones inicien un arrastre en la imagen
  const detener = (e) => e.stopPropagation();

  return (
    <div className="flex flex-col bg-white">
      <div
        ref={caja}
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        className={`relative ${alto} w-full select-none overflow-hidden ${n === 0 ? "" : zoom ? (arrastrando ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"}`}
        style={{ touchAction: zoom ? "none" : "pan-y" }}
      >
        <div
          className="absolute inset-0"
          style={{
            transform: zoom ? `scale(${ZOOM_NIVEL}) translate(${pos.x}px, ${pos.y}px)` : "none",
            willChange: zoom ? "transform" : "auto",
            transition: arrastrando ? "none" : "transform 200ms ease-out",
          }}
        >
          {n === 0 ? (
            <FotoVacia nombre={p.nombre} className="absolute inset-0 text-sm" />
          ) : (
            validas.map((u, k) => (
              <img
                key={u}
                src={u}
                alt={k === activa ? p.nombre : ""}
                draggable={false}
                onError={() => setRotas((r) => ({ ...r, [u]: true }))}
                className={`absolute inset-0 h-full w-full bg-white object-contain transition-opacity duration-500 ${k === activa ? "opacity-100" : "pointer-events-none opacity-0"}`}
              />
            ))
          )}
        </div>
        {n > 0 && (
          <button
            type="button"
            aria-label={zoom ? "Quitar zoom" : "Acercar imagen"}
            aria-pressed={zoom}
            onPointerDown={detener}
            onClick={alternarZoom}
            className="absolute left-2 top-2 z-10 rounded-full bg-white/90 p-2 text-slate-700 shadow transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <IconoLupa mas={!zoom} />
          </button>
        )}
        {n > 1 && (
          <>
            <button aria-label="Foto anterior" onPointerDown={detener} onClick={() => ir(-1)} className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow transition hover:bg-amber-400"><ChevronLeft size={20} /></button>
            <button aria-label="Foto siguiente" onPointerDown={detener} onClick={() => ir(1)} className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow transition hover:bg-amber-400"><ChevronRight size={20} /></button>
            <span className="pointer-events-none absolute bottom-2 right-2 z-10 rounded-full bg-slate-900/70 px-2 py-0.5 text-xs font-semibold text-white">{activa + 1}/{n}</span>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="flex gap-2 overflow-x-auto border-t border-slate-100 p-2">
          {validas.map((u, k) => (
            <button
              key={u}
              aria-label={`Ver foto ${k + 1}`}
              onClick={() => setI(k)}
              className={`h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg border-2 bg-white transition ${k === activa ? "border-slate-900" : "border-transparent opacity-60 hover:opacity-100"}`}
            >
              <img src={u} alt="" className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Selector de cantidad. También lo usa el carrito.
export function Cantidad({ valor, cambiar, max }) {
  return (
    <div className="inline-flex items-center rounded-full border border-slate-300">
      <button className="p-2 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Disminuir" disabled={valor <= 1} onClick={() => cambiar(Math.max(1, valor - 1))}><Minus size={16} /></button>
      <span className="w-8 text-center font-semibold">{valor}</span>
      <button className="p-2 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Aumentar" disabled={valor >= max} onClick={() => cambiar(Math.min(max, valor + 1))}><Plus size={16} /></button>
    </div>
  );
}

// Modal genérico. También lo usa App para las políticas.
export function Modal({ cerrar, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" style={{ background: "rgba(15,23,42,.6)" }} onClick={cerrar}>
      <div role="dialog" aria-modal="true" className="relative w-full max-w-2xl overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl" style={{ maxHeight: "92vh" }} onClick={(e) => e.stopPropagation()}>
        <button className="absolute right-3 top-3 z-20 rounded-full bg-white p-2 shadow" aria-label="Cerrar" onClick={cerrar}><X size={20} /></button>
        {children}
      </div>
    </div>
  );
}

export default function VistaRapida({ p, enCarrito, agregar, cerrar }) {
  const [n, setN] = useState(1);
  const info = infoStock(p, enCarrito);
  const cant = Math.min(Math.max(1, n), Math.max(1, info.disp));
  return (
    <Modal cerrar={cerrar}>
      <div className="grid sm:grid-cols-2">
        <Galeria p={p} />
        <div className="space-y-3 p-6">
          <p className="text-sm font-semibold text-blue-700">{p.categoria}</p>
          <h3 className="text-2xl font-bold">{p.nombre}</h3>
          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${info.clase}`}>
            {info.disp > 5 ? `Disponible (${info.disp})` : info.texto}
          </span>
          <p className="text-slate-600">{p.desc}</p>
          <p className="text-3xl font-bold">{mxn(p.precio)} {p.antes && <s className="text-base font-normal text-slate-400">{mxn(p.antes)}</s>}</p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {!info.agotado && <Cantidad valor={cant} cambiar={setN} max={info.disp} />}
            <button className={btn} disabled={info.agotado} onClick={() => { agregar(p, cant); cerrar(); }}>{info.agotado ? "Agotado" : "Agregar al carrito"}</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
