// Vercel Routing Middleware: vistas previas (WhatsApp, Facebook, etc.) de /producto/:id.
// Solo actúa con robots de vista previa; a las personas no les cambia nada (no devuelve respuesta).
// Ante cualquier fallo también deja pasar, y se sirve la app como siempre.
import { metaProducto, inyectarMeta } from "./src/utils/metaProducto.js";

export const config = { matcher: "/producto/:id" };

const ROBOTS = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|pinterest|skypeuripreview/i;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SITIO = "https://pochaccashop-web.vercel.app";

export default async function middleware(request) {
  if (!ROBOTS.test(request.headers.get("user-agent") ?? "")) return;
  const { pathname, origin } = new URL(request.url);
  const id = pathname.split("/")[2] ?? "";
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const llave = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY; // llave pública: respeta RLS
  if (!UUID.test(id) || !supabaseUrl || !llave) return;

  try {
    const signal = AbortSignal.timeout(4000);
    const [datos, pagina] = await Promise.all([
      fetch(`${supabaseUrl}/rest/v1/productos?id=eq.${id}&activo=eq.true&select=nombre,descripcion,imagenes`, { headers: { apikey: llave }, signal }),
      fetch(new URL("/index.html", origin), { signal }),
    ]);
    if (!datos.ok || !pagina.ok) return;
    const [producto] = await datos.json();
    if (!producto?.nombre) return;

    const sitio = (process.env.SITE_URL || SITIO).replace(/\/+$/, "");
    const foto = String(producto.imagenes?.[0] ?? "").trim();
    const imagen = !foto
      ? `${sitio}/hero-banner.webp`
      : /^https?:\/\//i.test(foto) ? foto : `${supabaseUrl}/storage/v1/object/public/productos/${encodeURI(foto.replace(/^\/+/, ""))}`;

    // Se conservan las cabeceras de index.html (CSP y X-Frame-Options de vercel.json)
    const headers = new Headers(pagina.headers);
    for (const h of ["content-length", "content-encoding", "etag", "last-modified"]) headers.delete(h);
    headers.set("cache-control", "public, max-age=0, must-revalidate");
    headers.set("vary", "user-agent");

    const html = inyectarMeta(await pagina.text(), { ...metaProducto(producto), url: `${sitio}/producto/${id}`, imagen });
    return new Response(html, { status: 200, headers });
  } catch (e) {
    console.error("middleware producto:", e?.message);
  }
}
