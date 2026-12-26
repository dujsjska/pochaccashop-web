// src/hooks/useProductos.js
import { useEffect, useMemo, useState } from "react";
import { supabase, urlImagen } from "../lib/supabase";
import { numero } from "../config/tienda";
import { normalizarEscalones, normalizarPiezasPorCaja } from "../utils/mayoreo";

// Junta las imágenes del producto (columna imagenes text[]), sin vacíos ni repetidas.
// Acepta URLs completas o nombres de archivo dentro del bucket "productos".
export function leerImagenes(valor) {
  const lista = Array.isArray(valor) ? valor : [];
  return [...new Set(lista.map((v) => urlImagen(v)).filter(Boolean))];
}

// Convierte una fila de Supabase al formato que usan tarjetas, galería, carrito y PromocionesSection
export function filaAProducto(f, orden = 0) {
  const precio = numero(f.precio);
  const antes = numero(f.precio_anterior);
  const imagenes = leerImagenes(f.imagenes);
  const cat = Array.isArray(f.categorias) ? f.categorias[0] : f.categorias;
  return {
    id: f.id, // uuid (texto)
    orden, // posición original (created_at), reemplaza el orden por id numérico
    sku: f.sku || "",
    nombre: (f.nombre || "").trim(),
    categoria: (cat?.nombre || "").trim() || "Otros",
    categoriaSlug: cat?.slug || "otros",
    precio,
    antes: antes > precio ? antes : null,
    desc: (f.descripcion || "").trim(),
    imagenes,
    imagen: imagenes[0] || "",
    foto: imagenes[0] || "",
    stock: Math.max(0, Math.floor(numero(f.stock))),
    promos: Array.isArray(f.promos) ? f.promos.map((x) => String(x).trim()).filter(Boolean) : [],
    variantes: [], // variantes activas (tabla producto_variantes); vacío = producto simple
    piezas_por_caja: normalizarPiezasPorCaja(f.piezas_por_caja), // null = no se vende por caja
    precios_mayoreo: normalizarEscalones(f.precios_mayoreo), // vacío = sin mayoreo
  };
}

// Llave de una línea del carrito: producto simple → "<producto_id>"; con variante → "<producto_id>:<variante_id>"
export const llaveCarrito = (productoId, varianteId) => (varianteId ? `${productoId}:${varianteId}` : String(productoId));

// Fila de producto_variantes → variante lista para la UI. `precio` ya viene resuelto:
// si la variante no tiene precio propio (NULL) usa el del producto.
export function filaAVariante(f, precioBase) {
  const propio = numero(f.precio);
  return {
    id: f.id,
    nombre: (f.nombre || "").trim(),
    precio: propio > 0 ? propio : precioBase,
    precioPropio: propio > 0,
    stock: Math.max(0, Math.floor(numero(f.stock))),
    imagen: urlImagen(f.imagen_url) || "",
  };
}

// Si el producto tiene variantes activas, su stock total pasa a ser la suma de las variantes
// (así tarjetas e insignias muestran la disponibilidad real). Sin variantes devuelve el producto intacto.
function conVariantes(p, filas) {
  const variantes = (filas ?? []).map((f) => filaAVariante(f, p.precio)).filter((v) => v.id && v.nombre);
  if (!variantes.length) return p;
  return { ...p, variantes, stock: variantes.reduce((s, v) => s + v.stock, 0) };
}

// Unidades en el carrito. Sin `v`: producto simple, o el total de todas sus variantes si las tiene.
// Con `v`: solo esa variante. Nunca negativas ni mayores al stock.
export function cantidadEnCarrito(carrito, p, v = null) {
  if (!v && p.variantes?.length) return p.variantes.reduce((s, x) => s + cantidadEnCarrito(carrito, p, x), 0);
  const tope = v ? v.stock : p.stock;
  return Math.min(tope, Math.max(0, Math.floor(Number(carrito[llaveCarrito(p.id, v?.id)]) || 0)));
}

// Stock disponible = stock total - lo que ya está en el carrito. Devuelve etiqueta y estado del botón.
// `p` puede ser un producto o una variante: solo se usa `.stock`.
export function infoStock(p, enCarrito) {
  // No se sabe si tiene opciones: ni "Disponible" ni "Agotado", y no se puede agregar
  if (p.variantesSinConfirmar) return { disp: 0, agotado: false, sinConfirmar: true, texto: "Por confirmar", clase: "bg-slate-200 text-slate-600", punto: "bg-slate-400" };
  const disp = Math.max(0, p.stock - enCarrito);
  if (disp === 0) return { disp, agotado: true, texto: "Agotado", clase: "bg-slate-200 text-slate-600", punto: "bg-slate-400" };
  if (disp > 5) return { disp, agotado: false, texto: "Disponible", clase: "bg-lime-100 text-lime-800", punto: "bg-lime-600" };
  const texto = disp === 1 ? "Última pieza" : enCarrito === 0 ? `Últimas ${disp} piezas` : `Quedan ${disp}`;
  return { disp, agotado: false, texto, clase: "bg-amber-100 text-amber-800", punto: "bg-amber-500" };
}

