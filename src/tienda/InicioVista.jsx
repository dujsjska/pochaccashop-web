// src/tienda/InicioVista.jsx — portada: campañas, promociones y categorías
import PromocionesSection from "../PromocionesSection";
import HeroCampanas from "../components/HeroCampanas";
import CategoriasGrid from "../components/CategoriasGrid";
import { ENVIO_GRATIS } from "../config/tienda";

export default function InicioVista({ oculto, productos, promo, subtotal, onElegirCategoria, onVerCatalogo, onElegirPromo, onAbrirCampana }) {
  return (
    <div hidden={oculto}>
      <HeroCampanas productos={productos} onElegir={onElegirCategoria} onVer={onVerCatalogo} envioGratis={ENVIO_GRATIS} />
      <PromocionesSection productos={productos} activa={promo} onElegir={onElegirPromo} onAbrirCampana={onAbrirCampana} subtotal={subtotal} envioGratis={ENVIO_GRATIS} />
      <CategoriasGrid productos={productos} onElegir={onElegirCategoria} />
    </div>
  );
}
