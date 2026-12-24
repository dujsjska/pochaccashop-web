// src/components/MisPreguntas.jsx — Tickets privados del cliente (sección de Configuración).
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { pedirAsistencia, ESTADO_TICKET, MAX_MENSAJE, fechaHora } from "../lib/asistenciaApi";
import { rutaProducto } from "../hooks/useRuta";

const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
const REMITENTE = { cliente: "Tú", admin: "PochaccaShop", asistente: "Asistente" };

function Insignia({ estado }) {
  const [texto, clase] = ESTADO_TICKET[estado] ?? [estado, "bg-slate-100"];
  return <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${clase}`}>{texto}</span>;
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

  const aviso = error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
  const actualizar = (
    <button type="button" onClick={cargar} disabled={cargando} className={`inline-flex items-center gap-1 rounded text-sm font-bold text-blue-800 hover:underline disabled:opacity-50 ${foco}`}>
      <RefreshCw size={14} aria-hidden="true" className={cargando ? "animate-spin" : ""} />Actualizar
    </button>
  );

  if (ticket) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => { setAbiertoId(null); setError(""); }} className={`inline-flex items-center gap-1 rounded text-sm font-bold text-blue-800 hover:underline ${foco}`}>
            <ArrowLeft size={14} aria-hidden="true" />Todas mis preguntas
          </button>
          {actualizar}
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words font-extrabold text-[#0B1D3A]">{ticket.asunto}</p>
            {ticket.producto_id && <a href={rutaProducto(ticket.producto_id)} target="_blank" rel="noreferrer" className="break-words text-sm text-blue-800 underline">{ticket.producto_nombre}</a>}
          </div>
          <Insignia estado={ticket.estado} />
        </div>
        <ul className="space-y-2">
          {ticket.mensajes.map((m) => (
            <li key={m.id} className={`rounded-2xl px-3 py-2 text-sm ${m.remitente === "cliente" ? "ml-6 bg-[#0B1D3A] text-white" : "mr-6 bg-slate-100 text-slate-700"}`}>
              <p className="whitespace-pre-line break-words">{m.mensaje}</p>
              <p className="mt-1 text-xs opacity-70">{REMITENTE[m.remitente] ?? m.remitente} · {fechaHora(m.created_at)}</p>
            </li>
          ))}
        </ul>
        {aviso}
        {ticket.estado === "cerrado" ? (
          <p className="text-sm text-slate-500">Esta consulta está cerrada. Si necesitas algo más, abre una nueva desde la página del producto.</p>
        ) : (
          <form onSubmit={replicar} className="space-y-2">
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={MAX_MENSAJE} aria-label="Tu respuesta" placeholder="Escribe tu respuesta" className={`w-full rounded-xl border border-slate-300 p-3 text-sm ${foco}`} />
            <button type="submit" disabled={enviando || !texto.trim()} className={`flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 font-bold text-slate-900 hover:bg-amber-300 disabled:opacity-50 ${foco}`}>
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
      {cargando && !tickets.length && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando…</p>}
      {!cargando && !error && !tickets.length && <p className="text-sm text-slate-600">Todavía no tienes preguntas. Puedes hacerlas desde la página de cualquier producto.</p>}
      <ul className="space-y-2">
        {tickets.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => abrir(t)} className={`flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-left hover:border-amber-400 ${foco}`}>
              <span className="min-w-0">
                <span className="block truncate font-bold text-[#0B1D3A]">{t.asunto}</span>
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
