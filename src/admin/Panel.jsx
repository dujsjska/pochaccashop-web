// src/admin/Panel.jsx — cabecera, navegación y pestañas
import { useState, useEffect, useCallback } from "react";
import CuponesTab from "../components/CuponesTab.jsx";
import AsistenciaTab from "../components/AsistenciaTab.jsx";
import NotaImpresion from "./NotaImpresion.jsx";
import PedidosTab from "./pedidos/PedidosTab.jsx";
import ProductosTab from "./productos/ProductosTab.jsx";
import ResenasTab from "./resenas/ResenasTab.jsx";

export default function Panel({ api, pedirAsistencia, salir }) {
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
