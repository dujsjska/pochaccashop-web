// src/components/CarritoPage.jsx
import { useEffect } from "react";
import { Bookmark, Loader2, Share2, ShoppingBag, Trash2 } from "lucide-react";
import { Foto } from "./CategoriasGrid";
import { Cantidad } from "./VistaRapidaModal";
import { BarraEnvio, CarritoVacio, TotalesPedido } from "./CarritoResumen";
import PasosCheckout, { Paso, PedidoConfirmado } from "./Checkout";
import CampoCupon from "./CampoCupon";
import { alClicEnlace, rutaProducto } from "../hooks/useRuta";
import { calcularMayoreo } from "../utils/mayoreo";
import { mxn, btn } from "../config/tienda";

const accion = "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold text-blue-800 transition hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
const tarjeta = "rounded-2xl border border-slate-200 bg-white";

const urlProducto = (id) => `${window.location.origin}${rutaProducto(id)}`;
const nombreLinea = (p) => (p.variante_nombre ? `${p.nombre} — ${p.variante_nombre}` : p.nombre);

// Web Share API si existe; si no (o si falla), portapapeles
async function compartir({ titulo, texto }, avisar) {
  if (navigator.share) {
    try {
      await navigator.share({ title: titulo, text: texto });
      return;
    } catch (e) {
      if (e?.name === "AbortError") return; // la persona cerró el panel
    }
  }
  try {
    await navigator.clipboard.writeText(texto);
    avisar("Copiado al portapapeles");
  } catch {
    avisar("No se pudo compartir ni copiar");
  }
}

const textoLinea = (p) => `${nombreLinea(p)} — ${p.cantidad} × ${mxn(p.precio)}\n${urlProducto(p.id)}`;

function Disponibilidad({ linea }) {
  if (linea.estado === "agotado") return <p className="text-xs font-bold text-slate-500">Agotado por ahora</p>;
  if (linea.estado === "no-disponible") return <p className="text-xs font-bold text-amber-700">Ya no disponible con esta opción</p>;
  if (linea.stock <= 5) return <p className="text-xs font-bold text-amber-700">{linea.stock === 1 ? "Última pieza" : `Quedan ${linea.stock} piezas`}</p>;
  return <p className="text-xs font-bold text-green-700">Disponible</p>;
}

function Miniatura({ linea, onVerProducto }) {
  if (!linea.id) return <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-slate-100 sm:h-28 sm:w-28"><ShoppingBag className="text-slate-400" aria-hidden="true" /></span>;
  return (
    <a href={rutaProducto(linea.id)} onClick={(e) => alClicEnlace(e, () => onVerProducto(linea))} aria-label={`Ver detalle de ${linea.nombre}`} className="h-20 w-20 shrink-0 self-start overflow-hidden rounded-xl sm:h-28 sm:w-28">
      <Foto key={linea.foto} p={{ nombre: linea.nombre, foto: linea.foto }} compacta className="h-20 w-20 text-xs sm:h-28 sm:w-28" />
    </a>
  );
}

function Precio({ linea }) {
  const m = calcularMayoreo({
    precioBase: linea.precio_base,
    precios_mayoreo: linea.precios_mayoreo,
    piezas_por_caja: linea.piezas_por_caja,
    cantidad: linea.cantidad,
  });
  const sig = m.siguienteEscalon;
  return (
    <>
      <p className="text-xs text-slate-600">
        {m.escalonActivo && <s className="mr-1 text-slate-400">{mxn(m.precioBase)}</s>}
        <b>{mxn(m.precioUnitario)} c/u</b>
        {m.escalonActivo && ` · Mayoreo desde ${m.escalonActivo.cantidad_minima} pzas`}
      </p>
      {m.ahorro > 0 && <p className="text-xs font-semibold text-green-700">Ahorras {mxn(m.ahorro)}</p>}
      {m.piezasPorCaja && (
        <p className="text-xs text-slate-500">
          Caja de {m.piezasPorCaja} pzas{m.cajas > 0 && ` · llevas ${m.cajas} ${m.cajas === 1 ? "caja completa" : "cajas completas"}`}
        </p>
      )}
      {sig && sig.cantidad_minima <= linea.stock && (
        <p className="text-xs text-blue-700">Agrega {sig.faltan} más y paga {mxn(sig.precio_unitario)} c/u</p>
      )}
    </>
  );
}

/**
 * Props:
 *  carrito     → retorno de useCarritoEstado()
 *  estado      → estado del catálogo (cargando | listo | error)
 *  sinCatalogo → true mientras no hay productos cargados
 *  checkout    → retorno de useCheckout()
 *  onVerProducto(linea), onIrCatalogo(), onIrRegalos(), onReintentar(), avisar(texto)
 */
