"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// Contexto global del flujo de reserva PUBLICO (paciente anonimo):
// paso 1 seleccionTratamiento → paso 2 seleccionFechayHora →
// paso 3 formularioDeReservas → paso 4 reservaCompletada.
// Cada paso escribe su parte y lee lo que los anteriores escribieron.
// Usa sessionStorage: la reserva a medio completar muere al cerrar la pestaña.

const RESERVA_VACIA = {
    // paso 1: la atencion elegida (tarifa + su categoria)
    idTarifa: null,
    nombreServicio: "",
    precio: null,
    duracionMin: null,
    idCategoriaAtencion: null,
    nombreCategoria: "",
    // paso 2: fecha y hora elegidas (el box lo asigna el backend al confirmar)
    fecha: null,
    horaInicio: null,
    horaFinalizacion: null,
    agendaAsignada: null,
    // paso 3: datos del paciente
    datosPaciente: null,
};

const RESERVA_STORAGE_KEY = "reservaPublica";

const ReservaPublicaContext = createContext(null);

export default function ReservaPublicaProvider({ children }) {

    // Siempre inicia vacio: servidor y cliente pintan lo mismo en la primera
    // pasada (sin hydration mismatch). La reserva guardada se recupera despues
    // del montaje, en el efecto de carga.
    const [reserva, setReserva] = useState(RESERVA_VACIA);
    const [listo, setListo] = useState(false);

    // NICODEX: recupera la reserva a medio completar DESPUES del montaje
    // (evita el hydration mismatch del initializer). Se mezcla sobre
    // RESERVA_VACIA para tolerar claves faltantes de una version anterior.
    useEffect(() => {
        try {
            const saved = sessionStorage.getItem(RESERVA_STORAGE_KEY);
            if (!saved) return;
            const parsed = JSON.parse(saved);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                setReserva({ ...RESERVA_VACIA, ...parsed });
            }
        } catch (err) {
            console.error("Error al leer sessionStorage:", err);
        } finally {
            setListo(true);
        }
    }, []);

    // NICODEX: persiste en cada cambio, pero solo cuando la carga inicial ya
    // ocurrio: sin este guard, el primer render escribiria la reserva vacia
    // sobre la que estaba a medio completar.
    useEffect(() => {
        if (!listo) return;
        try {
            sessionStorage.setItem(RESERVA_STORAGE_KEY, JSON.stringify(reserva));
        } catch (err) {
            console.error("Error al guardar en sessionStorage:", err);
        }
    }, [reserva, listo]);

    // NICODEX: paso 1 — registra la atencion (tarifa) elegida. Acepta la fila del
    // endpoint (id_tarifaProfesional / duracion_min / descripcionCategoria) o un
    // item ya en formato camelCase.
    // Cambiar de tratamiento descarta la fecha y hora elegidas: la duracion cambia.
    // Las funciones van memorizadas: las vistas las usan como dependencia de efectos.
    const seleccionarAtencion = useCallback((tarifa = {}) => {
        setReserva((prev) => ({
            ...RESERVA_VACIA,
            idTarifa: tarifa.id_tarifaProfesional ?? tarifa.idTarifa ?? prev.idTarifa,
            nombreServicio: tarifa.nombreServicio ?? prev.nombreServicio,
            precio: tarifa.precio ?? prev.precio,
            duracionMin: tarifa.duracion_min ?? tarifa.duracionMin ?? prev.duracionMin,
            idCategoriaAtencion: tarifa.idCategoriaAtencion ?? prev.idCategoriaAtencion,
            nombreCategoria: tarifa.descripcionCategoria ?? tarifa.nombreCategoria ?? prev.nombreCategoria,
        }));
    }, []);

    // NICODEX: paso 2 — registra la fecha y la hora elegidas (null limpia la hora).
    // Elegir de nuevo es una reserva nueva: se olvida la confirmacion anterior.
    const seleccionarFechaHora = useCallback(({ fecha, horaInicio = null, horaFinalizacion = null } = {}) => {
        setReserva((prev) => ({ ...prev, fecha: fecha ?? prev.fecha, horaInicio, horaFinalizacion, agendaAsignada: null }));
    }, []);

    // NICODEX: guarda la agenda que el backend asigno al confirmar la reserva
    // (la primera libre de la categoria): el paso 4 muestra el lugar de atencion real.
    const asignarAgenda = useCallback((agendaAsignada) => {
        setReserva((prev) => ({ ...prev, agendaAsignada }));
    }, []);

    // NICODEX: paso 3 — registra los datos del paciente del formulario.
    const guardarDatosPaciente = useCallback((datosPaciente = {}) => {
        setReserva((prev) => ({ ...prev, datosPaciente }));
    }, []);

    // NICODEX: deja la reserva vacia (al confirmar, cancelar o volver a empezar).
    const limpiarReserva = useCallback(() => {
        setReserva(RESERVA_VACIA);
        try {
            sessionStorage.removeItem(RESERVA_STORAGE_KEY);
        } catch (_) { /* noop */ }
    }, []);

    const valor = useMemo(() => ({
        reserva,
        listo,
        seleccionarAtencion,
        seleccionarFechaHora,
        guardarDatosPaciente,
        asignarAgenda,
        limpiarReserva,
    }), [reserva, listo, seleccionarAtencion, seleccionarFechaHora, guardarDatosPaciente, asignarAgenda, limpiarReserva]);

    return (
        <ReservaPublicaContext.Provider value={valor}>
            {children}
        </ReservaPublicaContext.Provider>
    );
}

export const useReservaPublica = () => {
    const context = useContext(ReservaPublicaContext);
    if (!context) {
        throw new Error("useReservaPublica debe usarse dentro de un <ReservaPublicaProvider>");
    }
    return context;
};
