// src/tienda/DatosContacto.jsx
import { CONTACTO } from "../config/tienda";

export default function DatosContacto() {
  const enlaces = [
    CONTACTO.whatsapp && ["WhatsApp", `https://wa.me/${CONTACTO.whatsapp}`],
    CONTACTO.correo && [CONTACTO.correo, `mailto:${CONTACTO.correo}`],
    CONTACTO.mercadoLibre && ["Tienda en Mercado Libre", CONTACTO.mercadoLibre],
  ].filter(Boolean);
  if (!enlaces.length) return <p>Encuéntranos en Mercado Libre como <b>POCHACCA2013</b>.</p>;
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {enlaces.map(([texto, url]) => <a key={url} href={url} target="_blank" rel="noreferrer" className="font-semibold underline">{texto}</a>)}
    </div>
  );
}
