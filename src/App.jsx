import { useState, useEffect, useRef } from "react";
import { Truck, CreditCard, PackageCheck, RefreshCw, CheckCircle2 } from "lucide-react";
import PromocionesSection from "./PromocionesSection";
import { AuthProvider, useAuth } from "./context/AuthContext";
import CuentaModal from "./components/CuentaModal";
import HeaderBar from "./components/HeaderBar";
import CategoriasGrid from "./components/CategoriasGrid";
import CatalogoSection from "./components/CatalogoSection";
import VistaRapida, { Modal } from "./components/VistaRapidaModal";
import CarritoDrawer, { AvisoPago, useCheckout } from "./components/CarritoDrawer";
import useProductos, { cantidadEnCarrito } from "./hooks/useProductos";
import { ENVIO_GRATIS, COSTO_ENVIO, CLAVE_CARRITO, CONTACTO, POLITICAS, mxn, leerCarrito, btn } from "./config/tienda";

function DatosContacto() {
  const enlaces = [
    CONTACTO.whatsapp && ["WhatsApp", `https://wa.me/${CONTACTO.whatsapp}`],
    CONTACTO.correo && [CONTACTO.correo, `mailto:${CONTACTO.correo}`],
    CONTACTO.mercadoLibre && ["Tienda en Mercado Libre", CONTACTO.mercadoLibre],
  ].filter(Boolean);
  if (!enlaces.length) return <p>Encuéntranos en Mercado Libre como <b>POCHACCA2013</b>.</p>;
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {enlaces.map(([texto, url]) => <a key={url} href={url} target="_blank" rel="noreferrer" className="font-semibold underline">{texto}</a>)}
    </div>
  );
}

