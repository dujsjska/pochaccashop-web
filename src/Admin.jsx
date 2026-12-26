// src/Admin.jsx — Backoffice privado de PochaccaShop (ruta /admin)
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import ImportarProductos from "./components/ImportarProductos.jsx";
import CuponesTab from "./components/CuponesTab.jsx";
import AsistenciaTab, { llamarAsistencia } from "./components/AsistenciaTab.jsx";

const CLAVE = "pochacca-admin-pass";
const ESTADOS = ["pendiente", "pagado", "enviado", "entregado", "cancelado"];
// Solo para el selector: quien valida es la base (función cambiar_estado_pedido)
const TRANSICIONES = { pendiente: ["pagado", "cancelado"], pagado: ["enviado", "cancelado"], enviado: ["entregado", "cancelado"] };
const COLOR_ESTADO = {
  pendiente: "bg-amber-100 text-amber-800",
  pagado: "bg-green-100 text-green-800",
  enviado: "bg-blue-100 text-blue-800",
  entregado: "bg-slate-200 text-slate-700",
  cancelado: "bg-red-100 text-red-700",
};
const STOCK_BAJO = 5;
const MAX_FOTOS = 10;

const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n) || 0);
const fecha = (iso) => (iso ? new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : "");
const entero = (v) => Math.max(0, Math.floor(Number(v) || 0));
const normal = (t) =>String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const metodoTexto = (m) => {
  const v = String(m || "").toLowerCase();
  if (v === "spei") return "Transferencia SPEI";
  if (v === "tarjeta" || v === "mp" || v === "mercadopago") return "Tarjeta / OXXO (Mercado Pago)";
  return m || "—";
};
// Checkout de Mercado Pago iniciado y sin pago confirmado (un SPEI pendiente sí requiere atención)
const esperaPagoMP = (p) => p.estado === "pendiente" && ["tarjeta", "mp", "mercadopago"].includes(String(p.metodo_pago || "").toLowerCase());
const SIN_PAGAR = "sin_pagar"; // filtro "Pendientes de pago"
// Dirección del pedido: jsonb nuevo; en pedidos viejos, el texto antiguo si existe
function leerEnvio(p) {
  const d = p.direccion_envio;
  if (!d || typeof d !== "object") {
    const texto = String(d || p.direccion || "").trim();
    return { nombre: "", telefono: "", lineas: [texto || "Sin dirección registrada"], falta: !texto };
  }
  const t = (k) => String(d[k] ?? "").trim();
  return {
    nombre: t("nombre"),
    telefono: t("telefono"),
    lineas: [
      [t("calle"), t("exterior") && `Ext. ${t("exterior")}`, t("interior") && `Int. ${t("interior")}`].filter(Boolean).join(", "),
      t("colonia") && `Col. ${t("colonia")}`,
      [t("municipio"), t("estado"), t("cp") && `C.P. ${t("cp")}`].filter(Boolean).join(", "),
      t("referencias") && `Referencias: ${t("referencias")}`,
    ].filter(Boolean),
    falta: false,
  };
}
const btn = "rounded-xl bg-amber-400 px-4 py-2 font-bold text-slate-900 transition hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500";
const btnLinea = "rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold transition hover:border-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-50";
const campo = "w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600";

async function llamar(password, action, payload = {}) {
  const r = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-password": password },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await r.json().catch(() => null);
  if (r.status === 401) throw Object.assign(new Error("Contraseña incorrecta."), { status: 401 });
  if (!r.ok || !data?.ok) throw new Error(data?.error || (r.status === 413 ? "El archivo es demasiado grande." : `Error ${r.status}`));
  return data;
}

// Reduce la foto en el navegador (máx. 1600 px, JPEG) para que quepa en el límite de 4.5 MB de Vercel
function comprimir(file, max = 1600, calidad = 0.85) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const esc = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * esc));
      c.height = Math.max(1, Math.round(img.height * esc));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", calidad));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`No se pudo leer la imagen ${file.name}.`));
    };
    img.src = url;
  });
}

/* ───────────────────────── Login ───────────────────────── */

