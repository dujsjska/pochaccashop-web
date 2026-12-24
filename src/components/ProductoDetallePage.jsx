// src/components/ProductoDetallePage.jsx
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ShoppingBag, Truck, Star, Loader2, ShieldCheck, PackageCheck, MessageCircle, Gift } from "lucide-react";
import { Galeria, Cantidad } from "./VistaRapidaModal";
import { InsigniaStock } from "./ProductoCard";
import { Corazon, Huellita } from "./Kawaii";
import { ENVIO_GRATIS, mxn } from "../config/tienda";
import { infoStock, cantidadEnCarrito, avisarCambioResenas } from "../hooks/useProductos";
import { calcularMayoreo } from "../utils/mayoreo";
import { alClicEnlace, rutaCategoria } from "../hooks/useRuta";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import Carruseles from "./Carruseles";
import useListaRegalos from "../hooks/useListaRegalos";
import AsistenteModal from "./AsistenteModal";
import Estrellas from "./Estrellas";
import { SelectorFotos, FotosResena, subirFotos, borrarFotos } from "./ResenaFotos";

const enlace = "rounded hover:text-blue-900 hover:underline focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
const boton = `rounded-full px-6 py-3 font-extrabold ${foco} disabled:cursor-not-allowed disabled:opacity-50`;
const tarjeta = "rounded-[28px] border border-slate-200 bg-white p-5 sm:p-8";
const fecha = (iso) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

