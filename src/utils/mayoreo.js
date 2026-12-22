// src/utils/mayoreo.js — Cálculo de precios de mayoreo.
// Helper puro (sin navegador ni imports) para poder reutilizarlo después en /api.
// Las cantidades siempre son en piezas individuales y el escalón se calcula por línea (producto o variante).

const aCentavos = (n) => Math.round((Number(n) || 0) * 100);

// piezas_por_caja válido = entero > 1; cualquier otra cosa = null
export function normalizarPiezasPorCaja(valor) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 1 ? n : null;
}

// Escalones válidos, numéricos y ordenados por cantidad_minima ascendente
export function normalizarEscalones(lista) {
  return (Array.isArray(lista) ? lista : [])
    .map((e) => ({ cantidad_minima: Number(e?.cantidad_minima), precio_unitario: Number(e?.precio_unitario) }))
    .filter((e) => Number.isInteger(e.cantidad_minima) && e.cantidad_minima > 0 && Number.isFinite(e.precio_unitario) && e.precio_unitario > 0)
    .sort((a, b) => a.cantidad_minima - b.cantidad_minima);
}

/**
 * precioBase = precio de la variante (o del producto si es simple); cantidad = piezas de esa línea.
 * Un escalón nunca sube el precio: se cobra el menor entre el precio base y los escalones alcanzados.
 *
 * Devuelve:
 *  precioBase, precioUnitario  → pesos
 *  importe, ahorro             → totales de la línea en pesos
 *  escalonActivo               → escalón que baja el precio, o null
 *  siguienteEscalon            → próximo escalón que lo bajaría más ({ ..., faltan }), o null
 *  piezasPorCaja, cajas        → tamaño de caja (o null) y cajas completas en `cantidad`
 */
export function calcularMayoreo({ precioBase, precios_mayoreo, piezas_por_caja, cantidad }) {
  const piezas = Math.max(0, Math.floor(Number(cantidad) || 0));
  const baseC = aCentavos(precioBase);
  const escalones = normalizarEscalones(precios_mayoreo);

  let unitarioC = baseC;
  let escalonActivo = null;
  for (const e of escalones) {
    if (e.cantidad_minima > piezas) break;
    const c = aCentavos(e.precio_unitario);
    if (c < unitarioC) {
      unitarioC = c;
      escalonActivo = e;
    }
  }

  const siguiente = escalones.find((e) => e.cantidad_minima > piezas && aCentavos(e.precio_unitario) < unitarioC);
  const piezasPorCaja = normalizarPiezasPorCaja(piezas_por_caja);

  return {
    precioBase: baseC / 100,
    precioUnitario: unitarioC / 100,
    importe: (unitarioC * piezas) / 100,
    ahorro: ((baseC - unitarioC) * piezas) / 100,
    escalonActivo,
    siguienteEscalon: siguiente ? { ...siguiente, faltan: siguiente.cantidad_minima - piezas } : null,
    piezasPorCaja,
    cajas: piezasPorCaja ? Math.floor(piezas / piezasPorCaja) : 0,
  };
}
