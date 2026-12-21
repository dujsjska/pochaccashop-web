// src/components/CuentaModal.jsx
// Modal de cuenta (split-card): iniciar sesión / crear cuenta / Google, y para clientes con sesión "Mis pedidos" y "Mis datos".
import { useEffect, useState } from "react";
import { X, Loader2, LogOut, Mail, Lock, Eye, EyeOff, User, Phone, ShoppingBag, Heart, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { Seguridad, Tarjetas } from "./CuentaSeguridad";

const AZUL = "#0B1D3A";
const btn = "rounded-xl bg-amber-400 text-slate-900 font-bold px-5 py-3 transition hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed";
const campo = "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600";
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n) || 0);
const fecha = (iso) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });

const ESTADOS = {
  pendiente: ["Pendiente de pago", "bg-amber-100 text-amber-800"],
  pagado: ["Pagado", "bg-green-100 text-green-800"],
  enviado: ["Enviado", "bg-blue-100 text-blue-800"],
  cancelado: ["Cancelado", "bg-red-100 text-red-800"],
};
const METODOS = { spei: "Transferencia SPEI", tarjeta: "Tarjeta / OXXO (Mercado Pago)" };

function Aviso({ tipo = "error", children }) {
  if (!children) return null;
  const estilo = tipo === "ok" ? "bg-green-50 text-green-800 border-green-200" : "bg-red-50 text-red-700 border-red-200";
  return <p role={tipo === "ok" ? "status" : "alert"} className={`rounded-xl border px-3 py-2 text-sm ${estilo}`}>{children}</p>;
}

// Pestañas compactas (pedidos, datos, seguridad, tarjetas)
function Pestanas({ valor, cambiar, opciones }) {
  return (
    <div role="tablist" className="flex gap-1 rounded-xl bg-slate-100 p-1">
      {opciones.map(([id, texto]) => (
        <button key={id} type="button" role="tab" aria-selected={valor === id} onClick={() => cambiar(id)}
          className={`flex-1 rounded-lg px-1.5 py-2 text-sm font-bold transition ${valor === id ? "bg-white text-blue-800 shadow" : "text-slate-600 hover:text-blue-800"}`}>
          {texto}
        </button>
      ))}
    </div>
  );
}

