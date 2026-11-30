/* Envío por correo del consentimiento informado SIN firma electrónica (dashboard).
 * El PDF se genera en el navegador y el backend solo lo reenvía al correo
 * indicado: no firma, no pide código OTP ni guarda el documento. */

import { fetchConCarga } from "@/lib/fetchConCarga";

const API = process.env.NEXT_PUBLIC_API_URL;

const MENSAJES = {
  correoInvalido: "El correo no es válido.",
  archivoInvalido: "No se pudo adjuntar el documento.",
  servicioOcupado: "El servicio de correo no respondió. Inténtalo en unos minutos.",
  sinPermiso: "Tu perfil no puede enviar documentos clínicos.",
};

/** Devuelve el correo enmascarado al que se envió. Lanza Error con mensaje legible. */
export async function enviarConsentimientoPorCorreo({ pdf, correo, nombrePaciente }) {
  const datos = new FormData();
  datos.append("pdf", pdf, "consentimiento-informado.pdf");
  datos.append("correo", correo);
  datos.append("nombrePaciente", nombrePaciente || "");

  let res;
  try {
    res = await fetchConCarga(`${API}/consentimientos/enviarPdfCorreo`, { method: "POST", body: datos });
  } catch {
    throw new Error("Sin conexión con el servidor.");
  }
  const respuesta = await res.json().catch(() => null);
  if (!res.ok || respuesta?.message !== true) {
    throw new Error(MENSAJES[respuesta?.message] ?? "No se pudo enviar el correo.");
  }
  return respuesta.enviadoA;
}
