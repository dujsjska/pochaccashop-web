// src/App.jsx
import { useState, useEffect, useLayoutEffect, useRef, lazy } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import HeaderBar from "./components/HeaderBar";
import SelectorUbicacion from "./components/SelectorUbicacion";
import CatalogoSection from "./components/CatalogoSection";
import useRuta, { rutaCategoria, rutaProducto, rutaPromocion, RUTA_CONFIGURACION, RUTA_REGALOS, RUTA_CARRITO, RUTA_MAS_VENDIDOS, rutaMasVendidos } from "./hooks/useRuta";
import { AvisoPago } from "./components/CarritoResumen";
import useCheckout from "./hooks/useCheckout";
import useProductos, { cantidadEnCarrito, llaveCarrito } from "./hooks/useProductos";
import useListaRegalos, { useSincronizarLista } from "./hooks/useListaRegalos";
import useCarritoEstado from "./hooks/useCarritoEstado";
import { CLAVE_CARRITO, leerCarrito } from "./config/tienda";
import BarraAnuncio from "./tienda/BarraAnuncio";
import AvisoVariantes from "./tienda/AvisoVariantes";
import InicioVista from "./tienda/InicioVista";
import MigasCategoria from "./tienda/MigasCategoria";
import SeccionesInfo from "./tienda/SeccionesInfo";
import PiePagina from "./tienda/PiePagina";
import ModalPolitica from "./tienda/ModalPolitica";
import Toast from "./tienda/Toast";
import useMenuPrincipal from "./tienda/useMenuPrincipal";
import CargaSegura from "./components/CargaSegura";

// Vistas que se descargan solo al abrirlas
const CuentaModal = lazy(() => import("./components/CuentaModal"));
const ConfiguracionPage = lazy(() => import("./components/ConfiguracionPage"));
const ProductoDetallePage = lazy(() => import("./components/ProductoDetallePage"));
const CarritoPage = lazy(() => import("./components/CarritoPage"));
const ListaRegalos = lazy(() => import("./components/ListaRegalos"));
const PromocionPage = lazy(() => import("./components/PromocionPage"));
const MasVendidosPage = lazy(() => import("./components/MasVendidosPage"));

function Tienda() {
  const { user, perfil, cargando, getToken, cerrarSesion } = useAuth();
  const [busqueda, setBusqueda] = useState("");
  const [carrito, setCarrito] = useState(leerCarrito); // { llave: cantidad } · llave = producto_id o producto_id:variante_id
  const { productos, estado, errorVariantes, recargar } = useProductos();
  const { cantidadTotal: regalos } = useListaRegalos();
  useSincronizarLista(user?.id, cargando);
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
  // Desde una lista compartida el path es el mismo: hay que navegar para quitar el ?c=
  const irRegalos = () => (enRegalos && ruta.valor ? navegar(RUTA_REGALOS) : irA(RUTA_REGALOS));
  const salir = async () => { await cerrarSesion(); if (enConfiguracion) irInicio(); };
  const enMasVendidos = ruta.vista === "mas-vendidos";
  const irMasVendidos = () => irA(RUTA_MAS_VENDIDOS);

  const menu = useMenuPrincipal({ ruta, estado, catalogo, contacto, regalos, irInicio, irCatalogo, irMasVendidos, irRegalos, irContacto });

  return (
    <div className="min-h-screen text-slate-900" style={{ background: "#F5F7FC", fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');`}</style>


      <BarraAnuncio />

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
      {errorVariantes && !enCarrito && !enConfiguracion && <AvisoVariantes estado={estado} recargar={recargar} />}

      <InicioVista
        oculto={ruta.vista !== "inicio"}
        productos={productos}
        estado={estado}
        promo={promo}
        subtotal={subtotal}
        onElegirCategoria={elegirCategoria}
        onVerCatalogo={irCatalogo}
        onElegirPromo={elegirPromo}
        onAbrirCampana={abrirCampana}
      />

      {ruta.vista === "categoria" && <MigasCategoria categoria={ruta.valor} onInicio={irInicio} />}

      {/* Se oculta (no se desmonta) para que "Atrás" regrese al mismo punto */}
      <div hidden={ruta.vista === "producto" || enPromocion || enConfiguracion || enRegalos || enCarrito || enMasVendidos}>
        <CatalogoSection
          productos={productos}
          estado={estado}
          carrito={carrito}
          categoria={categoria}
          onCategoria={verCategoria}
          sinFiltro={ruta.vista === "inicio"}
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

      {/* key: al cambiar de vista se olvida un error de carga anterior */}
      <CargaSegura key={ruta.vista} espera={["inicio", "categoria"].includes(ruta.vista) ? null : undefined}>
      {ruta.vista === "producto" && (
        <ProductoDetallePage
          key={ruta.valor}
          p={producto}
          sinCatalogo={productos.length === 0}
          estadoCatalogo={estado}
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
          compartida={ruta.valor}
          onVerMiLista={irRegalos}
          onEntrar={() => pedirCuenta()}
          productos={productos}
          estado={estado}
          carrito={carrito}
          onPasarAlCarrito={pasarAlCarrito}
          onVerProducto={verProducto}
          onIrCatalogo={irCatalogo}
          onReintentar={recargar}
        />
      )}

      </CargaSegura>

      {/* Secciones informativas: ocultas en Configuración y Carrito */}
      <SeccionesInfo oculto={enConfiguracion || enCarrito} contactoRef={contacto} />

      <PiePagina menu={menu} onPolitica={setPolitica} />

      {cuentaAbierta && <CargaSegura espera={null}><CuentaModal cerrar={cerrarCuenta} /></CargaSegura>}
      {politica && <ModalPolitica politica={politica} cerrar={() => setPolitica(null)} />}

      <Toast toast={toast} />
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
