// Actualiza título, descripción, Open Graph y canonical mientras se ve un producto, y los restaura al salir.
// Las vistas previas de WhatsApp/Facebook no ejecutan JavaScript: para ellas está api/_ogProducto.js.
import { useEffect } from "react";
import { metaProducto } from "../utils/metaProducto";

function poner(selector, etiqueta, atributos) {
  let el = document.head.querySelector(selector);
  const creada = !el;
  if (creada) el = document.head.appendChild(document.createElement(etiqueta));
  const previos = Object.keys(atributos).map((k) => [k, el.getAttribute(k)]);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  return () => (creada ? el.remove() : previos.forEach(([k, v]) => el.setAttribute(k, v)));
}

export default function useMetaProducto(p) {
  const { id, nombre, desc, imagen } = p ?? {};
  useEffect(() => {
    if (!id) return;
    const { titulo, descripcion } = metaProducto({ nombre, descripcion: desc });
    const url = `${window.location.origin}/producto/${encodeURIComponent(id)}`;
    const previo = document.title;
    document.title = titulo;
    const meta = (attr, clave, content) => poner(`meta[${attr}="${clave}"]`, "meta", { [attr]: clave, content });
    const deshacer = [
      meta("name", "description", descripcion),
      meta("property", "og:title", titulo),
      meta("property", "og:description", descripcion),
      meta("property", "og:url", url),
      ...(imagen ? [meta("property", "og:image", imagen)] : []),
      poner('link[rel="canonical"]', "link", { rel: "canonical", href: url }),
    ];
    return () => { document.title = previo; deshacer.forEach((f) => f()); };
  }, [id, nombre, desc, imagen]);
}
