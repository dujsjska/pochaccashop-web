import { useState, useEffect, useRef } from "react";
import { X, Plus, Minus, Trash2, CheckCircle2, Truck, CreditCard, PackageCheck, RefreshCw, BadgePercent, ChevronLeft, ChevronRight, Copy, MessageCircle, Landmark, Clock, XCircle, ShoppingBag } from "lucide-react";
import PromocionesSection, { pasaPromo, nombrePromo } from "./PromocionesSection";
import { supabase, urlImagen } from "./lib/supabase";
import { AuthProvider, useAuth } from "./context/AuthContext";
import CuentaModal from "./components/CuentaModal";
import HeaderBar from "./components/HeaderBar";
import { Destello, Corazon, Huellita, FotoVacia } from "./components/Kawaii";

// Cambia aquí las reglas de envío (deben coincidir con api/crear-pedido.js y api/crear-pago.js)
const ENVIO_GRATIS = 1500;
const COSTO_ENVIO = 99;

const CLAVE_CARRITO = "surtido-carrito";
const CLAVE_PEDIDOS = "pochacca-pedidos";

// LLENA TUS DATOS REALES (lo que quede vacío no se muestra)
const CONTACTO = {
  whatsapp: "", // con lada de país, ej. 521XXXXXXXXXX
  correo: "",
  mercadoLibre: "", // enlace a tu tienda POCHACCA2013
};

// DATOS PARA TRANSFERENCIA SPEI: reemplaza los placeholders por los reales
const DATOS_SPEI = {
  banco: "NOMBRE DEL BANCO",
  titular: "NOMBRE DEL TITULAR",
  clabe: "000000000000000000", // 18 dígitos
};

const POLITICAS = {
  Envíos: "Enviamos a todo México. El envío es gratis en compras desde $1,500 MXN; en compras menores cuesta $99 MXN.",
  "Cambios y devoluciones": "Si tienes un problema con tu pedido, contáctanos con tu folio y te atenderemos directamente.",
  Privacidad: "Usamos tu nombre y teléfono únicamente para gestionar tu pedido y contactarte. Si pagas con Mercado Pago, tu correo se comparte con Mercado Pago para procesar el pago. Tu carrito y tus folios también se guardan en este navegador.",
};

const METODOS_PAGO = [
  ["spei", Landmark, "Transferencia SPEI (0% comisión)", "Pagas desde tu banca en línea"],
  ["mp", CreditCard, "Tarjeta / OXXO (Mercado Pago)", "Crédito, débito o efectivo en OXXO"],
];

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Nivel de zoom de la lupa en la vista ampliada (entre 1.8x y 2.5x)
const ZOOM_NIVEL = 2.2;

const leer = (clave, defecto) => {
  try { return JSON.parse(localStorage.getItem(clave)) ?? defecto; } catch { return defecto; }
};
const guardar = (clave, valor) => {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch {}
};

const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
// Acepta "189", "$1,299" o "1299.50"
const numero = (v) => Number(String(v ?? "").replace(/[$,\s]/g, "")) || 0;

// Junta las imágenes del producto (columna imagenes text[]), sin vacíos ni repetidas.
// Acepta URLs completas o nombres de archivo dentro del bucket "productos".
function leerImagenes(valor) {
  const lista = Array.isArray(valor) ? valor : [];
  return [...new Set(lista.map((v) => urlImagen(v)).filter(Boolean))];
}

// Convierte una fila de Supabase al formato que usan tarjetas, galería, carrito y PromocionesSection
function filaAProducto(f, orden = 0) {
  const precio = numero(f.precio);
  const antes = numero(f.precio_anterior);
  const imagenes = leerImagenes(f.imagenes);
  const cat = Array.isArray(f.categorias) ? f.categorias[0] : f.categorias;
  return {
    id: f.id, // uuid (texto)
    orden, // posición original (created_at), reemplaza el orden por id numérico
    sku: f.sku || "",
    nombre: (f.nombre || "").trim(),
    categoria: (cat?.nombre || "").trim() || "Otros",
    categoriaSlug: cat?.slug || "otros",
    precio,
    antes: antes > precio ? antes : null,
    desc: (f.descripcion || "").trim(),
    imagenes,
    imagen: imagenes[0] || "",
    foto: imagenes[0] || "",
    stock: Math.max(0, Math.floor(numero(f.stock))),
    promos: Array.isArray(f.promos) ? f.promos.map((x) => String(x).trim()).filter(Boolean) : [],
  };
}

function leerCarrito() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_CARRITO));
    return guardado && typeof guardado === "object" ? guardado : {};
  } catch { return {}; }
}

const normal = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const btn = "rounded-xl bg-amber-400 text-slate-900 font-bold px-5 py-3 transition hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed";
const btnWA = "rounded-xl bg-green-600 text-white font-bold px-5 py-3 transition hover:bg-green-700 focus:outline-none focus:ring-4 focus:ring-green-300";

// Unidades de un producto que ya están en el carrito (nunca negativas ni mayores al stock)
const cantidadEnCarrito = (carrito, p) => Math.min(p.stock, Math.max(0, Math.floor(Number(carrito[p.id]) || 0)));

// Stock disponible = stock total - lo que ya está en el carrito. Devuelve etiqueta y estado del botón.
function infoStock(p, enCarrito) {
  const disp = Math.max(0, p.stock - enCarrito);
  if (disp === 0) return { disp, agotado: true, texto: "Agotado", clase: "bg-slate-200 text-slate-600", punto: "bg-slate-400" };
  if (disp > 5) return { disp, agotado: false, texto: "Disponible", clase: "bg-lime-100 text-lime-800", punto: "bg-lime-600" };
  const texto = disp === 1 ? "Última pieza" : enCarrito === 0 ? `Últimas ${disp} piezas` : `Quedan ${disp}`;
  return { disp, agotado: false, texto, clase: "bg-amber-100 text-amber-800", punto: "bg-amber-500" };
}

