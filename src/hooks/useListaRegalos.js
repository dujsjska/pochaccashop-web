import { useEffect, useMemo, useSyncExternalStore } from "react";
import { llaveCarrito } from "./useProductos";
import { supabase } from "../lib/supabase";
import { aCantidad, conciliar, limpiarLista, mismaLista } from "../utils/listaRegalos";

// Lista de regalos: { llave: cantidad }, llave = producto_id o producto_id:variante_id (la misma del carrito).
// Siempre vive en este navegador (invitados incluidos). Con sesión, además se guarda en la cuenta.
export const CLAVE_LISTA = "pochacca-lista-regalos";
const CLAVE_CUENTA = "pochacca-lista-regalos-cuenta"; // { dueno, pendiente }: de quién es la copia local
const TABLA = "listas_regalos";

function leerLista() {
  try { return limpiarLista(JSON.parse(localStorage.getItem(CLAVE_LISTA))); } catch { return {}; }
}
function leerCuenta() {
  try { return JSON.parse(localStorage.getItem(CLAVE_CUENTA)) || {}; } catch { return {}; }
}
function guardarCuenta(cuenta) {
  try {
    if (cuenta) localStorage.setItem(CLAVE_CUENTA, JSON.stringify(cuenta));
    else localStorage.removeItem(CLAVE_CUENTA);
  } catch {}
}

// Un solo estado compartido: todos los componentes que usen el hook se actualizan a la vez
let lista = null;
const oyentes = new Set();
const obtener = () => (lista ??= leerLista());
const avisar = () => oyentes.forEach((f) => f());

function guardar(nueva) {
  lista = nueva;
  try { localStorage.setItem(CLAVE_LISTA, JSON.stringify(nueva)); } catch {}
  avisar();
}

// Cambio hecho por la persona: se guarda aquí y, si la lista es de una cuenta, se sube
function publicar(nueva) {
  guardar(nueva);
  const { dueno } = leerCuenta();
  if (!dueno) return;
  guardarCuenta({ dueno, pendiente: true });
  clearTimeout(espera);
  espera = setTimeout(subir, 600);
}

// ── Cuenta ───────────────────────────────────────────────
let sesion = null; // id del usuario con sesión
let turno = 0; // descarta respuestas de una sincronización vieja
let espera;
let cola = Promise.resolve(); // las subidas van de una en una para que no se crucen
let estadoCuenta = "sin-cuenta"; // sin-cuenta | sincronizando | guardada | error
const fijarEstado = (e) => { estadoCuenta = e; avisar(); };

function subir() {
  cola = cola.then(async () => {
    const { dueno, pendiente } = leerCuenta();
    if (!pendiente || !sesion || dueno !== sesion) return;
    const enviada = obtener();
    const { error } = await supabase.from(TABLA).upsert({ user_id: dueno, items: enviada, updated_at: new Date().toISOString() });
    if (error) return fijarEstado("error"); // queda pendiente: se reintenta al volver a la pestaña
    if (mismaLista(enviada, obtener())) guardarCuenta({ dueno, pendiente: false });
    fijarEstado("guardada");
  }).catch(() => fijarEstado("error"));
  return cola;
}

async function sincronizar(userId) {
  const mio = ++turno;
  if (estadoCuenta !== "guardada") fijarEstado("sincronizando");
  const { data, error } = await supabase.from(TABLA).select("items").eq("user_id", userId).maybeSingle();
  if (mio !== turno) return;
  if (error) return fijarEstado("error"); // sin conexión o sin migración: todo sigue en el navegador
  const r = conciliar({ ...leerCuenta(), local: obtener(), remota: limpiarLista(data?.items), userId });
  guardarCuenta({ dueno: userId, pendiente: r.subir });
  guardar(r.lista);
  if (r.subir) await subir();
  else fijarEstado("guardada");
}

// Al cerrar sesión no se deja la lista de la cuenta en el navegador (si ya está a salvo en la base)
function soltarCuenta() {
  const { dueno, pendiente } = leerCuenta();
  if (!dueno || pendiente) return;
  guardarCuenta(null);
  guardar({});
}

// Se usa una sola vez, en App
export function useSincronizarLista(userId, cargandoSesion) {
  useEffect(() => {
    if (!supabase || cargandoSesion) return undefined;
    if (!userId) { soltarCuenta(); return undefined; }
    sesion = userId;
    sincronizar(userId);
    // Al volver a la pestaña se trae lo cambiado en otro equipo (y se reintenta lo pendiente)
    const alVolver = () => { if (document.visibilityState === "visible") sincronizar(userId); };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      clearTimeout(espera);
      sesion = null;
      turno++;
      fijarEstado("sin-cuenta");
    };
  }, [userId, cargandoSesion]);
}

export const useEstadoCuentaLista = () => useSyncExternalStore(suscribir, () => estadoCuenta, () => estadoCuenta);

// Enlace para compartir: token null = sin compartir. Lanzan error si la base no responde.
export async function leerEnlace(userId) {
  const { data, error } = await supabase.from(TABLA).select("token").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.token ?? null;
}
export async function crearEnlace(userId) {
  const token = crypto.randomUUID();
  const { error } = await supabase.from(TABLA).upsert({ user_id: userId, items: obtener(), token });
  if (error) throw error;
  return token;
}
export async function quitarEnlace(userId) {
  const { error } = await supabase.from(TABLA).update({ token: null }).eq("user_id", userId);
  if (error) throw error;
}

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Lista de otra persona: { items } o null si el enlace no existe o se dejó de compartir
export async function cargarCompartida(token) {
  if (!ES_UUID.test(token)) return null;
  if (!supabase) throw new Error("sin configuración");
  const { data, error } = await supabase.rpc("obtener_lista_compartida", { p_token: token });
  if (error) throw error;
  return data ? { items: aLineas(limpiarLista(data)) } : null;
}

const aLineas = (datos) => Object.entries(datos).map(([llave, cantidad]) => {
  const [producto_id, variante_id = null] = llave.split(":");
  return { llave, producto_id, variante_id, cantidad };
});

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

  const items = useMemo(() => aLineas(datos), [datos]);
  const cantidadTotal = items.reduce((s, x) => s + x.cantidad, 0);

  return { items, cantidadTotal, agregar, quitar, alternar, contiene, fijarCantidad, vaciar };
}
