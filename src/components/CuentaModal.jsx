// src/components/CuentaModal.jsx
// Modal de cuenta (split-card): iniciar sesión / crear cuenta / Google.
// MisPedidos y MisDatos se exportan para la página de Configuración (ConfiguracionPage.jsx).
import { useEffect, useState } from "react";
import { X, Check, Loader2, LogOut, Mail, Lock, Eye, EyeOff, User, Phone, ShoppingBag } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

const AZUL = "#0B1D3A";
const btn = "pk-btn";
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n) || 0);
const fecha = (iso) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });

const ESTADOS = {
  pendiente: ["Pendiente de pago", "bg-dorado"],
  pagado: ["Pagado", "bg-green-200"],
  enviado: ["Enviado", "bg-celeste"],
  entregado: ["Entregado", "bg-green-200"],
  cancelado: ["Cancelado", "bg-red-200"],
};
// Recorrido visual de un pedido; "cancelado" no forma parte de la línea
const SEGUIMIENTO = ["pendiente", "pagado", "enviado", "entregado"];
const PASOS_SEGUIMIENTO = ["Registrado", "Pagado", "Enviado", "Entregado"];
const METODOS = { spei: "Transferencia SPEI", tarjeta: "Tarjeta / OXXO (Mercado Pago)" };

function Aviso({ tipo = "error", children }) {
  if (!children) return null;
  return <p role={tipo === "ok" ? "status" : "alert"} className={`pk-aviso ${tipo === "ok" ? "pk-ok" : "pk-mal"}`}>{children}</p>;
}

// Selector tipo píldora (Iniciar sesión / Crear cuenta)
function PestanasPildora({ valor, cambiar, opciones }) {
  return (
    <div role="tablist" className="flex gap-1 rounded-2xl border-2 border-marino bg-celeste p-1">
      {opciones.map(([id, texto]) => {
        const activo = valor === id;
        return (
          <button key={id} type="button" role="tab" aria-selected={activo} onClick={() => cambiar(id)}
            className={`min-h-11 flex-1 rounded-xl px-3 text-sm font-extrabold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-rosa-marca/45 ${activo ? "text-white" : "text-marino hover:bg-white"}`}
            style={activo ? { background: AZUL } : undefined}>
            {texto}
          </button>
        );
      })}
    </div>
  );
}

// Input con ícono lateral azul marino
function CampoIcono({ icono: Icono, derecha = null, ...props }) {
  return (
    <div className="flex items-stretch overflow-hidden rounded-xl border-2 border-[#C5D6F2] bg-white transition focus-within:border-marino focus-within:ring-4 focus-within:ring-rosa-marca/20">
      <span className="flex w-11 shrink-0 items-center justify-center text-marino">
        <Icono size={20} aria-hidden="true" />
      </span>
      <input className="min-h-12 min-w-0 flex-1 bg-transparent py-3 pr-3 font-medium text-marino outline-none placeholder:font-normal placeholder:text-slate-500" {...props} />
      {derecha}
    </div>
  );
}

function IconoGoogle() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

// ---------- ¿Olvidaste tu contraseña? ----------
function Recuperar({ correoInicial, volver }) {
  const { pedirRestablecimiento } = useAuth();
  const [correo, setCorreo] = useState(correoInicial);
  const [error, setError] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const limpio = correo.trim().toLowerCase();
    if (!CORREO_VALIDO.test(limpio)) return setError("Escribe un correo válido.");
    setEnviando(true); setError("");
    const r = await pedirRestablecimiento(limpio);
    if (r.error) setError(r.error);
    else setEnviado(true);
    setEnviando(false);
  };

  return (
    <div className="space-y-4">
      {enviado ? (
        <Aviso tipo="ok">Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.</Aviso>
      ) : (
        <form onSubmit={enviar} className="space-y-3" noValidate>
          <p className="text-sm text-slate-600">Escribe tu correo y te enviaremos un enlace para crear una contraseña nueva.</p>
          <CampoIcono icono={Mail} type="email" placeholder="Correo electrónico" aria-label="Correo electrónico" autoComplete="email"
            value={correo} onChange={(e) => { setCorreo(e.target.value); setError(""); }} />
          <Aviso>{error}</Aviso>
          <button type="submit" disabled={enviando} className={`${btn} w-full !text-base`}>
            {enviando && <Loader2 size={18} className="animate-spin" />}Enviar enlace
          </button>
        </form>
      )}
      <button type="button" onClick={() => volver(correo)} className="pk-enlace block w-full">
        Volver a iniciar sesión
      </button>
    </div>
  );
}

