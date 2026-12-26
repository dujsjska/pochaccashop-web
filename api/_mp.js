// api/_mp.js — Helpers de Mercado Pago / Supabase para webhook-mp.js y conciliar-mp.js (ESM).
// El guion bajo evita que Vercel lo publique como endpoint.
import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";

const MP_API = "https://api.mercadopago.com";
// Mercado Pago espera la respuesta del webhook ~22 s: cada llamada externa debe cortar antes
const TIMEOUT_MP = 10000;
const TIMEOUT_SUPABASE = 8000;

export const FOLIO = /^PS-[A-Z0-9]{5}$/;
export const ID_MP = /^[A-Za-z0-9_-]{5,64}$/;

// Estados que significan "pago aprobado"
export const APROBADOS = new Set(["approved", "processed", "paid"]);
// Estados de una orden que significan que ya no se va a pagar
export const CERRADOS = new Set(["canceled", "cancelled", "expired"]);

export const texto = (v) => String(v ?? "").trim();

// ───────────────────────── Logging ─────────────────────────

// Quita tokens, llaves y correos de cualquier texto antes de registrarlo
const limpiar = (v) =>
  String(v ?? "")
    .replace(/Bearer\s+\S+/gi, "Bearer ***")
    .replace(/\b(APP_USR|TEST|sb_secret|re)[-_][A-Za-z0-9_-]{8,}/g, "***")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]+/g, "***")
    .replace(/[^\s@"']+@[^\s@"']+\.[^\s@"']+/g, "***@***")
    .slice(0, 300);

const resumirError = (e) => ({
  nombre: e?.name,
  mensaje: limpiar(e?.message ?? e),
  ...(e?.code ? { codigo: e.code } : {}),
  ...(e?.cause?.code ? { causa: e.cause.code } : {}),
});

/** Una línea JSON por evento; filtrable en los logs de Vercel por folio, mp_id o "revisar". */
export function log(svc, nivel, evento, { error, ...datos } = {}) {
  const linea = JSON.stringify({ svc, nivel, evento, ...datos, ...(error ? { error: resumirError(error) } : {}) });
  (nivel === "error" ? console.error : nivel === "warn" ? console.warn : console.log)(linea);
}

// ───────────────────────── Errores ─────────────────────────

/** Fallo que puede resolverse solo: el webhook responde 503 para que Mercado Pago reintente. */
export class ErrorTemporal extends Error {
  constructor(mensaje, opciones) {
    super(mensaje, opciones);
    this.name = "ErrorTemporal";
  }
}

/** Mercado Pago rechazó la consulta de forma definitiva (400 / 404): reintentar no cambia nada. */
export class ErrorNoAplica extends Error {
  constructor(mensaje, status) {
    super(mensaje);
    this.name = "ErrorNoAplica";
    this.status = status;
  }
}

/** Lanza ErrorTemporal si la respuesta de Supabase trae error; si no, devuelve data. */
export function datosSupabase({ data, error }, operacion) {
  if (error) {
    throw new ErrorTemporal(`Supabase falló en ${operacion}: ${error.message}`, { cause: error });
  }
  return data;
}

// ───────────────────────── Clientes ─────────────────────────

export function configuracion() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !llave || !process.env.MP_ACCESS_TOKEN) {
    // Se corrige en Vercel y el reintento de Mercado Pago ya entra: cuenta como temporal
    throw new ErrorTemporal("Faltan VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o MP_ACCESS_TOKEN");
  }
  return { url, llave };
}

export function crearSupabase() {
  const { url, llave } = configuracion();
  return createClient(url, llave, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (entrada, opciones = {}) =>
        fetch(entrada, { ...opciones, signal: opciones.signal ?? AbortSignal.timeout(TIMEOUT_SUPABASE) }),
    },
  });
}

/** Para resp.json(): un cuerpo ilegible es null, pero un timeout a media respuesta se propaga. */
export function sinCuerpo(e) {
  if (e?.name === "TimeoutError") throw e;
  return null;
}

export async function consultarMP(ruta, { timeoutMs = TIMEOUT_MP } = {}) {
  let resp, datos;
  try {
    resp = await fetch(`${MP_API}${ruta}`, {
      headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    datos = await resp.json().catch(sinCuerpo);
  } catch (e) {
    throw new ErrorTemporal("No se pudo conectar con Mercado Pago", { cause: e });
  }
  const detalle = `Mercado Pago respondió ${resp.status}${datos?.message ? `: ${datos.message}` : ""}`;
  if (resp.status === 400 || resp.status === 404) throw new ErrorNoAplica(detalle, resp.status);
  // 5xx, 429, 408, 401/403 (token mal configurado) y cualquier otro fallo: reintentar
  if (!resp.ok || !datos) throw new ErrorTemporal(detalle);
  return datos;
}

// Normaliza una orden (API de Orders)
export function normalizarOrden(o, id) {
  const estado = texto(o?.status).toLowerCase();
  const pagado = Number(o?.total_paid_amount);
  return {
    folio: texto(o?.external_reference),
    aprobado: APROBADOS.has(estado),
    cerrado: CERRADOS.has(estado),
    monto: Number.isFinite(pagado) && pagado > 0 ? pagado : Number(o?.total_amount),
    referencia: texto(o?.id) || id,
    estado,
    correo: o?.payer?.email,
  };
}

// Normaliza un pago (API de Payments, notificaciones antiguas) al mismo formato
export function normalizarPago(p, id) {
  const estado = texto(p?.status).toLowerCase();
  return {
    folio: texto(p?.external_reference),
    aprobado: APROBADOS.has(estado),
    cerrado: false,
    monto: Number(p?.transaction_amount),
    referencia: texto(p?.id) || id,
    estado,
    correo: p?.payer?.email,
  };
}

export const leerOrden = async (id, opciones) => normalizarOrden(await consultarMP(`/v1/orders/${encodeURIComponent(id)}`, opciones), id);
export const leerPago = async (id) => normalizarPago(await consultarMP(`/v1/payments/${encodeURIComponent(id)}`), id);

// ───────────────────────── Firma ─────────────────────────

/**
 * Valida x-signature solo si existe MP_WEBHOOK_SECRET; sin la variable no se exige firma.
 * Devuelve true (aceptar) o false (rechazar).
 */
export function firmaValida(req) {
  const secreto = texto(process.env.MP_WEBHOOK_SECRET);
  if (!secreto) return true;

  const partes = Object.fromEntries(
    texto(req.headers?.["x-signature"])
      .split(",")
      .map((p) => p.split("=").map(texto))
  );
  if (!partes.ts || !/^[0-9a-f]{64}$/i.test(partes.v1 ?? "")) return false;

  const id = texto(req.query?.["data.id"]).toLowerCase();
  const requestId = texto(req.headers?.["x-request-id"]);
  const manifiesto = `${id ? `id:${id};` : ""}${requestId ? `request-id:${requestId};` : ""}ts:${partes.ts};`;
  const esperado = createHmac("sha256", secreto).update(manifiesto).digest();
  return timingSafeEqual(esperado, Buffer.from(partes.v1, "hex"));
}
