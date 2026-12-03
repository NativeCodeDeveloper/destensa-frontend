// Formatos de presentación del flujo público de reserva.

const NOMBRES_MES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

const DIAS_SEMANA_LARGOS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

// Un tratamiento sin precio (0 o sin dato) no lo muestra: se devuelve cadena
// vacía y cada pantalla decide no renderizar el bloque del precio.
function formatearPrecio(valor) {
    const numero = Number(valor || 0);
    return numero > 0 ? `$${numero.toLocaleString("es-CL")}` : "";
}

function formatearDuracion(minutos) {
    const total = Number(minutos || 0);
    const horas = Math.floor(total / 60);
    const resto = total % 60;
    if (!horas) return `${resto} min`;
    return resto ? `${horas} h ${resto} min` : `${horas} h`;
}

/** "14:30" + 45 → "15:15". */
function sumarMinutos(hora, minutos) {
    const [h, m] = hora.split(":").map(Number);
    const total = h * 60 + m + Number(minutos || 0);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Índice del día de semana de una clave civil "AAAA-MM-DD": 0 = lunes … 6 = domingo. */
function diaSemanaClave(clave) {
    const [anio, mes, dia] = clave.split("-").map(Number);
    return (new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay() + 6) % 7;
}

/** "2026-12-03" → "jueves 3 de diciembre de 2026". */
function fechaLarga(clave) {
    const [anio, mes, dia] = clave.split("-");
    return `${DIAS_SEMANA_LARGOS[diaSemanaClave(clave)]} ${Number(dia)} de ${NOMBRES_MES[Number(mes) - 1]} de ${anio}`;
}

export { NOMBRES_MES, diaSemanaClave, fechaLarga, formatearDuracion, formatearPrecio, sumarMinutos };
