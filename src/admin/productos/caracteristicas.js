// src/admin/productos/caracteristicas.js — secciones y filas de características

const uid = () => Math.random().toString(36).slice(2);
export const filaVacia = () => ({ id: uid(), nombre: "", valor: "" });
export const seccionNueva = (titulo = "") => ({ id: uid(), titulo, items: [filaVacia()] });
export const SUGERIDAS = ["Características principales", "Peso y dimensiones", "Otros"];
export const leerSecciones = (c) =>
  (Array.isArray(c) ? c : []).map((s) => ({
    id: uid(),
    titulo: s?.titulo || "",
    items: (Array.isArray(s?.items) ? s.items : []).map((i) => ({ id: uid(), nombre: String(i?.nombre ?? ""), valor: String(i?.valor ?? "") })),
  }));
