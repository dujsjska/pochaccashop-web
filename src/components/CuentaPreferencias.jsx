// src/components/CuentaPreferencias.jsx — preferencias de correo (tabla preferencias_usuario)
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

// Sin registro guardado no se envía publicidad: el cliente la activa si quiere
const OFERTAS_POR_DEFECTO = false;

function Interruptor({ titulo, detalle, activo, deshabilitado, onCambiar }) {
  return (
    <div className="flex items-start gap-4 rounded-2xl border border-slate-200 p-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-[#0B1D3A]">{titulo}</p>
        <p className="mt-1 text-sm text-slate-500">{detalle}</p>
      </div>
      <button type="button" role="switch" aria-checked={activo} aria-label={titulo} disabled={deshabilitado} onClick={() => onCambiar(!activo)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-60 ${activo ? "bg-amber-400" : "bg-slate-300"}`}>
        <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${activo ? "translate-x-5" : ""}`} />
      </button>
    </div>
  );
}

export default function Preferencias() {
  const { user } = useAuth();
  const [ofertas, setOfertas] = useState(null); // null = cargando
  const [fallo, setFallo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [m, setM] = useState(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    setFallo(false);
    (async () => {
      const { data, error } = await supabase.from("preferencias_usuario").select("ofertas").eq("user_id", user.id).maybeSingle();
      if (!vivo) return;
      if (error) return setFallo(true);
      setOfertas(data?.ofertas ?? OFERTAS_POR_DEFECTO);
    })();
    return () => { vivo = false; };
  }, [user.id, intento]);

  const guardar = async (valor) => {
    const anterior = ofertas;
    setOfertas(valor); setGuardando(true); setM(null);
    const { error } = await supabase.from("preferencias_usuario")
      .upsert({ user_id: user.id, ofertas: valor, actualizado_en: new Date().toISOString() });
    if (error) { setOfertas(anterior); setM({ texto: "No pudimos guardar el cambio. Inténtalo de nuevo." }); }
    else setM({ ok: true, texto: "Preferencia guardada." });
    setGuardando(false);
  };

  if (fallo) {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-red-700">No pudimos cargar tus preferencias.</p>
        <button type="button" onClick={() => setIntento((i) => i + 1)} className="rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-900 hover:bg-amber-300">Reintentar</button>
      </div>
    );
  }
  if (ofertas === null) return <p className="flex justify-center py-6"><Loader2 size={18} className="animate-spin" aria-label="Cargando" /></p>;

  return (
    <div className="space-y-3">
      <Interruptor titulo="Ofertas, descuentos y cupones" detalle="Recibe promociones de PochaccaShop en tu correo. Puedes desactivarlo cuando quieras."
        activo={ofertas} deshabilitado={guardando} onCambiar={guardar} />
      <Interruptor titulo="Estado de mis pedidos" detalle="Confirmaciones y avisos de tus compras. Siempre activo porque son parte del servicio."
        activo deshabilitado />
      {m && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${m.ok ? "bg-green-50 text-green-800" : "bg-rose-50 text-red-700"}`}>{m.texto}</p>}
    </div>
  );
}
