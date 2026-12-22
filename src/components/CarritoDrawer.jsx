import { useState, useEffect } from "react";
import { X, Trash2, CheckCircle2, Truck, Copy, MessageCircle, Clock, XCircle, Loader2, ExternalLink, ShoppingBag, Gift } from "lucide-react";
import { Foto } from "./CategoriasGrid";
import { Cantidad } from "./VistaRapidaModal";
import {
  CLAVE_PEDIDOS, CONTACTO, DATOS_SPEI, ENVIO_GRATIS, METODOS_PAGO,
  mxn, leer, guardar, btn, btnWA, campo, CORREO_VALIDO,
} from "../config/tienda";
import { supabase } from "../lib/supabase";
import { alClicEnlace, RUTA_CARRITO, RUTA_REGALOS } from "../hooks/useRuta";
import { ESTADOS_MX, DIRECCION_VACIA, validarEnvio, buscarCP } from "../lib/direccion";

// Líneas enviadas a Mercado Pago: al volver con pago exitoso solo se quitan esas del carrito
const CLAVE_COMPRA_MP = "pochacca-compra-mp"; // { folio, llaves }
const sinLlaves = (carrito, llaves) => Object.fromEntries(Object.entries(carrito).filter(([k]) => !llaves.includes(k)));

// Campos de la dirección de envío (mismos nombres que la tabla direcciones_envio y que valida el servidor)
const ENVIO_VACIO = { nombre: "", telefono: "", ...DIRECCION_VACIA };
const soloEnvio = (d) => Object.fromEntries(Object.keys(ENVIO_VACIO).map((k) => [k, String(d[k] ?? "").replace(/\s+/g, " ").trim()]));
const COLUMNAS = `id, predeterminada, ${Object.keys(ENVIO_VACIO).join(", ")}`;

// [clave, etiqueta, atributos, ancho completo]
const CAMPOS_ENVIO = [
  ["nombre", "Nombre de quien recibe", { maxLength: 80, autoComplete: "shipping name" }, true],
  ["telefono", "Teléfono de quien recibe", { inputMode: "numeric", maxLength: 10 }],
  ["cp", "Código postal", { inputMode: "numeric", maxLength: 5, autoComplete: "shipping postal-code" }],
  ["estado", "Estado", {}],
  ["municipio", "Municipio o alcaldía", { maxLength: 50 }],
  ["colonia", "Colonia", { maxLength: 50, list: "envio-colonias" }, true],
  ["calle", "Calle o avenida", { maxLength: 60 }, true],
  ["exterior", "Número exterior", { maxLength: 10, placeholder: "24 o S/N" }],
  ["interior", "Interior (opcional)", { maxLength: 10 }],
  ["referencias", "Referencias (opcional)", { maxLength: 120, placeholder: "Entre qué calles, color de fachada" }, true],
];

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

/* ───── Piezas compartidas con CarritoPage ───── */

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

