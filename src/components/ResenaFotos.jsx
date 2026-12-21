import { useEffect, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { supabase } from "../lib/supabase";

const BUCKET = "resenas-fotos";
const foco = "focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-300/60";

// Reduce a máx. 1280 px y convierte a JPEG antes de subir
async function comprimir(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
  if (!blob || blob.size > 3 * 1024 * 1024) throw new Error("tamaño");
  return blob;
}

export async function borrarFotos(urls) {
  const rutas = urls.map((u) => u.split(`/${BUCKET}/`)[1]).filter(Boolean);
  if (rutas.length) await supabase.storage.from(BUCKET).remove(rutas);
}

export async function subirFotos(blobs, userId) {
  const urls = [];
  try {
    for (const blob of blobs) {
      const ruta = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from(BUCKET).upload(ruta, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      urls.push(supabase.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl);
    }
  } catch (e) {
    await borrarFotos(urls);
    throw e;
  }
  return urls;
}

// fotos: [{ url, blob? }] (sin blob = ya publicada)
export function SelectorFotos({ fotos, setFotos, avisar, ocupado, setOcupado }) {
  const elegir = async (e) => {
    const files = [...e.target.files].slice(0, 3 - fotos.length);
    e.target.value = "";
    setOcupado(true);
    avisar("");
    for (const f of files) {
      try {
        if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) throw new Error("tipo");
        const blob = await comprimir(f);
        setFotos((l) => (l.length < 3 ? [...l, { blob, url: URL.createObjectURL(blob) }] : l));
      } catch {
        avisar("Usa imágenes JPG, PNG o WebP.");
      }
    }
    setOcupado(false);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {fotos.map((f, i) => (
        <span key={f.url} className="relative">
          <img src={f.url} alt={`Foto ${i + 1}`} className="h-16 w-16 rounded-xl object-cover" />
          <button type="button" disabled={ocupado} aria-label={`Quitar foto ${i + 1}`} onClick={() => setFotos((l) => l.filter((x) => x !== f))} className={`absolute -right-1.5 -top-1.5 rounded-full bg-[#0B1D3A] p-0.5 text-white ${foco}`}><X size={14} /></button>
        </span>
      ))}
      {fotos.length < 3 && (
        <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-pink-300 bg-white text-[0.65rem] font-bold text-[#0B1D3A] focus-within:ring-4 focus-within:ring-sky-300/60">
          <ImagePlus size={20} aria-hidden="true" />{ocupado ? "…" : "Fotos"}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={ocupado} onChange={elegir} className="sr-only" />
        </label>
      )}
    </div>
  );
}

export function FotosResena({ urls }) {
  const [abierta, setAbierta] = useState(null);
  useEffect(() => {
    if (!abierta) return;
    const esc = (e) => e.key === "Escape" && setAbierta(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [abierta]);
  if (!urls?.length) return null;
  return (
    <div className="mt-2 flex gap-2">
      {urls.map((u, i) => (
        <button key={u} onClick={() => setAbierta(u)} aria-label={`Ampliar foto ${i + 1}`} className={`rounded-xl ${foco}`}>
          <img src={u} alt="" loading="lazy" className="h-20 w-20 rounded-xl border border-slate-200 object-cover" />
        </button>
      ))}
      {abierta && (
        <div role="dialog" aria-modal="true" aria-label="Foto de la opinión" onClick={() => setAbierta(null)} className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1D3A]/90 p-4">
          <img src={abierta} alt="Foto de la opinión ampliada" className="max-h-full max-w-full rounded-2xl object-contain" />
          <button autoFocus aria-label="Cerrar" className={`absolute right-4 top-4 rounded-full bg-white p-2 ${foco}`}><X size={22} /></button>
        </div>
      )}
    </div>
  );
}
