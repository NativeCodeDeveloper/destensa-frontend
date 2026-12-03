"use client";

// Paso 2 del flujo público: fecha y hora para el tratamiento elegido en el paso 1.
// Solo se muestran horas con al menos un box libre durante toda la duración del
// tratamiento; el paciente no ve ni elige box (lo asigna el backend al confirmar).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Clock, RotateCw } from "lucide-react";
import { desplazarMesCivil, hoyCivil, ultimoDiaMesCivil } from "@/lib/fechas";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";
import PasosReserva from "../../_reserva/PasosReserva";
import SinReservaEnCurso from "../../_reserva/SinReservaEnCurso";
import { obtenerHorasDisponibles } from "../../_reserva/api";
import { NOMBRES_MES, diaSemanaClave, fechaLarga, formatearDuracion, formatearPrecio, sumarMinutos } from "../../_reserva/formato";

const DIAS_SEMANA = ["L", "M", "X", "J", "V", "S", "D"];
const DOMINGO = 6;

// Celdas del mes; las iniciales van con clave vacía. Disponible = no pasada y no domingo.
function construirGrilla(mesClave, hoy) {
    const [anio, mes] = mesClave.split("-").map(Number);
    const vaciosAntes = diaSemanaClave(`${mesClave}-01`);
    const celdas = Array.from({ length: vaciosAntes }, () => ({ clave: "" }));
    for (let dia = 1; dia <= ultimoDiaMesCivil(mesClave); dia += 1) {
        const clave = `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
        celdas.push({ clave, numero: dia, esHoy: clave === hoy, disponible: clave >= hoy && diaSemanaClave(clave) !== DOMINGO });
    }
    return celdas;
}

function clasesDia(celda, seleccionada) {
    if (!celda.disponible) return "cursor-not-allowed text-slate-300";
    if (celda.clave === seleccionada) return "bg-marca font-semibold text-white shadow-sm";
    if (celda.esHoy) return "font-semibold text-marca ring-1 ring-inset ring-marca/40 hover:bg-marca-suave";
    return "text-slate-700 hover:bg-marca-suave";
}

export default function SeleccionarFechayHora() {
    const router = useRouter();
    const params = useParams();
    const hoy = hoyCivil();
    const mesActual = hoy.slice(0, 7);
    const { reserva, listo, seleccionarFechaHora } = useReservaPublica();

    // Una fecha guardada en la sesión que ya pasó no se reutiliza.
    const fecha = reserva.fecha && reserva.fecha >= hoy ? reserva.fecha : null;
    const horaInicio = fecha ? reserva.horaInicio : null;

    const [mesClave, setMesClave] = useState(() => (fecha ?? hoy).slice(0, 7));
    const [horas, setHoras] = useState([]);
    const [estadoHoras, setEstadoHoras] = useState("inactivo"); // inactivo | cargando | listo | error
    const [intento, setIntento] = useState(0);

    const { idTarifa, idCategoriaAtencion, duracionMin } = reserva;

    // La categoría de la URL debe coincidir con el tratamiento en curso: un
    // enlace directo a otra categoría (o una pestaña con un tratamiento viejo)
    // vuelve al paso 1 en vez de consultar disponibilidad de otra categoría.
    const idCategoriaRuta = Number(params?.idCategoriaAtencion);
    const categoriaCoherente = !idCategoriaRuta || !reserva.idTarifa || Number(idCategoriaAtencion) === idCategoriaRuta;

    useEffect(() => {
        if (!fecha || !idTarifa) return undefined;
        let vigente = true;
        setEstadoHoras("cargando");
        obtenerHorasDisponibles({ idCategoriaAtencion, idTarifa, fecha })
            .then((resultado) => {
                if (!vigente) return;
                setHoras(resultado);
                setEstadoHoras("listo");
            })
            .catch(() => vigente && setEstadoHoras("error"));
        return () => { vigente = false; };
    }, [fecha, idTarifa, idCategoriaAtencion, intento]);

    useEffect(() => {
        if (listo && !categoriaCoherente) router.replace("/seleccionTratamiento");
    }, [listo, categoriaCoherente, router]);

    if (!listo || !categoriaCoherente) return null;
    if (!idTarifa) return <SinReservaEnCurso />;

    const celdas = construirGrilla(mesClave, hoy);
    const [anio, mes] = mesClave.split("-");
    const manana = horas.filter((h) => h.hora < "13:00");
    const tarde = horas.filter((h) => h.hora >= "13:00");

    function elegirFecha(celda) {
        if (!celda.disponible) return;
        seleccionarFechaHora({ fecha: celda.clave });
    }

    // Elegir la hora completa el paso: se pasa directo al formulario.
    function elegirHora(hora) {
        seleccionarFechaHora({ fecha, horaInicio: hora, horaFinalizacion: sumarMinutos(hora, duracionMin) });
        router.push("/formularioDeReservas");
    }

    return (
        <section className="min-h-screen py-10 sm:py-14">
            <div className="mx-auto w-full max-w-5xl px-4">
                <PasosReserva actual={2} />

                <Link href="/seleccionTratamiento" className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
                    <ArrowLeft className="size-4" aria-hidden /> Cambiar tratamiento
                </Link>

                <header className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Elige fecha y hora</h1>
                        <p className="mt-1 text-[15px] text-slate-500">Solo verás las horas que están disponibles.</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
                        <p className="font-semibold text-slate-900">{reserva.nombreServicio}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-slate-500">
                            <Clock className="size-3.5" aria-hidden />
                            {formatearDuracion(duracionMin)}
                            {Number(reserva.precio) > 0 ? ` · ${formatearPrecio(reserva.precio)}` : ""}
                        </p>
                    </div>
                </header>

                <div className="mt-8 grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                        <div className="flex items-center justify-between">
                            <button
                                type="button"
                                aria-label="Mes anterior"
                                disabled={mesClave <= mesActual}
                                onClick={() => setMesClave(desplazarMesCivil(mesClave, -1))}
                                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                                <ChevronLeft className="size-5" />
                            </button>
                            <p className="font-semibold capitalize text-slate-900">{NOMBRES_MES[Number(mes) - 1]} {anio}</p>
                            <button
                                type="button"
                                aria-label="Mes siguiente"
                                onClick={() => setMesClave(desplazarMesCivil(mesClave, 1))}
                                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                            >
                                <ChevronRight className="size-5" />
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-7 gap-1 text-center">
                            {DIAS_SEMANA.map((dia) => (
                                <span key={dia} className="pb-1 text-xs font-semibold text-slate-400">{dia}</span>
                            ))}
                            {celdas.map((celda, i) =>
                                celda.clave === "" ? (
                                    <span key={`vacio-${i}`} />
                                ) : (
                                    <button
                                        key={celda.clave}
                                        type="button"
                                        aria-label={fechaLarga(celda.clave)}
                                        aria-pressed={celda.clave === fecha}
                                        disabled={!celda.disponible}
                                        onClick={() => elegirFecha(celda)}
                                        className={`flex aspect-square items-center justify-center rounded-xl text-sm transition ${clasesDia(celda, fecha)}`}
                                    >
                                        {celda.numero}
                                    </button>
                                )
                            )}
                        </div>
                        <p className="mt-4 text-xs text-slate-400">Domingos y fechas pasadas no tienen atención.</p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                        <h2 className="font-semibold text-slate-900">
                            {fecha ? <span className="first-letter:uppercase">{fechaLarga(fecha)}</span> : "Horas disponibles"}
                        </h2>

                        {!fecha && <p className="mt-3 text-sm text-slate-500">Selecciona un día en el calendario para ver las horas.</p>}
                        {fecha && estadoHoras === "cargando" && <HorasCargando />}
                        {fecha && estadoHoras === "error" && (
                            <div className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">
                                No pudimos consultar la disponibilidad.
                                <button type="button" onClick={() => setIntento((n) => n + 1)} className="ml-2 inline-flex items-center gap-1 font-semibold underline">
                                    <RotateCw className="size-3.5" aria-hidden /> Reintentar
                                </button>
                            </div>
                        )}
                        {fecha && estadoHoras === "listo" && horas.length === 0 && (
                            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                                No quedan horas disponibles este día. Prueba con otra fecha.
                            </p>
                        )}
                        {fecha && estadoHoras === "listo" && (
                            <>
                                <GrupoHoras titulo="Mañana" horas={manana} seleccionada={horaInicio} onElegir={elegirHora} />
                                <GrupoHoras titulo="Tarde" horas={tarde} seleccionada={horaInicio} onElegir={elegirHora} />
                            </>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}

function GrupoHoras({ titulo, horas, seleccionada, onElegir }) {
    if (horas.length === 0) return null;
    return (
        <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{titulo}</p>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {horas.map(({ hora }) => (
                    <button
                        key={hora}
                        type="button"
                        aria-pressed={hora === seleccionada}
                        onClick={() => onElegir(hora)}
                        className={`rounded-xl border py-2.5 text-sm font-semibold transition ${
                            hora === seleccionada
                                ? "border-marca bg-marca text-white shadow-sm"
                                : "border-slate-200 text-slate-700 hover:border-marca/50 hover:bg-marca-suave"
                        }`}
                    >
                        {hora}
                    </button>
                ))}
            </div>
        </div>
    );
}

function HorasCargando() {
    return (
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Consultando disponibilidad">
            {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
            ))}
        </div>
    );
}
