// src/context/AuthContext.jsx
// Sesión de clientes con Supabase Auth + perfil (public.perfiles).
// Las compras como invitado siguen funcionando: si no hay sesión, user === null.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

const AuthContext = createContext(null);

const CAMPOS_PERFIL = "id, nombre, telefono, direccion";

export const RUTA_RESTABLECER = "/restablecer-password";
const CLAVE_RECUPERACION = "pochacca:recuperacion"; // id del usuario que entró con un enlace de recuperación

// Se lee al cargar, antes de que Supabase limpie el hash de la URL
const hashInicial = new URLSearchParams(window.location.hash.slice(1));
const llegoPorRecuperacion = hashInicial.get("type") === "recovery";
const enlaceInvalido = Boolean(hashInicial.get("error_code") || hashInicial.get("error"));

const leerRecuperacion = () => { try { return sessionStorage.getItem(CLAVE_RECUPERACION); } catch { return null; } };
const guardarRecuperacion = (id) => {
  try {
    if (id) sessionStorage.setItem(CLAVE_RECUPERACION, id);
    else sessionStorage.removeItem(CLAVE_RECUPERACION);
  } catch {}
};

// Traduce los errores más comunes de Supabase Auth a español
const MENSAJES = [
  [/same_password|should be different/i, "La nueva contraseña debe ser distinta de la actual."],
  [/session.*(missing|not found|expired)|session_not_found/i, "Tu sesión expiró. Vuelve a intentarlo."],
  [/invalid login credentials/i, "Correo o contraseña incorrectos."],
  [/email not confirmed/i, "Aún no confirmas tu correo. Revisa tu bandeja de entrada (y la carpeta de spam)."],
  [/already registered|already been registered|user_already_exists/i, "Ya existe una cuenta con ese correo. Inicia sesión."],
  [/password should be at least/i, "La contraseña es demasiado corta."],
  [/weak|pwned|easy to guess/i, "Esa contraseña es muy débil. Elige otra más segura."],
  [/rate limit|too many requests|over_email_send_rate_limit|over_request_rate_limit/i, "Demasiados intentos. Espera unos minutos e inténtalo de nuevo."],
  [/valid email|invalid email|email address .* is invalid/i, "Escribe un correo válido."],
  [/signups? (not allowed|(is )?disabled)/i, "El registro de cuentas está deshabilitado por ahora."],
  [/provider is not enabled|unsupported provider/i, "El acceso con Google no está disponible por ahora."],
  [/failed to fetch|network|load failed/i, "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo."],
];

