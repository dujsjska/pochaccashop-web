// src/hooks/useCheckout.js
// Estado y lógica del checkout (SPEI / Mercado Pago). Se llama desde App y no desde CarritoPage para que:
//  - lo escrito sobreviva al cambiar de vista,
//  - App pueda mostrar <AvisoPago> y reiniciar `pedidoCreado` cuando se agrega un producto.
import { useState, useEffect, useRef } from "react";
import { CLAVE_PEDIDOS, leer, guardar, CORREO_VALIDO } from "../config/tienda";
import { supabase } from "../lib/supabase";
import { DIRECCION_VACIA, validarEnvio } from "../lib/direccion";

// Líneas enviadas a Mercado Pago: cuando el servidor confirma el pago solo se quitan esas del carrito
const CLAVE_COMPRA_MP = "pochacca-compra-mp"; // { folio, llaves }
const FOLIO = /^PS-[A-Z0-9]{5}$/;
const ESPERAS_PAGO = [0, 2000, 4000, 6000, 8000]; // el webhook puede tardar unos segundos en confirmar

// Lo que dice la URL al volver de Mercado Pago. No prueba que se haya pagado.
function leerRetornoMP() {
  try {
    const params = new URLSearchParams(window.location.search);
    const tipo = params.get("pago");
    if (!["exito", "pendiente", "fallo"].includes(tipo)) return null;
    const folio = (params.get("folio") || "").toUpperCase();
    return { tipo, folio: FOLIO.test(folio) ? folio : "" };
  } catch { return null; }
}

// Pregunta al servidor por el pedido: "pagado" | "pendiente" | "cancelado", o null si no se pudo saber
async function consultarPago(folio, token, signal) {
  try {
    const resp = await fetch(`/api/estado-pago?folio=${encodeURIComponent(folio)}`, { headers: { Authorization: `Bearer ${token}` }, signal });
    if (resp.status === 404) return { estado: null, definitivo: true };
    const data = await resp.json().catch(() => null);
    return { estado: resp.ok && data?.ok ? data.estado : null };
  } catch { return { estado: null }; }
}

const sinLlaves = (carrito, llaves) => Object.fromEntries(Object.entries(carrito).filter(([k]) => !llaves.includes(k)));

// Campos de la dirección de envío (mismos nombres que la tabla direcciones_envio y que valida el servidor)
const ENVIO_VACIO = { nombre: "", telefono: "", ...DIRECCION_VACIA };
const soloEnvio = (d) => Object.fromEntries(Object.keys(ENVIO_VACIO).map((k) => [k, String(d[k] ?? "").replace(/\s+/g, " ").trim()]));
const COLUMNAS = `id, predeterminada, ${Object.keys(ENVIO_VACIO).join(", ")}`;

