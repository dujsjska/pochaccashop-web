// src/components/CampoCupon.jsx — Escribir, aplicar y quitar un cupón en el resumen del carrito
import { useState } from "react";
import { Loader2, Tag, X } from "lucide-react";
import { campo } from "../config/tienda";

export default function CampoCupon({ checkout }) {
  const { codigoCupon, cuponVigente, cuponRevisando, aplicarCupon, quitarCupon, enviando } = checkout;
  const [texto, setTexto] = useState("");

  if (cuponVigente?.valido) {
    return (
      <div className="flex items-center gap-3 rounded-xl border-2 border-green-300 bg-green-50 p-3 text-sm">
        <Tag size={18} aria-hidden="true" className="shrink-0 text-green-700" />
        <p role="status" className="min-w-0 flex-1">
          <span className="block break-all font-extrabold text-[#0B1D3A]">{codigoCupon}</span>
          <span className="text-green-800">{cuponVigente.mensaje}</span>
        </p>
        <button type="button" onClick={() => { setTexto(""); quitarCupon(); }} disabled={enviando} aria-label={`Quitar cupón ${codigoCupon}`} className="rounded-full p-1.5 text-slate-600 hover:bg-green-100 disabled:opacity-50">
          <X size={18} />
        </button>
      </div>
    );
  }

  const enviar = (e) => { e.preventDefault(); aplicarCupon(texto); };

  return (
    <form onSubmit={enviar} className="space-y-1.5">
      <label htmlFor="cupon" className="block text-sm font-bold text-[#0B1D3A]">¿Tienes un cupón?</label>
      <div className="flex gap-2">
        <input
          id="cupon"
          className={`${campo} min-w-0 text-sm uppercase placeholder:normal-case`}
          placeholder="Escribe tu código"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={30}
          value={texto}
          disabled={enviando}
          onChange={(e) => setTexto(e.target.value.toUpperCase().replace(/\s+/g, ""))}
        />
        <button type="submit" disabled={enviando || !texto || cuponRevisando} className="shrink-0 rounded-xl bg-[#0B1D3A] px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50">
          {cuponRevisando ? <Loader2 size={16} className="animate-spin" aria-label="Validando" /> : "Aplicar"}
        </button>
      </div>
      {codigoCupon && cuponVigente && (
        <p role="alert" className="text-sm text-red-600">
          {codigoCupon}: {cuponVigente.mensaje}{" "}
          <button type="button" onClick={quitarCupon} className="font-bold underline">Quitar</button>
        </p>
      )}
    </form>
  );
}