function Tienda() {
  const { user, perfil, getToken } = useAuth();
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("Todos");
  const [carrito, setCarrito] = useState(leerCarrito); // { idProducto: cantidad }
  const { productos, estado, recargar } = useProductos();
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState(null);
  const [toast, setToast] = useState("");
  const catalogo = useRef(null);
  const contacto = useRef(null);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const [politica, setPolitica] = useState(null);
  const [promo, setPromo] = useState(null);

  const items = productos.filter((p) => cantidadEnCarrito(carrito, p) > 0).map((p) => ({ ...p, cantidad: cantidadEnCarrito(carrito, p) }));
  const piezas = items.reduce((s, p) => s + p.cantidad, 0);
  const subtotal = items.reduce((s, p) => s + p.precio * p.cantidad, 0);
  const envio = subtotal === 0 || subtotal >= ENVIO_GRATIS ? 0 : COSTO_ENVIO;
  const total = subtotal + envio;

  // Formulario, pedido, aviso de Mercado Pago y envío a /api/crear-pedido o /api/crear-pago
  const checkout = useCheckout({ user, perfil, getToken, items, setCarrito, recargar });

  useEffect(() => {
    try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito)); } catch {}
  }, [carrito]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") { setVista(null); setAbierto(false); setCuentaAbierta(false); setPolitica(null); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  useEffect(() => {
    document.body.style.overflow = abierto || vista || cuentaAbierta || politica ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [abierto, vista, cuentaAbierta, politica]);

  const agregar = (p, n = 1) => {
    const disp = p.stock - cantidadEnCarrito(carrito, p);
    if (disp <= 0) return setToast(`No hay más existencias de ${p.nombre}`);
    const cantidad = Math.max(1, Math.min(Math.floor(n) || 1, disp));
    checkout.setPedidoCreado(null); // empieza una compra nueva: ya no se muestra la confirmación anterior
    setCarrito((c) => {
      const actual = cantidadEnCarrito(c, p);
      return { ...c, [p.id]: Math.min(p.stock, actual + cantidad) };
    });
    setToast(cantidad < n ? `Solo quedaban ${cantidad}: se agregaron ${cantidad} de ${p.nombre}` : `Agregado: ${p.nombre}`);
  };
  const quitar = (id) => setCarrito((c) => { const copia = { ...c }; delete copia[id]; return copia; });

  const irCatalogo = () => catalogo.current?.scrollIntoView({ behavior: "smooth" });
  const elegirCategoria = (c) => { setBusqueda(""); setCategoria(c); irCatalogo(); };
  const elegirPromo = (id) => {
    setBusqueda(""); setCategoria("Todos");
    setPromo(promo === id ? null : id);
    if (promo !== id) irCatalogo();
  };
  // Al buscar se quita el filtro de categoría/promo (si no, los resultados quedan vacíos en silencio)
  // y se baja al catálogo la primera vez que se empieza a escribir.
  const cambiarBusqueda = (v) => {
    if (v.trim()) { setCategoria("Todos"); setPromo(null); }
    if (!busqueda.trim() && v.trim()) irCatalogo();
    setBusqueda(v);
  };
  const buscar = () => { if (busqueda.trim()) { setCategoria("Todos"); setPromo(null); } irCatalogo(); };
  const limpiarFiltros = () => { setBusqueda(""); setCategoria("Todos"); setPromo(null); };
  const irInicio = () => window.scrollTo({ top: 0, behavior: "smooth" });
  const irContacto = () => contacto.current?.scrollIntoView({ behavior: "smooth" });
  const menu = [["Inicio", irInicio], ["Productos", irCatalogo], ["Contacto", irContacto]];

  return (
    <div className="min-h-screen text-slate-900" style={{ background: "#F8FAFC", fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');`}</style>

      <div className="bg-slate-900 px-3 py-2 text-center text-xs font-medium text-white">
        Envíos a todo México • <span className="text-amber-300">+10,000 ventas nos respaldan</span> • Compra 100% segura
      </div>

      <HeaderBar
        user={user}
        perfil={perfil}
        piezas={piezas}
        busqueda={busqueda}
        setBusqueda={cambiarBusqueda}
        onBuscar={buscar}
        onCuenta={() => setCuentaAbierta(true)}
        onCarrito={() => setAbierto(true)}
        onInicio={irInicio}
        menu={menu}
      />

      {checkout.avisoPago && <AvisoPago aviso={checkout.avisoPago} cerrar={() => checkout.setAvisoPago(null)} />}

      <section className="mx-auto max-w-7xl px-4 pt-4">
        <div className="flex flex-col justify-between gap-4 rounded-2xl bg-blue-800 p-5 text-white md:flex-row md:items-center md:px-8">
          <div>
            <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-slate-900">MercadoLíder Gold • +10,000 ventas</span>
            <h1 className="mt-2 text-2xl font-extrabold md:text-4xl">PochaccaShop: todo lo útil en un lugar</h1>
            <p className="mt-1 text-sm text-blue-100">Con la trayectoria de POCHACCA2013, MercadoLíder Gold.</p>
          </div>
          <div className="flex flex-col gap-2 md:items-end">
            <button onClick={irCatalogo} className={btn}>Ver productos</button>
            <p className="flex items-center gap-2 text-xs text-blue-100"><Truck size={16} />Envío gratis desde {mxn(ENVIO_GRATIS)}</p>
          </div>
        </div>
      </section>

      <PromocionesSection productos={productos} activa={promo} onElegir={elegirPromo} subtotal={subtotal} envioGratis={ENVIO_GRATIS} />

      <CategoriasGrid productos={productos} onElegir={elegirCategoria} />

      <CatalogoSection
        productos={productos}
        estado={estado}
        carrito={carrito}
        categoria={categoria}
        onCategoria={setCategoria}
        promo={promo}
        onQuitarPromo={() => setPromo(null)}
        busqueda={busqueda}
        onLimpiar={limpiarFiltros}
        onReintentar={recargar}
        onVista={setVista}
        onAgregar={agregar}
        catalogoRef={catalogo}
      />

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

      <section ref={contacto} className="scroll-mt-44 px-4 py-10 text-center sm:scroll-mt-32">
        <h2 className="mb-2 text-2xl font-extrabold">Contacto</h2>
        <p className="mb-3 text-slate-600">¿Dudas sobre un producto o tu pedido? Con gusto te atendemos.</p>
        <DatosContacto />
      </section>

      <footer className="bg-slate-900 text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm md:grid-cols-4">
          <div>
            <p className="text-xl font-extrabold text-white">Pochacca<span className="text-amber-400">Shop</span></p>
            <p className="mt-2">Tienda multidepartamento respaldada por POCHACCA2013.</p>
          </div>
          <div>
            <h3 className="mb-2 font-bold text-white">Enlaces</h3>
            {menu.map(([t, accion]) => <button key={t} onClick={accion} className="block py-1 hover:text-amber-400">{t}</button>)}
          </div>
          <div>
            <h3 className="mb-2 font-bold text-white">Políticas</h3>
            {Object.keys(POLITICAS).map((t) => <button key={t} onClick={() => setPolitica(t)} className="block py-1 text-left hover:text-amber-400">{t}</button>)}
          </div>
          <div className="text-left">
            <h3 className="mb-2 font-bold text-white">Medios de contacto</h3>
            <DatosContacto />
          </div>
        </div>
        <p className="border-t border-slate-700 py-4 text-center text-xs">© {new Date().getFullYear()} PochaccaShop. Todos los derechos reservados.</p>
      </footer>

      <CarritoDrawer
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        items={items}
        piezas={piezas}
        subtotal={subtotal}
        envio={envio}
        total={total}
        checkout={checkout}
        setCarrito={setCarrito}
        quitar={quitar}
        irCatalogo={irCatalogo}
        avisar={setToast}
      />

      {cuentaAbierta && <CuentaModal cerrar={() => setCuentaAbierta(false)} />}
      {politica && (
        <Modal cerrar={() => setPolitica(null)}>
          <div className="p-8">
            <h3 className="mb-3 text-xl font-extrabold">{politica}</h3>
            <p className="text-slate-600">{POLITICAS[politica]}</p>
          </div>
        </Modal>
      )}
      {vista && <VistaRapida key={vista.id} p={vista} enCarrito={cantidadEnCarrito(carrito, vista)} agregar={agregar} cerrar={() => setVista(null)} />}

      <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 right-4 z-50 flex justify-center">
        {toast && <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"><CheckCircle2 size={18} className="text-amber-400" />{toast}</div>}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Tienda />
    </AuthProvider>
  );
}
