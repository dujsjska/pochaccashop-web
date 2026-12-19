import { useEffect, useState } from "react";
import { supabase, urlImagen } from "../lib/supabase";
import { numero } from "../config/tienda";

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
  };
}

// Unidades de un producto que ya están en el carrito (nunca negativas ni mayores al stock)
export const cantidadEnCarrito = (carrito, p) => Math.min(p.stock, Math.max(0, Math.floor(Number(carrito[p.id]) || 0)));

// Stock disponible = stock total - lo que ya está en el carrito. Devuelve etiqueta y estado del botón.
export function infoStock(p, enCarrito) {
  const disp = Math.max(0, p.stock - enCarrito);
  if (disp === 0) return { disp, agotado: true, texto: "Agotado", clase: "bg-slate-200 text-slate-600", punto: "bg-slate-400" };
  if (disp > 5) return { disp, agotado: false, texto: "Disponible", clase: "bg-lime-100 text-lime-800", punto: "bg-lime-600" };
  const texto = disp === 1 ? "Última pieza" : enCarrito === 0 ? `Últimas ${disp} piezas` : `Quedan ${disp}`;
  return { disp, agotado: false, texto, clase: "bg-amber-100 text-amber-800", punto: "bg-amber-500" };
}

// Carga el catálogo activo desde Supabase. `recargar()` reintenta (botón Reintentar y recarga tras un 409).
export default function useProductos() {
  const [productos, setProductos] = useState([]);
  const [estado, setEstado] = useState("cargando"); // cargando | listo | error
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
        setProductos((data ?? []).map(filaAProducto).filter((p) => p.id && p.nombre && p.precio > 0));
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
