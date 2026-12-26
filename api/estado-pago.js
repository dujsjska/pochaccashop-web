// api/estado-pago.js — Estado real de un pedido pagado con Mercado Pago (SOLO LECTURA).
// GET ?folio=PS-XXXXX con "Authorization: Bearer <access_token>". Lo usa la tienda al volver de
// Mercado Pago: la URL de retorno no prueba nada, el pago lo confirma webhook-mp.js en la base.
//   200 { ok: true, estado: "pagado" | "pendiente" | "cancelado" }
//   404 el folio no existe, no es de esta cuenta o no es un pedido con tarjeta
import { usuarioDeLaPeticion } from "./_usuario.js";
import { FOLIO, texto, log, datosSupabase, crearSupabase } from "./_mp.js";

const SVC = "estado-pago";
const PAGADOS = new Set(["pagado", "enviado", "entregado"]);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Método no permitido." });
  }

  const folio = texto(req.query?.folio).toUpperCase();
  if (!FOLIO.test(folio)) return res.status(400).json({ ok: false, error: "Folio inválido." });

  try {
    const supabase = crearSupabase();
    const user_id = await usuarioDeLaPeticion(req, supabase);
    if (!user_id) return res.status(401).json({ ok: false, error: "Inicia sesión para consultar tu pedido." });

    // El filtro por dueño evita que se consulten pedidos ajenos adivinando folios
    const pedido = datosSupabase(
      await supabase
        .from("pedidos")
        .select("estado")
        .eq("folio", folio)
        .eq("user_id", user_id)
        .eq("metodo_pago", "tarjeta")
        .maybeSingle(),
      "leer pedido"
    );
    if (!pedido) return res.status(404).json({ ok: false, error: "No encontramos ese pedido." });

    const estado = PAGADOS.has(pedido.estado) ? "pagado" : pedido.estado === "cancelado" ? "cancelado" : "pendiente";
    return res.status(200).json({ ok: true, estado });
  } catch (e) {
    log(SVC, "error", "fallo_consulta", { folio, error: e });
    return res.status(503).json({ ok: false, error: "No se pudo consultar. Inténtalo de nuevo." });
  }
}
