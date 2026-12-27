// Siluetas de carga con la misma forma que el contenido real, para que la página no "salte" al llegar los datos.
// `motion-safe`: sin parpadeo para quien pidió reducir el movimiento.
const bloque = "rounded-full bg-slate-200 motion-safe:animate-pulse";

function Carga({ texto, className = "", children }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{texto}</span>
      {children}
    </div>
  );
}

function Tarjeta() {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="aspect-square p-3"><div className="h-full w-full rounded-xl bg-slate-200 motion-safe:animate-pulse" /></div>
      <div className="space-y-2 border-t border-slate-100 p-3">
        <div className={`${bloque} h-3 w-11/12`} />
        <div className={`${bloque} h-3 w-2/3`} />
        <div className={`${bloque} h-5 w-1/2`} />
        <div className={`${bloque} h-9 w-full`} />
      </div>
    </div>
  );
}

export function EsqueletoProductos({ cuantos = 8, className = "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4" }) {
  return (
    <Carga texto="Cargando productos…" className={className}>
      {Array.from({ length: cuantos }, (_, i) => <Tarjeta key={i} />)}
    </Carga>
  );
}

export function EsqueletoCategorias() {
  return (
    <Carga texto="Cargando categorías…" className="mx-auto max-w-7xl px-4 pt-6 sm:pt-10">
      <div aria-hidden="true" className={`${bloque} mb-3 h-6 w-52`} />
      <div aria-hidden="true" className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5">
            <div className={`${bloque} h-10 w-10`} />
            <div className={`${bloque} h-3 w-2/3`} />
          </div>
        ))}
      </div>
    </Carga>
  );
}

export function EsqueletoDetalle() {
  return (
    <Carga texto="Cargando producto…" className="mx-auto max-w-6xl px-4 py-4">
      <div aria-hidden="true" className="grid overflow-hidden rounded-[28px] border border-slate-200 bg-white md:grid-cols-[1.15fr_1fr]">
        <div className="h-80 bg-slate-200 motion-safe:animate-pulse sm:h-[30rem]" />
        <div className="space-y-4 p-5 sm:p-8">
          <div className={`${bloque} h-4 w-24`} />
          <div className={`${bloque} h-8 w-11/12`} />
          <div className={`${bloque} h-4 w-40`} />
          <div className={`${bloque} h-10 w-32`} />
          <div className={`${bloque} h-12 w-full`} />
          <div className={`${bloque} h-12 w-full`} />
        </div>
      </div>
    </Carga>
  );
}

export function EsqueletoLineas({ cuantas = 3 }) {
  return (
    <Carga texto="Cargando tu lista…" className="space-y-3">
      {Array.from({ length: cuantas }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex gap-3 rounded-[22px] border border-slate-200/80 bg-white p-3">
          <div className="h-24 w-24 shrink-0 rounded-2xl bg-slate-200 motion-safe:animate-pulse" />
          <div className="flex-1 space-y-2 pt-1">
            <div className={`${bloque} h-3 w-3/4`} />
            <div className={`${bloque} h-5 w-24`} />
            <div className={`${bloque} h-9 w-40`} />
          </div>
        </div>
      ))}
    </Carga>
  );
}
