// src/utils/asistenteReglas.js — Asistente por reglas, 100% local (sin IA externa ni llamadas de red).
//
// responderPregunta(pregunta, productoActual) → { escalar, mensaje, intencion }
// productoActual: el objeto de useProductos (nombre, precio, antes, stock, variantes,
// precios_mayoreo, piezas_por_caja, desc) y, opcionalmente, `caracteristicas`
// ([{ titulo, items: [{ nombre, valor }] }]). Puede ser null fuera de una ficha.
import { calcularMayoreo, normalizarEscalones, normalizarPiezasPorCaja } from "./mayoreo.js";
import { ENVIO_GRATIS, COSTO_ENVIO, mxn, normal } from "../config/tienda.js";

const DIAS_ENTREGA = "2–4 días hábiles"; // mismo texto que ProductoDetallePage

const limpiar = (t) => normal(t).replace(/[^a-z0-9]+/g, " ").trim();
const pzas = (n) => `${n} ${n === 1 ? "pieza" : "piezas"}`;
const respuesta = (intencion, mensaje, escalar = false) => ({ intencion, mensaje, escalar });
const escalar = (mensaje, intencion = "desconocida") => respuesta(intencion, mensaje, true);
const OFRECER = "Puedo enviar tu duda por un ticket privado a nuestro equipo.";

// Casos que siempre necesitan a una persona
const HUMANO = /\b(persona|humano|asesor|agente|alguien|vendedor|encargado|queja|reclam\w*|reembols\w*|devoluci\w*|devolver|garantia|cancelar|factur\w*|danad\w*|rot[oa]s?|defectuos\w*|equivocad\w*|no (me )?(ha )?llego|mi (pedido|paquete|compra|orden)|folio|rastre\w*|numero de guia|meses sin intereses|msi|apartado|apartar|personaliz\w*)\b/;

const INTENCIONES = {
  cupones: /\b(cupon\w*|codigos? (de )?(descuento|promo\w*)|codigo promocional|descuentos?|promo\w*)\b/,
  mayoreo: /\b(mayoreo|mayorista|al por mayor|por mayor|cajas?|docenas?|volumen|revender|reventa|distribuidor\w*)\b/,
  envios: /\b(envio\w*|envian|enviar|mandan|entrega\w*|llega\w*|tarda\w*|paqueteria|domicilio)\b/,
  pagos: /\b(pago|pagos|pagar|pagas|spei|transferencia\w*|mercado ?pago|tarjetas?|oxxo|efectivo|deposito|clabe|paypal|contra ?entrega)\b/,
  stock: /\b(stock|disponib\w*|existencias?|agotad\w*|quedan?|inventario|hay|tienen?|tienes|piezas?)\b/,
  variantes: /\b(variantes?|colou?r(es)?|tallas?|modelos?|disenos?|opciones|personajes?|presentacion\w*|estilos?)\b/,
  caracteristicas: /\b(caracteristicas?|material\w*|medidas?|mide|miden|tamano\w*|dimension\w*|peso|pesa|capacidad|hech[oa]s? de|descripcion|especificacion\w*|detalles|incluye|trae|cm|centimetros)\b/,
  precio: /\b(precios?|cuesta\w*|cuestan|costos?|vale[ns]?|cuanto es|cuanto sale\w*|a como)\b/,
};
const STOCK_FUERTE = /\b(stock|disponib\w*|existencias?|agotad\w*|quedan?|inventario)\b/;

function leerProducto(p) {
  if (!p?.nombre) return null;
  const precio = Number(p.precio) || 0;
  const variantes = (Array.isArray(p.variantes) ? p.variantes : [])
    .filter((v) => v?.id && v.nombre && v.activo !== false)
    .map((v) => ({ nombre: String(v.nombre).trim(), precio: Number(v.precio) > 0 ? Number(v.precio) : precio, stock: Math.max(0, Math.floor(Number(v.stock) || 0)) }));
  return {
    nombre: p.nombre,
    precio,
    antes: Number(p.antes) > precio ? Number(p.antes) : null,
    stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
    variantes,
    sinConfirmar: Boolean(p.variantesSinConfirmar),
    escalones: normalizarEscalones(p.precios_mayoreo),
    caja: normalizarPiezasPorCaja(p.piezas_por_caja),
    desc: String(p.desc ?? p.descripcion ?? "").trim(),
    caracteristicas: (Array.isArray(p.caracteristicas) ? p.caracteristicas : []).flatMap((s) => s?.items ?? []).filter((i) => i?.nombre && i?.valor),
  };
}

// Variante mencionada en la pregunta (si hay varias coincidencias, la de nombre más largo)
const varianteEn = (q, p) =>
  [...p.variantes].sort((a, b) => b.nombre.length - a.nombre.length).find((v) => {
    const n = limpiar(v.nombre);
    return n && ` ${q} `.includes(` ${n} `);
  });

const cantidadEn = (q) => {
  const m = /\b(\d{1,5}) (piezas?|pzas?|pz|unidades)\b|\b(?:por|para|llevo|compro|comprando|si son) (\d{1,5})\b/.exec(q);
  return m ? Number(m[1] ?? m[3]) : null;
};

