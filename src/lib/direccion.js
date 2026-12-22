// src/lib/direccion.js — convierte la dirección entre campos y el texto de perfiles.direccion
export const ESTADOS_MX = ["Aguascalientes", "Baja California", "Baja California Sur", "Campeche", "Chiapas", "Chihuahua", "Ciudad de México", "Coahuila", "Colima", "Durango", "Estado de México", "Guanajuato", "Guerrero", "Hidalgo", "Jalisco", "Michoacán", "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla", "Querétaro", "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora", "Tabasco", "Tamaulipas", "Tlaxcala", "Veracruz", "Yucatán", "Zacatecas"];

export const MAX_DIRECCION = 300; // mismo límite que tenía el textarea

const ETIQUETAS = [
  ["calle", "Calle"], ["exterior", "Núm. ext."], ["interior", "Núm. int."], ["colonia", "Colonia"],
  ["municipio", "Municipio"], ["estado", "Estado"], ["cp", "C.P."], ["referencias", "Ref."],
];
export const DIRECCION_VACIA = Object.fromEntries(ETIQUETAS.map(([k]) => [k, ""]));

const limpiar = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

// Una línea "Etiqueta: valor" por dato; los opcionales vacíos se omiten
export function armarDireccion(d) {
  return ETIQUETAS.map(([k, t]) => (limpiar(d[k]) ? `${t}: ${limpiar(d[k])}` : null)).filter(Boolean).join("\n");
}

// Devuelve null si el texto no tiene el formato de arriba (dirección antigua en texto libre)
export function leerDireccion(texto) {
  const d = { ...DIRECCION_VACIA };
  for (const linea of String(texto ?? "").trim().split(/\r?\n/)) {
    const campo = ETIQUETAS.find(([, t]) => linea.startsWith(`${t}: `));
    if (!campo) return null;
    d[campo[0]] = linea.slice(campo[1].length + 2).trim();
  }
  return Object.keys(validarDireccion(d)).length ? null : d;
}

export function validarDireccion(d) {
  const e = {};
  if (!/^\d{5}$/.test(limpiar(d.cp))) e.cp = "Escribe los 5 dígitos.";
  if (!ESTADOS_MX.includes(d.estado)) e.estado = "Elige un estado.";
  if (!limpiar(d.municipio)) e.municipio = "Escribe tu municipio o alcaldía.";
  if (!limpiar(d.colonia)) e.colonia = "Escribe tu colonia.";
  if (!limpiar(d.calle)) e.calle = "Escribe la calle.";
  if (!limpiar(d.exterior)) e.exterior = "Escribe el número o S/N.";
  return e;
}

// Datos extra de la libreta (no van en el texto de perfiles.direccion)
export function validarEnvio(d) {
  const e = {};
  if (limpiar(d.nombre).length < 3) e.nombre = "Escribe el nombre de quien recibe.";
  if (!/^\d{10}$/.test(d.telefono)) e.telefono = "Escribe los 10 dígitos.";
  return { ...e, ...validarDireccion(d) };
}

const plano = (v) => limpiar(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// SEPOMEX usa nombres oficiales ("Coahuila de Zaragoza", "México"); se ajustan a ESTADOS_MX
function normalizarEstado(v) {
  const n = plano(v);
  if (n === "mexico") return "Estado de México";
  if (n === "distrito federal") return "Ciudad de México";
  return ESTADOS_MX.find((e) => n === plano(e) || n.startsWith(`${plano(e)} de `)) ?? "";
}

export async function buscarCP(cp, signal) {
  const r = await fetch(`/api/cp?cp=${cp}`, { signal });
  if (r.status === 404) throw new Error("No encontramos ese C.P. Revísalo o llena los campos a mano.");
  if (!r.ok) throw new Error("No pudimos consultar el C.P. Llena los campos a mano.");
  const data = await r.json();
  return {
    estado: normalizarEstado(data.estado),
    municipio: limpiar(data.municipio),
    colonias: [...new Set((data.colonias ?? []).map(limpiar).filter(Boolean))],
  };
}
