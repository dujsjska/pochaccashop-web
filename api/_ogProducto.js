// Vista previa (WhatsApp, Facebook, etc.) de /producto/:id. No es un endpoint propio (el plan Hobby
// admite 12 funciones): la atiende api/cp.js, y vercel.json solo manda aquí a los robots de vista previa.
import { metaProducto, inyectarMeta } from "../src/utils/metaProducto.js";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SITIO = "https://pochaccashop-web.vercel.app";

export default async function ogProducto(req, res) {
  const sitio = (process.env.SITE_URL || SITIO).replace(/\/+$/, "");
  const id = String(req.query.og ?? "");
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const llave = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY; // llave pública: respeta RLS

  let html;
  try {
    const pagina = await fetch(`${sitio}/index.html`, { signal: AbortSignal.timeout(4000) });
    if (!pagina.ok) throw new Error(`index.html ${pagina.status}`);
    html = await pagina.text();
  } catch (e) {
    console.error("vista previa:", e.message);
    return res.status(502).send("No disponible");
  }

  // Si algo falla a partir de aquí, se entrega index.html con los datos generales de la tienda
  try {
    if (UUID.test(id) && supabaseUrl && llave) {
      const r = await fetch(`${supabaseUrl}/rest/v1/productos?id=eq.${id}&activo=eq.true&select=nombre,descripcion,imagenes`, { headers: { apikey: llave }, signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error(`Supabase ${r.status}`);
      const [producto] = await r.json();
      if (producto?.nombre) {
        const foto = String(producto.imagenes?.[0] ?? "").trim();
        const imagen = !foto
          ? `${sitio}/hero-banner.webp`
          : /^https?:\/\//i.test(foto) ? foto : `${supabaseUrl}/storage/v1/object/public/productos/${encodeURI(foto.replace(/^\/+/, ""))}`;
        html = inyectarMeta(html, { ...metaProducto(producto), url: `${sitio}/producto/${id}`, imagen });
      }
    }
  } catch (e) {
    console.error("vista previa:", e.message);
  }

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  res.setHeader("Vary", "User-Agent");
  return res.status(200).send(html);
}
