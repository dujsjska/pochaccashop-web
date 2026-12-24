// src/components/AsistenteModal.jsx
// Botón flotante + chat rápido (asistenteReglas.js, sin IA externa) + envío de ticket privado.
// Componente controlado: `vista` = null (cerrado) | "chat" | "equipo".
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, MessageCircle, Send, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { responderPregunta } from "../utils/asistenteReglas";
import { pedirAsistencia, irAMisPreguntas, MAX_MENSAJE } from "../lib/asistenciaApi";

const PREGUNTAS = ["¿Hay stock?", "¿Precio de mayoreo?", "¿Cómo pago?", "Envíos"];
const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";

export default function AsistenteModal({ producto, vista, onAbrir, onCerrar, onEntrar }) {
  const { user, getToken } = useAuth();
  const [chat, setChat] = useState([]); // { de: "cliente" | "asistente", texto, escalar }
  const [texto, setTexto] = useState("");
  const [duda, setDuda] = useState("");
  const [origen, setOrigen] = useState("producto"); // cómo llegó la duda al equipo
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState("");
  const fin = useRef(null);
  const abierto = Boolean(vista);

  useEffect(() => {
    if (!abierto) return;
    const tecla = (e) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierto, onCerrar]);

  useEffect(() => { fin.current?.scrollIntoView({ block: "nearest" }); }, [chat, vista]);

  const preguntar = (pregunta) => {
    const q = pregunta.trim();
    if (!q) return;
    const r = responderPregunta(q, producto);
    setChat((c) => [...c, { de: "cliente", texto: q }, { de: "asistente", texto: r.mensaje, escalar: r.escalar }]);
    setTexto("");
  };

  const irAlEquipo = () => {
    const ultima = [...chat].reverse().find((m) => m.de === "cliente");
    if (ultima && !duda.trim()) setDuda(ultima.texto);
    setOrigen(chat.length ? "asistente" : "producto");
    setEnviado(false);
    setError("");
    onAbrir("equipo");
  };

  const enviar = async (e) => {
    e.preventDefault();
    if (enviando) return;
    if (!duda.trim()) return setError("Escribe tu mensaje.");
    setEnviando(true);
    setError("");
    try {
      await pedirAsistencia(getToken, { mensaje: duda.trim(), origen, producto_id: producto?.id });
      setDuda("");
      setEnviado(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const verPreguntas = () => { onCerrar(); irAMisPreguntas(); };

  if (!abierto) {
    return (
      <button type="button" onClick={() => onAbrir("chat")} aria-haspopup="dialog" className={`fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-[#0B1D3A] px-4 py-3 text-sm font-bold text-white shadow-lg hover:bg-blue-900 ${foco}`}>
        <MessageCircle size={18} aria-hidden="true" />¿Dudas?
      </button>
    );
  }

  return (
    <section role="dialog" aria-label="Asistente de PochaccaShop" className="fixed inset-x-0 bottom-0 z-40 flex max-h-[80vh] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-96 sm:rounded-3xl">
      <header className="flex items-center gap-3 bg-[#0B1D3A] px-4 py-3 text-white">
        <MessageCircle size={20} aria-hidden="true" className="shrink-0 text-amber-400" />
        <div className="min-w-0 flex-1">
          <p className="font-extrabold">{vista === "equipo" ? "Preguntar al equipo" : "Asistente rápido"}</p>
          {producto?.nombre && <p className="truncate text-xs text-sky-300">{producto.nombre}</p>}
        </div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar asistente" className={`rounded-full p-1.5 hover:bg-white/10 ${foco}`}><X size={18} /></button>
      </header>

      {vista === "chat" ? (
        <>
          <div aria-live="polite" className="min-h-[10rem] flex-1 space-y-2 overflow-y-auto p-3 text-sm">
            <p className="mr-8 rounded-2xl rounded-tl-sm bg-slate-100 px-3 py-2 text-slate-700">¡Hola! Respondo al momento sobre existencias, precios, mayoreo, envíos y pagos. Soy un asistente automático.</p>
            {chat.map((m, i) => (
              <div key={i}>
                <p className={`whitespace-pre-line break-words rounded-2xl px-3 py-2 ${m.de === "cliente" ? "ml-8 rounded-tr-sm bg-[#0B1D3A] text-white" : "mr-8 rounded-tl-sm bg-slate-100 text-slate-700"}`}>{m.texto}</p>
                {m.escalar && i === chat.length - 1 && (
                  <button type="button" onClick={irAlEquipo} className={`mt-2 rounded-full bg-amber-300 px-4 py-2 font-bold text-[#0B1D3A] hover:bg-amber-200 ${foco}`}>Enviar al equipo</button>
                )}
              </div>
            ))}
            <span ref={fin} />
          </div>
          <div className="space-y-2 border-t border-slate-100 p-3">
            <div className="flex flex-wrap gap-2">
              {PREGUNTAS.map((q) => (
                <button key={q} type="button" onClick={() => preguntar(q)} className={`rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-[#0B1D3A] hover:border-amber-400 ${foco}`}>{q}</button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); preguntar(texto); }} className="flex gap-2">
              <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} aria-label="Escribe tu pregunta" placeholder="Escribe tu pregunta" className={`min-w-0 flex-1 rounded-full border border-slate-300 px-4 py-2 text-sm ${foco}`} />
              <button type="submit" disabled={!texto.trim()} aria-label="Preguntar" className={`rounded-full bg-amber-300 p-2.5 text-[#0B1D3A] disabled:opacity-50 ${foco}`}><Send size={18} /></button>
            </form>
            <button type="button" onClick={irAlEquipo} className={`w-full rounded text-sm font-bold text-blue-800 hover:underline ${foco}`}>Preguntar al equipo</button>
          </div>
        </>
      ) : (
        <div className="space-y-3 overflow-y-auto p-4 text-sm">
          {!user ? (
            <>
              <p className="text-slate-600">Inicia sesión para enviar tu pregunta en privado y ver nuestra respuesta.</p>
              <button type="button" onClick={onEntrar} className={`w-full rounded-full bg-[#0B1D3A] px-5 py-3 font-extrabold text-white ${foco}`}>Iniciar sesión o registrarme</button>
            </>
          ) : enviado ? (
            <div role="status" className="space-y-3 text-center">
              <CheckCircle2 size={36} aria-hidden="true" className="mx-auto text-green-600" />
              <p className="font-bold text-[#0B1D3A]">Recibimos tu pregunta. Te responderemos en «Mis preguntas» y por correo.</p>
              <button type="button" onClick={verPreguntas} className={`w-full rounded-full bg-amber-300 px-5 py-3 font-extrabold text-[#0B1D3A] ${foco}`}>Ver mis preguntas</button>
            </div>
          ) : (
            <form onSubmit={enviar} className="space-y-3" noValidate>
              <label className="block font-semibold text-[#0B1D3A]">Tu pregunta
                <textarea value={duda} onChange={(e) => { setDuda(e.target.value); setError(""); }} rows={4} maxLength={MAX_MENSAJE} className={`mt-1 w-full rounded-xl border border-slate-300 p-3 font-normal ${foco}`} />
              </label>
              <p className="text-xs text-slate-500">Solo tú y nuestro equipo pueden verla.</p>
              {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-red-700">{error}</p>}
              <button type="submit" disabled={enviando || !duda.trim()} className={`flex w-full items-center justify-center gap-2 rounded-full bg-[#0B1D3A] px-5 py-3 font-extrabold text-white disabled:opacity-50 ${foco}`}>
                {enviando && <Loader2 size={18} className="animate-spin" />}Enviar pregunta
              </button>
              <button type="button" onClick={verPreguntas} className={`w-full rounded font-bold text-blue-800 hover:underline ${foco}`}>Ver mis preguntas</button>
            </form>
          )}
          <button type="button" onClick={() => onAbrir("chat")} className={`w-full rounded text-slate-500 hover:underline ${foco}`}>Volver al asistente</button>
        </div>
      )}
    </section>
  );
}