function Login({ entrar, errorInicial }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState(errorInicial || "");
  const [cargando, setCargando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (!clave || cargando) return;
    setCargando(true);
    setError("");
    try {
      await entrar(clave);
    } catch (err) {
      setError(err.message);
      setCargando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <form onSubmit={enviar} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-8 shadow-xl">
        <div className="text-center">
          <p className="text-2xl font-extrabold tracking-tight text-blue-900">
            Pochacca<span className="text-amber-500">Shop</span>
          </p>
          <p className="mt-1 text-sm text-slate-500">Panel de administración</p>
        </div>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          className={campo}
          placeholder="Contraseña"
          aria-label="Contraseña"
          value={clave}
          onChange={(e) => { setClave(e.target.value); setError(""); }}
        />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className={`${btn} w-full`} disabled={!clave || cargando}>{cargando ? "Verificando..." : "Entrar"}</button>
      </form>
    </div>
  );
}

/* ───────────────────────── Nota imprimible ───────────────────────── */

function NotaImpresion({ p }) {
  if (!p) return null;
  const items = p.items || [];
  const suma = items.reduce((s, i) => s + i.precio_unitario * i.cantidad, 0);
  const descuento = Number(p.descuento_mxn) || 0;
  const envio = Number(p.total) + descuento - suma;
  const envioDir = leerEnvio(p);
  return (
    <div className="hidden bg-white p-2 text-black print:block" style={{ fontFamily: "Arial, Helvetica, sans-serif", fontSize: "12pt" }}>
      <style>{`@page { size: auto; margin: 12mm; }`}</style>
      <div className="flex items-start justify-between border-b-2 border-black pb-2">
        <div>
          <p className="text-2xl font-extrabold">PochaccaShop</p>
          <p className="text-xs">Respaldada por POCHACCA2013 · MercadoLíder Gold</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-extrabold">{p.folio}</p>
          <p className="text-xs">{fecha(p.created_at)}</p>
        </div>
      </div>

      <div className="mt-3 rounded border-2 border-black p-3">
        <p className="text-xs font-bold uppercase">Destinatario</p>
        <p className="text-xl font-extrabold">{envioDir.nombre || p.cliente_nombre}</p>
        <p className="text-lg font-bold">Tel: {envioDir.telefono || p.cliente_telefono}</p>
        <p className="mt-2 text-xs font-bold uppercase">Dirección de envío</p>
        {envioDir.lineas.map((l, k) => (
          <p key={k} className="whitespace-pre-line break-words text-base">{l}</p>
        ))}
        {envioDir.falta && (
          <>
            <div className="mt-3 h-5 border-b border-black" />
            <div className="mt-3 h-5 border-b border-black" />
          </>
        )}
        {envioDir.nombre && envioDir.nombre !== p.cliente_nombre && (
          <p className="mt-2 text-xs">Compró: {p.cliente_nombre} · {p.cliente_telefono}</p>
        )}
      </div>

      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-black text-left">
            <th className="py-1">Producto</th>
            <th className="w-14 py-1 text-center">Cant.</th>
            <th className="w-24 py-1 text-right">P. unit.</th>
            <th className="w-24 py-1 text-right">Importe</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i, k) => (
            <tr key={k} className="border-b border-slate-400">
              <td className="py-1 pr-2">{i.nombre}{i.variante_nombre ? <b> — {i.variante_nombre}</b> : null}</td>
              <td className="py-1 text-center">{i.cantidad}</td>
              <td className="py-1 text-right">{mxn(i.precio_unitario)}</td>
              <td className="py-1 text-right">{mxn(i.precio_unitario * i.cantidad)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {descuento > 0 && (
            <tr>
              <td colSpan={3} className="pt-2 text-right">Descuento ({p.cupon_codigo})</td>
              <td className="pt-2 text-right">−{mxn(descuento)}</td>
            </tr>
          )}
          {envio > 0.5 && (
            <tr>
              <td colSpan={3} className="pt-2 text-right">Envío</td>
              <td className="pt-2 text-right">{mxn(envio)}</td>
            </tr>
          )}
          <tr>
            <td colSpan={3} className="pt-1 text-right text-lg font-extrabold">Total</td>
            <td className="pt-1 text-right text-lg font-extrabold">{mxn(p.total)}</td>
          </tr>
        </tfoot>
      </table>

      <p className="mt-4 text-sm">
        Pago: <b>{metodoTexto(p.metodo_pago)}</b> · Estado: <b className="uppercase">{p.estado}</b>
        {p.referencia_pago ? <> · Ref.: {p.referencia_pago}</> : null}
      </p>
      <p className="mt-6 border-t border-dashed border-black pt-2 text-center text-xs">¡Gracias por tu compra!</p>
    </div>
  );
}

/* ───────────────────────── Pedidos ───────────────────────── */

function PedidosTab({ api, avisar, imprimir }) {
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [q, setQ] = useState("");
  const [guardando, setGuardando] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const d = await api("listar_pedidos");
      setPedidos(d.pedidos || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  const cuentas = useMemo(() => {
    const reales = pedidos.filter((p) => !esperaPagoMP(p));
    const c = { todos: reales.length, [SIN_PAGAR]: pedidos.length - reales.length };
    for (const e of ESTADOS) c[e] = reales.filter((p) => p.estado === e).length;
    return c;
  }, [pedidos]);

  const [visibles, ocultos] = useMemo(() => {
    const t = normal(q.trim());
    const hallados = pedidos.filter((p) => !t || normal(`${p.folio} ${p.cliente_nombre} ${p.cliente_telefono}`).includes(t));
    const lista = hallados.filter((p) =>
      filtro === SIN_PAGAR ? esperaPagoMP(p) : !esperaPagoMP(p) && (filtro === "todos" || p.estado === filtro)
    );
    // Al buscar, avisa de las coincidencias que quedaron en la otra vista
    const otros = t && filtro !== SIN_PAGAR ? hallados.filter(esperaPagoMP).length : 0;
    return [lista, otros];
  }, [pedidos, filtro, q]);

  const cambiar = async (p, nuevo) => {
    if (nuevo === p.estado) return;
    if (nuevo === "pagado" && !window.confirm(`Al marcar ${p.folio} como pagado se descontará el stock de sus productos. ¿Continuar?`)) return;
    if (nuevo === "cancelado") {
      const detalle = p.estado === "pendiente" ? "" : " Las piezas descontadas regresarán al inventario. El dinero NO se reembolsa desde aquí.";
      if (!window.confirm(`¿Cancelar el pedido ${p.folio}?${detalle} Un pedido cancelado ya no se puede reactivar.`)) return;
    }
    setGuardando(p.id);
    try {
      const d = await api("cambiar_estado", { id: p.id, estado: nuevo, estado_actual: p.estado });
      setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, estado: d.pedido.estado } : x)));
      if (d.sin_reponer) avisar(`${p.folio}: cancelado, pero ${d.sin_reponer} pieza(s) no se pudieron reponer. Ajusta el stock a mano.`, true);
      else if (d.stock_repuesto) avisar(`${p.folio}: cancelado y stock repuesto`);
      else avisar(d.stock_descontado ? `${p.folio}: ${nuevo} y stock descontado` : `${p.folio}: ${nuevo}`);
    } catch (e) {
      avisar(e.message, true);
      if (/cambió/.test(e.message)) cargar();
    } finally {
      setGuardando(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${campo} sm:max-w-xs`} type="search" placeholder="Buscar folio, nombre o teléfono" aria-label="Buscar pedidos" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className={btnLinea} onClick={cargar} disabled={cargando}>{cargando ? "Cargando..." : "Actualizar"}</button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {["todos", ...ESTADOS, SIN_PAGAR].map((e) => (
          <button
            key={e}
            onClick={() => setFiltro(e)}
            aria-pressed={filtro === e}
            className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold capitalize transition ${filtro === e ? "bg-blue-800 text-white shadow" : "border border-slate-200 bg-white text-slate-700 hover:border-blue-800"}`}
          >
            {e === SIN_PAGAR ? "Pendientes de pago" : e} <span className="opacity-70">({cuentas[e] ?? 0})</span>
          </button>
        ))}
      </div>

      {filtro === SIN_PAGAR && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Checkouts de Mercado Pago sin pago confirmado. No los surtas: pasan solos a “pagado” cuando Mercado Pago aprueba el cobro.</p>
      )}
      {ocultos > 0 && (
        <button className="text-sm font-semibold text-blue-700 underline" onClick={() => setFiltro(SIN_PAGAR)}>
          Ver coincidencias en Pendientes de pago ({ocultos})
        </button>
      )}

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!cargando && !error && visibles.length === 0 && <p className="py-10 text-center text-slate-500">No hay pedidos con ese filtro.</p>}

      <div className="grid gap-3 lg:grid-cols-2">
        {visibles.map((p) => (
          <article key={p.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-extrabold">{p.folio}</p>
                <p className="text-xs text-slate-500">{fecha(p.created_at)}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${COLOR_ESTADO[p.estado] || "bg-slate-100"}`}>{p.estado}</span>
            </div>

            <div className="text-sm">
              <p className="font-semibold">{p.cliente_nombre}</p>
              <a href={`tel:${p.cliente_telefono}`} className="text-blue-700 underline">{p.cliente_telefono}</a>
              <p className="text-slate-600">{metodoTexto(p.metodo_pago)}{p.referencia_pago ? ` · Ref. ${p.referencia_pago}` : ""}</p>
            </div>

            {(() => {
              const d = leerEnvio(p);
              return (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
                  <p className="text-xs font-bold uppercase text-[#0B1D3A]">Dirección de envío</p>
                  {d.nombre && <p className="font-semibold">Recibe: {d.nombre}</p>}
                  {d.telefono && <a href={`tel:${d.telefono}`} className="text-blue-700 underline">{d.telefono}</a>}
                  {d.lineas.map((l, k) => (
                    <p key={k} className={`whitespace-pre-line break-words ${d.falta ? "text-slate-500" : "text-slate-700"}`}>{l}</p>
                  ))}
                </div>
              );
            })()}

            <ul className="divide-y divide-slate-100 rounded-xl bg-slate-50 px-3 text-sm">
              {(p.items || []).map((i, k) => (
                <li key={k} className="flex justify-between gap-3 py-1.5">
                  <span>{i.cantidad} × {i.nombre}{i.variante_nombre ? <b className="font-semibold"> — {i.variante_nombre}</b> : null}</span>
                  <span className="whitespace-nowrap text-slate-600">{mxn(i.precio_unitario * i.cantidad)}</span>
                </li>
              ))}
              {(p.items || []).length === 0 && <li className="py-1.5 text-slate-400">Sin productos registrados</li>}
            </ul>

            {Number(p.descuento_mxn) > 0 && (
              <p className="text-sm font-semibold text-green-700">Cupón {p.cupon_codigo}: −{mxn(p.descuento_mxn)}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xl font-extrabold">{mxn(p.total)}</p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={`Estado de ${p.folio}`}
                  value={p.estado}
                  disabled={guardando === p.id || !TRANSICIONES[p.estado]?.length}
                  onChange={(e) => cambiar(p, e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold capitalize"
                >
                  {[p.estado, ...(TRANSICIONES[p.estado] || [])].map((e) => <option key={e} value={e}>{e}</option>)}
                </select>
                <button className={btnLinea} onClick={() => imprimir(p)}>Imprimir nota/guía</button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {pedidos.length >= 200 && <p className="text-center text-xs text-slate-500">Se muestran los 200 pedidos más recientes.</p>}
    </div>
  );
}

/* ───────────────────────── Características ───────────────────────── */

const uid = () => Math.random().toString(36).slice(2);
const filaVacia = () => ({ id: uid(), nombre: "", valor: "" });
const seccionNueva = (titulo = "") => ({ id: uid(), titulo, items: [filaVacia()] });
const SUGERIDAS = ["Características principales", "Peso y dimensiones", "Otros"];
const leerSecciones = (c) =>
  (Array.isArray(c) ? c : []).map((s) => ({
    id: uid(),
    titulo: s?.titulo || "",
    items: (Array.isArray(s?.items) ? s.items : []).map((i) => ({ id: uid(), nombre: String(i?.nombre ?? ""), valor: String(i?.valor ?? "") })),
  }));

function EditorCaracteristicas({ secciones, cambiar }) {
  const editar = (id, fn) => cambiar(secciones.map((s) => (s.id === id ? fn(s) : s)));
  const quitarSeccion = (s) => {
    if (s.items.some((i) => i.nombre.trim() || i.valor.trim()) && !window.confirm("¿Eliminar esta sección y todas sus filas?")) return;
    cambiar(secciones.filter((x) => x.id !== s.id));
  };
  const libres = SUGERIDAS.filter((t) => !secciones.some((s) => normal(s.titulo) === normal(t)));
  const chip = "rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-semibold text-[#0B1D3A] hover:border-amber-400";

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold">Características del producto <span className="font-normal text-slate-500">(opcional)</span></p>
        <p className="text-xs text-slate-500">Agrupa los datos por sección. Ejemplo: Material → Plástico.</p>
      </div>

      {secciones.map((s) => (
        <fieldset key={s.id} className="space-y-2 rounded-2xl border border-pink-200 bg-pink-50 p-3">
          <div className="flex gap-2">
            <input className={`${campo} bg-white font-bold`} aria-label="Nombre de la sección" placeholder="Nombre de la sección" value={s.titulo} onChange={(e) => editar(s.id, (x) => ({ ...x, titulo: e.target.value }))} />
            <button type="button" onClick={() => quitarSeccion(s)} className="whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-100">Quitar sección</button>
          </div>
          {s.items.map((i) => (
            <div key={i.id} className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                {[["nombre", "Nombre (ej. Material)"], ["valor", "Valor (ej. Plástico)"]].map(([k, texto]) => (
                  <input key={k} className={`${campo} bg-white`} aria-label={texto} placeholder={texto} value={i[k]} onChange={(e) => editar(s.id, (x) => ({ ...x, items: x.items.map((f) => (f.id === i.id ? { ...f, [k]: e.target.value } : f)) }))} />
                ))}
              </div>
              <button type="button" aria-label="Quitar fila" onClick={() => editar(s.id, (x) => ({ ...x, items: x.items.filter((f) => f.id !== i.id) }))} className="h-10 w-10 rounded-xl text-xl text-red-600 hover:bg-red-100">×</button>
            </div>
          ))}
          <button type="button" onClick={() => editar(s.id, (x) => ({ ...x, items: [...x.items, filaVacia()] }))} className={chip}>+ Agregar fila</button>
        </fieldset>
      ))}

      <div className="flex flex-wrap gap-2">
        {libres.map((t) => <button key={t} type="button" className={chip} onClick={() => cambiar([...secciones, seccionNueva(t)])}>+ {t}</button>)}
        <button type="button" className={chip} onClick={() => cambiar([...secciones, seccionNueva()])}>+ Otra sección</button>
      </div>
    </div>
  );
}

/* ───────────────────────── Reseñas ───────────────────────── */

function ResenasTab({ api, avisar }) {
  const [resenas, setResenas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [borrando, setBorrando] = useState(null);
  const [foto, setFoto] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const d = await api("listar_resenas");
      setResenas(d.resenas || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    if (!foto) return;
    const tecla = (e) => { if (e.key === "Escape") setFoto(null); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [foto]);

  const eliminar = async (r) => {
    if (!window.confirm(`¿Eliminar la reseña de ${r.autor_nombre || "este cliente"} y sus fotos? No se puede deshacer.`)) return;
    setBorrando(r.id);
    try {
      await api("eliminar_resena", { id: r.id });
      setResenas((l) => l.filter((x) => x.id !== r.id));
      avisar("Reseña eliminada");
    } catch (e) {
      avisar(e.message, true);
    } finally {
      setBorrando(null);
    }
  };

  return (
    <div className="space-y-4">
      <button className={btnLinea} onClick={cargar} disabled={cargando}>{cargando ? "Cargando..." : "Actualizar"}</button>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!cargando && !error && resenas.length === 0 && <p className="py-10 text-center text-slate-500">Todavía no hay reseñas.</p>}

      <div className="grid gap-3 lg:grid-cols-2">
        {resenas.map((r) => {
          const n = Math.min(5, Math.max(0, Number(r.estrellas) || 0));
          return (
            <article key={r.id} className="space-y-2 rounded-2xl border border-sky-200 bg-white p-4">
              <p className="font-bold text-[#0B1D3A]">{r.producto}</p>
              <p className="text-lg text-amber-500" aria-label={`${n} de 5 estrellas`}>{"★".repeat(n)}<span className="text-slate-300">{"★".repeat(5 - n)}</span></p>
              <p className="whitespace-pre-wrap break-words text-sm">{r.comentario || <span className="text-slate-400">Sin comentario</span>}</p>
              {r.imagenes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {r.imagenes.map((u, i) => (
                    <button key={u} onClick={() => setFoto(u)} aria-label={`Ver foto ${i + 1} en grande`} className="h-16 w-16 overflow-hidden rounded-lg border border-slate-200">
                      <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-end justify-between gap-3">
                <p className="text-xs text-slate-500">{r.autor_nombre || "Anónimo"}<br />{fecha(r.created_at)}</p>
                <button disabled={borrando === r.id} onClick={() => eliminar(r)} className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50">{borrando === r.id ? "Eliminando..." : "Eliminar"}</button>
              </div>
            </article>
          );
        })}
      </div>
      {resenas.length >= 200 && <p className="text-center text-xs text-slate-500">Se muestran las 200 reseñas más recientes.</p>}

      {foto && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1D3A]/90 p-4" onClick={() => setFoto(null)}>
          <img src={foto} alt="Foto de la reseña" className="max-h-full max-w-full rounded-xl object-contain" />
          <button autoFocus aria-label="Cerrar" className="absolute right-4 top-4 h-10 w-10 rounded-full bg-white text-xl">×</button>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Productos ───────────────────────── */

function InsigniaStock({ stock }) {
  if (stock <= 0) return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">Agotado</span>;
  if (stock <= STOCK_BAJO) return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">Stock bajo</span>;
  return null;
}

function StockEditor({ p, onGuardar }) {
  const [v, setV] = useState(String(p.stock));
  const [g, setG] = useState(false);
  useEffect(() => { setV(String(p.stock)); }, [p.stock]);
  const n = Math.max(0, Math.floor(Number(v) || 0));
  const sucio = n !== p.stock;
  const guardar = async () => {
    setG(true);
    try { await onGuardar(p, n); } finally { setG(false); }
  };
  return (
    <div className="flex items-center gap-1">
      <button className="h-9 w-9 rounded-lg border border-slate-300 font-bold" aria-label="Restar uno" onClick={() => setV(String(Math.max(0, n - 1)))}>−</button>
      <input
        type="number"
        min="0"
        inputMode="numeric"
        aria-label={`Stock de ${p.nombre}`}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && sucio) guardar(); }}
        className="h-9 w-16 rounded-lg border border-slate-300 text-center"
      />
      <button className="h-9 w-9 rounded-lg border border-slate-300 font-bold" aria-label="Sumar uno" onClick={() => setV(String(n + 1))}>+</button>
      {sucio && <button className={`${btn} h-9 px-3 py-0 text-sm`} onClick={guardar} disabled={g}>{g ? "..." : "Guardar"}</button>}
    </div>
  );
}

function EditorVariantes({ productoId, api }) {
  const [lista, setLista] = useState([]);
  const [error, setError] = useState("");
  const [ocupada, setOcupada] = useState(null);

  useEffect(() => {
    if (!productoId) return;
    api("listar_variantes", { producto_id: productoId })
      .then((d) => setLista(d.variantes.map((v) => ({ ...v, k: v.id, stockBase: v.stock }))))
      .catch((e) => setError(e.message));
  }, [productoId, api]);

  const cambiar = (k, datos) => setLista((l) => l.map((v) => (v.k === k ? { ...v, ...datos } : v)));
  const ejecutar = async (k, tarea) => {
    setOcupada(k);
    setError("");
    try { await tarea(); } catch (e) { setError(e.message); } finally { setOcupada(null); }
  };
  const guardar = (v, extra = {}) => ejecutar(v.k, async () => {
    const { stock, stockBase, ...resto } = { ...v, ...extra };
    // En variantes ya guardadas el stock solo se envía si se modificó, para no pisar ventas recientes
    const variante = !v.id || entero(stock) !== entero(stockBase) ? { ...resto, stock } : resto;
    const d = await api("guardar_variante", { producto_id: productoId, variante });
    cambiar(v.k, { ...d.variante, stockBase: d.variante.stock, sucia: false });
  });
  const subir = (v, file) => file && ejecutar(v.k, async () => {
    const d = await api("subir_imagen", { nombre: file.name, data: await comprimir(file) });
    cambiar(v.k, { imagen_url: d.publicUrl, sucia: true });
  });

  if (!productoId) return <p className="text-sm text-slate-500">Para agregar variantes, guarda el producto y vuelve a abrirlo con Editar.</p>;

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Variantes</p>
      <p className="text-xs text-slate-500">Cada variante se guarda con su propio botón. Si hay variantes activas, la tienda usa su stock y no el del producto. Precio vacío = precio del producto.</p>
      {lista.map((v) => (
        <div key={v.k} className={`space-y-2 rounded-xl border p-3 ${v.activo ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50"}`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["nombre", "Nombre", "text", "col-span-2"], ["precio", "Precio", "number", ""], ["stock", "Stock", "number", ""]].map(([campoV, titulo, tipo, ancho]) => (
              <label key={campoV} className={`text-xs font-semibold ${ancho}`}>{titulo}
                <input className={campo} type={tipo} min="0" value={v[campoV] ?? ""} onChange={(e) => cambiar(v.k, { [campoV]: e.target.value, sucia: true })} />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {v.imagen_url && <img src={/^https?:/i.test(v.imagen_url) ? v.imagen_url : undefined} alt="" className="h-10 w-10 rounded object-contain" />}
            <label className="cursor-pointer text-sm font-semibold text-blue-800 underline">
              {v.imagen_url ? "Cambiar foto" : "Subir foto"}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { subir(v, e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {v.imagen_url && <button type="button" className="text-sm text-red-600 underline" onClick={() => cambiar(v.k, { imagen_url: "", sucia: true })}>Quitar foto</button>}
            <span className="ml-auto" />
            {v.id && <button type="button" className={btnLinea} disabled={ocupada !== null} onClick={() => guardar(v, { activo: !v.activo })}>{v.activo ? "Desactivar" : "Activar"}</button>}
            <button type="button" className={btn} disabled={ocupada !== null || (v.id && !v.sucia)} onClick={() => guardar(v)}>{ocupada === v.k ? "Guardando..." : "Guardar variante"}</button>
          </div>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="button" className={btnLinea} onClick={() => setLista((l) => [...l, { k: `n${Date.now()}`, nombre: "", precio: "", stock: 0, imagen_url: "", activo: true }])}>+ Agregar variante</button>
    </div>
  );
}

function ProductoModal({ producto, categorias, api, cerrar, alGuardar }) {
  const nuevo = !producto?.id;
  const [form, setForm] = useState(() => ({
    nombre: producto?.nombre || "",
    categoria: producto?.categoria || "",
    precio: producto?.precio ?? "",
    precio_anterior: producto?.precio_anterior ?? "",
    stock: producto?.stock ?? 0,
    descripcion: producto?.descripcion || "",
    activo: producto?.activo !== false,
    fotos: Array.isArray(producto?.imagenes) ? producto.imagenes.filter(Boolean) : [],
  }));
  const [subiendo, setSubiendo] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [arrastrando, setArrastrando] = useState(false);
  const dragIdx = useRef(null);
  const inputFotos = useRef(null);
  const [secciones, setSecciones] = useState(() => leerSecciones(producto?.caracteristicas));
  const [tocadas, setTocadas] = useState(false);
  const [piezasCaja, setPiezasCaja] = useState(producto?.piezas_por_caja ?? "");
  const [escalones, setEscalones] = useState(() => (producto?.precios_mayoreo || []).map((e, i) => ({ ...e, k: `e${i}` })));
  const [mayoreoTocado, setMayoreoTocado] = useState(false);
  const cambiarEscalones = (fn) => { setEscalones(fn); setMayoreoTocado(true); setError(""); };

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setError(""); };

  const subir = async (lista) => {
    const archivos = [...lista].filter((f) => f.type.startsWith("image/"));
    if (!archivos.length) return setError("Selecciona archivos de imagen.");
    const cupo = MAX_FOTOS - form.fotos.length;
    if (cupo <= 0) return setError(`Máximo ${MAX_FOTOS} fotos por producto.`);
    const aSubir = archivos.slice(0, cupo);
    setError(archivos.length > cupo ? `Solo se subirán ${cupo} (máximo ${MAX_FOTOS} fotos).` : "");
    setSubiendo((s) => s + aSubir.length);
    for (const f of aSubir) {
      try {
        const data = await comprimir(f);
        const d = await api("subir_imagen", { nombre: f.name, data });
        setForm((x) => ({ ...x, fotos: [...x.fotos, d.publicUrl] }));
      } catch (e) {
        setError(e.message);
      } finally {
        setSubiendo((s) => s - 1);
      }
    }
  };

  const mover = (i, j) => {
    if (j < 0 || j >= form.fotos.length || i === j) return;
    setForm((f) => {
      const fotos = [...f.fotos];
      const [x] = fotos.splice(i, 1);
      fotos.splice(j, 0, x);
      return { ...f, fotos };
    });
  };
  const quitar = (i) => setForm((f) => ({ ...f, fotos: f.fotos.filter((_, k) => k !== i) }));

  const guardar = async () => {
    if (form.nombre.trim().length < 2) return setError("Escribe el nombre del producto.");
    if (!form.categoria.trim()) return setError("Escribe o elige una categoría.");
    if (!(Number(form.precio) > 0)) return setError("El precio debe ser mayor a 0.");
    if (form.precio_anterior !== "" && Number(form.precio_anterior) > 0 && Number(form.precio_anterior) <= Number(form.precio)) {
      return setError("El precio anterior debe ser mayor al precio actual (o déjalo vacío).");
    }
    if (secciones.some((s) => s.items.some((i) => !i.nombre.trim() !== !i.valor.trim()))) {
      return setError("Hay una característica incompleta: llena Nombre y Valor, o quita la fila.");
    }
    if (piezasCaja !== "" && !(Number.isInteger(Number(piezasCaja)) && Number(piezasCaja) > 1)) {
      return setError("Piezas por caja debe ser un entero mayor a 1, o quedar vacío.");
    }
    const cantidades = escalones.map((e) => Number(e.cantidad_minima));
    if (cantidades.some((c) => !Number.isInteger(c) || c <= 1)) return setError("Cada escalón necesita una cantidad entera mayor a 1.");
    if (new Set(cantidades).size !== cantidades.length) return setError("Hay cantidades mínimas repetidas.");
    if (escalones.some((e) => !(Number(e.precio_unitario) > 0 && Number(e.precio_unitario) < Number(form.precio)))) {
      return setError("Cada precio de mayoreo debe ser mayor a 0 y menor al precio normal.");
    }
    setGuardando(true);
    setError("");
    try {
      const d = await api("guardar_producto", {
        producto: {
          id: producto?.id,
          nombre: form.nombre,
          categoria: form.categoria,
          precio: form.precio,
          precio_anterior: form.precio_anterior,
          descripcion: form.descripcion,
          // Al editar, solo se envía si se modificó respecto al valor con el que se abrió el formulario
          stock: nuevo || entero(form.stock) !== entero(producto.stock) ? form.stock : undefined,
          imagenes: form.fotos,
          activo: form.activo,
          // Solo se envía si se editó; el servidor limpia filas vacías
          caracteristicas: tocadas ? secciones : undefined,
          piezas_por_caja: piezasCaja,
          precios_mayoreo: mayoreoTocado ? escalones.map(({ cantidad_minima, precio_unitario }) => ({ cantidad_minima, precio_unitario })) : undefined,
        },
      });
      if (d.aviso) window.alert(d.aviso);
      alGuardar(d.producto, nuevo);
    } catch (e) {
      setError(e.message);
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" style={{ background: "rgba(15,23,42,.6)" }} onClick={cerrar}>
      <div role="dialog" aria-modal="true" className="relative w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white sm:rounded-3xl" style={{ maxHeight: "94vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-3">
          <h3 className="text-lg font-extrabold">{nuevo ? "Nuevo producto" : "Editar producto"}</h3>
          <button className="rounded-full px-3 py-1 text-xl hover:bg-slate-100" aria-label="Cerrar" onClick={cerrar}>×</button>
        </div>

        <div className="space-y-4 p-5">
          <label className="block text-sm font-semibold">Nombre
            <input className={`${campo} mt-1 font-normal`} value={form.nombre} onChange={(e) => set("nombre", e.target.value)} />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Categoría
              <input className={`${campo} mt-1 font-normal`} list="lista-categorias" value={form.categoria} onChange={(e) => set("categoria", e.target.value)} placeholder="Elige o escribe una nueva" />
              <datalist id="lista-categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <label className="block text-sm font-semibold">Stock
              <input className={`${campo} mt-1 font-normal`} type="number" min="0" inputMode="numeric" value={form.stock} onChange={(e) => set("stock", e.target.value)} />
            </label>
            <label className="block text-sm font-semibold">Precio (MXN)
              <input className={`${campo} mt-1 font-normal`} type="number" min="0" step="0.01" inputMode="decimal" value={form.precio} onChange={(e) => set("precio", e.target.value)} />
            </label>
            <label className="block text-sm font-semibold">Precio anterior (opcional)
              <input className={`${campo} mt-1 font-normal`} type="number" min="0" step="0.01" inputMode="decimal" value={form.precio_anterior} onChange={(e) => set("precio_anterior", e.target.value)} />
            </label>
          </div>

          <label className="block text-sm font-semibold">Descripción
            <textarea className={`${campo} mt-1 font-normal`} rows={4} value={form.descripcion} onChange={(e) => set("descripcion", e.target.value)} />
          </label>

          <label className="block text-sm font-semibold">Piezas por caja (opcional)
            <input className={`${campo} mt-1 font-normal`} type="number" min="2" step="1" inputMode="numeric" value={piezasCaja} onChange={(e) => { setPiezasCaja(e.target.value); setError(""); }} />
          </label>

          <div className="space-y-2">
            <p className="text-sm font-semibold">Precios de mayoreo</p>
            {escalones.map((e) => (
              <div key={e.k} className="flex items-end gap-2">
                {[["cantidad_minima", "Cantidad mínima", "1"], ["precio_unitario", "Precio unitario (MXN)", "0.01"]].map(([c, titulo, paso]) => (
                  <label key={c} className="min-w-0 flex-1 text-xs font-semibold">{titulo}
                    <input className={campo} type="number" min="0" step={paso} value={e[c]} onChange={(ev) => cambiarEscalones((l) => l.map((x) => (x.k === e.k ? { ...x, [c]: ev.target.value } : x)))} />
                  </label>
                ))}
                <button type="button" className="pb-2 text-sm text-red-600 underline" onClick={() => cambiarEscalones((l) => l.filter((x) => x.k !== e.k))}>Quitar</button>
              </div>
            ))}
            <button type="button" className={btnLinea} onClick={() => cambiarEscalones((l) => [...l, { k: `n${Date.now()}`, cantidad_minima: "", precio_unitario: "" }])}>+ Agregar escalón</button>
          </div>

          <EditorCaracteristicas secciones={secciones} cambiar={(s) => { setSecciones(s); setTocadas(true); setError(""); }} />

          <EditorVariantes productoId={producto?.id} api={api} />

          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-4 w-4 accent-blue-800" checked={form.activo} onChange={(e) => set("activo", e.target.checked)} />
            Visible en la tienda
          </label>

          <div>
            <p className="mb-1 text-sm font-semibold">Fotos <span className="font-normal text-slate-500">({form.fotos.length}/{MAX_FOTOS}) · la primera es la principal</span></p>
            <div
              onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setArrastrando(true); } }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => { if (e.dataTransfer.files?.length) { e.preventDefault(); setArrastrando(false); subir(e.dataTransfer.files); } }}
              onClick={() => inputFotos.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center text-sm transition ${arrastrando ? "border-blue-700 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-blue-400"}`}
            >
              <p className="font-semibold">Arrastra fotos aquí o toca para elegirlas</p>
              <p className="text-xs text-slate-500">Se reducen y se suben solas a la tienda</p>
              <input ref={inputFotos} type="file" accept="image/*" multiple hidden onChange={(e) => { subir(e.target.files); e.target.value = ""; }} />
            </div>

            {(form.fotos.length > 0 || subiendo > 0) && (
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {form.fotos.map((u, i) => (
                  <div
                    key={u}
                    draggable
                    onDragStart={() => { dragIdx.current = i; }}
                    onDragOver={(e) => { if (dragIdx.current !== null) e.preventDefault(); }}
                    onDrop={(e) => { if (dragIdx.current !== null) { e.preventDefault(); mover(dragIdx.current, i); dragIdx.current = null; } }}
                    onDragEnd={() => { dragIdx.current = null; }}
                    className="relative overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <img src={u} alt={`Foto ${i + 1}`} className="aspect-square w-full object-contain" />
                    {i === 0 && <span className="absolute left-1 top-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold">Principal</span>}
                    <button type="button" aria-label="Quitar foto" onClick={() => quitar(i)} className="absolute right-1 top-1 h-6 w-6 rounded-full bg-slate-900/80 text-sm leading-6 text-white">×</button>
                    <div className="flex justify-between border-t bg-white/90 text-sm">
                      <button type="button" aria-label="Mover a la izquierda" disabled={i === 0} onClick={() => mover(i, i - 1)} className="flex-1 py-1 disabled:opacity-25">←</button>
                      <button type="button" aria-label="Mover a la derecha" disabled={i === form.fotos.length - 1} onClick={() => mover(i, i + 1)} className="flex-1 py-1 disabled:opacity-25">→</button>
                    </div>
                  </div>
                ))}
                {Array.from({ length: subiendo }).map((_, k) => (
                  <div key={`s${k}`} className="flex aspect-square animate-pulse items-center justify-center rounded-xl bg-slate-100 text-xs font-semibold text-slate-500">Subiendo...</div>
                ))}
              </div>
            )}
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button className={btnLinea} onClick={cerrar} disabled={guardando}>Cancelar</button>
            <button className={btn} onClick={guardar} disabled={guardando || subiendo > 0}>
              {guardando ? "Guardando..." : subiendo > 0 ? "Subiendo fotos..." : "Guardar producto"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductosTab({ api, avisar }) {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [soloBajo, setSoloBajo] = useState(false);
  const [editando, setEditando] = useState(null); // null | {} (nuevo) | producto
  const [importando, setImportando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const d = await api("listar_productos");
      setProductos(d.productos || []);
      setCategorias(d.categorias || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  const existencias = (p) => Number(p.variantes_activas ? p.stock_variantes : p.stock) || 0;

  const visibles = useMemo(() => {
    const t = normal(q.trim());
    return productos.filter((p) => (!soloBajo || existencias(p) <= STOCK_BAJO) && (!t || normal(`${p.nombre} ${p.categoria} ${p.sku || ""}`).includes(t)));
  }, [productos, q, soloBajo]);
  const bajos = productos.filter((p) => existencias(p) <= STOCK_BAJO).length;

  const guardarStock = async (p, stock) => {
    try {
      const d = await api("actualizar_stock", { id: p.id, stock });
      setProductos((l) => l.map((x) => (x.id === p.id ? d.producto : x)));
      avisar(`Stock actualizado: ${p.nombre}`);
    } catch (e) {
      avisar(e.message, true);
    }
  };

  const eliminar = async (p) => {
    if (!window.confirm(`¿Eliminar "${p.nombre}"? Esta acción no se puede deshacer.`)) return;
    try {
      const d = await api("eliminar_producto", { id: p.id });
      if (d.desactivado) {
        setProductos((l) => l.map((x) => (x.id === p.id ? { ...x, activo: false } : x)));
        avisar("Tiene pedidos asociados: se ocultó de la tienda en lugar de borrarse.");
      } else {
        setProductos((l) => l.filter((x) => x.id !== p.id));
        avisar("Producto eliminado");
      }
    } catch (e) {
      avisar(e.message, true);
    }
  };

  const alGuardar = (prod, esNuevo) => {
    setProductos((l) => (esNuevo ? [prod, ...l] : l.map((x) => (x.id === prod.id ? prod : x))));
    if (prod.categoria && !categorias.includes(prod.categoria)) setCategorias((c) => [...c, prod.categoria].sort());
    setEditando(null);
    avisar(esNuevo ? "Producto creado" : "Producto actualizado");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${campo} sm:max-w-xs`} type="search" placeholder="Buscar producto o categoría" aria-label="Buscar productos" value={q} onChange={(e) => setQ(e.target.value)} />
        <button
          onClick={() => setSoloBajo((v) => !v)}
          aria-pressed={soloBajo}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${soloBajo ? "bg-amber-400 text-slate-900" : "border border-slate-200 bg-white hover:border-amber-400"}`}
        >
          Stock bajo ({bajos})
        </button>
        <button className={btnLinea} onClick={cargar} disabled={cargando}>{cargando ? "Cargando..." : "Actualizar"}</button>
        <button className={`${btnLinea} ml-auto`} onClick={() => setImportando(true)}>Importar .xlsx</button>
        <button className={btn} onClick={() => setEditando({})}>+ Nuevo producto</button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!cargando && !error && visibles.length === 0 && <p className="py-10 text-center text-slate-500">No hay productos que mostrar.</p>}

      <div className="space-y-2">
        {visibles.map((p) => (
          <article key={p.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border bg-white p-3 ${p.activo === false ? "border-dashed border-slate-300 opacity-70" : "border-slate-200"}`}>
            <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
              {p.imagenes?.[0] ? <img src={p.imagenes[0]} alt="" className="h-full w-full object-contain" loading="lazy" /> : <div className="flex h-full items-center justify-center text-[10px] text-slate-400">Sin foto</div>}
            </div>
            <div className="min-w-0 flex-1 basis-48">
              <p className="line-clamp-2 text-sm font-semibold">{p.nombre}</p>
              <p className="text-xs text-slate-500">{p.categoria || "Sin categoría"}{p.activo === false ? " · Oculto" : ""}</p>
              <p className="text-sm font-bold">
                {mxn(p.precio)} {p.precio_anterior ? <s className="font-normal text-slate-400">{mxn(p.precio_anterior)}</s> : null}
              </p>
            </div>
            <div className="flex flex-col items-start gap-1">
              <InsigniaStock stock={existencias(p)} />
              {p.variantes_activas
                ? <p className="text-sm">{p.stock_variantes} pzas en {p.variantes_activas} variante(s)</p>
                : <StockEditor p={{ ...p, stock: Number(p.stock) || 0 }} onGuardar={guardarStock} />}
            </div>
            <div className="flex gap-2">
              <button className={btnLinea} onClick={() => setEditando(p)}>Editar</button>
              <button className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50" onClick={() => eliminar(p)}>Eliminar</button>
            </div>
          </article>
        ))}
      </div>

      {importando && <ImportarProductos api={api} comprimir={comprimir} cerrar={() => setImportando(false)} alTerminar={cargar} />}

      {editando && (
        <ProductoModal key={editando.id || "nuevo"} producto={editando} categorias={categorias} api={api} cerrar={() => { setEditando(null); cargar(); }} alGuardar={(prod, esNuevo) => { alGuardar(prod, esNuevo); cargar(); }} />
      )}
    </div>
  );
}