export default function useCheckout({ user, cargandoSesion, perfil, getToken, items, total, setCarrito, recargar, pedirCuenta }) {
  const [metodoPago, setMetodoPago] = useState(null); // null (sin elegir) | spei | mp
  const [cliente, setCliente] = useState({ nombre: "", telefono: "", correo: "" });
  const [enviando, setEnviando] = useState(false);
  const [errorPedido, setErrorPedido] = useState("");
  const [pedidoCreado, setPedidoCreado] = useState(null); // { folio, total, nombre } (solo SPEI)
  const [retornoMP] = useState(leerRetornoMP);
  // { tipo: exito|pendiente|fallo|verificando|sin_confirmar|sin_sesion|cancelado, folio }
  const [avisoPago, setAvisoPago] = useState(() =>
    retornoMP && { ...retornoMP, tipo: retornoMP.tipo === "exito" ? "verificando" : retornoMP.tipo });
  const porVerificar = useRef(retornoMP?.tipo === "exito" ? retornoMP : null); // retorno "exito" sin resolver
  const [libreta, setLibreta] = useState({ dueno: null, lista: null, aviso: "" });
  const [seleccion, setSeleccion] = useState(null); // null = predeterminada | id | "otra"
  const [dir, setDir] = useState(ENVIO_VACIO); // captura manual
  const [erroresEnvio, setErroresEnvio] = useState({});
  const esMP = metodoPago === "mp";

  // ── Cupón: el monto se vuelve a consultar cada vez que cambia el subtotal marcado ──
  const [codigoCupon, setCodigoCupon] = useState("");
  const [intentoCupon, setIntentoCupon] = useState(0);
  const [respuestaCupon, setRespuestaCupon] = useState(null); // { clave, valido, descuento, mensaje }
  const subtotal = Math.round(items.reduce((s, p) => s + p.precio * p.cantidad, 0) * 100) / 100;
  const claveCupon = `${codigoCupon}|${subtotal}|${intentoCupon}|${user?.id ?? ""}`;
  const cuponVigente = codigoCupon && respuestaCupon?.clave === claveCupon ? respuestaCupon : null;
  const cuponRevisando = Boolean(codigoCupon) && subtotal > 0 && !cuponVigente;
  const descuento = cuponVigente?.valido ? cuponVigente.descuento : 0;

  useEffect(() => {
    if (!codigoCupon || subtotal <= 0) return undefined;
    const control = new AbortController();
    (async () => {
      let r;
      try {
        const token = user ? await getToken() : null; // para revisar el límite de usos por cliente
        const resp = await fetch("/api/validar-cupon", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ codigo: codigoCupon, subtotal }),
          signal: control.signal,
        });
        const data = await resp.json().catch(() => null);
        r = resp.ok && data?.ok
          ? { valido: data.valido, descuento: Number(data.descuento) || 0, mensaje: data.mensaje }
          : { valido: false, descuento: 0, mensaje: data?.error || "No pudimos validar el cupón." };
      } catch {
        if (control.signal.aborted) return;
        r = { valido: false, descuento: 0, mensaje: "No pudimos validar el cupón. Revisa tu conexión." };
      }
      if (!control.signal.aborted) setRespuestaCupon({ clave: claveCupon, ...r });
    })();
    return () => control.abort();
  }, [claveCupon]); // eslint-disable-line react-hooks/exhaustive-deps

  const aplicarCupon = (texto) => {
    const codigo = String(texto).toUpperCase().replace(/\s+/g, "");
    if (!codigo) return;
    setCodigoCupon(codigo);
    setIntentoCupon((n) => n + 1);
    setErrorPedido("");
  };
  const quitarCupon = () => { setCodigoCupon(""); setRespuestaCupon(null); setErrorPedido(""); };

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

  // Si nombre o teléfono siguen vacíos, se toman de la dirección guardada elegida.
  // Solo al llegar al paso de datos (hay método de pago): la libreta se carga antes que el perfil
  // por el selector del header y no debe ganarle al nombre de la cuenta.
  useEffect(() => {
    if (!elegida || !metodoPago) return;
    setCliente((c) => ({
      ...c,
      nombre: c.nombre || elegida.nombre || "",
      telefono: c.telefono || String(elegida.telefono ?? "").replace(/\D/g, "").slice(0, 10),
    }));
  }, [elegida?.id, metodoPago]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al volver de Mercado Pago se limpia la URL para que al recargar no se repita el aviso
  useEffect(() => {
    if (!retornoMP) return;
    const params = new URLSearchParams(window.location.search);
    params.delete("pago");
    params.delete("folio");
    const resto = params.toString();
    try { window.history.replaceState(null, "", window.location.pathname + (resto ? `?${resto}` : "") + window.location.hash); } catch {}
    window.scrollTo({ top: 0 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // El éxito y la limpieza del carrito dependen solo del estado del pedido en el servidor.
  // También se revisa al abrir la tienda si quedó una compra sin confirmar (OXXO, webhook tardío).
  useEffect(() => {
    if (cargandoSesion) return undefined;
    const retorno = porVerificar.current;
    const folio = retorno?.folio || leer(CLAVE_COMPRA_MP, null)?.folio;
    // Solo actualiza el aviso del retorno: si ya se cerró, no se vuelve a abrir
    const avisar = (tipo) => { if (retorno) setAvisoPago((a) => a && { tipo, folio: retorno.folio }); };
    if (!user) return avisar("sin_sesion");
    if (!FOLIO.test(folio ?? "")) return avisar("sin_confirmar");

    const control = new AbortController();
    let espera;
    (async () => {
      avisar("verificando");
      // Sin retorno de pago basta una consulta silenciosa
      for (const ms of retorno ? ESPERAS_PAGO : [0]) {
        await new Promise((listo) => { espera = setTimeout(listo, ms); });
        const token = await getToken();
        const { estado, definitivo } = token ? await consultarPago(folio, token, control.signal) : { estado: null };
        if (control.signal.aborted) return;

        if (estado === "pagado" || estado === "cancelado") {
          porVerificar.current = null;
          const compra = leer(CLAVE_COMPRA_MP, null);
          // Sin registro local de esta compra no se toca el carrito
          const esLaCompra = compra?.folio === folio && Array.isArray(compra.llaves);
          if (esLaCompra) {
            if (estado === "pagado") {
              setCarrito((c) => sinLlaves(c, compra.llaves));
              setPedidoCreado(null);
            }
            try { localStorage.removeItem(CLAVE_COMPRA_MP); } catch {}
          }
          if (estado === "cancelado") return avisar("cancelado");
          if (retorno || esLaCompra) setAvisoPago({ tipo: "exito", folio });
          return;
        }
        if (definitivo) break;
      }
      avisar("sin_confirmar");
    })();
    return () => { control.abort(); clearTimeout(espera); };
  }, [cargandoSesion, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Si el cliente regresa con "Atrás" desde Mercado Pago, la página puede restaurarse con el botón bloqueado
  useEffect(() => {
    const restaurada = (e) => { if (e.persisted) setEnviando(false); };
    window.addEventListener("pageshow", restaurada);
    return () => window.removeEventListener("pageshow", restaurada);
  }, []);

  // Envía el pedido al servidor. El servidor ignora precios del cliente y calcula el total real;
  // total_esperado solo sirve para avisar (409) si difiere del que se está mostrando.
  // SPEI → /api/crear-pedido (muestra los datos de transferencia)
  // Tarjeta / OXXO → /api/crear-pago (redirige al checkout de Mercado Pago)
  const confirmarPedido = async () => {
    if (enviando) return;
    if (!user) return pedirCuenta(); // comprar requiere cuenta
    if (!items.length) return setErrorPedido("Marca al menos un producto.");
    if (!metodoPago) return setErrorPedido("Elige un método de pago.");
    if (cuponRevisando) return setErrorPedido("Espera a que se valide tu cupón.");
    if (codigoCupon && !cuponVigente?.valido) return setErrorPedido("Tu cupón no se puede usar. Quítalo o corrígelo para continuar.");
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
          total_esperado: Math.round((total - descuento) * 100) / 100, // el mismo que muestra el botón
          ...(codigoCupon ? { cupon_codigo: codigoCupon } : {}),
          items: items.map((p) => ({ producto_id: p.id, ...(p.variante_id ? { variante_id: p.variante_id } : {}), cantidad: p.cantidad })),
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        if (resp.status === 409) recargar(); // cambió el inventario o el total: recarga precios y existencias
        // El descuento pudo cambiar aunque el subtotal no: se vuelve a consultar
        if (data?.codigo === "TOTAL_CAMBIO") setIntentoCupon((n) => n + 1);
        if (resp.status === 422) setIntentoCupon((n) => n + 1); // el cupón cambió: se vuelve a consultar
        throw new Error(data?.error || "No se pudo registrar tu pedido. Inténtalo de nuevo.");
      }

      if (esMP) {
        if (typeof data.checkout_url !== "string" || !/^https:\/\//i.test(data.checkout_url)) {
          throw new Error("No pudimos abrir Mercado Pago. Inténtalo de nuevo.");
        }
        // El carrito se conserva: lo comprado se quita cuando el servidor confirma el pago
        guardar(CLAVE_COMPRA_MP, { folio: data.folio, llaves });
        redirigiendo = true;
        window.location.assign(data.checkout_url);
        return;
      }

      const totalServidor = Number(data.total);
      guardar(CLAVE_PEDIDOS, [...leer(CLAVE_PEDIDOS, []), { folio: data.folio, total: totalServidor, fecha: new Date().toLocaleDateString("es-MX") }]);
      setPedidoCreado({ folio: data.folio, total: totalServidor, nombre, conCupon: Boolean(codigoCupon), spei: data.spei });
      setCarrito((c) => sinLlaves(c, llaves));
      quitarCupon();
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
    codigoCupon, cuponVigente, cuponRevisando, descuento, aplicarCupon, quitarCupon,
    conSesion: Boolean(user),
    guardadas, elegida, setSeleccion, dir, setDir, erroresEnvio, setErroresEnvio,
    avisoDirecciones: user ? libreta.aviso : "", cargarDirecciones,
  };
}
