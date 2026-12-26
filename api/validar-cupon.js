// api/validar-cupon.js — POST { codigo, subtotal } → { ok, valido, codigo, descuento, mensaje }
// Es solo una vista previa: NO consume usos, y crear-pedido / crear-pago vuelven a calcular todo.
import { createClient } from "@supabase/supabase-js";
import { consultarCupon } from "./_cupones.js";
import { usuarioDeLaPeticion } from "./_usuario.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }

  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !llave) {
    console.error("validar-cupon: faltan VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
    return res.status(500).json({ ok: false, error: "El servidor no está configurado. Inténtalo más tarde." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const subtotal = Number(body?.subtotal);
  if (!body?.codigo || !Number.isFinite(subtotal) || subtotal <= 0) {
    return res.status(400).json({ ok: false, error: "Escribe un cupón y agrega productos a tu carrito." });
  }

  try {
    const supabase = createClient(url, llave, { auth: { persistSession: false, autoRefreshToken: false } });
    // Sin sesión también se puede previsualizar; el límite por cliente se revisa al haber token
    const usuario = await usuarioDeLaPeticion(req, supabase);
    const resultado = await consultarCupon(supabase, body.codigo, subtotal, { usuario });
    return res.status(200).json({ ok: true, ...resultado });
  } catch (e) {
    console.error("validar-cupon:", e);
    return res.status(500).json({ ok: false, error: "No pudimos validar el cupón. Inténtalo de nuevo." });
  }
}
