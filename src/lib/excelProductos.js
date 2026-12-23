// src/lib/excelProductos.js — Plantilla, lectura del .xlsx y del .zip de fotos.
// exceljs y fflate se cargan solo al usarse, para no engordar la tienda.

export const HOJAS = {
  productos: ["sku", "nombre", "categoria", "stock", "precio", "precio_anterior", "descripcion", "piezas_por_caja", "visible"],
  mayoreo: ["sku", "cantidad_minima", "precio_unitario_mxn"],
  caracteristicas: ["sku", "seccion", "clave", "valor"],
  variantes: ["sku", "nombre", "precio", "stock", "activa", "foto"],
};
const MAX_XLSX = 5 * 1024 * 1024;
const MAX_ZIP = 200 * 1024 * 1024;
const MAX_PRODUCTOS = 2000;
const MAX_FOTOS = 10;
const IMAGEN = /\.(jpe?g|png|webp|gif)$/i;
const ANCHOS = { nombre: 45, descripcion: 60, categoria: 20, foto: 28, seccion: 28, clave: 22, valor: 28 };

const clave = (v) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();

const EJEMPLO = {
  productos: [["EJEMPLO-1", "Espejo De Bolsillo Figura Moño Dama", "Accesorios", 0, 109, 200, "Espejo de bolsillo color morado. Venta por unidad.", 10, "si"]],
  mayoreo: [["EJEMPLO-1", 50, 50]],
  caracteristicas: [["EJEMPLO-1", "Características principales", "Material", "Plástico"]],
  variantes: [["EJEMPLO-1", "Morado", 109, 100, "si", "morado.jpg"], ["EJEMPLO-1", "Azul marino", 109, 1, "si", ""]],
};
const INSTRUCCIONES = [
  "Las hojas se unen por la columna sku. Todo sku de las otras hojas debe estar también en productos.",
  "Las filas cuyo sku empieza con EJEMPLO se ignoran.",
  "Celda vacía = no cambiar (en productos nuevos: stock 0, visible si, variante activa si).",
  "Un guion (-) borra: precio_anterior, piezas_por_caja, descripcion o el precio propio de una variante.",
  "Productos nuevos: nombre, categoria y precio son obligatorios.",
  "mayoreo y caracteristicas: si un sku tiene filas, reemplazan TODAS las actuales.",
  "variantes: se crean o actualizan por nombre; no se borran (usa activa = no).",
  "Fotos (.zip): SKU_1.jpg a SKU_10.jpg; la 1 es la principal. Reemplazan las fotos del producto.",
  "Foto de variante: escribe en la columna foto el nombre exacto del archivo dentro del .zip.",
];

// datosHojas: { productos: [[...]], ... }. Sin argumento genera la plantilla con ejemplos.
export async function crearLibro(categorias = [], datosHojas = EJEMPLO) {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  for (const [nombre, columnas] of Object.entries(HOJAS)) {
    const h = libro.addWorksheet(nombre, { views: [{ state: "frozen", ySplit: 1 }] });
    h.columns = columnas.map((c) => ({ header: c, width: ANCHOS[c] ?? 16, style: c === "sku" ? { numFmt: "@" } : {} }));
    h.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1D3A" } };
    for (const fila of datosHojas[nombre] ?? []) h.addRow(fila);

    const hasta = Math.max(500, h.rowCount + 200);
    const validar = (col, regla) => {
      const i = columnas.indexOf(col);
      if (i < 0) return;
      const letra = String.fromCharCode(65 + i);
      h.dataValidations.add(`${letra}2:${letra}${hasta}`, { allowBlank: true, showErrorMessage: true, errorTitle: col, ...regla });
    };
    const siNo = { type: "list", formulae: ['"si,no"'], error: "Escribe si o no." };
    validar("visible", siNo);
    validar("activa", siNo);
    const entero = (min) => ({ type: "whole", operator: "greaterThanOrEqual", formulae: [min], error: `Entero de ${min} o más.` });
    validar("cantidad_minima", entero(2));
    const positivo = { type: "decimal", operator: "greaterThan", formulae: [0], error: "Número mayor a 0." };
    validar("precio_unitario_mxn", positivo);
    if (nombre === "productos") validar("stock", entero(0));
    if (nombre === "variantes") validar("stock", entero(0));
    // Lista de categorías, permitiendo escribir una nueva
    if (categorias.length) validar("categoria", { type: "list", formulae: [`listas!$A$1:$A$${categorias.length}`], showErrorMessage: false });
  }
  const ayuda = libro.addWorksheet("instrucciones");
  ayuda.getColumn(1).width = 100;
  for (const t of INSTRUCCIONES) ayuda.addRow([t]);
  if (categorias.length) {
    const listas = libro.addWorksheet("listas", { state: "hidden" });
    for (const c of categorias) listas.addRow([c]);
  }
  return libro.xlsx.writeBuffer();
}

