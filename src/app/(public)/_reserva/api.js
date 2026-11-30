// Llamadas del flujo público de reserva. Cada función lanza ErrorReserva ante
// una falla, así la vista distingue "error de consulta" de "sin resultados".
// El paciente nunca elige box: el backend asigna uno libre al confirmar.
const API = process.env.NEXT_PUBLIC_API_URL;

class ErrorReserva extends Error {
    constructor(codigo, status) {
        super(codigo);
        this.codigo = codigo;
        this.status = status;
    }
}

async function pedir(ruta, { metodo = "GET", cuerpo } = {}) {
    let res;
    try {
        res = await fetch(`${API}${ruta}`, {
            method: metodo,
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        });
    } catch {
        throw new ErrorReserva("sinConexion", 0);
    }
    const datos = await res.json().catch(() => null);
    if (!res.ok) throw new ErrorReserva(datos?.message || "serverError", res.status);
    return datos;
}

/** Tratamientos (tarifas activas) con su categoría, duración y precio. */
async function obtenerTratamientos() {
    const datos = await pedir("/tarifasProfesional/seleccionarTodasTarifasConNombres");
    return Array.isArray(datos) ? datos : [];
}

/** Horas de inicio con al menos un box libre para el tratamiento y la fecha. */
async function obtenerHorasDisponibles({ idCategoriaAtencion, idTarifa, fecha }) {
    const datos = await pedir("/categoriasAtencion/disponibilidadPorFecha", {
        metodo: "POST",
        cuerpo: { idCategoriaAtencion: Number(idCategoriaAtencion), idTarifa: Number(idTarifa), fecha },
    });
    // Solo la hora: los boxes candidatos no se exponen al paciente.
    return (datos?.data ?? []).map(({ hora }) => ({ hora }));
}

/** Confirma la reserva; duración y precio los resuelve el backend desde la tarifa. */
async function confirmarReserva({ idTarifa, fecha, horaInicio, paciente }) {
    const datos = await pedir("/reservaPacientes/insertarReservaAtencion", {
        metodo: "POST",
        cuerpo: { id_tarifaProfesional: Number(idTarifa), fecha, horaInicio, ...paciente },
    });
    return datos?.data ?? null;
}

export { ErrorReserva, confirmarReserva, obtenerHorasDisponibles, obtenerTratamientos };
