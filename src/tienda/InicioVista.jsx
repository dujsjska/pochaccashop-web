// src/tienda/InicioVista.jsx — portada: banner, categorías y promociones
import PromocionesSection from "../PromocionesSection";
import HeroCampanas from "../components/HeroCampanas";
import CategoriasGrid from "../components/CategoriasGrid";
import { EsqueletoCategorias } from "../components/Esqueletos";
import { ENVIO_GRATIS } from "../config/tienda";

export default function InicioVista({ oculto, productos, estado, promo, subtotal, onElegirCategoria, onVerCatalogo, onElegirPromo, onAbrirCampana }) {
  return (
    <div hidden={oculto}>
      <HeroCampanas onVer={onVerCatalogo} envioGratis={ENVIO_GRATIS} />
      {estado === "cargando" && !productos.length
        ? <EsqueletoCategorias />
        : <CategoriasGrid productos={productos} onElegir={onElegirCategoria} onVerTodo={onVerCatalogo} />}
      <PromocionesSection productos={productos} activa={promo} onElegir={onElegirPromo} onAbrirCampana={onAbrirCampana} subtotal={subtotal} envioGratis={ENVIO_GRATIS} />
    </div>
  );
}
