// src/hooks/useRuta.js
import { useCallback, useEffect, useState } from "react";

export const RUTA_CONFIGURACION = "/cuenta/configuracion";
export const RUTA_REGALOS = "/lista-regalos";
export const RUTA_CARRITO = "/carrito";
export const RUTA_MAS_VENDIDOS = "/mas-vendidos";
export const rutaMasVendidos = (c) => (c ? `${RUTA_MAS_VENDIDOS}/${encodeURIComponent(c)}` : RUTA_MAS_VENDIDOS);
export const rutaProducto = (id) => `/producto/${encodeURIComponent(id)}`;
export const rutaPromocion = (slug) => `/promocion/${encodeURIComponent(slug)}`;
export const rutaCategoria = (c) => (c === "Todos" ? "/" : `/categoria/${encodeURIComponent(c)}`);

// Clic normal: navega sin recargar. Ctrl/Cmd/Shift + clic: el navegador abre pestaña o ventana.
export function alClicEnlace(e, accion) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  accion?.();
}

function leerRuta() {
  const [, vista, valor] = window.location.pathname.split("/");
  if (vista === "cuenta" && valor === "configuracion") return { vista: "configuracion", valor: "" };
  // /lista-regalos?c=<token> = lista que alguien compartió
  if (vista === "lista-regalos") return { vista: "regalos", valor: new URLSearchParams(window.location.search).get("c") || "" };
  if (vista === "carrito") return { vista: "carrito", valor: "" };
  if (vista === "mas-vendidos") {
    try { return { vista, valor: decodeURIComponent(valor || "") }; } catch { return { vista, valor: "" }; }
  }
  if ((vista === "producto" || vista === "categoria" || vista === "promocion") && valor) {
    try { return { vista, valor: decodeURIComponent(valor) }; } catch {}
  }
  return { vista: "inicio", valor: "" };
}

const posiciones = new Map(); // scroll guardado por entrada del historial
const nuevaClave = () => Math.random().toString(36).slice(2);
let claveActual = "";

export default function useRuta() {
  const [ruta, setRuta] = useState(leerRuta);

  useEffect(() => {
    const previo = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    claveActual = window.history.state?.clave || nuevaClave();
    window.history.replaceState({ prof: 0, ...window.history.state, clave: claveActual }, "");
    const alVolver = (e) => {
      posiciones.set(claveActual, window.scrollY);
      claveActual = e.state?.clave || nuevaClave();
      setRuta({ ...leerRuta(), y: posiciones.get(claveActual) || 0 });
    };
    window.addEventListener("popstate", alVolver);
    return () => {
      window.removeEventListener("popstate", alVolver);
      window.history.scrollRestoration = previo;
    };
  }, []);

  const navegar = useCallback((url) => {
    posiciones.set(claveActual, window.scrollY);
    claveActual = nuevaClave();
    const prof = (window.history.state?.prof || 0) + 1;
    window.history.pushState({ clave: claveActual, prof }, "", url);
    setRuta({ ...leerRuta(), y: 0 });
  }, []);

  // Si la persona entró directo por un enlace, "Volver" lleva al inicio en vez de salir del sitio
  const volver = useCallback(() => {
    if (window.history.state?.prof > 0) window.history.back();
    else navegar("/");
  }, [navegar]);

  return { ruta, navegar, volver };
}
