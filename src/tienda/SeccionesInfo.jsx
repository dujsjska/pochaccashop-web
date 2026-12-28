// src/tienda/SeccionesInfo.jsx — Sobre nosotros, información y contacto
import { Truck, CreditCard, PackageCheck, RefreshCw } from "lucide-react";
import { Corazon, Destello, Panuelo } from "../components/Kawaii";
import DatosContacto from "./DatosContacto";

export default function SeccionesInfo({ oculto, contactoRef }) {
  return (
    <div hidden={oculto} className="text-marino">
      <section className="mx-auto max-w-7xl px-4 py-12">
        <div className="grid overflow-hidden rounded-[30px] border-[3px] border-marino bg-white shadow-pk md:grid-cols-[1.5fr_1fr]">
          <div className="p-6 sm:p-10">
            <h2 className="flex items-center gap-3 text-2xl font-extrabold sm:text-3xl"><Panuelo />Sobre PochaccaShop</h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-slate-700">PochaccaShop nace de la trayectoria de POCHACCA2013, nuestra tienda MercadoLíder Gold con más de 10,000 ventas. Esa experiencia atendiendo clientes en México es la base de nuestro compromiso: variedad de productos útiles, calidad y atención en cada pedido.</p>
          </div>
          <div className="relative flex items-center justify-center border-t-[3px] border-marino bg-white p-4 md:border-l-[3px] md:border-t-0">
            <Destello size={24} color="#FFD43B" className="pocha-brillo absolute left-6 top-6" />
            <Corazon size={26} color="#EC4899" className="absolute right-7 top-10 rotate-12" />
            <img src="/mascota-saludando.webp" alt="" loading="lazy" width="600" height="600" className="h-56 w-56 object-contain" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4">
        <div className="costura grid gap-x-6 rounded-[30px] bg-marino px-6 py-6 text-white sm:grid-cols-2 sm:px-10 sm:py-9 lg:grid-cols-4">
          {[[Truck, "Información de envíos", "Envíos rápidos y rastreables a todo el país."],
            [CreditCard, "Información de pagos", "Múltiples métodos de pago 100% protegidos."],
            [PackageCheck, "Información de compra", "Respaldo de +10,000 ventas concretadas."],
            [RefreshCw, "Información de cambios", "Garantía y atención directa en cada pedido."]].map(([Icono, titulo, texto]) => (
            <div key={titulo} className="flex gap-3.5 py-4">
              <span className="grid h-12 w-12 shrink-0 -rotate-6 place-items-center rounded-2xl bg-dorado text-marino shadow-[3px_3px_0_#EC4899]">
                <Icono size={24} aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-lg font-extrabold leading-tight">{titulo}</h3>
                <p className="mt-1 text-sm text-celeste">{texto}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section ref={contactoRef} className="mx-auto max-w-7xl scroll-mt-48 px-4 py-12 sm:scroll-mt-36">
        <div className="relative overflow-hidden rounded-[30px] border-[3px] border-marino bg-rosa-suave px-5 py-10 text-center shadow-pk">
          <Corazon size={120} color="#EC4899" className="pointer-events-none absolute -bottom-8 -left-6 rotate-12" />
          <Destello size={70} color="#FFD43B" className="pointer-events-none absolute -right-3 -top-3" />
          <div className="relative">
            <h2 className="text-3xl font-extrabold sm:text-4xl">Contacto</h2>
            <p className="mx-auto mb-5 mt-1 max-w-md font-semibold">¿Dudas sobre un producto o tu pedido? Con gusto te atendemos.</p>
            <div className="inline-block rounded-2xl border-2 border-marino bg-white px-5 py-3">
              <DatosContacto />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
