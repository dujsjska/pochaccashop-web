// src/components/MisDatos.jsx — perfil y dirección de envío (México)
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { ESTADOS_MX, DIRECCION_VACIA, MAX_DIRECCION, leerDireccion, armarDireccion, validarDireccion } from "../lib/direccion";

const btn = "flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-900 transition hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed";
const campo = "mt-1 w-full rounded-xl border bg-white px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-600";

// [clave, etiqueta, atributos, ancho completo]
const CAMPOS = [
  ["cp", "Código postal", { inputMode: "numeric", autoComplete: "postal-code", maxLength: 5 }],
  ["estado", "Estado", { autoComplete: "address-level1" }],
  ["municipio", "Municipio o alcaldía", { autoComplete: "address-level2", maxLength: 50 }],
  ["colonia", "Colonia", { autoComplete: "address-level3", maxLength: 50 }],
  ["calle", "Calle o avenida", { autoComplete: "address-line1", maxLength: 60 }, true],
  ["exterior", "Número exterior", { maxLength: 10, placeholder: "Ej. 24 o S/N" }],
  ["interior", "Número interior o depto. (opcional)", { maxLength: 10 }],
  ["referencias", "Referencias o entre calles (opcional)", { maxLength: 120, placeholder: "Color de fachada, entre qué calles está" }, true],
];

function Campo({ etiqueta, error, ancho, id, children }) {
  return (
    <div className={ancho ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="block text-sm font-semibold">{etiqueta}</label>
      {children}
      {error && <p id={`${id}-error`} className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export default function MisDatos() {
  const { user, perfil, actualizarPerfil } = useAuth();
  const [f, setF] = useState({ nombre: "", telefono: "" });
  const [dir, setDir] = useState(DIRECCION_VACIA);
  const [anterior, setAnterior] = useState(""); // dirección en texto libre aún no migrada
  const [errores, setErrores] = useState({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!perfil) return;
    setF({ nombre: perfil.nombre ?? "", telefono: perfil.telefono ?? "" });
    const leida = leerDireccion(perfil.direccion);
    setDir(leida ?? DIRECCION_VACIA);
    setAnterior(leida ? "" : (perfil.direccion ?? "").trim());
  }, [perfil?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const limpiarAvisos = () => { setError(""); setOk(""); };
  const cambiarDir = (k) => (e) => {
    const v = k === "cp" ? e.target.value.replace(/\D/g, "").slice(0, 5) : e.target.value;
    setDir((d) => ({ ...d, [k]: v }));
    setErrores((x) => ({ ...x, [k]: undefined }));
    limpiarAvisos();
  };

  const guardar = async (e) => {
    e.preventDefault();
    if (guardando) return;
    limpiarAvisos();
    const nombre = f.nombre.replace(/\s+/g, " ").trim();
    if (nombre && nombre.length < 3) return setError("Escribe tu nombre completo.");
    if (f.telefono && f.telefono.length !== 10) return setError("El teléfono debe tener 10 dígitos.");

    // Sin ningún dato de dirección: se puede guardar nombre y teléfono, y la dirección anterior se conserva
    const sinDireccion = Object.values(dir).every((v) => !v.trim());
    let direccion = anterior;
    if (!sinDireccion) {
      const fallos = validarDireccion(dir);
      setErrores(fallos);
      const primero = Object.keys(fallos)[0];
      if (primero) {
        document.getElementById(`dir-${primero}`)?.focus();
        return setError("Revisa los campos marcados de tu dirección.");
      }
      direccion = armarDireccion(dir);
      if (direccion.length > MAX_DIRECCION) return setError("La dirección es muy larga. Acorta las referencias.");
    } else {
      setErrores({});
    }

    setGuardando(true);
    const r = await actualizarPerfil({ nombre, telefono: f.telefono, direccion });
    if (!r.error) await supabase.auth.updateUser({ data: { nombre } });
    setGuardando(false);
    if (r.error) return setError(r.error);
    if (!sinDireccion) setAnterior("");
    setOk("Datos guardados.");
  };

  if (!perfil) return <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Cargando…</p>;

  return (
    <form onSubmit={guardar} className="space-y-3" noValidate>
      <label className="block text-sm font-semibold">Correo
        <input className={`${campo} border-slate-300 !bg-slate-50 text-slate-500`} value={user?.email ?? ""} readOnly />
      </label>
      <label className="block text-sm font-semibold">Nombre completo
        <input className={`${campo} border-slate-300`} autoComplete="name" value={f.nombre} onChange={(e) => { setF({ ...f, nombre: e.target.value }); limpiarAvisos(); }} />
      </label>
      <label className="block text-sm font-semibold">Teléfono (10 dígitos)
        <input className={`${campo} border-slate-300`} inputMode="numeric" autoComplete="tel-national" value={f.telefono} onChange={(e) => { setF({ ...f, telefono: e.target.value.replace(/\D/g, "").slice(0, 10) }); limpiarAvisos(); }} />
      </label>

      <fieldset className="border-t border-slate-200 pt-4">
        <legend className="pr-2 font-extrabold text-[#0B1D3A]">Dirección de envío</legend>
        {anterior && (
          <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-slate-700">
            <p className="font-semibold text-[#0B1D3A]">Tu dirección guardada</p>
            <p className="whitespace-pre-line break-words">{anterior}</p>
            <p className="mt-1 text-xs">Cópiala en los campos para actualizarla. Se conserva mientras los dejes vacíos.</p>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {CAMPOS.map(([k, etiqueta, attrs, ancho]) => {
            const id = `dir-${k}`;
            const props = {
              ...attrs, id, value: dir[k], onChange: cambiarDir(k),
              "aria-invalid": Boolean(errores[k]),
              "aria-describedby": errores[k] ? `${id}-error` : undefined,
              className: `${campo} ${errores[k] ? "border-red-400" : "border-slate-300"}`,
            };
            return (
              <Campo key={k} id={id} etiqueta={etiqueta} ancho={ancho} error={errores[k]}>
                {k === "estado" ? (
                  <select {...props}>
                    <option value="">Elige un estado</option>
                    {ESTADOS_MX.map((x) => <option key={x}>{x}</option>)}
                  </select>
                ) : <input {...props} />}
              </Campo>
            );
          })}
        </div>
      </fieldset>

      {ok && <p role="status" className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={guardando} className={btn}>
        {guardando && <Loader2 size={18} className="animate-spin" />}Guardar cambios
      </button>
    </form>
  );
}
