// src/components/MisDatos.jsx — perfil y dirección de envío (México)
import { useEffect, useState } from "react";
import { Loader2, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { ESTADOS_MX, DIRECCION_VACIA, MAX_DIRECCION, leerDireccion, armarDireccion, validarEnvio, buscarCP } from "../lib/direccion";

const btn = "pk-btn w-full";
const campo = "pk-campo mt-1";

const COLUMNAS = "id, nombre, telefono, cp, estado, municipio, colonia, calle, exterior, interior, referencias, predeterminada";
const OTRA = "__otra";
const accion = "pk-accion !text-sm";

// [clave, etiqueta, atributos, ancho completo]
const CAMPOS = [
  ["nombre", "Nombre de quien recibe", { autoComplete: "name", maxLength: 80 }, true],
  ["telefono", "Teléfono (10 dígitos)", { inputMode: "numeric", autoComplete: "tel-national", maxLength: 10 }],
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
      <label htmlFor={id} className="pk-etiqueta">{etiqueta}</label>
      {children}
      {error && <p id={`${id}-error`} className="pk-error-campo">{error}</p>}
    </div>
  );
}

function FormDireccion({ inicial, guardando, onGuardar, onCancelar }) {
  const [d, setD] = useState(inicial);
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState("");
  const [cp, setCp] = useState({ cargando: false, colonias: [], mensaje: "" });
  const [otra, setOtra] = useState(false);

  // Consulta el C.P. 400 ms después del quinto dígito; la petición anterior se cancela
  useEffect(() => {
    setCp({ cargando: d.cp.length === 5, colonias: [], mensaje: "" });
    if (d.cp.length !== 5) return undefined;
    const control = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const r = await buscarCP(d.cp, control.signal);
        // Solo rellena lo que está vacío, para no pisar lo escrito a mano
        setD((x) => ({
          ...x,
          estado: x.estado || r.estado,
          municipio: x.municipio || r.municipio,
          colonia: x.colonia || (r.colonias.length === 1 ? r.colonias[0] : ""),
        }));
        setErrores((x) => ({ ...x, cp: undefined, estado: undefined, municipio: undefined }));
        setCp({ cargando: false, colonias: r.colonias, mensaje: "" });
      } catch (e) {
        if (!control.signal.aborted) setCp({ cargando: false, colonias: [], mensaje: e.message });
      }
    }, 400);
    return () => { clearTimeout(espera); control.abort(); };
  }, [d.cp]);

  const poner = (k, v) => {
    setD((x) => ({ ...x, [k]: v }));
    setErrores((x) => ({ ...x, [k]: undefined }));
    setAviso("");
  };
  const cambiar = (k) => (e) => {
    let v = e.target.value;
    if (k === "cp" || k === "telefono") v = v.replace(/\D/g, "").slice(0, k === "cp" ? 5 : 10);
    if (k === "cp" && v !== d.cp) {
      setOtra(false);
      // Al cambiar un C.P. completo, lo autocompletado deja de ser válido
      if (d.cp.length === 5) setD((x) => ({ ...x, estado: "", municipio: "", colonia: "" }));
    }
    poner(k, v);
  };

  const enviar = (e) => {
    e.preventDefault();
    const fallos = validarEnvio(d);
    setErrores(fallos);
    const primero = Object.keys(fallos)[0];
    if (primero) {
      document.getElementById(`dir-${primero}`)?.focus();
      return setAviso("Revisa los campos marcados.");
    }
    if (armarDireccion(d).length > MAX_DIRECCION) return setAviso("La dirección es muy larga. Acorta las referencias.");
    onGuardar(d);
  };

  const conSelector = cp.colonias.length > 1;
  const manual = otra || Boolean(d.colonia && !cp.colonias.includes(d.colonia));

  return (
    <form onSubmit={enviar} noValidate className="pk-tarjeta space-y-4 p-4">
      <h3 className="pk-titulo">{d.id ? "Editar dirección" : "Nueva dirección de envío"}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {CAMPOS.map(([k, etiqueta, attrs, ancho]) => {
          const id = `dir-${k}`;
          const props = {
            ...attrs, id, value: d[k], onChange: cambiar(k),
            "aria-invalid": Boolean(errores[k]),
            "aria-describedby": errores[k] ? `${id}-error` : undefined,
            className: campo,
          };
          let control = <input {...props} />;
          if (k === "estado") {
            control = (
              <select {...props}>
                <option value="">Elige un estado</option>
                {ESTADOS_MX.map((x) => <option key={x}>{x}</option>)}
              </select>
            );
          } else if (k === "colonia" && conSelector) {
            control = (
              <>
                <select {...props} value={manual ? OTRA : d.colonia}
                  onChange={(e) => { const v = e.target.value; setOtra(v === OTRA); poner("colonia", v === OTRA ? "" : v); }}>
                  <option value="">Elige tu colonia</option>
                  {cp.colonias.map((x) => <option key={x}>{x}</option>)}
                  <option value={OTRA}>Otra (escribirla)</option>
                </select>
                {manual && <input className={campo} aria-label="Nombre de tu colonia" placeholder="Escribe tu colonia" maxLength={50} value={d.colonia} onChange={(e) => poner("colonia", e.target.value)} />}
              </>
            );
          }
          return (
            <Campo key={k} id={id} etiqueta={etiqueta} ancho={ancho} error={errores[k]}>
              {control}
              {k === "cp" && (
                <p role="status" className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                  {cp.cargando && <><Loader2 size={14} className="animate-spin" />Buscando tu C.P.…</>}
                  {cp.mensaje}
                </p>
              )}
            </Campo>
          );
        })}
      </div>
      {aviso && <p role="alert" className="pk-aviso pk-mal">{aviso}</p>}
      <button type="submit" disabled={guardando} className={btn}>
        {guardando && <Loader2 size={18} className="animate-spin" />}Guardar dirección
      </button>
      <button type="button" onClick={onCancelar} disabled={guardando} className={`${accion} w-full justify-center`}>Cancelar</button>
    </form>
  );
}