// Convierte el catálogo actual a filas. Sin incluirStock las celdas de stock quedan vacías (= no cambiar).
export function catalogoAHojas(productos, incluirStock) {
  const h = { productos: [], mayoreo: [], caracteristicas: [], variantes: [] };
  const num = (v) => (v == null ? "" : Number(v));
  const siNo = (b) => (b ? "si" : "no");
  for (const p of productos) {
    h.productos.push([p.sku, p.nombre, p.categorias?.nombre ?? "", incluirStock ? p.stock : "", num(p.precio), num(p.precio_anterior), p.descripcion ?? "", p.piezas_por_caja ?? "", siNo(p.activo)]);
    for (const e of [...(p.precios_mayoreo ?? [])].sort((a, b) => a.cantidad_minima - b.cantidad_minima)) {
      h.mayoreo.push([p.sku, e.cantidad_minima, Number(e.precio_unitario)]);
    }
    for (const s of Array.isArray(p.caracteristicas) ? p.caracteristicas : []) {
      for (const i of s.items ?? []) h.caracteristicas.push([p.sku, s.titulo, i.nombre, i.valor]);
    }
    for (const v of [...(p.producto_variantes ?? [])].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
      h.variantes.push([p.sku, v.nombre, num(v.precio), incluirStock ? v.stock : "", siNo(v.activo), ""]);
    }
  }
  return h;
}

export function descargar(buffer, nombre) {
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function valorCelda(v) {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v !== "object") return v;
  if (v.richText) return v.richText.map((t) => t.text).join("");
  if ("result" in v) return valorCelda(v.result);
  if ("text" in v) return valorCelda(v.text);
  return "#ERROR";
}

// Devuelve { productos: [...], errores: [{hoja, fila, sku, mensaje}] }
export async function leerLibro(archivo) {
  if (archivo.size > MAX_XLSX) throw new Error("El Excel pesa más de 5 MB.");
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(await archivo.arrayBuffer());
  } catch {
    throw new Error("No se pudo leer el archivo. Debe ser un .xlsx.");
  }
  if (!libro.getWorksheet("productos")) throw new Error('Falta la hoja "productos". Descarga la plantilla.');

  const errores = [];
  const filas = (nombre) => {
    const h = libro.getWorksheet(nombre);
    if (!h) return [];
    const columnas = [];
    h.getRow(1).eachCell((c, i) => { columnas[i] = clave(valorCelda(c.value)); });
    const desconocidas = columnas.filter((c) => c && !HOJAS[nombre].includes(c));
    if (desconocidas.length) throw new Error(`Hoja ${nombre}: columnas no reconocidas: ${desconocidas.join(", ")}.`);
    if (!columnas.includes("sku")) throw new Error(`Hoja ${nombre}: falta la columna sku.`);
    const out = [];
    h.eachRow((row, n) => {
      if (n === 1) return;
      const o = { fila: n };
      columnas.forEach((c, i) => { if (c) o[c] = valorCelda(row.getCell(i).value); });
      if (HOJAS[nombre].every((c) => String(o[c] ?? "").trim() === "")) return;
      o.sku = String(o.sku ?? "").trim();
      if (!clave(o.sku).startsWith("ejemplo")) out.push(o);
    });
    return out;
  };

  const porSku = new Map();
  for (const p of filas("productos")) {
    const k = clave(p.sku);
    if (!k) errores.push({ hoja: "productos", fila: p.fila, sku: "", mensaje: "Falta el SKU." });
    else if (porSku.has(k)) {
      porSku.get(k).bloqueado = true;
      errores.push({ hoja: "productos", fila: p.fila, sku: p.sku, mensaje: `SKU repetido (también en la fila ${porSku.get(k).fila}).` });
    } else porSku.set(k, { ...p, mayoreo: [], caracteristicas: [], variantes: [] });
  }
  if (porSku.size > MAX_PRODUCTOS) throw new Error(`Máximo ${MAX_PRODUCTOS} productos por archivo.`);
  for (const hoja of ["mayoreo", "caracteristicas", "variantes"]) {
    for (const { sku, ...resto } of filas(hoja)) {
      const p = porSku.get(clave(sku));
      if (p) p[hoja].push(resto);
      else errores.push({ hoja, fila: resto.fila, sku, mensaje: "Este SKU no está en la hoja productos." });
    }
  }
  return { productos: [...porSku.values()], errores };
}

