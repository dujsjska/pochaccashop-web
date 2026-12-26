// api/_correo.js — Helper compartido (ESM). El guion bajo evita que Vercel lo exponga como ruta.
// Envía correos transaccionales con la API REST de Resend usando solo `fetch` (sin instalar paquetes).
//
// Variables de entorno:
//   RESEND_API_KEY   (obligatoria) API key de Resend. Si falta, NO se envía nada y se registra el error.
//   RESEND_FROM      (recomendada) Remitente, p. ej. "PochaccaShop <pedidos@tu-dominio.com>" (dominio verificado en Resend).
//                    Si falta se usa el remitente de pruebas de Resend (solo entrega al dueño de la cuenta de Resend).
//   RESEND_REPLY_TO  (opcional)    Correo al que responderá el cliente.
//   SITE_URL         (opcional)    URL pública de la tienda (por defecto https://pochaccashop-web.vercel.app).
//   SPEI_BANCO, SPEI_TITULAR, SPEI_CLABE   Datos para transferencia que se muestran en el correo SPEI.

const RESEND_URL = "https://api.resend.com/emails";
const FROM_PRUEBAS = "PochaccaShop <onboarding@resend.dev>";
const CORREO = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

const C = {
  azul: "#0B1B4A",
  dorado: "#FACC15",
  fondo: "#F4F6FB",
  texto: "#1F2937",
  suave: "#6B7280",
  borde: "#E5E7EB",
};
const FUENTE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const texto = (v) => String(v ?? "").trim();

/** Devuelve el correo normalizado (minúsculas) o null si no es válido. */
export function normalizarCorreo(v) {
  const c = texto(v).toLowerCase();
  return c.length > 0 && c.length <= 254 && CORREO.test(c) ? c : null;
}

/** Correo de la cuenta (Supabase Auth) de un cliente con sesión; null si es invitado o falla. */
export async function correoDeUsuario(supabase, userId) {
  if (!userId) return null;
  try {
    const { data, error } = await supabase.auth.admin.getUserById(userId);
    if (error) throw error;
    return normalizarCorreo(data?.user?.email);
  } catch (e) {
    console.error("correo: no se pudo leer el correo del usuario", e?.message ?? e);
    return null;
  }
}

/** Datos de transferencia desde variables de entorno (nada hardcodeado). */
export function datosSPEIdeEntorno() {
  return {
    banco: texto(process.env.SPEI_BANCO),
    titular: texto(process.env.SPEI_TITULAR),
    clabe: texto(process.env.SPEI_CLABE),
  };
}

/**
 * Envía un correo con Resend. NUNCA lanza: devuelve { ok, id?, omitido?, error? }.
 * `idempotencyKey` evita duplicados si la misma operación se reintenta (Resend la respeta ~24 h).
 */
export async function enviarCorreo({ to, subject, html, text, idempotencyKey }) {
  const destino = normalizarCorreo(to);
  if (!destino) return { ok: false, omitido: true, error: "destinatario inválido" };

  const apiKey = texto(process.env.RESEND_API_KEY);
  if (!apiKey) {
    console.error(`correo: falta RESEND_API_KEY; no se envió "${subject}"`);
    return { ok: false, omitido: true, error: "falta RESEND_API_KEY" };
  }

  let from = texto(process.env.RESEND_FROM);
  if (!from) {
    console.error(`correo: falta RESEND_FROM; se usa el remitente de pruebas ${FROM_PRUEBAS} (solo entrega al dueño de la cuenta de Resend)`);
    from = FROM_PRUEBAS;
  }

  const cuerpo = { from, to: [destino], subject, html, text };
  const replyTo = normalizarCorreo(process.env.RESEND_REPLY_TO);
  if (replyTo) cuerpo.reply_to = replyTo;

  const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
  if (idempotencyKey) headers["Idempotency-Key"] = String(idempotencyKey).slice(0, 256);

  try {
    const resp = await fetch(RESEND_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(8000),
    });
    const datos = await resp.json().catch(() => null);
    if (!resp.ok) {
      console.error(`correo: Resend respondió ${resp.status}: ${JSON.stringify(datos)}`);
      return { ok: false, error: datos?.message ?? `HTTP ${resp.status}` };
    }
    return { ok: true, id: datos?.id };
  } catch (e) {
    console.error("correo: fallo al llamar a Resend", e?.message ?? e);
    return { ok: false, error: e?.message ?? "error de red" };
  }
}