// Selector tipo píldora (Iniciar sesión / Crear cuenta)
function PestanasPildora({ valor, cambiar, opciones }) {
  return (
    <div role="tablist" className="flex rounded-full border border-slate-200 bg-white">
      {opciones.map(([id, texto]) => {
        const activo = valor === id;
        return (
          <button key={id} type="button" role="tab" aria-selected={activo} onClick={() => cambiar(id)}
            className={`flex-1 rounded-full px-3 py-3 text-sm font-bold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${activo ? "text-white" : "text-slate-700 hover:text-blue-900"}`}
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
    <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-blue-600">
      <span className="flex w-12 shrink-0 items-center justify-center text-white" style={{ background: AZUL }}>
        <Icono size={20} aria-hidden="true" />
      </span>
      <input className="min-w-0 flex-1 bg-transparent px-3 py-3 outline-none placeholder:text-slate-400" {...props} />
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

// ---------- Acceso (login / registro / Google) ----------
function Acceso() {
  const { iniciarSesion, registrar, iniciarConGoogle } = useAuth();
  const [modo, setModo] = useState("entrar"); // entrar | registro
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
      className="flex w-11 shrink-0 items-center justify-center text-slate-500 hover:text-blue-900 focus:outline-none focus-visible:text-blue-900">
      {verClave ? <EyeOff size={20} /> : <Eye size={20} />}
    </button>
  );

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
        <Aviso tipo="ok">{ok}</Aviso>
        <Aviso>{error}</Aviso>
        <button type="submit" disabled={ocupado} className={`${btn} flex w-full items-center justify-center gap-2 py-3.5 text-lg`}>
          {enviando && <Loader2 size={18} className="animate-spin" />}
          {modo === "registro" ? "Crear mi cuenta" : "Entrar"}
        </button>
      </form>

      <div className="flex items-center gap-3" role="separator" aria-label="o">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-600">o</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <button type="button" onClick={entrarConGoogle} disabled={ocupado}
        className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-800 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-60">
        {conGoogle ? <Loader2 size={20} className="animate-spin" /> : <IconoGoogle />}
        {conGoogle ? "Conectando con Google…" : "Continuar con Google"}
      </button>

      <div className="flex items-center gap-4 rounded-2xl bg-amber-50 p-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-400" style={{ color: AZUL }}>
          <ShoppingBag size={22} aria-hidden="true" />
        </span>
        <p className="text-sm text-slate-700">
          <span className="block">Para comprar y opinar necesitas una cuenta.</span>
          Tu carrito se guarda mientras inicias sesión.
        </p>
      </div>
    </div>
  );
}

// ---------- Mis pedidos ----------
function MisPedidos() {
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

  if (estado === "cargando") return <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando tus pedidos…</p>;
  if (estado === "error") {
    return (
      <div className="space-y-3 py-4">
        <Aviso>No pudimos cargar tus pedidos.</Aviso>
        <button className={btn} onClick={() => setIntento((i) => i + 1)}>Reintentar</button>
      </div>
    );
  }
  if (!pedidos.length) {
    return <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Aún no tienes pedidos en tu cuenta. Los que hagas con tu sesión iniciada aparecerán aquí.</p>;
  }

  return (
    <ul className="space-y-3">
      {pedidos.map((p) => {
        const [etiqueta, color] = ESTADOS[p.estado] ?? [p.estado, "bg-slate-100 text-slate-700"];
        return (
          <li key={p.id} className="rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-extrabold">{p.folio}</p>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${color}`}>{etiqueta}</span>
            </div>
            <p className="text-xs text-slate-500">{fecha(p.created_at)} · {METODOS[p.metodo_pago] ?? p.metodo_pago}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {(p.pedido_items ?? []).map((it) => (
                <li key={it.id} className="flex justify-between gap-3">
                  <span>{it.cantidad} × {it.productos?.nombre ?? "Producto ya no disponible"}</span>
                  <span className="text-slate-600">{mxn(it.precio_unitario * it.cantidad)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between border-t pt-2 text-sm font-extrabold"><span>Total (con envío)</span><span>{mxn(p.total)}</span></p>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Mis datos (perfil y datos de envío) ----------
function MisDatos() {
  const { user, perfil, actualizarPerfil } = useAuth();
  const [f, setF] = useState({ nombre: "", telefono: "", direccion: "" });
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (perfil) setF({ nombre: perfil.nombre ?? "", telefono: perfil.telefono ?? "", direccion: perfil.direccion ?? "" });
  }, [perfil?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiar = (k) => (e) => { setF({ ...f, [k]: k === "telefono" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value }); setError(""); setOk(""); };

  const guardar = async (e) => {
    e.preventDefault();
    if (guardando) return;
    const nombre = f.nombre.replace(/\s+/g, " ").trim();
    if (nombre && nombre.length < 3) return setError("Escribe tu nombre completo.");
    if (f.telefono && f.telefono.length !== 10) return setError("El teléfono debe tener 10 dígitos.");
    setGuardando(true);
    const r = await actualizarPerfil({ nombre, telefono: f.telefono, direccion: f.direccion.trim() });
    if (!r.error) await supabase.auth.updateUser({ data: { nombre } });
    setGuardando(false);
    if (r.error) setError(r.error); else setOk("Datos guardados. Se usarán para autocompletar tu próxima compra.");
  };

  if (!perfil) return <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando…</p>;

  return (
    <form onSubmit={guardar} className="space-y-3" noValidate>
      <label className="block text-sm font-semibold">Correo
        <input className={`${campo} mt-1 bg-slate-50 text-slate-500`} value={user?.email ?? ""} readOnly aria-label="Correo (no editable)" />
      </label>
      <label className="block text-sm font-semibold">Nombre completo
        <input className={`${campo} mt-1 font-normal`} autoComplete="name" value={f.nombre} onChange={cambiar("nombre")} />
      </label>
      <label className="block text-sm font-semibold">Teléfono (10 dígitos)
        <input className={`${campo} mt-1 font-normal`} inputMode="numeric" autoComplete="tel-national" value={f.telefono} onChange={cambiar("telefono")} />
      </label>
      <label className="block text-sm font-semibold">Dirección de envío
        <textarea className={`${campo} mt-1 font-normal`} rows={3} maxLength={300} autoComplete="street-address"
          placeholder="Calle, número, colonia, ciudad, estado y C.P." value={f.direccion} onChange={cambiar("direccion")} />
      </label>
      <Aviso tipo="ok">{ok}</Aviso>
      <Aviso>{error}</Aviso>
      <button type="submit" disabled={guardando} className={`${btn} flex w-full items-center justify-center gap-2`}>
        {guardando && <Loader2 size={18} className="animate-spin" />}Guardar cambios
      </button>
    </form>
  );
}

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

// Nubes sutiles, un tono más claro que el fondo, detrás de la mascota
function NubesFondo() {
  return (
    <svg viewBox="0 0 400 260" className="pointer-events-none absolute bottom-0 left-0 z-0 w-full" aria-hidden="true">
      <g fill="#142a50">
        <path d="M-20 250c0-34 24-58 56-58 6-30 34-50 66-50 26 0 48 14 58 34 8-4 16-6 26-6 30 0 54 24 54 54v76H-20z" />
        <path d="M200 260c0-28 20-48 46-48 4-24 26-42 54-42 22 0 40 12 48 28 6-3 14-5 22-5 26 0 46 20 46 46v61H200z" />
      </g>
      <g fill="#1a3560" opacity=".7">
        <path d="M60 260c0-22 16-38 38-38 4-18 20-30 40-30 16 0 30 9 36 21 5-2 11-3 17-3 20 0 36 16 36 36v14H60z" />
      </g>
    </svg>
  );
}

function PanelMarca({ conSesion }) {
  const [imgOk, setImgOk] = useState(true);
  return (
    <aside className="relative hidden shrink-0 overflow-hidden text-white md:block md:w-[44%]" style={{ background: AZUL }}>
      <NubesFondo />

      {/* Corazones y destellos en contorno, repartidos por el panel */}
      <Heart size={28} strokeWidth={1.8} className="absolute left-[9%] top-[40%] z-10 text-white/80" aria-hidden="true" />
      <Heart size={28} strokeWidth={1.8} className="absolute right-[24%] top-[47%] z-10 text-amber-400" aria-hidden="true" />
      <Heart size={16} strokeWidth={1.8} className="absolute left-[44%] top-[56%] z-10 text-white/40" aria-hidden="true" />
      <Sparkles size={28} strokeWidth={1.6} className="absolute bottom-[8%] left-[8%] z-10 text-white/80" aria-hidden="true" />
      <Sparkles size={16} strokeWidth={1.6} className="absolute right-[30%] top-[33%] z-10 text-amber-400/80" aria-hidden="true" />
      <Sparkles size={16} strokeWidth={1.6} className="absolute left-[30%] top-[62%] z-10 text-white/50" aria-hidden="true" />

      {/* Encabezado */}
      <div className="relative z-30 flex flex-col items-center px-8 pb-0 pt-12 pr-14 text-center lg:pr-20">
        <p className="flex items-center justify-center gap-3 text-3xl font-extrabold tracking-tight">
          <LogoPochacco className="h-9 w-auto" />
          <span>Pochacca<span className="text-amber-400">Shop</span></span>
        </p>
        <span className="mt-4 h-[3px] w-14 rounded-full bg-amber-400" aria-hidden="true" />
        <h2 className="mt-8 text-2xl font-extrabold">{conSesion ? "¡Qué gusto verte!" : "¡Bienvenido de nuevo!"}</h2>
        <p className="mt-3 max-w-xs text-base leading-relaxed text-slate-200">
          {conSesion
            ? "Revisa tus pedidos y mantén tus datos de envío al día para comprar más rápido."
            : "Inicia sesión para continuar y disfrutar de beneficios exclusivos."}
        </p>
      </div>

      {/* Mascota grande, anclada a la base del panel */}
      {imgOk ? (
        <img src="/pochacco-login.png" alt=""
          className="pointer-events-none absolute bottom-0 left-0 z-10 w-[84%] max-w-[380px] translate-x-[6%] select-none object-contain object-bottom drop-shadow-[0_12px_18px_rgba(0,0,0,0.35)] lg:translate-x-[10%]"
          draggable={false} onError={() => setImgOk(false)} />
      ) : (
        <div className="absolute bottom-10 left-1/2 z-10 flex h-48 w-48 -translate-x-1/2 items-center justify-center rounded-3xl border-2 border-dashed border-white/25 text-white/40" aria-hidden="true">
          <ShoppingBag size={56} />
        </div>
      )}

      {/* Curva divisoria en "S": relleno blanco que se funde con el formulario + borde dorado */}
      <svg className="pointer-events-none absolute inset-y-0 -right-px z-20 h-full w-20 lg:w-28" viewBox="0 0 100 800" preserveAspectRatio="none" aria-hidden="true">
        <path d="M72 0 C92 110 92 220 58 330 C24 440 14 540 44 640 C60 705 52 760 30 800 L100 800 L100 0 Z" fill="#ffffff" />
        <path d="M72 0 C92 110 92 220 58 330 C24 440 14 540 44 640 C60 705 52 760 30 800" fill="none" stroke="#FFC107" strokeWidth="3.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </aside>
  );
}

// ---------- Modal ----------
export default function CuentaModal({ cerrar }) {
  const { user, perfil, cargando, cerrarSesion } = useAuth();
  const [vista, setVista] = useState("pedidos"); // pedidos | datos | seguridad | tarjetas

  useEffect(() => {
    const alTeclear = (e) => { if (e.key === "Escape") cerrar(); };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [cerrar]);

  const nombre = (perfil?.nombre || "").split(" ")[0];
  const conSesion = Boolean(supabase && !cargando && user);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" style={{ background: "rgba(15,23,42,.6)" }} onClick={cerrar}>
      <div role="dialog" aria-modal="true" aria-label="Mi cuenta"
        className="relative mx-auto flex w-full max-w-lg overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl md:min-h-[min(680px,92vh)] md:max-w-4xl"
        style={{ maxHeight: "92vh" }} onClick={(e) => e.stopPropagation()}>
        <button className="absolute right-3 top-3 z-20 rounded-full bg-white p-2 text-slate-800 shadow focus:outline-none focus:ring-4 focus:ring-blue-300" aria-label="Cerrar" onClick={cerrar}><X size={20} /></button>

        <PanelMarca conSesion={conSesion} />

        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className="space-y-4 p-6 md:px-10 md:py-10">
            {/* Marca compacta en móvil (el panel izquierdo solo aparece en escritorio) */}
            <p className="text-lg font-extrabold md:hidden" style={{ color: AZUL }}>Pochacca<span className="text-amber-500">Shop</span></p>

            <div className="md:text-center">
              <h3 className="pr-10 text-3xl font-extrabold md:pr-0 md:text-4xl" style={{ color: AZUL }}>{conSesion ? (nombre ? `Hola, ${nombre}` : "Mi cuenta") : "Mi cuenta"}</h3>
              {!conSesion && <p className="mt-2 text-slate-600">Inicia sesión para continuar y disfrutar de beneficios exclusivos.</p>}
            </div>

            {!supabase ? (
              <Aviso>La tienda no está configurada. Inténtalo más tarde.</Aviso>
            ) : cargando ? (
              <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando…</p>
            ) : user ? (
              <>
                <p className="-mt-2 text-sm text-slate-500 md:text-center">{user.email}</p>
                <Pestanas valor={vista} cambiar={setVista} opciones={[["pedidos", "Mis pedidos"], ["datos", "Mis datos"], ["seguridad", "Seguridad"], ["tarjetas", "Tarjetas"]]} />
                {vista === "pedidos" && <MisPedidos />}
                {vista === "datos" && <MisDatos />}
                {vista === "seguridad" && <Seguridad />}
                {vista === "tarjetas" && <Tarjetas />}
                <button onClick={async () => { await cerrarSesion(); cerrar(); }} className="flex items-center gap-2 text-sm font-semibold text-blue-700 underline">
                  <LogOut size={16} />Cerrar sesión
                </button>
              </>
            ) : (
              <Acceso />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
