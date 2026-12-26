// Comprobaciones alrededor del cobro: total mostrado, reserva de stock, pedido reutilizable y Mercado Pago
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { cambioDeTotal } from "../api/_total.js";
import { reservarStock, HORAS_RESERVA } from "../api/_reserva.js";
import { buscarPedidoPendiente } from "../api/_pedidoPendiente.js";
import { firmaValida, normalizarOrden, normalizarPago } from "../api/_mp.js";
import { supabaseFalso } from "./supabaseFalso.js";

describe("cambioDeTotal", () => {
  it("no avisa si coincide al centavo o si no se envió", () => {
    assert.equal(cambioDeTotal({ total_esperado: 0.1 + 0.2 }, 0.3), null);
    assert.equal(cambioDeTotal({}, 100), null);
    assert.equal(cambioDeTotal('{"total_esperado":100}', 100), null);
  });

  it("devuelve TOTAL_CAMBIO con el total del servidor", () => {
    const r = cambioDeTotal({ total_esperado: 100 }, 199);
    assert.equal(r.ok, false);
    assert.equal(r.codigo, "TOTAL_CAMBIO");
    assert.equal(r.total, 199);
    assert.match(r.error, /199\.00/);
  });
});

describe("reservarStock", () => {
  const conRpc = (respuesta) => supabaseFalso(null, () => respuesta);
  const lineas = [{ producto_id: "P1", titulo: "Libreta" }, { producto_id: "P2", variante_id: "V1", titulo: "Pluma — Azul" }];

  it("devuelve null al apartar y manda las horas según el método", async () => {
    const db = conRpc({ data: { ok: true }, error: null });
    assert.equal(await reservarStock(db, "ped1", "spei", lineas), null);
    assert.deepEqual(db.llamadasRpc[0], ["reservar_stock_pedido", { p_pedido: "ped1", p_horas: HORAS_RESERVA.spei }]);
  });

  it("describe lo que falta", async () => {
    const db = conRpc({
      data: { ok: false, faltantes: [{ producto_id: "p1", disponible: 0 }, { producto_id: "p2", variante_id: "v1", disponible: 2 }] },
      error: null,
    });
    assert.equal(await reservarStock(db, "ped1", "tarjeta", lineas), "Libreta: agotado; Pluma — Azul: solo quedan 2");
  });

  it("lanza si la base falla", async () => {
    await assert.rejects(reservarStock(conRpc({ data: null, error: { code: "X" } }), "p", "spei", lineas), { code: "X" });
  });
});

describe("buscarPedidoPendiente", () => {
  const lineas = [
    { producto_id: "a", cantidad: 1, precio_unitario: 10 },
    { producto_id: "b", variante_id: "v", cantidad: 2, precio_unitario: 20 },
  ];
  const base = (partidas, cupon_codigo = null) => supabaseFalso(({ tabla }) => ({
    data: tabla === "pedidos"
      ? [{ id: "1", folio: "PS-AAAAA", cupon_codigo }]
      : partidas.map((p) => ({ pedido_id: "1", ...p })),
    error: null,
  }));
  const buscar = (db, extra = {}) => buscarPedidoPendiente(db, { user_id: "u", lineas, cupon_codigo: "", ...extra });

  it("reutiliza el pedido con las mismas líneas en cualquier orden", async () => {
    assert.equal((await buscar(base([...lineas].reverse()))).folio, "PS-AAAAA");
  });

  it("no lo reutiliza si cambió la cantidad, el precio o el cupón", async () => {
    assert.equal(await buscar(base([lineas[0], { ...lineas[1], cantidad: 3 }])), null);
    assert.equal(await buscar(base([lineas[0], { ...lineas[1], precio_unitario: 19 }])), null);
    assert.equal(await buscar(base(lineas, "HOLA10")), null);
  });
});

describe("Mercado Pago (sin red)", () => {
  afterEach(() => { delete process.env.MP_WEBHOOK_SECRET; });

  const firmada = (secreto, id = "ORD123") => {
    const v1 = createHmac("sha256", secreto).update(`id:${id.toLowerCase()};request-id:req-1;ts:100;`).digest("hex");
    return { headers: { "x-signature": `ts=100,v1=${v1}`, "x-request-id": "req-1" }, query: { "data.id": id } };
  };

  it("valida la firma del webhook cuando hay secreto", () => {
    process.env.MP_WEBHOOK_SECRET = "secreto-de-prueba";
    assert.equal(firmaValida(firmada("secreto-de-prueba")), true);
    assert.equal(firmaValida(firmada("otro-secreto")), false);
    assert.equal(firmaValida({ ...firmada("secreto-de-prueba"), query: { "data.id": "ORD999" } }), false);
    assert.equal(firmaValida({ headers: {}, query: {} }), false);
  });

  it("sin secreto configurado no exige firma", () => {
    delete process.env.MP_WEBHOOK_SECRET;
    assert.equal(firmaValida({ headers: {}, query: {} }), true);
  });

  it("normaliza órdenes y pagos", () => {
    const orden = normalizarOrden({ id: "ORD1", status: "Processed", external_reference: "PS-AAAAA", total_amount: "50.00" }, "x");
    assert.deepEqual([orden.aprobado, orden.cerrado, orden.monto, orden.folio], [true, false, 50, "PS-AAAAA"]);
    assert.equal(normalizarOrden({ status: "expired" }, "x").cerrado, true);
    const pago = normalizarPago({ status: "pending", transaction_amount: 10 }, "77");
    assert.deepEqual([pago.aprobado, pago.monto, pago.referencia], [false, 10, "77"]);
  });
});