// ───────────────────────── Plantillas ─────────────────────────

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const dinero = (n) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n) || 0);

function layout({ preheader, titulo, cuerpo }) {
  const sitio = texto(process.env.SITE_URL) || "https://pochaccashop-web.vercel.app";
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${esc(titulo)}</title>
<style>
@media only screen and (max-width:620px){
  .cont{width:100%!important;border-radius:0!important}
  .pad{padding:22px 16px!important}
  .h1{font-size:20px!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:${C.fondo};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.fondo};">
<tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" class="cont" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#FFFFFF;border:1px solid ${C.borde};border-radius:14px;overflow:hidden;">
    <tr><td style="background:${C.azul};padding:22px 28px;font-family:${FUENTE};">
      <span style="font-size:22px;font-weight:800;color:#FFFFFF;letter-spacing:.3px;">Pochacca<span style="color:${C.dorado};">Shop</span></span>
    </td></tr>
    <tr><td style="background:${C.dorado};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
    <tr><td class="pad" style="padding:28px;font-family:${FUENTE};color:${C.texto};font-size:15px;line-height:1.55;">
      ${cuerpo}
    </td></tr>
    <tr><td style="background:${C.fondo};padding:18px 28px;font-family:${FUENTE};font-size:12px;line-height:1.5;color:${C.suave};text-align:center;">
      Gracias por comprar en <a href="${esc(sitio)}" style="color:${C.azul};font-weight:600;text-decoration:none;">PochaccaShop</a>.<br>
      Este es un correo automático de tu pedido.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

function bloqueFolio(folio) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;"><tr>
    <td style="background:${C.fondo};border:1px solid ${C.borde};border-radius:10px;padding:14px 16px;text-align:center;">
      <div style="font-size:12px;color:${C.suave};text-transform:uppercase;letter-spacing:1px;">Folio de tu pedido</div>
      <div style="font-size:26px;font-weight:800;color:${C.azul};letter-spacing:2px;margin-top:4px;">${esc(folio)}</div>
    </td></tr></table>`;
}

function tablaProductos(items) {
  const filas = items
    .map(
      (i) => `<tr>
      <td style="padding:10px 0;border-bottom:1px solid ${C.borde};font-size:14px;">${esc(i.nombre)}</td>
      <td align="center" style="padding:10px 8px;border-bottom:1px solid ${C.borde};font-size:14px;white-space:nowrap;">${esc(i.cantidad)}</td>
      <td align="right" style="padding:10px 0;border-bottom:1px solid ${C.borde};font-size:14px;white-space:nowrap;">${dinero(i.precio_unitario * i.cantidad)}</td>
    </tr>`
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 0;">
    <tr>
      <th align="left" style="padding:8px 0;border-bottom:2px solid ${C.azul};font-size:12px;color:${C.suave};text-transform:uppercase;letter-spacing:.8px;">Producto</th>
      <th align="center" style="padding:8px;border-bottom:2px solid ${C.azul};font-size:12px;color:${C.suave};text-transform:uppercase;letter-spacing:.8px;">Cant.</th>
      <th align="right" style="padding:8px 0;border-bottom:2px solid ${C.azul};font-size:12px;color:${C.suave};text-transform:uppercase;letter-spacing:.8px;">Importe</th>
    </tr>${filas}</table>`;
}

function tablaTotales({ subtotal, envio, total, etiquetaTotal, descuento, cupon }) {
  const fila = (a, b, fuerte) => `<tr>
      <td style="padding:5px 0;font-size:${fuerte ? 17 : 14}px;${fuerte ? `font-weight:800;color:${C.azul};` : ""}">${a}</td>
      <td align="right" style="padding:5px 0;font-size:${fuerte ? 17 : 14}px;${fuerte ? `font-weight:800;color:${C.azul};` : ""}">${b}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">
    ${fila("Subtotal", dinero(subtotal))}
    ${Number(descuento) > 0 ? fila(`Descuento (${esc(cupon)})`, `-${dinero(descuento)}`) : ""}
    ${fila("Envío", Number(envio) > 0 ? dinero(envio) : "Gratis")}
    <tr><td colspan="2" style="border-top:2px solid ${C.dorado};font-size:0;line-height:0;padding-top:6px;">&nbsp;</td></tr>
    ${fila(esc(etiquetaTotal), dinero(total), true)}
  </table>`;
}

function bloqueSPEI({ spei, folio, total }) {
  const s = spei ?? {};
  const completo = s.banco && s.titular && s.clabe;
  const fila = (k, v) => `<tr>
      <td style="padding:6px 0;font-size:13px;color:${C.suave};width:38%;vertical-align:top;">${k}</td>
      <td style="padding:6px 0;font-size:15px;font-weight:700;color:${C.azul};word-break:break-all;">${v}</td></tr>`;
  const datos = completo
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${fila("Banco", esc(s.banco))}
        ${fila("Titular", esc(s.titular))}
        ${fila("CLABE", `<span style="letter-spacing:1px;">${esc(s.clabe)}</span>`)}
        ${fila("Concepto", esc(folio))}
        ${fila("Monto exacto", dinero(total))}
      </table>`
    : `<p style="margin:0;font-size:14px;">Los datos bancarios aparecen en la pantalla de tu pedido. Usa como concepto el folio <strong>${esc(folio)}</strong> y transfiere el monto exacto de <strong>${dinero(total)}</strong>.</p>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;"><tr>
    <td style="border:1px solid ${C.borde};border-left:5px solid ${C.dorado};border-radius:10px;padding:16px 18px;background:#FFFFFF;">
      <div style="font-size:15px;font-weight:800;color:${C.azul};margin-bottom:8px;">Datos para tu transferencia SPEI</div>
      ${datos}
      <p style="margin:12px 0 0;font-size:13px;color:${C.suave};">Importante: escribe el folio <strong style="color:${C.azul};">${esc(folio)}</strong> como concepto de pago para identificar tu transferencia.</p>
    </td></tr></table>`;
}

function aTexto({ saludo, intro, folio, items, subtotal, envio, total, etiquetaTotal, extra, descuento, cupon }) {
  const lineas = items.map((i) => `- ${i.nombre} x${i.cantidad}: ${dinero(i.precio_unitario * i.cantidad)}`);
  return [
    saludo,
    "",
    intro,
    "",
    `Folio: ${folio}`,
    "",
    "Productos:",
    ...lineas,
    "",
    `Subtotal: ${dinero(subtotal)}`,
    ...(Number(descuento) > 0 ? [`Descuento (${cupon}): -${dinero(descuento)}`] : []),
    `Envío: ${Number(envio) > 0 ? dinero(envio) : "Gratis"}`,
    `${etiquetaTotal}: ${dinero(total)}`,
    ...(extra ? ["", extra] : []),
    "",
    "PochaccaShop",
  ].join("\n");
}

const primerNombre = (n) => texto(n).split(" ")[0] || "";

// Solo los pedidos con cupón se cancelan solos (expirar_pedidos_pendientes en la base)
const PLAZO_CUPON = "Tienes 24 horas para transferir. Si no recibimos tu pago, el pedido se cancela y tu cupón se libera.";

/** Correo al registrar un pedido pagado por transferencia SPEI. Devuelve { subject, html, text }. */
export function plantillaPedidoSPEI({ folio, nombre, items, subtotal, envio, total, spei, descuento, cupon }) {
  const hola = primerNombre(nombre) ? `¡Hola ${esc(primerNombre(nombre))}!` : "¡Hola!";
  const cuerpo = `
    <h1 class="h1" style="margin:0 0 8px;font-size:24px;color:${C.azul};">${hola} Recibimos tu pedido</h1>
    <p style="margin:0;">Para completarlo, realiza tu transferencia SPEI. Tu pedido se procesará cuando confirmemos el pago.</p>
    ${cupon ? `<p style="margin:10px 0 0;font-weight:700;">${PLAZO_CUPON}</p>` : ""}
    ${bloqueFolio(folio)}
    ${bloqueSPEI({ spei, folio, total })}
    <h2 style="margin:26px 0 0;font-size:16px;color:${C.azul};">Resumen de tu pedido</h2>
    ${tablaProductos(items)}
    ${tablaTotales({ subtotal, envio, total, descuento, cupon, etiquetaTotal: "Total a transferir" })}`;
  const s = spei ?? {};
  const extra = [
    "Datos para tu transferencia SPEI:",
    s.banco ? `Banco: ${s.banco}` : null,
    s.titular ? `Titular: ${s.titular}` : null,
    s.clabe ? `CLABE: ${s.clabe}` : null,
    `Concepto: ${folio} (usa el folio como concepto de pago)`,
    `Monto exacto: ${dinero(total)}`,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    subject: `Pedido ${folio} recibido — realiza tu transferencia SPEI`,
    html: layout({
      preheader: `Folio ${folio}. Transfiere ${dinero(total)} usando el folio como concepto.`,
      titulo: `Pedido ${folio}`,
      cuerpo,
    }),
    text: aTexto({
      saludo: primerNombre(nombre) ? `¡Hola ${primerNombre(nombre)}!` : "¡Hola!",
      intro: `Recibimos tu pedido. Realiza tu transferencia SPEI para completarlo.${cupon ? ` ${PLAZO_CUPON}` : ""}`,
      folio,
      items,
      subtotal,
      envio,
      total,
      descuento,
      cupon,
      etiquetaTotal: "Total a transferir",
      extra,
    }),
  };
}

/** Correo al confirmarse el pago (Mercado Pago). Devuelve { subject, html, text }. */
export function plantillaPagoConfirmado({ folio, nombre, items, subtotal, envio, total, descuento, cupon }) {
  const hola = primerNombre(nombre) ? `¡Hola ${esc(primerNombre(nombre))}!` : "¡Hola!";
  const cuerpo = `
    <h1 class="h1" style="margin:0 0 8px;font-size:24px;color:${C.azul};">${hola} ¡Pago confirmado!</h1>
    <p style="margin:0;">Recibimos tu pago y tu pedido ya está en proceso. ¡Gracias por tu compra!</p>
    ${bloqueFolio(folio)}
    <h2 style="margin:22px 0 0;font-size:16px;color:${C.azul};">Resumen de tu compra</h2>
    ${tablaProductos(items)}
    ${tablaTotales({ subtotal, envio, total, descuento, cupon, etiquetaTotal: "Total pagado" })}`;
  return {
    subject: `Pago confirmado — pedido ${folio}`,
    html: layout({
      preheader: `Recibimos tu pago de ${dinero(total)}. Folio ${folio}.`,
      titulo: `Pago confirmado ${folio}`,
      cuerpo,
    }),
    text: aTexto({
      saludo: primerNombre(nombre) ? `¡Hola ${primerNombre(nombre)}!` : "¡Hola!",
      intro: "¡Pago confirmado! Tu pedido ya está en proceso.",
      folio,
      items,
      subtotal,
      envio,
      total,
      descuento,
      cupon,
      etiquetaTotal: "Total pagado",
    }),
  };
}
