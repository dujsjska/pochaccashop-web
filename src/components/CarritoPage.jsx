// src/components/CarritoPage.jsx
import { useEffect } from "react";
import { Bookmark, Loader2, Lock, Share2, ShoppingBag, Trash2 } from "lucide-react";
import { Foto } from "./CategoriasGrid";
import { Cantidad } from "./VistaRapidaModal";
import { BarraEnvio, CarritoVacio, TotalesPedido } from "./CarritoResumen";
import PasosCheckout, { Paso, PedidoConfirmado } from "./Checkout";
import CampoCupon from "./CampoCupon";
import PasosCompra from "./PasosCompra";
import { alClicEnlace, rutaProducto } from "../hooks/useRuta";
import { calcularMayoreo } from "../utils/mayoreo";
import { mxn } from "../config/tienda";

const accion = "pk-accion";
const casilla = "h-5 w-5 shrink-0 cursor-pointer accent-marino";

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
  if (!linea.id) return <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl border-2 border-celeste bg-fondo sm:h-28 sm:w-28"><ShoppingBag className="text-slate-400" aria-hidden="true" /></span>;
  return (
    <a href={rutaProducto(linea.id)} onClick={(e) => alClicEnlace(e, () => onVerProducto(linea))} aria-label={`Ver detalle de ${linea.nombre}`} className="h-20 w-20 shrink-0 self-start overflow-hidden rounded-2xl border-2 border-celeste focus:outline-none focus-visible:ring-4 focus-visible:ring-rosa-marca/45 sm:h-28 sm:w-28">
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
        {m.escalonActivo && <s className="mr-1 text-slate-500">{mxn(m.precioBase)}</s>}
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
    return <main className="mx-auto max-w-3xl px-4 py-16"><p role="status" className="pk-cargando"><Loader2 size={20} className="animate-spin" aria-hidden="true" />Cargando tu carrito…</p></main>;
  }
  if ((sinCatalogo && estado === "error") || sinConfirmar) {
    return (
      <div role="alert" className="pk-tarjeta mx-4 my-16 px-4 py-10 text-center sm:mx-auto sm:max-w-lg">
        <p className="mb-4 font-semibold text-marino">{sinConfirmar ? "No pudimos cargar las opciones de los productos." : "No pudimos cargar los productos."} Tu carrito sigue guardado.</p>
        <button type="button" className="pk-btn" onClick={onReintentar}>Reintentar</button>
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
      <header className="pk-banda mb-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div>
          <h1 id="titulo-carrito" className="text-3xl font-extrabold leading-tight sm:text-4xl">Tu carrito</h1>
          {hayLineas && <p className="mt-1 text-sm font-semibold text-celeste">{piezasSeleccionadas} {piezasSeleccionadas === 1 ? "pieza seleccionada" : "piezas seleccionadas"}</p>}
        </div>
        {hayResumen && (
          <div className="w-full rounded-2xl bg-white px-2 py-3 sm:w-[26rem]">
            <PasosCompra actual={!haySeleccion ? 0 : !metodoPago ? 1 : 2} />
          </div>
        )}
      </header>

      <div className={`grid items-start gap-5 ${hayResumen ? "lg:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_28rem]" : ""}`}>
        <section className="pk-tarjeta px-4 sm:px-6" aria-labelledby="titulo-carrito">
          {!hayLineas && <CarritoVacio onCatalogo={onIrCatalogo} onRegalos={onIrRegalos} />}

          {items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-celeste py-3">
              <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-bold text-marino">
                <input type="checkbox" checked={todosMarcados} onChange={(e) => seleccionarTodos(e.target.checked)} className={casilla} />
                {todosMarcados ? "Deseleccionar todos" : "Seleccionar todos"}
              </label>
              <button type="button" className={accion} disabled={!itemsSeleccionados.length} onClick={compartirCarrito}>
                <Share2 size={14} aria-hidden="true" />Compartir selección
              </button>
            </div>
          )}

          <fieldset disabled={enviando} className="min-w-0">
          <ul className="divide-y-2 divide-dashed divide-celeste">
            {items.map((p) => (
              <li key={p.llave} className="flex gap-3 py-5 sm:gap-4">
                <input type="checkbox" checked={seleccionados.has(p.llave)} onChange={() => alternarSeleccion(p.llave)} aria-label={`Seleccionar ${nombreLinea(p)}`} className={`mt-1 ${casilla}`} />
                <Miniatura linea={p} onVerProducto={onVerProducto} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap justify-between gap-x-4">
                    <p className="min-w-0 flex-1 basis-40 text-base font-bold leading-snug text-marino">{p.nombre}</p>
                    <p className="pocha-marca text-xl font-extrabold tabular-nums text-marino">{mxn(p.precio * p.cantidad)}</p>
                  </div>
                  {p.variante_nombre && <p className="text-xs text-slate-500">{p.variante_nombre}</p>}
                  <Disponibilidad linea={p} />
                  <Precio linea={p} />
                  <div className="-ml-[7.75rem] flex flex-wrap items-center gap-1 pt-3 sm:ml-0 sm:pt-2">
                    <span className="mr-1 [&>div]:border-2 [&>div]:border-marino [&>div]:bg-white [&>div]:text-marino"><Cantidad valor={p.cantidad} max={p.stock} cambiar={(n) => cambiarCantidad(p, n)} /></span>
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
          <aside className={`min-w-0 space-y-4 ${haySeleccion && metodoPago ? "" : "lg:sticky lg:top-44"}`} aria-label="Resumen y pago">
            <div className="pk-tarjeta space-y-4 p-4 shadow-pk sm:p-5">
            <Paso n={1} titulo="Resumen" />
            <BarraEnvio subtotal={subtotal} envio={envio} />
            <TotalesPedido piezas={piezasSeleccionadas} subtotal={subtotal} ahorro={ahorro} envio={envio} total={totalFinal} descuento={descuento} codigo={codigoCupon} />
            {haySeleccion && <CampoCupon checkout={checkout} />}
            {!haySeleccion && <p className="pk-aviso pk-info">Marca al menos un producto para continuar.</p>}
            </div>
            <PasosCheckout checkout={checkout} haySeleccion={haySeleccion} />
            {haySeleccion && (
              <>
                {errorPedido && <p role="alert" className="pk-aviso pk-mal">{errorPedido}</p>}
                <button type="button" className="pk-btn !min-h-14 w-full !text-base" onClick={confirmarPedido} disabled={enviando || (conSesion && (!metodoPago || cuponRevisando))} aria-busy={enviando}>
                  {enviando && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                  {!conSesion ? "Inicia sesión para comprar"
                    : !metodoPago ? "Elige un método de pago"
                    : enviando ? (esMP ? "Redirigiendo a Mercado Pago..." : "Enviando pedido...")
                    : (esMP ? `Pagar ${mxn(totalFinal)} con Mercado Pago` : `Confirmar pedido por ${mxn(totalFinal)}`)}
                </button>
                <p className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-slate-600">
                  <Lock size={13} aria-hidden="true" />{esMP ? "El pago se completa en el sitio de Mercado Pago" : "Tus datos se usan para gestionar tu pedido"}
                </p>
              </>
            )}
          </aside>
        )}
      </div>

      {Boolean(lineasGuardadas.length) && (
        <section className="mt-8" aria-labelledby="titulo-guardados">
          <h2 id="titulo-guardados" className="text-2xl font-extrabold text-marino">Guardado para más tarde ({lineasGuardadas.length})</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {lineasGuardadas.map((p) => (
              <li key={p.llave} className="pk-bloque flex gap-3 p-3">
                <Miniatura linea={p} onVerProducto={onVerProducto} />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="line-clamp-2 text-sm font-semibold">{p.nombre}</p>
                  {p.variante_nombre && <p className="text-xs text-slate-500">{p.variante_nombre}</p>}
                  {p.estado === "ok" && <p className="font-extrabold text-marino">{mxn(p.precio)} c/u · {p.cantidad} {p.cantidad === 1 ? "pieza" : "piezas"}</p>}
                  <Disponibilidad linea={p} />
                  <div className="flex flex-wrap gap-1 pt-2">
                    <button
                      type="button"
                      className="pk-btn !min-h-9 !rounded-full !px-4 !py-1 !text-xs"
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