// Tabla de escalones. Solo muestra los que bajan el precio de referencia.
// `cantidad` = piezas que tendría la línea (carrito + selección); 0 si aún falta elegir opción.
function TablaMayoreo({ escalones, precio, cantidad, necesitaElegir }) {
  const filas = escalones.filter((e) => e.precio_unitario < precio);
  if (!filas.length) return null;
  const activo = calcularMayoreo({ precioBase: precio, precios_mayoreo: escalones, cantidad }).escalonActivo;

  return (
    <div className="overflow-hidden rounded-2xl border border-amber-200">
      <table className="w-full text-left text-sm">
        <caption className="bg-amber-100 px-3 py-2 text-left font-extrabold text-[#0B1D3A]">Precios de mayoreo</caption>
        <thead className="bg-amber-50 text-xs text-slate-600">
          <tr>
            <th scope="col" className="px-3 py-1.5 font-semibold">Cantidad</th>
            <th scope="col" className="px-3 py-1.5 text-right font-semibold">Precio por pieza</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((e) => {
            const on = activo?.cantidad_minima === e.cantidad_minima;
            return (
              <tr key={e.cantidad_minima} className={`border-t border-amber-100 ${on ? "bg-lime-100 font-extrabold text-[#0B1D3A]" : "text-slate-700"}`}>
                <td className="px-3 py-2">{e.cantidad_minima} pzas o más{on && <span className="sr-only"> (precio aplicado)</span>}</td>
                <td className="px-3 py-2 text-right">{mxn(e.precio_unitario)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-amber-100 px-3 py-2 text-xs text-slate-500">
        {necesitaElegir ? "Elige una opción. " : ""}Las cantidades de distintas opciones no se combinan.
      </p>
    </div>
  );
}

function useResenas(productoId) {
  const [lista, setLista] = useState([]);
  const [estado, setEstado] = useState("cargando"); // cargando | listo | error

  const cargar = useCallback(async () => {
    if (!productoId) return;
    if (!supabase) return setEstado("error");
    const { data, error } = await supabase
      .from("resenas")
      .select("id, user_id, autor_nombre, estrellas, comentario, imagenes, created_at")
      .eq("producto_id", productoId)
      .order("created_at", { ascending: false });
    if (error) return setEstado("error");
    setLista(data ?? []);
    setEstado("listo");
  }, [productoId]);

  useEffect(() => { cargar(); }, [cargar]);
  return { lista, estado, cargar };
}

function useFicha(productoId) {
  const [ficha, setFicha] = useState({});
  useEffect(() => {
    if (!productoId || !supabase) return;
    supabase.from("productos").select("caracteristicas, variantes").eq("id", productoId).maybeSingle()
      .then(({ data }) => setFicha(data ?? {}));
  }, [productoId]);
  const lista = (v) => (Array.isArray(v) ? v : []);
  return {
    secciones: lista(ficha.caracteristicas).filter((s) => lista(s?.items).length),
    variantes: lista(ficha.variantes).filter((v) => v?.nombre && v?.imagen),
  };
}

function FormResena({ productoId, userId, mia, recargar }) {
  const [estrellas, setEstrellas] = useState(mia?.estrellas ?? 0);
  const [texto, setTexto] = useState(mia?.comentario ?? "");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");

  const [fotos, setFotos] = useState(() => (mia?.imagenes ?? []).map((url) => ({ url })));
  const [procesando, setProcesando] = useState(false);

  const publicar = async (e) => {
    e.preventDefault();
    if (!estrellas) return setAviso("Elige de 1 a 5 estrellas."); // lo único obligatorio
    setEnviando(true);
    let nuevas;
    try {
      nuevas = await subirFotos(fotos.filter((f) => f.blob).map((f) => f.blob), userId);
    } catch {
      setEnviando(false);
      return setAviso("No pudimos subir tus fotos. Inténtalo de nuevo.");
    }
    const imagenes = [...fotos.filter((f) => !f.blob).map((f) => f.url), ...nuevas];
    const { error } = await supabase.from("resenas").upsert(
      { producto_id: productoId, user_id: userId, estrellas, comentario: texto.trim(), imagenes },
      { onConflict: "producto_id,user_id" },
    );
    if (error) await borrarFotos(nuevas);
    else {
      await borrarFotos((mia?.imagenes ?? []).filter((u) => !imagenes.includes(u)));
      setFotos(imagenes.map((url) => ({ url })));
    }
    setEnviando(false);
    if (error) return setAviso("No pudimos publicar tu opinión. Inténtalo de nuevo.");
    setAviso(texto.trim() ? "Opinión publicada." : "Calificación publicada.");
    recargar();
  };

  const borrar = async () => {
    setEnviando(true);
    const { error } = await supabase.from("resenas").delete().eq("id", mia.id);
    setEnviando(false);
    if (error) return setAviso("No pudimos eliminar tu opinión.");
    await borrarFotos(mia.imagenes ?? []);
    recargar();
  };

  return (
    <form onSubmit={publicar} className="space-y-3 rounded-2xl bg-pink-50 p-4" noValidate>
      <p className="font-extrabold text-[#0B1D3A]">{mia ? "Edita tu opinión" : "Deja tu opinión"}</p>
      <div className="flex gap-1" role="group" aria-label="Tu calificación">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" onClick={() => { setEstrellas(i); setAviso(""); }} aria-label={`${i} de 5 estrellas`} aria-pressed={estrellas === i} className={`rounded-full p-1 ${foco}`}>
            <Star size={28} aria-hidden="true" className={i <= estrellas ? "fill-amber-400 text-amber-400" : "text-slate-400"} />
          </button>
        ))}
      </div>
      <label className="block text-sm font-semibold text-[#0B1D3A]">
        Tu comentario <span className="font-normal text-slate-500">(opcional)</span>
        <textarea value={texto} onChange={(e) => { setTexto(e.target.value); setAviso(""); }} rows={3} maxLength={1000} placeholder="¿Qué te pareció el producto?" className={`mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal text-slate-900 ${foco}`} />
      </label>
      <div>
        <p className="mb-1 text-sm font-semibold text-[#0B1D3A]">Fotos <span className="font-normal text-slate-500">(opcional, máx. 3)</span></p>
        <SelectorFotos fotos={fotos} setFotos={setFotos} avisar={setAviso} ocupado={procesando || enviando} setOcupado={setProcesando} />
      </div>
      {aviso && <p role="status" className="text-sm text-slate-700">{aviso}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!estrellas || enviando || procesando} className={`${boton} bg-[#0B1D3A] text-white`}>{enviando ? "Guardando…" : mia ? "Guardar cambios" : "Publicar"}</button>
        {mia && <button type="button" onClick={borrar} disabled={enviando} className={`text-sm font-semibold text-red-700 underline ${foco}`}>Eliminar</button>}
      </div>
    </form>
  );
}

export default function ProductoDetallePage({ p, sinCatalogo, carrito, agregar, onVolver, onInicio, onCategoria, onReintentar, onComprar, onCuenta, productos, onVerProducto, onTodos }) {
  const [n, setN] = useState(1);
  const [verMas, setVerMas] = useState(false);
  const opiniones = useRef(null);
  const { user } = useAuth();
  const { contiene, alternar } = useListaRegalos();
  const { lista, estado, cargar } = useResenas(p?.id);
  const { secciones, variantes: modelosFoto } = useFicha(p?.id);
  const [modelo, setModelo] = useState(null); // selector antiguo (solo cambia la foto), para productos sin variantes reales
  const [eligio, setEligio] = useState(null); // id de la variante elegida (tabla producto_variantes)
  const [asistente, setAsistente] = useState(null); // null (cerrado) | "chat" | "equipo"
  const cerrarAsistente = useCallback(() => setAsistente(null), []);

  if (!p) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center" aria-live="polite">
        <h1 className="text-2xl font-extrabold text-[#0B1D3A]">{sinCatalogo ? "Cargando producto…" : "No encontramos este producto"}</h1>
        <p className="mt-2 text-slate-600">{sinCatalogo ? "Si tarda demasiado, vuelve a intentarlo." : "Puede que ya no esté disponible."}</p>
        <div className="mt-6 flex justify-center gap-3">
          {sinCatalogo && <button onClick={onReintentar} className="rounded-full border border-slate-300 bg-white px-5 py-2.5 font-bold">Reintentar</button>}
          <button onClick={onInicio} className="rounded-full bg-[#0B1D3A] px-5 py-2.5 font-bold text-white">Ir al inicio</button>
        </div>
      </main>
    );
  }

  // Variantes reales: con una sola opción se elige sola; con varias hay que elegir antes de comprar
  const opciones = p.variantes ?? [];
  const variante = opciones.length === 1 ? opciones[0] : (opciones.find((v) => v.id === eligio) ?? null);
  const necesitaElegir = opciones.length > 0 && !variante;
  const enCarrito = cantidadEnCarrito(carrito, p, variante);
  const enLista = !necesitaElegir && contiene(p.id, variante?.id);
  const info = infoStock(variante ?? p, enCarrito);
  const cant = Math.min(Math.max(1, n), Math.max(1, info.disp));
  const precio = variante ? variante.precio : opciones.length ? Math.min(...opciones.map((v) => v.precio)) : p.precio;
  const desde = necesitaElegir && new Set(opciones.map((v) => v.precio)).size > 1;
  // El "antes" del producto solo aplica a precios que son el del producto (no a una variante con precio propio)
  const antes = !opciones.length || (variante ? !variante.precioPropio : opciones.every((v) => !v.precioPropio)) ? p.antes : null;
  const fotoElegida = variante?.imagen || (opciones.length ? "" : modelo?.imagen) || "";
  const total = lista.length;
  const promedio = total ? lista.reduce((s, r) => s + r.estrellas, 0) / total : 0;
  const mia = user ? lista.find((r) => r.user_id === user.id) : null;
  // "Ver más" solo cuando hay algo que desplegar
  const larga = (p.desc?.length ?? 0) > 180 || (p.desc?.split("\n").length ?? 0) > 4 || Boolean(p.sku);

  // Mayoreo: se calcula con lo que ya está en el carrito de esta misma opción
  const mayoreo = (piezasLinea) => calcularMayoreo({
    precioBase: precio,
    precios_mayoreo: p.precios_mayoreo,
    piezas_por_caja: p.piezas_por_caja,
    cantidad: piezasLinea,
  });
  const { piezasPorCaja } = mayoreo(0);
  const unitarioSeleccion = necesitaElegir ? precio : mayoreo(enCarrito + cant).precioUnitario;
  const cabeCaja = Boolean(piezasPorCaja) && !necesitaElegir && info.disp >= piezasPorCaja;
  // Sin opción elegida, la tabla se compara contra la opción más cara para no ocultar escalones
  const precioTabla = necesitaElegir ? Math.max(...opciones.map((v) => v.precio)) : precio;

  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-4">
      <nav aria-label="Ruta de navegación" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
        <button onClick={onVolver} className="mr-2 inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 font-bold text-[#0B1D3A] hover:border-sky-300 hover:bg-sky-50">
          <ArrowLeft size={16} aria-hidden="true" /> Volver
        </button>
        <a href="/" onClick={(e) => alClicEnlace(e, onInicio)} className={enlace}>Inicio</a>
        <span aria-hidden="true">/</span>
        <a href={rutaCategoria(p.categoria)} onClick={(e) => alClicEnlace(e, () => onCategoria(p.categoria))} className={enlace}>{p.categoria}</a>
        <span aria-hidden="true">/</span>
        <span className="max-w-[14rem] truncate text-slate-700" aria-current="page">{p.nombre}</span>
      </nav>

      <article className="grid overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_16px_40px_-24px_rgba(11,29,58,.4)] md:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0 md:border-r md:border-slate-100">
          <Galeria
            key={fotoElegida || "base"}
            p={fotoElegida ? { ...p, imagenes: [fotoElegida, ...(p.imagenes ?? []).filter((u) => u !== fotoElegida)] } : p}
            alto="h-80 sm:h-[30rem]"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4 p-5 sm:p-8">
          <p className="flex items-center gap-1.5 text-sm font-bold text-blue-700"><Huellita size={14} />{p.categoria}</p>
          <h1 className="text-2xl font-extrabold leading-tight text-[#0B1D3A] sm:text-3xl">{p.nombre}</h1>
          <button onClick={() => opiniones.current?.scrollIntoView({ behavior: "smooth" })} className={`flex items-center gap-2 self-start rounded text-sm hover:underline ${foco}`}>
            {total ? (
              <><b>{promedio.toFixed(1)}</b><Estrellas valor={promedio} /><span className="text-blue-800">({total} {total === 1 ? "opinión" : "opiniones"})</span></>
            ) : (
              <span className="text-blue-800">{estado === "cargando" ? "Cargando opiniones…" : "Ver opiniones"}</span>
            )}
          </button>
          <div>
            {antes && <s className="text-slate-400">{mxn(antes)}</s>}
            <p className="flex flex-wrap items-center gap-3 text-4xl font-extrabold text-[#0B1D3A]">
              {desde && <span className="text-base font-bold text-slate-500">Desde</span>}
              {mxn(precio)}
              {antes > precio && <span className="rounded-full bg-amber-300 px-3 py-1 text-sm">-{Math.round((1 - precio / antes) * 100)}%</span>}
            </p>
            {antes && <p className="flex items-center gap-1 text-sm font-semibold text-green-700"><Corazon size={12} />Ahorras {mxn(antes - precio)}</p>}
          </div>
          <TablaMayoreo
            escalones={p.precios_mayoreo ?? []}
            precio={precioTabla}
            cantidad={necesitaElegir ? 0 : enCarrito + (info.agotado ? 0 : cant)}
            necesitaElegir={necesitaElegir}
          />
          {opciones.length > 0 && (
            <div>
              <p className="text-sm text-slate-600">Opción: <b className="text-[#0B1D3A]">{variante?.nombre ?? "elige una"}</b></p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Opciones del producto">
                {opciones.map((v) => {
                  const activa = variante?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => { setEligio(v.id); setN(1); }}
                      aria-pressed={activa}
                      className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm font-bold ${activa ? "border-[#0B1D3A] bg-sky-50 text-[#0B1D3A]" : "border-slate-200 bg-white text-slate-700 hover:border-amber-400"} ${v.stock <= 0 ? "opacity-60" : ""} ${foco}`}
                    >
                      {v.imagen && <img src={v.imagen} alt="" className="h-8 w-8 rounded object-contain" />}
                      <span>
                        {v.nombre}
                        {v.stock <= 0 && <span className="block text-xs font-semibold text-slate-500">Agotado</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
              {necesitaElegir && <p className="mt-2 text-sm font-semibold text-amber-800">Elige una opción para continuar.</p>}
            </div>
          )}
          {opciones.length === 0 && modelosFoto.length > 0 && (
            <div>
              <p className="text-sm text-slate-600">Modelo: <b className="text-[#0B1D3A]">{modelo?.nombre ?? "elige para ver su foto"}</b></p>
              <div className="mt-2 flex flex-wrap gap-2">
                {modelosFoto.map((v) => (
                  <button key={v.nombre} onClick={() => setModelo(v)} aria-label={v.nombre} aria-pressed={modelo?.nombre === v.nombre} className={`rounded-xl border-2 p-1 ${modelo?.nombre === v.nombre ? "border-[#0B1D3A]" : "border-slate-200"} ${foco}`}>
                    <img src={v.imagen} alt="" className="h-14 w-14 object-contain" />
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-3 rounded-2xl bg-sky-50 p-4 text-sm text-slate-700">
            <Truck size={20} className="shrink-0 text-blue-800" aria-hidden="true" />
            <div>
              <p className="font-extrabold text-[#0B1D3A]">Llega en 2–4 días hábiles</p>
              <p>{unitarioSeleccion * cant >= ENVIO_GRATIS ? "Este pedido tiene envío gratis" : `Envío gratis en compras desde ${mxn(ENVIO_GRATIS)}`}</p>
            </div>
          </div>
          <div aria-live="polite">{!necesitaElegir && <InsigniaStock info={info} />}</div>
          {!necesitaElegir && !info.agotado && <Cantidad valor={cant} cambiar={setN} max={info.disp} />}
          <div className="grid gap-2">
            <button onClick={() => { if (necesitaElegir) return; onComprar(p, info.disp > 0 ? cant : 0, variante); setN(1); }} disabled={necesitaElegir || (variante ?? p).stock <= 0} className={`${boton} bg-[#0B1D3A] text-white hover:bg-blue-900`}>
              Comprar ahora
            </button>
            <button onClick={() => { if (necesitaElegir) return; agregar(p, cant, variante); setN(1); }} disabled={necesitaElegir || info.agotado} className={`${boton} inline-flex items-center justify-center gap-2 bg-amber-300 text-[#0B1D3A] hover:bg-amber-200`}>
              <ShoppingBag size={18} aria-hidden="true" />{necesitaElegir ? "Elige una opción" : info.agotado ? "Agotado" : "Agregar al carrito"}
            </button>
            {piezasPorCaja && (
              <>
                <button onClick={() => { if (!cabeCaja) return; agregar(p, piezasPorCaja, variante); setN(1); }} disabled={!cabeCaja} className={`${boton} inline-flex items-center justify-center gap-2 border-2 border-[#0B1D3A] bg-white text-[#0B1D3A] hover:bg-sky-50`}>
                  <PackageCheck size={18} aria-hidden="true" />Agregar 1 caja ({piezasPorCaja} pzas)
                </button>
                {!necesitaElegir && (
                  <p className="text-center text-xs text-slate-500">
                    {cabeCaja
                      ? `Con la caja pagarías ${mxn(mayoreo(enCarrito + piezasPorCaja).precioUnitario)} por pieza`
                      : "No hay piezas suficientes para una caja completa."}
                  </p>
                )}
              </>
            )}
            <button type="button" onClick={() => alternar(p.id, variante?.id)} disabled={necesitaElegir} aria-pressed={enLista} className={`${boton} inline-flex items-center justify-center gap-2 border-2 ${enLista ? "border-pink-400 bg-pink-50 text-pink-700" : "border-pink-200 bg-white text-[#0B1D3A] hover:bg-pink-50"}`}>
              <Gift size={18} aria-hidden="true" />{enLista ? "En tu lista de regalos · Quitar" : "Guardar en lista de regalos"}
            </button>
          </div>
          <div className="rounded-2xl border border-slate-200 p-4 text-sm">
            <p className="font-semibold text-[#0B1D3A]">¿Tienes dudas sobre este producto? Pregúntanos en privado</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              <button type="button" onClick={() => setAsistente("chat")} className={`rounded font-bold text-blue-800 hover:underline ${foco}`}>Abrir asistente</button>
              <button type="button" onClick={() => setAsistente("equipo")} className={`rounded font-bold text-blue-800 hover:underline ${foco}`}>Preguntar al equipo</button>
            </div>
          </div>
          <ul className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center text-xs font-semibold text-slate-600">
            {[[ShieldCheck, "Pagos seguros"], [PackageCheck, "Envío protegido"], [MessageCircle, "Atención directa"]].map(([Icono, texto]) => (
              <li key={texto}><Icono size={22} className="mx-auto mb-1 text-blue-800" aria-hidden="true" />{texto}</li>
            ))}
          </ul>
        </div>
      </article>

      {secciones.length > 0 && (
        <section className={tarjeta}>
          <h2 className="text-xl font-extrabold text-[#0B1D3A]">Características del producto</h2>
          <div className="mt-4 grid items-start gap-6 md:grid-cols-2">
            {secciones.map((s, i) => (
              <table key={i} className="w-full overflow-hidden rounded-2xl text-left text-sm">
                <caption className="mb-2 text-left font-extrabold text-[#0B1D3A]">{s.titulo}</caption>
                <tbody>
                  {s.items.map((it, k) => (
                    <tr key={k} className="odd:bg-slate-100 even:bg-white">
                      <th scope="row" className="w-2/5 px-3 py-2 font-semibold text-slate-700">{it.nombre}</th>
                      <td className="break-words px-3 py-2 text-slate-600">{it.valor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        </section>
      )}

      {(p.desc || p.sku) && (
        <section className={tarjeta}>
          <h2 className="text-xl font-extrabold text-[#0B1D3A]">Descripción</h2>
          {p.desc && <p className={`mt-3 max-w-prose whitespace-pre-line leading-relaxed text-slate-600 ${verMas ? "" : "line-clamp-4"}`}>{p.desc}</p>}
          {verMas && (
            <dl className="mt-4 grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
              <dt className="text-slate-500">Categoría</dt><dd className="font-semibold">{p.categoria}</dd>
              {p.sku && <><dt className="text-slate-500">SKU</dt><dd className="font-semibold">{p.sku}</dd></>}
            </dl>
          )}
          {larga && <button onClick={() => setVerMas((v) => !v)} aria-expanded={verMas} className={`mt-3 rounded font-bold text-blue-800 hover:underline ${foco}`}>{verMas ? "Ver menos" : "Ver más"}</button>}
        </section>
      )}

      <Carruseles actual={p} productos={productos} onVer={onVerProducto} onTodos={onTodos} />

      <section ref={opiniones} className={`${tarjeta} scroll-mt-44 sm:scroll-mt-32`}>
        <h2 className="text-xl font-extrabold text-[#0B1D3A]">Opiniones</h2>
        <div className="mt-4 grid gap-8 md:grid-cols-[18rem_1fr]">
          <div className="space-y-5">
            {estado === "listo" && (
              <>
                <div className="flex items-center gap-4">
                  <p className="text-6xl font-extrabold text-[#0B1D3A]">{promedio.toFixed(1)}</p>
                  <div><Estrellas valor={promedio} size={20} /><p className="text-sm text-slate-500">{total} {total === 1 ? "opinión" : "opiniones"}</p></div>
                </div>
                <ul className="space-y-1.5">
                  {[5, 4, 3, 2, 1].map((e) => {
                    const c = lista.filter((r) => r.estrellas === e).length;
                    return (
                      <li key={e} className="flex items-center gap-2 text-sm text-slate-600" aria-label={`${e} estrellas: ${c}`}>
                        <span className="w-7">{e} ★</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full bg-amber-400" style={{ width: `${total ? (c / total) * 100 : 0}%` }} /></span>
                        <span className="w-6 text-right">{c}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {!user ? (
              <div className="rounded-2xl bg-pink-50 p-4 text-sm">
                <p className="font-semibold text-[#0B1D3A]">Inicia sesión o regístrate para dejar tu opinión</p>
                <button onClick={onCuenta} className={`${boton} mt-3 w-full bg-[#0B1D3A] text-white`}>Iniciar sesión o registrarme</button>
              </div>
            ) : estado === "listo" && (
              <FormResena key={mia?.id ?? "nueva"} productoId={p.id} userId={user.id} mia={mia} recargar={() => { cargar(); avisarCambioResenas(); }} />
            )}
          </div>

          <div aria-live="polite">
            {estado === "cargando" && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando opiniones…</p>}
            {estado === "error" && <p className="text-sm text-slate-600">No pudimos cargar las opiniones. <button onClick={cargar} className="font-bold text-blue-800 underline">Reintentar</button></p>}
            {estado === "listo" && !total && <p className="text-slate-600">Aún no hay opiniones. Sé la primera persona en opinar.</p>}
            <ul className="divide-y divide-pink-100">
              {lista.map((r) => (
                <li key={r.id} className="py-4 first:pt-0">
                  <div className="flex flex-wrap items-center gap-x-3">
                    <Estrellas valor={r.estrellas} />
                    <b className="text-sm text-[#0B1D3A]">{r.autor_nombre}</b>
                    <time dateTime={r.created_at} className="text-xs text-slate-500">{fecha(r.created_at)}</time>
                  </div>
                  {r.comentario?.trim() && <p className="mt-1 whitespace-pre-line break-words text-slate-700">{r.comentario}</p>}
                  <FotosResena urls={r.imagenes} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <AsistenteModal
        producto={{ ...p, caracteristicas: secciones }}
        vista={asistente}
        onAbrir={setAsistente}
        onCerrar={cerrarAsistente}
        onEntrar={onCuenta}
      />
    </main>
  );
}
