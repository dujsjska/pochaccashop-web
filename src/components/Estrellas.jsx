// src/components/Estrellas.jsx
import { Star } from "lucide-react";

// 5 estrellas con medias. Redondea hacia abajo a la media estrella: 4.8 se ve como 4½, solo 5.0 llena las cinco.
export default function Estrellas({ valor, size = 16 }) {
  const medias = Math.floor(valor * 2) / 2;
  return (
    <span className="inline-flex shrink-0" role="img" aria-label={`${valor.toFixed(1)} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="relative inline-block" style={{ width: size, height: size }} aria-hidden="true">
          <Star size={size} className="absolute inset-0 text-slate-300" />
          <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: medias >= i ? "100%" : medias >= i - 0.5 ? "50%" : 0 }}>
            <Star size={size} className="fill-amber-400 text-amber-400" />
          </span>
        </span>
      ))}
    </span>
  );
}
