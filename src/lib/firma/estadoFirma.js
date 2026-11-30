/* Interruptor de la firma electrónica (FES) de esta instancia.
 *
 * Destensa no usa firma electrónica: en true se ocultan en toda la plataforma la
 * FES, la aceptación del paciente por código (OTP por correo o WhatsApp) y la
 * bandeja "Documentos por firmar". Los documentos se descargan, se envían por
 * correo o se imprimen para firmar de puño y letra.
 *
 * Nada se borra: para reactivar la firma, dejar en false (y en el backend quitar
 * FIRMA_HABILITADA=0 del .env). Módulo sin dependencias: lo importa también el
 * middleware a través de dashboard-access. */
export const FES_DESACTIVADA = true;
