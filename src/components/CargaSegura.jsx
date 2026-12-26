// Envoltorio para vistas cargadas con React.lazy: muestra el aviso de carga y, si el archivo
// no llega (sin red o tras publicar una versión nueva), ofrece recargar en vez de dejar la pantalla en blanco.
import { Component, Suspense } from "react";

const cargando = <p role="status" className="min-h-[60vh] animate-pulse py-20 text-center font-semibold text-blue-800">Cargando…</p>;

const falla = (
  <div role="alert" className="mx-auto max-w-xl px-4 py-20 text-center">
    <p className="font-semibold text-slate-700">No pudimos cargar esta sección.</p>
    <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-full bg-[#0B1D3A] px-5 py-2.5 font-bold text-white">Recargar la página</button>
  </div>
);

export default class CargaSegura extends Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }

  render() {
    const { children, espera = cargando } = this.props;
    if (this.state.error) return falla;
    return <Suspense fallback={espera}>{children}</Suspense>;
  }
}
