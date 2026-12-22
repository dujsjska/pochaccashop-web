import { useMemo, useSyncExternalStore } from "react";
import { llaveCarrito } from "./useProductos";

// Lista de regalos guardada en este navegador: { llave: cantidad }
// llave = producto_id o producto_id:variante_id (la misma del carrito).
export const CLAVE_LISTA = "pochacca-lista-regalos";
const MAX_PIEZAS = 999;

const aCantidad = (n) => Math.min(MAX_PIEZAS, Math.max(0, Math.floor(Number(n) || 0)));

function leerLista() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE_LISTA));
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) return {};
    return Object.fromEntries(Object.entries(datos).map(([k, n]) => [k, aCantidad(n)]).filter(([, n]) => n > 0));
  } catch { return {}; }
}

// Un solo estado compartido: todos los componentes que usen el hook se actualizan a la vez
let lista = null;
const oyentes = new Set();
const obtener = () => (lista ??= leerLista());
const avisar = () => oyentes.forEach((f) => f());

function publicar(nueva) {
  lista = nueva;
  try { localStorage.setItem(CLAVE_LISTA, JSON.stringify(nueva)); } catch {}
  avisar();
}

// Cambios hechos desde otra pestaña (key null = se borró todo el almacenamiento)
function alCambiarAlmacen(e) {
  if (e.key !== null && e.key !== CLAVE_LISTA) return;
  lista = leerLista();
  avisar();
}

function suscribir(f) {
  if (!oyentes.size) {
    lista = leerLista();
    window.addEventListener("storage", alCambiarAlmacen);
  }
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
    if (!oyentes.size) window.removeEventListener("storage", alCambiarAlmacen);
  };
}

// Fija las piezas de una línea; 0 la elimina
function fijarCantidad(productoId, varianteId, cantidad) {
  if (!productoId) return;
  const llave = llaveCarrito(productoId, varianteId);
  const nueva = { ...obtener() };
  const n = aCantidad(cantidad);
  if (n > 0) nueva[llave] = n;
  else delete nueva[llave];
  publicar(nueva);
}

const contiene = (productoId, varianteId) => Boolean(obtener()[llaveCarrito(productoId, varianteId)]);

function agregar(productoId, varianteId = null, cantidad = 1) {
  const actual = obtener()[llaveCarrito(productoId, varianteId)] || 0;
  fijarCantidad(productoId, varianteId, actual + Math.max(1, aCantidad(cantidad)));
}

const quitar = (productoId, varianteId = null) => fijarCantidad(productoId, varianteId, 0);

// Devuelve true si quedó guardado, false si se quitó
function alternar(productoId, varianteId = null) {
  if (contiene(productoId, varianteId)) { quitar(productoId, varianteId); return false; }
  agregar(productoId, varianteId);
  return true;
}

const vaciar = () => publicar({});

export default function useListaRegalos() {
  const datos = useSyncExternalStore(suscribir, obtener, obtener);

  const items = useMemo(
    () => Object.entries(datos).map(([llave, cantidad]) => {
      const [producto_id, variante_id = null] = llave.split(":");
      return { llave, producto_id, variante_id, cantidad };
    }),
    [datos],
  );
  const cantidadTotal = items.reduce((s, x) => s + x.cantidad, 0);

  return { items, cantidadTotal, agregar, quitar, alternar, contiene, fijarCantidad, vaciar };
}
