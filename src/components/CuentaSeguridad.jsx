// Pestañas "Seguridad" y "Tarjetas" de Mi cuenta
import { useEffect, useRef, useState } from "react";
import { CreditCard, Loader2, Trash2 } from "lucide-react";
import { useAuth, mensajeError } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

const btn = "flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-900 hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:bg-slate-200 disabled:text-slate-500";
const campo = "mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-600";
const caja = "rounded-xl border border-sky-200 bg-sky-50 px-3 py-3 text-sm text-slate-700";
const Mensaje = ({ m }) => m ? <p role="status" className={`rounded-xl px-3 py-2 text-sm ${m.ok ? "bg-green-50 text-green-800" : "bg-rose-50 text-red-700"}`}>{m.texto}</p> : null;
const Girando = () => <Loader2 size={18} className="animate-spin" aria-label="Cargando" />;

export function Seguridad() {
  const { user } = useAuth();
  const vacio = { actual: "", nueva: "", repetir: "" };
  const [f, setF] = useState(vacio);
  const [m, setM] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const proveedores = user.identities?.map((i) => i.provider) ?? user.app_metadata?.providers ?? [user.app_metadata?.provider];

  if (proveedores.includes("google") && !proveedores.includes("email"))
    return <p className={caja}>Tu cuenta está vinculada con Google. Gestiona tu contraseña desde tu cuenta de Google.</p>;

  const fallo = (texto) => { setM({ texto }); setOcupado(false); };
  const enviar = async (e) => {
    e.preventDefault();
    if (ocupado) return;
    if (!f.actual) return fallo("Escribe tu contraseña actual.");
    if (f.nueva.length < 8) return fallo("La nueva contraseña debe tener al menos 8 caracteres.");
    if (f.nueva !== f.repetir) return fallo("Las contraseñas nuevas no coinciden.");
    setOcupado(true); setM(null);
    const auth = await supabase.auth.signInWithPassword({ email: user.email, password: f.actual });
    if (auth.error) return fallo(/invalid login/i.test(auth.error.message) ? "La contraseña actual es incorrecta." : mensajeError(auth.error));
    const { error } = await supabase.auth.updateUser({ password: f.nueva });
    if (error) return fallo(mensajeError(error));
    setF(vacio); setM({ ok: true, texto: "Contraseña actualizada." }); setOcupado(false);
  };

  return (
    <form onSubmit={enviar} className="space-y-3" noValidate>
      {[["actual", "Contraseña actual"], ["nueva", "Nueva contraseña"], ["repetir", "Repite la nueva contraseña"]].map(([k, t]) => (
        <label key={k} className="block text-sm font-semibold">{t}
          <input type="password" className={campo} autoComplete={k === "actual" ? "current-password" : "new-password"} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setM(null); }} />
        </label>
      ))}
      <Mensaje m={m} />
      <button type="submit" disabled={ocupado} className={btn}>{ocupado && <Girando />}Cambiar contraseña</button>
    </form>
  );
}

function cargarSdk() {
  if (window.MercadoPago) return Promise.resolve();
  return new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = "https://sdk.mercadopago.com/js/v2";
    s.onload = ok;
    s.onerror = () => { s.remove(); mal(new Error("sdk")); };
    document.head.appendChild(s);
  });
}

