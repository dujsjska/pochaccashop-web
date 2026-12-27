// Reglas puras de la lista de regalos (sin React ni Supabase, para poder probarlas).
export const MAX_PIEZAS = 999;
const MAX_LINEAS = 200; // muy por encima de una lista real; respeta el límite de tamaño de la base

export const aCantidad = (n) => Math.min(MAX_PIEZAS, Math.max(0, Math.floor(Number(n) || 0)));

// Deja solo { llave: piezas > 0 } venga de donde venga (localStorage o base)
export function limpiarLista(datos) {
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) return {};
  return Object.fromEntries(
    Object.entries(datos)
      .map(([llave, n]) => [llave, aCantidad(n)])
      .filter(([llave, n]) => n > 0 && llave.length <= 80)
      .slice(0, MAX_LINEAS),
  );
}

export const mismaLista = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

/**
 * Decide qué lista queda al iniciar sesión o volver a la pestaña.
 *  - dueno null: era una lista de invitado → se suma a la de la cuenta (gana la cantidad mayor).
 *  - dueno = userId: manda la cuenta, salvo que haya cambios locales sin subir.
 *  - dueno distinto: era de otra cuenta en este navegador → no se mezcla.
 * Devuelve { lista, subir }.
 */
export function conciliar({ local, remota, dueno, pendiente, userId }) {
  if (dueno && dueno !== userId) return { lista: remota, subir: false };
  if (dueno) return pendiente ? { lista: local, subir: true } : { lista: remota, subir: false };
  const lista = { ...remota };
  for (const [llave, n] of Object.entries(local)) lista[llave] = Math.max(n, lista[llave] || 0);
  const unida = limpiarLista(lista);
  return { lista: unida, subir: !mismaLista(unida, remota) };
}
