// GET: lista · POST {token}: guarda · DELETE {card_id}: elimina
import { createClient } from "@supabase/supabase-js";
import { usuarioDeLaPeticion } from "./_usuario.js";

const MP = "https://api.mercadopago.com/v1/customers";

async function mp(ruta, method = "GET", body) {
  const r = await fetch(MP + ruta, {
    method,
    headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(data?.message || "Error de Mercado Pago"), { status: r.status });
  return data;
}

const limpia = (t) => ({
  id: String(t.id),
  marca: t.payment_method?.name || "Tarjeta",
  ultimos4: t.last_four_digits,
  vence: `${String(t.expiration_month).padStart(2, "0")}/${String(t.expiration_year).slice(-2)}`,
});

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST", "DELETE"].includes(req.method)) return res.status(405).json({ error: "Método no permitido" });
  try {
    const db = createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const userId = await usuarioDeLaPeticion(req, db);
    if (!userId) return res.status(401).json({ error: "Inicia sesión para continuar." });

    const { data: authData, error: authErr } = await db.auth.admin.getUserById(userId);
    if (authErr || !authData?.user) return res.status(401).json({ error: "Inicia sesión para continuar." });
    const user = authData.user;
    if (!user.email_confirmed_at) return res.status(403).json({ error: "Confirma tu correo para usar tarjetas guardadas." });

    const { data: perfil, error } = await db.from("perfiles").select("mp_customer_id").eq("id", user.id).maybeSingle();
    if (error) throw error;
    let cliente = perfil?.mp_customer_id;

    if (req.method === "GET") return res.json({ tarjetas: cliente ? (await mp(`/${cliente}/cards`)).map(limpia) : [] });

    const { token, card_id } = req.body || {};
    if (req.method === "DELETE") {
      if (!cliente || !/^\d+$/.test(card_id || "")) return res.status(400).json({ error: "Tarjeta no válida." });
      await mp(`/${cliente}/cards/${card_id}`, "DELETE");
      return res.json({ ok: true });
    }

    if (!/^[A-Za-z0-9_-]{10,100}$/.test(token || "")) return res.status(400).json({ error: "Token no válido." });
    if (!cliente) {
      const hallado = await mp(`/search?email=${encodeURIComponent(user.email)}`);
      cliente = hallado.results?.[0]?.id || (await mp("", "POST", { email: user.email })).id;
      const guardado = await db.from("perfiles").upsert({ id: user.id, mp_customer_id: cliente });
      if (guardado.error) throw guardado.error;
    }
    return res.status(201).json({ tarjeta: limpia(await mp(`/${cliente}/cards`, "POST", { token })) });
  } catch (e) {
    console.error("api/tarjetas:", e.status, e.message);
    const deDatos = e.status >= 400 && e.status < 500;
    return res.status(deDatos ? 400 : 500).json({ error: deDatos ? "Mercado Pago no aceptó la operación. Revisa los datos de la tarjeta." : "No pudimos completar la operación. Inténtalo de nuevo." });
  }
}