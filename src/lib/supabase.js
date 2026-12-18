import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error("Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en tu .env.local (o en Vercel).");
}

// Si faltan las variables, exporta null para que la tienda muestre el estado de error en vez de romperse
export const supabase = url && key ? createClient(url, key) : null;

// Acepta una URL completa o el nombre/ruta de un archivo dentro del bucket público "productos"
export function urlImagen(valor) {
  const v = String(valor ?? "").trim();
  if (!v) return "";
  if (/^(https?:)?\/\//i.test(v) || v.startsWith("data:")) return v;
  if (!supabase) return "";
  return supabase.storage.from("productos").getPublicUrl(v.replace(/^\/+/, "")).data.publicUrl;
}
