// Pasos 2 y 3 del checkout (método de pago, contacto y envío) y confirmación SPEI.
import { useState, useEffect } from "react";
import { Check, Copy, MessageCircle, Loader2 } from "lucide-react";
import { CONTACTO, METODOS_PAGO, mxn } from "../config/tienda";
import { ESTADOS_MX, buscarCP } from "../lib/direccion";
import PasosCompra from "./PasosCompra";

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

// Encabezado numerado de cada paso del checkout
export function Paso({ n, titulo }) {
  return (
    <h3 className="pk-titulo mb-3 flex items-center gap-2.5">
      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 -rotate-6 place-items-center rounded-xl border-2 border-marino bg-rosa-marca text-base text-white">{n}</span>
      {titulo}
    </h3>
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

  // Se consulta al mostrar este paso (por si cambió la libreta) y cuando termina de cargar la sesión
  useEffect(() => { cargarDirecciones(); }, [checkout.conSesion]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const tarjeta = (activa) => `flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3 transition focus-within:ring-4 focus-within:ring-rosa-marca/30 ${activa ? "border-marino bg-celeste/60" : "border-celeste bg-white hover:border-marino"}`;

  return (
    <fieldset className="space-y-2" disabled={enviando}>
      <legend className="pocha-marca mb-3 text-base font-extrabold text-marino">Dirección de envío</legend>

      {guardadas === null && <p className="pk-cargando !py-4"><Loader2 size={16} className="animate-spin" />Cargando tus direcciones…</p>}
      {avisoDirecciones && <p role="status" className="pk-aviso pk-ojo">{avisoDirecciones}</p>}

      {guardadas?.map((x) => (
        <label key={x.id} className={tarjeta(elegida?.id === x.id)}>
          <input type="radio" name="direccion-envio" checked={elegida?.id === x.id} onChange={() => elegir(x.id)} className="mt-1 h-4 w-4 shrink-0 accent-marino" />
          <span className="min-w-0 flex-1 break-words text-slate-600">
            <span className="block font-extrabold text-marino">{x.nombre} · {x.telefono}</span>
            {x.calle} {x.exterior}{x.interior && `, int. ${x.interior}`}, Col. {x.colonia}, C.P. {x.cp}, {x.municipio}, {x.estado}
            {x.predeterminada && <span className="pk-chip mt-1.5 bg-dorado">Predeterminada</span>}
          </span>
        </label>
      ))}
      {guardadas?.length > 0 && (
        <label className={tarjeta(manual)}>
          <input type="radio" name="direccion-envio" checked={manual} onChange={() => elegir("otra")} className="mt-1 h-4 w-4 shrink-0 accent-marino" />
          <span><span className="block font-extrabold text-marino">Usar otra dirección</span><span className="text-slate-500">Solo para este pedido</span></span>
        </label>
      )}

      {manual && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-3 pt-1">
          {CAMPOS_ENVIO.map(([k, etiqueta, attrs, ancho]) => {
            const id = `envio-${k}`;
            const props = {
              ...attrs, id, value: dir[k], onChange: cambiar(k),
              "aria-invalid": Boolean(erroresEnvio[k]),
              "aria-describedby": erroresEnvio[k] ? `${id}-error` : undefined,
              className: "pk-campo mt-1",
            };
            return (
              <div key={k} className={ancho ? "col-span-2" : "min-w-0"}>
                <label htmlFor={id} className="pk-etiqueta !text-xs">{etiqueta}</label>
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
                {erroresEnvio[k] && <p id={`${id}-error`} className="pk-error-campo">{erroresEnvio[k]}</p>}
              </div>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

export default function PasosCheckout({ checkout, haySeleccion }) {
  const { metodoPago, setMetodoPago, esMP, cliente, setCliente, enviando, setErrorPedido } = checkout;

  // Volver a pulsar el método activo lo deselecciona; lo escrito vive en useCheckout y se conserva
  const alternarMetodo = (valor) => {
    const siguiente = metodoPago === valor ? null : valor;
    setMetodoPago(siguiente);
    setErrorPedido("");
    // Al pasar de ninguno a uno, se acerca el paso que se acaba de revelar
    if (!metodoPago && siguiente) setTimeout(() => document.getElementById("paso-datos")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  };

  return (
    <>
      <section className="pk-tarjeta p-4 sm:p-5">
        <Paso n={2} titulo="Método de pago" />
        <div role="group" aria-label="Método de pago" className="space-y-2">
          {METODOS_PAGO.map(([valor, Icono, titulo, subtitulo]) => {
            const activo = metodoPago === valor;
            return (
              <button
                key={valor}
                type="button"
                aria-pressed={activo}
                disabled={enviando || !haySeleccion}
                onClick={() => alternarMetodo(valor)}
                className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left text-sm text-marino transition focus:outline-none focus-visible:ring-4 focus-visible:ring-rosa-marca/45 disabled:cursor-not-allowed disabled:opacity-60 ${activo ? "border-marino bg-celeste shadow-pk-sm" : "border-celeste bg-white enabled:hover:border-marino"}`}
              >
                <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-marino ${activo ? "bg-dorado" : "bg-white"}`}>
                  <Icono size={20} />
                </span>
                <span className="flex-1">
                  <span className="block font-bold leading-tight">{titulo}</span>
                  <span className="block text-xs text-slate-600">{subtitulo}</span>
                </span>
                <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${activo ? "border-marino bg-marino text-white" : "border-slate-400 text-transparent"}`}>
                  <Check size={14} strokeWidth={3.5} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {haySeleccion && metodoPago && (
        <section id="paso-datos" className="pk-tarjeta scroll-mt-44 space-y-5 p-4 text-sm sm:p-5">
          <div>
            <Paso n={3} titulo="Tus datos de contacto" />
            <div className="grid gap-3">
              <input
                className="pk-campo"
                placeholder="Nombre completo"
                aria-label="Nombre completo"
                autoComplete="name"
                value={cliente.nombre}
                disabled={enviando}
                onChange={(e) => { setCliente({ ...cliente, nombre: e.target.value }); setErrorPedido(""); }}
              />
              <input
                className="pk-campo"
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
                className="pk-campo"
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
          <p className="pk-aviso pk-info !text-xs">
            {esMP
              ? "Pagas con tarjeta o en efectivo en OXXO en el sitio seguro de Mercado Pago. Al confirmar te redirigimos para completar el pago."
              : "Pagas por Transferencia SPEI. Al confirmar te mostramos los datos para pagar y, si dejas tu correo, también te los enviamos por email."}
          </p>
        </section>
      )}
    </>
  );
}

// Pantalla que reemplaza al carrito cuando el pedido ya quedó registrado (SPEI)
export function PedidoConfirmado({ pedido, seguir, avisar }) {
  // Vienen del servidor (variables SPEI_*); si falta alguno no se muestra ninguno
  const spei = pedido.spei;
  const haySpei = Boolean(spei?.banco && spei?.titular && spei?.clabe);

  const copiarClabe = async () => {
    try {
      await navigator.clipboard.writeText(spei.clabe);
      avisar("CLABE copiada");
    } catch {
      avisar("No se pudo copiar. Selecciona la CLABE manualmente");
    }
  };

  const mensaje = `Hola, soy ${pedido.nombre}. Te envío el comprobante de mi transferencia SPEI del pedido ${pedido.folio} por ${mxn(pedido.total)}.`;
  const whatsapp = String(CONTACTO.whatsapp || "").replace(/\D/g, "");
  const enlaceWA = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(mensaje)}` : "";

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <div className="pk-tarjeta px-2 py-4">
        <PasosCompra actual={4} />
      </div>

      <div className="pk-banda text-center">
        <span aria-hidden="true" className="mx-auto grid h-16 w-16 -rotate-6 place-items-center rounded-[22px] border-2 border-white bg-green-600"><Check size={36} strokeWidth={3.5} /></span>
        <h3 className="mt-3 text-3xl font-extrabold">Pedido registrado</h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-celeste">Gracias, {pedido.nombre}. Tu pedido se confirma cuando recibamos tu pago.</p>
        <div className="mx-auto mt-4 grid max-w-md grid-cols-2 gap-3 text-left text-marino">
          <div className="rounded-2xl bg-white p-3">
            <p className="text-xs font-semibold text-slate-600">Folio</p>
            <p className="pocha-marca break-all text-xl font-extrabold">{pedido.folio}</p>
          </div>
          <div className="rounded-2xl bg-dorado p-3">
            <p className="text-xs font-semibold">Total a pagar</p>
            <p className="pocha-marca text-xl font-extrabold">{mxn(pedido.total)}</p>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="pk-tarjeta p-4 text-sm sm:p-5">
        <h4 className="pk-titulo mb-3">Datos para Transferencia SPEI</h4>
        <dl className="divide-y-2 divide-dashed divide-celeste text-marino [&>div]:py-2.5">
          {haySpei && (
            <>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Banco</dt><dd className="text-right font-bold">{spei.banco}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Titular</dt><dd className="text-right font-bold">{spei.titular}</dd></div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">CLABE</dt>
              <dd className="flex items-center gap-2 font-bold">
                <span className="break-all text-right tabular-nums">{spei.clabe}</span>
                <button onClick={copiarClabe} aria-label="Copiar CLABE" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-marino bg-dorado transition hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-rosa-marca/45"><Copy size={16} /></button>
              </dd>
            </div>
            </>
          )}
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Concepto o referencia</dt><dd className="text-right font-bold">{pedido.folio}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Monto exacto</dt><dd className="text-right font-bold">{mxn(pedido.total)}</dd></div>
        </dl>
        {!haySpei && <p className="pk-aviso pk-ojo mt-3">No pudimos mostrar los datos bancarios. Contáctanos con tu folio para recibirlos antes de transferir.</p>}
        <p className="mt-3 text-xs text-slate-600">Escribe tu folio como concepto o referencia para identificar tu pago.</p>
        {pedido.conCupon && <p className="pk-aviso pk-ojo mt-3 !text-xs">Tienes 24 horas para transferir. Si no recibimos tu pago, el pedido se cancela y tu cupón se libera.</p>}
      </div>

      <div className="space-y-3">
      {enlaceWA ? (
        <a href={enlaceWA} target="_blank" rel="noreferrer" className="pk-btn w-full !bg-green-700 !text-white">
          <MessageCircle size={20} aria-hidden="true" />Enviar comprobante por WhatsApp
        </a>
      ) : (
        <p className="pk-aviso pk-ojo">Envíanos tu comprobante indicando tu folio <b>{pedido.folio}</b> por los medios de contacto de la tienda.</p>
      )}

      <button className="pk-btn-sec w-full" onClick={seguir}>Seguir comprando</button>
      </div>
      </div>
    </main>
  );
}
