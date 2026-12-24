// src/lib/asistenciaApi.js — Llamadas del cliente a /api/asistencia y utilidades compartidas.
import { RUTA_CONFIGURACION } from "../hooks/useRuta";

export const MAX_MENSAJE = 2000;

export const ESTADO_TICKET = {
  abierto: ["Abierto", "bg-amber-100 text-amber-800"],
  respondido: ["Respondido", "bg-green-100 text-green-800"],
  cerrado: ["Cerrado", "bg-slate-200 text-slate-600"],
};

export const fechaHora = (iso) => (iso ? new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : "");

// Sin `body` hace GET (lista de tickets); con `body` hace POST.
export async function pedirAsistencia(getToken, body) {
  const token = await getToken();
  if (!token) throw new Error("Tu sesión expiró. Vuelve a iniciar sesión.");
  let r;
  try {
    r = await fetch("/api/asistencia", {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("No pudimos conectarnos. Revisa tu conexión.");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.ok) throw new Error(data?.error || "No pudimos procesar tu consulta. Inténtalo de nuevo.");
  return data;
}

// Abre Configuración directamente en "Mis preguntas". Usa el mismo formato de historial que useRuta,
// que escucha "popstate"; ConfiguracionPage lee `seccion` al montarse.
export function irAMisPreguntas() {
  const estado = {
    clave: Math.random().toString(36).slice(2),
    prof: (window.history.state?.prof || 0) + 1,
    seccion: "preguntas",
  };
  window.history.pushState(estado, "", RUTA_CONFIGURACION);
  window.dispatchEvent(new PopStateEvent("popstate", { state: estado }));
}