function rangoPrecio(p) {
  const precios = p.variantes.length ? p.variantes.map((v) => v.precio) : [p.precio];
  return { min: Math.min(...precios), max: Math.max(...precios) };
}

function textoStock(q, p) {
  const v = varianteEn(q, p);
  if (v) return v.stock > 0 ? `De «${v.nombre}» quedan ${pzas(v.stock)}.` : `«${v.nombre}» está agotado por ahora.`;
  if (p.variantes.length) return `Disponibilidad de ${p.nombre}:\n${p.variantes.map((x) => `• ${x.nombre}: ${x.stock > 0 ? pzas(x.stock) : "agotado"}`).join("\n")}`;
  return p.stock > 0 ? `${p.nombre} está disponible: quedan ${pzas(p.stock)}.` : `${p.nombre} está agotado por ahora.`;
}

function textoVariantes(p) {
  if (!p.variantes.length) return `${p.nombre} se vende en una sola opción (no tiene variantes de color, talla o modelo).`;
  return `Opciones de ${p.nombre}:\n${p.variantes.map((v) => `• ${v.nombre}: ${mxn(v.precio)} (${v.stock > 0 ? pzas(v.stock) : "agotado"})`).join("\n")}`;
}

function textoPrecio(q, p) {
  const v = varianteEn(q, p);
  const { min, max } = rangoPrecio(p);
  const base = v ? v.precio : min;
  const cantidad = cantidadEn(q);
  if (cantidad > 0 && (v || min === max)) {
    const r = calcularMayoreo({ precioBase: base, precios_mayoreo: p.escalones, cantidad });
    const hay = v ? v.stock : p.variantes.length ? Math.max(...p.variantes.map((x) => x.stock)) : p.stock;
    const aviso = cantidad > hay ? ` Ojo: ahora hay ${pzas(hay)} disponibles${p.variantes.length && !v ? " como máximo por opción" : ""}.` : "";
    return `${pzas(cantidad)}${v ? ` de «${v.nombre}»` : ""}: ${mxn(r.precioUnitario)} c/u, total ${mxn(r.importe)} (sin envío).${aviso}`;
  }
  if (v) return `«${v.nombre}» cuesta ${mxn(v.precio)} por pieza.`;
  if (min !== max) return `${p.nombre} cuesta de ${mxn(min)} a ${mxn(max)} según la opción.`;
  const antes = p.antes && (!p.variantes.length || base === p.precio) ? ` (antes ${mxn(p.antes)})` : "";
  return `${p.nombre} cuesta ${mxn(base)} por pieza${antes}.`;
}

function respuestaMayoreo(q, p) {
  const v = varianteEn(q, p);
  const { min, max } = rangoPrecio(p);
  const tope = v ? v.precio : max;
  const escalones = p.escalones.filter((e) => e.precio_unitario < tope);
  const caja = p.caja ? `La caja trae ${pzas(p.caja)}.` : "";
  if (!escalones.length) {
    return escalar(`${caja ? `${caja} ` : ""}${p.nombre} no tiene precios de mayoreo publicados. ${OFRECER}`, "mayoreo");
  }
  const lineas = escalones.map((e) => `• Desde ${pzas(e.cantidad_minima)}: ${mxn(e.precio_unitario)} c/u`).join("\n");
  const nota = p.variantes.length ? "\nEl escalón se calcula por opción: no se suman piezas de opciones distintas." : "";
  const distinto = !v && min !== max ? "\nUn escalón nunca sube el precio de una opción más barata." : "";
  const calculo = cantidadEn(q) ? `\n${textoPrecio(q, p)}` : "";
  return respuesta("mayoreo", `Mayoreo de ${p.nombre}:\n${lineas}${caja ? `\n${caja}` : ""}${nota}${distinto}${calculo}`);
}

const TEMAS = [
  [/\b(material\w*|hech[oa]s? de)\b/, /material|compos|tela/],
  [/\b(medidas?|mide|miden|tamano\w*|dimension\w*|cm|centimetros)\b/, /medida|tamano|dimension|alto|ancho|largo|diametro|\bcm\b/],
  [/\b(peso|pesa)\b/, /peso|gramos|\bg\b|\bkg\b/],
  [/\bcapacidad\b/, /capacidad|\bml\b|litro/],
  [/\b(incluye|trae)\b/, /incluye|contenido|trae|contiene/],
];

function respuestaCaracteristicas(q, p) {
  const linea = (i) => `• ${i.nombre}: ${i.valor}`;
  const tema = TEMAS.find(([pregunta]) => pregunta.test(q));
  if (tema) {
    const items = p.caracteristicas.filter((i) => tema[1].test(limpiar(`${i.nombre} ${i.valor}`)));
    if (items.length) return respuesta("caracteristicas", `${p.nombre}:\n${items.map(linea).join("\n")}`);
    if (tema[1].test(limpiar(p.desc))) return respuesta("caracteristicas", `Esto dice la descripción de ${p.nombre}:\n${p.desc}`);
    return escalar(`No tengo ese dato de ${p.nombre}. ${OFRECER}`, "caracteristicas");
  }
  const partes = [p.desc, ...p.caracteristicas.map(linea)].filter(Boolean);
  if (!partes.length) return escalar(`Todavía no hay ficha técnica de ${p.nombre}. ${OFRECER}`, "caracteristicas");
  return respuesta("caracteristicas", `${p.nombre}:\n${partes.join("\n")}`);
}

