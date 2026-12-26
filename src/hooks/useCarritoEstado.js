// Estado extendido del carrito: líneas, selección, "Guardar para más tarde" y sincronización entre pestañas.
// El carrito sigue siendo { llave: piezas } con llave = producto_id o producto_id:variante_id.
import { useEffect, useState } from "react";
import { cantidadEnCarrito, llaveCarrito } from "./useProductos";
import { calcularMayoreo } from "../utils/mayoreo";
import { CLAVE_CARRITO, ENVIO_GRATIS, COSTO_ENVIO, leer, guardar, leerCarrito } from "../config/tienda";

export const CLAVE_GUARDADOS = "pochacca-guardados"; // { llave: piezas }
export const CLAVE_EXCLUIDOS = "pochacca-carrito-excluidos"; // [llave] desmarcadas (lo nuevo entra marcado)
const MAX_PIEZAS = 999;

const aCantidad = (n) => Math.min(MAX_PIEZAS, Math.max(0, Math.floor(Number(n) || 0)));

function leerGuardados() {
  const datos = leer(CLAVE_GUARDADOS, {});
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) return {};
  return Object.fromEntries(Object.entries(datos).map(([k, n]) => [k, aCantidad(n)]).filter(([, n]) => n > 0));
}

function leerExcluidos() {
  const datos = leer(CLAVE_EXCLUIDOS, []);
  return Array.isArray(datos) ? datos.filter((x) => typeof x === "string") : [];
}

const sinLlave = (mapa, llave) => {
  if (!(llave in mapa)) return mapa;
  const copia = { ...mapa };
  delete copia[llave];
  return copia;
};

// Aplica el escalón según las piezas de ESTA línea (no se suman variantes distintas).
// `precio` queda como precio unitario efectivo; `precio_base` conserva el precio sin mayoreo.
function conMayoreo(linea) {
  const m = calcularMayoreo({
    precioBase: linea.precio,
    precios_mayoreo: linea.precios_mayoreo,
    piezas_por_caja: linea.piezas_por_caja,
    cantidad: linea.cantidad,
  });
  return { ...linea, precio: m.precioUnitario, precio_base: m.precioBase, ahorro: m.ahorro, escalon: m.escalonActivo };
}

// Línea del carrito: producto simple (v = null) o una variante concreta. `llave` identifica la línea;
// `id` sigue siendo el del producto, que es lo que espera el servidor.
export function lineaCarrito(p, v, cantidad) {
  const base = { ...p, llave: llaveCarrito(p.id, v?.id), variante_id: v?.id ?? null, variante_nombre: v?.nombre ?? "", cantidad };
  if (!v) return conMayoreo(base);
  const fotos = v.imagen ? [v.imagen, ...(p.imagenes ?? []).filter((u) => u !== v.imagen)] : p.imagenes;
  return conMayoreo({
    ...base,
    precio: v.precio,
    stock: v.stock,
    antes: v.precioPropio ? null : p.antes,
    imagenes: fotos,
    imagen: fotos?.[0] || p.imagen,
    foto: fotos?.[0] || p.foto,
  });
}

// Une una llave guardada con el catálogo actual.
// estado: ok | agotado | no-disponible (ya no existe, o ahora exige elegir otra opción)
function resolverLlave(llave, cantidad, productos) {
  const [productoId, varianteId] = llave.split(":");
  const p = productos.find((x) => String(x.id) === productoId);
  const v = p && varianteId ? p.variantes?.find((x) => String(x.id) === varianteId) ?? null : null;
  if (!p || (varianteId && !v) || (!varianteId && p.variantes?.length)) {
    return { llave, cantidad, estado: "no-disponible", nombre: p?.nombre ?? "Producto ya no disponible", id: p?.id ?? null };
  }
  const stock = v ? v.stock : p.stock;
  return { ...lineaCarrito(p, v, Math.max(1, Math.min(cantidad, stock || cantidad))), estado: stock > 0 ? "ok" : "agotado" };
}

