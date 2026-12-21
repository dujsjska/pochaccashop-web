import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Truck, CreditCard, PackageCheck, RefreshCw, CheckCircle2 } from "lucide-react";
import PromocionesSection from "./PromocionesSection";
import { AuthProvider, useAuth } from "./context/AuthContext";
import CuentaModal from "./components/CuentaModal";
import ConfiguracionPage from "./components/ConfiguracionPage";
import HeaderBar from "./components/HeaderBar";
import HeroCampanas from "./components/HeroCampanas";
import CategoriasGrid from "./components/CategoriasGrid";
import CatalogoSection from "./components/CatalogoSection";
import { Modal } from "./components/VistaRapidaModal";
import ProductoDetallePage from "./components/ProductoDetallePage";
import useRuta, { rutaCategoria, rutaProducto, alClicEnlace, RUTA_CONFIGURACION } from "./hooks/useRuta";
import CarritoDrawer, { AvisoPago, useCheckout } from "./components/CarritoDrawer";
import useProductos, { claveCarrito, parsearClaveCarrito, resolverObjetivoStock } from "./hooks/useProductos";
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
  const { user, perfil, getToken, cerrarSesion } = useAuth();
  const [busqueda, setBusqueda] = useState("");
  const [carrito, setCarrito] = useState(leerCarrito);
  const { productos, estado, recargar } = useProductos();
  const [abierto, setAbierto] = useState(false);
  const [toast, setToast] = useState("");
  const catalogo = useRef(null);
  const contacto = useRef(null);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const [politica, setPolitica] = useState(null);
  const [promo, setPromo] = useState(null);

  const { ruta, navegar, volver } = useRuta();
  const destino = useRef(null);
  const ultimaCategoria = useRef("Todos");
  if (ruta.vista === "inicio" || ruta.vista === "categoria") ultimaCategoria.current = ruta.vista === "categoria" ? ruta.valor : "Todos";
  const categoria = ultimaCategoria.current;
  const producto = ruta.vista === "producto" ? productos.find((p) => String(p.id) === ruta.valor) : null;

  const items = Object.entries(carrito || {}).flatMap(([clave, rawCant]) => {
    const { productoId, varianteId } = parsearClaveCarrito(clave);
    const p = productos.find((prod) => String(prod.id) === String(productoId));
    if (!p) return [];
    const { variante, stock, precio, clave: claveCanon } = resolverObjetivoStock(p, varianteId);
    if (varianteId && !variante) return [];
    const cantidad = Math.min(stock, Math.max(0, Math.floor(Number(rawCant) || 0)));
    if (cantidad <= 0) return [];
    const imagen = variante?.imagen_url || p.imagen;
    return [{
      ...p,
      clave: claveCanon,
      precio,
      stock,
      imagen,
      foto: imagen,
      variante_id: variante?.id ?? null,
      variante_nombre: variante?.nombre ?? null,
      cantidad,
    }];
  });

  const piezas = items.reduce((s, p) => s + p.cantidad, 0);
  const subtotal = items.reduce((s, p) => s + p.precio * p.cantidad, 0);
  const envio = subtotal === 0 || subtotal >= ENVIO_GRATIS ? 0 : COSTO_ENVIO;
  const total = subtotal + envio;

  const trasEntrar = useRef(null);
  const pedirCuenta = (despues = () => {}) => { trasEntrar.current = despues; setCuentaAbierta(true); };
  const cerrarCuenta = () => { trasEntrar.current = null; setCuentaAbierta(false); };
  useEffect(() => {
    if (!user || !trasEntrar.current) return;
    const seguir = trasEntrar.current;
    cerrarCuenta();
    seguir();
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkout = useCheckout({ user, perfil, getToken, items, setCarrito, recargar, pedirCuenta });

  useEffect(() => {
    try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito)); } catch {}
  }, [carrito]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") { setAbierto(false); trasEntrar.current = null; setCuentaAbierta(false); setPolitica(null); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  useEffect(() => {
    document.body.style.overflow = abierto || cuentaAbierta || politica ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [abierto, cuentaAbierta, politica]);

  const agregar = (p, n = 1) => {
    const varianteId = p.variante_id ?? null;
    const { variante, stock, precio, clave } = resolverObjetivoStock(p, varianteId);
    const stockEfectivo = variante ? stock : Math.min(p.stock, stock);
    const precioEfectivo = variante ? precio : (p.precio ?? precio);
    const nombreVariante = variante?.nombre ?? p.variante_nombre ?? null;
    const etiqueta = nombreVariante ? `${p.nombre} (${nombreVariante})` : p.nombre;

    const actual = Math.max(0, Math.floor(Number(carrito?.[clave]) || 0));
    const disp = stockEfectivo - actual;
    if (disp <= 0) return setToast(`No hay más existencias de ${etiqueta}`);
    const cantidad = Math.max(1, Math.min(Math.floor(n) || 1, disp));

    checkout.setPedidoCreado(null);
    setCarrito((c) => {
      const prev = Math.max(0, Math.floor(Number(c?.[clave]) || 0));
      return { ...c, [clave]: Math.min(stockEfectivo, prev + cantidad) };
    });
    setToast(cantidad < n ? `Solo quedaban ${cantidad}: se agregaron ${cantidad} de ${etiqueta}` : `Agregado: ${etiqueta}`);
    return { ...p, clave, precio: precioEfectivo, stock: stockEfectivo, variante_id: varianteId, variante_nombre: nombreVariante };
  };

  const comprarAhora = (p, n) => {
    if (n > 0) agregar(p, n);
    const abrir = () => setAbierto(true);
    if (user) abrir(); else pedirCuenta(abrir);
  };

  const quitar = (clave) => setCarrito((c) => { const copia = { ...c }; delete copia[clave]; return copia; });

  const bajarA = (ref) => ref.current?.scrollIntoView({ behavior: "smooth" });
  const irA = (url, ref = null) => {
    if (url === window.location.pathname) return ref ? bajarA(ref) : window.scrollTo({ top: 0, behavior: "smooth" });
    destino.current = ref;
    navegar(url);
  };
  useLayoutEffect(() => {
    if (destino.current) { bajarA(destino.current); destino.current = null; }
    else if (ruta.y !== undefined) window.scrollTo({ top: ruta.y, behavior: "instant" });
  }, [ruta]);

  const irCatalogo = () => irA("/", catalogo);
  const verCategoria = (c) => irA(rutaCategoria(c), catalogo);
  const elegirCategoria = (c) => { setBusqueda(""); setPromo(null); verCategoria(c); };
  const verProducto = (p) => irA(rutaProducto(p.id));
  const elegirPromo = (id) => {
    setBusqueda("");
    setPromo(promo === id ? null : id);
    if (promo !== id) irCatalogo();
  };
  const cambiarBusqueda = (v) => {
    setBusqueda(v);
    if (!v.trim()) return;
    setPromo(null);
    if (!busqueda.trim() || ruta.vista !== "inicio") irCatalogo();
  };
  const buscar = () => { if (busqueda.trim()) setPromo(null); irCatalogo(); };
  const limpiarFiltros = () => { setBusqueda(""); setPromo(null); if (categoria !== "Todos") irCatalogo(); };
  const irInicio = () => irA("/");
  const enConfiguracion = ruta.vista === "configuracion";
  const irContacto = () => (enConfiguracion ? irA("/", contacto) : bajarA(contacto));
  const irConfiguracion = () => irA(RUTA_CONFIGURACION);
  const salir = async () => { await cerrarSesion(); if (enConfiguracion) irInicio(); };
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
        onCuenta={() => pedirCuenta()}
        onConfiguracion={irConfiguracion}
        onCerrarSesion={salir}
        onCarrito={() => setAbierto(true)}
        onInicio={irInicio}
        menu={menu}
      />

      {checkout.avisoPago && <AvisoPago aviso={checkout.avisoPago} cerrar={() => checkout.setAvisoPago(null)} />}

      <div hidden={ruta.vista !== "inicio"}>
        <HeroCampanas productos={productos} onElegir={elegirCategoria} onVer={irCatalogo} envioGratis={ENVIO_GRATIS} />
        <PromocionesSection productos={productos} activa={promo} onElegir={elegirPromo} subtotal={subtotal} envioGratis={ENVIO_GRATIS} />
        <CategoriasGrid productos={productos} onElegir={elegirCategoria} />
      </div>

      {ruta.vista === "categoria" && (
        <nav aria-label="Ruta de navegación" className="mx-auto flex max-w-7xl items-center gap-2 px-4 pt-4 text-sm text-slate-500">
          <a href="/" onClick={(e) => alClicEnlace(e, irInicio)} className="font-bold text-blue-800 hover:underline">Inicio</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{ruta.valor}</span>
        </nav>
      )}

      <div hidden={ruta.vista === "producto" || enConfiguracion}>
        <CatalogoSection
          productos={productos}
          estado={estado}
          carrito={carrito}
          categoria={categoria}
          onCategoria={verCategoria}
          promo={ruta.vista === "categoria" ? null : promo}
          onQuitarPromo={() => setPromo(null)}
          busqueda={busqueda}
          onLimpiar={limpiarFiltros}
          onReintentar={recargar}
          onVista={verProducto}
          onAgregar={agregar}
          catalogoRef={catalogo}
        />
      </div>

      {ruta.vista === "producto" && (
        <ProductoDetallePage
          key={ruta.valor}
          p={producto}
          sinCatalogo={productos.length === 0}
          carrito={carrito}
          agregar={agregar}
          onVolver={volver}
          onInicio={irInicio}
          onCategoria={elegirCategoria}
          onReintentar={recargar}
          onComprar={comprarAhora}
          onCuenta={() => pedirCuenta()}
          productos={productos}
          onVerProducto={(prod) => { verProducto(prod); window.scrollTo(0, 0); }}
          onTodos={irCatalogo}
        />
      )}

      {enConfiguracion && (
        <ConfiguracionPage onVolver={volver} onInicio={irInicio} onEntrar={() => pedirCuenta()} onCerrarSesion={salir} />
      )}

      <div hidden={enConfiguracion}>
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
      </div>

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

      {cuentaAbierta && <CuentaModal cerrar={cerrarCuenta} />}
      {politica && (
        <Modal cerrar={() => setPolitica(null)}>
          <div className="p-8">
            <h3 className="mb-3 text-xl font-extrabold">{politica}</h3>
            <p className="text-slate-600">{POLITICAS[politica]}</p>
          </div>
        </Modal>
      )}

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
