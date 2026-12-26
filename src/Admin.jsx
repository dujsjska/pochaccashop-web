// src/Admin.jsx — Backoffice privado de PochaccaShop (ruta /admin)
import { useState, useEffect, useCallback } from "react";
import { llamarAsistencia } from "./components/AsistenciaTab.jsx";
import { llamar } from "./admin/api.js";
import Login from "./admin/Login.jsx";
import Panel from "./admin/Panel.jsx";

const CLAVE = "pochacca-admin-pass";

export default function Admin() {
  const [pass, setPass] = useState(() => { try { return sessionStorage.getItem(CLAVE) || ""; } catch { return ""; } });
  const [estado, setEstado] = useState(pass ? "verificando" : "login");
  const [errorInicial, setErrorInicial] = useState("");

  useEffect(() => {
    document.title = "Admin · PochaccaShop";
    let m = document.querySelector('meta[name="robots"]');
    if (!m) { m = document.createElement("meta"); m.name = "robots"; document.head.appendChild(m); }
    m.content = "noindex,nofollow";
  }, []);

  const salir = useCallback(() => {
    try { sessionStorage.removeItem(CLAVE); } catch {}
    setPass("");
    setEstado("login");
  }, []);

  // Restaura la sesión de esta pestaña validando la contraseña guardada
  useEffect(() => {
    if (estado !== "verificando") return;
    llamar(pass, "login")
      .then(() => setEstado("listo"))
      .catch((e) => {
        if (e.status === 401) salir();
        else { setErrorInicial(e.message); setEstado("login"); }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const api = useCallback(
    async (action, payload) => {
      try {
        return await llamar(pass, action, payload);
      } catch (e) {
        if (e.status === 401) salir();
        throw e;
      }
    },
    [pass, salir]
  );

  const pedirAsistencia = useCallback(
    async (peticion) => {
      try {
        return await llamarAsistencia(pass, peticion);
      } catch (e) {
        if (e.status === 401) salir();
        throw e;
      }
    },
    [pass, salir]
  );

  const entrar = async (clave) => {
    await llamar(clave, "login"); // lanza error si es incorrecta
    try { sessionStorage.setItem(CLAVE, clave); } catch {}
    setPass(clave);
    setEstado("listo");
  };

  if (estado === "verificando") return <div className="flex min-h-screen items-center justify-center bg-slate-100 font-semibold text-blue-800">Verificando...</div>;
  if (estado === "login") return <Login entrar={entrar} errorInicial={errorInicial} />;
  return <Panel api={api} pedirAsistencia={pedirAsistencia} salir={salir} />;
}