function Libreta({ user, perfil, actualizarPerfil }) {
  const [lista, setLista] = useState(null); // null = cargando
  const [editando, setEditando] = useState(null); // datos del formulario abierto
  const [porBorrar, setPorBorrar] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState(perfil.direccion ?? "");
  const [ok, setOk] = useState("");

  const cargar = async () => {
    const { data, error: fallo } = await supabase.from("direcciones_envio").select(COLUMNAS)
      .order("predeterminada", { ascending: false }).order("creada_en", { ascending: false });
    if (fallo) { setError("No pudimos cargar tus direcciones. Recarga la página."); return null; }
    setLista(data);
    return data;
  };
  useEffect(() => { cargar(); }, [user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // perfiles.direccion siempre refleja la predeterminada (lo que ya lee el resto de la tienda)
  const guardarTexto = (direccion) =>
    actualizarPerfil({ nombre: perfil.nombre ?? "", telefono: perfil.telefono ?? "", direccion });

  const mutar = async (consulta, mensaje) => {
    if (ocupado) return;
    setOcupado(true); setError(""); setOk("");
    const { error: fallo } = await consulta();
    if (fallo) setError("No pudimos guardar el cambio. Inténtalo de nuevo.");
    else {
      setEditando(null); setPorBorrar(null);
      const data = await cargar();
      if (data) {
        const pred = data.find((x) => x.predeterminada);
        const r = await guardarTexto(pred ? armarDireccion(pred) : "");
        if (r.error) setError("La libreta se actualizó, pero no tu dirección principal. Vuelve a marcar la predeterminada.");
        else { setTexto(pred ? armarDireccion(pred) : ""); setOk(mensaje); }
      }
    }
    setOcupado(false);
  };

  const tabla = () => supabase.from("direcciones_envio");
  const guardar = ({ id, predeterminada, ...d }) => {
    const fila = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.replace(/\s+/g, " ").trim()]));
    mutar(() => (id ? tabla().update(fila).eq("id", id) : tabla().insert(fila)), "Dirección guardada.");
  };
  const nueva = (base = DIRECCION_VACIA) => {
    setOk("");
    setEditando({ nombre: perfil.nombre ?? "", telefono: perfil.telefono ?? "", ...base });
  };

  const respaldo = lista?.length === 0 ? (perfil.direccion ?? "").trim() : "";

  return (
    <section className="space-y-3 border-t-2 border-dashed border-[#C5D6F2] pt-6" aria-labelledby="libreta">
      <h2 id="libreta" className="pk-titulo">Mis direcciones de envío</h2>
      {lista === null && !error && <p role="status" className="pk-cargando !py-5"><Loader2 size={16} className="animate-spin" />Cargando direcciones…</p>}

      {respaldo && !editando && (
        <div className="rounded-2xl border-2 border-dashed border-amber-500 bg-amber-50 p-3 text-sm">
          <label className="pk-etiqueta">Tu dirección guardada
            <textarea rows={4} maxLength={MAX_DIRECCION} className={campo} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" className={accion} disabled={ocupado || texto.trim() === respaldo}
              onClick={async () => { const r = await guardarTexto(texto.trim()); setError(r.error ?? ""); setOk(r.error ? "" : "Texto guardado."); }}>Guardar texto</button>
            <button type="button" className={accion} onClick={() => nueva(leerDireccion(respaldo) ?? { ...DIRECCION_VACIA, cp: respaldo.match(/\b\d{5}\b/)?.[0] ?? "" })}>Pasarla a una tarjeta</button>
          </div>
        </div>
      )}

      {lista?.length === 0 && !respaldo && !editando && <p className="pk-vacio">Aún no tienes direcciones. Agrega una para tus envíos.</p>}

      <ul className="space-y-3">
        {lista?.map((x) => (
          <li key={x.id} className={`rounded-2xl border-2 bg-white p-4 text-sm ${x.predeterminada ? "border-marino shadow-pk-sm" : "border-celeste"}`}>
            {x.predeterminada && <span className="pk-chip mb-2 bg-dorado"><MapPin size={13} />Dirección predeterminada</span>}
            <p className="break-words font-extrabold text-marino">{x.nombre}</p>
            <div className="break-words text-slate-700">
              <p>{x.calle} {x.exterior}{x.interior && `, int. ${x.interior}`}</p>
              <p>Col. {x.colonia}, C.P. {x.cp}</p>
              <p>{x.municipio}, {x.estado}</p>
              <p>Tel. {x.telefono}</p>
              {x.referencias && <p className="text-slate-500">Referencias: {x.referencias}</p>}
            </div>
            <div className="mt-3 flex flex-wrap gap-1 border-t-2 border-celeste pt-2">
              {!x.predeterminada && <button type="button" className={accion} disabled={ocupado} onClick={() => mutar(() => tabla().update({ predeterminada: true }).eq("id", x.id), "Predeterminada actualizada.")}><MapPin size={15} />Marcar predeterminada</button>}
              <button type="button" className={accion} disabled={ocupado} onClick={() => { setOk(""); setEditando(x); }}><Pencil size={15} />Editar</button>
              {porBorrar === x.id ? (
                <>
                  <button type="button" className={`${accion} !text-red-700`} disabled={ocupado} onClick={() => mutar(() => tabla().delete().eq("id", x.id), "Dirección eliminada.")}>Sí, eliminar</button>
                  <button type="button" className={accion} onClick={() => setPorBorrar(null)}>Conservar</button>
                </>
              ) : <button type="button" className={accion} disabled={ocupado} onClick={() => setPorBorrar(x.id)}><Trash2 size={15} />Eliminar</button>}
            </div>
          </li>
        ))}
      </ul>

      {ok && <p role="status" className="pk-aviso pk-ok">{ok}</p>}
      {error && <p role="alert" className="pk-aviso pk-mal">{error}</p>}

      {editando ? (
        <FormDireccion key={editando.id ?? "nueva"} inicial={editando} guardando={ocupado} onGuardar={guardar} onCancelar={() => setEditando(null)} />
      ) : lista && (
        <button type="button" className={btn} onClick={() => nueva()}><Plus size={18} />Agregar dirección de envío</button>
      )}
    </section>
  );
}

