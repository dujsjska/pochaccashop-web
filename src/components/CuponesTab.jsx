// src/components/CuponesTab.jsx — Pestaña "Cupones" del panel /admin
import { useCallback, useEffect, useState } from "react";

const campo = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100 disabled:text-slate-400";
const btn = "rounded-xl bg-amber-400 px-4 py-2 font-bold text-slate-900 transition hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500";
const btnLinea = "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold transition hover:border-blue-800 disabled:opacity-50";

const ZONA = "America/Mexico_City";
const mxn = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n) || 0);
const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-MX", { dateStyle: "medium", timeZone: ZONA });
const paraInput = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: ZONA }) : ""); // AAAA-MM-DD
const finDelDia = (dia) => `${dia}T23:59:59-06:00`; // vence al terminar ese día, hora del centro de México

const VACIO = { codigo: "", tipo: "porcentaje", valor: "", minimo_compra: "", limite_usos: "100", sinLimite: false, por_cliente: "1", sinLimiteCliente: false, fecha: "", sinFecha: true, activo: true };

function Interruptor({ activo, cambiar, etiqueta, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={activo} aria-label={etiqueta} disabled={disabled} onClick={() => cambiar(!activo)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${activo ? "bg-green-500" : "bg-slate-300"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${activo ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

// Campos de límites y vencimiento (los usan el alta y la edición)
function Vigencia({ f, set }) {
  return (
    <>
      <div className="text-sm font-semibold">
        <label>Cantidad de usos
          <input className={`${campo} mt-1`} type="number" min="1" step="1" inputMode="numeric" disabled={f.sinLimite} value={f.sinLimite ? "" : f.limite_usos} placeholder={f.sinLimite ? "Ilimitado" : "Ej. 100"} onChange={(e) => set("limite_usos", e.target.value)} />
        </label>
        <label className="mt-1 flex items-center gap-2 font-normal">
          <input type="checkbox" checked={f.sinLimite} onChange={(e) => set("sinLimite", e.target.checked)} />Sin límite
        </label>
      </div>
      <div className="text-sm font-semibold">
        <label>Usos por cliente
          <input className={`${campo} mt-1`} type="number" min="1" step="1" inputMode="numeric" disabled={f.sinLimiteCliente} value={f.sinLimiteCliente ? "" : f.por_cliente} placeholder={f.sinLimiteCliente ? "Ilimitado" : "Ej. 1"} onChange={(e) => set("por_cliente", e.target.value)} />
        </label>
        <label className="mt-1 flex items-center gap-2 font-normal">
          <input type="checkbox" checked={f.sinLimiteCliente} onChange={(e) => set("sinLimiteCliente", e.target.checked)} />Sin límite por cliente
        </label>
      </div>
      <div className="text-sm font-semibold">
        <label>Fecha de vencimiento
          <input className={`${campo} mt-1`} type="date" disabled={f.sinFecha} value={f.sinFecha ? "" : f.fecha} onChange={(e) => set("fecha", e.target.value)} />
        </label>
        <label className="mt-1 flex items-center gap-2 font-normal">
          <input type="checkbox" checked={f.sinFecha} onChange={(e) => set("sinFecha", e.target.checked)} />Sin fecha límite
        </label>
      </div>
    </>
  );
}

const problemaVigencia = (f) => {
  if (!f.sinLimite && !(Number.isInteger(Number(f.limite_usos)) && Number(f.limite_usos) >= 1)) return "Escribe cuántos usos tendrá o marca Sin límite.";
  if (!f.sinLimiteCliente && !(Number.isInteger(Number(f.por_cliente)) && Number(f.por_cliente) >= 1)) return "Escribe los usos por cliente o marca Sin límite por cliente.";
  if (!f.sinFecha && !f.fecha) return "Elige la fecha de vencimiento o marca Sin fecha límite.";
  return "";
};
const vigencia = (f) => ({
  limite_usos: f.sinLimite ? null : Number(f.limite_usos),
  limite_usos_por_cliente: f.sinLimiteCliente ? null : Number(f.por_cliente),
  fecha_expiracion: f.sinFecha ? null : finDelDia(f.fecha),
});

export default function CuponesTab({ api, avisar }) {
  const [cupones, setCupones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(VACIO);
  const [errorForm, setErrorForm] = useState("");
  const [creando, setCreando] = useState(false);
  const [ocupado, setOcupado] = useState(null);
  const [edicion, setEdicion] = useState(null); // { id, limite_usos, sinLimite, por_cliente, sinLimiteCliente, fecha, sinFecha }

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const d = await api("listar_cupones");
      setCupones(d.cupones || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrorForm(""); };

  const crear = async (e) => {
    e.preventDefault();
    if (form.codigo.length < 3) return setErrorForm("El código necesita al menos 3 caracteres.");
    if (!(Number(form.valor) > 0)) return setErrorForm("El valor debe ser mayor a 0.");
    if (form.tipo === "porcentaje" && Number(form.valor) > 100) return setErrorForm("El porcentaje no puede pasar de 100.");
    const problema = problemaVigencia(form);
    if (problema) return setErrorForm(problema);
    setCreando(true);
    try {
      const d = await api("crear_cupon", {
        cupon: { codigo: form.codigo, tipo: form.tipo, valor: form.valor, minimo_compra: form.minimo_compra, activo: form.activo, ...vigencia(form) },
      });
      setCupones((l) => [d.cupon, ...l]);
      setForm(VACIO);
      avisar(`Cupón ${d.cupon.codigo} creado`);
    } catch (err) {
      setErrorForm(err.message);
    } finally {
      setCreando(false);
    }
  };

  const editar = async (c, cambios, mensaje) => {
    setOcupado(c.id);
    try {
      const d = await api("editar_cupon", { id: c.id, cambios });
      setCupones((l) => l.map((x) => (x.id === c.id ? d.cupon : x)));
      setEdicion(null);
      avisar(mensaje);
    } catch (e) {
      avisar(e.message, true);
    } finally {
      setOcupado(null);
    }
  };

  const guardarEdicion = (c) => {
    const problema = problemaVigencia(edicion);
    if (problema) return avisar(problema, true);
    editar(c, vigencia(edicion), `${c.codigo} actualizado`);
  };

  const eliminar = async (c) => {
    if (!window.confirm(`¿Eliminar el cupón ${c.codigo}? Los pedidos que ya lo usaron conservan su descuento.`)) return;
    setOcupado(c.id);
    try {
      await api("eliminar_cupon", { id: c.id });
      setCupones((l) => l.filter((x) => x.id !== c.id));
      avisar("Cupón eliminado");
    } catch (e) {
      avisar(e.message, true);
    } finally {
      setOcupado(null);
    }
  };

  const estadoDe = (c) => {
    if (c.fecha_expiracion && new Date(c.fecha_expiracion) <= new Date()) return "Vencido";
    if (c.limite_usos != null && c.usos_actuales >= c.limite_usos) return "Agotado";
    return "";
  };

  return (
    <div className="space-y-5">
      <form onSubmit={crear} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-extrabold">Nuevo cupón</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-semibold">Código
            <input className={`${campo} mt-1 uppercase`} maxLength={30} placeholder="BIENVENIDA10" value={form.codigo} onChange={(e) => set("codigo", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} />
          </label>
          <label className="text-sm font-semibold">Tipo
            <select className={`${campo} mt-1`} value={form.tipo} onChange={(e) => set("tipo", e.target.value)}>
              <option value="porcentaje">Porcentaje (%)</option>
              <option value="fijo">Monto fijo ($ MXN)</option>
            </select>
          </label>
          <label className="text-sm font-semibold">{form.tipo === "porcentaje" ? "Valor (%)" : "Valor ($ MXN)"}
            <input className={`${campo} mt-1`} type="number" min="0" step="0.01" inputMode="decimal" value={form.valor} onChange={(e) => set("valor", e.target.value)} />
          </label>
          <label className="text-sm font-semibold">Compra mínima (opcional)
            <input className={`${campo} mt-1`} type="number" min="0" step="0.01" inputMode="decimal" value={form.minimo_compra} onChange={(e) => set("minimo_compra", e.target.value)} />
          </label>
          <Vigencia f={form} set={set} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Interruptor activo={form.activo} cambiar={(v) => set("activo", v)} etiqueta="Cupón activo" />Activo
          </span>
          <button type="submit" className={btn} disabled={creando}>{creando ? "Creando..." : "Crear cupón"}</button>
        </div>
        {errorForm && <p role="alert" className="text-sm text-red-600">{errorForm}</p>}
      </form>

      <button className={btnLinea} onClick={cargar} disabled={cargando}>{cargando ? "Cargando..." : "Actualizar"}</button>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!cargando && !error && cupones.length === 0 && <p className="py-10 text-center text-slate-500">Todavía no hay cupones.</p>}

      {cupones.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>{["Código", "Descuento", "Usados / límite", "Vigencia", "Activo", ""].map((t, i) => <th key={i} className="px-3 py-2">{t}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cupones.map((c) => {
                const enEdicion = edicion?.id === c.id;
                return [
                  <tr key={c.id} className={c.activo ? "" : "opacity-60"}>
                    <td className="px-3 py-3">
                      <p className="font-extrabold">{c.codigo}</p>
                      {c.minimo_compra != null && <p className="text-xs text-slate-500">Mínimo {mxn(c.minimo_compra)}</p>}
                    </td>
                    <td className="px-3 py-3">{c.tipo === "porcentaje" ? `${Number(c.valor)} %` : mxn(c.valor)}</td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {c.usos_actuales} / {c.limite_usos ?? "∞"}
                      <p className="text-xs text-slate-500">Por cliente: {c.limite_usos_por_cliente ?? "∞"}</p>
                    </td>
                    <td className="px-3 py-3">
                      {c.fecha_expiracion ? fechaCorta(c.fecha_expiracion) : "Sin caducidad"}
                      {estadoDe(c) && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">{estadoDe(c)}</span>}
                    </td>
                    <td className="px-3 py-3">
                      <Interruptor activo={c.activo} disabled={ocupado === c.id} etiqueta={`Activar ${c.codigo}`} cambiar={(v) => editar(c, { activo: v }, `${c.codigo} ${v ? "activado" : "desactivado"}`)} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <button className={btnLinea} onClick={() => setEdicion(enEdicion ? null : { id: c.id, limite_usos: c.limite_usos ?? "", sinLimite: c.limite_usos == null, por_cliente: c.limite_usos_por_cliente ?? "", sinLimiteCliente: c.limite_usos_por_cliente == null, fecha: paraInput(c.fecha_expiracion), sinFecha: !c.fecha_expiracion })}>{enEdicion ? "Cerrar" : "Editar"}</button>
                      <button className="ml-2 rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50" disabled={ocupado === c.id} onClick={() => eliminar(c)}>Eliminar</button>
                    </td>
                  </tr>,
                  enEdicion && (
                    <tr key={`${c.id}-edicion`} className="bg-sky-50">
                      <td colSpan={6} className="px-3 py-3">
                        <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <Vigencia f={edicion} set={(k, v) => setEdicion((x) => ({ ...x, [k]: v }))} />
                          <button className={`${btn} self-center`} disabled={ocupado === c.id} onClick={() => guardarEdicion(c)}>Guardar cambios</button>
                        </div>
                      </td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
