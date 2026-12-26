// api/_pedidos.js — Lógica de pedidos compartida por crear-pedido.js y crear-pago.js
// (el guion bajo evita que Vercel lo publique como endpoint).
// Validación de entrada, precios del carrito, envío, total y alta del pedido con folio.
import { randomInt } from "node:crypto";
import { UUID, normalizarVarianteId, llaveLinea, cargarVariantes, resolverLinea } from "./_variantes.js";
import { validarDireccion } from "./_direccion.js";
import { calcularMayoreo } from "../src/utils/mayoreo.js";
import { normalizarCodigo, rechazoDeBase } from "./_cupones.js";

// Reglas de envío (mantenlas iguales a las de src/config/tienda.js)
const ENVIO_GRATIS = 1500;
const COSTO_ENVIO = 99;

const MAX_ITEMS = 50; // productos distintos por pedido
const MAX_CANTIDAD = 999; // piezas por producto (el stock real manda)
const LARGO_FOLIO = 5;
// Sin 0, O, 1 ni I para evitar confusiones al dictar o copiar el folio
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class ErrorPedido extends Error {
  constructor(status, mensaje, debug) {
    super(mensaje);
    this.status = status;
    this.debug = debug;
  }
}

export const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function generarFolio() {
  let s = "";
  for (let i = 0; i < LARGO_FOLIO; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return `PS-${s}`;
}

/**
 * Valida el cuerpo de la solicitud y devuelve solo los datos que el servidor acepta.
 * `validarPropios(d)`: reglas de cada método de pago. Corre después del nombre y el teléfono
 * (el orden decide qué error ve el cliente) y devuelve { cliente_correo }.
 */
export function validarEntrada(body, validarPropios) {
  let d = body;
  if (typeof d === "string") {
    try { d = JSON.parse(d); } catch { d = null; }
  }
  if (!d || typeof d !== "object") throw new ErrorPedido(400, "Solicitud inválida.");

  const cliente_nombre = String(d.cliente_nombre ?? "").replace(/\s+/g, " ").trim();
  if (cliente_nombre.length < 3 || cliente_nombre.length > 100) {
    throw new ErrorPedido(400, "Escribe tu nombre completo.");
  }

  const cliente_telefono = String(d.cliente_telefono ?? "").replace(/\D/g, "");
  if (cliente_telefono.length !== 10) {
    throw new ErrorPedido(400, "El teléfono debe tener 10 dígitos.");
  }

  const { cliente_correo } = validarPropios(d);

  if (!Array.isArray(d.items) || d.items.length === 0 || d.items.length > MAX_ITEMS) {
    throw new ErrorPedido(400, "Tu carrito está vacío o tiene demasiados productos.");
  }

  const { direccion: direccion_envio, problema } = validarDireccion(d.direccion_envio);
  if (problema) throw new ErrorPedido(400, problema);

  // Une líneas repetidas del mismo producto + variante y descarta cualquier otro dato (p. ej. precios del cliente)
  const acumulado = new Map();
  for (const it of d.items) {
    const id = String(it?.producto_id ?? "").toLowerCase();
    const variante_id = normalizarVarianteId(it?.variante_id); // null = producto simple, false = inválido
    const cantidad = Number(it?.cantidad);
    if (!UUID.test(id) || variante_id === false || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD) {
      throw new ErrorPedido(400, "Hay un producto inválido en tu carrito.");
    }
    const llave = llaveLinea(id, variante_id);
    acumulado.set(llave, { producto_id: id, variante_id, cantidad: (acumulado.get(llave)?.cantidad ?? 0) + cantidad });
  }
  const items = [...acumulado.values()];

  // Solo se toma el código: el descuento lo calcula el servidor
  const cupon_codigo = normalizarCodigo(d.cupon_codigo);

  return { cliente_nombre, cliente_telefono, cliente_correo, direccion_envio, items, cupon_codigo };
}

/**
 * Lee precios y stock reales (productos, mayoreo y, si aplica, variantes) para los ítems validados.
 * Devuelve [{ item, variante, titulo, precioUnitario }]. Lanza 409 si algo ya no está disponible.
 * El subtotal lo suma cada endpoint.
 */
export async function cotizarCarrito(supabase, items) {
  const ids = [...new Set(items.map((i) => i.producto_id))];
  const { data: productos, error: errProductos } = await supabase
    .from("productos")
    .select("id, nombre, precio, stock, activo, precios_mayoreo(cantidad_minima, precio_unitario)")
    .in("id", ids);
  if (errProductos) throw errProductos;
  const variantesPorProducto = await cargarVariantes(supabase, ids);

  const porId = new Map((productos ?? []).map((p) => [String(p.id).toLowerCase(), p]));
  const problemas = [];
  const cotizadas = [];

  for (const it of items) {
    const p = porId.get(it.producto_id);
    const precioBase = Number(p?.precio);
    if (!p || !p.activo || !Number.isFinite(precioBase) || precioBase <= 0) {
      problemas.push("un producto de tu carrito ya no está disponible");
      continue;
    }
    // Precio y stock salen de la variante (si el ítem la trae) o del producto; nunca del cliente
    const r = resolverLinea(p, variantesPorProducto.get(it.producto_id) ?? [], it);
    if (r.problema) {
      problemas.push(r.problema);
      continue;
    }
    if (r.stock < it.cantidad) {
      problemas.push(r.stock === 0 ? `${r.titulo}: agotado` : `${r.titulo}: solo quedan ${r.stock}`);
      continue;
    }
    // Escalón según las piezas de ESTA línea; nunca sube el precio base
    const { precioUnitario } = calcularMayoreo({
      precioBase: r.precio,
      precios_mayoreo: p.precios_mayoreo,
      cantidad: it.cantidad,
    });
    cotizadas.push({ item: it, variante: r.variante, titulo: r.titulo, precioUnitario });
  }

  if (problemas.length) {
    throw new ErrorPedido(409, `Cambió el inventario: ${[...new Set(problemas)].join("; ")}. Revisa tu carrito.`);
  }
  return cotizadas;
}

/** Columnas de pedido_items: solo las líneas con variante llevan las de variante. */
export const partida = ({ item, variante }, precio_unitario) => ({
  producto_id: item.producto_id,
  cantidad: item.cantidad,
  precio_unitario,
  ...(variante ? { variante_id: variante.id, variante_nombre: variante.nombre } : {}),
});

/** Costo de envío en pesos. El envío gratis se decide con el subtotal antes del cupón. */
export const costoEnvio = (subtotal) => (subtotal >= ENVIO_GRATIS ? 0 : COSTO_ENVIO);

/** Total a cobrar en pesos, redondeado a centavos. */
export const calcularTotal = (subtotal, descuento, envio) => redondear(subtotal - descuento + envio);

/**
 * Inserta el pedido 'pendiente' con folio único (reintenta si el folio ya existe).
 * `campos`: el resto de columnas. Devuelve { id, folio }.
 */
export async function insertarPedido(supabase, campos) {
  for (let intento = 0; intento < 5; intento++) {
    const { data, error } = await supabase
      .from("pedidos")
      .insert({ folio: generarFolio(), estado: "pendiente", ...campos })
      .select("id, folio")
      .single();
    if (!error) {
      if (data) return data;
      break;
    }
    // El trigger de la base rechaza el pedido si el cupón se agotó o el cliente llegó a su límite
    const sinCupon = rechazoDeBase(error);
    if (sinCupon) throw new ErrorPedido(422, sinCupon);
    if (error.code !== "23505") throw error; // 23505 = folio duplicado
  }
  throw new Error("No se pudo generar un folio único");
}
