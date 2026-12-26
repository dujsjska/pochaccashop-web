// src/tienda/SeccionesInfo.jsx — Sobre nosotros, información y contacto
import { Truck, CreditCard, PackageCheck, RefreshCw } from "lucide-react";
import DatosContacto from "./DatosContacto";

export default function SeccionesInfo({ oculto, contactoRef }) {
  return (
    <div hidden={oculto}>
      <section className="mx-auto max-w-3xl px-4 py-12 text-center">
        <h2 className="text-2xl font-extrabold">Sobre PochaccaShop</h2>
        <p className="mt-3 leading-relaxed text-slate-600">PochaccaShop nace de la trayectoria de POCHACCA2013, nuestra tienda MercadoLíder Gold con más de 10,000 ventas. Esa experiencia atendiendo clientes en México es la base de nuestro compromiso: variedad de productos útiles, calidad y atención en cada pedido.</p>
      </section>

      <section className="bg-lime-100">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-center sm:grid-cols-2 lg:grid-cols-4">
          {[[Truck, "Información de envíos", "Envíos rápidos y rastreables a todo el país."],
            [CreditCard, "Información de pagos", "Múltiples métodos de pago 100% protegidos."],
            [PackageCheck, "Información de compra", "Respaldo de +10,000 ventas concretadas."],
            [RefreshCw, "Información de cambios", "Garantía y atención directa en cada pedido."]].map(([Icono, titulo, texto]) => (
            <div key={titulo}>
              <Icono size={32} className="mx-auto text-blue-800" />
              <h3 className="mt-2 font-extrabold">{titulo}</h3>
              <p className="text-sm text-slate-700">{texto}</p>
            </div>
          ))}
        </div>
      </section>

      <section ref={contactoRef} className="scroll-mt-44 px-4 py-10 text-center sm:scroll-mt-32">
        <h2 className="mb-2 text-2xl font-extrabold">Contacto</h2>
        <p className="mb-3 text-slate-600">¿Dudas sobre un producto o tu pedido? Con gusto te atendemos.</p>
        <DatosContacto />
      </section>
    </div>
  );
}