/* ───────────────────────── Panel + raíz ───────────────────────── */

function Panel({ api, pedirAsistencia, salir }) {
  const [tab, setTab] = useState("pedidos");
  const [toast, setToast] = useState(null);
  const [nota, setNota] = useState(null);
  const [abiertos, setAbiertos] = useState(0); // tickets de asistencia sin responder

  // Contador de la pestaña Asistencia: al entrar y cada minuto
  useEffect(() => {
    const contar = () => pedirAsistencia({ query: "?estado=abierto" }).then((d) => setAbiertos(d.abiertos)).catch(() => {});
    contar();
    const t = setInterval(contar, 60000);
    return () => clearInterval(t);
  }, [pedirAsistencia]);

  const avisar = useCallback((texto, esError = false) => setToast({ texto, esError, n: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!nota) return;
    const t = setTimeout(() => window.print(), 150);
    return () => clearTimeout(t);
  }, [nota]);

  return (
    <>
      <div className="min-h-screen bg-slate-50 text-slate-900 print:hidden" style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
        <header className="sticky top-0 z-30 bg-blue-900 shadow-md">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <p className="text-xl font-extrabold tracking-tight text-white">Pochacca<span className="text-amber-400">Shop</span> <span className="ml-1 text-sm font-medium text-blue-200">Admin</span></p>
            <a href="/" className="ml-auto text-sm font-semibold text-blue-100 underline">Ver tienda</a>
            <button onClick={salir} className="rounded-full px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Salir</button>
          </div>
          <nav className="border-t border-blue-800 bg-white">
            <div className="mx-auto flex max-w-6xl gap-6 overflow-x-auto whitespace-nowrap px-4">
              {[["pedidos", "Pedidos"], ["productos", "Productos / Inventario"], ["resenas", "Reseñas"], ["cupones", "Cupones"], ["asistencia", "Asistencia"]].map(([id, t]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  aria-current={tab === id ? "page" : undefined}
                  className={`border-b-2 py-3 text-sm font-bold ${tab === id ? "border-blue-800 text-blue-800" : "border-transparent text-slate-600 hover:text-blue-800"}`}
                >
                  {t}
                  {id === "asistencia" && abiertos > 0 && <span className="ml-1.5 rounded-full bg-red-600 px-2 py-0.5 text-xs text-white" aria-label={`${abiertos} abiertos`}>{abiertos}</span>}
                </button>
              ))}
            </div>
          </nav>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6">
          {tab === "pedidos" ? <PedidosTab api={api} avisar={avisar} imprimir={(p) => setNota({ p, n: Date.now() })} /> : tab === "productos" ? <ProductosTab api={api} avisar={avisar} /> : tab === "cupones" ? <CuponesTab api={api} avisar={avisar} /> : tab === "asistencia" ? <AsistenciaTab pedir={pedirAsistencia} avisar={avisar} alContar={setAbiertos} /> : <ResenasTab api={api} avisar={avisar} />}
        </main>

        <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 right-4 z-[60] flex justify-center">
          {toast && <div className={`rounded-xl px-4 py-3 text-sm text-white shadow-lg ${toast.esError ? "bg-red-600" : "bg-slate-900"}`}>{toast.texto}</div>}
        </div>
      </div>
      <NotaImpresion p={nota?.p} />
    </>
  );
}

