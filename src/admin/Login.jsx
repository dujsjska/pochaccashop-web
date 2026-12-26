// src/admin/Login.jsx
import { useState } from "react";
import { btn, campo } from "./estilos.js";

export default function Login({ entrar, errorInicial }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState(errorInicial || "");
  const [cargando, setCargando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (!clave || cargando) return;
    setCargando(true);
    setError("");
    try {
      await entrar(clave);
    } catch (err) {
      setError(err.message);
      setCargando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <form onSubmit={enviar} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-8 shadow-xl">
        <div className="text-center">
          <p className="text-2xl font-extrabold tracking-tight text-blue-900">
            Pochacca<span className="text-amber-500">Shop</span>
          </p>
          <p className="mt-1 text-sm text-slate-500">Panel de administración</p>
        </div>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          className={campo}
          placeholder="Contraseña"
          aria-label="Contraseña"
          value={clave}
          onChange={(e) => { setClave(e.target.value); setError(""); }}
        />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className={`${btn} w-full`} disabled={!clave || cargando}>{cargando ? "Verificando..." : "Entrar"}</button>
      </form>
    </div>
  );
}