// ---------- Acceso (login / registro / Google) ----------
function Acceso() {
  const { iniciarSesion, registrar, iniciarConGoogle } = useAuth();
  const [modo, setModo] = useState("entrar"); // entrar | registro | recuperar
  const [f, setF] = useState({ nombre: "", telefono: "", correo: "", password: "" });
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [conGoogle, setConGoogle] = useState(false);
  const ocupado = enviando || conGoogle;
  const cambiar = (k) => (e) => { setF({ ...f, [k]: k === "telefono" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value }); setError(""); };

  // Si el usuario regresa con el botón "atrás" desde Google, la página se restaura desde caché con el botón bloqueado
  useEffect(() => {
    const alMostrar = (e) => { if (e.persisted) setConGoogle(false); };
    window.addEventListener("pageshow", alMostrar);
    return () => window.removeEventListener("pageshow", alMostrar);
  }, []);

  const enviar = async (e) => {
    e.preventDefault();
    if (ocupado) return;
    const correo = f.correo.trim().toLowerCase();
    if (!CORREO_VALIDO.test(correo)) return setError("Escribe un correo válido.");
    if (modo === "registro") {
      const nombre = f.nombre.replace(/\s+/g, " ").trim();
      if (nombre.length < 3) return setError("Escribe tu nombre completo.");
      if (f.telefono && f.telefono.length !== 10) return setError("El teléfono debe tener 10 dígitos.");
      if (f.password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    } else if (!f.password) {
      return setError("Escribe tu contraseña.");
    }

    setEnviando(true);
    setError(""); setOk("");
    if (modo === "registro") {
      const r = await registrar({ nombre: f.nombre.replace(/\s+/g, " ").trim(), telefono: f.telefono, correo, password: f.password });
      if (r.error) setError(r.error);
      else if (r.confirmar) {
        setOk("¡Listo! Te enviamos un correo para confirmar tu cuenta. Ábrelo y después inicia sesión.");
        setModo("entrar");
        setF({ ...f, password: "" });
      } // si no hay que confirmar, la sesión ya está activa y el modal cambia solo
    } else {
      const r = await iniciarSesion({ correo, password: f.password });
      if (r.error) setError(r.error);
    }
    setEnviando(false);
  };

  const entrarConGoogle = async () => {
    if (ocupado) return;
    setError(""); setOk("");
    setConGoogle(true);
    const r = await iniciarConGoogle();
    // Sin error el navegador ya está yendo a Google; se deja el estado de carga hasta que la página cambie
    if (r?.error) { setError(r.error); setConGoogle(false); }
  };

  const ojo = (
    <button type="button" onClick={() => setVerClave((v) => !v)} aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={verClave}
      className="flex w-11 shrink-0 items-center justify-center text-slate-600 hover:text-marino focus:outline-none focus-visible:bg-celeste focus-visible:text-marino">
      {verClave ? <EyeOff size={20} /> : <Eye size={20} />}
    </button>
  );

  if (modo === "recuperar") {
    return <Recuperar correoInicial={f.correo} volver={(correo) => { setF({ ...f, correo, password: "" }); setModo("entrar"); }} />;
  }

  return (
    <div className="space-y-4">
      <PestanasPildora valor={modo} cambiar={(m) => { setModo(m); setError(""); setOk(""); }} opciones={[["entrar", "Iniciar sesión"], ["registro", "Crear cuenta"]]} />

      <form onSubmit={enviar} className="space-y-3" noValidate>
        {modo === "registro" && (
          <>
            <CampoIcono icono={User} placeholder="Nombre completo" aria-label="Nombre completo" autoComplete="name" value={f.nombre} onChange={cambiar("nombre")} />
            <CampoIcono icono={Phone} placeholder="Teléfono (10 dígitos, opcional)" aria-label="Teléfono" inputMode="numeric" autoComplete="tel-national" value={f.telefono} onChange={cambiar("telefono")} />
          </>
        )}
        <CampoIcono icono={Mail} type="email" placeholder="Correo electrónico" aria-label="Correo electrónico" autoComplete="email" value={f.correo} onChange={cambiar("correo")} />
        <CampoIcono icono={Lock} type={verClave ? "text" : "password"} placeholder={modo === "registro" ? "Contraseña (mínimo 8 caracteres)" : "Contraseña"} aria-label="Contraseña"
          autoComplete={modo === "registro" ? "new-password" : "current-password"} value={f.password} onChange={cambiar("password")} derecha={ojo} />
        {modo === "entrar" && (
          <div className="text-right">
            <button type="button" disabled={ocupado} onClick={() => { setModo("recuperar"); setError(""); setOk(""); }}
              className="pk-enlace">
              ¿Olvidaste tu contraseña?
            </button>
          </div>
        )}
        <Aviso tipo="ok">{ok}</Aviso>
        <Aviso>{error}</Aviso>
        <button type="submit" disabled={ocupado} className={`${btn} w-full !text-base`}>
          {enviando && <Loader2 size={18} className="animate-spin" />}
          {modo === "registro" ? "Crear mi cuenta" : "Entrar"}
        </button>
      </form>

      <div className="flex items-center gap-3" role="separator" aria-label="o">
        <span className="h-0.5 flex-1 bg-celeste" />
        <span className="text-xs font-bold text-slate-600">o</span>
        <span className="h-0.5 flex-1 bg-celeste" />
      </div>

      <button type="button" onClick={entrarConGoogle} disabled={ocupado}
        className="pk-btn-sec w-full">
        {conGoogle ? <Loader2 size={20} className="animate-spin" /> : <IconoGoogle />}
        {conGoogle ? "Conectando con Google…" : "Continuar con Google"}
      </button>

      <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-[#C5D6F2] bg-fondo p-3.5">
        <span className="flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-xl border-2 border-marino bg-dorado text-marino">
          <ShoppingBag size={22} aria-hidden="true" />
        </span>
        <p className="text-sm text-marino">
          <span className="block font-bold">Para comprar y opinar necesitas una cuenta.</span>
          Tu carrito se guarda mientras inicias sesión.
        </p>
      </div>
    </div>
  );
}

// ---------- Mis pedidos ----------
export function MisPedidos() {
  const [estado, setEstado] = useState("cargando"); // cargando | listo | error
  const [pedidos, setPedidos] = useState([]);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    setEstado("cargando");
    (async () => {
      // RLS devuelve solo los pedidos del usuario con sesión
      const { data, error } = await supabase
        .from("pedidos")
        .select("id, folio, estado, metodo_pago, total, created_at, pedido_items(id, cantidad, precio_unitario, productos(nombre))")
        .order("created_at", { ascending: false })
        .limit(50);
      if (!vivo) return;
      if (error) return setEstado("error");
      setPedidos(data ?? []);
      setEstado("listo");
    })();
    return () => { vivo = false; };
  }, [intento]);

  if (estado === "cargando") return <p role="status" className="pk-cargando"><Loader2 size={18} className="animate-spin" />Cargando tus pedidos…</p>;
  if (estado === "error") {
    return (
      <div className="space-y-3 py-4">
        <Aviso>No pudimos cargar tus pedidos.</Aviso>
        <button className={btn} onClick={() => setIntento((i) => i + 1)}>Reintentar</button>
      </div>
    );
  }
  if (!pedidos.length) {
    return <p className="pk-vacio">Aún no tienes pedidos en tu cuenta. Los que hagas con tu sesión iniciada aparecerán aquí.</p>;
  }

  return (
    <ul className="space-y-4">
      {pedidos.map((p) => {
        const [etiqueta, color] = ESTADOS[p.estado] ?? [p.estado, "bg-slate-200"];
        const avance = SEGUIMIENTO.indexOf(p.estado);
        return (
          <li key={p.id} className="pk-bloque overflow-hidden">
            <div className="border-b-2 border-dashed border-[#C5D6F2] bg-fondo px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="pocha-marca text-lg font-extrabold text-marino">{p.folio}</p>
                <span className={`pk-chip ${color}`}>{etiqueta}</span>
              </div>
              <p className="text-xs text-slate-600">{fecha(p.created_at)} · {METODOS[p.metodo_pago] ?? p.metodo_pago}</p>
            </div>
            {avance >= 0 && (
              <ol aria-label={`Seguimiento del pedido ${p.folio}`} className="flex px-2 pt-4">
                {PASOS_SEGUIMIENTO.map((texto, i) => (
                  <li key={texto} aria-current={i === avance ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1 text-center">
                    {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-[10px] h-1 w-full ${i <= avance ? "bg-rosa-marca" : "bg-[#C5D6F2]"}`} />}
                    <span aria-hidden="true" className={`relative z-10 grid h-6 w-6 place-items-center rounded-full border-2 ${i <= avance ? "border-marino bg-marino text-white" : "border-[#C5D6F2] bg-white"}`}>
                      {i <= avance && <Check size={13} strokeWidth={3.5} />}
                    </span>
                    <span className={`text-[11px] leading-tight sm:text-xs ${i <= avance ? "font-extrabold text-marino" : "font-semibold text-slate-500"}`}>
                      {texto}<span className="sr-only">{i <= avance ? " (completado)" : " (pendiente)"}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <div className="p-4">
            <ul className="space-y-1.5 text-sm text-marino">
              {(p.pedido_items ?? []).map((it) => (
                <li key={it.id} className="flex justify-between gap-3">
                  <span>{it.cantidad} × {it.productos?.nombre ?? "Producto ya no disponible"}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">{mxn(it.precio_unitario * it.cantidad)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center justify-between gap-3 border-t-2 border-celeste pt-3 text-sm font-extrabold text-marino"><span>Total (con envío)</span><span className="pocha-marca text-xl">{mxn(p.total)}</span></p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export { default as MisDatos } from "./MisDatos";

// ---------- Panel izquierdo decorativo (solo escritorio) ----------
// Ícono minimalista de Pochacco en contorno blanco (junto al logo)
function LogoPochacco({ className = "" }) {
  return (
    <svg viewBox="0 0 48 40" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 12C6 11 2 15 3 21c1 4 5 5 8 3" />
      <path d="M36 12c6-1 10 3 9 9-1 4-5 5-8 3" />
      <path d="M12 16c0-6 5-10 12-10s12 4 12 10v8c0 7-5 11-12 11S12 31 12 24z" />
      <circle cx="19" cy="22" r="1.4" fill="currentColor" />
      <circle cx="29" cy="22" r="1.4" fill="currentColor" />
      <path d="M22.5 26.5h3" />
    </svg>
  );
}

function PanelMarca({ conSesion }) {
  const [imgOk, setImgOk] = useState(true);
  return (
    <aside className="relative hidden shrink-0 overflow-hidden text-white md:block md:w-[42%]" style={{ background: AZUL }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-[20px] border-2 border-dashed border-rosa-suave/70" />

      {/* Encabezado */}
      <div className="relative z-30 px-9 pt-10">
        <p className="pocha-marca flex items-center gap-3 text-2xl font-extrabold">
          <LogoPochacco className="h-9 w-auto" />
          <span>Pochacca<span className="text-dorado">Shop</span></span>
        </p>
        <h2 className="mt-8 text-4xl font-extrabold leading-none">{conSesion ? "¡Qué gusto verte!" : "¡Bienvenido de nuevo!"}</h2>
        <span className="mt-4 block h-2 w-20 -rotate-2 rounded-full bg-rosa-marca" aria-hidden="true" />
        <p className="mt-4 max-w-xs text-base leading-relaxed text-celeste">
          {conSesion
            ? "Revisa tus pedidos y mantén tus datos de envío al día para comprar más rápido."
            : "Inicia sesión para continuar y disfrutar de beneficios exclusivos."}
        </p>
      </div>

      {/* Mascota grande, anclada a la base del panel */}
      {imgOk ? (
        <img src="/pochacco-login.webp" alt=""
          className="pointer-events-none absolute bottom-0 left-0 z-10 w-[84%] max-w-[380px] translate-x-[6%] select-none object-contain object-bottom drop-shadow-[0_12px_18px_rgba(0,0,0,0.35)] lg:translate-x-[10%]"
          draggable={false} onError={() => setImgOk(false)} />
      ) : (
        <div className="absolute bottom-10 left-1/2 z-10 flex h-48 w-48 -translate-x-1/2 items-center justify-center rounded-3xl border-2 border-dashed border-white/25 text-white/40" aria-hidden="true">
          <ShoppingBag size={56} />
        </div>
      )}
    </aside>
  );
}

// ---------- Modal ----------
export default function CuentaModal({ cerrar }) {
  const { user, perfil, cargando, cerrarSesion } = useAuth();

  useEffect(() => {
    const alTeclear = (e) => { if (e.key === "Escape") cerrar(); };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [cerrar]);

  const nombre = (perfil?.nombre || "").split(" ")[0];
  const conSesion = Boolean(supabase && !cargando && user);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" style={{ background: "rgba(11,29,58,.7)" }} onClick={cerrar}>
      <div role="dialog" aria-modal="true" aria-label="Mi cuenta"
        className="relative mx-auto flex w-full max-w-lg overflow-hidden rounded-t-[28px] border-marino bg-white sm:rounded-[28px] sm:border-[3px] md:min-h-[min(680px,92vh)] md:max-w-4xl"
        style={{ maxHeight: "92vh" }} onClick={(e) => e.stopPropagation()}>
        <button className="absolute right-3 top-3 z-20 grid h-10 w-10 place-items-center rounded-xl border-2 border-marino bg-white text-marino shadow-pk-sm focus:outline-none focus-visible:ring-4 focus-visible:ring-rosa-marca/45" aria-label="Cerrar" onClick={cerrar}><X size={20} /></button>

        <PanelMarca conSesion={conSesion} />

        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className="space-y-4 p-5 sm:p-7 md:px-10 md:py-9">
            {/* Marca compacta en móvil (el panel izquierdo solo aparece en escritorio) */}
            <p className="text-lg font-extrabold md:hidden" style={{ color: AZUL }}>Pochacca<span className="text-rosa-marca">Shop</span></p>

            <div>
              <h3 className="pr-10 text-3xl font-extrabold" style={{ color: AZUL }}>{conSesion ? (nombre ? `Hola, ${nombre}` : "Mi cuenta") : "Mi cuenta"}</h3>
              {!conSesion && <p className="mt-2 text-slate-600">Inicia sesión para continuar y disfrutar de beneficios exclusivos.</p>}
            </div>

            {!supabase ? (
              <Aviso>La tienda no está configurada. Inténtalo más tarde.</Aviso>
            ) : cargando ? (
              <p role="status" className="pk-cargando"><Loader2 size={18} className="animate-spin" />Cargando…</p>
            ) : user ? (
              // Solo se ve si algo pide iniciar sesión con una sesión ya abierta (p. ej. token vencido)
              <div className="space-y-4">
                <p className="text-sm text-slate-600">Tienes una sesión abierta como <b>{user.email}</b>. Si expiró, ciérrala y vuelve a entrar.</p>
                <button type="button" onClick={cerrarSesion} className={btn}>
                  <LogOut size={18} />Cerrar sesión
                </button>
              </div>
            ) : (
              <Acceso />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}