// Variantes activas de todos los productos. Devuelve null si no se pudieron cargar: no es lo mismo
// que [] (nadie tiene variantes). El catálogo se sigue mostrando, pero sin permitir comprar.
async function cargarVariantesActivas(signal) {
  try {
    const { data, error } = await supabase
      .from("producto_variantes")
      .select("id, producto_id, nombre, precio, stock, imagen_url, created_at")
      .eq("activo", true)
      .order("created_at", { ascending: true })
      .abortSignal(signal);
    if (error) throw error;
    return data ?? [];
  } catch (e) {
    if (!signal.aborted) console.error("No se pudieron cargar las variantes:", e);
    return null;
  }
}

const EVENTO_RESENAS = "pocha:resenas";
// Se llama al publicar o borrar una opinión para refrescar las estrellas del catálogo sin recargarlo
export const avisarCambioResenas = () => window.dispatchEvent(new Event(EVENTO_RESENAS));

// Map producto_id → { promedio, resenas }. Una sola consulta agrupada para todo el catálogo
// (la función SQL de "Lo más vendido"). Si falla, las tarjetas simplemente no muestran estrellas.
function useCalificaciones(intento) {
  const [mapa, setMapa] = useState(() => new Map());

  useEffect(() => {
    if (!supabase) return;
    let turno = 0; // descarta respuestas viejas
    const cargar = async () => {
      const mio = ++turno;
      const { data, error } = await supabase.rpc("obtener_mas_vendidos");
      if (mio !== turno || error) return;
      setMapa(new Map(
        (data ?? [])
          .filter((f) => f.resenas > 0)
          .map((f) => [String(f.producto_id), { promedio: Number(f.estrellas), resenas: f.resenas }]),
      ));
    };
    cargar();
    window.addEventListener(EVENTO_RESENAS, cargar);
    return () => { turno++; window.removeEventListener(EVENTO_RESENAS, cargar); };
  }, [intento]);

  return mapa;
}

// Carga el catálogo activo desde Supabase. `recargar()` reintenta (botón Reintentar y recarga tras un 409).
export default function useProductos() {
  const [productos, setProductos] = useState([]);
  const [estado, setEstado] = useState("cargando"); // cargando | listo | error
  const [intento, setIntento] = useState(0);
  const [errorVariantes, setErrorVariantes] = useState(false); // catálogo cargado, variantes no

  useEffect(() => {
    if (!supabase) { setEstado("error"); return; }
    const control = new AbortController();
    setEstado("cargando");
    (async () => {
      try {
        const [resp, filasVariantes] = await Promise.all([
          supabase
            .from("productos")
            .select("id, sku, nombre, precio, precio_anterior, stock, descripcion, imagenes, promos, created_at, piezas_por_caja, categorias(nombre, slug), precios_mayoreo(cantidad_minima, precio_unitario)")
            .eq("activo", true)
            .order("created_at", { ascending: true })
            .order("cantidad_minima", { referencedTable: "precios_mayoreo", ascending: true })
            .abortSignal(control.signal),
          cargarVariantesActivas(control.signal),
        ]);
        const { data, error } = resp;
        if (error) throw error;
        if (control.signal.aborted) return;

        const fallaron = filasVariantes === null;
        const porProducto = new Map();
        for (const v of filasVariantes ?? []) {
          const k = String(v.producto_id);
          if (!porProducto.has(k)) porProducto.set(k, []);
          porProducto.get(k).push(v);
        }
        setProductos(
          (data ?? [])
            .map((f, i) => conVariantes(filaAProducto(f, i), porProducto.get(String(f.id))))
            .filter((p) => p.id && p.nombre && p.precio > 0)
            .map((p) => (fallaron ? { ...p, variantesSinConfirmar: true } : p)),
        );
        setErrorVariantes(fallaron);
        setEstado("listo");
      } catch (e) {
        if (!control.signal.aborted) setEstado("error");
      }
    })();
    return () => control.abort();
  }, [intento]);

  const recargar = () => setIntento((i) => i + 1);

  const calificaciones = useCalificaciones(intento);
  // Los productos con opiniones llevan además `promedio` y `resenas`
  const conCalificacion = useMemo(
    () => (calificaciones.size ? productos.map((p) => ({ ...p, ...calificaciones.get(String(p.id)) })) : productos),
    [productos, calificaciones],
  );

  return { productos: conCalificacion, estado, errorVariantes, recargar };
}
