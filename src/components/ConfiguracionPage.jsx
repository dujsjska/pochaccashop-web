// src/components/ConfiguracionPage.jsx
// Vista completa /cuenta/configuracion: Mis datos, Seguridad, Tarjetas, Mis pedidos,
// Preferencias, Mis preguntas y Privacidad.
// Solo organiza; la lógica vive en CuentaModal.jsx, CuentaSeguridad.jsx,
// CuentaPreferencias.jsx, MisPreguntas.jsx y CuentaPrivacidad.jsx.
import { useState } from "react";
import { ArrowLeft, CreditCard, Loader2, Lock, LogOut, Mail, MessageCircle, ShieldCheck, ShoppingBag, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { alClicEnlace } from "../hooks/useRuta";
import { MisDatos, MisPedidos } from "./CuentaModal";
import { Seguridad, Tarjetas } from "./CuentaSeguridad";
import Preferencias from "./CuentaPreferencias";
import Privacidad from "./CuentaPrivacidad";
import MisPreguntas from "./MisPreguntas";

const SECCIONES = [
  ["datos", "Mis datos", User, MisDatos],
  ["seguridad", "Seguridad", ShieldCheck, Seguridad],
  ["tarjetas", "Tarjetas", CreditCard, Tarjetas],
  ["pedidos", "Mis pedidos", ShoppingBag, MisPedidos],
  ["preferencias", "Preferencias", Mail, Preferencias],
  ["preguntas", "Mis preguntas", MessageCircle, MisPreguntas],
  ["privacidad", "Privacidad", Lock, Privacidad],
];

export default function ConfiguracionPage({ onVolver, onInicio, onEntrar, onCerrarSesion }) {
  const { user, cargando } = useAuth();
  const [vista, setVista] = useState(() => (window.history.state?.seccion === "preguntas" ? "preguntas" : "datos"));
  const [eliminada, setEliminada] = useState(false);
  const [, titulo, , Contenido] = SECCIONES.find(([id]) => id === vista);

  return (
    <main className="mx-auto min-h-[60vh] max-w-5xl px-4 py-6">
      <nav aria-label="Ruta de navegación" className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
        <a href="/" onClick={(e) => alClicEnlace(e, onInicio)} className="font-bold text-blue-800 hover:underline">Inicio</a>
        <span aria-hidden="true">/</span>
        <span>Mi cuenta</span>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Configuración</span>
      </nav>

      <button type="button" onClick={onVolver} className="mt-3 flex items-center gap-2 text-sm font-bold text-blue-800 hover:underline">
        <ArrowLeft size={16} aria-hidden="true" />Volver a la tienda
      </button>

      <h1 className="mt-4 text-3xl font-extrabold text-[#0B1D3A]">Configuración</h1>

      {eliminada ? (
        <div role="status" className="mt-6 rounded-3xl border border-green-200 bg-green-50 p-8 text-center">
          <p className="font-bold text-green-800">Tu cuenta fue eliminada.</p>
          <button type="button" onClick={onInicio} className="mt-4 rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-900 hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300">
            Ir al inicio
          </button>
        </div>
      ) : !supabase ? (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">La tienda no está configurada. Inténtalo más tarde.</p>
      ) : cargando ? (
        <p className="flex items-center gap-2 py-8 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando…</p>
      ) : !user ? (
        <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-slate-600">Inicia sesión para ver la configuración de tu cuenta.</p>
          <button type="button" onClick={onEntrar} className="mt-4 rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-900 hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300">
            Iniciar sesión
          </button>
        </div>
      ) : (
        <div key={user.id} className="mt-6 grid items-start gap-4 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-6">
          <aside className="rounded-3xl bg-[#0B1D3A] p-3">
            <p className="truncate px-3 py-2 text-xs text-sky-300">{user.email}</p>
            <nav aria-label="Secciones de configuración" className="grid grid-cols-2 gap-1 md:grid-cols-1">
              {SECCIONES.map(([id, texto, Icono]) => (
                <button key={id} type="button" onClick={() => setVista(id)} aria-current={vista === id ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-bold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60 ${vista === id ? "bg-amber-400 text-[#0B1D3A]" : "text-white hover:bg-white/10"}`}>
                  <Icono size={18} aria-hidden="true" className="shrink-0" />{texto}
                </button>
              ))}
            </nav>
            <button type="button" onClick={onCerrarSesion} className="mt-2 flex w-full items-center gap-3 rounded-2xl border-t border-white/10 px-3 py-3 text-sm font-semibold text-[#F9A8C9] hover:bg-white/10">
              <LogOut size={18} aria-hidden="true" />Cerrar sesión
            </button>
          </aside>

          <section aria-labelledby="titulo-seccion" className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 sm:p-8">
            <h2 id="titulo-seccion" className="mb-4 text-xl font-extrabold text-[#0B1D3A]">{titulo}</h2>
            <div className="max-w-xl"><Contenido {...(vista === "privacidad" && { onEliminada: () => setEliminada(true) })} /></div>
          </section>
        </div>
      )}
    </main>
  );
}
