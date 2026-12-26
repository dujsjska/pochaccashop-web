import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ErrorPedido, redondear, validarEntrada, cotizarCarrito, partida,
  costoEnvio, calcularTotal, insertarPedido,
} from "../api/_pedidos.js";
import { ENVIO_GRATIS, COSTO_ENVIO } from "../src/config/tienda.js";
import { supabaseFalso } from "./supabaseFalso.js";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const V1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const direccion = {
  nombre: "Ana López", telefono: "5512345678", cp: "06000", estado: "Ciudad de México",
  municipio: "Cuauhtémoc", colonia: "Centro", calle: "Madero", exterior: "10",
};
const cuerpo = (extra = {}) => ({
  cliente_nombre: "  Ana   López ",
  cliente_telefono: "(55) 1234-5678",
  direccion_envio: direccion,
  items: [{ producto_id: P1, cantidad: 1 }],
  ...extra,
});
const propios = () => ({ cliente_correo: "ana@example.com" });
const errorPedido = (status, patron) => (e) =>
  e instanceof ErrorPedido && e.status === status && patron.test(e.message);

describe("envío y totales", () => {
  it("cobra envío por debajo del mínimo y lo regala desde el mínimo", () => {
    assert.equal(costoEnvio(1499.99), 99);
    assert.equal(costoEnvio(1500), 0);
    assert.equal(costoEnvio(5000), 0);
  });

  it("las reglas del servidor coinciden con las de la tienda", () => {
    assert.equal(costoEnvio(ENVIO_GRATIS - 0.01), COSTO_ENVIO);
    assert.equal(costoEnvio(ENVIO_GRATIS), 0);
  });

  it("calcula el total redondeado a centavos", () => {
    assert.equal(calcularTotal(100.1, 0.2, 99), 198.9);
    assert.equal(calcularTotal(1600, 160, 0), 1440);
    assert.equal(redondear(1.005), 1.01);
  });
});

describe("validarEntrada", () => {
  it("normaliza los datos y descarta precios enviados por el cliente", () => {
    const r = validarEntrada(cuerpo({
      items: [{ producto_id: P1.toUpperCase(), cantidad: 2, precio: 1 }],
      cupon_codigo: " hola 10 ",
      total: 1,
    }), propios);
    assert.equal(r.cliente_nombre, "Ana López");
    assert.equal(r.cliente_telefono, "5512345678");
    assert.equal(r.cupon_codigo, "HOLA10");
    assert.deepEqual(r.items, [{ producto_id: P1, variante_id: null, cantidad: 2 }]);
    assert.equal("total" in r, false);
  });

  it("acepta el cuerpo como texto JSON", () => {
    assert.equal(validarEntrada(JSON.stringify(cuerpo()), propios).items.length, 1);
  });

  it("une líneas repetidas y separa variantes distintas", () => {
    const r = validarEntrada(cuerpo({
      items: [
        { producto_id: P1, cantidad: 1 },
        { producto_id: P1, cantidad: 2 },
        { producto_id: P1, variante_id: V1, cantidad: 5 },
      ],
    }), propios);
    assert.deepEqual(r.items.map((i) => [i.variante_id, i.cantidad]), [[null, 3], [V1, 5]]);
  });

  const malos = [
    ["cuerpo ilegible", "{no es json", /inválida/],
    ["nombre corto", cuerpo({ cliente_nombre: "A" }), /nombre/],
    ["teléfono incompleto", cuerpo({ cliente_telefono: "123" }), /teléfono/],
    ["carrito vacío", cuerpo({ items: [] }), /carrito/],
    ["más de 50 líneas", cuerpo({ items: Array(51).fill({ producto_id: P1, cantidad: 1 }) }), /demasiados/],
    ["sin dirección", cuerpo({ direccion_envio: undefined }), /dirección/],
    ["id que no es uuid", cuerpo({ items: [{ producto_id: "1", cantidad: 1 }] }), /inválido/],
    ["variante inválida", cuerpo({ items: [{ producto_id: P1, variante_id: "x", cantidad: 1 }] }), /inválido/],
    ["cantidad cero", cuerpo({ items: [{ producto_id: P1, cantidad: 0 }] }), /inválido/],
    ["cantidad negativa", cuerpo({ items: [{ producto_id: P1, cantidad: -2 }] }), /inválido/],
    ["cantidad decimal", cuerpo({ items: [{ producto_id: P1, cantidad: 1.5 }] }), /inválido/],
    ["cantidad excesiva", cuerpo({ items: [{ producto_id: P1, cantidad: 1000 }] }), /inválido/],
  ];
  for (const [caso, body, patron] of malos) {
    it(`rechaza: ${caso}`, () => {
      assert.throws(() => validarEntrada(body, propios), errorPedido(400, patron));
    });
  }
});