// Los campos sensibles son iframes de Mercado Pago: nunca pasan por nuestro código
function NuevaTarjeta({ api, alGuardar }) {
  const mpRef = useRef(null);
  const [titular, setTitular] = useState("");
  const [m, setM] = useState(null);
  const [listo, setListo] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    const campos = [];
    const llave = import.meta.env.VITE_MP_PUBLIC_KEY;
    if (!llave) { setM({ texto: "Por ahora no es posible agregar tarjetas." }); return undefined; }
    cargarSdk().then(() => {
      if (!vivo) return;
      mpRef.current = new window.MercadoPago(llave, { locale: "es-MX" });
      [["cardNumber", "mp-numero", "Número de tarjeta"], ["expirationDate", "mp-vence", "MM/AA"], ["securityCode", "mp-cvv", "CVV"]].forEach(([tipo, id, placeholder]) => {
        const c = mpRef.current.fields.create(tipo, { placeholder });
        c.mount(id);
        campos.push(c);
      });
      setListo(true);
    }).catch(() => vivo && setM({ texto: "No se pudo cargar Mercado Pago. Revisa tu conexión." }));
    return () => { vivo = false; campos.forEach((c) => c.unmount()); };
  }, []);

  const enviar = async (e) => {
    e.preventDefault();
    if (ocupado) return;
    if (titular.trim().length < 3) return setM({ texto: "Escribe el nombre del titular." });
    setOcupado(true); setM(null);
    let token;
    try { token = (await mpRef.current.fields.createCardToken({ cardholderName: titular.trim() })).id; }
    catch { setM({ texto: "Revisa el número, vencimiento y CVV." }); return setOcupado(false); }
    try { await api("POST", { token }); alGuardar(); }
    catch (err) { setM({ texto: err.message }); setOcupado(false); }
  };

  const hueco = "h-11 rounded-xl border border-slate-300 px-3";
  return (
    <form onSubmit={enviar} className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/40 p-4" noValidate>
      <div id="mp-numero" className={`${hueco} bg-white`} />
      <div className="grid grid-cols-2 gap-3">
        <div id="mp-vence" className={`${hueco} bg-white`} />
        <div id="mp-cvv" className={`${hueco} bg-white`} />
      </div>
      <label className="block text-sm font-semibold">Nombre del titular
        <input className={campo} autoComplete="cc-name" value={titular} onChange={(e) => setTitular(e.target.value)} />
      </label>
      <Mensaje m={m} />
      <button type="submit" disabled={!listo || ocupado} className={btn}>{ocupado && <Girando />}Guardar tarjeta</button>
    </form>
  );
}

export function Tarjetas() {
  const { getToken } = useAuth();
  const [lista, setLista] = useState(null);
  const [m, setM] = useState(null);
  const [nueva, setNueva] = useState(false);
  const [confirmar, setConfirmar] = useState(null);
  const [borrando, setBorrando] = useState(false);

  const api = async (method, body) => {
    const r = await fetch("/api/tarjetas", { method, headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "No pudimos completar la operación.");
    return data;
  };
  const cargar = () => api("GET").then((d) => setLista(d.tarjetas)).catch((e) => { setLista([]); setM({ texto: e.message }); });
  useEffect(() => { cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const eliminar = async (id) => {
    setBorrando(true); setM(null);
    try { await api("DELETE", { card_id: id }); setLista((l) => l.filter((t) => t.id !== id)); setM({ ok: true, texto: "Tarjeta eliminada." }); }
    catch (e) { setM({ texto: e.message }); }
    setBorrando(false); setConfirmar(null);
  };

  if (!lista) return <p className="flex justify-center py-6"><Girando /></p>;
  return (
    <div className="space-y-3">
      {!lista.length && !m && <p className={caja}>Aún no tienes tarjetas guardadas.</p>}
      {lista.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 p-3 text-sm">
          <CreditCard className="text-blue-900" />
          <p className="min-w-0 flex-1 font-bold">{t.marca} •••• {t.ultimos4}<span className="block font-normal text-slate-500">Vence {t.vence}</span></p>
          {confirmar === t.id ? (
            <span className="flex gap-3 font-bold">
              <button type="button" disabled={borrando} onClick={() => eliminar(t.id)} className="text-red-700 underline">Sí, eliminar</button>
              <button type="button" disabled={borrando} onClick={() => setConfirmar(null)} className="underline">Cancelar</button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmar(t.id)} className="flex items-center gap-1 font-bold text-red-700"><Trash2 size={16} />Eliminar</button>
          )}
        </div>
      ))}
      <Mensaje m={m} />
      {nueva
        ? <NuevaTarjeta api={api} alGuardar={() => { setNueva(false); setM({ ok: true, texto: "Tarjeta guardada." }); cargar(); }} />
        : <button type="button" className={btn} onClick={() => { setNueva(true); setM(null); }}>Agregar nueva tarjeta</button>}
    </div>
  );
}
