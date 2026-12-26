// Vistas previas de producto: metadatos, función y regla de vercel.json
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { metaProducto, inyectarMeta } from "../src/utils/metaProducto.js";
import handler from "../api/cp.js";

const indice = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const respuesta = () => ({
  codigo: 0, cuerpo: "", cabeceras: {},
  setHeader(k, v) { this.cabeceras[k.toLowerCase()] = v; },
  status(c) { this.codigo = c; return this; },
  send(x) { this.cuerpo = x; return this; },
});

describe("metaProducto", () => {
  it("recorta la descripción y tiene texto de respaldo", () => {
    assert.equal(metaProducto({ nombre: " Taza ", descripcion: "a\n  b" }).titulo, "Taza | PochaccaShop");
    assert.equal(metaProducto({ nombre: "Taza", descripcion: "a\n  b" }).descripcion, "a b");
    assert.equal(metaProducto({ nombre: "Taza", descripcion: "x".repeat(300) }).descripcion.length, 158);
    assert.match(metaProducto({ nombre: "Taza" }).descripcion, /PochaccaShop/);
  });

  it("sustituye las etiquetas sin duplicarlas y escapa el contenido", () => {
    const html = inyectarMeta(indice, { titulo: 'Taza "$&" <b>', descripcion: "d", url: "https://x/p", imagen: "https://x/i.png" });
    assert.equal(html.match(/<title>/g).length, 1);
    assert.equal(html.match(/og:title/g).length, 1);
    assert.equal(html.match(/name="description"/g).length, 1);
    assert.ok(!html.includes("<b>"));
    assert.ok(!html.includes("og:image:width"));
    assert.ok(html.includes("Taza &#34;$&#38;&#34;"));
    assert.ok(html.includes('<div id="root">'));
  });
});

describe("vista previa de producto (api/cp.js?og=)", () => {
  const original = globalThis.fetch;
  afterEach(() => { globalThis.fetch = original; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY; });

  const pedir = async (og, filas) => {
    process.env.SUPABASE_URL = "https://db.test";
    process.env.SUPABASE_ANON_KEY = "anon";
    globalThis.fetch = async (url) => (String(url).includes("/rest/v1/") ? Response.json(filas) : new Response(indice));
    const res = respuesta();
    await handler({ method: "GET", query: { og } }, res);
    return res;
  };

  it("entrega los metadatos del producto", async () => {
    const r = await pedir(ID, [{ nombre: "Taza", descripcion: "Bonita", imagenes: ["fotos/taza 1.webp"] }]);
    assert.equal(r.codigo, 200);
    assert.match(r.cabeceras["content-type"], /text\/html/);
    assert.ok(r.cuerpo.includes("<title>Taza | PochaccaShop</title>"));
    assert.ok(r.cuerpo.includes("https://db.test/storage/v1/object/public/productos/fotos/taza%201.webp"));
  });

  it("entrega la página general si el id es inválido o no existe", async () => {
    assert.equal((await pedir("abc", [{ nombre: "Taza" }])).cuerpo, indice);
    assert.equal((await pedir(ID, [])).cuerpo, indice);
  });
});

describe("despliegue en Vercel", () => {
  const [regla] = vercel.rewrites;
  const robot = new RegExp(`^${regla.has[0].value}$`);

  it("solo los robots de vista previa van a la función", () => {
    assert.equal(regla.destination, "/api/cp?og=$1");
    assert.match("WhatsApp/2.23.20 A", robot);
    assert.match("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", robot);
    assert.doesNotMatch("Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537.36", robot);
  });

  it("no usa /? tras una barra o grupo (Vercel rechaza el patrón)", () => {
    for (const { source } of [...vercel.rewrites, ...vercel.headers]) assert.doesNotMatch(source, /\/\?($|[^)])/);
  });

  it("no pasa de las 12 funciones del plan Hobby", () => {
    const funciones = readdirSync(new URL("../api/", import.meta.url)).filter((f) => !f.startsWith("_"));
    assert.ok(funciones.length <= 12, funciones.join(", "));
    assert.ok(!readdirSync(new URL("../", import.meta.url)).some((f) => /^(middleware|proxy)\.[jt]s$/.test(f)));
  });
});
