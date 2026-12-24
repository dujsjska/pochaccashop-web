// src/components/CuentaPrivacidad.jsx — eliminar la cuenta (api/eliminar-cuenta.js)
import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

const campo = "mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-600";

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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 sm:items-center sm:p-4" onClick={() => !borrando && cerrar()}>
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-eliminar" onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl">
        <h3 id="titulo-eliminar" className="text-xl font-extrabold text-[#0B1D3A]">¿Eliminar tu cuenta?</h3>
        <p className="mt-2 text-sm text-slate-600">Esta acción no se puede deshacer. Perderás el acceso a tu historial; anota los folios de los pedidos que sigan en curso.</p>
        <form onSubmit={enviar} className="mt-4 space-y-3" noValidate>
          <label className="block text-sm font-semibold">Escribe ELIMINAR
            <input className={campo} autoComplete="off" autoCapitalize="characters" autoFocus value={texto} onChange={(e) => { setTexto(e.target.value); setError(""); }} />
          </label>
          {conPassword ? (
            <label className="block text-sm font-semibold">Contraseña actual
              <input type="password" className={campo} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
            </label>
          ) : (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
              Confirmo que quiero eliminar la cuenta de {user.email}, a la que entro con Google.
            </label>
          )}
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={!listo || borrando}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 font-bold text-white hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-300 disabled:bg-slate-200 disabled:text-slate-500">
            {borrando && <Loader2 size={18} className="animate-spin" />}Eliminar mi cuenta
          </button>
          <button type="button" onClick={cerrar} disabled={borrando} className="block w-full text-sm font-bold text-blue-800 hover:underline">Cancelar</button>
        </form>
      </div>
    </div>
  );
}

export default function Privacidad({ onEliminada }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 text-sm text-slate-700">
        <p className="font-bold text-[#0B1D3A]">Eliminar mi cuenta</p>
        <p className="mt-2">Se borran tu perfil, direcciones, tarjetas guardadas, preferencias y reseñas.</p>
        <p className="mt-2">Tus pedidos se conservan por motivos contables, desvinculados de tu cuenta. Incluyen el nombre, teléfono y dirección de envío que usaste en cada compra.</p>
        <button type="button" onClick={() => setAbierto(true)} className="mt-4 flex items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2 font-bold text-red-700 hover:bg-red-50 focus:outline-none focus:ring-4 focus:ring-red-200">
          <Trash2 size={16} aria-hidden="true" />Eliminar mi cuenta
        </button>
      </div>
      {abierto && <ModalEliminar cerrar={() => setAbierto(false)} onEliminada={onEliminada} />}
    </div>
  );
}
