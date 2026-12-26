// Vistas previas de producto: metadatos y middleware.js
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { metaProducto, inyectarMeta } from "../src/utils/metaProducto.js";
import middleware, { config } from "../middleware.js";

const indice = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const peticion = (agente, id = ID) => new Request(`https://tienda.test/producto/${id}`, { headers: { "user-agent": agente } });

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

describe("middleware de producto", () => {
  const original = globalThis.fetch;
  afterEach(() => { globalThis.fetch = original; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY; });

  const preparar = (filas) => {
    process.env.SUPABASE_URL = "https://db.test";
    process.env.SUPABASE_ANON_KEY = "anon";
    globalThis.fetch = async (url) => String(url).includes("/rest/v1/")
      ? Response.json(filas)
      : new Response(indice, { headers: { "content-security-policy": "default-src 'self'", "content-type": "text/html" } });
  };

  it("solo intercepta /producto/:id", () => assert.equal(config.matcher, "/producto/:id"));

  it("no toca a las personas ni ids inválidos", async () => {
    preparar([{ nombre: "Taza" }]);
    assert.equal(await middleware(peticion("Mozilla/5.0 Chrome/120")), undefined);
    assert.equal(await middleware(peticion("WhatsApp/2.23", "abc")), undefined);
  });

  it("entrega metadatos del producto al robot y conserva el CSP", async () => {
    preparar([{ nombre: "Taza", descripcion: "Bonita", imagenes: ["fotos/taza 1.webp"] }]);
    const r = await middleware(peticion("WhatsApp/2.23"));
    assert.equal(r.headers.get("content-security-policy"), "default-src 'self'");
    const html = await r.text();
    assert.ok(html.includes("<title>Taza | PochaccaShop</title>"));
    assert.ok(html.includes("https://db.test/storage/v1/object/public/productos/fotos/taza%201.webp"));
  });

  it("deja pasar si el producto no existe o falla la consulta", async () => {
    preparar([]);
    assert.equal(await middleware(peticion("WhatsApp/2.23")), undefined);
    globalThis.fetch = async () => { throw new Error("sin red"); };
    assert.equal(await middleware(peticion("WhatsApp/2.23")), undefined);
  });
});
