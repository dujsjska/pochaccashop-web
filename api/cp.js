// api/cp.js — GET /api/cp?cp=06700 → { estado, municipio, colonias }
// Proxy a Postali (datos SEPOMEX, API pública sin llave). No usa secretos.
import ogProducto from "./_ogProducto.js";

export default async function handler(req, res) {
  if (req.query.og !== undefined) return ogProducto(req, res); // vista previa de producto (ver _ogProducto.js)
  if (req.method !== "GET") return res.status(405).json({ error: "Método no permitido" });
  const cp = String(req.query.cp ?? "");
  if (!/^\d{5}$/.test(cp)) return res.status(400).json({ error: "C.P. inválido" });
  try {
    const r = await fetch(`https://postali.app/api/v1/mx/cp/${cp}`, { signal: AbortSignal.timeout(5000) });
    if (r.status === 404) return res.status(404).json({ error: "C.P. no encontrado" });
    if (!r.ok) throw new Error(`Postali ${r.status}`);
    const d = await r.json();
    const colonias = (d.asentamientos ?? []).map((a) => a.nombre).filter(Boolean);
    if (!d.estado || !colonias.length) throw new Error("Respuesta inesperada");
    res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
    return res.status(200).json({ estado: d.estado, municipio: d.municipio ?? "", colonias });
  } catch (e) {
    console.error("api/cp:", e.message);
    return res.status(502).json({ error: "Servicio de C.P. no disponible" });
  }
}
