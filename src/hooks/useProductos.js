import { useEffect, useState } from "react";
import { supabase, urlImagen } from "../lib/supabase";
import { numero } from "../config/tienda";

const SEP_VARIANTE = ":";

export function claveCarrito(productoId, varianteId = null) {
  const pid = String(productoId || "").trim();
  const vid = varianteId ? String(varianteId).trim() : "";
  return vid ? `${pid}${SEP_VARIANTE}${vid}` : pid;
}

export function parsearClaveCarrito(clave) {
  const raw = String(clave || "");
  const idx = raw.indexOf(SEP_VARIANTE);
  if (idx === -1) return { productoId: raw, varianteId: null };
  return {
    productoId: raw.slice(0, idx),
    varianteId: raw.slice(idx + 1) || null,
  };
}

export function leerImagenes(valor) {
  const lista = Array.isArray(valor) ? valor : [];
  return [...new Set(lista.map((v) => urlImagen(v)).filter(Boolean))];
}

function normalizarVariante(v, precioBase) {
  const precioRaw = v?.precio;
  const precioNum = precioRaw === null || precioRaw === undefined || precioRaw === "" ? null : numero(precioRaw);
  const precio = precioNum && precioNum > 0 ? precioNum : null;
  const imagenUrl = v?.imagen_url ? urlImagen(v.imagen_url) : "";
  return {
    id: String(v.id),
    producto_id: String(v.producto_id),
    nombre: String(v.nombre || "").trim(),
    precio,
    precioEfectivo: precio ?? precioBase,
    stock: Math.max(0, Math.floor(numero(v.stock))),
    imagen_url: imagenUrl || null,
    activo: v.activo !== false,
  };
}

export function filaAProducto(f, orden = 0, variantesRaw = []) {
  const precio = numero(f.precio);
  const antes = numero(f.precio_anterior);
  const imagenes = leerImagenes(f.imagenes);
  const cat = Array.isArray(f.categorias) ? f.categorias[0] : f.categorias;
  const variantes = (Array.isArray(variantesRaw) ? variantesRaw : [])
    .filter((v) => v && v.id && v.activo !== false && String(v.nombre || "").trim())
    .map((v) => normalizarVariante(v, precio));

  return {
    id: f.id,
    orden,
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
    variantes,
  };
}

export function resolverObjetivoStock(p, varianteId = null) {
  if (varianteId && Array.isArray(p?.variantes) && p.variantes.length > 0) {
    const v = p.variantes.find((x) => String(x.id) === String(varianteId));
    if (v) {
      return {
        variante: v,
        stock: v.stock,
        precio: v.precio ?? p.precio,
        clave: claveCarrito(p.id, v.id),
      };
    }
  }
  return {
    variante: null,
    stock: p.stock,
    precio: p.precio,
    clave: claveCarrito(p.id, null),
  };
}

export const cantidadEnCarrito = (carrito, p, varianteId = null) => {
  const { stock, clave } = resolverObjetivoStock(p, varianteId);
  return Math.min(stock, Math.max(0, Math.floor(Number(carrito?.[clave]) || 0)));
};

export function infoStock(p, enCarrito, stockOverride = null) {
  const stockBase = stockOverride === null ? p.stock : Math.max(0, Math.floor(Number(stockOverride) || 0));
  const disp = Math.max(0, stockBase - enCarrito);
  if (disp === 0) return { disp, agotado: true, texto: "Agotado", clase: "bg-slate-200 text-slate-600", punto: "bg-slate-400" };
  if (disp > 5) return { disp, agotado: false, texto: "Disponible", clase: "bg-lime-100 text-lime-800", punto: "bg-lime-600" };
  const texto = disp === 1 ? "Última pieza" : enCarrito === 0 ? `Últimas ${disp} piezas` : `Quedan ${disp}`;
  return { disp, agotado: false, texto, clase: "bg-amber-100 text-amber-800", punto: "bg-amber-500" };
}

export default function useProductos() {
  const [productos, setProductos] = useState([]);
  const [estado, setEstado] = useState("cargando");
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!supabase) { setEstado("error"); return; }
    const control = new AbortController();
    setEstado("cargando");
    (async () => {
      try {
        const { data, error } = await supabase
          .from("productos")
          .select("id, sku, nombre, precio, precio_anterior, stock, descripcion, imagenes, promos, created_at, categorias(nombre, slug)")
          .eq("activo", true)
          .order("created_at", { ascending: true })
          .abortSignal(control.signal);
        if (error) throw error;

        const filas = data ?? [];
        const ids = filas.map((f) => f.id).filter(Boolean);
        const variantesPorProducto = new Map();

        if (ids.length > 0) {
          const { data: variantesData, error: errVar } = await supabase
            .from("producto_variantes")
            .select("id, producto_id, nombre, precio, stock, imagen_url, activo, created_at")
            .in("producto_id", ids)
            .eq("activo", true)
            .order("created_at", { ascending: true })
            .abortSignal(control.signal);

          if (!errVar && Array.isArray(variantesData)) {
            for (const v of variantesData) {
              const key = String(v.producto_id);
              const lista = variantesPorProducto.get(key) || [];
              lista.push(v);
              variantesPorProducto.set(key, lista);
            }
          }
        }

        setProductos(
          filas
            .map((f, idx) => filaAProducto(f, idx, variantesPorProducto.get(String(f.id)) || []))
            .filter((p) => p.id && p.nombre && p.precio > 0)
        );
        setEstado("listo");
      } catch (e) {
        if (!control.signal.aborted) setEstado("error");
      }
    })();
    return () => control.abort();
  }, [intento]);

  const recargar = () => setIntento((i) => i + 1);

  return { productos, estado, recargar };
}
