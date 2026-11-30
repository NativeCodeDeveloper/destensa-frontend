/**
 * bloqueos.js
 * Expansión de bloqueos multi-día en segmentos por día — compartida por el
 * calendario (vistas semana/día de react-big-calendar) y por la vista
 * panorámica diaria.
 */

/**
 * Expande cada bloqueo en un segmento por cada día que abarca, usando el MISMO
 * horario (horaInicio → horaFinalizacion) en todos los días del rango. Cada
 * segmento cae en la grilla horaria (allDay: false) en vez de la fila de día
 * completo.
 *
 * Devuelve eventos en el formato que consumen react-big-calendar y la vista
 * panorámica: { id_bloqueo, title, start, end, allDay, tipo, resource }.
 */
export function expandirBloqueosPorDia(bloqueos) {
    const resultado = [];
    for (const bloqueo of bloqueos ?? []) {
        const horaIni = bloqueo.horaInicio ?? "00:00:00";
        const horaFin = bloqueo.horaFinalizacion ?? "23:59:00";
        const fechaIniStr = (bloqueo.fechaInicio ?? "").slice(0, 10);
        const fechaFinStr = (bloqueo.fechaFinalizacion ?? "").slice(0, 10);

        const primerDia = new Date(fechaIniStr + "T00:00:00");
        const ultimoDia = new Date(fechaFinStr + "T00:00:00");

        if (isNaN(primerDia.getTime()) || isNaN(ultimoDia.getTime())) continue;

        let cursor = new Date(primerDia);
        while (cursor <= ultimoDia) {
            const y = cursor.getFullYear();
            const m = String(cursor.getMonth() + 1).padStart(2, "0");
            const d = String(cursor.getDate()).padStart(2, "0");
            const fechaDia = `${y}-${m}-${d}`;

            resultado.push({
                id_bloqueo: bloqueo.id_bloqueo,
                title: bloqueo.motivo || "Sin motivo",
                start: new Date(`${fechaDia}T${horaIni}`),
                end: new Date(`${fechaDia}T${horaFin}`),
                allDay: false,
                tipo: "bloqueo",
                resource: bloqueo,
            });

            cursor = new Date(y, cursor.getMonth(), cursor.getDate() + 1, 0, 0, 0);
        }
    }
    return resultado;
}