export default function useCarritoEstado({ carrito, setCarrito, productos }) {
  const [guardados, setGuardados] = useState(leerGuardados);
  const [excluidos, setExcluidos] = useState(leerExcluidos);

  useEffect(() => { guardar(CLAVE_GUARDADOS, guardados); }, [guardados]);
  useEffect(() => { guardar(CLAVE_EXCLUIDOS, excluidos); }, [excluidos]);

  // /carrito puede estar en otra pestaña: se refleja lo que cambie en las demás
  useEffect(() => {
    const alCambiar = (e) => {
      const todo = e.key === null;
      const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      if (todo || e.key === CLAVE_CARRITO) setCarrito((c) => { const n = leerCarrito(); return igual(c, n) ? c : n; });
      if (todo || e.key === CLAVE_GUARDADOS) setGuardados((c) => { const n = leerGuardados(); return igual(c, n) ? c : n; });
      if (todo || e.key === CLAVE_EXCLUIDOS) setExcluidos((c) => { const n = leerExcluidos(); return igual(c, n) ? c : n; });
    };
    window.addEventListener("storage", alCambiar);
    return () => window.removeEventListener("storage", alCambiar);
  }, [setCarrito]);

  // Sin las variantes no se puede saber qué es cada línea ni cuánto cuesta: no se resuelve ninguna
  // (el carrito guardado no se toca) para no marcarlas como "ya no disponibles" ni cobrarlas mal.
  const sinConfirmar = productos.some((p) => p.variantesSinConfirmar);
  const porResolver = sinConfirmar ? [] : productos;

  // Una línea por producto simple y una por cada variante en el carrito
  const items = porResolver.flatMap((p) => {
    const candidatas = p.variantes?.length ? p.variantes.map((v) => [v, cantidadEnCarrito(carrito, p, v)]) : [[null, cantidadEnCarrito(carrito, p)]];
    return candidatas.filter(([, c]) => c > 0).map(([v, c]) => lineaCarrito(p, v, c));
  });

  // Llaves del carrito que hoy no se pueden comprar (solo se sabe con el catálogo cargado)
  const visibles = new Set(items.map((x) => x.llave));
  const noDisponibles = porResolver.length === 0 ? [] : Object.entries(carrito)
    .filter(([llave, n]) => aCantidad(n) > 0 && !visibles.has(llave))
    .map(([llave, n]) => resolverLlave(llave, aCantidad(n), productos));

  const lineasGuardadas = porResolver.length === 0 ? [] : Object.entries(guardados).map(([llave, n]) => resolverLlave(llave, n, productos));

  const fuera = new Set(excluidos);
  const itemsSeleccionados = items.filter((x) => !fuera.has(x.llave));
  const seleccionados = new Set(itemsSeleccionados.map((x) => x.llave));
  const todosMarcados = items.length > 0 && seleccionados.size === items.length;

  // El contador del header conserva las piezas guardadas aunque no se puedan resolver
  const piezas = sinConfirmar ? Object.values(carrito).reduce((s, n) => s + aCantidad(n), 0) : items.reduce((s, p) => s + p.cantidad, 0);
  const piezasSeleccionadas = itemsSeleccionados.reduce((s, p) => s + p.cantidad, 0);
  // Redondeo a centavos para que los decimales del mayoreo no afecten el umbral de envío gratis
  const subtotal = Math.round(itemsSeleccionados.reduce((s, p) => s + p.precio * p.cantidad, 0) * 100) / 100;
  const ahorro = itemsSeleccionados.reduce((s, p) => s + (p.ahorro || 0), 0);
  const envio = subtotal === 0 || subtotal >= ENVIO_GRATIS ? 0 : COSTO_ENVIO;
  const total = subtotal + envio;

  const marcar = (llave) => setExcluidos((x) => (x.includes(llave) ? x.filter((k) => k !== llave) : x));
  const alternarSeleccion = (llave) => setExcluidos((x) => (x.includes(llave) ? x.filter((k) => k !== llave) : [...x, llave]));
  const seleccionarTodos = (marcarTodo) => setExcluidos(marcarTodo ? [] : items.map((x) => x.llave));

  const cambiarCantidad = (linea, n) =>
    setCarrito((c) => ({ ...c, [linea.llave]: Math.max(1, Math.min(linea.stock, n)) }));
  const eliminar = (llave) => { setCarrito((c) => sinLlave(c, llave)); marcar(llave); };

  const guardarParaDespues = (llave) => {
    const n = aCantidad(carrito[llave]);
    if (!n) return;
    setGuardados((g) => ({ ...g, [llave]: aCantidad((g[llave] || 0) + n) }));
    eliminar(llave);
  };
  const eliminarGuardado = (llave) => setGuardados((g) => sinLlave(g, llave));

  // Devuelve las piezas que quedaron en el carrito para esa línea (0 = no se pudo mover)
  const moverAlCarrito = (llave) => {
    const linea = lineasGuardadas.find((x) => x.llave === llave);
    if (!linea || linea.estado !== "ok") return 0;
    const n = Math.min(linea.stock, aCantidad(carrito[llave]) + guardados[llave]);
    setCarrito((c) => ({ ...c, [llave]: n }));
    eliminarGuardado(llave);
    marcar(llave);
    return n;
  };

  return {
    sinConfirmar, items, itemsSeleccionados, noDisponibles, lineasGuardadas,
    piezas, piezasSeleccionadas, subtotal, ahorro, envio, total,
    seleccionados, todosMarcados, marcar, alternarSeleccion, seleccionarTodos,
    cambiarCantidad, eliminar, guardarParaDespues, moverAlCarrito, eliminarGuardado,
  };
}
