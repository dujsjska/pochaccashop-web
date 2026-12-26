// Helpers que comparten la tienda y el servidor: mayoreo, variantes, dirección y formato
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calcularMayoreo, normalizarEscalones, normalizarPiezasPorCaja } from "../src/utils/mayoreo.js";
import { resolverLinea, normalizarVarianteId, llaveLinea } from "../api/_variantes.js";
import { validarDireccion as validarEnServidor } from "../api/_direccion.js";
import { armarDireccion, leerDireccion, validarEnvio, DIRECCION_VACIA } from "../src/lib/direccion.js";
import { numero, normal, CORREO_VALIDO } from "../src/config/tienda.js";

const envio = {
  ...DIRECCION_VACIA,
  nombre: "Ana López", telefono: "5512345678", cp: "06000", estado: "Ciudad de México",
  municipio: "Cuauhtémoc", colonia: "Centro", calle: "Madero", exterior: "10",
};

describe("calcularMayoreo", () => {
  const precios_mayoreo = [{ cantidad_minima: 12, precio_unitario: 7 }, { cantidad_minima: 6, precio_unitario: 8 }];

  it("aplica el escalón alcanzado y anuncia el siguiente", () => {
    const r = calcularMayoreo({ precioBase: 10, precios_mayoreo, piezas_por_caja: 6, cantidad: 7 });
    assert.deepEqual([r.precioUnitario, r.importe, r.ahorro, r.cajas], [8, 56, 14, 1]);
    assert.equal(r.siguienteEscalon.faltan, 5);
  });

  it("un escalón nunca sube el precio", () => {
    const r = calcularMayoreo({ precioBase: 5, precios_mayoreo, cantidad: 12 });
    assert.equal(r.precioUnitario, 5);
    assert.equal(r.escalonActivo, null);
  });

  it("ignora escalones y cajas inválidos", () => {
    assert.deepEqual(normalizarEscalones([{ cantidad_minima: 0, precio_unitario: 1 }, { cantidad_minima: 2, precio_unitario: -1 }, null]), []);
    assert.deepEqual(normalizarEscalones("x"), []);
    assert.equal(normalizarPiezasPorCaja(1), null);
    assert.equal(normalizarPiezasPorCaja("12"), 12);
  });
});

describe("variantes", () => {
  const V1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const p = { nombre: "Taza", precio: 100, stock: 3.9 };
  const variante = { id: V1, nombre: "Rosa", precio: null, stock: -1, activo: true };

  it("exige elegir opción cuando hay variantes activas", () => {
    assert.match(resolverLinea(p, [variante], { variante_id: null }).problema, /elige una opción/);
    assert.equal(resolverLinea(p, [{ ...variante, activo: false }], { variante_id: null }).stock, 3);
  });

  it("hereda el precio del producto y nunca da stock negativo", () => {
    const r = resolverLinea(p, [variante], { variante_id: V1 });
    assert.deepEqual([r.precio, r.stock, r.titulo], [100, 0, "Taza — Rosa"]);
  });

  it("rechaza una variante inactiva", () => {
    assert.match(resolverLinea(p, [{ ...variante, activo: false }], { variante_id: V1 }).problema, /opción/);
  });

  it("normaliza ids y llaves de línea", () => {
    assert.equal(normalizarVarianteId(""), null);
    assert.equal(normalizarVarianteId(V1.toUpperCase()), V1);
    assert.equal(normalizarVarianteId("nope"), false);
    assert.equal(llaveLinea("p", null), "p:");
    assert.equal(llaveLinea("p", "v"), "p:v");
  });
});

describe("dirección de envío", () => {
  it("tienda y servidor aceptan la misma dirección válida", () => {
    assert.deepEqual(validarEnvio(envio), {});
    assert.equal(validarEnServidor(envio).problema, undefined);
  });

  it("tienda y servidor rechazan los mismos errores", () => {
    for (const [campo, valor] of [["cp", "123"], ["telefono", "55"], ["calle", ""], ["nombre", "A"]]) {
      const mala = { ...envio, [campo]: valor };
      assert.ok(validarEnvio(mala)[campo], `la tienda debe rechazar ${campo}`);
      assert.ok(validarEnServidor(mala).problema, `el servidor debe rechazar ${campo}`);
    }
  });

  it("el servidor no acepta objetos como texto ni campos de más", () => {
    assert.ok(validarEnServidor({ ...envio, calle: { a: 1 } }).problema);
    assert.equal("extra" in validarEnServidor({ ...envio, extra: "x" }).direccion, false);
  });

  it("convierte a texto de perfil y de vuelta", () => {
    const leida = leerDireccion(armarDireccion(envio));
    assert.equal(leida.calle, "Madero");
    assert.equal(leida.cp, "06000");
    assert.equal(leerDireccion("Calle falsa 123, centro"), null);
  });
});

describe("formato", () => {
  it("lee precios escritos con símbolos", () => {
    assert.equal(numero("$1,299.50"), 1299.5);
    assert.equal(numero("abc"), 0);
  });

  it("normaliza texto para búsquedas y valida correos", () => {
    assert.equal(normal("Canción"), "cancion");
    assert.equal(CORREO_VALIDO.test("ana@example.com"), true);
    assert.equal(CORREO_VALIDO.test("ana@example"), false);
  });
});