function textoEnvios(p) {
  const gratis = p && rangoPrecio(p).min >= ENVIO_GRATIS ? " Este producto ya alcanza el envío gratis." : "";
  return `Enviamos a todo México y la entrega es en ${DIAS_ENTREGA}. El envío cuesta ${mxn(COSTO_ENVIO)} y es gratis en compras desde ${mxn(ENVIO_GRATIS)}.${gratis}`;
}

const textoPagos = () =>
  "Puedes pagar con:\n• Transferencia SPEI (0% comisión): al confirmar tu pedido verás los datos bancarios y usas tu folio como concepto.\n• Mercado Pago: tarjeta de crédito, débito o efectivo en OXXO.";

const textoCupones = () =>
  "Si tienes un cupón, escríbelo en «¿Tienes un cupón?» dentro de tu carrito y pulsa Aplicar. Ahí mismo verás si es válido y cuánto ahorras. Se usa un cupón por pedido.";

export function responderPregunta(pregunta, productoActual) {
  const q = limpiar(pregunta);
  if (!q) return respuesta("vacia", "Escribe tu duda sobre precio, existencias, envíos, pagos o mayoreo.");
  if (HUMANO.test(q)) return escalar(`Eso lo debe revisar una persona. ${OFRECER}`, "humano");

  let intenciones = Object.keys(INTENCIONES).filter((k) => INTENCIONES[k].test(q));
  const quitar = (k) => (intenciones = intenciones.filter((x) => x !== k));
  // «hay», «tienen» o «piezas» solos no convierten otra duda en una de existencias
  if (intenciones.some((k) => k !== "stock" && k !== "precio") && !STOCK_FUERTE.test(q) && !intenciones.includes("variantes")) quitar("stock");
  // «cuánto cuesta el envío / por mayoreo» no pregunta el precio base
  if (intenciones.includes("envios") || intenciones.includes("mayoreo")) quitar("precio");
  // «precio por 12 piezas» no pregunta existencias
  if (intenciones.includes("precio") && !STOCK_FUERTE.test(q)) quitar("stock");

  const p = leerProducto(productoActual);
  // Nombrar una opción sin más («¿y el rosa?») = preguntar por sus existencias
  if (!intenciones.length && p && varianteEn(q, p)) intenciones = ["stock"];

  if (!intenciones.length) {
    if (/^(hola|buen[oa]s?( (dias|tardes|noches))?|que tal|saludos)( buen[oa]s?( (dias|tardes|noches))?)?$/.test(q)) {
      return respuesta("saludo", "¡Hola! Pregúntame por precio, existencias, opciones, mayoreo, envíos, cupones o formas de pago.");
    }
    if (/^(muchas )?gracias$/.test(q)) return respuesta("gracias", "¡Con gusto!");
    return escalar(`No estoy seguro de poder responder eso. ${OFRECER}`);
  }

  const resolver = (k) => {
    if (k === "cupones") return respuesta(k, textoCupones());
    if (k === "envios") return respuesta(k, textoEnvios(p));
    if (k === "pagos") return respuesta(k, textoPagos());
    if (!p) return escalar(`Abre la página del producto y pregúntame ahí para darte el dato exacto. Si prefieres, ${OFRECER.toLowerCase()}`, k);
    // Sin las variantes no se puede afirmar existencias, opciones ni precios
    if (p.sinConfirmar && k !== "caracteristicas") return respuesta(k, "Ahora no pude cargar las opciones de este producto, así que no puedo confirmar precio ni existencias. Reintenta en un momento.");
    if (k === "mayoreo") return respuestaMayoreo(q, p);
    if (k === "caracteristicas") return respuestaCaracteristicas(q, p);
    if (k === "stock") return respuesta(k, textoStock(q, p));
    if (k === "variantes") return respuesta(k, textoVariantes(p));
    return respuesta(k, textoPrecio(q, p));
  };

  // La lista de opciones ya incluye existencias y precio
  if (intenciones.includes("variantes") && !varianteEn(q, p ?? { variantes: [] })) { quitar("stock"); quitar("precio"); }

  // «¿tienen en color rosa?» se responde solo con las existencias de esa opción
  if (intenciones.includes("stock") && p && varianteEn(q, p)) quitar("variantes");

  const partes = intenciones.slice(0, 2).map(resolver);
  return {
    intencion: partes[0].intencion,
    mensaje: [...new Set(partes.map((r) => r.mensaje))].join("\n\n"),
    escalar: partes.some((r) => r.escalar),
  };
}
