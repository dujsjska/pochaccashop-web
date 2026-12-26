// src/admin/NotaImpresion.jsx — nota/guía imprimible
import { mxn, fecha, metodoTexto, leerEnvio } from "./utilidades.js";

export default function NotaImpresion({ p }) {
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