export default function Admin() {
  const [pass, setPass] = useState(() => { try { return sessionStorage.getItem(CLAVE) || ""; } catch { return ""; } });
  const [estado, setEstado] = useState(pass ? "verificando" : "login");
  const [errorInicial, setErrorInicial] = useState("");

  useEffect(() => {
    document.title = "Admin · PochaccaShop";
    let m = document.querySelector('meta[name="robots"]');
    if (!m) { m = document.createElement("meta"); m.name = "robots"; document.head.appendChild(m); }
    m.content = "noindex,nofollow";
  }, []);

  const salir = useCallback(() => {
    try { sessionStorage.removeItem(CLAVE); } catch {}
    setPass("");
    setEstado("login");
  }, []);

  // Restaura la sesión de esta pestaña validando la contraseña guardada
  useEffect(() => {
    if (estado !== "verificando") return;
    llamar(pass, "login")
      .then(() => setEstado("listo"))
      .catch((e) => {
        if (e.status === 401) salir();
        else { setErrorInicial(e.message); setEstado("login"); }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const api = useCallback(
    async (action, payload) => {
      try {
        return await llamar(pass, action, payload);
      } catch (e) {
        if (e.status === 401) salir();
        throw e;
      }
    },
    [pass, salir]
  );

  const pedirAsistencia = useCallback(
    async (peticion) => {
      try {
        return await llamarAsistencia(pass, peticion);
      } catch (e) {
        if (e.status === 401) salir();
        throw e;
      }
    },
    [pass, salir]
  );

  const entrar = async (clave) => {
    await llamar(clave, "login"); // lanza error si es incorrecta
    try { sessionStorage.setItem(CLAVE, clave); } catch {}
    setPass(clave);
    setEstado("listo");
  };

  if (estado === "verificando") return <div className="flex min-h-screen items-center justify-center bg-slate-100 font-semibold text-blue-800">Verificando...</div>;
  if (estado === "login") return <Login entrar={entrar} errorInicial={errorInicial} />;
  return <Panel api={api} pedirAsistencia={pedirAsistencia} salir={salir} />;
}