function Foto({ p, className, mostrarNombre = true, compacta = false }) {
  const [error, setError] = useState(false);
  if (error || !p.foto) return <FotoVacia nombre={p.nombre} mostrarNombre={mostrarNombre} compacta={compacta} className={className} />;
  return <img src={p.foto} alt={p.nombre} loading="lazy" onError={() => setError(true)} className={`${className} object-contain bg-white`} />;
}

// Insignia de existencias: punto de color + texto (misma forma en todas las tarjetas)
function InsigniaStock({ info }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold leading-5 ${info.clase}`}>
      <i className={`h-1.5 w-1.5 rounded-full ${info.punto}`} aria-hidden="true" />
      {info.texto}
    </span>
  );
}

function ImagenTarjeta({ p, abrir, agotado }) {
  const [rotas, setRotas] = useState({});
  const [i, setI] = useState(0);
  const validas = (p.imagenes || []).filter((u) => !rotas[u]);
  const multi = validas.length > 1;
  const activa = Math.min(i, Math.max(0, validas.length - 1));

  return (
    <button
      onClick={abrir}
      onPointerEnter={(e) => { if (e.pointerType === "mouse" && multi) setI(1); }}
      onPointerLeave={() => setI(0)}
      aria-label={`Ver detalle de ${p.nombre}`}
      className="relative block overflow-hidden bg-white focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-sky-300/60"
    >
      <div className={`relative aspect-square w-full transition duration-500 group-hover:scale-105 ${agotado ? "grayscale opacity-60" : ""}`}>
        {validas.length === 0 ? (
          <FotoVacia nombre={p.nombre} className="absolute inset-0" />
        ) : (
          validas.slice(0, 2).map((u, k) => (
            <img
              key={u}
              src={u}
              alt={k === 0 ? p.nombre : ""}
              loading="lazy"
              onError={() => setRotas((r) => ({ ...r, [u]: true }))}
              className={`absolute inset-0 h-full w-full bg-white object-contain transition-opacity duration-300 ${k === activa ? "opacity-100" : "opacity-0"}`}
            />
          ))
        )}
      </div>
      {p.antes && (
        <span
          className="absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[0.7rem] font-extrabold leading-5 text-[#0B1B4A] shadow-sm"
          style={{ background: "radial-gradient(circle at 35% 30%, #FFF3B0 0%, #FDE68A 55%, #FACC15 100%)" }}
        >
          -{Math.round((1 - p.precio / p.antes) * 100)}%
        </span>
      )}
      {agotado && <span className="absolute right-2 top-2 rounded-full bg-[#0B1B4A] px-2.5 py-0.5 text-[0.7rem] font-bold leading-5 text-white shadow-sm">Agotado</span>}
      {multi && (
        <span className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-slate-900/35 px-1.5 py-1 backdrop-blur-sm">
          {validas.slice(0, 5).map((_, k) => <i key={k} className={`h-1.5 rounded-full transition-all ${k === activa ? "w-3.5 bg-amber-300" : "w-1.5 bg-white/80"}`} />)}
        </span>
      )}
    </button>
  );
}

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

function Galeria({ p }) {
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
        className={`relative h-64 w-full select-none overflow-hidden sm:h-80 ${n === 0 ? "" : zoom ? (arrastrando ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"}`}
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

function Cantidad({ valor, cambiar, max }) {
  return (
    <div className="inline-flex items-center rounded-full border border-slate-300">
      <button className="p-2 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Disminuir" disabled={valor <= 1} onClick={() => cambiar(Math.max(1, valor - 1))}><Minus size={16} /></button>
      <span className="w-8 text-center font-semibold">{valor}</span>
      <button className="p-2 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Aumentar" disabled={valor >= max} onClick={() => cambiar(Math.min(max, valor + 1))}><Plus size={16} /></button>
    </div>
  );
}

function Modal({ cerrar, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" style={{ background: "rgba(15,23,42,.6)" }} onClick={cerrar}>
      <div role="dialog" aria-modal="true" className="relative w-full max-w-2xl overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl" style={{ maxHeight: "92vh" }} onClick={(e) => e.stopPropagation()}>
        <button className="absolute right-3 top-3 z-20 rounded-full bg-white p-2 shadow" aria-label="Cerrar" onClick={cerrar}><X size={20} /></button>
        {children}
      </div>
    </div>
  );
}

function VistaRapida({ p, enCarrito, agregar, cerrar }) {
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

const campo = "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600";

// Aviso que se muestra al volver de Mercado Pago (?pago=exito|pendiente|fallo&folio=PS-XXXXX)
const AVISOS_PAGO = {
  exito: {
    Icono: CheckCircle2,
    clase: "border-green-300 bg-green-50 text-green-900",
    icono: "text-green-600",
    titulo: "¡Gracias por tu compra!",
    texto: (f) => `Recibimos tu pago${f ? ` del pedido ${f}` : ""}. Lo estamos confirmando y te contactaremos para coordinar tu envío.`,
  },
  pendiente: {
    Icono: Clock,
    clase: "border-amber-300 bg-amber-50 text-amber-900",
    icono: "text-amber-600",
    titulo: "Tu pago está pendiente",
    texto: (f) => `Tu pedido${f ? ` ${f}` : ""} se confirmará cuando se acredite el pago. Si elegiste OXXO, págalo en tienda con tu ficha; puede tardar unas horas en reflejarse.`,
  },
  fallo: {
    Icono: XCircle,
    clase: "border-red-300 bg-red-50 text-red-900",
    icono: "text-red-600",
    titulo: "No se pudo completar tu pago",
    texto: (f) => `No se realizó ningún cargo${f ? ` al pedido ${f}` : ""}. Tu carrito sigue guardado: puedes intentarlo de nuevo o elegir Transferencia SPEI.`,
  },
};

function AvisoPago({ aviso, cerrar }) {
  const a = AVISOS_PAGO[aviso.tipo];
  const { Icono } = a;
  return (
    <section className="mx-auto max-w-7xl px-4 pt-4">
      <div role="status" className={`flex items-start gap-3 rounded-2xl border p-4 ${a.clase}`}>
        <Icono size={24} className={`mt-0.5 flex-shrink-0 ${a.icono}`} />
        <div className="flex-1 text-sm">
          <p className="font-extrabold">{a.titulo}</p>
          <p className="mt-0.5">{a.texto(aviso.folio)}</p>
        </div>
        <button aria-label="Cerrar aviso" onClick={cerrar} className="rounded-full p-1 hover:bg-black/5"><X size={18} /></button>
      </div>
    </section>
  );
}

// Pantalla que se muestra dentro del carrito cuando el pedido ya quedó registrado (SPEI)
function PedidoConfirmado({ pedido, seguir, avisar }) {
  const copiarClabe = async () => {
    try {
      await navigator.clipboard.writeText(DATOS_SPEI.clabe);
      avisar("CLABE copiada");
    } catch {
      avisar("No se pudo copiar. Selecciona la CLABE manualmente");
    }
  };

  const mensaje = `Hola, soy ${pedido.nombre}. Te envío el comprobante de mi transferencia SPEI del pedido ${pedido.folio} por ${mxn(pedido.total)}.\nMi dirección de envío es: `;
  const whatsapp = String(CONTACTO.whatsapp || "").replace(/\D/g, "");
  const enlaceWA = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(mensaje)}` : "";

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
        <CheckCircle2 size={48} className="mx-auto text-green-600" />
        <h3 className="mt-2 text-xl font-extrabold">Pedido registrado</h3>
        <p className="mt-1 text-sm text-slate-600">Gracias, {pedido.nombre}. Tu pedido se confirma cuando recibamos tu pago.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-left">
          <div className="rounded-xl bg-slate-100 p-3">
            <p className="text-xs text-slate-500">Folio</p>
            <p className="text-lg font-extrabold">{pedido.folio}</p>
          </div>
          <div className="rounded-xl bg-slate-100 p-3">
            <p className="text-xs text-slate-500">Total a pagar</p>
            <p className="text-lg font-extrabold">{mxn(pedido.total)}</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm">
        <h4 className="mb-2 font-extrabold text-blue-900">Datos para Transferencia SPEI</h4>
        <dl className="space-y-2">
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Banco</dt><dd className="text-right font-semibold">{DATOS_SPEI.banco}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Titular</dt><dd className="text-right font-semibold">{DATOS_SPEI.titular}</dd></div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-600">CLABE</dt>
            <dd className="flex items-center gap-2 font-semibold">
              <span className="break-all text-right">{DATOS_SPEI.clabe}</span>
              <button onClick={copiarClabe} aria-label="Copiar CLABE" className="rounded-full bg-white p-2 shadow-sm transition hover:bg-amber-400"><Copy size={16} /></button>
            </dd>
          </div>
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Concepto o referencia</dt><dd className="text-right font-semibold">{pedido.folio}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Monto exacto</dt><dd className="text-right font-semibold">{mxn(pedido.total)}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-slate-600">Escribe tu folio como concepto o referencia para identificar tu pago.</p>
      </div>

      {enlaceWA ? (
        <a href={enlaceWA} target="_blank" rel="noreferrer" className={`${btnWA} flex w-full items-center justify-center gap-2`}>
          <MessageCircle size={20} />Enviar comprobante por WhatsApp
        </a>
      ) : (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Envíanos tu comprobante indicando tu folio <b>{pedido.folio}</b> por los medios de contacto de la tienda.</p>
      )}

      <button className="w-full rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold transition hover:border-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-300" onClick={seguir}>Seguir comprando</button>
    </div>
  );
}

function DatosContacto() {
  const enlaces = [
    CONTACTO.whatsapp && ["WhatsApp", `https://wa.me/${CONTACTO.whatsapp}`],
    CONTACTO.correo && [CONTACTO.correo, `mailto:${CONTACTO.correo}`],
    CONTACTO.mercadoLibre && ["Tienda en Mercado Libre", CONTACTO.mercadoLibre],
  ].filter(Boolean);
  if (!enlaces.length) return <p>Encuéntranos en Mercado Libre como <b>POCHACCA2013</b>.</p>;
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {enlaces.map(([texto, url]) => <a key={url} href={url} target="_blank" rel="noreferrer" className="font-semibold underline">{texto}</a>)}
    </div>
  );
}

// Cantidad de columnas que deja la última fila lo más llena posible (evita una tarjeta huérfana)
function columnasBalanceadas(n, max) {
  if (n <= max) return Math.max(1, n);
  let mejor = max;
  let mejorPuntaje = -1;
  for (let c = max; c >= Math.max(2, Math.ceil(max / 2)); c--) {
    const puntaje = n % c === 0 ? 2 : (n % c) / c;
    if (puntaje > mejorPuntaje) { mejor = c; mejorPuntaje = puntaje; }
  }
  return mejor;
}

// Píldoras de categoría: cápsula clara, sin barra gris; flechas discretas y bordes difuminados al haber más opciones
function FiltroCategorias({ categorias, activa, elegir }) {
  const riel = useRef(null);
  const [borde, setBorde] = useState({ izq: false, der: false });

  const medir = () => {
    const el = riel.current;
    if (!el) return;
    const izq = el.scrollLeft > 4;
    const der = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setBorde((b) => (b.izq === izq && b.der === der ? b : { izq, der }));
  };

  useEffect(() => {
    medir();
    const el = riel.current;
    if (!el) return;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    ro?.observe(el);
    window.addEventListener("resize", medir);
    return () => { ro?.disconnect(); window.removeEventListener("resize", medir); };
  }, [categorias.length]);

  // Centra la píldora activa dentro de la barra, sin mover el scroll de la página
  useEffect(() => {
    const el = riel.current;
    const b = el?.querySelector('[aria-pressed="true"]');
    if (!el || !b) return;
    el.scrollTo({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
  }, [activa]);

  const mover = (d) => riel.current?.scrollBy({ left: d * riel.current.clientWidth * 0.7, behavior: "smooth" });
  const flecha = "absolute top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-blue-900 shadow-sm transition hover:bg-amber-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 sm:grid";

  return (
    <div className="relative mb-5">
      <div className="rounded-full border border-slate-200/80 bg-white/70 p-1.5 shadow-[0_2px_10px_-6px_rgba(11,27,74,.25)] backdrop-blur">
        <div ref={riel} onScroll={medir} role="group" aria-label="Filtrar por categoría" className="sin-barra relative flex gap-1.5 overflow-x-auto px-0.5">
          {categorias.map((c) => {
            const on = activa === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => elegir(c)}
                aria-pressed={on}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 ${
                  on ? "border-transparent text-white shadow-md" : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-blue-900"
                }`}
                style={on ? { background: "radial-gradient(120% 160% at 0% 0%, #12275f 0%, #0B1B4A 55%, #08143a 100%)", boxShadow: "0 6px 14px -6px rgba(8,20,58,.55), inset 0 1px 0 rgba(255,255,255,.12)" } : undefined}
              >
                {on && <i className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />}
                {c}
              </button>
            );
          })}
        </div>
      </div>
      {borde.izq && (
        <>
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-1.5 left-1.5 w-12 rounded-l-full bg-gradient-to-r from-white via-white/90 to-transparent" />
          <button type="button" aria-label="Ver categorías anteriores" onClick={() => mover(-1)} className={`${flecha} left-2`}><ChevronLeft size={18} /></button>
        </>
      )}
      {borde.der && (
        <>
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-1.5 right-1.5 w-12 rounded-r-full bg-gradient-to-l from-white via-white/90 to-transparent" />
          <button type="button" aria-label="Ver más categorías" onClick={() => mover(1)} className={`${flecha} right-2`}><ChevronRight size={18} /></button>
        </>
      )}
    </div>
  );
}

function Tienda() {
  const { user, perfil, getToken } = useAuth();
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("Todos");
  const [orden, setOrden] = useState("destacados");
  const [carrito, setCarrito] = useState(leerCarrito); // { idProducto: cantidad }
  const [productos, setProductos] = useState([]);
  const [estado, setEstado] = useState("cargando"); // cargando | listo | error
  const [intento, setIntento] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState(null);
  const [toast, setToast] = useState("");
  const catalogo = useRef(null);
  const contacto = useRef(null);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const [politica, setPolitica] = useState(null);
  const [promo, setPromo] = useState(null);

  // Pedido (formulario dentro del carrito)
  const [metodoPago, setMetodoPago] = useState("spei"); // spei | mp
  const [cliente, setCliente] = useState({ nombre: "", telefono: "", correo: "" });
  const [enviando, setEnviando] = useState(false);
  const [errorPedido, setErrorPedido] = useState("");
  const [pedidoCreado, setPedidoCreado] = useState(null); // { folio, total, nombre } (solo SPEI)
  const [avisoPago, setAvisoPago] = useState(null); // { tipo: exito|pendiente|fallo, folio } al volver de Mercado Pago

  // Con sesión iniciada, autocompleta nombre, teléfono y correo sin pisar lo que ya escribió la persona
  useEffect(() => {
    if (!user) return;
    setCliente((c) => ({
      nombre: c.nombre || perfil?.nombre || "",
      telefono: c.telefono || String(perfil?.telefono ?? "").replace(/\D/g, "").slice(0, 10),
      correo: c.correo || user.email || "",
    }));
  }, [user?.id, perfil?.nombre, perfil?.telefono]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!supabase) { setEstado("error"); return; }
    const control = new AbortController();
    setEstado("cargando");
    (async () => {
      try {
        const { data, error } = await supabase
          .from("productos")
          .select("id, sku, nombre, precio, precio_anterior, stock, descripcion, imagenes, promos, created_at, categorias(nombre, slug)")
          .eq("activo", true)
          .order("created_at", { ascending: true })
          .abortSignal(control.signal);
        if (error) throw error;
        setProductos((data ?? []).map(filaAProducto).filter((p) => p.id && p.nombre && p.precio > 0));
        setEstado("listo");
      } catch (e) {
        if (!control.signal.aborted) setEstado("error");
      }
    })();
    return () => control.abort();
  }, [intento]);

  // Al volver de Mercado Pago: lee ?pago=...&folio=..., muestra el aviso y, si fue exitoso, vacía el carrito
  useEffect(() => {
    let params;
    try { params = new URLSearchParams(window.location.search); } catch { return; }
    const pago = params.get("pago");
    if (!["exito", "pendiente", "fallo"].includes(pago)) return;
    const folio = (params.get("folio") || "").toUpperCase();
    setAvisoPago({ tipo: pago, folio: /^PS-[A-Z0-9]{5}$/.test(folio) ? folio : "" });
    if (pago === "exito") {
      setCarrito({});
      setPedidoCreado(null);
    }
    // Limpia la URL para que al recargar no se repita el aviso
    params.delete("pago");
    params.delete("folio");
    const resto = params.toString();
    try { window.history.replaceState(null, "", window.location.pathname + (resto ? `?${resto}` : "") + window.location.hash); } catch {}
    window.scrollTo({ top: 0 });
  }, []);

  // Si el cliente regresa con "Atrás" desde Mercado Pago, la página puede restaurarse con el botón bloqueado
  useEffect(() => {
    const restaurada = (e) => { if (e.persisted) setEnviando(false); };
    window.addEventListener("pageshow", restaurada);
    return () => window.removeEventListener("pageshow", restaurada);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito)); } catch {}
  }, [carrito]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") { setVista(null); setAbierto(false); setCuentaAbierta(false); setPolitica(null); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  useEffect(() => {
    document.body.style.overflow = abierto || vista || cuentaAbierta || politica ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [abierto, vista, cuentaAbierta, politica]);

  const agregar = (p, n = 1) => {
    const disp = p.stock - cantidadEnCarrito(carrito, p);
    if (disp <= 0) return setToast(`No hay más existencias de ${p.nombre}`);
    const cantidad = Math.max(1, Math.min(Math.floor(n) || 1, disp));
    setPedidoCreado(null); // empieza una compra nueva: ya no se muestra la confirmación anterior
    setCarrito((c) => {
      const actual = cantidadEnCarrito(c, p);
      return { ...c, [p.id]: Math.min(p.stock, actual + cantidad) };
    });
    setToast(cantidad < n ? `Solo quedaban ${cantidad}: se agregaron ${cantidad} de ${p.nombre}` : `Agregado: ${p.nombre}`);
  };
  const quitar = (id) => setCarrito((c) => { const copia = { ...c }; delete copia[id]; return copia; });

  const categorias = ["Todos", ...new Set(productos.map((p) => p.categoria))];
  const terminos = normal(busqueda).split(/\s+/).filter(Boolean);
  const visibles = productos
    .filter((p) => {
      if (categoria !== "Todos" && p.categoria !== categoria) return false;
      if (promo && !pasaPromo(promo, p)) return false;
      if (!terminos.length) return true;
      const texto = normal(`${p.nombre} ${p.desc} ${p.sku} ${p.categoria}`);
      return terminos.every((t) => texto.includes(t));
    })
    .sort((a, b) => (orden === "menor" ? a.precio - b.precio : orden === "mayor" ? b.precio - a.precio : a.orden - b.orden));

  const items = productos.filter((p) => cantidadEnCarrito(carrito, p) > 0).map((p) => ({ ...p, cantidad: cantidadEnCarrito(carrito, p) }));
  const piezas = items.reduce((s, p) => s + p.cantidad, 0);
  const subtotal = items.reduce((s, p) => s + p.precio * p.cantidad, 0);
  const envio = subtotal === 0 || subtotal >= ENVIO_GRATIS ? 0 : COSTO_ENVIO;
  const total = subtotal + envio;
  const confirmacion = pedidoCreado && items.length === 0;
  const esMP = metodoPago === "mp";
  const irCatalogo = () => catalogo.current?.scrollIntoView({ behavior: "smooth" });

  // Envía el pedido al servidor. El servidor ignora precios del cliente y calcula el total real.
  // SPEI → /api/crear-pedido (muestra los datos de transferencia)
  // Tarjeta / OXXO → /api/crear-pago (redirige al checkout de Mercado Pago)
  const confirmarPedido = async () => {
    if (enviando) return;
    const nombre = cliente.nombre.replace(/\s+/g, " ").trim();
    const telefono = cliente.telefono.replace(/\D/g, "");
    const correo = cliente.correo.trim();
    if (nombre.length < 3) return setErrorPedido("Escribe tu nombre completo.");
    if (telefono.length !== 10) return setErrorPedido("El teléfono debe tener 10 dígitos.");
    if (esMP && !CORREO_VALIDO.test(correo)) return setErrorPedido("Escribe un correo válido para tu pago con Mercado Pago.");

    setEnviando(true);
    setErrorPedido("");
    let redirigiendo = false;
    try {
      const token = await getToken(); // null si compra como invitado
      const resp = await fetch(esMP ? "/api/crear-pago" : "/api/crear-pedido", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          cliente_nombre: nombre,
          cliente_telefono: telefono,
          ...(esMP ? { cliente_correo: correo } : { metodo_pago: "spei" }),
          items: items.map((p) => ({ producto_id: p.id, cantidad: p.cantidad })),
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        if (resp.status === 409) setIntento((i) => i + 1); // el inventario cambió: recarga existencias
        throw new Error(data?.error || "No se pudo registrar tu pedido. Inténtalo de nuevo.");
      }

      if (esMP) {
        if (typeof data.checkout_url !== "string" || !/^https:\/\//i.test(data.checkout_url)) {
          throw new Error("No pudimos abrir Mercado Pago. Inténtalo de nuevo.");
        }
        // El carrito se conserva: se vacía al volver con ?pago=exito
        redirigiendo = true;
        window.location.assign(data.checkout_url);
        return;
      }

      const totalServidor = Number(data.total);
      guardar(CLAVE_PEDIDOS, [...leer(CLAVE_PEDIDOS, []), { folio: data.folio, total: totalServidor, fecha: new Date().toLocaleDateString("es-MX") }]);
      setPedidoCreado({ folio: data.folio, total: totalServidor, nombre });
      setCarrito({});
    } catch (e) {
      setErrorPedido(e instanceof TypeError ? "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo." : e.message);
    } finally {
      if (!redirigiendo) setEnviando(false); // al redirigir, el botón queda bloqueado para evitar pedidos dobles
    }
  };

  const elegirCategoria = (c) => { setBusqueda(""); setCategoria(c); irCatalogo(); };
  const elegirPromo = (id) => {
    setBusqueda(""); setCategoria("Todos");
    setPromo(promo === id ? null : id);
    if (promo !== id) irCatalogo();
  };
  // Al buscar se quita el filtro de categoría/promo (si no, los resultados quedan vacíos en silencio)
  // y se baja al catálogo la primera vez que se empieza a escribir.
  const cambiarBusqueda = (v) => {
    if (v.trim()) { setCategoria("Todos"); setPromo(null); }
    if (!busqueda.trim() && v.trim()) irCatalogo();
    setBusqueda(v);
  };
  const buscar = () => { if (busqueda.trim()) { setCategoria("Todos"); setPromo(null); } irCatalogo(); };
  const irInicio = () => window.scrollTo({ top: 0, behavior: "smooth" });
  const irContacto = () => contacto.current?.scrollIntoView({ behavior: "smooth" });
  const menu = [["Inicio", irInicio], ["Productos", irCatalogo], ["Contacto", irContacto]];
  const destacadas = categorias.slice(1).map((c) => ({ c, p: productos.find((x) => x.categoria === c && x.foto) || productos.find((x) => x.categoria === c) }));

  return (
    <div className="min-h-screen text-slate-900" style={{ background: "#F8FAFC", fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');`}</style>

      <div className="bg-slate-900 px-3 py-2 text-center text-xs font-medium text-white">
        Envíos a todo México • <span className="text-amber-300">+10,000 ventas nos respaldan</span> • Compra 100% segura
      </div>

      <HeaderBar
        user={user}
        perfil={perfil}
        piezas={piezas}
        busqueda={busqueda}
        setBusqueda={cambiarBusqueda}
        onBuscar={buscar}
        onCuenta={() => setCuentaAbierta(true)}
        onCarrito={() => setAbierto(true)}
        onInicio={irInicio}
        menu={menu}
      />

      {avisoPago && <AvisoPago aviso={avisoPago} cerrar={() => setAvisoPago(null)} />}

      <section className="mx-auto max-w-7xl px-4 pt-4">
        <div className="flex flex-col justify-between gap-4 rounded-2xl bg-blue-800 p-5 text-white md:flex-row md:items-center md:px-8">
          <div>
            <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-slate-900">MercadoLíder Gold • +10,000 ventas</span>
            <h1 className="mt-2 text-2xl font-extrabold md:text-4xl">PochaccaShop: todo lo útil en un lugar</h1>
            <p className="mt-1 text-sm text-blue-100">Con la trayectoria de POCHACCA2013, MercadoLíder Gold.</p>
          </div>
          <div className="flex flex-col gap-2 md:items-end">
            <button onClick={irCatalogo} className={btn}>Ver productos</button>
            <p className="flex items-center gap-2 text-xs text-blue-100"><Truck size={16} />Envío gratis desde {mxn(ENVIO_GRATIS)}</p>
          </div>
        </div>
      </section>

      <PromocionesSection productos={productos} activa={promo} onElegir={elegirPromo} subtotal={subtotal} envioGratis={ENVIO_GRATIS} />

      {destacadas.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-10">
          <h2 className="pocha-marca mb-5 text-center text-2xl font-extrabold text-[#0B1B4A]">
            <span className="relative inline-block px-7">
              Compra por categoría
              <Destello size={12} color="#93C5FD" className="pocha-brillo absolute left-0 top-0" />
              <Destello size={10} color="#FDE68A" className="pocha-brillo absolute bottom-0 right-1" />
            </span>
          </h2>
          <div
            className="cat-grid"
            style={{
              "--c-base": columnasBalanceadas(destacadas.length, 2),
              "--c-sm": columnasBalanceadas(destacadas.length, 3),
              "--c-lg": columnasBalanceadas(destacadas.length, 5),
            }}
          >
            {destacadas.map(({ c, p }) => (
              <button
                key={c}
                onClick={() => elegirCategoria(c)}
                className="group relative rounded-[26px] text-center focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60"
              >
                <div className="relative overflow-hidden rounded-[26px] border border-slate-200/80 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,.04),0_8px_18px_-12px_rgba(30,64,175,.22)] transition duration-300 group-hover:-translate-y-1 group-hover:border-sky-200 group-hover:shadow-[0_16px_30px_-14px_rgba(11,27,74,.35)]">
                  <div className="overflow-hidden rounded-[19px] bg-slate-50">
                    <Foto key={p.foto} p={p} mostrarNombre={false} className="aspect-square w-full transition duration-500 group-hover:scale-105" />
                  </div>
                  <span className="mb-1 mt-2.5 flex items-center justify-center gap-1 px-1 text-sm font-extrabold text-[#0B1B4A] transition group-hover:text-blue-800 sm:text-base">
                    <span className="truncate">{c}</span>
                    <ChevronRight size={16} aria-hidden="true" className="shrink-0 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                  </span>
                  <Destello size={10} color="#FDE68A" className="pocha-brillo absolute right-3.5 top-3.5 opacity-0 transition group-hover:opacity-100" />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <main ref={catalogo} className="mx-auto max-w-7xl scroll-mt-44 px-4 py-8 sm:scroll-mt-32">
        <FiltroCategorias categorias={categorias} activa={categoria} elegir={setCategoria} />
        {promo && (
          <div className="relative mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden rounded-[28px] border border-amber-300/70 bg-gradient-to-r from-amber-50 via-white to-amber-50 px-3 py-2.5 shadow-[0_6px_18px_-10px_rgba(217,119,6,.45)] sm:rounded-full sm:px-4">
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#0B1B4A]"
              style={{ background: "radial-gradient(circle at 35% 30%, #FFF3B0 0%, #FDE68A 55%, #FACC15 100%)", boxShadow: "0 2px 8px rgba(250,204,21,.45), inset 0 -2px 4px rgba(217,119,6,.25)" }}
              aria-hidden="true"
            >
              <BadgePercent size={18} />
            </span>
            <p className="min-w-0 flex-1 text-sm leading-tight text-slate-700">
              <span className="block text-[0.7rem] font-bold uppercase tracking-wider text-amber-700">Promoción:</span>
              <b className="font-extrabold text-[#0B1B4A]">{nombrePromo(promo)}</b>
              <span className="text-slate-500"> · {visibles.length} {visibles.length === 1 ? "producto" : "productos"}</span>
            </p>
            <button
              onClick={() => setPromo(null)}
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-blue-900/15 bg-white px-3 py-1.5 text-xs font-bold text-blue-900 transition hover:border-blue-800 hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/60"
            >
              <X size={14} />Quitar filtro
            </button>
            <Destello size={10} color="#FDE68A" className="pocha-brillo absolute right-24 top-1.5 hidden sm:block" />
          </div>
        )}
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="pocha-marca flex flex-wrap items-center gap-x-2 text-xl font-extrabold text-[#0B1B4A]">
            {categoria === "Todos" ? "Catálogo" : categoria}
            {estado === "listo" && <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-sans text-xs font-bold text-blue-900">{visibles.length} productos</span>}
          </h2>
          <select value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Ordenar productos" className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-sky-300 focus:outline-none focus:ring-4 focus:ring-amber-300/60">
            <option value="destacados">Destacados</option>
            <option value="menor">Menor precio</option>
            <option value="mayor">Mayor precio</option>
          </select>
        </div>

        {estado === "cargando" ? (
          <p role="status" className="animate-pulse py-16 text-center font-semibold text-blue-800">Cargando productos...</p>
        ) : estado === "error" ? (
          <div role="alert" className="py-16 text-center">
            <p className="mb-4">No se pudo cargar el inventario. Revisa tu conexión e inténtalo de nuevo.</p>
            <button className={btn} onClick={() => setIntento((i) => i + 1)}>Reintentar</button>
          </div>
        ) : productos.length === 0 ? (
          <div className="py-16 text-center">
            <p className="mb-4">Por ahora no hay productos disponibles. Vuelve pronto.</p>
            <button className={btn} onClick={() => setIntento((i) => i + 1)}>Actualizar</button>
          </div>
        ) : visibles.length === 0 ? (
          <div className="py-16 text-center">
            <p className="mb-4">No hay productos con esa búsqueda en esta categoría.</p>
            <button className={btn} onClick={() => { setBusqueda(""); setCategoria("Todos"); setPromo(null); }}>Ver todos los productos</button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {visibles.map((p) => {
              const info = infoStock(p, cantidadEnCarrito(carrito, p));
              return (
              <article key={p.id} className="group relative flex flex-col overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,.04),0_8px_18px_-12px_rgba(30,64,175,.2)] transition duration-300 hover:-translate-y-1 hover:border-sky-200 hover:shadow-[0_16px_32px_-14px_rgba(11,27,74,.33)]">
                <ImagenTarjeta p={p} abrir={() => setVista(p)} agotado={info.agotado} />
                <div className="flex flex-1 flex-col border-t border-slate-100 p-3 sm:p-3.5">
                  <p className="flex items-center gap-1 text-[0.7rem] font-bold uppercase tracking-wide text-blue-700">
                    <Huellita size={11} className="shrink-0" />
                    <span className="truncate">{p.categoria}</span>
                  </p>
                  <div className="mt-1.5"><InsigniaStock info={info} /></div>
                  <button onClick={() => setVista(p)} className="mt-1.5 rounded-md text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60">
                    <h3 title={p.nombre} className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-900 transition group-hover:text-blue-900">{p.nombre}</h3>
                  </button>
                  <div className="mb-3 mt-2">
                    <s className="block h-4 text-xs leading-4 text-slate-400">{p.antes ? mxn(p.antes) : ""}</s>
                    <span className="block text-xl font-extrabold leading-7 text-[#0B1B4A] sm:text-2xl">{mxn(p.precio)}</span>
                    <p className="flex h-4 items-center gap-1 text-xs font-semibold leading-4 text-green-700">
                      {p.antes && <><Corazon size={10} />Ahorras {mxn(p.antes - p.precio)}</>}
                    </p>
                  </div>
                  <button
                    onClick={() => agregar(p)}
                    disabled={info.agotado}
                    className={`mt-auto inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-xs font-extrabold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/70 sm:text-sm ${
                      info.agotado
                        ? "cursor-not-allowed bg-slate-200 text-slate-500"
                        : "bg-gradient-to-b from-amber-300 to-amber-400 text-[#0B1B4A] shadow-[0_4px_10px_-4px_rgba(217,119,6,.6),inset_0_1px_0_rgba(255,255,255,.55)] hover:from-amber-200 hover:to-amber-300 active:translate-y-px"
                    }`}
                  >
                    {!info.agotado && <ShoppingBag size={16} aria-hidden="true" className="shrink-0" />}
                    {info.agotado ? "Agotado" : "Agregar al carrito"}
                  </button>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </main>

      <section className="mx-auto max-w-3xl px-4 py-12 text-center">
        <h2 className="text-2xl font-extrabold">Sobre PochaccaShop</h2>
        <p className="mt-3 leading-relaxed text-slate-600">PochaccaShop nace de la trayectoria de POCHACCA2013, nuestra tienda MercadoLíder Gold con más de 10,000 ventas. Esa experiencia atendiendo clientes en México es la base de nuestro compromiso: variedad de productos útiles, calidad y atención en cada pedido.</p>
      </section>

      <section className="bg-lime-100">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-center sm:grid-cols-2 lg:grid-cols-4">
          {[[Truck, "Información de envíos", "Envíos rápidos y rastreables a todo el país."],
            [CreditCard, "Información de pagos", "Múltiples métodos de pago 100% protegidos."],
            [PackageCheck, "Información de compra", "Respaldo de +10,000 ventas concretadas."],
            [RefreshCw, "Información de cambios", "Garantía y atención directa en cada pedido."]].map(([Icono, titulo, texto]) => (
            <div key={titulo}>
              <Icono size={32} className="mx-auto text-blue-800" />
              <h3 className="mt-2 font-extrabold">{titulo}</h3>
              <p className="text-sm text-slate-700">{texto}</p>
            </div>
          ))}
        </div>
      </section>

      <section ref={contacto} className="scroll-mt-44 px-4 py-10 text-center sm:scroll-mt-32">
        <h2 className="mb-2 text-2xl font-extrabold">Contacto</h2>
        <p className="mb-3 text-slate-600">¿Dudas sobre un producto o tu pedido? Con gusto te atendemos.</p>
        <DatosContacto />
      </section>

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
            {Object.keys(POLITICAS).map((t) => <button key={t} onClick={() => setPolitica(t)} className="block py-1 text-left hover:text-amber-400">{t}</button>)}
          </div>
          <div className="text-left">
            <h3 className="mb-2 font-bold text-white">Medios de contacto</h3>
            <DatosContacto />
          </div>
        </div>
        <p className="border-t border-slate-700 py-4 text-center text-xs">© {new Date().getFullYear()} PochaccaShop. Todos los derechos reservados.</p>
      </footer>

      {abierto && (
        <div className="fixed inset-0 z-40" style={{ background: "rgba(15,23,42,.6)" }} onClick={() => setAbierto(false)}>
          <aside role="dialog" aria-label="Carrito" onClick={(e) => e.stopPropagation()} className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-slate-50">
            <div className="flex items-center justify-between bg-blue-900 p-4 text-white">
              <h2 className="text-lg font-extrabold">{confirmacion ? "Pedido registrado" : `Tu carrito (${piezas})`}</h2>
              <button aria-label="Cerrar carrito" onClick={() => setAbierto(false)}><X /></button>
            </div>

            {confirmacion ? (
              <PedidoConfirmado
                pedido={pedidoCreado}
                avisar={setToast}
                seguir={() => { setPedidoCreado(null); setAbierto(false); }}
              />
            ) : (
              <>
                {items.length > 0 && (
                  <div className="border-b bg-white p-4">
                    <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Truck size={18} className="text-blue-800" />{envio ? `Te faltan ${mxn(ENVIO_GRATIS - subtotal)} para envío gratis` : "¡Ya tienes envío gratis!"}</p>
                    <div className="h-3 overflow-hidden rounded-full bg-slate-200"><div className={`h-3 rounded-full transition-all duration-500 ${envio ? "bg-amber-400" : "bg-green-500"}`} style={{ width: `${Math.min(100, (subtotal / ENVIO_GRATIS) * 100)}%` }} /></div>
                  </div>
                )}
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {items.length === 0 && (
                    <div className="py-10 text-center">
                      <p className="mb-4 text-slate-500">Tu carrito está vacío.</p>
                      <button className={btn} onClick={() => { setAbierto(false); irCatalogo(); }}>Ver catálogo</button>
                    </div>
                  )}
                  {items.map((p) => (
                    <div key={p.id} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                      <Foto p={p} compacta className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg text-xs" />
                      <div className="flex-1">
                        <p className="line-clamp-2 text-sm font-semibold">{p.nombre}</p>
                        <p className="mb-2 font-extrabold">{mxn(p.precio * p.cantidad)}</p>
                        <Cantidad valor={p.cantidad} max={p.stock} cambiar={(n) => setCarrito((c) => ({ ...c, [p.id]: Math.max(1, Math.min(p.stock, n)) }))} />
                      </div>
                      <button aria-label={`Eliminar ${p.nombre}`} onClick={() => quitar(p.id)} className="self-start p-1 text-slate-400 hover:text-red-600"><Trash2 size={18} /></button>
                    </div>
                  ))}
                </div>
                {items.length > 0 && (
                  <div className="max-h-[60vh] space-y-2 overflow-y-auto border-t bg-white p-4 text-sm">
                    <div className="flex justify-between"><span>Subtotal</span><span>{mxn(subtotal)}</span></div>
                    <div className="flex justify-between"><span>Envío</span><span>{envio ? mxn(envio) : "Gratis"}</span></div>
                    <div className="flex justify-between text-xl font-extrabold"><span>Total</span><span>{mxn(total)}</span></div>

                    <fieldset className="space-y-2 pt-1" disabled={enviando}>
                      <legend className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Método de pago</legend>
                      {METODOS_PAGO.map(([valor, Icono, titulo, subtitulo]) => (
                        <label
                          key={valor}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 transition ${metodoPago === valor ? "border-blue-800 bg-blue-50" : "border-slate-200 bg-white hover:border-blue-300"} ${enviando ? "opacity-60" : ""}`}
                        >
                          <input
                            type="radio"
                            name="metodo-pago"
                            value={valor}
                            checked={metodoPago === valor}
                            onChange={() => { setMetodoPago(valor); setErrorPedido(""); }}
                            className="h-4 w-4 accent-blue-800"
                          />
                          <Icono size={20} className="flex-shrink-0 text-blue-800" />
                          <span className="flex-1">
                            <span className="block font-bold leading-tight">{titulo}</span>
                            <span className="block text-xs text-slate-500">{subtitulo}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>

                    <div className="grid gap-2 pt-1">
                      <input
                        className={campo}
                        placeholder="Nombre completo"
                        aria-label="Nombre completo"
                        autoComplete="name"
                        value={cliente.nombre}
                        disabled={enviando}
                        onChange={(e) => { setCliente({ ...cliente, nombre: e.target.value }); setErrorPedido(""); }}
                      />
                      <input
                        className={campo}
                        placeholder="Teléfono (10 dígitos)"
                        aria-label="Teléfono"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        value={cliente.telefono}
                        disabled={enviando}
                        onChange={(e) => { setCliente({ ...cliente, telefono: e.target.value.replace(/\D/g, "").slice(0, 10) }); setErrorPedido(""); }}
                      />
                      {esMP && (
                        <input
                          className={campo}
                          placeholder="Correo electrónico"
                          aria-label="Correo electrónico"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          value={cliente.correo}
                          disabled={enviando}
                          onChange={(e) => { setCliente({ ...cliente, correo: e.target.value }); setErrorPedido(""); }}
                        />
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {esMP
                        ? "Pagas con tarjeta o en efectivo en OXXO en el sitio seguro de Mercado Pago. Al confirmar te redirigimos para completar el pago."
                        : "Pagas por Transferencia SPEI. Al confirmar te mostramos los datos para pagar."}
                    </p>
                    {errorPedido && <p role="alert" className="text-sm text-red-600">{errorPedido}</p>}
                    <button className={`${btn} w-full`} onClick={confirmarPedido} disabled={enviando} aria-busy={enviando}>
                      {enviando
                        ? (esMP ? "Redirigiendo a Mercado Pago..." : "Enviando pedido...")
                        : (esMP ? `Pagar ${mxn(total)} con Mercado Pago` : `Confirmar pedido por ${mxn(total)}`)}
                    </button>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      )}

      {cuentaAbierta && <CuentaModal cerrar={() => setCuentaAbierta(false)} />}
      {politica && (
        <Modal cerrar={() => setPolitica(null)}>
          <div className="p-8">
            <h3 className="mb-3 text-xl font-extrabold">{politica}</h3>
            <p className="text-slate-600">{POLITICAS[politica]}</p>
          </div>
        </Modal>
      )}
      {vista && <VistaRapida key={vista.id} p={vista} enCarrito={cantidadEnCarrito(carrito, vista)} agregar={agregar} cerrar={() => setVista(null)} />}

      <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 right-4 z-50 flex justify-center">
        {toast && <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"><CheckCircle2 size={18} className="text-amber-400" />{toast}</div>}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Tienda />
    </AuthProvider>
  );
}
