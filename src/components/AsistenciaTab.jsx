// src/components/AsistenciaTab.jsx — Pestaña "Asistencia" del panel (api/admin-asistencia.js).
import { useCallback, useEffect, useRef, useState } from "react";

const FILTROS = [["", "Todos"], ["abierto", "Abiertos"], ["respondido", "Respondidos"], ["cerrado", "Cerrados"]];
const COLOR = { abierto: "bg-amber-100 text-amber-800", respondido: "bg-green-100 text-green-800", cerrado: "bg-slate-200 text-slate-700" };
const ETIQUETA = { abierto: "Abierto", respondido: "Respondido", cerrado: "Cerrado" };
const fecha = (iso) => (iso ? new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : "");
const btn = "rounded-xl bg-amber-400 px-4 py-2 font-bold text-slate-900 hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500";
const btnLinea = "rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold hover:border-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:opacity-50";

// `peticion` = { query } para GET o { body } para POST
export async function llamarAsistencia(password, { query = "", body } = {}) {
  const r = await fetch(`/api/admin-asistencia${query}`, {
    method: body ? "POST" : "GET",
    headers: { "x-admin-password": password, ...(body && { "Content-Type": "application/json" }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.ok) throw Object.assign(new Error(data?.error || `Error ${r.status}`), { status: r.status });
  return data;
}

export default function AsistenciaTab({ pedir, avisar, alContar }) {
  const [tickets, setTickets] = useState([]);
  const [filtro, setFiltro] = useState("abierto");
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [sel, setSel] = useState(null); // ticket abierto (copia, para no perderlo al cambiar de filtro)
  const [borradores, setBorradores] = useState({}); // respuesta sin enviar, por ticket
  const [guardando, setGuardando] = useState(false);
  const turno = useRef(0); // descarta respuestas viejas si se cambia rápido de filtro
  const fin = useRef(null);

  const cargar = useCallback(async (desde = 0) => {
    const mio = ++turno.current;
    setCargando(true);
    setError("");
    try {
      const q = new URLSearchParams({ desde: String(desde) });
      if (filtro) q.set("estado", filtro);
      const d = await pedir({ query: `?${q}` });
      if (mio !== turno.current) return;
      setTickets((l) => (desde ? [...l, ...d.tickets.filter((t) => !l.some((x) => x.id === t.id))] : d.tickets));
      setSel((s) => (s ? d.tickets.find((t) => t.id === s.id) ?? s : s));
      setHayMas(d.hay_mas);
      alContar(d.abiertos);
    } catch (e) {
      if (mio === turno.current) setError(e.message);
    } finally {
      if (mio === turno.current) setCargando(false);
    }
  }, [pedir, filtro, alContar]);
  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => { fin.current?.scrollIntoView({ block: "nearest" }); }, [sel?.id, sel?.mensajes.length]);

  const texto = sel ? borradores[sel.id] ?? "" : "";

  const actualizar = async (cambios) => {
    const id = sel.id;
    setGuardando(true);
    try {
      const d = await pedir({ body: { ticket_id: id, ...cambios } });
      const aplicar = (t) => ({ ...t, ...d.ticket, mensajes: d.mensaje ? [...t.mensajes, d.mensaje] : t.mensajes });
      setSel((s) => (s?.id === id ? aplicar(s) : s));
      if (cambios.mensaje) {
        setBorradores((b) => ({ ...b, [id]: "" }));
        avisar(d.correo_enviado ? "Respuesta enviada y correo avisado" : "Respuesta guardada, pero no salió el correo", !d.correo_enviado);
      } else {
        avisar(cambios.estado === "cerrado" ? "Ticket cerrado" : "Ticket reabierto");
      }
      cargar();
    } catch (e) {
      avisar(e.message, true);
    } finally {
      setGuardando(false);
    }
  };

  const responder = (e) => {
    e.preventDefault();
    if (texto.trim() && !guardando) actualizar({ mensaje: texto.trim() });
  };

  const cerrar = () => {
    const mensaje = texto.trim();
    if (!window.confirm(mensaje ? "¿Enviar la respuesta y cerrar el ticket?" : "¿Cerrar este ticket? El cliente ya no podrá escribir en él.")) return;
    actualizar({ estado: "cerrado", ...(mensaje && { mensaje }) });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {FILTROS.map(([id, t]) => (
          <button key={t} onClick={() => { setFiltro(id); setSel(null); setTickets([]); }} aria-pressed={filtro === id}
            className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${filtro === id ? "bg-blue-800 text-white shadow" : "border border-slate-200 bg-white text-slate-700 hover:border-blue-800"}`}>
            {t}
          </button>
        ))}
        <button className={`${btnLinea} ml-auto`} onClick={() => cargar()} disabled={cargando}>{cargando ? "Cargando..." : "Actualizar"}</button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className={`space-y-2 ${sel ? "hidden lg:block" : ""}`}>
          {!cargando && !error && tickets.length === 0 && <p className="py-10 text-center text-slate-500">No hay tickets con ese filtro.</p>}
          {tickets.map((t) => (
            <button key={t.id} onClick={() => setSel(t)} aria-current={sel?.id === t.id ? "true" : undefined}
              className={`block w-full rounded-2xl border bg-white p-3 text-left ${sel?.id === t.id ? "border-blue-800 ring-2 ring-blue-200" : "border-slate-200 hover:border-blue-400"}`}>
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0 truncate font-bold">{t.cliente_nombre || t.cliente_correo || "Cliente"}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${COLOR[t.estado]}`}>{ETIQUETA[t.estado]}</span>
              </span>
              <span className="block truncate text-sm text-slate-700">{t.asunto}</span>
              <span className="block truncate text-xs text-slate-500">{fecha(t.updated_at)}{t.no_leidos > 0 ? ` · ${t.no_leidos} sin leer` : ""}</span>
            </button>
          ))}
          {hayMas && <button className={`${btnLinea} w-full`} disabled={cargando} onClick={() => cargar(tickets.length)}>Cargar más</button>}
        </div>

        {sel ? (
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
            <header className="space-y-1 border-b border-slate-100 p-4">
              <button onClick={() => setSel(null)} className="text-sm font-semibold text-blue-800 underline lg:hidden">← Volver a la lista</button>
              <p className="break-words text-lg font-extrabold">{sel.asunto}</p>
              <p className="break-words text-sm text-slate-600">{sel.cliente_nombre || "Cliente"}{sel.cliente_correo ? ` · ${sel.cliente_correo}` : ""}</p>
              {sel.producto_nombre && (
                <p className="break-words text-sm">Producto: {sel.producto_id
                  ? <a href={`/producto/${encodeURIComponent(sel.producto_id)}`} target="_blank" rel="noreferrer" className="font-semibold text-blue-800 underline">{sel.producto_nombre}</a>
                  : <span>{sel.producto_nombre} (ya no existe)</span>}
                </p>
              )}
              <p className="text-xs text-slate-500">Desde {sel.origen === "asistente" ? "el asistente" : "la ficha de producto"} · {fecha(sel.created_at)}</p>
            </header>

            <ul className="max-h-[55vh] space-y-2 overflow-y-auto bg-slate-50 p-4">
              {sel.mensajes.map((m) => (
                <li key={m.id} className={`rounded-2xl px-3 py-2 text-sm ${m.remitente === "admin" ? "ml-10 bg-blue-800 text-white" : m.remitente === "asistente" ? "mx-10 bg-slate-200 text-center text-slate-600" : "mr-10 border border-slate-200 bg-white"}`}>
                  <p className="whitespace-pre-wrap break-words">{m.mensaje}</p>
                  <p className="mt-1 text-xs opacity-70">{m.remitente === "admin" ? "Tú" : m.remitente === "asistente" ? "Asistente" : "Cliente"} · {fecha(m.created_at)}</p>
                </li>
              ))}
              <li ref={fin} aria-hidden="true" />
            </ul>

            <div className="border-t border-slate-100 p-4">
              {sel.estado === "cerrado" ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-slate-500">Ticket cerrado.</p>
                  <button className={btnLinea} disabled={guardando} onClick={() => actualizar({ estado: "respondido" })}>Reabrir</button>
                </div>
              ) : (
                <form onSubmit={responder} className="space-y-2">
                  <textarea rows={3} maxLength={2000} aria-label="Respuesta" placeholder="Escribe tu respuesta (el cliente recibe un correo)" value={texto}
                    onChange={(e) => setBorradores((b) => ({ ...b, [sel.id]: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600" />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className={btnLinea} disabled={guardando} onClick={cerrar}>{texto.trim() ? "Responder y cerrar" : "Marcar como cerrado"}</button>
                    <button type="submit" className={btn} disabled={guardando || !texto.trim()}>{guardando ? "Enviando..." : "Responder"}</button>
                  </div>
                </form>
              )}
            </div>
          </section>
        ) : (
          <p className="hidden py-10 text-center text-slate-500 lg:block">Elige un ticket para ver la conversación.</p>
        )}
      </div>
    </div>
  );
}
