// api/eliminar-cuenta.js — Vercel Serverless Function (ESM)
// Elimina la cuenta del cliente que envía su token. Nunca acepta un user_id del navegador.
// Pedidos: la FK pedidos.user_id es ON DELETE SET NULL, así que el historial contable se conserva.
// Perfil, direcciones, preferencias y reseñas se borran en cascada.
import { createClient } from "@supabase/supabase-js";
import { usuarioDeLaPeticion } from "./_usuario.js";

const MP = "https://api.mercadopago.com/v1/customers";
const SIN_SESION = { persistSession: false, autoRefreshToken: false };
const BUCKET_RESENAS = "resenas-fotos";

// Borra las tarjetas guardadas: si quedaran, una cuenta nueva con el mismo correo las vería
async function borrarTarjetas(cliente) {
  const headers = { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN}` };
  const pedir = (ruta, method = "GET") => fetch(MP + ruta, { method, headers, signal: AbortSignal.timeout(10000) });

  const r = await pedir(`/${cliente}/cards`);
  if (r.status === 404) return;
  if (!r.ok) throw new Error(`Mercado Pago respondió ${r.status} al listar tarjetas`);
  for (const t of await r.json()) {
    const b = await pedir(`/${cliente}/cards/${t.id}`, "DELETE");
    if (!b.ok && b.status !== 404) throw new Error(`Mercado Pago respondió ${b.status} al borrar una tarjeta`);
  }
}

// Best effort: un fallo aquí no revierte la eliminación
async function borrarFotos(db, userId) {
  try {
    const bucket = db.storage.from(BUCKET_RESENAS);
    for (let vuelta = 0; vuelta < 20; vuelta++) {
      const { data, error } = await bucket.list(userId, { limit: 100 });
      if (error) throw error;
      if (!data?.length) return;
      const borrado = await bucket.remove(data.map((f) => `${userId}/${f.name}`));
      if (borrado.error) throw borrado.error;
    }
  } catch (e) {
    console.error(`eliminar-cuenta: REVISAR fotos de ${userId}:`, e?.message);
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido." });
  }

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const servicio = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonima = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !servicio || !anonima) {
    console.error("eliminar-cuenta: faltan variables de Supabase");
    return res.status(500).json({ error: "El servidor no está configurado. Inténtalo más tarde." });
  }

  try {
    const db = createClient(url, servicio, { auth: SIN_SESION });
    const userId = await usuarioDeLaPeticion(req, db);
    if (!userId) return res.status(401).json({ error: "Tu sesión expiró. Vuelve a iniciar sesión." });

    const { data: auth, error: errUsuario } = await db.auth.admin.getUserById(userId);
    if (errUsuario || !auth?.user) return res.status(401).json({ error: "Tu sesión expiró. Vuelve a iniciar sesión." });
    const user = auth.user;

    const { confirmacion, password, confirmaGoogle } = req.body || {};
    if (confirmacion !== "ELIMINAR") return res.status(400).json({ error: "Escribe ELIMINAR para confirmar." });

    const proveedores = user.identities?.length
      ? user.identities.map((i) => i.provider)
      : user.app_metadata?.providers ?? [user.app_metadata?.provider];

    if (proveedores.includes("email")) {
      if (typeof password !== "string" || !password) return res.status(400).json({ error: "Escribe tu contraseña actual." });
      // Cliente aparte: iniciar sesión en "db" le quitaría los permisos de service_role
      const verificador = createClient(url, anonima, { auth: SIN_SESION });
      const { error } = await verificador.auth.signInWithPassword({ email: user.email, password });
      if (error) {
        if (error.status === 429) return res.status(429).json({ error: "Demasiados intentos. Espera unos minutos." });
        if (/invalid login/i.test(error.message)) return res.status(403).json({ error: "La contraseña es incorrecta." });
        throw error;
      }
    } else if (confirmaGoogle !== true) {
      return res.status(400).json({ error: "Marca la casilla para confirmar." });
    }

    const { data: perfil, error: errPerfil } = await db.from("perfiles").select("mp_customer_id").eq("id", userId).maybeSingle();
    if (errPerfil) throw errPerfil;
    if (perfil?.mp_customer_id) await borrarTarjetas(perfil.mp_customer_id);

    const { error: errBorrado } = await db.auth.admin.deleteUser(userId);
    if (errBorrado) throw errBorrado;

    await borrarFotos(db, userId);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("eliminar-cuenta:", e?.status, e?.message);
    return res.status(500).json({ error: "No pudimos eliminar tu cuenta. Inténtalo de nuevo." });
  }
}
