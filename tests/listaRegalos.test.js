import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { conciliar, limpiarLista } from "../src/utils/listaRegalos.js";

const base = { userId: "ana", dueno: null, pendiente: false, local: {}, remota: {} };

describe("conciliar la lista de regalos", () => {
  it("suma la lista de invitado a la de la cuenta", () => {
    assert.deepEqual(conciliar({ ...base, local: { a: 3, b: 1 }, remota: { a: 1, c: 2 } }), { lista: { a: 3, b: 1, c: 2 }, subir: true });
  });
  it("sin cambios locales manda la cuenta (lo quitado en otro equipo no revive)", () => {
    assert.deepEqual(conciliar({ ...base, dueno: "ana", local: { a: 1 }, remota: {} }), { lista: {}, subir: false });
  });
  it("con cambios sin subir manda el navegador", () => {
    assert.deepEqual(conciliar({ ...base, dueno: "ana", pendiente: true, local: { a: 2 }, remota: { b: 1 } }), { lista: { a: 2 }, subir: true });
  });
  it("no mezcla la lista de otra cuenta", () => {
    assert.deepEqual(conciliar({ ...base, dueno: "beto", pendiente: true, local: { a: 2 }, remota: { b: 1 } }), { lista: { b: 1 }, subir: false });
  });
  it("descarta datos inválidos", () => {
    assert.deepEqual(limpiarLista({ a: "2", b: -1, c: "x", d: 5000 }), { a: 2, d: 999 });
    assert.deepEqual(limpiarLista([1, 2]), {});
    assert.deepEqual(limpiarLista(null), {});
  });
});
