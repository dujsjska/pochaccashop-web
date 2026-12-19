// src/components/CuentaModal.jsx
// Modal de cuenta: iniciar sesión / crear cuenta, y para clientes con sesión "Mis pedidos" y "Mis datos".
import { useEffect, useState } from "react";
import { X, Loader2, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

const btn = "rounded-xl bg-amber-400 text-slate-900 font-bold px-5 py-3 transition hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed";
const campo = "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600";
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CLAVE_PEDIDOS = "pochacca-pedidos"; // folios guardados en este navegador (compras como invitado)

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

function Pestanas({ valor, cambiar, opciones }) {
  return (
    <div role="tablist" className="flex gap-1 rounded-xl bg-slate-100 p-1">
      {opciones.map(([id, texto]) => (
        <button key={id} role="tab" aria-selected={valor === id} onClick={() => cambiar(id)}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold transition ${valor === id ? "bg-white text-blue-800 shadow" : "text-slate-600 hover:text-blue-800"}`}>
          {texto}
        </button>
      ))}
    </div>
  );
}

// ---------- Acceso (login / registro) ----------
function Acceso() {
  const { iniciarSesion, registrar } = useAuth();
  const [modo, setModo] = useState("entrar"); // entrar | registro
  const [f, setF] = useState({ nombre: "", telefono: "", correo: "", password: "" });
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [enviando, setEnviando] = useState(false);
  const cambiar = (k) => (e) => { setF({ ...f, [k]: k === "telefono" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value }); setError(""); };

  const enviar = async (e) => {
    e.preventDefault();
    if (enviando) return;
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

  return (
    <form onSubmit={enviar} className="space-y-3" noValidate>
      <Pestanas valor={modo} cambiar={(m) => { setModo(m); setError(""); setOk(""); }} opciones={[["entrar", "Iniciar sesión"], ["registro", "Crear cuenta"]]} />
      {modo === "registro" && (
        <>
          <input className={campo} placeholder="Nombre completo" aria-label="Nombre completo" autoComplete="name" value={f.nombre} onChange={cambiar("nombre")} />
          <input className={campo} placeholder="Teléfono (10 dígitos, opcional)" aria-label="Teléfono" inputMode="numeric" autoComplete="tel-national" value={f.telefono} onChange={cambiar("telefono")} />
        </>
      )}
      <input className={campo} type="email" placeholder="Correo electrónico" aria-label="Correo electrónico" autoComplete="email" value={f.correo} onChange={cambiar("correo")} />
      <input className={campo} type="password" placeholder={modo === "registro" ? "Contraseña (mínimo 8 caracteres)" : "Contraseña"} aria-label="Contraseña"
        autoComplete={modo === "registro" ? "new-password" : "current-password"} value={f.password} onChange={cambiar("password")} />
      <Aviso tipo="ok">{ok}</Aviso>
      <Aviso>{error}</Aviso>
      <button type="submit" disabled={enviando} className={`${btn} flex w-full items-center justify-center gap-2`}>
        {enviando && <Loader2 size={18} className="animate-spin" />}
        {modo === "registro" ? "Crear mi cuenta" : "Entrar"}
      </button>
      <p className="text-xs text-slate-500">¿Prefieres no registrarte? Puedes comprar como invitado desde tu carrito.</p>
    </form>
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

// ---------- Consulta por folio (invitados; datos guardados solo en este navegador) ----------
function ConsultaFolio() {
  const [folio, setFolio] = useState("");
  const [mensaje, setMensaje] = useState("");
  const consultar = () => {
    let lista = [];
    try { lista = JSON.parse(localStorage.getItem(CLAVE_PEDIDOS)) ?? []; } catch { /* sin datos */ }
    const p = lista.find((x) => x.folio === folio.trim().toUpperCase());
    setMensaje(p ? `${p.folio}: pedido registrado el ${p.fecha} por ${mxn(p.total)}.` : "No encontramos ese folio en este navegador.");
  };
  return (
    <div className="space-y-2 border-t pt-4">
      <p className="font-bold">Consultar un pedido como invitado</p>
      <div className="flex gap-2">
        <input className={campo} placeholder="Folio, ej. PS-A1B2C" aria-label="Folio" value={folio} onChange={(e) => setFolio(e.target.value)} />
        <button type="button" className={btn} onClick={consultar}>Buscar</button>
      </div>
      {mensaje && <p role="status" className="text-sm">{mensaje}</p>}
    </div>
  );
}

// ---------- Modal ----------
export default function CuentaModal({ cerrar }) {
  const { user, perfil, cargando, cerrarSesion } = useAuth();
  const [vista, setVista] = useState("pedidos"); // pedidos | datos

  useEffect(() => {
    const alTeclear = (e) => { if (e.key === "Escape") cerrar(); };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [cerrar]);

  const nombre = (perfil?.nombre || "").split(" ")[0];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" style={{ background: "rgba(15,23,42,.6)" }} onClick={cerrar}>
      <div role="dialog" aria-modal="true" aria-label="Mi cuenta" className="relative w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white sm:rounded-3xl" style={{ maxHeight: "92vh" }} onClick={(e) => e.stopPropagation()}>
        <button className="absolute right-3 top-3 z-10 rounded-full bg-white p-2 shadow" aria-label="Cerrar" onClick={cerrar}><X size={20} /></button>
        <div className="space-y-4 p-6">
          <h3 className="pr-10 text-2xl font-extrabold">{user ? (nombre ? `Hola, ${nombre}` : "Mi cuenta") : "Mi cuenta"}</h3>

          {!supabase ? (
            <Aviso>La tienda no está configurada. Inténtalo más tarde.</Aviso>
          ) : cargando ? (
            <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando…</p>
          ) : user ? (
            <>
              <p className="-mt-2 text-sm text-slate-500">{user.email}</p>
              <Pestanas valor={vista} cambiar={setVista} opciones={[["pedidos", "Mis pedidos"], ["datos", "Mis datos"]]} />
              {vista === "pedidos" ? <MisPedidos /> : <MisDatos />}
              <button onClick={async () => { await cerrarSesion(); cerrar(); }} className="flex items-center gap-2 text-sm font-semibold text-blue-700 underline">
                <LogOut size={16} />Cerrar sesión
              </button>
            </>
          ) : (
            <>
              <Acceso />
              <ConsultaFolio />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
