// api/_variantes.js — Helpers de variantes compartidos por crear-pedido.js y crear-pago.js
// (el guion bajo evita que Vercel lo publique como endpoint, igual que _usuario.js y _correo.js)

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 42P01 = tabla inexistente (Postgres) · PGRST205 = tabla fuera del schema cache (PostgREST).
// Mientras no se corra producto_variantes.sql, la tienda sigue funcionando como siempre.
const SIN_TABLA = new Set(["42P01", "PGRST205"]);

const entero = (n) => Math.max(0, Math.floor(Number(n) || 0));

// Llave para unir líneas repetidas: mismo producto + misma variante
export const llaveLinea = (productoId, varianteId) => `${productoId}:${varianteId ?? ""}`;

// variante_id opcional de un ítem: null si no viene, uuid en minúsculas si es válido, false si es inválido
export function normalizarVarianteId(valor) {
  if (valor === undefined || valor === null || valor === "") return null;
  const id = String(valor).toLowerCase();
  return UUID.test(id) ? id : false;
}

// Todas las variantes (activas o no) de esos productos → Map(producto_id en minúsculas → filas[])
export async function cargarVariantes(supabase, productoIds) {
  const porProducto = new Map();
  if (!productoIds.length) return porProducto;
  const { data, error } = await supabase
    .from("producto_variantes")
    .select("id, producto_id, nombre, precio, stock, activo")
    .in("producto_id", productoIds);
  if (error) {
    if (SIN_TABLA.has(error.code)) return porProducto;
    throw error;
  }
  for (const v of data ?? []) {
    const k = String(v.producto_id).toLowerCase();
    if (!porProducto.has(k)) porProducto.set(k, []);
    porProducto.get(k).push(v);
  }
  return porProducto;
}

const NO_DISPONIBLE = { problema: "un producto de tu carrito ya no está disponible" };
const validar = (r) => (Number.isFinite(r.precio) && r.precio > 0 ? r : NO_DISPONIBLE);

/**
 * Precio y stock REALES de una línea (nunca los del cliente).
 *  - p: fila de `productos` (ya validada como activa y con precio)
 *  - variantes: filas de `producto_variantes` de ese producto
 *  - it: ítem pedido { variante_id } (variante_id ya normalizado)
 * Devuelve { variante, precio, stock, titulo } o { problema } con un texto para el cliente.
 * `titulo` es "Producto" o "Producto — Variante" (sirve para correos y para el title de Mercado Pago).
 */
export function resolverLinea(p, variantes, it) {
  const activas = variantes.filter((v) => v.activo);

  if (!it.variante_id) {
    // Un producto con variantes activas no se puede comprar "a secas"
    if (activas.length) return { problema: `${p.nombre}: elige una opción` };
    return validar({ variante: null, precio: Number(p.precio), stock: entero(p.stock), titulo: p.nombre });
  }

  const v = activas.find((x) => String(x.id).toLowerCase() === it.variante_id);
  if (!v) return { problema: "una opción de tu carrito ya no está disponible" };
  const propio = Number(v.precio);
  return validar({
    variante: v,
    precio: propio > 0 ? propio : Number(p.precio),
    stock: entero(v.stock),
    titulo: `${p.nombre} — ${v.nombre}`,
  });
}