export function TotalesPedido({ piezas, subtotal, ahorro, envio, total }) {
  return (
    <dl className="space-y-1.5 text-sm text-slate-600">
      <div className="flex justify-between gap-3"><dt>Subtotal ({piezas} {piezas === 1 ? "pieza" : "piezas"})</dt><dd className="font-semibold text-slate-900">{mxn(subtotal)}</dd></div>
      {ahorro > 0 && <div className="flex justify-between gap-3 font-semibold text-green-700"><dt>Ahorro por mayoreo (ya incluido)</dt><dd>{mxn(ahorro)}</dd></div>}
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

// Encabezado numerado de cada paso del checkout
function Paso({ n, titulo }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 text-base font-extrabold text-[#0B1D3A]">
      <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0B1D3A] text-xs text-white">{n}</span>
      {titulo}
    </h3>
  );
}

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

  const mensaje = `Hola, soy ${pedido.nombre}. Te envío el comprobante de mi transferencia SPEI del pedido ${pedido.folio} por ${mxn(pedido.total)}.`;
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

// Dirección de envío: tarjetas guardadas o captura solo para este pedido (no se guarda en la libreta)
function SeccionDireccion({ checkout }) {
  const {
    guardadas, elegida, setSeleccion, dir, setDir, erroresEnvio, setErroresEnvio,
    avisoDirecciones, cargarDirecciones, setErrorPedido, enviando,
  } = checkout;
  const [cp, setCp] = useState({ cargando: false, colonias: [], mensaje: "" });
  const manual = !elegida && guardadas !== null;

  // Se vuelve a consultar cada vez que se abre el carrito, por si cambió la libreta
  useEffect(() => { cargarDirecciones(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Autocompleta por C.P.; solo rellena lo vacío para no pisar lo escrito a mano
  useEffect(() => {
    setCp({ cargando: dir.cp.length === 5, colonias: [], mensaje: "" });
    if (dir.cp.length !== 5) return undefined;
    const control = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const r = await buscarCP(dir.cp, control.signal);
        setDir((x) => ({
          ...x,
          estado: x.estado || r.estado,
          municipio: x.municipio || r.municipio,
          colonia: x.colonia || (r.colonias.length === 1 ? r.colonias[0] : ""),
        }));
        setErroresEnvio((x) => ({ ...x, cp: undefined, estado: undefined, municipio: undefined }));
        setCp({ cargando: false, colonias: r.colonias, mensaje: "" });
      } catch (e) {
        if (!control.signal.aborted) setCp({ cargando: false, colonias: [], mensaje: e.message });
      }
    }, 400);
    return () => { clearTimeout(espera); control.abort(); };
  }, [dir.cp]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiar = (k) => (e) => {
    let v = e.target.value;
    if (k === "cp" || k === "telefono") v = v.replace(/\D/g, "").slice(0, k === "cp" ? 5 : 10);
    setDir((x) => ({
      ...x,
      // Al cambiar un C.P. completo, lo autocompletado deja de ser válido
      ...(k === "cp" && x.cp.length === 5 && v !== x.cp ? { estado: "", municipio: "", colonia: "" } : {}),
      [k]: v,
    }));
    setErroresEnvio((x) => ({ ...x, [k]: undefined }));
    setErrorPedido("");
  };

  const elegir = (id) => { setSeleccion(id); setErroresEnvio({}); setErrorPedido(""); };
  const tarjeta = (activa) => `flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition ${activa ? "border-amber-400 bg-amber-50" : "border-pink-100 bg-white hover:border-sky-300"}`;

  return (
    <fieldset className="space-y-2" disabled={enviando}>
      <legend className="mb-2 font-extrabold text-[#0B1D3A]">Dirección de envío</legend>

      {guardadas === null && <p className="flex items-center gap-2 text-slate-500"><Loader2 size={16} className="animate-spin" />Cargando tus direcciones…</p>}
      {avisoDirecciones && <p role="status" className="text-amber-800">{avisoDirecciones}</p>}

      {guardadas?.map((x) => (
        <label key={x.id} className={tarjeta(elegida?.id === x.id)}>
          <input type="radio" name="direccion-envio" checked={elegida?.id === x.id} onChange={() => elegir(x.id)} className="mt-1 h-4 w-4 accent-[#0B1D3A]" />
          <span className="min-w-0 flex-1 break-words text-slate-600">
            <span className="block font-bold text-[#0B1D3A]">{x.nombre} · {x.telefono}</span>
            {x.calle} {x.exterior}{x.interior && `, int. ${x.interior}`}, Col. {x.colonia}, C.P. {x.cp}, {x.municipio}, {x.estado}
            {x.predeterminada && <span className="mt-1 block text-xs font-bold text-amber-700">Predeterminada</span>}
          </span>
        </label>
      ))}
      {guardadas?.length > 0 && (
        <label className={tarjeta(manual)}>
          <input type="radio" name="direccion-envio" checked={manual} onChange={() => elegir("otra")} className="mt-1 h-4 w-4 accent-[#0B1D3A]" />
          <span><span className="block font-bold text-[#0B1D3A]">Usar otra dirección</span><span className="text-slate-500">Solo para este pedido</span></span>
        </label>
      )}

      {manual && (
        <div className="grid grid-cols-2 gap-2">
          {CAMPOS_ENVIO.map(([k, etiqueta, attrs, ancho]) => {
            const id = `envio-${k}`;
            const props = {
              ...attrs, id, value: dir[k], onChange: cambiar(k),
              "aria-invalid": Boolean(erroresEnvio[k]),
              "aria-describedby": erroresEnvio[k] ? `${id}-error` : undefined,
              className: `${campo} mt-1 bg-white font-normal ${erroresEnvio[k] ? "!border-red-400" : ""}`,
            };
            return (
              <div key={k} className={ancho ? "col-span-2" : "min-w-0"}>
                <label htmlFor={id} className="block text-xs font-semibold text-[#0B1D3A]">{etiqueta}</label>
                {k === "estado" ? (
                  <select {...props}>
                    <option value="">Elige un estado</option>
                    {ESTADOS_MX.map((x) => <option key={x}>{x}</option>)}
                  </select>
                ) : <input {...props} />}
                {k === "colonia" && (
                  <>
                    <datalist id="envio-colonias">{cp.colonias.map((x) => <option key={x} value={x} />)}</datalist>
                    {cp.colonias.length > 1 && <p className="mt-1 text-xs text-slate-500">Escribe para ver las colonias de tu C.P.</p>}
                  </>
                )}
                {k === "cp" && (cp.cargando || cp.mensaje) && <p role="status" className="mt-1 text-xs text-slate-600">{cp.cargando ? "Buscando tu C.P.…" : cp.mensaje}</p>}
                {erroresEnvio[k] && <p id={`${id}-error`} className="mt-1 text-xs text-red-700">{erroresEnvio[k]}</p>}
              </div>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

/**
 * Estado y lógica del checkout. Vive en un hook (llamado desde App) y no dentro del drawer para que:
 *  - lo escrito en el formulario sobreviva a cerrar y reabrir el carrito (igual que antes),
 *  - App pueda mostrar <AvisoPago> y reiniciar `pedidoCreado` cuando se agrega un producto.
 */
export function useCheckout({ user, perfil, getToken, items, setCarrito, recargar, pedirCuenta }) {
  const [metodoPago, setMetodoPago] = useState(null); // null (sin elegir) | spei | mp
  const [cliente, setCliente] = useState({ nombre: "", telefono: "", correo: "" });
  const [enviando, setEnviando] = useState(false);
  const [errorPedido, setErrorPedido] = useState("");
  const [pedidoCreado, setPedidoCreado] = useState(null); // { folio, total, nombre } (solo SPEI)
  const [avisoPago, setAvisoPago] = useState(null); // { tipo: exito|pendiente|fallo, folio } al volver de Mercado Pago
  const [libreta, setLibreta] = useState({ dueno: null, lista: null, aviso: "" });
  const [seleccion, setSeleccion] = useState(null); // null = predeterminada | id | "otra"
  const [dir, setDir] = useState(ENVIO_VACIO); // captura manual
  const [erroresEnvio, setErroresEnvio] = useState({});
  const esMP = metodoPago === "mp";

  // La libreta solo vale para la cuenta que la cargó; invitado = sin tarjetas
  const guardadas = !user ? [] : libreta.dueno === user.id ? libreta.lista : null;
  const elegida = seleccion === "otra" || !guardadas?.length ? null : guardadas.find((x) => x.id === seleccion) ?? guardadas[0];

  // Si cambia o se cierra la sesión, no se conservan datos de envío de la cuenta anterior
  useEffect(() => {
    setSeleccion(null);
    setDir((d) => (libreta.dueno && libreta.dueno !== user?.id ? ENVIO_VACIO : d));
    setErroresEnvio({});
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const cargarDirecciones = async () => {
    if (!user || !supabase) return;
    // RLS devuelve solo las direcciones de la sesión
    const { data, error } = await supabase
      .from("direcciones_envio")
      .select(COLUMNAS)
      .order("predeterminada", { ascending: false })
      .order("creada_en", { ascending: false });
    setLibreta({
      dueno: user.id,
      lista: data ?? [],
      aviso: error ? "No pudimos cargar tus direcciones. Captura una para este pedido." : "",
    });
  };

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
      const compra = leer(CLAVE_COMPRA_MP, null);
      // Sin registro de la compra (otro navegador o versión anterior) se vacía todo, como antes
      if (Array.isArray(compra?.llaves) && (!folio || compra.folio === folio)) setCarrito((c) => sinLlaves(c, compra.llaves));
      else setCarrito({});
      try { localStorage.removeItem(CLAVE_COMPRA_MP); } catch {}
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
    if (!items.length) return setErrorPedido("Marca al menos un producto.");
    if (!metodoPago) return setErrorPedido("Elige un método de pago.");
    const nombre = cliente.nombre.replace(/\s+/g, " ").trim();
    const telefono = cliente.telefono.replace(/\D/g, "");
    const correo = cliente.correo.trim();
    if (nombre.length < 3) return setErrorPedido("Escribe tu nombre completo.");
    if (telefono.length !== 10) return setErrorPedido("El teléfono debe tener 10 dígitos.");
    if (esMP && !CORREO_VALIDO.test(correo)) return setErrorPedido("Escribe un correo válido para tu pago con Mercado Pago.");
    // En SPEI el correo es opcional, pero si lo escribe debe ser válido para poder enviarle los datos de transferencia
    if (!esMP && correo && !CORREO_VALIDO.test(correo)) return setErrorPedido("El correo no es válido. Corrígelo o déjalo vacío.");

    if (guardadas === null) return setErrorPedido("Espera a que carguen tus direcciones.");
    const direccion = soloEnvio(elegida ?? dir);
    const fallos = validarEnvio(direccion);
    setErroresEnvio(fallos);
    const primero = Object.keys(fallos)[0];
    if (primero) {
      if (elegida) return setErrorPedido("A esa dirección le faltan datos. Edítala en Mi cuenta o usa otra.");
      document.getElementById(`envio-${primero}`)?.focus();
      return setErrorPedido("Revisa los campos marcados de la dirección.");
    }

    const llaves = items.map((p) => p.llave); // solo lo marcado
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
          direccion_envio: direccion,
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
        // El carrito se conserva: lo comprado se quita al volver con ?pago=exito
        guardar(CLAVE_COMPRA_MP, { folio: data.folio, llaves });
        redirigiendo = true;
        window.location.assign(data.checkout_url);
        return;
      }

      const totalServidor = Number(data.total);
      guardar(CLAVE_PEDIDOS, [...leer(CLAVE_PEDIDOS, []), { folio: data.folio, total: totalServidor, fecha: new Date().toLocaleDateString("es-MX") }]);
      setPedidoCreado({ folio: data.folio, total: totalServidor, nombre });
      setCarrito((c) => sinLlaves(c, llaves));
      // La dirección capturada era solo para este pedido
      setDir(ENVIO_VACIO);
      setSeleccion(null);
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
    guardadas, elegida, setSeleccion, dir, setDir, erroresEnvio, setErroresEnvio,
    avisoDirecciones: user ? libreta.aviso : "", cargarDirecciones,
  };
}

export default function CarritoDrawer({
  abierto, onCerrar,
  items, piezas, subtotal, envio, total,
  checkout, setCarrito, quitar,
  seleccion, onVerCarrito, // selección por línea y acceso a /carrito
  irCatalogo, irRegalos, avisar,
}) {
  if (!abierto) return null;

  const {
    metodoPago, setMetodoPago, esMP, cliente, setCliente, enviando,
    errorPedido, setErrorPedido, pedidoCreado, setPedidoCreado, confirmarPedido, conSesion,
  } = checkout;
  const { seleccionados, todosMarcados, alternarSeleccion, seleccionarTodos, ahorro: ahorroMayoreo, piezasSeleccionadas } = seleccion;
  const haySeleccion = seleccionados.size > 0;
  const confirmacion = pedidoCreado && !haySeleccion;
  const nombreLinea = (p) => (p.variante_nombre ? `${p.nombre} — ${p.variante_nombre}` : p.nombre);

  const elegirMetodo = (valor) => {
    const primeraVez = !metodoPago;
    setMetodoPago(valor);
    setErrorPedido("");
    // La primera vez se acerca el paso que se acaba de revelar
    if (primeraVez) setTimeout(() => document.getElementById("paso-datos")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  };

  const bloque = "rounded-2xl border border-slate-200 bg-white p-4";

  return (
    <div className="fixed inset-0 z-40" style={{ background: "rgba(11,29,58,.6)" }} onClick={onCerrar}>
      <aside role="dialog" aria-label="Carrito" onClick={(e) => e.stopPropagation()} className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-slate-50 shadow-2xl">
        <header className="flex items-center justify-between gap-3 bg-[#0B1D3A] px-4 py-4 text-white">
          <div>
            <h2 className="text-lg font-extrabold leading-tight">{confirmacion ? "Pedido registrado" : "Tu carrito"}</h2>
            {!confirmacion && <p className="text-xs text-sky-200">{piezas} {piezas === 1 ? "pieza" : "piezas"}</p>}
          </div>
          <button aria-label="Cerrar carrito" onClick={onCerrar} className="rounded-full p-2 transition hover:bg-white/10 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60"><X /></button>
        </header>

        {confirmacion ? (
          <PedidoConfirmado
            pedido={pedidoCreado}
            avisar={avisar}
            seguir={() => { setPedidoCreado(null); onCerrar(); }}
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 text-sm">
              <a href={RUTA_CARRITO} onClick={(e) => alClicEnlace(e, onVerCarrito)} className="font-bold text-blue-800 hover:underline">Ver carrito completo</a>
              <a href={RUTA_CARRITO} target="_blank" rel="noreferrer" aria-label="Abrir carrito en una pestaña nueva" className="rounded-full p-1.5 text-blue-800 hover:bg-blue-50"><ExternalLink size={16} /></a>
            </div>
            {/* Productos y pasos del pedido comparten un solo desplazamiento */}
            <div className="flex-1 overflow-y-auto">
              {items.length === 0 ? (
                <CarritoVacio
                  onCatalogo={() => { onCerrar(); irCatalogo(); }}
                  onRegalos={() => { onCerrar(); irRegalos(); }}
                />
              ) : (
                <div className="space-y-4 p-4">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#0B1D3A]">
                    <input type="checkbox" checked={todosMarcados} disabled={enviando} onChange={(e) => seleccionarTodos(e.target.checked)} className="h-4 w-4 accent-[#0B1D3A]" />
                    {todosMarcados ? "Deseleccionar todos" : "Seleccionar todos"}
                  </label>

                  <ul className="space-y-3">
                    {items.map((p) => (
                      <li key={p.llave} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                        <input type="checkbox" checked={seleccionados.has(p.llave)} disabled={enviando} onChange={() => alternarSeleccion(p.llave)} aria-label={`Seleccionar ${nombreLinea(p)}`} className="mt-1 h-4 w-4 shrink-0 accent-[#0B1D3A]" />
                        <Foto p={p} compacta className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-xl text-xs" />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-semibold leading-snug">{p.nombre}</p>
                          {p.variante_nombre && <p className="line-clamp-1 text-xs text-slate-500">{p.variante_nombre}</p>}
                          {p.escalon && (
                            <p className="mt-1 text-xs text-slate-600">
                              <s className="text-slate-400">{mxn(p.precio_base)}</s> <b>{mxn(p.precio)} c/u</b> · Mayoreo desde {p.escalon.cantidad_minima} pzas
                            </p>
                          )}
                          <p className="mt-1 text-base font-extrabold text-[#0B1D3A]">{mxn(p.precio * p.cantidad)}</p>
                          {p.ahorro > 0 && <p className="text-xs font-semibold text-green-700">Ahorras {mxn(p.ahorro)}</p>}
                          <div className="mt-2">
                            <Cantidad valor={p.cantidad} max={p.stock} cambiar={(n) => setCarrito((c) => ({ ...c, [p.llave]: Math.max(1, Math.min(p.stock, n)) }))} />
                          </div>
                        </div>
                        <button aria-label={`Eliminar ${nombreLinea(p)}`} onClick={() => quitar(p.llave)} className="self-start rounded-full p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"><Trash2 size={18} /></button>
                      </li>
                    ))}
                  </ul>

                  {!haySeleccion ? (
                    <p className="text-sm text-slate-500">Marca al menos un producto para continuar.</p>
                  ) : (
                    <>
                      <section className={`${bloque} space-y-3`}>
                        <div>
                          <Paso n={1} titulo="Resumen" />
                          <BarraEnvio subtotal={subtotal} envio={envio} />
                        </div>
                        <TotalesPedido piezas={piezasSeleccionadas} subtotal={subtotal} ahorro={ahorroMayoreo} envio={envio} total={total} />
                      </section>

                      <section className={bloque}>
                        <Paso n={2} titulo="Método de pago" />
                        <fieldset className="space-y-2" disabled={enviando}>
                          <legend className="sr-only">Método de pago</legend>
                          {METODOS_PAGO.map(([valor, Icono, titulo, subtitulo]) => (
                            <label
                              key={valor}
                              className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 text-sm transition ${metodoPago === valor ? "border-[#0B1D3A] bg-sky-50" : "border-slate-200 bg-white hover:border-sky-300"} ${enviando ? "opacity-60" : ""}`}
                            >
                              <input type="radio" name="metodo-pago" value={valor} checked={metodoPago === valor} onChange={() => elegirMetodo(valor)} className="h-4 w-4 accent-[#0B1D3A]" />
                              <Icono size={20} className="flex-shrink-0 text-blue-800" />
                              <span className="flex-1">
                                <span className="block font-bold leading-tight">{titulo}</span>
                                <span className="block text-xs text-slate-500">{subtitulo}</span>
                              </span>
                            </label>
                          ))}
                        </fieldset>
                      </section>

                      {metodoPago && (
                        <section id="paso-datos" className={`${bloque} space-y-4 text-sm`}>
                          <div>
                            <Paso n={3} titulo="Tus datos de contacto" />
                            <div className="grid gap-2">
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
                          </div>
                          <SeccionDireccion checkout={checkout} />
                          <p className="text-xs text-slate-500">
                            {esMP
                              ? "Pagas con tarjeta o en efectivo en OXXO en el sitio seguro de Mercado Pago. Al confirmar te redirigimos para completar el pago."
                              : "Pagas por Transferencia SPEI. Al confirmar te mostramos los datos para pagar y, si dejas tu correo, también te los enviamos por email."}
                          </p>
                        </section>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
            {haySeleccion && (
              <div className="space-y-2 border-t border-slate-200 bg-white p-4 shadow-[0_-4px_12px_rgba(11,29,58,.06)]">
                <div className="flex items-baseline justify-between text-[#0B1D3A]">
                  <span className="text-sm font-bold">Total</span>
                  <span className="text-xl font-extrabold">{mxn(total)}</span>
                </div>
                {errorPedido && <p role="alert" className="text-sm text-red-600">{errorPedido}</p>}
                <button className={`${btn} w-full`} onClick={confirmarPedido} disabled={enviando || (conSesion && !metodoPago)} aria-busy={enviando}>
                  {!conSesion ? "Inicia sesión para comprar"
                    : !metodoPago ? "Elige un método de pago"
                    : enviando ? (esMP ? "Redirigiendo a Mercado Pago..." : "Enviando pedido...")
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
