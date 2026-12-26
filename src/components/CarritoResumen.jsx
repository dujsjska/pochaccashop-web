// src/components/CarritoResumen.jsx
// Piezas visuales del carrito: barra de envío gratis, totales, carrito vacío y aviso de Mercado Pago.
import { X, CheckCircle2, Truck, Clock, XCircle, ShoppingBag, Gift } from "lucide-react";
import { ENVIO_GRATIS, mxn, btn } from "../config/tienda";
import { alClicEnlace, RUTA_REGALOS } from "../hooks/useRuta";

// Aviso que se muestra al volver de Mercado Pago (?pago=exito|pendiente|fallo&folio=PS-XXXXX).
// "exito" solo aparece cuando el servidor confirma el pago (ver useCheckout).
const AVISOS_PAGO = {
  exito: {
    Icono: CheckCircle2,
    clase: "border-green-300 bg-green-50 text-green-900",
    icono: "text-green-600",
    titulo: "¡Gracias por tu compra!",
    texto: (f) => `Confirmamos el pago${f ? ` del pedido ${f}` : ""}. Te contactaremos para coordinar tu envío.`,
  },
  verificando: {
    Icono: Clock,
    clase: "border-sky-300 bg-sky-50 text-sky-900",
    icono: "text-sky-600",
    titulo: "Verificando tu pago…",
    texto: (f) => `Estamos consultando el estado${f ? ` del pedido ${f}` : " de tu pedido"}. Puede tardar unos segundos.`,
  },
  sin_confirmar: {
    Icono: Clock,
    clase: "border-amber-300 bg-amber-50 text-amber-900",
    icono: "text-amber-600",
    titulo: "Aún no podemos confirmar tu pago",
    texto: (f) => `Todavía no aparece como pagado${f ? ` el pedido ${f}` : ""}. Si ya pagaste, no vuelvas a hacerlo: recarga la página en unos minutos. Tu carrito sigue guardado.`,
  },
  sin_sesion: {
    Icono: Clock,
    clase: "border-amber-300 bg-amber-50 text-amber-900",
    icono: "text-amber-600",
    titulo: "Inicia sesión para verificar tu pago",
    texto: (f) => `Con la cuenta con la que compraste podremos consultar${f ? ` el pedido ${f}` : " tu pedido"}. Si ya pagaste, no vuelvas a hacerlo.`,
  },
  cancelado: {
    Icono: XCircle,
    clase: "border-red-300 bg-red-50 text-red-900",
    icono: "text-red-600",
    titulo: "Tu pedido aparece cancelado",
    texto: (f) => `El pedido${f ? ` ${f}` : ""} está cancelado. Si se te hizo un cargo, contáctanos antes de volver a pagar.`,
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

export function BarraEnvio({ subtotal, envio }) {
  const avance = Math.min(100, (subtotal / ENVIO_GRATIS) * 100);
  const gratis = subtotal > 0 && !envio;
  return (
    <div className={`rounded-xl p-3 ${gratis ? "bg-green-50" : "bg-sky-50"}`}>
      <p className="flex items-center gap-2 text-sm font-semibold text-[#0B1D3A]">
        <Truck size={18} aria-hidden="true" className={`shrink-0 ${gratis ? "text-green-700" : "text-blue-800"}`} />
        {!subtotal ? "Marca productos para calcular el envío" : envio ? `Te faltan ${mxn(ENVIO_GRATIS - subtotal)} para envío gratis` : "¡Ya tienes envío gratis!"}
      </p>
      <div role="progressbar" aria-label="Avance para envío gratis" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(avance)} className="mt-2 h-2 overflow-hidden rounded-full bg-white">
        <div className={`h-full rounded-full transition-all duration-500 ${gratis ? "bg-green-500" : "bg-amber-400"}`} style={{ width: `${avance}%` }} />
      </div>
    </div>
  );
}

export function TotalesPedido({ piezas, subtotal, ahorro, envio, total, descuento = 0, codigo = "" }) {
  return (
    <dl className="space-y-1.5 text-sm text-slate-600">
      <div className="flex justify-between gap-3"><dt>Subtotal ({piezas} {piezas === 1 ? "pieza" : "piezas"})</dt><dd className="font-semibold text-slate-900">{mxn(subtotal)}</dd></div>
      {ahorro > 0 && <div className="flex justify-between gap-3 font-semibold text-green-700"><dt>Ahorro por mayoreo (ya incluido)</dt><dd>{mxn(ahorro)}</dd></div>}
      {descuento > 0 && <div className="flex justify-between gap-3 font-semibold text-green-700"><dt className="min-w-0 break-all">Descuento ({codigo})</dt><dd className="whitespace-nowrap">−{mxn(descuento)}</dd></div>}
      <div className="flex justify-between gap-3"><dt>Envío</dt><dd className="font-semibold text-slate-900">{!piezas ? "—" : envio ? mxn(envio) : "Gratis"}</dd></div>
      <div className="flex items-baseline justify-between gap-3 border-t border-slate-200 pt-2 text-[#0B1D3A]"><dt className="font-bold">Total</dt><dd className="text-2xl font-extrabold">{mxn(total)}</dd></div>
    </dl>
  );
}

export function CarritoVacio({ onCatalogo, onRegalos }) {
  return (
    <div className="px-4 py-12 text-center">
      <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-sky-100 text-[#0B1D3A]"><ShoppingBag size={34} aria-hidden="true" /></span>
      <p className="mt-4 text-xl font-extrabold text-[#0B1D3A]">Tu carrito está vacío</p>
      <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Explora el catálogo o retoma algo de tu lista de regalos.</p>
      <div className="mx-auto mt-5 flex max-w-xs flex-col gap-2">
        <a href="/" onClick={(e) => alClicEnlace(e, onCatalogo)} className={`${btn} block`}>Ver catálogo</a>
        <a href={RUTA_REGALOS} onClick={(e) => alClicEnlace(e, onRegalos)} className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-blue-800 transition hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60">
          <Gift size={16} aria-hidden="true" />Ver lista de regalos
        </a>
      </div>
    </div>
  );
}

// Se renderiza arriba del contenido, en cualquier vista
export function AvisoPago({ aviso, cerrar }) {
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
