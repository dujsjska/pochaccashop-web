import { Landmark, CreditCard } from "lucide-react";

// Cambia aquí las reglas de envío (deben coincidir con api/crear-pedido.js y api/crear-pago.js)
export const ENVIO_GRATIS = 1500;
export const COSTO_ENVIO = 99;

export const CLAVE_CARRITO = "surtido-carrito";
export const CLAVE_PEDIDOS = "pochacca-pedidos";

// LLENA TUS DATOS REALES (lo que quede vacío no se muestra)
export const CONTACTO = {
  whatsapp: "", // con lada de país, ej. 521XXXXXXXXXX
  correo: "",
  mercadoLibre: "", // enlace a tu tienda POCHACCA2013
};

// DATOS PARA TRANSFERENCIA SPEI: reemplaza los placeholders por los reales
export const DATOS_SPEI = {
  banco: "NOMBRE DEL BANCO",
  titular: "NOMBRE DEL TITULAR",
  clabe: "000000000000000000", // 18 dígitos
};

export const POLITICAS = {
  Envíos: "Enviamos a todo México. El envío es gratis en compras desde $1,500 MXN; en compras menores cuesta $99 MXN.",
  "Cambios y devoluciones": "Si tienes un problema con tu pedido, contáctanos con tu folio y te atenderemos directamente.",
  Privacidad: "Usamos tu nombre y teléfono únicamente para gestionar tu pedido y contactarte. Si pagas con Mercado Pago, tu correo se comparte con Mercado Pago para procesar el pago. Tu carrito y tus folios también se guardan en este navegador.",
};

export const METODOS_PAGO = [
  ["spei", Landmark, "Transferencia SPEI (0% comisión)", "Pagas desde tu banca en línea"],
  ["mp", CreditCard, "Tarjeta / OXXO (Mercado Pago)", "Crédito, débito o efectivo en OXXO"],
];

// Nivel de zoom de la lupa en la vista ampliada (entre 1.8x y 2.5x)
export const ZOOM_NIVEL = 2.2;

export const leer = (clave, defecto) => {
  try { return JSON.parse(localStorage.getItem(clave)) ?? defecto; } catch { return defecto; }
};
export const guardar = (clave, valor) => {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch {}
};

export const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
// Acepta "189", "$1,299" o "1299.50"
export const numero = (v) => Number(String(v ?? "").replace(/[$,\s]/g, "")) || 0;

export const normal = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/* ───────────── Compartidos por varios componentes (antes eran constantes sueltas de App.jsx) ───────────── */

export function leerCarrito() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_CARRITO));
    return guardado && typeof guardado === "object" ? guardado : {};
  } catch { return {}; }
}

export const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const btn = "rounded-xl bg-amber-400 text-slate-900 font-bold px-5 py-3 transition hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed";
export const btnWA = "rounded-xl bg-green-600 text-white font-bold px-5 py-3 transition hover:bg-green-700 focus:outline-none focus:ring-4 focus:ring-green-300";
export const campo = "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600";
