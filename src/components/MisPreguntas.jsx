// src/components/MisPreguntas.jsx — Tickets privados del cliente (sección de Configuración).
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { pedirAsistencia, ESTADO_TICKET, MAX_MENSAJE, fechaHora } from "../lib/asistenciaApi";
import { rutaProducto } from "../hooks/useRuta";

const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-rosa-marca/45";
const REMITENTE = { cliente: "Tú", admin: "PochaccaShop", asistente: "Asistente" };

function Insignia({ estado }) {
  const [texto, clase] = ESTADO_TICKET[estado] ?? [estado, "bg-slate-100"];
  return <span className={`shrink-0 rounded-full border-2 border-marino px-2.5 py-0.5 text-xs font-extrabold ${clase}`}>{texto}</span>;
}

export default function MisPreguntas() {
  const { getToken } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [abiertoId, setAbiertoId] = useState(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const d = await pedirAsistencia(getToken);
      setTickets(d.tickets ?? []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [getToken]);
  useEffect(() => { cargar(); }, [cargar]);

  const ticket = tickets.find((t) => t.id === abiertoId);

  const abrir = (t) => {
    setAbiertoId(t.id);
    setTexto("");
    setError("");
    if (!t.no_leidos) return;
    pedirAsistencia(getToken, { accion: "marcar_leido", ticket_id: t.id })
      .then(() => setTickets((l) => l.map((x) => (x.id === t.id ? { ...x, no_leidos: 0 } : x))))
      .catch(() => {});
  };

  const replicar = async (e) => {
    e.preventDefault();
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    setError("");
    try {
      const d = await pedirAsistencia(getToken, { ticket_id: ticket.id, mensaje: texto.trim() });
      setTickets((l) => l.map((x) => (x.id === d.ticket.id ? { ...d.ticket, no_leidos: 0 } : x)));
      setTexto("");
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const aviso = error && <p role="alert" className="pk-aviso pk-mal">{error}</p>;
  const actualizar = (
    <button type="button" onClick={cargar} disabled={cargando} className="pk-accion !text-sm">
      <RefreshCw size={14} aria-hidden="true" className={cargando ? "animate-spin" : ""} />Actualizar
    </button>
  );

  if (ticket) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => { setAbiertoId(null); setError(""); }} className="pk-accion !text-sm">
            <ArrowLeft size={14} aria-hidden="true" />Todas mis preguntas
          </button>
          {actualizar}
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="pk-titulo break-words">{ticket.asunto}</p>
            {ticket.producto_id && <a href={rutaProducto(ticket.producto_id)} target="_blank" rel="noreferrer" className="pk-enlace break-words">{ticket.producto_nombre}</a>}
          </div>
          <Insignia estado={ticket.estado} />
        </div>
        <ul className="space-y-2">
          {ticket.mensajes.map((m) => (
            <li key={m.id} className={`rounded-2xl px-3 py-2 text-sm ${m.remitente === "cliente" ? "ml-6 rounded-br-md bg-marino text-white" : "mr-6 rounded-bl-md border-2 border-celeste bg-fondo text-marino"}`}>
              <p className="whitespace-pre-line break-words">{m.mensaje}</p>
              <p className="mt-1 text-xs opacity-70">{REMITENTE[m.remitente] ?? m.remitente} · {fechaHora(m.created_at)}</p>
            </li>
          ))}
        </ul>
        {aviso}
        {ticket.estado === "cerrado" ? (
          <p className="pk-vacio">Esta consulta está cerrada. Si necesitas algo más, abre una nueva desde la página del producto.</p>
        ) : (
          <form onSubmit={replicar} className="space-y-2">
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={MAX_MENSAJE} aria-label="Tu respuesta" placeholder="Escribe tu respuesta" className="pk-campo !text-sm" />
            <button type="submit" disabled={enviando || !texto.trim()} className="pk-btn">
              {enviando && <Loader2 size={16} className="animate-spin" />}Enviar
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {actualizar}
      {aviso}
      {cargando && !tickets.length && <p role="status" className="pk-cargando"><Loader2 size={18} className="animate-spin" />Cargando…</p>}
      {!cargando && !error && !tickets.length && <p className="pk-vacio">Todavía no tienes preguntas. Puedes hacerlas desde la página de cualquier producto.</p>}
      <ul className="space-y-2">
        {tickets.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => abrir(t)} className={`pk-bloque flex w-full items-center justify-between gap-3 p-3 text-left transition hover:border-marino ${foco}`}>
              <span className="min-w-0">
                <span className="block truncate font-extrabold text-marino">{t.asunto}</span>
                <span className="block truncate text-xs text-slate-500">{t.producto_nombre ? `${t.producto_nombre} · ` : ""}{fechaHora(t.updated_at)}</span>
                {t.no_leidos > 0 && <span className="mt-1 inline-block rounded-full bg-pink-100 px-2 py-0.5 text-xs font-bold text-pink-700">Nueva respuesta</span>}
              </span>
              <Insignia estado={t.estado} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
