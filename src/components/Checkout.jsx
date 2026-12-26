// Pasos 2 y 3 del checkout (método de pago, contacto y envío) y confirmación SPEI.
import { useState, useEffect } from "react";
import { CheckCircle2, Copy, MessageCircle, Loader2 } from "lucide-react";
import { CONTACTO, METODOS_PAGO, mxn, btnWA, campo } from "../config/tienda";
import { ESTADOS_MX, buscarCP } from "../lib/direccion";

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
    <h3 className="mb-3 flex items-center gap-2 text-base font-extrabold text-[#0B1D3A]">
      <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0B1D3A] text-xs text-white">{n}</span>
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
      <section className="border-t border-slate-200 pt-4">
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
                className={`flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left text-sm transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 disabled:cursor-not-allowed disabled:opacity-60 ${activo ? "border-[#0B1D3A] bg-sky-50" : "border-slate-200 bg-white enabled:hover:border-sky-300"}`}
              >
                <span aria-hidden="true" className={`h-4 w-4 shrink-0 rounded-full border-2 ${activo ? "border-[5px] border-[#0B1D3A]" : "border-slate-400"}`} />
                <Icono size={20} className="flex-shrink-0 text-blue-800" aria-hidden="true" />
                <span className="flex-1">
                  <span className="block font-bold leading-tight">{titulo}</span>
                  <span className="block text-xs text-slate-500">{subtitulo}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {haySeleccion && metodoPago && (
        <section id="paso-datos" className="scroll-mt-44 space-y-4 border-t border-slate-200 pt-4 text-sm">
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
    <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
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
          {haySpei && (
            <>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Banco</dt><dd className="text-right font-semibold">{spei.banco}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Titular</dt><dd className="text-right font-semibold">{spei.titular}</dd></div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">CLABE</dt>
              <dd className="flex items-center gap-2 font-semibold">
                <span className="break-all text-right">{spei.clabe}</span>
                <button onClick={copiarClabe} aria-label="Copiar CLABE" className="rounded-full bg-white p-2 shadow-sm transition hover:bg-amber-400"><Copy size={16} /></button>
              </dd>
            </div>
            </>
          )}
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Concepto o referencia</dt><dd className="text-right font-semibold">{pedido.folio}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Monto exacto</dt><dd className="text-right font-semibold">{mxn(pedido.total)}</dd></div>
        </dl>
        {!haySpei && <p className="mt-3 font-semibold text-amber-800">No pudimos mostrar los datos bancarios. Contáctanos con tu folio para recibirlos antes de transferir.</p>}
        <p className="mt-3 text-xs text-slate-600">Escribe tu folio como concepto o referencia para identificar tu pago.</p>
        {pedido.conCupon && <p className="mt-2 text-xs font-bold text-blue-900">Tienes 24 horas para transferir. Si no recibimos tu pago, el pedido se cancela y tu cupón se libera.</p>}
      </div>

      {enlaceWA ? (
        <a href={enlaceWA} target="_blank" rel="noreferrer" className={`${btnWA} flex w-full items-center justify-center gap-2`}>
          <MessageCircle size={20} />Enviar comprobante por WhatsApp
        </a>
      ) : (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Envíanos tu comprobante indicando tu folio <b>{pedido.folio}</b> por los medios de contacto de la tienda.</p>
      )}

      <button className="w-full rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold transition hover:border-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-300" onClick={seguir}>Seguir comprando</button>
    </main>
  );
}
