// src/App.jsx
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Truck, CreditCard, PackageCheck, RefreshCw, CheckCircle2 } from "lucide-react";
import PromocionesSection from "./PromocionesSection";
import { AuthProvider, useAuth } from "./context/AuthContext";
import CuentaModal from "./components/CuentaModal";
import ConfiguracionPage from "./components/ConfiguracionPage";
import HeaderBar from "./components/HeaderBar";
import SelectorUbicacion from "./components/SelectorUbicacion";
import HeroCampanas from "./components/HeroCampanas";
import CategoriasGrid from "./components/CategoriasGrid";
import CatalogoSection from "./components/CatalogoSection";
import { Modal } from "./components/VistaRapidaModal";
import ProductoDetallePage from "./components/ProductoDetallePage";
import ListaRegalos from "./components/ListaRegalos";
import PromocionPage from "./components/PromocionPage";
import MasVendidosPage from "./components/MasVendidosPage";
import useRuta, { rutaCategoria, rutaProducto, alClicEnlace, rutaPromocion, RUTA_CONFIGURACION, RUTA_REGALOS, RUTA_CARRITO, RUTA_MAS_VENDIDOS, rutaMasVendidos } from "./hooks/useRuta";
import { AvisoPago } from "./components/CarritoResumen";
import useCheckout from "./hooks/useCheckout";
import useProductos, { cantidadEnCarrito, llaveCarrito } from "./hooks/useProductos";
import useListaRegalos from "./hooks/useListaRegalos";
import useCarritoEstado from "./hooks/useCarritoEstado";
import CarritoPage from "./components/CarritoPage";
import { ENVIO_GRATIS, CLAVE_CARRITO, CONTACTO, POLITICAS, leerCarrito } from "./config/tienda";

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
  const { user, perfil, cargando, getToken, cerrarSesion } = useAuth();
  const [busqueda, setBusqueda] = useState("");
  const [carrito, setCarrito] = useState(leerCarrito); // { llave: cantidad } · llave = producto_id o producto_id:variante_id
  const { productos, estado, errorVariantes, recargar } = useProductos();
  const { cantidadTotal: regalos } = useListaRegalos();
  const [toast, setToast] = useState("");
  const catalogo = useRef(null);
  const contacto = useRef(null);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const [politica, setPolitica] = useState(null);
  const [promo, setPromo] = useState(null);

  // Rutas internas: /, /categoria/:nombre, /producto/:id, /promocion/:slug, /mas-vendidos[/:categoria], /carrito, /lista-regalos y /cuenta/configuracion
  const { ruta, navegar, volver } = useRuta();
  const destino = useRef(null); // sección a la que hay que bajar después de cambiar de vista
  const ultimaCategoria = useRef("Todos"); // el catálogo oculto conserva su filtro mientras se ve un producto
  if (ruta.vista === "inicio" || ruta.vista === "categoria") ultimaCategoria.current = ruta.vista === "categoria" ? ruta.valor : "Todos";
  const categoria = ultimaCategoria.current;
  const producto = ruta.vista === "producto" ? productos.find((p) => String(p.id) === ruta.valor) : null;

  // Líneas, selección, guardados y totales (subtotal y envío solo cuentan lo marcado)
  const carritoEstado = useCarritoEstado({ carrito, setCarrito, productos });
  const { itemsSeleccionados, piezas, subtotal, total } = carritoEstado;

  // Comprar y opinar requieren cuenta. `trasEntrar` es lo que sigue al iniciar sesión desde el modal
  const trasEntrar = useRef(null);
  const pedirCuenta = (despues = () => {}) => { trasEntrar.current = despues; setCuentaAbierta(true); };
  const cerrarCuenta = () => { trasEntrar.current = null; setCuentaAbierta(false); };
  useEffect(() => {
    if (!user || !trasEntrar.current) return;
    const seguir = trasEntrar.current;
    cerrarCuenta();
    seguir();
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Formulario, pedido, aviso de Mercado Pago y envío a /api/crear-pedido o /api/crear-pago
  const checkout = useCheckout({ user, cargandoSesion: cargando, perfil, getToken, items: itemsSeleccionados, total, setCarrito, recargar, pedirCuenta });

  useEffect(() => {
    try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito)); } catch {}
  }, [carrito]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") { trasEntrar.current = null; setCuentaAbierta(false); setPolitica(null); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  useEffect(() => {
    document.body.style.overflow = cuentaAbierta || politica ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [cuentaAbierta, politica]);

  // `v` = variante elegida (solo la página de detalle la conoce). Un producto con variantes nunca se agrega
  // "a secas" desde tarjetas o vista rápida: se manda al detalle para que elija opción.
  const agregar = (p, n = 1, v = null) => {
    if (p.variantesSinConfirmar) return setToast(`No pudimos confirmar las opciones de ${p.nombre}. Reintenta en un momento.`);
    if (p.variantes?.length && !v) {
      setToast(`Elige una opción de ${p.nombre}`);
      return verProducto(p);
    }
    const nombre = v ? `${p.nombre} — ${v.nombre}` : p.nombre;
    const stock = v ? v.stock : p.stock;
    const disp = stock - cantidadEnCarrito(carrito, p, v);
    if (disp <= 0) return setToast(`No hay más existencias de ${nombre}`);
    const cantidad = Math.max(1, Math.min(Math.floor(n) || 1, disp));
    checkout.setPedidoCreado(null); // empieza una compra nueva: ya no se muestra la confirmación anterior
    const llave = llaveCarrito(p.id, v?.id);
    carritoEstado.marcar(llave); // lo que se vuelve a agregar queda seleccionado
    setCarrito((c) => {
      const actual = cantidadEnCarrito(c, p, v);
      return { ...c, [llave]: Math.min(stock, actual + cantidad) };
    });
    setToast(cantidad < n ? `Solo quedaban ${cantidad}: se agregaron ${cantidad} de ${nombre}` : `Agregado: ${nombre}`);
  };
  // Primero se agrega (el carrito local sobrevive a la redirección de Google) y luego se abre el carrito
  const comprarAhora = (p, n, v = null) => {
    if (p.variantesSinConfirmar) return agregar(p, n, v); // solo avisa
    if (p.variantes?.length && !v) return agregar(p, n, v); // pide elegir opción en lugar de abrir el carrito
    if (n > 0) agregar(p, n, v);
    carritoEstado.marcar(llaveCarrito(p.id, v?.id)); // "Comprar ahora" siempre incluye esa línea
    if (user) irCarrito(); else pedirCuenta(irCarrito);
  };
  const pasarAlCarrito = (lineas, { abrirCarrito } = {}) => {
    lineas.forEach((l) => agregar(l.producto, l.cantidad, l.variante));
    if (abrirCarrito) irCarrito();
  };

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
  const abrirCampana = (slug) => irA(rutaPromocion(slug));
  // Al buscar se quita el filtro de categoría/promo y se muestra el catálogo completo
  const cambiarBusqueda = (v) => {
    setBusqueda(v);
    if (!v.trim()) return;
    setPromo(null);
    if (!busqueda.trim() || ruta.vista !== "inicio") irCatalogo();
  };
  const buscar = () => { if (busqueda.trim()) setPromo(null); irCatalogo(); };
  const limpiarFiltros = () => { setBusqueda(""); setPromo(null); if (categoria !== "Todos") irCatalogo(); };
  const irInicio = () => irA("/");
  const enPromocion = ruta.vista === "promocion";
  const enConfiguracion = ruta.vista === "configuracion";
  const enCarrito = ruta.vista === "carrito";
  const irCarrito = () => irA(RUTA_CARRITO);
  const irContacto = () => (enConfiguracion || enCarrito ? irA("/", contacto) : bajarA(contacto));
  const irConfiguracion = () => irA(RUTA_CONFIGURACION);
  const enRegalos = ruta.vista === "regalos";
  const irRegalos = () => irA(RUTA_REGALOS);
  const salir = async () => { await cerrarSesion(); if (enConfiguracion) irInicio(); };
  const enMasVendidos = ruta.vista === "mas-vendidos";
  const irMasVendidos = () => irA(RUTA_MAS_VENDIDOS);

  // Pestaña activa del menú: depende de la vista y, al desplazarse, de la sección que se está viendo
  const [seccion, setSeccion] = useState(""); // "", "catalogo" o "contacto"
  useEffect(() => {
    const medir = () => {
      // Una sección oculta (hidden) no tiene cajas y no cuenta
      const arriba = (ref) => (ref.current?.getClientRects().length ? ref.current.getBoundingClientRect().top : Infinity);
      const alto = window.innerHeight;
      if (window.scrollY > 0 && arriba(contacto) < alto * 0.7) setSeccion("contacto");
      else if (arriba(catalogo) < Math.max(220, alto * 0.4)) setSeccion("catalogo");
      else setSeccion("");
    };
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => { window.removeEventListener("scroll", medir); window.removeEventListener("resize", medir); };
  }, [ruta, estado]);
  const enContacto = seccion === "contacto";
  const enProductos = !enContacto && (["categoria", "producto", "promocion"].includes(ruta.vista) || (ruta.vista === "inicio" && seccion === "catalogo"));
  const menu = [
    ["Inicio", irInicio, ruta.vista === "inicio" && !seccion],
    ["Productos", irCatalogo, enProductos],
    ["Más vendidos", irMasVendidos, !enContacto && enMasVendidos],
    [regalos ? `Regalos (${regalos})` : "Regalos", irRegalos, !enContacto && enRegalos],
    ["Contacto", irContacto, enContacto],
  ];

  return (
    <div className="min-h-screen text-slate-900" style={{ background: "#F3F6FB", fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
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
        onCarrito={irCarrito}
        onInicio={irInicio}
        menu={menu}
        ubicacion={<SelectorUbicacion checkout={checkout} usuarioId={user?.id} vista={ruta.vista} onEntrar={() => pedirCuenta()} />}
      />

      {checkout.avisoPago && <AvisoPago aviso={checkout.avisoPago} cerrar={() => checkout.setAvisoPago(null)} />}

      {/* El carrito tiene su propia pantalla de error */}
      {errorVariantes && !enCarrito && !enConfiguracion && (
        <div role="alert" className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">
          <p>No pudimos cargar las opciones de los productos (color, modelo, talla). Puedes ver el catálogo, pero para comprar hay que reintentar.</p>
          <button type="button" onClick={recargar} disabled={estado === "cargando"} className="rounded-full bg-slate-900 px-4 py-2 font-bold text-white disabled:opacity-50">
            {estado === "cargando" ? "Reintentando…" : "Reintentar"}
          </button>
        </div>
      )}

      <div hidden={ruta.vista !== "inicio"}>
        <HeroCampanas productos={productos} onElegir={elegirCategoria} onVer={irCatalogo} envioGratis={ENVIO_GRATIS} />
        <PromocionesSection productos={productos} activa={promo} onElegir={elegirPromo} onAbrirCampana={abrirCampana} subtotal={subtotal} envioGratis={ENVIO_GRATIS} />
        <CategoriasGrid productos={productos} onElegir={elegirCategoria} />
      </div>

      {ruta.vista === "categoria" && (
        <nav aria-label="Ruta de navegación" className="mx-auto flex max-w-7xl items-center gap-2 px-4 pt-4 text-sm text-slate-500">
          <a href="/" onClick={(e) => alClicEnlace(e, irInicio)} className="font-bold text-blue-800 hover:underline">Inicio</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{ruta.valor}</span>
        </nav>
      )}

      {/* Se oculta (no se desmonta) para que "Atrás" regrese al mismo punto */}
      <div hidden={ruta.vista === "producto" || enPromocion || enConfiguracion || enRegalos || enCarrito || enMasVendidos}>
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

      {enPromocion && (
        <PromocionPage
          key={ruta.valor}
          slug={ruta.valor}
          productos={productos}
          estado={estado}
          carrito={carrito}
          onVolver={volver}
          onInicio={irInicio}
          onIrCatalogo={irCatalogo}
          onReintentar={recargar}
          onVista={verProducto}
          onAgregar={agregar}
        />
      )}

      {enMasVendidos && (
        <MasVendidosPage
          productos={productos}
          estado={estado}
          categoria={ruta.valor}
          onElegirCategoria={(c) => irA(rutaMasVendidos(c))}
          onVerProducto={verProducto}
          onInicio={irInicio}
          onReintentar={recargar}
        />
      )}

      {enConfiguracion && (
        <ConfiguracionPage onVolver={volver} onInicio={irInicio} onEntrar={() => pedirCuenta()} onCerrarSesion={salir} />
      )}

      {enCarrito && (
        <CarritoPage
          carrito={carritoEstado}
          estado={estado}
          sinCatalogo={productos.length === 0}
          checkout={checkout}
          onVerProducto={(p) => { verProducto(p); window.scrollTo(0, 0); }}
          onIrCatalogo={irCatalogo}
          onIrRegalos={irRegalos}
          onReintentar={recargar}
          avisar={setToast}
        />
      )}

      {enRegalos && (
        <ListaRegalos
          productos={productos}
          estado={estado}
          carrito={carrito}
          onPasarAlCarrito={pasarAlCarrito}
          onVerProducto={verProducto}
          onIrCatalogo={irCatalogo}
          onReintentar={recargar}
        />
      )}

      {/* Secciones informativas: ocultas en Configuración y Carrito */}
      <div hidden={enConfiguracion || enCarrito}>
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