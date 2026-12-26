// api/_direccion.js — validación de la dirección de envío (crear-pedido.js y crear-pago.js)
// Mismos nombres de campo que la tabla direcciones_envio.

// Todo pedido debe llevar dirección de envío
const DIRECCION_OBLIGATORIA = true;

// campo: [etiqueta, mínimo, máximo]
const CAMPOS = {
  nombre: ["el nombre de quien recibe", 3, 80],
  telefono: ["el teléfono de quien recibe (10 dígitos)", 10, 10],
  cp: ["el código postal (5 dígitos)", 5, 5],
  estado: ["el estado", 2, 80],
  municipio: ["el municipio", 2, 120],
  colonia: ["la colonia", 2, 120],
  calle: ["la calle", 2, 120],
  exterior: ["el número exterior", 1, 20],
  interior: ["el número interior", 0, 20],
  referencias: ["las referencias", 0, 300],
};

/** Devuelve { direccion } (null si no viene y es opcional) o { problema }. */
export function validarDireccion(valor) {
  if (valor === undefined || valor === null) {
    return DIRECCION_OBLIGATORIA ? { problema: "Captura tu dirección de envío." } : { direccion: null };
  }
  const direccion = {};
  for (const [campo, [etiqueta, min, max]] of Object.entries(CAMPOS)) {
    const crudo = valor[campo] ?? "";
    // Solo texto: un objeto o arreglo no debe colarse convertido a "[object Object]"
    if (typeof crudo !== "string") return { problema: `Revisa ${etiqueta}.` };
    let v = crudo.replace(/\s+/g, " ").trim();
    if (campo === "telefono") v = v.replace(/\D/g, "");
    const formatoMalo = (campo === "cp" && !/^\d{5}$/.test(v));
    if (v.length < min || v.length > max || formatoMalo) return { problema: `Revisa ${etiqueta}.` };
    direccion[campo] = v;
  }
  return { direccion };
}

/** Resumen sin datos personales para la descripción de Mercado Pago. */
export const resumenEnvio = (d) => (d ? ` | Envío: CP ${d.cp}, ${d.municipio}, ${d.estado}` : "");
