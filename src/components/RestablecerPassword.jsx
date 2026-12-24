// src/components/RestablecerPassword.jsx
// Pantalla /restablecer-password: se llega desde el enlace del correo de recuperación.
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { RUTA_CONFIGURACION } from "../hooks/useRuta";

const btn = "flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-900 hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:bg-slate-200 disabled:text-slate-500";
const campo = "mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-600";

export default function RestablecerPassword() {
  const { cargando, recuperando, verificandoEnlace, enlaceInvalido, restablecerPassword, cerrarSesion } = useAuth();
  const [f, setF] = useState({ nueva: "", repetir: "" });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (guardando) return;
    if (f.nueva.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    if (f.nueva !== f.repetir) return setError("Las contraseñas no coinciden.");
    setGuardando(true); setError("");
    const r = await restablecerPassword(f.nueva);
    if (r.error) { setError(r.error); setGuardando(false); return; }
    setListo(true);
    // replace: "Atrás" no regresa a esta pantalla
    setTimeout(() => window.location.replace(RUTA_CONFIGURACION), 1800);
  };

  // Cancelar cierra la sesión temporal que abrió el enlace
  const cancelar = async () => {
    await cerrarSesion();
    window.location.replace("/");
  };

  let contenido;
  if (listo) {
    contenido = <p role="status" className="rounded-xl bg-green-50 px-3 py-3 text-sm text-green-800">Contraseña actualizada. Te llevamos a tu cuenta…</p>;
  } else if (!supabase) {
    contenido = <p role="alert" className="rounded-xl bg-rose-50 px-3 py-3 text-sm text-red-700">La tienda no está configurada. Inténtalo más tarde.</p>;
  } else if (cargando || (verificandoEnlace && !recuperando)) {
    contenido = <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Verificando tu enlace…</p>;
  } else if (enlaceInvalido || !recuperando) {
    contenido = (
      <div className="space-y-3">
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-3 text-sm text-red-700">
          El enlace no es válido o ya expiró. Solicita uno nuevo desde “¿Olvidaste tu contraseña?” al iniciar sesión.
        </p>
        <a href="/" className={btn}>Ir al inicio</a>
      </div>
    );
  } else {
    contenido = (
      <form onSubmit={enviar} className="space-y-3" noValidate>
        {[["nueva", "Nueva contraseña (mínimo 8 caracteres)"], ["repetir", "Confirmar nueva contraseña"]].map(([k, t]) => (
          <label key={k} className="block text-sm font-semibold">{t}
            <input type="password" autoComplete="new-password" className={campo} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setError(""); }} />
          </label>
        ))}
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={guardando} className={btn}>
          {guardando && <Loader2 size={18} className="animate-spin" />}Guardar contraseña
        </button>
        <button type="button" onClick={cancelar} disabled={guardando} className="block w-full text-sm font-bold text-blue-800 hover:underline">Cancelar</button>
      </form>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4 text-slate-900" style={{ background: "#F8FAFC", fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <a href="/" className="text-lg font-extrabold text-[#0B1D3A]">Pochacca<span className="text-amber-500">Shop</span></a>
        <h1 className="mb-4 mt-3 text-2xl font-extrabold text-[#0B1D3A]">Restablecer contraseña</h1>
        {contenido}
      </div>
    </main>
  );
}