describe("cotizarCarrito (precios y stock del servidor)", () => {
  const tienda = (productos, variantes = [], errorVariantes = null) =>
    supabaseFalso(({ tabla }) => tabla === "productos"
      ? { data: productos, error: null }
      : { data: errorVariantes ? null : variantes, error: errorVariantes });
  const producto = (extra = {}) => ({
    id: P1, nombre: "Libreta", precio: "100", stock: 10, activo: true, precios_mayoreo: [], ...extra,
  });
  const linea = (cantidad, extra = {}) => ({ producto_id: P1, variante_id: null, cantidad, ...extra });

  it("usa el precio de la base y aplica mayoreo según las piezas de la línea", async () => {
    const db = tienda([producto({ precios_mayoreo: [{ cantidad_minima: 3, precio_unitario: 80 }] })]);
    assert.equal((await cotizarCarrito(db, [linea(2)]))[0].precioUnitario, 100);
    assert.equal((await cotizarCarrito(db, [linea(3)]))[0].precioUnitario, 80);
  });

  it("usa precio, stock y nombre de la variante", async () => {
    const db = tienda([producto()], [{ id: V1, producto_id: P1, nombre: "Azul", precio: 150, stock: 2, activo: true }]);
    const [c] = await cotizarCarrito(db, [linea(2, { variante_id: V1 })]);
    assert.equal(c.precioUnitario, 150);
    assert.equal(c.titulo, "Libreta — Azul");
    await assert.rejects(cotizarCarrito(db, [linea(3, { variante_id: V1 })]), errorPedido(409, /solo quedan 2/));
  });

  it("rechaza sin stock, inactivo, inexistente o sin precio", async () => {
    await assert.rejects(cotizarCarrito(tienda([producto({ stock: 0 })]), [linea(1)]), errorPedido(409, /Libreta: agotado/));
    await assert.rejects(cotizarCarrito(tienda([producto({ stock: 4 })]), [linea(5)]), errorPedido(409, /solo quedan 4/));
    for (const productos of [[], [producto({ activo: false })], [producto({ precio: 0 })]]) {
      await assert.rejects(cotizarCarrito(tienda(productos), [linea(1)]), errorPedido(409, /ya no está disponible/));
    }
  });

  it("junta los problemas de varias líneas en un solo mensaje", async () => {
    const db = tienda([producto({ stock: 0 })]);
    await assert.rejects(
      cotizarCarrito(db, [linea(1), { producto_id: P2, variante_id: null, cantidad: 1 }]),
      errorPedido(409, /agotado; un producto de tu carrito/),
    );
  });

  it("funciona sin la tabla de variantes, pero propaga otros errores", async () => {
    const sinTabla = tienda([producto()], [], { code: "42P01" });
    assert.equal((await cotizarCarrito(sinTabla, [linea(1)])).length, 1);
    await assert.rejects(cotizarCarrito(tienda([producto()], [], { code: "08006" }), [linea(1)]), { code: "08006" });
  });
});

describe("partida", () => {
  const item = { producto_id: P1, cantidad: 2 };

  it("solo agrega columnas de variante cuando la línea la tiene", () => {
    assert.deepEqual(partida({ item, variante: null }, 50), { producto_id: P1, cantidad: 2, precio_unitario: 50 });
    assert.deepEqual(partida({ item, variante: { id: V1, nombre: "Azul" } }, 50), {
      producto_id: P1, cantidad: 2, precio_unitario: 50, variante_id: V1, variante_nombre: "Azul",
    });
  });
});

describe("insertarPedido", () => {
  const conRespuestas = (...respuestas) => supabaseFalso(() => respuestas.shift());
  const folioDe = (consulta) => consulta.operaciones.find(([op]) => op === "insert")[1].folio;
  const creado = { data: { id: "1", folio: "PS-ABCDE" }, error: null };
  const falla = (error) => ({ data: null, error });

  it("inserta como pendiente con un folio de formato válido", async () => {
    const db = conRespuestas(creado);
    assert.deepEqual(await insertarPedido(db, { total: 10 }), creado.data);
    const [, fila] = db.consultas[0].operaciones.find(([op]) => op === "insert");
    assert.equal(fila.estado, "pendiente");
    assert.equal(fila.total, 10);
    assert.match(folioDe(db.consultas[0]), /^PS-[A-HJ-NP-Z2-9]{5}$/);
  });

  it("reintenta si el folio está duplicado", async () => {
    const db = conRespuestas(falla({ code: "23505" }), creado);
    await insertarPedido(db, {});
    assert.equal(db.consultas.length, 2);
  });

  it("se rinde tras 5 folios duplicados", async () => {
    const db = supabaseFalso(() => falla({ code: "23505" }));
    await assert.rejects(insertarPedido(db, {}), /folio único/);
    assert.equal(db.consultas.length, 5);
  });

  it("convierte el rechazo de cupón de la base en un 422", async () => {
    const db = conRespuestas(falla({ message: "CUPON_NO_DISPONIBLE" }));
    await assert.rejects(insertarPedido(db, {}), errorPedido(422, /agotó/));
  });

  it("propaga cualquier otro error sin reintentar", async () => {
    const db = conRespuestas(falla({ code: "23502", message: "columna nula" }));
    await assert.rejects(insertarPedido(db, {}), { code: "23502" });
    assert.equal(db.consultas.length, 1);
  });
});
