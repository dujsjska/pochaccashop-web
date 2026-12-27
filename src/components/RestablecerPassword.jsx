// src/components/RestablecerPassword.jsx
// Pantalla /restablecer-password: se llega desde el enlace del correo de recuperación.
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { RUTA_CONFIGURACION } from "../hooks/useRuta";

const btn = "pk-btn w-full";
const campo = "pk-campo mt-1";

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
    contenido = <p role="status" className="pk-aviso pk-ok">Contraseña actualizada. Te llevamos a tu cuenta…</p>;
  } else if (!supabase) {
    contenido = <p role="alert" className="pk-aviso pk-mal">La tienda no está configurada. Inténtalo más tarde.</p>;
  } else if (cargando || (verificandoEnlace && !recuperando)) {
    contenido = <p role="status" className="pk-cargando"><Loader2 size={18} className="animate-spin" />Verificando tu enlace…</p>;
  } else if (enlaceInvalido || !recuperando) {
    contenido = (
      <div className="space-y-3">
        <p role="alert" className="pk-aviso pk-mal">
          El enlace no es válido o ya expiró. Solicita uno nuevo desde “¿Olvidaste tu contraseña?” al iniciar sesión.
        </p>
        <a href="/" className={btn}>Ir al inicio</a>
      </div>
    );
  } else {
    contenido = (
      <form onSubmit={enviar} className="space-y-4" noValidate>
        {[["nueva", "Nueva contraseña (mínimo 8 caracteres)"], ["repetir", "Confirmar nueva contraseña"]].map(([k, t]) => (
          <label key={k} className="pk-etiqueta">{t}
            <input type="password" autoComplete="new-password" className={campo} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setError(""); }} />
          </label>
        ))}
        {error && <p role="alert" className="pk-aviso pk-mal">{error}</p>}
        <button type="submit" disabled={guardando} className={btn}>
          {guardando && <Loader2 size={18} className="animate-spin" />}Guardar contraseña
        </button>
        <button type="button" onClick={cancelar} disabled={guardando} className="pk-enlace block w-full">Cancelar</button>
      </form>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4 text-slate-900" style={{ background: "#F5F7FC", fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <div className="pk-tarjeta w-full max-w-md p-6 shadow-pk-rosa sm:p-8">
        <a href="/" className="pocha-marca text-xl font-extrabold text-marino">Pochacca<span className="text-rosa-marca">Shop</span></a>
        <h1 className="mb-5 mt-3 text-3xl font-extrabold leading-tight text-marino">Restablecer contraseña</h1>
        {contenido}
      </div>
    </main>
  );
}
