// api/asistencia.js — Tickets privados del cliente (Vercel Serverless Function, ESM)
// Header: Authorization: Bearer <access_token>. El user_id sale SIEMPRE del token.
//
// GET  → { ok, tickets: [{ ...ticket, mensajes: [], no_leidos }] }
// POST { asunto?, mensaje, origen: "producto"|"asistente", producto_id? } → crea un ticket
// POST { ticket_id, mensaje }                                             → agrega un mensaje
// POST { accion: "marcar_leido", ticket_id }                              → marca las respuestas como leídas
import { createClient } from "@supabase/supabase-js";
import { usuarioDeLaPeticion } from "./_usuario.js";
import { UUID } from "./_variantes.js";

const SELECT = "id, producto_id, producto_nombre, asunto, estado, origen, created_at, updated_at, mensajes:mensajes_asistencia(id, remitente, mensaje, leido, created_at)";
const AVISO_ASISTENTE = "Tu duda se envió a nuestro equipo. Te responderemos aquí y por correo.";

const fallo = (status, mensaje) => Object.assign(new Error(mensaje), { status, publico: true });
const texto = (v) => String(v ?? "").trim();
const datos = ({ data, error }) => {
  if (!error) return data;
  if (error.message?.includes("LIMITE_TICKETS")) throw fallo(429, "Ya tienes 5 consultas activas. Continúa en una de ellas.");
  if (error.message?.includes("LIMITE_MENSAJES")) throw fallo(429, "Enviaste muchos mensajes. Intenta de nuevo en una hora.");
  throw error;
};

function limpiarMensaje(v) {
  const m = texto(v);
  if (!m) throw fallo(400, "Escribe tu mensaje.");
  if (m.length > 2000) throw fallo(400, "El mensaje no puede pasar de 2000 caracteres.");
  return m;
}

function ordenar(t) {
  const mensajes = [...(t.mensajes || [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { ...t, mensajes, no_leidos: mensajes.filter((m) => m.remitente === "admin" && !m.leido).length };
}

async function leerTicket(db, userId, id) {
  if (!UUID.test(String(id))) throw fallo(400, "Consulta no válida.");
  const t = datos(await db.from("tickets_asistencia").select(SELECT).eq("id", id).eq("user_id", userId).maybeSingle());
  if (!t) throw fallo(404, "No encontramos esa consulta.");
  return ordenar(t);
}

const insertarMensaje = async (db, ticket_id, remitente, mensaje) =>
  datos(await db.from("mensajes_asistencia").insert({ ticket_id, remitente, mensaje }));

async function crearTicket(db, userId, body) {
  const mensaje = limpiarMensaje(body.mensaje);
  const origen = body.origen === "asistente" ? "asistente" : "producto";

  // El nombre del producto se lee de la base, no del navegador
  let producto = null;
  if (body.producto_id) {
    if (!UUID.test(String(body.producto_id))) throw fallo(400, "Producto no válido.");
    producto = datos(await db.from("productos").select("id, nombre").eq("id", body.producto_id).eq("activo", true).maybeSingle());
    if (!producto) throw fallo(404, "Ese producto ya no está disponible.");
  }

  let asunto = texto(body.asunto).slice(0, 150);
  if (asunto.length < 3) asunto = (producto ? `Duda sobre ${producto.nombre}` : `Consulta: ${mensaje}`).slice(0, 150);

  const ticket = datos(await db.from("tickets_asistencia")
    .insert({ user_id: userId, producto_id: producto?.id ?? null, producto_nombre: producto?.nombre.slice(0, 300) ?? null, asunto, origen })
    .select("id").single());

  try {
    await insertarMensaje(db, ticket.id, "cliente", mensaje);
  } catch (e) {
    await db.from("tickets_asistencia").delete().eq("id", ticket.id); // no dejar tickets vacíos
    throw e;
  }
  if (origen === "asistente") {
    await insertarMensaje(db, ticket.id, "asistente", AVISO_ASISTENTE).catch((e) => console.error("[asistencia] aviso", e?.message));
  }
  return leerTicket(db, userId, ticket.id);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) return res.status(500).json({ ok: false, error: "El servidor no está configurado." });

  try {
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const userId = await usuarioDeLaPeticion(req, db);
    if (!userId) return res.status(401).json({ ok: false, error: "Inicia sesión para ver tus consultas." });

    if (req.method === "GET") {
      const lista = datos(await db.from("tickets_asistencia").select(SELECT).eq("user_id", userId).order("updated_at", { ascending: false }).limit(50));
      return res.status(200).json({ ok: true, tickets: lista.map(ordenar) });
    }

    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { body = null; }
    }
    if (!body || typeof body !== "object") return res.status(400).json({ ok: false, error: "JSON no válido." });

    if (body.accion === "marcar_leido") {
      await leerTicket(db, userId, body.ticket_id);
      datos(await db.from("mensajes_asistencia").update({ leido: true }).eq("ticket_id", body.ticket_id).neq("remitente", "cliente"));
      return res.status(200).json({ ok: true });
    }

    if (body.ticket_id) {
      const ticket = await leerTicket(db, userId, body.ticket_id);
      if (ticket.estado === "cerrado") throw fallo(409, "Esta consulta ya está cerrada. Abre una nueva.");
      await insertarMensaje(db, ticket.id, "cliente", limpiarMensaje(body.mensaje));
      return res.status(200).json({ ok: true, ticket: await leerTicket(db, userId, ticket.id) });
    }

    return res.status(201).json({ ok: true, ticket: await crearTicket(db, userId, body) });
  } catch (e) {
    if (!e.publico) console.error("[asistencia]", e?.message);
    return res.status(e.publico ? e.status : 500).json({ ok: false, error: e.publico ? e.message : "No pudimos procesar tu consulta. Inténtalo de nuevo." });
  }
}
