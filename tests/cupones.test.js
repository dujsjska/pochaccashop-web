import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluarCupon, consultarCupon, normalizarCodigo, rechazoDeBase, MINIMO_COBRO } from "../api/_cupones.js";
import { supabaseFalso } from "./supabaseFalso.js";

const cupon = (extra = {}) => ({
  codigo: "HOLA10", activo: true, tipo: "porcentaje", valor: 10, minimo_compra: 0,
  limite_usos: null, usos_actuales: 0, limite_usos_por_cliente: null,
  fecha_expiracion: null, created_at: "2026-01-01T00:00:00Z", ...extra,
});

describe("evaluarCupon", () => {
  it("calcula descuento por porcentaje y por monto fijo", () => {
    assert.equal(evaluarCupon(cupon(), 250).descuento, 25);
    assert.equal(evaluarCupon(cupon({ tipo: "monto", valor: 50 }), 250).descuento, 50);
    assert.equal(evaluarCupon(cupon({ valor: 15 }), 33.33).descuento, 5);
  });

  it("siempre deja un cobro mínimo", () => {
    const r = evaluarCupon(cupon({ tipo: "monto", valor: 500 }), 100);
    assert.equal(r.descuento, 100 - MINIMO_COBRO);
    assert.equal(evaluarCupon(cupon(), MINIMO_COBRO).valido, false);
  });

  const rechazos = [
    ["inexistente", null, /no existe/],
    ["inactivo", cupon({ activo: false }), /no está activo/],
    ["vencido", cupon({ fecha_expiracion: "2000-01-01T00:00:00Z" }), /venció/],
    ["agotado", cupon({ limite_usos: 3, usos_actuales: 3 }), /límite/],
    ["bajo el mínimo", cupon({ minimo_compra: 300 }), /Compra mínima/],
  ];
  for (const [caso, c, patron] of rechazos) {
    it(`rechaza: ${caso}`, () => {
      const r = evaluarCupon(c, 200);
      assert.equal(r.valido, false);
      assert.equal(r.descuento, 0);
      assert.match(r.mensaje, patron);
    });
  }

  it("acepta en los bordes: mínimo exacto, vigente y con usos libres", () => {
    const c = cupon({ minimo_compra: 200, fecha_expiracion: "2999-01-01T00:00:00Z", limite_usos: 3, usos_actuales: 2 });
    assert.equal(evaluarCupon(c, 200).valido, true);
  });
});

describe("consultarCupon", () => {
  const base = (c, pedidos = []) => supabaseFalso(({ tabla }) =>
    ({ data: tabla === "cupones" ? c : pedidos, error: null }));

  it("no consulta la base si el código tiene formato inválido", async () => {
    const db = base(cupon());
    const r = await consultarCupon(db, "a'; --", 100);
    assert.equal(r.valido, false);
    assert.equal(db.consultas.length, 0);
  });

  it("normaliza el código antes de buscarlo", async () => {
    const db = base(cupon());
    const r = await consultarCupon(db, " hola 10 ", 100);
    assert.equal(r.codigo, "HOLA10");
    assert.equal(r.descuento, 10);
    assert.deepEqual(db.consultas[0].operaciones.find(([op]) => op === "eq"), ["eq", "codigo", "HOLA10"]);
  });

  it("aplica el límite por cliente y nombra el pedido sin pagar", async () => {
    const c = cupon({ limite_usos_por_cliente: 1 });
    const pendiente = await consultarCupon(base(c, [{ folio: "PS-ABCDE", estado: "pendiente" }]), "HOLA10", 100, { usuario: "u1" });
    assert.equal(pendiente.valido, false);
    assert.match(pendiente.mensaje, /PS-ABCDE/);
    const pagado = await consultarCupon(base(c, [{ folio: "PS-ABCDE", estado: "pagado" }]), "HOLA10", 100, { usuario: "u1" });
    assert.match(pagado.mensaje, /máximo de veces/);
    assert.equal((await consultarCupon(base(c), "HOLA10", 100, { usuario: "u1" })).valido, true);
  });

  it("al reintentar un pedido, su propio uso no cuenta en contra", async () => {
    const db = base(cupon({ limite_usos: 1, usos_actuales: 1 }));
    assert.equal((await consultarCupon(db, "HOLA10", 100)).valido, false);
    assert.equal((await consultarCupon(db, "HOLA10", 100, { pedidoPropio: "p1" })).valido, true);
  });

  it("propaga errores de la base", async () => {
    const db = supabaseFalso(() => ({ data: null, error: { code: "08006" } }));
    await assert.rejects(consultarCupon(db, "HOLA10", 100), { code: "08006" });
  });
});

describe("utilidades de cupón", () => {
  it("normalizarCodigo tolera vacíos", () => {
    assert.equal(normalizarCodigo(undefined), "");
    assert.equal(normalizarCodigo(" ab c "), "ABC");
  });

  it("rechazoDeBase solo traduce los errores de cupón", () => {
    assert.match(rechazoDeBase({ message: "CUPON_LIMITE_CLIENTE" }), /máximo/);
    assert.match(rechazoDeBase({ message: "CUPON_NO_DISPONIBLE" }), /agotó/);
    assert.equal(rechazoDeBase({ message: "otro" }), null);
    assert.equal(rechazoDeBase(null), null);
  });
});
