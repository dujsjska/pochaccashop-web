// src/admin/pedidos/PedidosTab.jsx
import { useState, useEffect, useMemo, useCallback } from "react";
import { ESTADOS, TRANSICIONES, COLOR_ESTADO } from "../constantes.js";
import { mxn, fecha, normal, metodoTexto, esperaPagoMP, SIN_PAGAR, leerEnvio } from "../utilidades.js";
import { btnLinea, campo } from "../estilos.js";

export default function PedidosTab({ api, avisar, imprimir }) {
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
