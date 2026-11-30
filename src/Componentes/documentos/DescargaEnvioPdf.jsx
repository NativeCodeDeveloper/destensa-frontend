"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { BOTON } from "@/Componentes/documentos/botones";

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const ICONO_DESCARGA = (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
  </svg>
);

const ICONO_CORREO = (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
  </svg>
);

/**
 * Salida simple de un documento sin firma electrónica: descargar el PDF o
 * enviarlo por correo al paciente (correo de la ficha, editable).
 *
 * generarPdf() devuelve el Blob del PDF (o null si falta algo).
 * enviarPorCorreo({ pdf, correo }) hace el envío y devuelve el correo enmascarado.
 */
export default function DescargaEnvioPdf({ generarPdf, enviarPorCorreo, nombreArchivo, correoInicial = "", deshabilitado = false }) {
  const [correo, setCorreo] = useState(correoInicial || "");
  const [ocupado, setOcupado] = useState(null); // null | "descargando" | "enviando"
  const editadoRef = useRef(false);

  // La ficha puede cargar el correo después del primer render: se toma mientras
  // el usuario no haya escrito uno propio.
  useEffect(() => {
    if (!editadoRef.current) setCorreo(correoInicial || "");
  }, [correoInicial]);

  async function obtenerPdf() {
    try {
      return await generarPdf();
    } catch (error) {
      console.error("[DescargaEnvioPdf]", error);
      toast.error("No se pudo generar el documento.");
      return null;
    }
  }

  async function descargar() {
    setOcupado("descargando");
    const pdf = await obtenerPdf();
    setOcupado(null);
    if (!pdf) return;
    const url = URL.createObjectURL(pdf);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `${nombreArchivo}.pdf`;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function enviar(evento) {
    evento.preventDefault();
    const destino = correo.trim();
    if (!CORREO_VALIDO.test(destino)) return toast.error("Ingresa un correo válido.");
    setOcupado("enviando");
    try {
      const pdf = await obtenerPdf();
      if (!pdf) return;
      const enviadoA = await enviarPorCorreo({ pdf, correo: destino });
      toast.success(`Consentimiento enviado a ${enviadoA || destino}`);
    } catch (error) {
      toast.error(error.message || "No se pudo enviar el correo.");
    } finally {
      setOcupado(null);
    }
  }

  const bloqueado = deshabilitado || Boolean(ocupado);

  return (
    <div className="font-system-apple @container space-y-3">
      <button type="button" onClick={descargar} disabled={bloqueado} className={`${BOTON.secundario} w-full @sm:w-auto`}>
        {ICONO_DESCARGA}
        {ocupado === "descargando" ? "Preparando…" : "Descargar PDF"}
      </button>

      <form onSubmit={enviar} className="flex flex-col gap-2 @sm:flex-row">
        <label htmlFor="correo-consentimiento" className="sr-only">Correo del paciente</label>
        <input
          id="correo-consentimiento"
          type="email"
          value={correo}
          onChange={(e) => {
            editadoRef.current = true;
            setCorreo(e.target.value);
          }}
          placeholder="correo@paciente.cl"
          className="h-11 min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 text-[14px] text-slate-900 outline-none transition focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/15"
        />
        <button type="submit" disabled={bloqueado} className={`${BOTON.primario} w-full @sm:w-auto`}>
          {ICONO_CORREO}
          {ocupado === "enviando" ? "Enviando…" : "Enviar por correo"}
        </button>
      </form>
    </div>
  );
}
