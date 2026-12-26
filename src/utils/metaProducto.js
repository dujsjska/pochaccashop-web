// Metadatos de un producto. Lo usan el navegador (useMetaProducto) y api/_ogProducto.js en Vercel:
// no importes aquí nada que dependa del DOM ni de variables de Vite.
export function metaProducto({ nombre, descripcion }) {
  const texto = String(descripcion ?? "").replace(/\s+/g, " ").trim();
  return {
    titulo: `${String(nombre ?? "").trim()} | PochaccaShop`,
    descripcion: texto.length > 160 ? `${texto.slice(0, 157).trimEnd()}…` : texto || "Disponible en PochaccaShop, con envíos a todo México.",
  };
}

const escapar = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Sustituye los metadatos generales de index.html por los del producto
export function inyectarMeta(html, { titulo, descripcion, url, imagen }) {
  const etiquetas = [
    `<title>${escapar(titulo)}</title>`,
    `<link rel="canonical" href="${escapar(url)}" />`,
    ...[
      ["name", "description", descripcion],
      ["property", "og:type", "product"],
      ["property", "og:site_name", "PochaccaShop"],
      ["property", "og:locale", "es_MX"],
      ["property", "og:title", titulo],
      ["property", "og:description", descripcion],
      ["property", "og:url", url],
      ["property", "og:image", imagen],
      ["name", "twitter:card", "summary_large_image"],
    ].map(([attr, clave, valor]) => `<meta ${attr}="${clave}" content="${escapar(valor)}" />`),
  ].join("\n    ");
  return html
    .replace(/\s*<title>[\s\S]*?<\/title>/i, "")
    .replace(/\s*<meta\s+(?:name|property)="(?:description|og:[^"]*|twitter:[^"]*)"[^>]*>/gi, "")
    .replace(/\s*<link\s+rel="canonical"[^>]*>/gi, "")
    .replace("</head>", () => `  ${etiquetas}\n  </head>`);
}
