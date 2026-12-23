// api/_importar.js — Carga masiva desde Excel (acciones que registra api/admin.js).
// El navegador manda las celdas tal cual; aquí se validan y se comparan contra la base.
// Celda vacía = no cambiar. "-" = borrar (precio_anterior, piezas_por_caja, descripcion, precio de variante).
import { createHash } from "node:crypto";

const BUCKET = "productos-fotos";
const MAX_FOTOS = 10;
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_LOTE = 200;
const SKU_OK = /^[A-Za-z0-9_-]{1,40}$/;

const txt = (v) => String(v ?? "").trim();
const unaLinea = (v) => txt(v).replace(/\s+/g, " ");
const vacio = (v) => txt(v) === "";
const clave = (v) => unaLinea(v).toLowerCase();

// Devuelve número o null si el texto no es un número limpio (no convierte "abc" en 0)
function numero(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = txt(v).replace(/^\$\s*/, "");
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return null;
  return Number(s.replace(/,/g, ""));
}
const dinero = (v) => {
  const n = numero(v);
  if (n === null || !(n > 0) || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return null;
  return Math.round(n * 100) / 100;
};
const entero = (v, min) => {
  const n = numero(v);
  return n !== null && Number.isInteger(n) && n >= min && n <= 1000000 ? n : null;
};
const booleano = (v) => {
  if (typeof v === "boolean") return v;
  const s = clave(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (["si", "true", "1", "verdadero"].includes(s)) return true;
  if (["no", "false", "0", "falso"].includes(s)) return false;
  return null;
};
const escalonesTexto = (l) => [...l].map((e) => `${e.cantidad_minima}:${Number(e.precio_unitario)}`).sort().join("|");
const seccionesTexto = (l) =>
  JSON.stringify((Array.isArray(l) ? l : []).map((s) => [s.titulo, (s.items || []).map((i) => [i.nombre, String(i.valor)])]));

// Compara un producto del Excel contra la base (actual = null si no existe)
export function evaluar(raw, actual, { categorias, nombres }) {
  const errores = [];
  const avisos = [];
  const cambios = [];
  const fila = {};
  const f = raw.fila;
  const error = (hoja, n, mensaje) => errores.push({ hoja, fila: n, mensaje });
  const err = (mensaje) => error("productos", f, mensaje);
  const poner = (col, valor, antes, etiqueta = col) => {
    if (actual && valor === antes) return;
    fila[col] = valor;
    const ver = (x) => (x === true ? "si" : x === false ? "no" : x ?? "vacío");
    cambios.push(actual ? `${etiqueta}: ${ver(antes)} → ${ver(valor)}` : `${etiqueta}: ${ver(valor)}`);
  };

  const sku = actual?.sku ?? txt(raw.sku);
  if (!SKU_OK.test(sku)) err("SKU obligatorio: hasta 40 letras, números, guion o guion bajo, sin espacios.");

  if (!vacio(raw.nombre)) {
    const nombre = unaLinea(raw.nombre);
    if (nombre.length < 2) err("El nombre debe tener al menos 2 caracteres.");
    else poner("nombre", nombre, actual?.nombre);
    if (!actual && nombres.has(clave(nombre))) avisos.push(`Ya existe otro producto llamado "${nombre}" con distinto SKU.`);
  } else if (!actual) err("Falta el nombre (obligatorio en productos nuevos).");

  let categoria = null;
  if (!vacio(raw.categoria)) {
    const nombre = unaLinea(raw.categoria);
    const existe = categorias.get(clave(nombre));
    const final = existe ?? nombre;
    if (!actual || clave(actual.categorias?.nombre) !== clave(final)) {
      categoria = { nombre: final };
      cambios.push(`categoría: ${actual ? `${actual.categorias?.nombre ?? "vacío"} → ` : ""}${final}`);
      if (!existe) avisos.push(`Se creará la categoría "${final}".`);
    }
  } else if (!actual) err("Falta la categoría (obligatoria en productos nuevos).");

  const precioActual = actual ? Number(actual.precio) : null;
  let precio = precioActual;
  if (!vacio(raw.precio)) {
    const n = dinero(raw.precio);
    if (n === null) err("precio debe ser un número mayor a 0 con máximo 2 decimales.");
    else { precio = n; poner("precio", n, precioActual); }
  } else if (!actual) err("Falta el precio (obligatorio en productos nuevos).");

  if (!vacio(raw.stock)) {
    const n = entero(raw.stock, 0);
    if (n === null) err("stock debe ser un entero de 0 o más.");
    else poner("stock", n, actual ? Number(actual.stock) : null);
  } else if (!actual) fila.stock = 0;

  const anteriorActual = actual?.precio_anterior == null ? null : Number(actual.precio_anterior);
  if (txt(raw.precio_anterior) === "-") poner("precio_anterior", null, anteriorActual);
  else if (!vacio(raw.precio_anterior)) {
    const n = dinero(raw.precio_anterior);
    if (n === null) err("precio_anterior debe ser un número mayor a 0 (o - para borrarlo).");
    else if (n !== anteriorActual || precio !== precioActual) {
      if (precio != null && n <= precio) err("precio_anterior debe ser mayor al precio actual.");
      else poner("precio_anterior", n, anteriorActual);
    }
  } else if (anteriorActual != null && precio !== precioActual && anteriorActual <= precio) {
    poner("precio_anterior", null, anteriorActual);
    avisos.push("Se quitará el precio anterior porque ya no es mayor al precio nuevo.");
  }

  if (!vacio(raw.descripcion)) {
    const d = txt(raw.descripcion) === "-" ? "" : txt(raw.descripcion).replace(/\r\n/g, "\n");
    const antes = actual ? txt(actual.descripcion).replace(/\r\n/g, "\n") : null;
    if (!actual || d !== antes) { fila.descripcion = d; cambios.push("descripción"); }
  }

  const piezasActual = actual?.piezas_por_caja ?? null;
  if (txt(raw.piezas_por_caja) === "-") poner("piezas_por_caja", null, piezasActual);
  else if (!vacio(raw.piezas_por_caja)) {
    const n = entero(raw.piezas_por_caja, 2);
    if (n === null) err("piezas_por_caja debe ser un entero mayor a 1 (o - para borrarlo).");
    else poner("piezas_por_caja", n, piezasActual);
  }

  if (!vacio(raw.visible)) {
    const b = booleano(raw.visible);
    if (b === null) err('visible debe ser "si" o "no".');
    else poner("activo", b, actual?.activo, "visible");
  }

  // Mayoreo: si hay filas, reemplazan todos los escalones
  let mayoreo = null;
  const actuales = actual?.precios_mayoreo ?? [];
  if (raw.mayoreo?.length) {
    const vistos = new Set();
    const lista = [];
    for (const e of raw.mayoreo) {
      const cantidad_minima = entero(e.cantidad_minima, 2);
      const precio_unitario = dinero(e.precio_unitario_mxn);
      if (cantidad_minima === null) error("mayoreo", e.fila, "cantidad_minima debe ser un entero mayor a 1.");
      else if (vistos.has(cantidad_minima)) error("mayoreo", e.fila, `La cantidad mínima ${cantidad_minima} está repetida.`);
      else if (precio_unitario === null) error("mayoreo", e.fila, "precio_unitario_mxn debe ser mayor a 0.");
      else lista.push({ cantidad_minima, precio_unitario, fila: e.fila });
      vistos.add(cantidad_minima);
    }
    if (!actual || escalonesTexto(lista) !== escalonesTexto(actuales)) {
      for (const e of lista) {
        if (precio != null && e.precio_unitario >= precio) error("mayoreo", e.fila, "El precio de mayoreo debe ser menor al precio normal.");
      }
      mayoreo = lista.map(({ cantidad_minima, precio_unitario }) => ({ cantidad_minima, precio_unitario }));
      cambios.push(`mayoreo: ${mayoreo.map((e) => `${e.cantidad_minima}+ a $${e.precio_unitario}`).join(", ")}`);
    }
  }
  if (!mayoreo && precio !== precioActual && actuales.some((e) => Number(e.precio_unitario) >= precio)) {
    avisos.push("Hay escalones de mayoreo iguales o mayores al precio nuevo (se cobrará el menor). Revísalos.");
  }

  // Características: si hay filas, reemplazan todas
  if (raw.caracteristicas?.length) {
    const secciones = new Map();
    for (const c of raw.caracteristicas) {
      const titulo = unaLinea(c.seccion) || "General";
      const nombre = unaLinea(c.clave);
      const valor = txt(c.valor);
      if (!nombre || !valor) { error("caracteristicas", c.fila, "Llena clave y valor."); continue; }
      const s = secciones.get(clave(titulo)) ?? { titulo, items: [] };
      if (s.items.some((i) => clave(i.nombre) === clave(nombre))) error("caracteristicas", c.fila, `"${nombre}" está repetida en ${s.titulo}.`);
      s.items.push({ nombre, valor });
      secciones.set(clave(titulo), s);
    }
    const lista = [...secciones.values()];
    if (!actual || seccionesTexto(lista) !== seccionesTexto(actual.caracteristicas)) {
      fila.caracteristicas = lista;
      cambios.push(`características: ${lista.reduce((n, s) => n + s.items.length, 0)}`);
    }
  }

  // Variantes: se crean o actualizan por nombre; nunca se borran
  const existentes = new Map((actual?.producto_variantes ?? []).map((v) => [clave(v.nombre), v]));
  const variantes = [];
  const vistas = new Set();
  const activas = new Map([...existentes].map(([k, v]) => [k, v.activo]));
  for (const x of raw.variantes ?? []) {
    const nombre = unaLinea(x.nombre);
    const e = (m) => error("variantes", x.fila, m);
    if (!nombre) { e("Falta el nombre de la variante."); continue; }
    const k = clave(nombre);
    if (vistas.has(k)) { e(`La variante "${nombre}" está repetida.`); continue; }
    vistas.add(k);
    const antes = existentes.get(k);
    const v = { nombre };
    const det = [];
    const set = (col, valor, previo, etiqueta) => {
      if (antes && valor === previo) return;
      v[col] = valor;
      det.push(col === "activo" ? etiqueta : `${etiqueta} ${valor ?? "del producto"}`);
    };
    const precioAntes = antes?.precio == null ? null : Number(antes.precio);
    if (txt(x.precio) === "-") set("precio", null, precioAntes, "precio");
    else if (!vacio(x.precio)) {
      const n = dinero(x.precio);
      if (n === null) e("precio debe ser mayor a 0, vacío o -.");
      else set("precio", n, precioAntes, "precio");
    }
    if (!vacio(x.stock)) {
      const n = entero(x.stock, 0);
      if (n === null) e("stock debe ser un entero de 0 o más.");
      else set("stock", n, antes ? Number(antes.stock) : null, "stock");
    }
    if (!vacio(x.activa)) {
      const b = booleano(x.activa);
      if (b === null) e('activa debe ser "si" o "no".');
      else set("activo", b, antes?.activo, b ? "activa" : "inactiva");
    }
    activas.set(k, v.activo ?? antes?.activo ?? true);
    if (x.conFoto) det.push("foto");
    if (!antes || det.length) {
      variantes.push(v);
      cambios.push(`variante ${antes ? "" : "nueva "}${nombre}${det.length ? `: ${det.join(", ")}` : ""}`);
    }
  }

  if (raw.nFotos > MAX_FOTOS) err(`Máximo ${MAX_FOTOS} fotos por producto.`);
  else if (raw.nFotos > 0) cambios.push(`fotos: ${raw.nFotos}${actual?.imagenes?.length ? ` (reemplazan ${actual.imagenes.length})` : ""}`);
  if (!actual && !raw.nFotos) avisos.push("Se creará sin fotos.");
  if ([...activas.values()].some(Boolean) && fila.stock > 0) avisos.push("Tiene variantes activas: la tienda usará el stock de las variantes, no este.");

  const accion = !actual ? "crear" : cambios.length ? "actualizar" : "sin_cambios";
  return { sku, fila: f, nombre: fila.nombre ?? actual?.nombre ?? unaLinea(raw.nombre), accion, cambios, errores, avisos, datos: { fila, categoria, mayoreo, variantes } };
}

export function accionesImportar({ datos, fallo, slug }) {
  const SELECT = "*, categorias(nombre), precios_mayoreo(cantidad_minima, precio_unitario), producto_variantes(nombre, precio, stock, activo, imagen_url, created_at)";

  // Catálogo completo, paginado (PostgREST corta en 1000 filas)
  async function catalogo(sb) {
    const todo = [];
    for (let i = 0; ; i += 1000) {
      const lote = datos(await sb.from("productos").select(SELECT).order("created_at").order("id").range(i, i + 999));
      todo.push(...lote);
      if (lote.length < 1000) return todo;
    }
  }

  async function uno(sb, sku) {
    if (!SKU_OK.test(sku)) return [];
    // ilike sin distinguir mayúsculas; "_" se escapa porque es comodín
    return datos(await sb.from("productos").select(SELECT).ilike("sku", sku.replace(/_/g, "\\_")).limit(1));
  }

  async function contexto(sb, sku) {
    const productos = sku === undefined ? await catalogo(sb) : await uno(sb, sku);
    const cats = datos(await sb.from("categorias").select("nombre"));
    return {
      porSku: new Map(productos.map((p) => [clave(p.sku), p])),
      categorias: new Map(cats.map((c) => [clave(c.nombre), c.nombre])),
      nombres: new Set(productos.map((p) => clave(p.nombre))),
      productos,
    };
  }

  const esPropia = (sb, u) => String(u).startsWith(sb.storage.from(BUCKET).getPublicUrl("").data.publicUrl);

  return {
    // dryRun: no escribe nada
    async importar_validar(sb, b) {
      const lista = Array.isArray(b.productos) ? b.productos : [];
      if (!lista.length || lista.length > MAX_LOTE) throw fallo(400, `Envía de 1 a ${MAX_LOTE} productos por lote.`);
      const ctx = await contexto(sb);
      return {
        resultados: lista.map((raw) => {
          const { datos: _, ...r } = evaluar(raw, ctx.porSku.get(clave(raw.sku)) ?? null, ctx);
          return r;
        }),
      };
    },

    // Un producto = una transacción (función SQL importar_producto). Se vuelve a validar.
    async importar_producto(sb, b) {
      const raw = b.producto || {};
      const ctx = await contexto(sb, txt(raw.sku));
      const r = evaluar(raw, ctx.porSku.get(clave(raw.sku)) ?? null, ctx);
      if (r.errores.length) throw fallo(400, r.errores.map((e) => `${e.hoja} fila ${e.fila}: ${e.mensaje}`).join(" "));

      const { fila, categoria, mayoreo, variantes } = r.datos;
      const fotos = (Array.isArray(b.imagenes) ? b.imagenes : []).filter((u) => esPropia(sb, u)).slice(0, MAX_FOTOS);
      if (fotos.length) fila.imagenes = fotos;
      for (const [nombre, url] of Object.entries(b.fotosVariantes || {})) {
        if (!esPropia(sb, url)) continue;
        const k = clave(nombre);
        const v = variantes.find((x) => clave(x.nombre) === k);
        if (v) v.imagen_url = url;
        else if (raw.variantes?.some((x) => clave(x.nombre) === k)) variantes.push({ nombre: unaLinea(nombre), imagen_url: url });
      }
      if (categoria) categoria.slug = slug(categoria.nombre);
      if (r.accion === "sin_cambios" && !fotos.length && !variantes.length) return { sku: r.sku, accion: "sin_cambios" };

      const { data, error } = await sb.rpc("importar_producto", {
        p: { sku: r.sku, fila, categoria, mayoreo, variantes: variantes.length ? variantes : null },
      });
      if (error) {
        if (error.code === "PGRST202") throw fallo(500, "Falta correr supabase/importar_producto.sql en Supabase.");
        throw fallo(500, error.message);
      }
      return { sku: r.sku, accion: data.creado ? "crear" : "actualizar" };
    },

    // Nombre por contenido: reimportar la misma foto no genera copias
    async importar_foto(sb, b) {
      const m = /^data:image\/jpeg;base64,(.+)$/s.exec(String(b.data || ""));
      const buffer = m ? Buffer.from(m[1], "base64") : null;
      if (!buffer?.length) throw fallo(400, "Foto no válida.");
      if (buffer.length > MAX_BYTES) throw fallo(413, "La foto comprimida pesa más de 3 MB.");
      const ruta = `importadas/${createHash("sha256").update(buffer).digest("hex").slice(0, 32)}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(ruta, buffer, { contentType: "image/jpeg", cacheControl: "31536000", upsert: true });
      if (error) throw fallo(500, `No se pudo subir la foto: ${error.message}`);
      return { publicUrl: sb.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl };
    },

    async importar_catalogo(sb) {
      const { productos, categorias } = await contexto(sb);
      return { productos, categorias: [...categorias.values()].sort() };
    },
  };
}
