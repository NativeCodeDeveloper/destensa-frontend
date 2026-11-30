/**
 * estadosReserva.js
 * Clave de filtro por estado de reserva — una sola implementación para el
 * calendario (vista mes/semana/día/agenda) y la vista panorámica diaria.
 * Los chips de StatusFilterChips emiten estados "limpios"; las reservas
 * guardadas en BD pueden traer variantes ("no asistio", "reservado", etc.).
 */

/**
 * Clave comparable de un estado: minúsculas, sin acentos, sin espacios y con
 * las variantes históricas unificadas a su estado canónico.
 */
export function claveEstadoReserva(estado = "") {
    const base = String(estado ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, "");
    if (base === "noasistio" || base === "noasistste") return "noasiste";
    if (base === "reservado") return "reservada";
    if (base === "confirmado") return "confirmada";
    if (base === "anulado") return "anulada";
    return base;
}

/**
 * true si la reserva pasa los chips de estado activos ([] = todos visibles).
 * Igual que en la grilla del calendario: los estados fuera del filtro se
 * atenúan, no desaparecen — el ocultamiento lo resuelve quien renderiza.
 */
export function reservaVisibleConFiltros(estado, filtros = []) {
    if (!Array.isArray(filtros) || filtros.length === 0) return true;
    const clave = claveEstadoReserva(estado ?? "reservada");
    return filtros.some((filtro) => claveEstadoReserva(filtro) === clave);
}
