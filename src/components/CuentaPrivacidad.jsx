// src/components/CuentaPrivacidad.jsx — eliminar la cuenta (api/eliminar-cuenta.js)
import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

const campo = "pk-campo mt-1";

function ModalEliminar({ cerrar, onEliminada }) {
  const { user, getToken } = useAuth();
  const [texto, setTexto] = useState("");
  const [password, setPassword] = useState("");
  const [acepto, setAcepto] = useState(false);
  const [error, setError] = useState("");
  const [borrando, setBorrando] = useState(false);
  const proveedores = user.identities?.length
    ? user.identities.map((i) => i.provider)
    : user.app_metadata?.providers ?? [user.app_metadata?.provider];
  const conPassword = proveedores.includes("email");
  const listo = texto === "ELIMINAR" && (conPassword ? password.length > 0 : acepto);

  useEffect(() => {
    const alTeclear = (e) => { if (e.key === "Escape" && !borrando) cerrar(); };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [cerrar, borrando]);

  const enviar = async (e) => {
    e.preventDefault();
    if (!listo || borrando) return;
    setBorrando(true); setError("");
    try {
      const r = await fetch("/api/eliminar-cuenta", {
        method: "POST",
        headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json" },
        body: JSON.stringify(conPassword ? { confirmacion: texto, password } : { confirmacion: texto, confirmaGoogle: acepto }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "No pudimos eliminar tu cuenta.");
      onEliminada();
      await supabase.auth.signOut({ scope: "local" });
    } catch (err) {
      setError(err.message === "Failed to fetch" ? "No pudimos conectarnos. Revisa tu conexión." : err.message);
      setBorrando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-marino/70 sm:items-center sm:p-4" onClick={() => !borrando && cerrar()}>
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-eliminar" onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] border-marino bg-white p-6 sm:rounded-[28px] sm:border-[3px]">
        <h3 id="titulo-eliminar" className="text-2xl font-extrabold text-marino">¿Eliminar tu cuenta?</h3>
        <p className="pk-aviso pk-mal mt-3">Esta acción no se puede deshacer. Perderás el acceso a tu historial; anota los folios de los pedidos que sigan en curso.</p>
        <form onSubmit={enviar} className="mt-4 space-y-3" noValidate>
          <label className="pk-etiqueta">Escribe ELIMINAR
            <input className={campo} autoComplete="off" autoCapitalize="characters" autoFocus value={texto} onChange={(e) => { setTexto(e.target.value); setError(""); }} />
          </label>
          {conPassword ? (
            <label className="pk-etiqueta">Contraseña actual
              <input type="password" className={campo} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
            </label>
          ) : (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-marino" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
              Confirmo que quiero eliminar la cuenta de {user.email}, a la que entro con Google.
            </label>
          )}
          {error && <p role="alert" className="pk-aviso pk-mal">{error}</p>}
          <button type="submit" disabled={!listo || borrando}
            className="pk-btn-peligro w-full !bg-red-700 !text-white disabled:!border-slate-300 disabled:!bg-slate-200 disabled:!text-slate-500 disabled:!opacity-100">
            {borrando && <Loader2 size={18} className="animate-spin" />}Eliminar mi cuenta
          </button>
          <button type="button" onClick={cerrar} disabled={borrando} className="pk-enlace block w-full">Cancelar</button>
        </form>
      </div>
    </div>
  );
}

export default function Privacidad({ onEliminada }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border-2 border-red-200 bg-red-50/50 p-4 text-sm text-slate-700">
        <p className="pk-titulo">Eliminar mi cuenta</p>
        <p className="mt-2">Se borran tu perfil, direcciones, tarjetas guardadas, preferencias y reseñas.</p>
        <p className="mt-2">Tus pedidos se conservan por motivos contables, desvinculados de tu cuenta. Incluyen el nombre, teléfono y dirección de envío que usaste en cada compra.</p>
        <button type="button" onClick={() => setAbierto(true)} className="pk-btn-peligro mt-4">
          <Trash2 size={16} aria-hidden="true" />Eliminar mi cuenta
        </button>
      </div>
      {abierto && <ModalEliminar cerrar={() => setAbierto(false)} onEliminada={onEliminada} />}
    </div>
  );
}