export default function MisDatos() {
  const { user, perfil, actualizarPerfil } = useAuth();
  const [f, setF] = useState({ nombre: "", telefono: "" });
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!perfil || !user) return;
    setF({ nombre: perfil.nombre ?? "", telefono: perfil.telefono ?? "" });
  }, [perfil?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const limpiarAvisos = () => { setError(""); setOk(""); };

  const guardar = async (e) => {
    e.preventDefault();
    if (guardando) return;
    limpiarAvisos();
    const nombre = f.nombre.replace(/\s+/g, " ").trim();
    if (nombre && nombre.length < 3) return setError("Escribe tu nombre completo.");
    if (f.telefono && f.telefono.length !== 10) return setError("El teléfono debe tener 10 dígitos.");

    setGuardando(true);
    const r = await actualizarPerfil({ nombre, telefono: f.telefono, direccion: perfil.direccion ?? "" });
    if (!r.error) await supabase.auth.updateUser({ data: { nombre } });
    setGuardando(false);
    if (r.error) return setError(r.error);
    setOk("Datos guardados.");
  };

  if (!perfil || !user) return <p role="status" className="pk-cargando"><Loader2 size={18} className="animate-spin" />Cargando…</p>;

  return (
    <div className="space-y-6">
    <form onSubmit={guardar} className="space-y-4" noValidate>
      <label className="pk-etiqueta">Correo
        <input className={`${campo} !border-dashed !bg-fondo !text-slate-600`} value={user?.email ?? ""} readOnly />
      </label>
      <label className="pk-etiqueta">Nombre completo
        <input className={campo} autoComplete="name" value={f.nombre} onChange={(e) => { setF({ ...f, nombre: e.target.value }); limpiarAvisos(); }} />
      </label>
      <label className="pk-etiqueta">Teléfono (10 dígitos)
        <input className={campo} inputMode="numeric" autoComplete="tel-national" value={f.telefono} onChange={(e) => { setF({ ...f, telefono: e.target.value.replace(/\D/g, "").slice(0, 10) }); limpiarAvisos(); }} />
      </label>

      {ok && <p role="status" className="pk-aviso pk-ok">{ok}</p>}
      {error && <p role="alert" className="pk-aviso pk-mal">{error}</p>}
      <button type="submit" disabled={guardando} className={btn}>
        {guardando && <Loader2 size={18} className="animate-spin" />}Guardar cambios
      </button>
    </form>
    <Libreta key={user.id} user={user} perfil={perfil} actualizarPerfil={actualizarPerfil} />
    </div>
  );
}