export function mensajeError(error) {
  const texto = `${error?.code ?? ""} ${error?.message ?? error ?? ""}`;
  const hallado = MENSAJES.find(([re]) => re.test(texto));
  return hallado ? hallado[1] : "Algo salió mal. Inténtalo de nuevo.";
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(Boolean(supabase));
  const [idRecuperacion, setIdRecuperacion] = useState(leerRecuperacion);
  const [verificandoEnlace, setVerificandoEnlace] = useState(Boolean(supabase) && llegoPorRecuperacion);
  const user = session?.user ?? null;
  const userId = user?.id ?? null;
  const recuperando = Boolean(userId) && idRecuperacion === userId;

  // Mantiene la sesión sincronizada (login, logout, refresco de token, otras pestañas).
  // El callback es síncrono a propósito: no se hacen llamadas a Supabase dentro de él.
  useEffect(() => {
    if (!supabase) return undefined;
    let espera;
    const { data } = supabase.auth.onAuthStateChange((evento, nueva) => {
      setSession(nueva);
      setCargando(false);
      // Solo la pestaña que abrió el enlace entra en modo recuperación (Supabase avisa a todas)
      if (evento === "PASSWORD_RECOVERY" && llegoPorRecuperacion && nueva) {
        guardarRecuperacion(nueva.user.id);
        setIdRecuperacion(nueva.user.id);
        setVerificandoEnlace(false);
        // Si el enlace cayó en otra ruta (p. ej. la Site URL), se lleva a la pantalla correcta
        if (window.location.pathname !== RUTA_RESTABLECER) window.location.replace(RUTA_RESTABLECER);
      } else if (evento === "SIGNED_OUT") {
        guardarRecuperacion(null);
        setIdRecuperacion(null);
      }
      // PASSWORD_RECOVERY puede llegar justo después del primer evento: se espera un momento
      clearTimeout(espera);
      espera = setTimeout(() => setVerificandoEnlace(false), 1000);
    });
    return () => { clearTimeout(espera); data.subscription.unsubscribe(); };
  }, []);

  // Carga el perfil cuando cambia el usuario (no se recarga en cada refresco de token)
  useEffect(() => {
    if (!supabase || !userId) { setPerfil(null); return undefined; }
    let vivo = true;
    (async () => {
      let { data, error } = await supabase.from("perfiles").select(CAMPOS_PERFIL).eq("id", userId).maybeSingle();
      // Si el trigger no lo creó (cuenta anterior a la migración), lo crea con RLS (id = auth.uid())
      if (!data && !error) {
        const r = await supabase.from("perfiles").insert({ id: userId }).select(CAMPOS_PERFIL).maybeSingle();
        data = r.data;
      }
      if (vivo) setPerfil(data ?? { id: userId, nombre: "", telefono: "", direccion: "" });
    })();
    return () => { vivo = false; };
  }, [userId]);

  const registrar = useCallback(async ({ nombre, telefono, correo, password }) => {
    if (!supabase) return { error: "La tienda no está configurada." };
    const { data, error } = await supabase.auth.signUp({
      email: correo,
      password,
      options: { data: { nombre, telefono }, emailRedirectTo: window.location.origin },
    });
    if (error) return { error: mensajeError(error) };
    // Con "Confirm email" activo, un correo ya registrado no devuelve error sino un usuario sin identidades
    if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
      return { error: "Ya existe una cuenta con ese correo. Inicia sesión." };
    }
    return { confirmar: !data.session }; // true → falta confirmar el correo
  }, []);

  const iniciarSesion = useCallback(async ({ correo, password }) => {
    if (!supabase) return { error: "La tienda no está configurada." };
    const { error } = await supabase.auth.signInWithPassword({ email: correo, password });
    return error ? { error: mensajeError(error) } : {};
  }, []);

  // Inicio de sesión con Google. Si todo sale bien, el navegador redirige a Google y regresa a la tienda
  // con la sesión ya creada (onAuthStateChange la recoge). Solo devuelve algo si hubo un error.
  const iniciarConGoogle = useCallback(async () => {
    if (!supabase) return { error: "La tienda no está configurada." };
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
        },
      });
      return error ? { error: mensajeError(error) } : {};
    } catch (e) {
      return { error: mensajeError(e) };
    }
  }, []);

  const cerrarSesion = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  // Cambio con sesión iniciada: primero se comprueba la contraseña actual
  const cambiarPassword = useCallback(async ({ actual, nueva }) => {
    if (!supabase || !user?.email) return { error: "Inicia sesión para cambiar tu contraseña." };
    const auth = await supabase.auth.signInWithPassword({ email: user.email, password: actual });
    if (auth.error) {
      return { error: /invalid login/i.test(auth.error.message) ? "La contraseña actual es incorrecta." : mensajeError(auth.error) };
    }
    const { error } = await supabase.auth.updateUser({ password: nueva });
    return error ? { error: mensajeError(error) } : {};
  }, [user?.email]);

  // No revela si el correo existe: solo se reporta la falta de conexión
  const pedirRestablecimiento = useCallback(async (correo) => {
    if (!supabase) return { error: "La tienda no está configurada." };
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(correo, {
        redirectTo: window.location.origin + RUTA_RESTABLECER,
      });
      return error?.status === 0 ? { error: mensajeError(error) } : {};
    } catch (e) {
      return { error: mensajeError(e) };
    }
  }, []);

  // Solo para quien llegó con un enlace de recuperación válido
  const restablecerPassword = useCallback(async (password) => {
    if (!supabase || !recuperando) return { error: "El enlace ya no es válido. Solicita uno nuevo." };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: mensajeError(error) };
    guardarRecuperacion(null); // el estado se limpia al recargar en la siguiente pantalla
    return {};
  }, [recuperando]);

  const actualizarPerfil = useCallback(async ({ nombre, telefono, direccion }) => {
    if (!supabase || !userId) return { error: "Inicia sesión para guardar tus datos." };
    const { data, error } = await supabase
      .from("perfiles")
      .update({ nombre, telefono, direccion })
      .eq("id", userId)
      .select(CAMPOS_PERFIL)
      .single();
    if (error) return { error: "No pudimos guardar tus datos. Inténtalo de nuevo." };
    setPerfil(data);
    return {};
  }, [userId]);

  // Token de acceso vigente (el cliente de Supabase lo refresca solo). Se manda a /api/* para que
  // el servidor lo verifique; nunca se confía en un user_id enviado por el navegador.
  const getToken = useCallback(async () => {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  const value = useMemo(
    () => ({
      user, perfil, cargando, registrar, iniciarSesion, iniciarConGoogle, cerrarSesion, actualizarPerfil, getToken,
      recuperando, verificandoEnlace, enlaceInvalido, cambiarPassword, pedirRestablecimiento, restablecerPassword,
    }),
    [user, perfil, cargando, registrar, iniciarSesion, iniciarConGoogle, cerrarSesion, actualizarPerfil, getToken,
      recuperando, verificandoEnlace, cambiarPassword, pedirRestablecimiento, restablecerPassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
