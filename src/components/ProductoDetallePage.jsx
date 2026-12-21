import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ShoppingBag, Truck, Star, Loader2, ShieldCheck, PackageCheck, MessageCircle } from "lucide-react";
import { Galeria, Cantidad } from "./VistaRapidaModal";
import { InsigniaStock } from "./ProductoCard";
import { Corazon, Huellita } from "./Kawaii";
import { ENVIO_GRATIS, mxn } from "../config/tienda";
import { cantidadEnCarrito, infoStock } from "../hooks/useProductos";
import { alClicEnlace, rutaCategoria } from "../hooks/useRuta";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import Carruseles from "./Carruseles";
import { SelectorFotos, FotosResena, subirFotos, borrarFotos } from "./ResenaFotos";

const enlace = "rounded hover:text-blue-900 hover:underline focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";
const boton = `rounded-full px-6 py-3 font-extrabold ${foco} disabled:cursor-not-allowed disabled:opacity-50`;
const tarjeta = "rounded-[28px] border border-slate-200 bg-white p-5 sm:p-8";
const fecha = (iso) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

function Estrellas({ valor, size = 16 }) {
  return (
    <span className="inline-flex" role="img" aria-label={`${valor.toFixed(1)} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} aria-hidden="true" className={i <= Math.round(valor) ? "fill-amber-400 text-amber-400" : "text-slate-300"} />
      ))}
    </span>
  );
}

function useResenas(productoId) {
  const [lista, setLista] = useState([]);
  const [estado, setEstado] = useState("cargando");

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
    variantesVisuales: lista(ficha.variantes).filter((v) => v?.nombre && v?.imagen),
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
    if (!estrellas) return setAviso("Elige de 1 a 5 estrellas.");
    if (texto.trim().length < 3) return setAviso("Escribe tu opinión (mínimo 3 caracteres).");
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
    setAviso("Opinión publicada.");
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
      <textarea value={texto} onChange={(e) => { setTexto(e.target.value); setAviso(""); }} rows={3} maxLength={1000} aria-label="Tu comentario" placeholder="¿Qué te pareció el producto?" className={`w-full rounded-xl border border-slate-300 bg-white p-3 text-sm ${foco}`} />
      <SelectorFotos fotos={fotos} setFotos={setFotos} avisar={setAviso} ocupado={procesando || enviando} setOcupado={setProcesando} />
      {aviso && <p role="status" className="text-sm text-slate-700">{aviso}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={enviando || procesando} className={`${boton} bg-[#0B1D3A] text-white`}>{enviando ? "Guardando…" : mia ? "Guardar cambios" : "Publicar"}</button>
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
  const { lista, estado, cargar } = useResenas(p?.id);
  const { secciones, variantesVisuales } = useFicha(p?.id);
  const [varianteSel, setVarianteSel] = useState(null);
  const [varianteVisual, setVarianteVisual] = useState(null);

  useEffect(() => {
    setVarianteSel(null);
    setVarianteVisual(null);
    setN(1);
  }, [p?.id]);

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

  const variantesDB = Array.isArray(p.variantes) ? p.variantes : [];
  const tieneVariantes = variantesDB.length > 0;
  const sinSeleccion = tieneVariantes && !varianteSel;

  const precioActual = varianteSel ? (varianteSel.precio ?? p.precio) : p.precio;
  const stockActual = varianteSel ? varianteSel.stock : p.stock;
  const enCarritoActual = sinSeleccion ? 0 : cantidadEnCarrito(carrito, p, varianteSel?.id ?? null);

  const info = infoStock(p, enCarritoActual, stockActual);
  const cant = Math.min(Math.max(1, n), Math.max(1, info.disp));
  const total = lista.length;
  const promedio = total ? lista.reduce((s, r) => s + r.estrellas, 0) / total : 0;
  const mia = user ? lista.find((r) => r.user_id === user.id) : null;
  const larga = (p.desc?.length ?? 0) > 180 || (p.desc?.split("\n").length ?? 0) > 4 || Boolean(p.sku);

  const imagenActiva = varianteSel?.imagen_url || varianteVisual?.imagen || "";
  const puedeComprar = !sinSeleccion && stockActual > 0;
  const puedeAgregar = !sinSeleccion && !info.agotado;

  const construirPayload = () => ({
    ...p,
    precio: precioActual,
    stock: stockActual,
    imagen: imagenActiva || p.imagen,
    foto: imagenActiva || p.foto,
    variante_id: varianteSel?.id ?? null,
    variante_nombre: varianteSel?.nombre ?? null,
  });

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
            key={imagenActiva || "base"}
            p={imagenActiva ? { ...p, imagenes: [imagenActiva, ...(p.imagenes ?? []).filter((u) => u !== imagenActiva)] } : p}
            alto="h-80 sm:h-[30rem]"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4 p-5 sm:p-8">
          <p className="flex items-center gap-1.5 text-sm font-bold text-blue-700"><Huellita size={14} />{p.categoria}</p>
          <h1 className="text-2xl font-extrabold leading-tight text-[#0B1D3A] sm:text-3xl">{p.nombre}</h1>
          <button onClick={() => opiniones.current?.scrollIntoView({ behavior: "smooth" })} className={`flex items-center gap-2 self-start rounded text-sm hover:underline ${foco}`}>
            {total ? (
              <><b>{promedio.toFixed(1)}</b><Estrellas valor={promedio} /><span className="text-blue-800">{total} {total === 1 ? "opinión" : "opiniones"}</span></>
            ) : (
              <span className="text-blue-800">{estado === "cargando" ? "Cargando opiniones…" : "Ver opiniones"}</span>
            )}
          </button>
          <div>
            {p.antes && <s className="text-slate-400">{mxn(p.antes)}</s>}
            <p className="flex flex-wrap items-center gap-3 text-4xl font-extrabold text-[#0B1D3A]">
              {mxn(precioActual)}
              {p.antes > precioActual && <span className="rounded-full bg-amber-300 px-3 py-1 text-sm">-{Math.round((1 - precioActual / p.antes) * 100)}%</span>}
            </p>
            {p.antes && p.antes > precioActual && <p className="flex items-center gap-1 text-sm font-semibold text-green-700"><Corazon size={12} />Ahorras {mxn(p.antes - precioActual)}</p>}
          </div>

          {tieneVariantes && (
            <div className="space-y-2 rounded-2xl border border-sky-100 bg-sky-50/50 p-3.5">
              <p className="text-sm text-slate-600">
                Variante: <b className="text-[#0B1D3A]">{varianteSel ? varianteSel.nombre : "elige una opción para continuar"}</b>
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Variantes del producto">
                {variantesDB.map((v) => {
                  const activa = varianteSel?.id === v.id;
                  const sinStock = v.stock <= 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => { setVarianteSel(v); setN(1); }}
                      aria-pressed={activa}
                      className={`inline-flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold transition ${
                        activa
                          ? "border-[#0B1D3A] bg-[#0B1D3A] text-white"
                          : sinStock
                            ? "border-slate-200 bg-slate-100 text-slate-400"
                            : "border-slate-200 bg-white text-[#0B1D3A] hover:border-sky-400"
                      } ${foco}`}
                    >
                      {v.imagen_url && (
                        <img src={v.imagen_url} alt="" className="h-6 w-6 rounded bg-white object-cover" />
                      )}
                      <span>{v.nombre}</span>
                      {v.precio !== null && (
                        <span className={`text-xs ${activa ? "text-amber-300" : "text-slate-500"}`}>{mxn(v.precio)}</span>
                      )}
                      {sinStock && <span className="text-[11px] font-semibold">(Agotado)</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!tieneVariantes && variantesVisuales.length > 0 && (
            <div>
              <p className="text-sm text-slate-600">Modelo: <b className="text-[#0B1D3A]">{varianteVisual?.nombre ?? "elige para ver su foto"}</b></p>
              <div className="mt-2 flex flex-wrap gap-2">
                {variantesVisuales.map((v) => (
                  <button key={v.nombre} type="button" onClick={() => setVarianteVisual(v)} aria-label={v.nombre} aria-pressed={varianteVisual?.nombre === v.nombre} className={`rounded-xl border-2 p-1 ${varianteVisual?.nombre === v.nombre ? "border-[#0B1D3A]" : "border-slate-200"} ${foco}`}>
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
              <p>{precioActual * cant >= ENVIO_GRATIS ? "Este pedido tiene envío gratis" : `Envío gratis en compras desde ${mxn(ENVIO_GRATIS)}`}</p>
            </div>
          </div>

          {sinSeleccion ? (
            <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              Selecciona una variante para ver disponibilidad y comprar.
            </p>
          ) : (
            <div aria-live="polite"><InsigniaStock info={info} /></div>
          )}

          {!sinSeleccion && !info.agotado && <Cantidad valor={cant} cambiar={setN} max={info.disp} />}

          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => { onComprar(construirPayload(), info.disp > 0 ? cant : 0); setN(1); }}
              disabled={!puedeComprar}
              className={`${boton} bg-[#0B1D3A] text-white hover:bg-blue-900`}
            >
              Comprar ahora
            </button>
            <button
              type="button"
              onClick={() => { agregar(construirPayload(), cant); setN(1); }}
              disabled={!puedeAgregar}
              className={`${boton} inline-flex items-center justify-center gap-2 bg-amber-300 text-[#0B1D3A] hover:bg-amber-200`}
            >
              <ShoppingBag size={18} aria-hidden="true" />
              {sinSeleccion ? "Elige una variante" : info.agotado ? "Agotado" : "Agregar al carrito"}
            </button>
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
              <FormResena key={mia?.id ?? "nueva"} productoId={p.id} userId={user.id} mia={mia} recargar={cargar} />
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
                  <p className="mt-1 whitespace-pre-line break-words text-slate-700">{r.comentario}</p>
                  <FotosResena urls={r.imagenes} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