const TIPO = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

export async function leerZip(archivo) {
  if (!archivo) return new Map();
  if (archivo.size > MAX_ZIP) throw new Error("El .zip pesa más de 200 MB. Divídelo.");
  const { unzip } = await import("fflate");
  const repetidos = new Set();
  const vistos = new Set();
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const entradas = await new Promise((ok, mal) =>
    unzip(bytes, {
      filter: (f) => {
        const base = f.name.split("/").pop();
        if (f.name.startsWith("__MACOSX") || base.startsWith(".") || !IMAGEN.test(base) || f.originalSize > 25 * 1024 * 1024) return false;
        (vistos.has(clave(base)) ? repetidos : vistos).add(clave(base));
        return true;
      },
    }, (e, d) => (e ? mal(new Error("No se pudo abrir el .zip.")) : ok(d)))
  );
  if (repetidos.size) throw new Error(`Hay fotos con el mismo nombre en el .zip: ${[...repetidos].slice(0, 5).join(", ")}.`);
  return new Map(
    Object.entries(entradas).map(([ruta, datos]) => {
      const base = ruta.split("/").pop();
      return [clave(base), new File([datos], base, { type: TIPO[base.split(".").pop().toLowerCase()] })];
    })
  );
}

// Asigna a cada producto sus archivos. Muta productos y devuelve errores + nombres sin usar.
export function emparejarFotos(productos, fotos) {
  const errores = [];
  const usadas = new Set();
  const porSku = new Map();
  for (const nombre of fotos.keys()) {
    const m = /^(.+)_(\d{1,2})\.[a-z]+$/.exec(nombre);
    if (!m) continue;
    if (!porSku.has(m[1])) porSku.set(m[1], []);
    porSku.get(m[1]).push({ n: Number(m[2]), nombre });
  }
  for (const p of productos) {
    const lista = (porSku.get(clave(p.sku)) ?? []).sort((a, b) => a.n - b.n);
    lista.forEach((f) => usadas.add(f.nombre));
    p.archivos = lista.map((f) => fotos.get(f.nombre));
    p.nFotos = lista.length;
    if (lista.length > MAX_FOTOS) errores.push({ hoja: "productos", fila: p.fila, sku: p.sku, mensaje: `Tiene ${lista.length} fotos; el máximo es ${MAX_FOTOS}.` });
    for (const v of p.variantes) {
      const nombre = clave(v.foto);
      v.archivo = nombre ? fotos.get(nombre) : undefined;
      v.conFoto = Boolean(v.archivo);
      if (v.archivo) usadas.add(nombre);
      else if (nombre) errores.push({ hoja: "variantes", fila: v.fila, sku: p.sku, mensaje: `No está "${v.foto}" en el .zip.` });
    }
  }
  return { errores, sinUsar: [...fotos.keys()].filter((n) => !usadas.has(n)) };
}
