import { Gift, ShoppingBag, Trash2, Loader2 } from "lucide-react";
import { Foto } from "./CategoriasGrid";
import { Cantidad } from "./VistaRapidaModal";
import { Corazon, Destello, Huellita } from "./Kawaii";
import useListaRegalos from "../hooks/useListaRegalos";
import { cantidadEnCarrito, infoStock } from "../hooks/useProductos";
import { calcularMayoreo } from "../utils/mayoreo";
import { mxn } from "../config/tienda";

const btnAmbar = "inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 px-5 py-2.5 text-sm font-extrabold text-[#0B1B4A] shadow-[0_4px_10px_-4px_rgba(217,119,6,.6),inset_0_1px_0_rgba(255,255,255,.55)] transition hover:from-amber-200 hover:to-amber-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/70 disabled:cursor-not-allowed disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-500 disabled:shadow-none";
const btnSuave = "inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-sky-200 bg-white px-5 py-2 text-sm font-extrabold text-[#0B1B4A] transition hover:border-sky-300 hover:bg-sky-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";

// Une una línea guardada con el catálogo actual: precio, stock y piezas que faltan en el carrito
function resolver(item, productos, carrito) {
  const p = productos.find((x) => String(x.id) === item.producto_id);
  if (!p) return { ...item, estado: "no-disponible" };
  if (p.variantesSinConfirmar) return { ...item, p, estado: "sin-confirmar" };
  const conOpciones = Boolean(p.variantes?.length);
  const v = item.variante_id ? p.variantes?.find((x) => String(x.id) === item.variante_id) ?? null : null;
  // La opción guardada ya no existe, o el producto ahora tiene opciones y no hay una elegida
  if ((item.variante_id || conOpciones) && !v) return { ...item, p, estado: "elegir-opcion" };

  const stock = v ? v.stock : p.stock;
  const enCarrito = cantidadEnCarrito(carrito, p, v);
  const { disp } = infoStock({ stock }, enCarrito);
  const porPasar = Math.max(0, Math.min(item.cantidad - enCarrito, disp));
  const precios = calcularMayoreo({
    precioBase: v ? v.precio : p.precio,
    precios_mayoreo: p.precios_mayoreo,
    piezas_por_caja: p.piezas_por_caja,
    cantidad: Math.min(item.cantidad, stock), // nunca se cotizan más piezas de las que hay
  });
  return { ...item, p, v, stock, enCarrito, porPasar, precios, estado: stock > 0 ? "ok" : "agotado" };
}

