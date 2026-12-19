// api/_usuario.js — helper compartido (el prefijo "_" evita que Vercel lo publique como endpoint)
// Devuelve el id del cliente autenticado a partir del header "Authorization: Bearer <access_token>".
// NUNCA se confía en un user_id enviado en el cuerpo de la petición: el token se verifica con Supabase Auth.
// Sin token (o con token inválido/vencido) la compra sigue como invitado (user_id = null).
export async function usuarioDeLaPeticion(req, supabase) {
  const cabecera = String(req.headers?.authorization ?? "");
  const m = /^Bearer\s+(\S+)$/i.exec(cabecera);
  if (!m) return null;
  try {
    const { data, error } = await supabase.auth.getUser(m[1]);
    if (error || !data?.user?.id) return null;
    return data.user.id;
  } catch (e) {
    console.error("usuarioDeLaPeticion:", e?.message);
    return null;
  }
}
