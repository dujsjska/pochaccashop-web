// src/admin/api.js — llamadas a /api/admin

export async function llamar(password, action, payload = {}) {
  const r = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-password": password },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await r.json().catch(() => null);
  if (r.status === 401) throw Object.assign(new Error("Contraseña incorrecta."), { status: 401 });
  if (!r.ok || !data?.ok) throw new Error(data?.error || (r.status === 413 ? "El archivo es demasiado grande." : `Error ${r.status}`));
  return data;
}