function Vacia({ onIrCatalogo }) {
  return (
    <div className="relative overflow-hidden rounded-[28px] border border-pink-100 bg-gradient-to-b from-sky-50 to-pink-50 px-6 py-14 text-center">
      <Destello size={18} className="pocha-brillo absolute left-[14%] top-8" />
      <Destello size={12} className="pocha-brillo absolute right-[18%] top-14" />
      <Corazon size={16} className="absolute bottom-8 left-[18%]" />
      <Huellita size={34} className="absolute bottom-6 right-[14%] rotate-12 opacity-60" />
      <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-white shadow-sm ring-1 ring-pink-100">
        <Gift size={38} className="text-pink-400" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-xl font-extrabold text-[#0B1B4A]">Tu lista de regalos está esperando</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">Guarda aquí los detalles que quieres regalar (o que te regalen) y pídelos cuando quieras.</p>
      <button type="button" className={`${btnAmbar} mt-5`} onClick={onIrCatalogo}>
        <ShoppingBag size={16} aria-hidden="true" />Ver catálogo
      </button>
    </div>
  );
}

function Linea({ linea, onPasar, onQuitar, onCantidad, onVerProducto }) {
  const { p, v, estado, cantidad, precios, porPasar, enCarrito, stock } = linea;
  const nombre = p?.nombre ?? "Producto ya no disponible";
  const disponible = estado === "ok";

  return (
    <li className="flex gap-3 rounded-[22px] border border-slate-200/80 bg-white p-3 shadow-[0_8px_18px_-12px_rgba(30,64,175,.2)]">
      {p ? (
        <button type="button" onClick={() => onVerProducto(p)} aria-label={`Ver detalle de ${nombre}`} className="h-24 w-24 shrink-0 self-start overflow-hidden rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60">
          <Foto key={v?.imagen || p.foto} p={{ nombre, foto: v?.imagen || p.foto }} compacta className="h-24 w-24 text-xs" />
        </button>
      ) : (
        <span className="grid h-24 w-24 shrink-0 place-items-center self-start rounded-2xl bg-slate-100"><Gift size={28} className="text-slate-400" aria-hidden="true" /></span>
      )}

      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-semibold text-slate-900">{nombre}</p>
        {v && <p className="line-clamp-1 text-xs text-slate-500">{v.nombre}</p>}

        {disponible && (
          <>
            <p className="mt-1 text-lg font-extrabold text-[#0B1B4A]">{mxn(precios.importe)}</p>
            <p className="text-xs text-slate-600">
              {precios.escalonActivo && <s className="mr-1 text-slate-400">{mxn(precios.precioBase)}</s>}
              <b>{mxn(precios.precioUnitario)} c/u</b>
              {precios.escalonActivo && ` · Mayoreo desde ${precios.escalonActivo.cantidad_minima} pzas`}
            </p>
            {precios.ahorro > 0 && <p className="text-xs font-semibold text-green-700">Ahorras {mxn(precios.ahorro)}</p>}
            {cantidad > stock && <p className="text-xs font-semibold text-amber-700">Solo hay {stock} en existencia</p>}
            {enCarrito > 0 && <p className="text-xs font-semibold text-blue-700">En tu carrito: {enCarrito}</p>}
          </>
        )}
        {estado === "agotado" && <p className="mt-1 text-xs font-bold text-slate-500">Agotado por ahora</p>}
        {estado === "sin-confirmar" && <p className="mt-1 text-xs font-bold text-slate-500">Disponibilidad por confirmar</p>}
        {estado === "elegir-opcion" && <p className="mt-1 text-xs font-bold text-amber-700">Elige una opción disponible</p>}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {disponible && (
            <>
              <Cantidad valor={Math.min(cantidad, stock)} max={stock} cambiar={onCantidad} />
              <button type="button" className={btnAmbar} disabled={porPasar === 0} onClick={onPasar}>
                <ShoppingBag size={15} aria-hidden="true" />
                {porPasar > 0 ? "Al carrito" : "Ya en tu carrito"}
              </button>
            </>
          )}
          {estado === "elegir-opcion" && <button type="button" className={btnSuave} onClick={() => onVerProducto(p)}>Ver opciones</button>}
        </div>
      </div>

      <button type="button" onClick={onQuitar} aria-label={`Quitar ${nombre}${v ? ` — ${v.nombre}` : ""} de la lista`} className="self-start rounded-full p-1.5 text-slate-400 transition hover:bg-pink-50 hover:text-red-600">
        <Trash2 size={18} />
      </button>
    </li>
  );
}

/**
 * Props (las pasa App.jsx):
 *  productos, estado, carrito  → catálogo y carrito actuales
 *  onPasarAlCarrito(lineas, { abrirCarrito }) → lineas = [{ producto, variante, cantidad }]
 *  onVerProducto(producto), onIrCatalogo(), onReintentar()
 */
export default function ListaRegalos({ productos, estado, carrito, onPasarAlCarrito, onVerProducto, onIrCatalogo, onReintentar }) {
  const { items, cantidadTotal, quitar, fijarCantidad, vaciar } = useListaRegalos();

  let contenido;
  if (items.length === 0) {
    contenido = <Vacia onIrCatalogo={onIrCatalogo} />;
  } else if (productos.length === 0 && estado === "cargando") {
    contenido = <p className="flex items-center justify-center gap-2 py-16 text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando tu lista…</p>;
  } else if (productos.length === 0 && estado === "error") {
    contenido = (
      <div className="py-16 text-center">
        <p className="mb-4 text-slate-600">No pudimos cargar los productos. Tu lista sigue guardada.</p>
        <button type="button" className={btnSuave} onClick={onReintentar}>Reintentar</button>
      </div>
    );
  } else {
    const lineas = items.map((x) => resolver(x, productos, carrito));
    const disponibles = lineas.filter((l) => l.estado === "ok");
    const total = disponibles.reduce((s, l) => s + Math.round(l.precios.importe * 100), 0) / 100;
    const paraCarrito = (l) => ({ producto: l.p, variante: l.v ?? null, cantidad: l.porPasar });
    const pendientes = disponibles.filter((l) => l.porPasar > 0).map(paraCarrito);
    const hayEnCarrito = disponibles.some((l) => l.enCarrito > 0);

    contenido = (
      <>
        <ul className="space-y-3">
          {lineas.map((l) => (
            <Linea
              key={l.llave}
              linea={l}
              onPasar={() => onPasarAlCarrito([paraCarrito(l)], { abrirCarrito: false })}
              onQuitar={() => quitar(l.producto_id, l.variante_id)}
              onCantidad={(n) => fijarCantidad(l.producto_id, l.variante_id, n)}
              onVerProducto={onVerProducto}
            />
          ))}
        </ul>

        <div className="mt-4 rounded-[22px] border border-pink-100 bg-gradient-to-b from-sky-50 to-pink-50 p-4">
          <div className="flex items-center justify-between text-[#0B1B4A]">
            <span className="font-semibold">Total estimado</span>
            <span className="text-xl font-extrabold">{mxn(total)}</span>
          </div>
          <p className="text-xs text-slate-500">Precios actuales. El total final y el envío se ven en el carrito.</p>
          <button
            type="button"
            className={`${btnAmbar} mt-3 w-full py-3`}
            disabled={pendientes.length === 0 && !hayEnCarrito}
            onClick={() => onPasarAlCarrito(pendientes, { abrirCarrito: true })}
          >
            <ShoppingBag size={16} aria-hidden="true" />Pasar todo al carrito / Hacer pedido
          </button>
          <button type="button" className="mx-auto mt-2 block text-xs font-semibold text-slate-500 underline hover:text-red-600" onClick={() => window.confirm("¿Vaciar tu lista de regalos?") && vaciar()}>
            Vaciar lista
          </button>
        </div>
      </>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-4 flex items-center gap-2 text-2xl font-extrabold text-[#0B1B4A]">
        <Gift size={26} className="text-pink-400" aria-hidden="true" />
        Lista de regalos
        {cantidadTotal > 0 && <span className="rounded-full bg-pink-100 px-2.5 py-0.5 text-sm text-pink-700">{cantidadTotal}</span>}
      </h1>
      {contenido}
    </section>
  );
}
