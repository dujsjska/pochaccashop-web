// api/admin-asistencia.js — Backoffice de tickets (Vercel Serverless Function, ESM)
// Header: x-admin-password (misma clave que api/admin.js).
//
// GET  ?estado=abierto|respondido|cerrado (opcional) &desde=0
//      → { ok, tickets, abiertos, hay_mas }
// POST / PATCH { ticket_id, mensaje }                          → responde como admin ('respondido') y avisa por correo
// POST / PATCH { ticket_id, mensaje, estado: "cerrado" }       → responde y cierra
// POST / PATCH { ticket_id, estado: "respondido"|"cerrado" }   → solo cambia el estado
import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "node:crypto";
import { enviarCorreo, correoDeUsuario } from "./_correo.js";
import { UUID } from "./_variantes.js";

const ESTADOS = ["abierto", "respondido", "cerrado"];
const PAGINA = 50;
const SELECT = "*, mensajes:mensajes_asistencia(id, remitente, mensaje, leido, created_at)";

const fallo = (status, mensaje) => Object.assign(new Error(mensaje), { status });
const texto = (v) => String(v ?? "").trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (s) => createHash("sha256").update(String(s)).digest();
const iguales = (a, b) => timingSafeEqual(hash(a), hash(b));
const datos = ({ data, error }) => {
  if (error) throw error;
  return data;
};
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function listar(db, query) {
  const estado = texto(query?.estado);
  if (estado && !ESTADOS.includes(estado)) throw fallo(400, "Estado no válido.");
  const desde = Math.max(0, Math.floor(Number(query?.desde) || 0));

  let consulta = db.from("tickets_asistencia").select(SELECT).order("updated_at", { ascending: false }).range(desde, desde + PAGINA);
  if (estado) consulta = consulta.eq("estado", estado);
  const filas = datos(await consulta);
  const pagina = filas.slice(0, PAGINA);

  const conteo = await db.from("tickets_asistencia").select("id", { count: "exact", head: true }).eq("estado", "abierto");
  if (conteo.error) throw conteo.error;

  const ids = [...new Set(pagina.map((t) => t.user_id))];
  const perfiles = ids.length ? datos(await db.from("perfiles").select("id, nombre").in("id", ids)) : [];
  const nombres = new Map(perfiles.map((p) => [p.id, p.nombre]));
  const correos = new Map(await Promise.all(ids.map(async (id) => [id, await correoDeUsuario(db, id)])));

  const tickets = pagina.map((t) => {
    const mensajes = [...(t.mensajes || [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
    return {
      ...t,
      mensajes,
      cliente_nombre: nombres.get(t.user_id) || "",
      cliente_correo: correos.get(t.user_id) || "",
      no_leidos: mensajes.filter((m) => m.remitente === "cliente" && !m.leido).length,
    };
  });
  return { tickets, abiertos: conteo.count ?? 0, hay_mas: filas.length > PAGINA };
}

async function avisarCliente(db, ticket, mensaje) {
  const to = await correoDeUsuario(db, ticket.user_id);
  if (!to) return false;
  const sitio = texto(process.env.SITE_URL) || "https://pochaccashop-web.vercel.app";
  const tema = ticket.producto_nombre || ticket.asunto;
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1F2937;line-height:1.55">
  <div style="background:#0B1D3A;color:#fff;padding:18px 24px;font-size:20px;font-weight:800">Pochacca<span style="color:#FACC15">Shop</span></div>
  <div style="padding:24px;border:1px solid #E5E7EB;border-top:4px solid #FACC15">
    <h1 style="margin:0 0 12px;font-size:20px;color:#0B1D3A">Respondimos tu consulta</h1>
    <p style="margin:0 0 12px">Sobre: <strong>${esc(tema)}</strong></p>
    <div style="background:#F4F6FB;border-radius:10px;padding:14px 16px;white-space:pre-wrap">${esc(mensaje.mensaje)}</div>
    <p style="margin:16px 0 0"><a href="${esc(sitio)}" style="color:#0B1D3A;font-weight:700">Ir a PochaccaShop</a></p>
  </div>
</div>`;
  const r = await enviarCorreo({
    to,
    subject: `Respondimos tu consulta — ${tema}`.replace(/\s+/g, " ").slice(0, 150),
    html,
    text: `Respondimos tu consulta sobre: ${tema}\n\n${mensaje.mensaje}\n\n${sitio}`,
    idempotencyKey: `asistencia-${mensaje.id}`,
  });
  return r.ok;
}

async function actualizar(db, body) {
  if (!UUID.test(String(body.ticket_id))) throw fallo(400, "Falta el id del ticket.");
  const mensaje = texto(body.mensaje);
  const estado = texto(body.estado) || (mensaje ? "respondido" : "");
  if (!["respondido", "cerrado"].includes(estado)) throw fallo(400, "Envía un mensaje o un estado: respondido o cerrado.");
  if (mensaje.length > 2000) throw fallo(400, "El mensaje no puede pasar de 2000 caracteres.");

  const ticket = datos(await db.from("tickets_asistencia").select("*").eq("id", body.ticket_id).maybeSingle());
  if (!ticket) throw fallo(404, "El ticket ya no existe.");
  if (mensaje && ticket.estado === "cerrado") throw fallo(409, "El ticket está cerrado.");

  let nuevo = null;
  if (mensaje) {
    nuevo = datos(await db.from("mensajes_asistencia").insert({ ticket_id: ticket.id, remitente: "admin", mensaje }).select("*").single());
    datos(await db.from("mensajes_asistencia").update({ leido: true }).eq("ticket_id", ticket.id).eq("remitente", "cliente"));
  }
  const final = datos(await db.from("tickets_asistencia").update({ estado, updated_at: new Date().toISOString() }).eq("id", ticket.id).select("*").single());

  // El correo nunca rompe la respuesta: solo informa si salió
  const correo_enviado = nuevo ? await avisarCliente(db, ticket, nuevo).catch(() => false) : false;
  return { ticket: final, mensaje: nuevo, correo_enviado };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST", "PATCH"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, PATCH");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }

  const clave = process.env.ADMIN_PASSWORD;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!clave || !url || !service) {
    return res.status(500).json({ ok: false, error: "Faltan variables de entorno en el servidor (ADMIN_PASSWORD, SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY)." });
  }

  const enviada = req.headers["x-admin-password"];
  if (typeof enviada !== "string" || !iguales(enviada, clave)) {
    await sleep(400); // frena un poco los intentos por fuerza bruta
    return res.status(401).json({ ok: false, error: "No autorizado." });
  }

  try {
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    if (req.method === "GET") return res.status(200).json({ ok: true, ...(await listar(db, req.query)) });

    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { body = null; }
    }
    if (!body || typeof body !== "object") return res.status(400).json({ ok: false, error: "JSON no válido." });
    return res.status(200).json({ ok: true, ...(await actualizar(db, body)) });
  } catch (e) {
    console.error("[admin-asistencia]", e?.message);
    return res.status(e.status || 500).json({ ok: false, error: e.message || "Error del servidor." });
  }
}
