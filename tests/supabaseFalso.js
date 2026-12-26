// Doble de Supabase para las pruebas: no abre conexiones.
// `responder(consulta)` recibe { tabla, operaciones } y devuelve { data, error }.
export function supabaseFalso(responder, rpc) {
  const consultas = [];
  const llamadasRpc = [];
  return {
    consultas,
    llamadasRpc,
    from(tabla) {
      const consulta = { tabla, operaciones: [] };
      consultas.push(consulta);
      // Encadenable (select, eq, in...) y "await-able" como el cliente real
      const cadena = new Proxy({}, {
        get(_, nombre) {
          if (nombre === "then") {
            return (ok, mal) => Promise.resolve().then(() => responder(consulta)).then(ok, mal);
          }
          return (...args) => {
            consulta.operaciones.push([nombre, ...args]);
            return cadena;
          };
        },
      });
      return cadena;
    },
    async rpc(nombre, args) {
      llamadasRpc.push([nombre, args]);
      return rpc(nombre, args);
    },
  };
}
