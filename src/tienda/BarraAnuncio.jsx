// src/tienda/BarraAnuncio.jsx — franja superior
import { Corazon } from "../components/Kawaii";

export default function BarraAnuncio() {
  return (
    <div className="flex items-center justify-center gap-3 border-b-2 border-marino bg-rosa-suave px-3 py-1.5 text-center text-xs font-bold text-marino">
      <Corazon size={12} color="#0B1D3A" className="hidden shrink-0 sm:block" />
      <p>Envíos a todo México • +10,000 ventas nos respaldan • Compra 100% segura</p>
      <Corazon size={12} color="#0B1D3A" className="hidden shrink-0 sm:block" />
    </div>
  );
}