export default function CarritoPage({ carrito, estado, sinCatalogo, checkout, onVerProducto, onIrCatalogo, onIrRegalos, onReintentar, avisar }) {
  const {
    sinConfirmar, items, itemsSeleccionados, noDisponibles, lineasGuardadas,
    piezasSeleccionadas, subtotal, ahorro, envio, total,
    seleccionados, todosMarcados, alternarSeleccion, seleccionarTodos,
    cambiarCantidad, eliminar, guardarParaDespues, moverAlCarrito, eliminarGuardado,
  } = carrito;
  const { enviando, errorPedido, pedidoCreado, setPedidoCreado, confirmarPedido, conSesion, metodoPago, esMP } = checkout;
  const haySeleccion = itemsSeleccionados.length > 0;
  const { descuento, codigoCupon, cuponRevisando } = checkout;
  const totalFinal = Math.round((total - descuento) * 100) / 100;
  const confirmacion = Boolean(pedidoCreado) && !haySeleccion;

  useEffect(() => { if (confirmacion) window.scrollTo({ top: 0 }); }, [confirmacion]);

  if (confirmacion) {
    return <PedidoConfirmado pedido={pedidoCreado} avisar={avisar} seguir={() => { setPedidoCreado(null); onIrCatalogo(); }} />;
  }

  if (sinCatalogo && estado === "cargando") {
    return <p className="flex items-center justify-center gap-2 py-24 text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando tu carrito…</p>;
  }
  if ((sinCatalogo && estado === "error") || sinConfirmar) {
    return (
      <div role="alert" className="px-4 py-24 text-center">
        <p className="mb-4 text-slate-600">{sinConfirmar ? "No pudimos cargar las opciones de los productos." : "No pudimos cargar los productos."} Tu carrito sigue guardado.</p>
        <button type="button" className={btn} onClick={onReintentar}>Reintentar</button>
      </div>
    );
  }

  const compartirCarrito = () => {
    const resumen = itemsSeleccionados.map((p) => `• ${textoLinea(p)}`).join("\n\n");
    compartir({
      titulo: "Mi carrito de PochaccaShop",
      texto: `Mi carrito de PochaccaShop:\n\n${resumen}\n\nSubtotal: ${mxn(subtotal)}`,
    }, avisar);
  };

  const hayLineas = items.length + noDisponibles.length > 0;

  const hayResumen = items.length > 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0B1D3A] px-5 py-5 text-white">
        <div>
          <h1 id="titulo-carrito" className="text-2xl font-extrabold leading-tight sm:text-3xl">Tu carrito</h1>
          {hayLineas && <p className="mt-1 text-sm text-sky-200">{piezasSeleccionadas} {piezasSeleccionadas === 1 ? "pieza seleccionada" : "piezas seleccionadas"}</p>}
        </div>
      </header>

      <div className={`grid items-start gap-5 ${hayResumen ? "lg:grid-cols-[minmax(0,1fr)_26rem]" : ""}`}>
        <section className={`${tarjeta} px-4 sm:px-6`} aria-labelledby="titulo-carrito">
          {!hayLineas && <CarritoVacio onCatalogo={onIrCatalogo} onRegalos={onIrRegalos} />}

          {items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 py-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#0B1D3A]">
                <input type="checkbox" checked={todosMarcados} onChange={(e) => seleccionarTodos(e.target.checked)} className="h-4 w-4 accent-[#0B1D3A]" />
                {todosMarcados ? "Deseleccionar todos" : "Seleccionar todos"}
              </label>
              <button type="button" className={`${accion} disabled:cursor-not-allowed disabled:opacity-40`} disabled={!itemsSeleccionados.length} onClick={compartirCarrito}>
                <Share2 size={14} aria-hidden="true" />Compartir selección
              </button>
            </div>
          )}

          <fieldset disabled={enviando} className="min-w-0">
          <ul className="divide-y divide-slate-200">
            {items.map((p) => (
              <li key={p.llave} className="flex gap-3 py-5 sm:gap-4">
                <input type="checkbox" checked={seleccionados.has(p.llave)} onChange={() => alternarSeleccion(p.llave)} aria-label={`Seleccionar ${nombreLinea(p)}`} className="mt-1 h-4 w-4 shrink-0 accent-[#0B1D3A]" />
                <Miniatura linea={p} onVerProducto={onVerProducto} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap justify-between gap-x-4">
                    <p className="min-w-0 flex-1 basis-40 text-base font-bold leading-snug text-[#0B1D3A]">{p.nombre}</p>
                    <p className="text-lg font-extrabold text-[#0B1D3A]">{mxn(p.precio * p.cantidad)}</p>
                  </div>
                  {p.variante_nombre && <p className="text-xs text-slate-500">{p.variante_nombre}</p>}
                  <Disponibilidad linea={p} />
                  <Precio linea={p} />
                  <div className="flex flex-wrap items-center gap-1 pt-2">
                    <Cantidad valor={p.cantidad} max={p.stock} cambiar={(n) => cambiarCantidad(p, n)} />
                    <button type="button" className={accion} onClick={() => eliminar(p.llave)}><Trash2 size={14} aria-hidden="true" />Eliminar</button>
                    <button type="button" className={accion} onClick={() => guardarParaDespues(p.llave)}><Bookmark size={14} aria-hidden="true" />Guardar para más tarde</button>
                    <button type="button" className={accion} onClick={() => compartir({ titulo: nombreLinea(p), texto: textoLinea(p) }, avisar)}><Share2 size={14} aria-hidden="true" />Compartir</button>
                  </div>
                </div>
              </li>
            ))}
            {noDisponibles.map((p) => (
              <li key={p.llave} className="flex gap-3 py-5 sm:gap-4">
                <Miniatura linea={p} onVerProducto={onVerProducto} />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-semibold text-slate-600">{p.nombre}</p>
                  {p.variante_nombre && <p className="text-xs text-slate-500">{p.variante_nombre}</p>}
                  <Disponibilidad linea={p} />
                  <div className="flex flex-wrap gap-1 pt-2">
                    <button type="button" className={accion} onClick={() => eliminar(p.llave)}><Trash2 size={14} aria-hidden="true" />Eliminar</button>
                    <button type="button" className={accion} onClick={() => guardarParaDespues(p.llave)}><Bookmark size={14} aria-hidden="true" />Guardar para más tarde</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          </fieldset>
        </section>

        {/* Fijo solo mientras es corto; con el formulario abierto se desplaza con la página */}
        {hayResumen && (
          <aside className={`${tarjeta} space-y-4 p-5 ${haySeleccion && metodoPago ? "" : "lg:sticky lg:top-44"}`} aria-label="Resumen y pago">
            <Paso n={1} titulo="Resumen" />
            <BarraEnvio subtotal={subtotal} envio={envio} />
            <TotalesPedido piezas={piezasSeleccionadas} subtotal={subtotal} ahorro={ahorro} envio={envio} total={totalFinal} descuento={descuento} codigo={codigoCupon} />
            {haySeleccion && <CampoCupon checkout={checkout} />}
            {!haySeleccion && <p className="text-sm text-slate-500">Marca al menos un producto para continuar.</p>}
            <PasosCheckout checkout={checkout} haySeleccion={haySeleccion} />
            {haySeleccion && (
              <>
                {errorPedido && <p role="alert" className="text-sm text-red-600">{errorPedido}</p>}
                <button type="button" className={`${btn} w-full`} onClick={confirmarPedido} disabled={enviando || (conSesion && (!metodoPago || cuponRevisando))} aria-busy={enviando}>
                  {!conSesion ? "Inicia sesión para comprar"
                    : !metodoPago ? "Elige un método de pago"
                    : enviando ? (esMP ? "Redirigiendo a Mercado Pago..." : "Enviando pedido...")
                    : (esMP ? `Pagar ${mxn(totalFinal)} con Mercado Pago` : `Confirmar pedido por ${mxn(totalFinal)}`)}
                </button>
              </>
            )}
          </aside>
        )}
      </div>

      {Boolean(lineasGuardadas.length) && (
        <section className="mt-8" aria-labelledby="titulo-guardados">
          <h2 id="titulo-guardados" className="text-xl font-extrabold text-[#0B1D3A]">Guardado para más tarde ({lineasGuardadas.length})</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {lineasGuardadas.map((p) => (
              <li key={p.llave} className={`${tarjeta} flex gap-3 p-3`}>
                <Miniatura linea={p} onVerProducto={onVerProducto} />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="line-clamp-2 text-sm font-semibold">{p.nombre}</p>
                  {p.variante_nombre && <p className="text-xs text-slate-500">{p.variante_nombre}</p>}
                  {p.estado === "ok" && <p className="font-extrabold text-[#0B1D3A]">{mxn(p.precio)} c/u · {p.cantidad} {p.cantidad === 1 ? "pieza" : "piezas"}</p>}
                  <Disponibilidad linea={p} />
                  <div className="flex flex-wrap gap-1 pt-2">
                    <button
                      type="button"
                      className={`${btn} !px-3 !py-1.5 text-xs`}
                      disabled={p.estado !== "ok"}
                      onClick={() => { const n = moverAlCarrito(p.llave); if (n) avisar(`En tu carrito: ${n} de ${nombreLinea(p)}`); }}
                    >
                      Mover al carrito
                    </button>
                    <button type="button" className={accion} onClick={() => eliminarGuardado(p.llave)}><Trash2 size={14} aria-hidden="true" />Eliminar</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
