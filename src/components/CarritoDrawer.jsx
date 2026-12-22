import { useState, useEffect } from "react";
import { X, Trash2, CheckCircle2, Truck, Copy, MessageCircle, Clock, XCircle } from "lucide-react";
import { Foto } from "./CategoriasGrid";
import { Cantidad } from "./VistaRapidaModal";
import {
  CLAVE_PEDIDOS, CONTACTO, DATOS_SPEI, ENVIO_GRATIS, METODOS_PAGO,
  mxn, leer, guardar, btn, btnWA, campo, CORREO_VALIDO,
} from "../config/tienda";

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

// Se renderiza en la página (arriba del hero), no dentro del drawer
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

/**
 * Estado y lógica del checkout. Vive en un hook (llamado desde App) y no dentro del drawer para que:
 *  - lo escrito en el formulario sobreviva a cerrar y reabrir el carrito (igual que antes),
 *  - App pueda mostrar <AvisoPago> y reiniciar `pedidoCreado` cuando se agrega un producto.
 */
export function useCheckout({ user, perfil, getToken, items, setCarrito, recargar, pedirCuenta }) {
  const [metodoPago, setMetodoPago] = useState("spei"); // spei | mp
  const [cliente, setCliente] = useState({ nombre: "", telefono: "", correo: "" });
  const [enviando, setEnviando] = useState(false);
  const [errorPedido, setErrorPedido] = useState("");
  const [pedidoCreado, setPedidoCreado] = useState(null); // { folio, total, nombre } (solo SPEI)
  const [avisoPago, setAvisoPago] = useState(null); // { tipo: exito|pendiente|fallo, folio } al volver de Mercado Pago
  const esMP = metodoPago === "mp";

  // Con sesión iniciada, autocompleta nombre, teléfono y correo sin pisar lo que ya escribió la persona
  useEffect(() => {
    if (!user) return;
    setCliente((c) => ({
      nombre: c.nombre || perfil?.nombre || "",
      telefono: c.telefono || String(perfil?.telefono ?? "").replace(/\D/g, "").slice(0, 10),
      correo: c.correo || user.email || "",
    }));
  }, [user?.id, perfil?.nombre, perfil?.telefono]); // eslint-disable-line react-hooks/exhaustive-deps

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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Si el cliente regresa con "Atrás" desde Mercado Pago, la página puede restaurarse con el botón bloqueado
  useEffect(() => {
    const restaurada = (e) => { if (e.persisted) setEnviando(false); };
    window.addEventListener("pageshow", restaurada);
    return () => window.removeEventListener("pageshow", restaurada);
  }, []);

  // Envía el pedido al servidor. El servidor ignora precios del cliente y calcula el total real.
  // SPEI → /api/crear-pedido (muestra los datos de transferencia)
  // Tarjeta / OXXO → /api/crear-pago (redirige al checkout de Mercado Pago)
  const confirmarPedido = async () => {
    if (enviando) return;
    if (!user) return pedirCuenta(); // comprar requiere cuenta
    const nombre = cliente.nombre.replace(/\s+/g, " ").trim();
    const telefono = cliente.telefono.replace(/\D/g, "");
    const correo = cliente.correo.trim();
    if (nombre.length < 3) return setErrorPedido("Escribe tu nombre completo.");
    if (telefono.length !== 10) return setErrorPedido("El teléfono debe tener 10 dígitos.");
    if (esMP && !CORREO_VALIDO.test(correo)) return setErrorPedido("Escribe un correo válido para tu pago con Mercado Pago.");
    // En SPEI el correo es opcional, pero si lo escribe debe ser válido para poder enviarle los datos de transferencia
    if (!esMP && correo && !CORREO_VALIDO.test(correo)) return setErrorPedido("El correo no es válido. Corrígelo o déjalo vacío.");

    setEnviando(true);
    setErrorPedido("");
    let redirigiendo = false;
    try {
      const token = await getToken();
      if (!token) { pedirCuenta(); return; } // sesión vencida
      const resp = await fetch(esMP ? "/api/crear-pago" : "/api/crear-pedido", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          cliente_nombre: nombre,
          cliente_telefono: telefono,
          ...(esMP ? { cliente_correo: correo } : { metodo_pago: "spei", ...(correo ? { cliente_correo: correo } : {}) }),
          items: items.map((p) => ({ producto_id: p.id, ...(p.variante_id ? { variante_id: p.variante_id } : {}), cantidad: p.cantidad })),
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        if (resp.status === 409) recargar(); // el inventario cambió: recarga existencias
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

  return {
    metodoPago, setMetodoPago, esMP,
    cliente, setCliente,
    enviando, errorPedido, setErrorPedido,
    pedidoCreado, setPedidoCreado,
    avisoPago, setAvisoPago,
    confirmarPedido,
    conSesion: Boolean(user),
  };
}

export default function CarritoDrawer({
  abierto, onCerrar,
  items, piezas, subtotal, envio, total,
  checkout, setCarrito, quitar,
  irCatalogo, avisar,
}) {
  if (!abierto) return null;

  const {
    metodoPago, setMetodoPago, esMP, cliente, setCliente, enviando,
    errorPedido, setErrorPedido, pedidoCreado, setPedidoCreado, confirmarPedido, conSesion,
  } = checkout;
  const confirmacion = pedidoCreado && items.length === 0;

  return (
    <div className="fixed inset-0 z-40" style={{ background: "rgba(15,23,42,.6)" }} onClick={onCerrar}>
      <aside role="dialog" aria-label="Carrito" onClick={(e) => e.stopPropagation()} className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-slate-50">
        <div className="flex items-center justify-between bg-blue-900 p-4 text-white">
          <h2 className="text-lg font-extrabold">{confirmacion ? "Pedido registrado" : `Tu carrito (${piezas})`}</h2>
          <button aria-label="Cerrar carrito" onClick={onCerrar}><X /></button>
        </div>

        {confirmacion ? (
          <PedidoConfirmado
            pedido={pedidoCreado}
            avisar={avisar}
            seguir={() => { setPedidoCreado(null); onCerrar(); }}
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
                  <button className={btn} onClick={() => { onCerrar(); irCatalogo(); }}>Ver catálogo</button>
                </div>
              )}
              {items.map((p) => (
                <div key={p.llave} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                  <Foto p={p} compacta className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg text-xs" />
                  <div className="flex-1">
                    <p className="line-clamp-2 text-sm font-semibold">{p.nombre}</p>
                    {p.variante_nombre && <p className="line-clamp-1 text-xs text-slate-500">{p.variante_nombre}</p>}
                    <p className="mb-2 font-extrabold">{mxn(p.precio * p.cantidad)}</p>
                    <Cantidad valor={p.cantidad} max={p.stock} cambiar={(n) => setCarrito((c) => ({ ...c, [p.llave]: Math.max(1, Math.min(p.stock, n)) }))} />
                  </div>
                  <button aria-label={`Eliminar ${p.nombre}${p.variante_nombre ? ` — ${p.variante_nombre}` : ""}`} onClick={() => quitar(p.llave)} className="self-start p-1 text-slate-400 hover:text-red-600"><Trash2 size={18} /></button>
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
                  <input
                    className={campo}
                    placeholder={esMP ? "Correo electrónico" : "Correo electrónico (opcional)"}
                    aria-label="Correo electrónico"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={cliente.correo}
                    disabled={enviando}
                    onChange={(e) => { setCliente({ ...cliente, correo: e.target.value }); setErrorPedido(""); }}
                  />
                </div>
                <p className="text-xs text-slate-500">
                  {esMP
                    ? "Pagas con tarjeta o en efectivo en OXXO en el sitio seguro de Mercado Pago. Al confirmar te redirigimos para completar el pago."
                    : "Pagas por Transferencia SPEI. Al confirmar te mostramos los datos para pagar y, si dejas tu correo, también te los enviamos por email."}
                </p>
                {errorPedido && <p role="alert" className="text-sm text-red-600">{errorPedido}</p>}
                <button className={`${btn} w-full`} onClick={confirmarPedido} disabled={enviando} aria-busy={enviando}>
                  {!conSesion ? "Inicia sesión para comprar" : enviando
                    ? (esMP ? "Redirigiendo a Mercado Pago..." : "Enviando pedido...")
                    : (esMP ? `Pagar ${mxn(total)} con Mercado Pago` : `Confirmar pedido por ${mxn(total)}`)}
                </button>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
