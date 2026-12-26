// src/tienda/ModalPolitica.jsx
import { Modal } from "../components/VistaRapidaModal";
import { POLITICAS } from "../config/tienda";

export default function ModalPolitica({ politica, cerrar }) {
  return (
    <Modal cerrar={cerrar}>
      <div className="p-8">
        <h3 className="mb-3 text-xl font-extrabold">{politica}</h3>
        <p className="text-slate-600">{POLITICAS[politica]}</p>
      </div>
    </Modal>
  );
}
