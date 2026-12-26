// src/tienda/useMenuPrincipal.js — pestañas del menú y cuál está activa
import { useState, useEffect } from "react";

export default function useMenuPrincipal({ ruta, estado, catalogo, contacto, regalos, irInicio, irCatalogo, irMasVendidos, irRegalos, irContacto }) {
  const enRegalos = ruta.vista === "regalos";
  const enMasVendidos = ruta.vista === "mas-vendidos";

  // Pestaña activa del menú: depende de la vista y, al desplazarse, de la sección que se está viendo
  const [seccion, setSeccion] = useState(""); // "", "catalogo" o "contacto"
  useEffect(() => {
    const medir = () => {
      // Una sección oculta (hidden) no tiene cajas y no cuenta
      const arriba = (ref) => (ref.current?.getClientRects().length ? ref.current.getBoundingClientRect().top : Infinity);
      const alto = window.innerHeight;
      if (window.scrollY > 0 && arriba(contacto) < alto * 0.7) setSeccion("contacto");
      else if (arriba(catalogo) < Math.max(220, alto * 0.4)) setSeccion("catalogo");
      else setSeccion("");
    };
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => { window.removeEventListener("scroll", medir); window.removeEventListener("resize", medir); };
  }, [ruta, estado, catalogo, contacto]);
  const enContacto = seccion === "contacto";
  const enProductos = !enContacto && (["categoria", "producto", "promocion"].includes(ruta.vista) || (ruta.vista === "inicio" && seccion === "catalogo"));
  const menu = [
    ["Inicio", irInicio, ruta.vista === "inicio" && !seccion],
    ["Productos", irCatalogo, enProductos],
    ["Más vendidos", irMasVendidos, !enContacto && enMasVendidos],
    [regalos ? `Regalos (${regalos})` : "Regalos", irRegalos, !enContacto && enRegalos],
    ["Contacto", irContacto, enContacto],
  ];

  return menu;
}
