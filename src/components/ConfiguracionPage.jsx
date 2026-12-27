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
        <a href="/" onClick={(e) => alClicEnlace(e, onInicio)} className="pk-enlace">Inicio</a>
        <span aria-hidden="true">/</span>
        <span>Mi cuenta</span>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Configuración</span>
      </nav>

      <button type="button" onClick={onVolver} className="pk-accion -ml-3 mt-2 !text-sm">
        <ArrowLeft size={16} aria-hidden="true" />Volver a la tienda
      </button>

      <div className="pk-banda mt-3">
        <h1 className="text-3xl font-extrabold sm:text-4xl">Configuración</h1>
        {user && !eliminada && <p className="mt-1 break-all text-sm font-semibold text-celeste">{user.email}</p>}
      </div>

      {eliminada ? (
        <div role="status" className="pk-tarjeta mt-6 p-8 text-center">
          <p className="font-bold text-green-800">Tu cuenta fue eliminada.</p>
          <button type="button" onClick={onInicio} className="pk-btn mt-4">
            Ir al inicio
          </button>
        </div>
      ) : !supabase ? (
        <p role="alert" className="pk-aviso pk-mal mt-6">La tienda no está configurada. Inténtalo más tarde.</p>
      ) : cargando ? (
        <p role="status" className="pk-cargando mt-6"><Loader2 size={18} className="animate-spin" />Cargando…</p>
      ) : !user ? (
        <div className="pk-tarjeta mt-6 p-8 text-center">
          <p className="text-slate-600">Inicia sesión para ver la configuración de tu cuenta.</p>
          <button type="button" onClick={onEntrar} className="pk-btn mt-4">
            Iniciar sesión
          </button>
        </div>
      ) : (
        <div key={user.id} className="mt-6 grid items-start gap-4 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-6">
          <aside className="rounded-[22px] bg-marino p-2.5 md:sticky md:top-44">
            <nav aria-label="Secciones de configuración" className="grid grid-cols-2 gap-1 md:grid-cols-1">
              {SECCIONES.map(([id, texto, Icono]) => (
                <button key={id} type="button" onClick={() => setVista(id)} aria-current={vista === id ? "page" : undefined}
                  className={`flex min-h-12 items-center gap-2.5 rounded-2xl px-3 text-left text-sm font-bold leading-tight transition focus:outline-none focus-visible:ring-4 focus-visible:ring-rosa-marca/60 ${vista === id ? "bg-dorado text-marino" : "text-white hover:bg-white/10"}`}>
                  <Icono size={18} aria-hidden="true" className="shrink-0" />{texto}
                </button>
              ))}
            </nav>
            <button type="button" onClick={onCerrarSesion} className="mt-2 flex w-full items-center gap-3 rounded-2xl border-t border-white/10 px-3 py-3 text-sm font-semibold text-[#F9A8C9] hover:bg-white/10">
              <LogOut size={18} aria-hidden="true" />Cerrar sesión
            </button>
          </aside>

          <section aria-labelledby="titulo-seccion" className="pk-tarjeta min-w-0 p-4 sm:p-8">
            <h2 id="titulo-seccion" className="mb-5 border-b-2 border-celeste pb-3 text-2xl font-extrabold text-marino">{titulo}</h2>
            <div className="max-w-xl"><Contenido {...(vista === "privacidad" && { onEliminada: () => setEliminada(true) })} /></div>
          </section>
        </div>
      )}
    </main>
  );
}
