"use client";

// Paso 2 del flujo publico (ruta dinamica por categoria):
// /seleccionFechayHora/[idCategoriaAtencion]
// Estilo neutro a la espera del diseño del diseñador.
// La disponibilidad viene de POST /categoriasAtencion/disponibilidadPorFecha,
// que devuelve solo los horarios con cupos libres usando la duracion de las
// tarifas de la categoria como espacio de ocupacion.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { desplazarMesCivil, hoyCivil, ultimoDiaMesCivil } from "@/lib/fechas";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";

const NOMBRES_MES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const DIAS_SEMANA = ["L", "M", "X", "J", "V", "S", "D"];

const DIAS_SEMANA_LARGOS = [
    "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo",
];

// Indice del dia de semana con semana que parte el lunes: 0 = lunes ... 6 = domingo.
function diaSemanaClave(clave) {
    const [anio, mes, dia] = clave.split("-").map(Number);
    return (new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay() + 6) % 7;
}

// Celdas del mes para la grilla; las iniciales van con clave vacia.
// Disponible = no pasada y no domingo (las horas reales las define el endpoint).
function construirGrilla(mesClave, hoy) {
    const [anio, mes] = mesClave.split("-").map(Number);
    const totalDias = ultimoDiaMesCivil(mesClave);
    const vaciosAntes = (new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay() + 6) % 7;

    const celdas = [];
    for (let i = 0; i < vaciosAntes; i += 1) {
        celdas.push({ clave: "", numero: 0, esHoy: false, disponible: false });
    }
    for (let dia = 1; dia <= totalDias; dia += 1) {
        const clave = `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
        celdas.push({
            clave,
            numero: dia,
            esHoy: clave === hoy,
            disponible: clave >= hoy && diaSemanaClave(clave) !== 6,
        });
    }
    return celdas;
}

function clasesDia(celda, fechaSeleccionada) {
    if (!celda.disponible) {
        return "cursor-not-allowed text-slate-300";
    }
    if (celda.clave === fechaSeleccionada) {
        return "bg-slate-900 font-semibold text-white";
    }
    if (celda.esHoy) {
        return "bg-white font-semibold text-slate-900 ring-2 ring-slate-400 hover:bg-slate-100";
    }
    return "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100";
}

// "Lunes 25 de noviembre de 2026" a partir de una clave civil.
function etiquetaFecha(clave) {
    const [anio, mes, dia] = clave.split("-");
    return `${DIAS_SEMANA_LARGOS[diaSemanaClave(clave)]} ${Number(dia)} de ${NOMBRES_MES[Number(mes) - 1].toLowerCase()} de ${anio}`;
}

// Separa los slots en manana (antes de las 13:00) y tarde.
function separarHoras(horas) {
    return {
        manana: horas.filter((slot) => slot.hora < "13:00"),
        tarde: horas.filter((slot) => slot.hora >= "13:00"),
    };
}

export default function SeleccionarFechayHoraPorCategoria() {
    const { idCategoriaAtencion } = useParams();
    const hoy = hoyCivil();
    const API = process.env.NEXT_PUBLIC_API_URL;
    const { seleccionarAtencion, seleccionarFechaHora } = useReservaPublica();

    const [mesClave, setMesClave] = useState(() => `${hoy.slice(0, 4)}-${hoy.slice(5, 7)}`);
    const [fechaSeleccionada, setFechaSeleccionada] = useState("");
    const [horaSeleccionada, setHoraSeleccionada] = useState("");
    const [nombreCategoria, setNombreCategoria] = useState("");
    const [horasDisponibles, setHorasDisponibles] = useState([]);
    const [cargandoHoras, setCargandoHoras] = useState(false);

    const celdas = construirGrilla(mesClave, hoy);
    const tituloMes = `${NOMBRES_MES[Number(mesClave.slice(5, 7)) - 1]} ${mesClave.slice(0, 4)}`;

    const indiceDia = fechaSeleccionada ? diaSemanaClave(fechaSeleccionada) : 0;
    const grupos = separarHoras(horasDisponibles);

    // NICODEX: trae la disponibilidad REAL de esta categoria para el dia
    // seleccionado (POST /categoriasAtencion/disponibilidadPorFecha). Cada slot
    // trae { hora, cuposLibres, agendasLibres: [...] } — las agendasLibres son
    // las candidatas que el backend asignara al confirmar la reserva.
    // Ademas guarda en el contexto la categoria y la duracion del paso 1.
    useEffect(() => {
        if (!fechaSeleccionada || !idCategoriaAtencion) {
            setHorasDisponibles([]);
            return undefined;
        }

        let vigente = true;
        async function cargarDisponibilidad() {
            setCargandoHoras(true);
            try {
                const res = await fetch(`${API}/categoriasAtencion/disponibilidadPorFecha`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Accept: "application/json" },
                    body: JSON.stringify({
                        idCategoriaAtencion: Number(idCategoriaAtencion),
                        fecha: fechaSeleccionada,
                    }),
                });
                const respuesta = await res.json().catch(() => null);
                if (vigente && res.ok && respuesta?.success) {
                    setHorasDisponibles(respuesta.data ?? []);
                    if (respuesta.categoria) {
                        seleccionarAtencion({
                            idCategoriaAtencion: respuesta.categoria.idCategoriaAtencion,
                            nombreCategoria: respuesta.categoria.nombreCategoria,
                            duracionMin: respuesta.categoria.duracionMin,
                        });
                    }
                } else if (vigente) {
                    setHorasDisponibles([]);
                }
            } catch (_) {
                if (vigente) setHorasDisponibles([]);
            } finally {
                if (vigente) setCargandoHoras(false);
            }
        }

        cargarDisponibilidad();
        return () => { vigente = false; };
    }, [fechaSeleccionada, idCategoriaAtencion, API, seleccionarAtencion]);

    function irMes(n) {
        setMesClave(desplazarMesCivil(mesClave, n));
    }

    function elegirFecha(celda) {
        if (!celda.disponible) return;
        setFechaSeleccionada(celda.clave);
        setHoraSeleccionada("");
        // La fecha queda extraible en el contexto global (reserva.fecha).
        seleccionarFechaHora({ fecha: celda.clave, horaInicio: null, horaFinalizacion: null, agendasLibres: [] });
    }

    function elegirHora(slot) {
        setHoraSeleccionada(slot.hora);
        // Fecha + hora + agendas candidatas quedan extraibles en el contexto global.
        seleccionarFechaHora({ fecha: fechaSeleccionada, horaInicio: slot.hora, horaFinalizacion: null, agendasLibres: slot.agendasLibres });
    }

    return (
        <section className="min-h-screen bg-white py-10">
            <div className="mx-auto w-full max-w-4xl px-4">

                <Link
                    href="/seleccionTratamiento"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
                >
                    ← Volver
                </Link>

                <h1 className="mt-6 text-2xl font-bold text-slate-900">
                    Seleccione fecha y hora
                </h1>
                {nombreCategoria ? (
                    <p className="mt-1 text-sm text-slate-500">
                        Categoría: <span className="font-medium text-slate-700">{nombreCategoria}</span>
                    </p>
                ) : null}

                <div className="mt-6 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">

                    {/* Calendario */}
                    <div className="rounded-lg border border-slate-200 p-4">
                        <div className="flex items-center justify-between gap-2">
                            <button
                                type="button"
                                aria-label="Mes anterior"
                                onClick={() => irMes(-1)}
                                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
                            >
                                ‹
                            </button>
                            <p className="text-base font-semibold text-slate-900 capitalize">
                                {tituloMes}
                            </p>
                            <button
                                type="button"
                                aria-label="Mes siguiente"
                                onClick={() => irMes(1)}
                                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
                            >
                                ›
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-7 gap-1 text-center">
                            {DIAS_SEMANA.map((dia) => (
                                <span key={dia} className="text-xs font-semibold text-slate-400">
                                    {dia}
                                </span>
                            ))}
                            {celdas.map((celda, i) =>
                                celda.clave === "" ? (
                                    <span key={`vacio-${i}`} />
                                ) : (
                                    <button
                                        key={celda.clave}
                                        type="button"
                                        aria-label={celda.clave}
                                        aria-pressed={celda.clave === fechaSeleccionada}
                                        disabled={!celda.disponible}
                                        onClick={() => elegirFecha(celda)}
                                        className={`flex h-10 items-center justify-center rounded-md text-sm ${clasesDia(celda, fechaSeleccionada)}`}
                                    >
                                        {celda.numero}
                                    </button>
                                )
                            )}
                        </div>

                        <p className="mt-4 text-xs text-slate-400">
                            Los dias en gris no tienen atencion (domingos o fechas pasadas).
                        </p>
                    </div>

                    {/* Horas disponibles (reales, con cupos por categoria) */}
                    <div className="rounded-lg border border-slate-200 p-4">
                        <h2 className="text-base font-semibold text-slate-900">
                            Horas disponibles
                        </h2>

                        {!fechaSeleccionada ? (
                            <p className="mt-4 text-sm text-slate-500">
                                Selecciona un dia disponible en el calendario para ver las horas.
                            </p>
                        ) : cargandoHoras ? (
                            <p className="mt-4 text-sm text-slate-500">Consultando disponibilidad...</p>
                        ) : horasDisponibles.length === 0 ? (
                            <p className="mt-4 text-sm text-slate-500">
                                No hay horas con cupos libres para este dia. Prueba otra fecha.
                            </p>
                        ) : (
                            <div className="mt-4">
                                <p className="text-sm font-semibold text-slate-700">
                                    {etiquetaFecha(fechaSeleccionada)}
                                </p>

                                {["Mañana", "Tarde"].map((rotulo, i) => {
                                    const grupo = i === 0 ? grupos.manana : grupos.tarde;
                                    if (grupo.length === 0) return null;
                                    return (
                                        <div key={rotulo} className="mt-4">
                                            <p className="text-xs font-semibold uppercase text-slate-400">
                                                {rotulo}
                                            </p>
                                            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                                                {grupo.map((slot) => (
                                                    <button
                                                        key={slot.hora}
                                                        type="button"
                                                        aria-pressed={slot.hora === horaSeleccionada}
                                                        onClick={() => elegirHora(slot)}
                                                        className={`rounded-md border px-3 py-2 text-sm font-medium ${
                                                            slot.hora === horaSeleccionada
                                                                ? "border-slate-900 bg-slate-900 text-white"
                                                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                                                        }`}
                                                    >
                                                        {slot.hora}
                                                        <span className="block text-[10px] font-normal text-slate-400">
                                                            {slot.cuposLibres} {slot.cuposLibres === 1 ? "lugar" : "lugares"}
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                <div className="mt-6 flex justify-center">
                    <Link
                        href="/formularioDeReservas"
                        aria-disabled={!horaSeleccionada}
                        className={`inline-flex items-center rounded-lg px-6 py-2.5 text-sm font-semibold ${
                            horaSeleccionada
                                ? "bg-slate-900 text-white hover:bg-slate-700"
                                : "pointer-events-none bg-slate-200 text-slate-400"
                        }`}
                    >
                        Continuar
                    </Link>
                </div>
            </div>
        </section>
    );
}
