// src/components/CuentaPreferencias.jsx — preferencias de correo (tabla preferencias_usuario)
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

// Sin registro guardado no se envía publicidad: el cliente la activa si quiere
const OFERTAS_POR_DEFECTO = false;

function Interruptor({ titulo, detalle, activo, deshabilitado, onCambiar }) {
  return (
    <div className="pk-bloque flex items-start gap-4 p-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold text-marino">{titulo}</p>
        <p className="mt-1 text-sm text-slate-600">{detalle}</p>
      </div>
      <button type="button" role="switch" aria-checked={activo} aria-label={titulo} disabled={deshabilitado} onClick={() => onCambiar(!activo)}
        className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-marino transition focus:outline-none focus-visible:ring-4 focus-visible:ring-rosa-marca/45 disabled:cursor-not-allowed disabled:opacity-60 ${activo ? "bg-rosa-marca" : "bg-slate-200"}`}>
        <span className={`absolute left-[3px] top-[3px] h-[22px] w-[22px] rounded-full border-2 border-marino bg-white transition-transform ${activo ? "translate-x-6" : ""}`} />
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
        <p role="alert" className="pk-aviso pk-mal">No pudimos cargar tus preferencias.</p>
        <button type="button" onClick={() => setIntento((i) => i + 1)} className="pk-btn">Reintentar</button>
      </div>
    );
  }
  if (ofertas === null) return <p className="pk-cargando"><Loader2 size={18} className="animate-spin" aria-label="Cargando" /></p>;

  return (
    <div className="space-y-3">
      <Interruptor titulo="Ofertas, descuentos y cupones" detalle="Recibe promociones de PochaccaShop en tu correo. Puedes desactivarlo cuando quieras."
        activo={ofertas} deshabilitado={guardando} onCambiar={guardar} />
      <Interruptor titulo="Estado de mis pedidos" detalle="Confirmaciones y avisos de tus compras. Siempre activo porque son parte del servicio."
        activo deshabilitado />
      {m && <p role="status" className={`pk-aviso ${m.ok ? "pk-ok" : "pk-mal"}`}>{m.texto}</p>}
    </div>
  );
}
