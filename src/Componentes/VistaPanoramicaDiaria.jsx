"use client";

/**
 * VistaPanoramicaDiaria.jsx
 * «Vista panorámica diaria» del calendario — un calendario de recursos:
 * cada profesional del centro ocupa una columna y las filas son las horas del
 * día. Muestra simultáneamente las citas de todos los profesionales junto con
 * sus bloqueos, con scroll horizontal (muchos profesionales) y vertical
 * (horarios), encabezado de profesionales fijo durante el scroll vertical y
 * gutter horario fijo durante el scroll horizontal.
 *
 * No reemplaza ninguna vista de react-big-calendar: el calendario la monta
 * como una opción adicional del selector de vistas (currentView === "panoramica").
 *
 * Reutiliza lo que ya existe:
 *  - AppointmentCard y PagoEnCursoEvent para el contenido de cada bloque.
 *  - AppointmentDrawer para el detalle/edición de la cita seleccionada.
 *  - AppointmentCard trae el color por estado (designTokens), igual que en la
 *    grilla semanal del calendario; las láminas quedan visualmente idénticas.
 *  - Endpoints existentes: reservaPacientes/seleccionarReservados y
 *    bloqueoAgenda/seleccionarTodos; cuando el perfil tiene la agenda
 *    restringida, las variantes por profesional de esos mismos endpoints.
 *  - expandirBloqueosPorDia (lib/bloqueos) para bloqueos multi-día.
 *  - reservaVisibleConFiltros (lib/estadosReserva) para los chips de estado.
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { fetchConCarga as fetch } from "@/lib/fetchConCarga";
import { toast } from "react-hot-toast";
import { AppointmentCard } from "@/Componentes/AppointmentCard";
import { AppointmentDrawer } from "@/Componentes/AppointmentDrawer";
import { PagoEnCursoEvent } from "@/Componentes/PagoEnCursoEvent";
import { expandirBloqueosPorDia } from "@/lib/bloqueos";
import { reservaVisibleConFiltros } from "@/lib/estadosReserva";
import { valorEditableReserva } from "@/lib/camposReserva";
import { TIPOS_DOCUMENTO, esDocumentoExtranjero } from "@/lib/rut";
import { hoyCivil, husoCortoZona } from "@/lib/fechas";
import { tarifasDeBox } from "@/lib/tarifasBox";
import { DoorOpen } from "lucide-react";
import { format } from "date-fns";
import { es as localeEs } from "date-fns/locale";

// ── Geometría de la grilla ──────────────────────────────────────────────────
// Misma escala que la vista semanal de react-big-calendar: step={15} con
// .rbc-timeslot-group a 40px → 40px por slot de 15 minutos (160px por hora).
// La distribución horaria y la sensación de arrastre quedan idénticas.
const ANCHO_GUTTER = 64;
const ANCHO_COLUMNA = 240;
const ALTURA_HORA = 160;
const PX_POR_MINUTO = ALTURA_HORA / 60;
const PASO_MINUTOS = 15;
const PX_POR_PASO = PX_POR_MINUTO * PASO_MINUTOS;
const ALTO_MINIMO_BLOQUE = 16;

// Auto-scroll de arrastre: franja sensible junto a cada borde del contenedor,
// tiempo sostenido antes de activar y velocidad de avance por frame.
const AUTOSCROLL_ZONA_PX = 56;
const AUTOSCROLL_ESPERA_MS = 2000;
const AUTOSCROLL_PX_POR_FRAME = 6;

// Tipo de documento guardado → valor del formulario (sin tipo o desconocido = RUT).
// Misma regla que usa calendario/page.jsx para precargar el drawer.
function tipoDocumentoDe(valor) {
    return esDocumentoExtranjero(valor) ? valor : TIPOS_DOCUMENTO.RUT;
}

function normalizarId(valor) {
    if (valor === null || valor === undefined) return "";
    return String(valor);
}

// Une un día civil ("2026-11-24") con una hora ("09:30:00") en un Date local.
// Sin la Z final: se interpreta en hora local, igual que en el calendario.
// fecha-ok: unir día civil + hora en hora local es el uso correcto de new Date
// (misma receta que convertirAFechaCalendario del calendario).
function convertirFechaHora(fechaCivil, hora) {
    if (!fechaCivil || !hora) return null;
    const fecha = new Date(`${fechaCivil.slice(0, 10)}T${hora}`);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function minutosDe(fecha) {
    return fecha.getHours() * 60 + fecha.getMinutes();
}

function claveDiaDe(fecha) {
    const y = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, "0");
    const d = String(fecha.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function tituloReserva(cita) {
    const nombre = (cita?.nombrePaciente ?? "").trim();
    const apellido = (cita?.apellidoPaciente ?? "").trim();
    const inicialApellido = apellido ? `${apellido.charAt(0).toUpperCase()}.` : "";
    return [nombre, inicialApellido].filter(Boolean).join(" ");
}

function formatHoraCorta(date) {
    try {
        return format(date, "HH:mm", { locale: localeEs });
    } catch {
        return "";
    }
}

function formatFechaLarga(date) {
    try {
        return format(date, "EEEE d 'de' MMMM", { locale: localeEs });
    } catch {
        return "";
    }
}

function tooltipDeEvento(evento) {
    if (evento?.tipo === "bloqueo") return evento.title || "Bloqueo";
    if (evento?.tipo === "pago-curso") return "Pago en curso";
    const nombre = (evento?.resource?.nombrePaciente ?? "").trim();
    const apellido = (evento?.resource?.apellidoPaciente ?? "").trim();
    const horario = evento?.start && evento?.end
        ? `${formatHoraCorta(evento.start)} - ${formatHoraCorta(evento.end)}`
        : "";
    // El comentario entra al tooltip ("No indicado" del backend no se muestra).
    const comentario = valorEditableReserva(evento?.resource?.comentario).trim();
    return [nombre, apellido, horario, comentario].filter(Boolean).join(" | ");
}

/**
 * Reparte las citas de una columna en "pistas" para que las citas simultáneas
 * se muestren lado a lado sin superponerse. Las citas se agrupan en clústeres
 * de solape: el ancho se divide entre las pistas de SU clúster, así dos citas
 * que no se tocan siguen ocupando el ancho completo aunque en otra hora del
 * día sí haya solapes.
 */
function calcularPistas(eventos) {
    const ordenados = [...(eventos ?? [])].sort(
        (a, b) => (a.start - b.start) || (a.end - b.end)
    );

    const resultado = [];
    let cluster = [];      // entradas { evento, pista } del clúster en curso
    let pistas = [];       // fin de la última cita asignada a cada pista
    let finCluster = null; // fin más tardío del clúster en curso

    const cerrarCluster = () => {
        const totalPistas = Math.max(pistas.length, 1);
        for (const entrada of cluster) {
            resultado.push({ evento: entrada.evento, pista: entrada.pista, totalPistas });
        }
        cluster = [];
        pistas = [];
        finCluster = null;
    };

    for (const evento of ordenados) {
        // Empieza después del fin del clúster actual → clúster nuevo.
        if (finCluster !== null && evento.start >= finCluster) cerrarCluster();

        let pista = pistas.findIndex((fin) => fin <= evento.start);
        if (pista === -1) {
            pistas.push(evento.end);
            pista = pistas.length - 1;
        } else {
            pistas[pista] = evento.end;
        }

        cluster.push({ evento, pista });
        finCluster = finCluster === null ? evento.end : (evento.end > finCluster ? evento.end : finCluster);
    }

    if (cluster.length > 0) cerrarCluster();
    return resultado;
}

// ── Encabezado de columna: box + nombre + conteos (fijo arriba) ────────────
function EncabezadoProfesional({ columna, totalCitas, totalBloqueos }) {
    return (
        <div
            className="flex shrink-0 items-center gap-2.5 border-r border-slate-100 bg-white px-3 py-2.5 last:border-r-0"
            style={{ width: ANCHO_COLUMNA }}
            title={columna.nombre}
        >
            <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500"
                aria-hidden="true"
            >
                <DoorOpen className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-tight text-slate-800">
                    {columna.nombre || "Sin box"}
                </p>
                <p className="mt-0.5 text-[10px] font-medium leading-tight text-slate-400">
                    {totalCitas} {totalCitas === 1 ? "cita" : "citas"}
                    {totalBloqueos > 0 ? ` · ${totalBloqueos} ${totalBloqueos === 1 ? "bloqueo" : "bloqueos"}` : ""}
                </p>
            </div>
        </div>
    );
}

// ── Cuerpo de columna: grilla horaria + bloqueos + citas ────────────────────
function CuerpoProfesional({
    columna,
    citas,
    bloqueos,
    base,
    tope,
    alturaTotal,
    esHoy,
    minutosAhora,
    activeFilters,
    onAbrirEvento,
    onMouseDownFondo,
    onMouseDownCita,
    onMouseClickFondo,
    vistaPrevia,
    borradorCreacion,
    registrarColumnaRef,
    // Ref del padre con el timestamp del último arrastre: los clicks sintéticos
    // posteriores a soltar no deben abrir el detalle de la lámina.
    finArrastreRef,
}) {
    const conPistas = useMemo(() => calcularPistas(citas), [citas]);

    // Líneas de la grilla: una por slot de 15 minutos, igual que la vista
    // semanal (.rbc-timeslot-group con borde #F1F5F9 cada slot de 15 min).
    const fondoGrilla = {
        backgroundImage: `repeating-linear-gradient(to bottom, #F1F5F9 0px, #F1F5F9 1px, transparent 1px, transparent ${PX_POR_PASO}px)`,
    };

    const posicion = (evento) => {
        const inicioMin = minutosDe(evento.start);
        const finMin = minutosDe(evento.end);
        const top = Math.max(0, (Math.min(inicioMin, tope) - base) * PX_POR_MINUTO);
        const bottom = Math.min(alturaTotal, (Math.min(finMin, tope) - base) * PX_POR_MINUTO);
        return { top, alto: Math.max(ALTO_MINIMO_BLOQUE, bottom - top - 1) };
    };

    return (
        <div
            ref={(el) => registrarColumnaRef(columna.id, el)}
            className="pano-celda relative shrink-0 cursor-pointer border-r border-slate-100 last:border-r-0"
            style={{ width: ANCHO_COLUMNA, height: alturaTotal, ...fondoGrilla }}
            role="gridcell"
            aria-label={`Agenda de ${columna.nombre}`}
            onMouseDown={(event) => {
                // Las citas y bloqueos son botones con su propio detalle: solo el
                // fondo libre de la columna inicia una selección de horario.
                if (event.target.closest("button")) return;
                onMouseDownFondo?.(columna, event);
            }}
            onClick={(event) => {
                if (event.target.closest("button")) return;
                onMouseClickFondo?.(columna, event);
            }}
        >
            {/* Línea de la hora actual (solo si el día mostrado es hoy) */}
            {esHoy && minutosAhora !== null && minutosAhora >= base && minutosAhora <= tope && (
                <div
                    className="pointer-events-none absolute left-0 right-0 z-[5]"
                    style={{ top: (minutosAhora - base) * PX_POR_MINUTO }}
                >
                    <div className="h-[2px] w-full bg-[#007AFF]" />
                    <div className="absolute -top-[4px] -left-1 h-2.5 w-2.5 rounded-full bg-[#007AFF]" />
                </div>
            )}

            {/* Vista previa del arrastre: la selección de la vista semanal
                (.rbc-slot-selection) o el fantasma de la cita que se mueve. */}
            {vistaPrevia?.tipo === "crear" && (
                <div
                    className="pointer-events-none absolute inset-x-0.5 z-[1] rounded-xl"
                    style={{
                        top: (vistaPrevia.inicioMin - base) * PX_POR_MINUTO,
                        height: Math.max(ALTO_MINIMO_BLOQUE, (vistaPrevia.finMin - vistaPrevia.inicioMin) * PX_POR_MINUTO),
                        background: "rgba(0, 122, 255, 0.10)",
                        border: "1px solid rgba(0, 122, 255, 0.35)",
                    }}
                />
            )}
            {!vistaPrevia && borradorCreacion && (
                <div
                    className="pointer-events-none absolute inset-x-0.5 z-[3] overflow-hidden rounded-xl"
                    style={{
                        top: (borradorCreacion.inicioMin - base) * PX_POR_MINUTO,
                        height: Math.max(
                            ALTO_MINIMO_BLOQUE,
                            (borradorCreacion.finMin - borradorCreacion.inicioMin) * PX_POR_MINUTO
                        ),
                        background: borradorCreacion.esBloqueo
                            ? "rgba(107, 114, 128, 0.12)"
                            : "rgba(0, 122, 255, 0.10)",
                        border: borradorCreacion.esBloqueo
                            ? "1px solid rgba(107, 114, 128, 0.35)"
                            : "1px solid rgba(0, 122, 255, 0.35)",
                    }}
                >
                    <AppointmentCard
                        event={{
                            tipo: "seleccion",
                            title: borradorCreacion.titulo,
                            start: borradorCreacion.start,
                            end: borradorCreacion.end,
                        }}
                        currentView="week"
                    />
                </div>
            )}
            {vistaPrevia?.tipo === "mover" && vistaPrevia.evento && (
                <div
                    className="pointer-events-none absolute inset-x-0.5 z-[15] overflow-hidden rounded-[10px] pano-reserva-vidrio"
                    style={{
                        top: (vistaPrevia.inicioMin - base) * PX_POR_MINUTO,
                        height: Math.max(ALTO_MINIMO_BLOQUE, (vistaPrevia.finMin - vistaPrevia.inicioMin) * PX_POR_MINUTO),
                        opacity: 0.75,
                    }}
                >
                    <AppointmentCard event={vistaPrevia.evento} currentView="week" />
                </div>
            )}

            {/* Bloqueos del profesional — mismo render efectivo que un background
                event de la vista semanal: fondo gris suave, franja izquierda y
                sombra plana; el contenido (rayado + candado) lo pinta
                AppointmentCard (tipo "bloqueo"). */}
            {bloqueos.map((segmento, indice) => {
                const { top, alto } = posicion(segmento);
                return (
                    <button
                        key={`bloqueo-${segmento.id_bloqueo}-${indice}`}
                        type="button"
                        onClick={() => {
                            // Tras soltar un arrastre sobre esta lámina, el click
                            // sintético no debe abrir su detalle.
                            if (Date.now() - (finArrastreRef?.current ?? 0) < 400) return;
                            onAbrirEvento(segmento);
                        }}
                        className="absolute inset-x-1 z-[2] overflow-hidden rounded-[10px] text-left"
                        style={{
                            top,
                            height: alto,
                            backgroundColor: "rgba(107, 114, 128, 0.08)",
                            borderLeft: "4px solid rgba(71, 85, 105, 0.4)",
                            boxShadow: "0 1px 4px rgba(0, 0, 0, 0.07)",
                        }}
                        title={tooltipDeEvento(segmento)}
                    >
                        <AppointmentCard event={segmento} currentView="week" />
                    </button>
                );
            })}

            {/* Citas del profesional — el color por estado lo pinta
                AppointmentCard (fondo token.bg + franja del acento), igual que
                en la grilla semanal; el envoltorio aporta el vidrio y la sombra
                de .rbc-event. Reparto en pistas cuando hay citas simultáneas. */}
            {conPistas.map(({ evento, pista, totalPistas }) => {
                const { top, alto } = posicion(evento);
                const esPagoCurso = evento.tipo === "pago-curso";
                const visible = reservaVisibleConFiltros(evento.resource?.estadoReserva, activeFilters);
                const anchoPct = 100 / totalPistas;

                return (
                    <button
                        key={evento.id_reserva}
                        type="button"
                        onClick={() => {
                            // Tras soltar un arrastre sobre esta lámina, el click
                            // sintético no debe abrir su detalle.
                            if (Date.now() - (finArrastreRef?.current ?? 0) < 400) return;
                            onAbrirEvento(evento);
                        }}
                        onMouseDown={(event) => onMouseDownCita?.(evento, columna, event)}
                        className={`absolute z-10 overflow-hidden rounded-[10px] text-left ${esPagoCurso ? "" : "pano-reserva-vidrio"}`}
                        style={{
                            top,
                            height: alto,
                            left: `calc(${anchoPct * pista}% + 2px)`,
                            width: `calc(${anchoPct}% - 4px)`,
                            cursor: esPagoCurso ? "not-allowed" : "pointer",
                            // pago en curso: sombra plana de .rbc-event (sin vidrio)
                            boxShadow: esPagoCurso ? "0 1px 4px rgba(0, 0, 0, 0.07)" : undefined,
                            opacity: visible ? 1 : 0.18,
                            pointerEvents: visible ? "auto" : "none",
                        }}
                        title={tooltipDeEvento(evento)}
                    >
                        {esPagoCurso
                            ? <PagoEnCursoEvent event={evento} />
                            : <AppointmentCard event={evento} currentView="week" />}
                    </button>
                );
            })}
        </div>
    );
}

// ── Vista completa ──────────────────────────────────────────────────────────
function VistaPanoramicaDiariaBase({
    fecha,
    listaProfesionales = [],
    idProfesionalRestringido = "",
    activeFilters = [],
    refrescarTick = 0,
    onSeleccionarBloqueo,
    onActualizarReserva,
    onEliminarReserva,
    onVerFichaClinica,
    cargandoFichaClinica = false,
    // Registrar al paciente con los datos de la reserva (misma pieza que la
    // grilla del calendario). Sin la prop el botón no se dibuja.
    onRegistrarPaciente,
    registrandoPaciente = false,
    listaPrestaciones = [],
    // Catálogo completo de tarifas: el drawer muestra las de la categoría del box de la cita.
    todasLasTarifas = [],
    horaMinima = 8,
    horaMaxima = 23,
    onDescartarSeleccionTemporal,
    onConfirmarCreacion,
    onBloquearCreacion,
    // Soltar una cita arrastrada en otra columna/horario: (reserva,
    // id_profesionalDestino, nombreProfesionalDestino, start, end). Sin ella las
    // citas no se pueden mover desde la grilla.
    onMoverReserva,
    // Paciente precargado desde "Agendar Cita" (lista de pacientes o ficha):
    // { nombre, apellido, rut, tipo_documento, telefono, email }. Sembra estos
    // datos en cada formulario de creación que se abra en la panorámica, igual
    // que la grilla los siembra al hacer clic en un slot — así el dato sobrevive
    // al cambio de vista (grilla ↔ panorámica) y al salto entre agendas/columnas.
    pacientePrecargado = null,
}, ref) {
    const API = process.env.NEXT_PUBLIC_API_URL;
    const [reservas, setReservas] = useState([]);
    const [bloqueos, setBloqueos] = useState([]);
    const [cargando, setCargando] = useState(true);
    const contenedorScrollRef = useRef(null);

    // Drawer de detalle/edición — la misma pieza que usa la grilla del calendario.
    // seleccion = { modo, cita, draft, form }; null = cerrado.
    const [seleccion, setSeleccion] = useState(null);

    const base = horaMinima * 60;
    const tope = horaMaxima * 60;
    const alturaTotal = (tope - base) * PX_POR_MINUTO;

    // Clave civil del día mostrado ("2026-11-24"), construida desde los
    // componentes locales del Date que llega del calendario — sin conversión
    // de zona (fecha-ok: la clave se lee del texto/components, nunca con new Date()).
    const claveDia = useMemo(() => (
        fecha instanceof Date && !Number.isNaN(fecha.getTime()) ? claveDiaDe(fecha) : ""
    ), [fecha]);

    const esHoy = Boolean(claveDia) && claveDia === hoyCivil();

    // Minuto actual del reloj para la línea de "ahora" (igual criterio que la
    // grilla de react-big-calendar: hora local del navegador).
    const [minutosAhora, setMinutosAhora] = useState(null);
    useEffect(() => {
        if (!esHoy) {
            setMinutosAhora(null);
            return;
        }
        const calcular = () => {
            const ahora = new Date(); // fecha-ok: solo la hora del día, la clave civil se comparó aparte
            setMinutosAhora(ahora.getHours() * 60 + ahora.getMinutes());
        };
        calcular();
        const intervalo = setInterval(calcular, 60000);
        return () => clearInterval(intervalo);
    }, [esHoy]);

    // ── Carga de datos: endpoints existentes, sin duplicar consultas ─────────
    // silencioso: las recargas por cambios (crear/mover/cancelar una reserva)
    // actualizan los datos en el lugar, sin el spinner a pantalla completa —
    // así la grilla no se desmonta y el scroll queda exactamente donde estaba.
    const cargarDatos = useCallback(async ({ silencioso = false } = {}) => {
        if (!silencioso) setCargando(true);
        try {
            let listaReservas = [];
            let listaBloqueos = [];

            if (idProfesionalRestringido) {
                // Perfil profesional sin administración: solo su propia agenda,
                // con los mismos endpoints por profesional que usa el calendario.
                const [agenda, bloqueosPropios] = await Promise.all([
                    fetch(`${API}/reservaPacientes/seleccionarPorProfesional`, {
                        method: "POST",
                        headers: { Accept: "application/json", "Content-Type": "application/json" },
                        mode: "cors",
                        body: JSON.stringify({ id_profesional: idProfesionalRestringido }),
                    }).then(async (res) => {
                        if (!res.ok) {
                            toast.error("No fue posible cargar la agenda seleccionada");
                            return [];
                        }
                        const data = await res.json();
                        return Array.isArray(data) ? data : [];
                    }),
                    fetch(`${API}/bloqueoAgenda/seleccionarBloqueosPorProfesional`, {
                        method: "POST",
                        headers: { Accept: "application/json", "Content-Type": "application/json" },
                        mode: "cors",
                        body: JSON.stringify({ id_profesional: idProfesionalRestringido }),
                    }).then(async (res) => {
                        if (!res.ok) return [];
                        const data = await res.json();
                        return Array.isArray(data) ? data : [];
                    }),
                ]);
                listaReservas = agenda;
                listaBloqueos = bloqueosPropios;
            } else {
                // Vista de centro: todas las reservas y todos los bloqueos.
                // seleccionarReservados ya une nombreProfesional con la reserva.
                const [todas, todosBloqueos] = await Promise.all([
                    fetch(`${API}/reservaPacientes/seleccionarReservados`, {
                        method: "GET",
                        headers: { Accept: "application/json" },
                    }).then(async (res) => {
                        if (!res.ok) {
                            toast.error("No fue posible cargar las agendas. Intenta nuevamente o contacta a soporte.");
                            return [];
                        }
                        const data = await res.json();
                        return Array.isArray(data) ? data : [];
                    }),
                    fetch(`${API}/bloqueoAgenda/seleccionarTodos`, {
                        method: "GET",
                        headers: { Accept: "application/json" },
                    }).then(async (res) => {
                        if (!res.ok) return [];
                        const data = await res.json();
                        return Array.isArray(data) ? data : [];
                    }),
                ]);
                listaReservas = todas;
                listaBloqueos = todosBloqueos;
            }

            setReservas(listaReservas);
            setBloqueos(listaBloqueos);
        } catch (err) {
            console.log(err);
            toast.error("Sin respuesta del servidor contacte a soporte.");
        } finally {
            setCargando(false);
        }
    }, [API, idProfesionalRestringido]);

    // Recarga al entrar a la vista, al cambiar el día y cuando el calendario
    // avisa que hubo cambios (crear/modificar/cancelar reservas o bloqueos).
    // La primera carga es "ruidosa" (spinner); las siguientes son silenciosas.
    const primeraCargaHechaRef = useRef(false);
    useEffect(() => {
        let activo = true;
        const silenciosa = primeraCargaHechaRef.current;
        primeraCargaHechaRef.current = true;
        (async () => {
            await cargarDatos({ silencioso: silenciosa });
            if (!activo) return;
        })();
        return () => {
            activo = false;
        };
    }, [cargarDatos, claveDia, refrescarTick]);

    // Posiciona el scroll cuando la grilla ya está montada: si es hoy deja la
    // hora actual a la vista (igual que scrollToTime del calendario); si no,
    // arranca desde el inicio del horario.
    useEffect(() => {
        if (cargando) return;
        const contenedor = contenedorScrollRef.current;
        if (!contenedor) return;
        if (claveDia === hoyCivil()) {
            const ahora = new Date(); // fecha-ok: posición de scroll, no fecha civil
            const objetivo = Math.max(0, (ahora.getHours() * 60 + ahora.getMinutes() - 60 - base) * PX_POR_MINUTO);
            contenedor.scrollTop = Math.min(objetivo, Math.max(0, alturaTotal - contenedor.clientHeight));
        } else {
            contenedor.scrollTop = 0;
        }
    }, [cargando, claveDia, base, alturaTotal]);

    // ── Derivados: columnas y eventos por columna ───────────────────────────
    const nombreProfesionalPorId = useMemo(() => {
        const mapa = new Map();
        for (const profesional of listaProfesionales ?? []) {
            mapa.set(
                normalizarId(profesional.id_profesional),
                String(profesional.nombreProfesional ?? "").trim()
            );
        }
        return mapa;
    }, [listaProfesionales]);

    // Columnas visibles (agenda propia si el perfil está restringido, o el
    // catálogo completo): es el orden en que se dibujan y la que consulta el
    // handle imperativo para decidir dónde abrir una creación externa.
    const columnasVisibles = useMemo(() => {
        if (idProfesionalRestringido) {
            const id = normalizarId(idProfesionalRestringido);
            return [{ id, nombre: nombreProfesionalPorId.get(id) || "Mi agenda" }];
        }
        return (listaProfesionales ?? []).map((profesional) => ({
            id: normalizarId(profesional.id_profesional),
            nombre: String(profesional.nombreProfesional ?? "").trim() || "Sin box",
        }));
    }, [idProfesionalRestringido, listaProfesionales, nombreProfesionalPorId]);

    const datosPorDia = useMemo(() => {
        const vacio = { columnas: [], citasPorColumna: new Map(), bloqueosPorColumna: new Map(), totalCitas: 0, totalBloqueos: 0, fueraDeHorario: 0 };
        if (!claveDia) return vacio;

        const columnas = [];
        const idsEnColumnas = new Set();
        const citasPorColumna = new Map();
        const bloqueosPorColumna = new Map();

        const registrarColumna = (id, nombrePorDefecto) => {
            const clave = normalizarId(id) || "sin-profesional";
            if (!citasPorColumna.has(clave)) citasPorColumna.set(clave, []);
            if (!bloqueosPorColumna.has(clave)) bloqueosPorColumna.set(clave, []);
            if (!idsEnColumnas.has(clave)) {
                idsEnColumnas.add(clave);
                columnas.push({ id: clave, nombre: nombrePorDefecto });
            }
            return clave;
        };

        // Una columna por cada profesional activo — o solo la propia cuando el
        // perfil tiene la agenda restringida a su persona.
        if (idProfesionalRestringido) {
            const id = normalizarId(idProfesionalRestringido);
            registrarColumna(id, nombreProfesionalPorId.get(id) || "Mi agenda");
        } else {
            for (const profesional of listaProfesionales ?? []) {
                registrarColumna(
                    profesional.id_profesional,
                    String(profesional.nombreProfesional ?? "").trim() || "Sin box"
                );
            }
        }

        let totalCitas = 0;
        // Citas que caen completas fuera del horario visible (antes de horaMinima
        // o desde horaMaxima): no se dibujan en la grilla, se informan en la barra.
        let fueraDeHorario = 0;
        const inicioDelDia = convertirFechaHora(claveDia, "00:00:00");

        // Citas del día → evento con el mismo formato que consume el calendario
        // (start/end como Date, resource con la reserva y el nombre resuelto).
        for (const cita of reservas ?? []) {
            // fechaInicio es fecha civil: se compara la clave del texto, sin convertir zona.
            if ((cita.fechaInicio ?? "").slice(0, 10) !== claveDia) continue;
            const start = convertirFechaHora(cita.fechaInicio, cita.horaInicio ?? "00:00:00");
            const end = convertirFechaHora(cita.fechaFinalizacion, cita.horaFinalizacion ?? "00:00:00");
            if (!start || !end || end <= start) continue;

            // Minutos contados desde el inicio del día mostrado (una cita que
            // termina al día siguiente no se confunde con una de madrugada).
            const inicioRelativo = (start - inicioDelDia) / 60000;
            const finRelativo = (end - inicioDelDia) / 60000;
            if (finRelativo <= base || inicioRelativo >= tope) {
                fueraDeHorario += 1;
                continue;
            }

            const esPagoCurso = Number(cita.estadoPeticion) === 3;
            const nombreResuelto = cita._nombreProfesional
                ?? nombreProfesionalPorId.get(normalizarId(cita.id_profesional))
                ?? String(cita.nombreProfesional ?? "").trim();

            // Profesionales dados de baja pueden tener citas ese día: ganan una
            // columna propia para que ninguna atención quede fuera de la vista.
            const columnaId = registrarColumna(
                cita.id_profesional,
                String(nombreResuelto ?? "").trim() || "Box inactivo"
            );

            citasPorColumna.get(columnaId).push({
                id_reserva: cita.id_reserva,
                title: esPagoCurso ? "Pago en curso" : tituloReserva(cita),
                start,
                end,
                allDay: false,
                tipo: esPagoCurso ? "pago-curso" : "reserva",
                resource: { ...cita, _nombreProfesional: String(nombreResuelto ?? "").trim() },
            });
            totalCitas += 1;
        }

        let totalBloqueos = 0;

        // Bloqueos del día — expandidos por día (un bloqueo multi-día aporta el
        // segmento de este día con su mismo horario).
        for (const segmento of expandirBloqueosPorDia(bloqueos ?? [])) {
            // segmento.start se construyó en hora local desde la clave civil del
            // día del segmento: sus componentes locales devuelven esa misma clave.
            if (claveDiaDe(segmento.start) !== claveDia) continue;

            const columnaId = registrarColumna(
                segmento.resource?.id_profesional,
                String(segmento.resource?.nombreProfesional ?? "").trim() || "Box inactivo"
            );
            bloqueosPorColumna.get(columnaId).push(segmento);
            totalBloqueos += 1;
        }

        return { columnas, citasPorColumna, bloqueosPorColumna, totalCitas, totalBloqueos, fueraDeHorario };
    }, [reservas, bloqueos, claveDia, listaProfesionales, idProfesionalRestringido, nombreProfesionalPorId, base, tope]);

    const horas = useMemo(() => {
        const lista = [];
        for (let h = horaMinima; h <= horaMaxima - 1; h += 1) lista.push(h);
        return lista;
    }, [horaMinima, horaMaxima]);

    // ── Acciones del drawer ─────────────────────────────────────────────────

    function cerrarSeleccion() {
        setSeleccion(null);
    }

    // El formulario de creación parte de los datos del paciente precargado
    // ("Agendar Cita"), no en blanco: la grilla hace lo mismo al clickear un
    // slot (abrirPopupSeleccion en calendario/page.jsx). Sin esto, llegar desde
    // la lista de pacientes y cambiar a la panorámica abría el formulario vacío.
    function formularioCreacionVacio() {
        const precarga = pacientePrecargado || {};
        return {
            nombrePaciente: precarga.nombre || "",
            apellidoPaciente: precarga.apellido || "",
            rut: precarga.rut || "",
            tipo_documento: precarga.tipo_documento || TIPOS_DOCUMENTO.RUT,
            telefono: precarga.telefono || "",
            email: precarga.email || "",
            motivoBloqueo: "",
            prestacion: "",
            modalidad: "presencial",
            monto_reserva: "",
            motivo_reserva: "",
            prevision: "",
            comentario: "",
            fechasRepeticion: [],
            confirmacionFechasRepeticion: false,
        };
    }

    function abrirCreacionEnColumna(idColumna, nombreColumna, start, end, form = null) {
        onDescartarSeleccionTemporal?.();
        setSeleccion({
            modo: "create",
            cita: {
                id_profesional: idColumna,
                _nombreProfesional: nombreColumna,
            },
            draft: {
                start,
                end,
                profesional: nombreColumna || "Sin box",
                estadoReserva: "reservada",
                id_reserva: null,
            },
            form: form || formularioCreacionVacio(),
        });
    }

    // ── Handle imperativo ──────────────────────────────────────────────────
    // El CTA "Nueva reserva" (y "Agendar ahora"/"Registrar y Agendar") viven en
    // calendario/page.jsx, que NO renderiza el drawer de la grilla en esta vista:
    // el botón les expone el formulario propio de la panorámica. `paciente`
    // sobreescribe la precarga (los setters del calendario aún no habrían
    // refrescado la prop al mismo tick). Sin columnas visibles no hay dónde
    // crear: devuelve false para que el llamador lo informe.
    useImperativeHandle(ref, () => ({
        abrirCreacion({ start, end, paciente = null } = {}) {
            const columna = columnasVisibles[0];
            if (!columna) return false;
            const base = formularioCreacionVacio();
            abrirCreacionEnColumna(
                columna.id,
                columna.nombre,
                start,
                end,
                paciente
                    ? {
                        ...base,
                        nombrePaciente: paciente.nombre ?? base.nombrePaciente,
                        apellidoPaciente: paciente.apellido ?? base.apellidoPaciente,
                        rut: paciente.rut ?? base.rut,
                        tipo_documento: paciente.tipo_documento
                            ? tipoDocumentoDe(paciente.tipo_documento)
                            : base.tipo_documento,
                        telefono: paciente.telefono ?? base.telefono,
                        email: paciente.email ?? base.email,
                    }
                    : null
            );
            return true;
        },
    }));

    async function confirmarCreacion() {
        if (seleccion?.modo !== "create") return;
        const idProfesional = normalizarId(seleccion.cita?.id_profesional);
        const ok = await onConfirmarCreacion?.({
            idProfesional,
            nombreProfesional: seleccion.draft?.profesional ?? "",
            draft: seleccion.draft,
            form: seleccion.form,
        });
        if (ok) cerrarSeleccion();
    }

    async function bloquearHorarioSeleccionado(motivo) {
        if (seleccion?.modo !== "create") return;
        const idProfesional = normalizarId(seleccion.cita?.id_profesional);
        const ok = await onBloquearCreacion?.({
            idProfesional,
            draft: seleccion.draft,
            motivo,
        });
        if (ok) cerrarSeleccion();
    }

    function abrirEvento(evento) {
        if (evento?.tipo === "bloqueo") {
            const bloqueo = evento.resource ?? evento;
            const nombre = String(
                bloqueo.nombreProfesional
                || (nombreProfesionalPorId.get(normalizarId(bloqueo.id_profesional)) ?? "")
            ).trim();
            onSeleccionarBloqueo?.(bloqueo, nombre);
            return;
        }

        if (evento?.tipo === "pago-curso") {
            toast("Esta reserva está en proceso de pago y no puede ser modificada.", { icon: "🔒" });
            return;
        }

        const cita = evento?.resource;
        if (!cita?.id_reserva) {
            toast.error("No se encontró el ID de la reserva");
            return;
        }

        // Cierra cualquier edición abierta de la grilla del calendario para que
        // nunca haya dos drawers simultáneos.
        onDescartarSeleccionTemporal?.();

        setSeleccion({
            modo: "edit",
            cita,
            draft: {
                start: evento.start,
                end: evento.end,
                profesional: String(cita._nombreProfesional ?? "").trim() || "Sin box",
                estadoReserva: cita.estadoReserva ?? "reservada",
                id_reserva: cita.id_reserva,
                // Box propio de la cita: lo lee el selector de cambio de agenda
                // del drawer (igual que el borrador del camino de la grilla).
                id_profesional: normalizarId(cita.id_profesional),
            },
            form: {
                nombrePaciente: cita.nombrePaciente ?? "",
                apellidoPaciente: cita.apellidoPaciente ?? "",
                rut: cita.rut ?? "",
                tipo_documento: tipoDocumentoDe(cita.tipo_documento),
                telefono: cita.telefono ?? "",
                email: cita.email ?? "",
                motivoBloqueo: "",
                prestacion: cita.nombre_prestacion ?? cita.prestacion ?? "",
                modalidad: cita.modalidad ?? "presencial",
                monto_reserva: cita.monto_reserva ?? "",
                motivo_reserva: cita.motivo_reserva ?? "",
                prevision: valorEditableReserva(cita.prevision),
                comentario: valorEditableReserva(cita.comentario),
                fechasRepeticion: [],
                confirmacionFechasRepeticion: false,
            },
        });
    }

    // Cambio de agenda (box) de la cita EN EDICIÓN desde el drawer. El destino
    // real vive en cita.id_profesional (confirmarActualizacion y cambiarEstado
    // lo leen de ahí, igual que hayChoque para validar choques en la columna
    // nueva); el borrador lleva el mismo id para que el selector del drawer
    // muestre y filtre bien. La categoría no puede diferir: el selector solo
    // ofrece boxes de la misma categoría del box actual.
    function cambiarProfesionalSeleccion(nuevoId) {
        const id = normalizarId(nuevoId);
        if (!id || seleccion?.modo !== "edit") return;
        const nombre = String(nombreProfesionalPorId.get(id) ?? "").trim()
            || seleccion.draft.profesional;
        setSeleccion((prev) => (
            prev ? {
                ...prev,
                cita: { ...prev.cita, id_profesional: id, _nombreProfesional: nombre },
                draft: { ...prev.draft, id_profesional: id, profesional: nombre },
            } : prev
        ));
    }

    function dentroDeRangoAgenda(start, end) {
        if (!(start instanceof Date) || Number.isNaN(start.getTime())) return false;
        if (!(end instanceof Date) || Number.isNaN(end.getTime())) return false;
        const minutosInicio = start.getHours() * 60 + start.getMinutes();
        const minutosFin = end.getHours() * 60 + end.getMinutes();
        return minutosInicio >= base && minutosFin <= tope && end > start;
    }

    // ── Arrastre sobre la grilla: misma dinámica que la vista semanal ────────
    // Arrastrar sobre el fondo libre selecciona el horario a agendar (el rango
    // se congela antes de entrar en el pasado o sobre una cita/bloqueo, igual
    // que onSelecting en react-big-calendar); arrastrar una cita la mueve en el
    // tiempo y entre columnas (profesionales). Un clic suelto equivale a un solo
    // slot de 15 minutos.
    const columnaRefs = useRef(new Map());
    const arrastreRef = useRef(null);       // estado vivo del arrastre (geometría)
    const rangoArrastreRef = useRef(null);  // último rango válido bajo el cursor
    const finArrastreRef = useRef(0);       // timestamp: traga el click posterior a un arrastre
    const [vistaPreviaArrastre, setVistaPreviaArrastre] = useState(null);
    // Auto-scroll en los bordes mientras se arrastra: sostener el puntero en la
    // franja de un costado abre el paso hacia profesionales fuera de la vista.
    const punteroArrastreRef = useRef({ x: 0, y: 0 });
    const bordeArrastreRef = useRef({ lado: null, desde: 0 });
    const autoScrollRafRef = useRef(0);

    const registrarColumnaRef = useCallback((id, elemento) => {
        if (elemento) columnaRefs.current.set(id, elemento);
        else columnaRefs.current.delete(id);
    }, []);

    const etiquetaHoraDe = useCallback((minutos) => (
        `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`
    ), []);

    // fecha-ok: unir el día civil mostrado con minutos de la grilla en hora
    // local, sin Z final (misma receta que convertirFechaHora).
    const fechaDeMinutos = useCallback((minutos) => (
        new Date(`${claveDia}T${etiquetaHoraDe(minutos)}:00`)
    ), [claveDia, etiquetaHoraDe]);

    function columnaBajoElCursor(clientX) {
        for (const [id, elemento] of columnaRefs.current) {
            if (!elemento) continue;
            const rect = elemento.getBoundingClientRect();
            if (clientX >= rect.left && clientX < rect.right) return id;
        }
        return null;
    }

    function nombreDeColumna(id) {
        return String(datosPorDia.columnas.find((columna) => columna.id === id)?.nombre ?? "").trim();
    }

    function minutosDeCursor(idColumna, clientY) {
        const elemento = columnaRefs.current.get(idColumna);
        if (!elemento) return null;
        const rect = elemento.getBoundingClientRect();
        return base + (clientY - rect.top) / PX_POR_MINUTO;
    }

    function toastDeRangoInvalido(inicioMin) {
        // fecha-ok: instante contra instante, ambos en el reloj local.
        if (fechaDeMinutos(inicioMin) < new Date()) {
            toast.error("No puedes mover ni agendar citas en horarios pasados.");
        } else {
            toast.error("Esta hora tiene un bloqueo u hora preexistente.");
        }
    }

    // El "onSelecting" de la vista semanal: un rango candidato es válido si cae
    // dentro del día, no es pasado y la columna destino está libre (la propia
    // cita se ignora cuando se mueve).
    function validarRango(idColumna, inicioMin, finMin, ignorarIdReserva) {
        if (!idColumna || idColumna === "sin-profesional") return false;
        const start = fechaDeMinutos(inicioMin);
        const end = fechaDeMinutos(finMin);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
        if (start < new Date()) return false;
        if (hayChoque(start, end, idColumna, ignorarIdReserva)) return false;
        return true;
    }

    function iniciarArrastreCreacion(columna, event) {
        if (event.button !== 0) return;
        const idColumna = columna?.id && columna.id !== "sin-profesional" ? columna.id : "";
        if (!idColumna) return;
        const crudo = minutosDeCursor(idColumna, event.clientY);
        if (crudo === null) return;
        const anclaMin = Math.max(base, Math.min(Math.floor(crudo / PASO_MINUTOS) * PASO_MINUTOS, tope - PASO_MINUTOS));
        if (!validarRango(idColumna, anclaMin, anclaMin + PASO_MINUTOS, null)) {
            toastDeRangoInvalido(anclaMin);
            return;
        }
        event.preventDefault();

        arrastreRef.current = { tipo: "crear", anclaMin, idColumnaOrigen: idColumna, seMovio: false, startX: event.clientX, startY: event.clientY };
        rangoArrastreRef.current = { idColumna, inicioMin: anclaMin, finMin: anclaMin + PASO_MINUTOS };
        setVistaPreviaArrastre({ tipo: "crear", idColumna, inicioMin: anclaMin, finMin: anclaMin + PASO_MINUTOS });
        document.body.style.userSelect = "none";
        window.addEventListener("mousemove", enMoverArrastre);
        window.addEventListener("mouseup", enTerminarArrastre);
        window.addEventListener("keydown", enCancelarArrastre);
    }

    function iniciarArrastreCita(evento, columna, event) {
        if (!onMoverReserva || event.button !== 0) return;
        if (evento?.tipo !== "reserva" || !evento?.id_reserva) return; // bloqueos y pago en curso no se arrastran
        const idColumna = columna?.id ?? "";
        const cursorMin0 = minutosDeCursor(idColumna, event.clientY);
        if (cursorMin0 === null) return;
        const inicio0 = evento.start.getHours() * 60 + evento.start.getMinutes();
        const duracionMin = Math.max(PASO_MINUTOS, Math.round((evento.end - evento.start) / 60000));
        event.preventDefault();

        arrastreRef.current = {
            tipo: "mover",
            evento,
            ignorarIdReserva: evento.id_reserva,
            idColumnaOrigen: idColumna,
            idColumna,
            desplazamiento: cursorMin0 - inicio0, // punto de agarre dentro de la cita
            duracionMin,
            seMovio: false,
            startX: event.clientX,
            startY: event.clientY,
        };
        rangoArrastreRef.current = { idColumna, inicioMin: inicio0, finMin: inicio0 + duracionMin };
        document.body.style.userSelect = "none";
        window.addEventListener("mousemove", enMoverArrastre);
        window.addEventListener("mouseup", enTerminarArrastre);
        window.addEventListener("keydown", enCancelarArrastre);
    }

    function moverArrastre(event) {
        punteroArrastreRef.current = { x: event.clientX, y: event.clientY };
        actualizarAutoScroll();
        aplicarArrastreEn(event.clientX, event.clientY);
    }

    function aplicarArrastreEn(clientX, clientY) {
        const estado = arrastreRef.current;
        if (!estado) return;

        const idColumna = columnaBajoElCursor(clientX) ?? estado.idColumna ?? estado.idColumnaOrigen;
        const minutosCursor = minutosDeCursor(idColumna, clientY);
        if (!idColumna || minutosCursor === null) return;

        if (!estado.seMovio) {
            const cruzoUmbral = Math.abs(clientX - estado.startX) > 4 || Math.abs(clientY - estado.startY) > 4;
            const cambioColumna = idColumna !== estado.idColumnaOrigen;
            if (!cruzoUmbral && !cambioColumna) return;
            estado.seMovio = true;
        }

        if (estado.tipo === "crear") {
            const slotCursor = Math.floor(minutosCursor / PASO_MINUTOS) * PASO_MINUTOS;
            const inicioMin = Math.max(base, Math.min(Math.min(estado.anclaMin, slotCursor), tope - PASO_MINUTOS));
            const finMin = Math.min(tope, Math.max(estado.anclaMin, slotCursor) + PASO_MINUTOS);
            if (finMin <= inicioMin) return;
            // Rango inválido → la selección se congela en el último válido.
            if (!validarRango(idColumna, inicioMin, finMin, null)) return;
            rangoArrastreRef.current = { idColumna, inicioMin, finMin };
            setVistaPreviaArrastre({ tipo: "crear", idColumna, inicioMin, finMin });
            return;
        }

        // Mover: la cita sigue al cursor conservando el punto de agarre.
        let inicioMin = minutosCursor - estado.desplazamiento;
        inicioMin = Math.round(inicioMin / PASO_MINUTOS) * PASO_MINUTOS;
        inicioMin = Math.max(base, Math.min(inicioMin, tope - estado.duracionMin));
        const finMin = inicioMin + estado.duracionMin;
        if (!validarRango(idColumna, inicioMin, finMin, estado.ignorarIdReserva)) return;
        estado.idColumna = idColumna;
        rangoArrastreRef.current = { idColumna, inicioMin, finMin };
        setVistaPreviaArrastre({ tipo: "mover", idColumna, inicioMin, finMin, evento: estado.evento });
    }

    // ── Auto-scroll lateral durante el arrastre ──────────────────────────────
    // Sostener el puntero en la franja de un borde hace avanzar la grilla hacia
    // ese lado (tras la espera configurada), y con ella la cita/selección bajo
    // el puntero quieto se re-evalúa cada frame.

    function detenerAutoScroll() {
        if (autoScrollRafRef.current) {
            cancelAnimationFrame(autoScrollRafRef.current);
            autoScrollRafRef.current = 0;
        }
        bordeArrastreRef.current = { lado: null, desde: 0 };
    }

    function pasoAutoScroll() {
        const estado = arrastreRef.current;
        const contenedor = contenedorScrollRef.current;
        if (!estado || !contenedor) {
            detenerAutoScroll();
            return;
        }

        const { x } = punteroArrastreRef.current;
        const rect = contenedor.getBoundingClientRect();
        const franjaIzquierda = rect.left + AUTOSCROLL_ZONA_PX;
        const franjaDerecha = rect.right - AUTOSCROLL_ZONA_PX;

        let lado = null;
        let intensidad = 0; // 0..1: qué tan adentro de la franja está el puntero
        if (x < franjaIzquierda) {
            lado = "izquierda";
            intensidad = Math.min(1, (franjaIzquierda - x) / AUTOSCROLL_ZONA_PX);
        } else if (x > franjaDerecha) {
            lado = "derecha";
            intensidad = Math.min(1, (x - franjaDerecha) / AUTOSCROLL_ZONA_PX);
        }

        const borde = bordeArrastreRef.current;
        if (!lado || lado !== borde.lado) {
            // Salió de la franja o cambió de lado: la espera se reinicia.
            bordeArrastreRef.current = lado ? { lado, desde: Date.now() } : { lado: null, desde: 0 };
            if (!lado) {
                detenerAutoScroll();
                return;
            }
        }

        if (Date.now() - bordeArrastreRef.current.desde < AUTOSCROLL_ESPERA_MS) {
            autoScrollRafRef.current = requestAnimationFrame(pasoAutoScroll);
            return;
        }

        const delta = Math.round(AUTOSCROLL_PX_POR_FRAME * (0.35 + intensidad) * (lado === "izquierda" ? -1 : 1));
        const maximo = contenedor.scrollWidth - contenedor.clientWidth;
        const nuevo = Math.max(0, Math.min(contenedor.scrollLeft + delta, maximo));
        if (nuevo !== contenedor.scrollLeft) {
            contenedor.scrollLeft = nuevo;
            // La grilla se movió bajo el puntero quieto: re-evaluar el arrastre.
            aplicarArrastreEn(punteroArrastreRef.current.x, punteroArrastreRef.current.y);
        }

        if (nuevo === 0 || nuevo === maximo) {
            // No hay más contenido hacia ese lado: cortar hasta el próximo
            // movimiento del mouse (que relanza el bucle si sigue en la franja).
            detenerAutoScroll();
            return;
        }
        autoScrollRafRef.current = requestAnimationFrame(pasoAutoScroll);
    }

    function actualizarAutoScroll() {
        const contenedor = contenedorScrollRef.current;
        if (!contenedor || !arrastreRef.current) return;
        const { x } = punteroArrastreRef.current;
        const rect = contenedor.getBoundingClientRect();
        const enFranja = x < rect.left + AUTOSCROLL_ZONA_PX || x > rect.right - AUTOSCROLL_ZONA_PX;
        if (!enFranja) {
            detenerAutoScroll();
            return;
        }
        if (!autoScrollRafRef.current) {
            autoScrollRafRef.current = requestAnimationFrame(pasoAutoScroll);
        }
    }

    function limpiarEscuchasArrastre() {
        window.removeEventListener("mousemove", enMoverArrastre);
        window.removeEventListener("mouseup", enTerminarArrastre);
        window.removeEventListener("keydown", enCancelarArrastre);
    }

    function terminarArrastre() {
        limpiarEscuchasArrastre();
        detenerAutoScroll();
        document.body.style.userSelect = "";
        const estado = arrastreRef.current;
        arrastreRef.current = null;
        const rango = rangoArrastreRef.current;
        rangoArrastreRef.current = null;
        setVistaPreviaArrastre(null);

        if (!estado || !rango) return;

        if (estado.tipo === "crear") {
            // El clic suelto también pasa por acá: abre un slot de 15 minutos.
            finArrastreRef.current = Date.now();
            if (!validarRango(rango.idColumna, rango.inicioMin, rango.finMin, null)) {
                toastDeRangoInvalido(rango.inicioMin);
                return;
            }
            const start = fechaDeMinutos(rango.inicioMin);
            const end = fechaDeMinutos(rango.finMin);
            const nombreColumna = nombreDeColumna(rango.idColumna);

            if (seleccion?.modo === "create") {
                setSeleccion((prev) => (
                    prev ? {
                        ...prev,
                        cita: {
                            id_profesional: rango.idColumna,
                            _nombreProfesional: nombreColumna,
                        },
                        draft: {
                            ...prev.draft,
                            start,
                            end,
                            profesional: nombreColumna || "Sin box",
                        },
                    } : prev
                ));
                return;
            }

            abrirCreacionEnColumna(rango.idColumna, nombreColumna, start, end);
            return;
        }

        // Mover: soltar sin arrastrar es un clic → abre el drawer como siempre.
        if (!estado.seMovio) return;
        finArrastreRef.current = Date.now();
        if (!validarRango(rango.idColumna, rango.inicioMin, rango.finMin, estado.ignorarIdReserva)) {
            toastDeRangoInvalido(rango.inicioMin);
            return;
        }
        cerrarSeleccion();
        onDescartarSeleccionTemporal?.();
        onMoverReserva(estado.evento.resource ?? estado.evento, rango.idColumna, nombreDeColumna(rango.idColumna), fechaDeMinutos(rango.inicioMin), fechaDeMinutos(rango.finMin));
    }

    function cancelarArrastre(event) {
        if (event.key !== "Escape") return;
        limpiarEscuchasArrastre();
        detenerAutoScroll();
        document.body.style.userSelect = "";
        arrastreRef.current = null;
        rangoArrastreRef.current = null;
        setVistaPreviaArrastre(null);
        finArrastreRef.current = Date.now();
    }

    // Identidades estables para las escuchas de window: apuntan siempre a la
    // última lógica renderizada y permiten limpiar al desmontar.
    const logicaArrastreRef = useRef(null);
    useEffect(() => {
        logicaArrastreRef.current = { moverArrastre, terminarArrastre, cancelarArrastre };
    });
    const enMoverArrastre = useCallback((event) => logicaArrastreRef.current?.moverArrastre(event), []);
    const enTerminarArrastre = useCallback(() => logicaArrastreRef.current?.terminarArrastre(), []);
    const enCancelarArrastre = useCallback((event) => logicaArrastreRef.current?.cancelarArrastre(event), []);

    useEffect(() => () => {
        window.removeEventListener("mousemove", enMoverArrastre);
        window.removeEventListener("mouseup", enTerminarArrastre);
        window.removeEventListener("keydown", enCancelarArrastre);
        if (autoScrollRafRef.current) cancelAnimationFrame(autoScrollRafRef.current);
    }, [enMoverArrastre, enTerminarArrastre, enCancelarArrastre]);

    // Respaldo táctil: en pantallas touch el par mousedown/mouseup sintético no
    // siempre llega; el clic directo abre un slot de 15 minutos como la semanal.
    function clicRespaldoFondo(columna, event) {
        if (Date.now() - finArrastreRef.current < 400) return;
        const idColumna = columna?.id && columna.id !== "sin-profesional" ? columna.id : "";
        if (!idColumna) return;
        const crudo = minutosDeCursor(idColumna, event.clientY);
        if (crudo === null) return;
        const inicioMin = Math.max(base, Math.min(Math.floor(crudo / PASO_MINUTOS) * PASO_MINUTOS, tope - PASO_MINUTOS));
        const finMin = inicioMin + PASO_MINUTOS;
        if (!validarRango(idColumna, inicioMin, finMin, null)) {
            toastDeRangoInvalido(inicioMin);
            return;
        }
        const start = fechaDeMinutos(inicioMin);
        const end = fechaDeMinutos(finMin);
        const nombreColumna = String(columna.nombre ?? "").trim();
        abrirCreacionEnColumna(idColumna, nombreColumna, start, end);
    }

    // Choque contra las citas/bloqueos del PROFESIONAL de la cita abierta (o de
    // la columna indicada, para agendar/mover con arrastre): en la panorámica el
    // recurso es la columna, no el profesional seleccionado en el calendario.
    // ignorarIdReserva excluye la propia cita al moverla (no choca consigo misma).
    function hayChoque(start, end, idColumna = normalizarId(seleccion?.cita?.id_profesional), ignorarIdReserva = null) {
        for (const evento of datosPorDia.citasPorColumna.get(idColumna) ?? []) {
            if (ignorarIdReserva && evento.id_reserva === ignorarIdReserva) continue;
            if (evento.id_reserva === seleccion?.draft?.id_reserva) continue;
            if (start < evento.end && end > evento.start) return true;
        }
        for (const segmento of datosPorDia.bloqueosPorColumna.get(idColumna) ?? []) {
            if (start < segmento.end && end > segmento.start) return true;
        }
        return false;
    }

    function actualizarHoraSeleccion(campo, valorHora) {
        if (!seleccion || !valorHora) return;

        const [horas, minutos] = valorHora.split(":").map(Number);
        if (Number.isNaN(horas) || Number.isNaN(minutos)) return;

        const duracion = seleccion.draft.end.getTime() - seleccion.draft.start.getTime();
        const nuevoInicio = new Date(seleccion.draft.start);
        const nuevoFin = new Date(seleccion.draft.end);

        if (campo === "start") {
            nuevoInicio.setHours(horas, minutos, 0, 0);
            // Arrastra el fin manteniendo la duración original (igual que el calendario).
            nuevoFin.setTime(nuevoInicio.getTime() + duracion);
        } else {
            nuevoFin.setHours(horas, minutos, 0, 0);
            if (nuevoFin <= nuevoInicio) {
                toast.error("La hora de término debe ser posterior al inicio.");
                return;
            }
        }

        if (!dentroDeRangoAgenda(nuevoInicio, nuevoFin)) {
            toast.error(`Horario fuera del rango permitido (${String(horaMinima).padStart(2, "0")}:00 – ${String(horaMaxima).padStart(2, "0")}:00).`);
            return;
        }

        const idColumna = normalizarId(seleccion.cita?.id_profesional);
        if (hayChoque(nuevoInicio, nuevoFin, idColumna, seleccion.draft?.id_reserva)) {
            toast.error("Esta hora tiene un bloqueo u hora preexistente.");
            return;
        }

        setSeleccion((prev) => (
            prev ? { ...prev, draft: { ...prev.draft, start: nuevoInicio, end: nuevoFin } } : prev
        ));
    }

    function actualizarFechaSeleccion(valorFecha) {
        if (!seleccion || !valorFecha) return;

        const [year, month, day] = valorFecha.split("-").map(Number);
        if ([year, month, day].some(Number.isNaN)) return;

        const nuevoInicio = new Date(seleccion.draft.start);
        const nuevoFin = new Date(seleccion.draft.end);

        nuevoInicio.setFullYear(year, month - 1, day);
        nuevoFin.setFullYear(year, month - 1, day);

        if (!dentroDeRangoAgenda(nuevoInicio, nuevoFin)) {
            toast.error(`Solo puedes agendar entre ${String(horaMinima).padStart(2, "0")}:00 y ${String(horaMaxima).padStart(2, "0")}:00 horas, con un rango válido.`);
            return;
        }

        const idColumna = normalizarId(seleccion.cita?.id_profesional);
        if (hayChoque(nuevoInicio, nuevoFin, idColumna, seleccion.draft?.id_reserva)) {
            toast.error("Esta hora tiene un bloqueo u hora preexistente.");
            return;
        }

        setSeleccion((prev) => (
            prev ? { ...prev, draft: { ...prev.draft, start: nuevoInicio, end: nuevoFin } } : prev
        ));
    }

    async function confirmarActualizacion() {
        if (!seleccion?.draft?.id_reserva) return;

        const actualizado = await onActualizarReserva?.(
            seleccion.form.nombrePaciente,
            seleccion.form.apellidoPaciente,
            seleccion.form.rut,
            seleccion.form.telefono,
            seleccion.form.email,
            claveDiaDe(seleccion.draft.start),
            seleccion.draft.start.toTimeString().slice(0, 8),
            claveDiaDe(seleccion.draft.end),
            seleccion.draft.end.toTimeString().slice(0, 8),
            seleccion.draft.estadoReserva || seleccion.cita.estadoReserva || "reservada",
            seleccion.cita.id_profesional,
            seleccion.draft.id_reserva,
            String(seleccion.cita._nombreProfesional ?? "").trim(),
            seleccion.form.monto_reserva ?? "",
            seleccion.form.motivo_reserva ?? "",
            seleccion.form.prevision ?? "",
            seleccion.form.comentario ?? "",
            seleccion.form.tipo_documento
        );

        if (actualizado) cerrarSeleccion();
    }

    async function cambiarEstado(estadoNuevo) {
        if (!seleccion?.draft?.id_reserva) return;

        const actualizado = await onActualizarReserva?.(
            seleccion.form.nombrePaciente,
            seleccion.form.apellidoPaciente,
            seleccion.form.rut,
            seleccion.form.telefono,
            seleccion.form.email,
            claveDiaDe(seleccion.draft.start),
            seleccion.draft.start.toTimeString().slice(0, 8),
            claveDiaDe(seleccion.draft.end),
            seleccion.draft.end.toTimeString().slice(0, 8),
            estadoNuevo,
            seleccion.cita.id_profesional,
            seleccion.draft.id_reserva,
            String(seleccion.cita._nombreProfesional ?? "").trim(),
            seleccion.form.monto_reserva ?? "",
            seleccion.form.motivo_reserva ?? "",
            seleccion.form.prevision ?? "",
            seleccion.form.comentario ?? "",
            seleccion.form.tipo_documento
        );

        if (actualizado) cerrarSeleccion();
    }

    async function eliminarSeleccion() {
        if (!seleccion?.draft?.id_reserva) return;
        await onEliminarReserva?.(seleccion.draft.id_reserva);
        cerrarSeleccion();
    }

    // ── Render ──────────────────────────────────────────────────────────────

    const fechaEtiqueta = fecha instanceof Date && !Number.isNaN(fecha.getTime())
        ? formatFechaLarga(fecha)
        : "";

    const sinProfesionales = datosPorDia.columnas.length === 0;
    const etiquetaHoraMinima = `${String(horaMinima).padStart(2, "0")}:00`;
    const etiquetaHoraMaxima = `${String(horaMaxima).padStart(2, "0")}:00`;

    // Sin chrome de tarjeta: el calendario ya monta esta vista dentro de su
    // card (border + rounded + sombra); acá solo va la barra de datos y la grilla.
    return (
        <div className="relative flex flex-col">
            {/* Chip de selección durante el arrastre: el mismo de la vista semanal */}
            {vistaPreviaArrastre?.tipo === "crear" && (
                <div className="pointer-events-none absolute right-4 top-4 z-20 rounded-xl border border-[#007AFF]/20 bg-white/95 px-3 py-2 text-xs shadow-md backdrop-blur">
                    <div className="font-semibold text-[#0062CC]">Seleccionando horario</div>
                    <div className="mt-0.5 text-slate-600">{fechaEtiqueta}</div>
                    <div className="mt-0.5 font-medium tabular-nums text-slate-800">
                        {etiquetaHoraDe(vistaPreviaArrastre.inicioMin)} – {etiquetaHoraDe(vistaPreviaArrastre.finMin)}
                    </div>
                </div>
            )}
            <style>{`
                .pano-celda:hover { background-color: rgba(168, 85, 247, 0.04); }
                .pano-reserva-vidrio {
                    backdrop-filter: blur(6px);
                    -webkit-backdrop-filter: blur(6px);
                    box-shadow:
                        inset 0 1px 0 rgba(255, 255, 255, 0.85),
                        inset 0 0 0 1px rgba(255, 255, 255, 0.35),
                        0 2px 10px -4px rgba(15, 23, 42, 0.16);
                }
                /* Scrollbar nativo y siempre visible: la horizontal (height) vive
                   abajo de la grilla y la vertical (width) a la derecha. Estilizar
                   el scrollbar lo vuelve clásico (no overlay), así no se esconde al
                   dejar de mover el puntero. Los colores estándar cubren Firefox y
                   los Chrome nuevos, que con ellos ignoran ::-webkit-scrollbar.
                   Antes existía una barra proxy arriba sincronizada a mano con el
                   scroll real: escribir scrollLeft en ambos sentidos peleaba con el
                   gesto nativo del trackpad y la grilla vibraba. Sin proxy el
                   scroll es 100% nativo: fluido y sin vibración. */
                .pano-scroll {
                    scrollbar-width: thin;
                    scrollbar-color: #94a3b8 #f1f5f9;
                }
                .pano-scroll::-webkit-scrollbar {
                    width: 10px;
                    height: 12px;
                }
                .pano-scroll::-webkit-scrollbar-thumb {
                    background: #cbd5e1;
                    border: 2px solid #f1f5f9;
                    border-radius: 9999px;
                }
                .pano-scroll::-webkit-scrollbar-thumb:hover {
                    background: #94a3b8;
                }
                .pano-scroll::-webkit-scrollbar-track {
                    background: #f1f5f9;
                }
            `}</style>
            {/* Barra superior: día mostrado + totales del centro */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                <p className="text-[13px] font-semibold capitalize text-slate-700">
                    {fechaEtiqueta || "Vista panorámica diaria"}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                    {datosPorDia.fueraDeHorario > 0 && (
                        <span
                            className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600"
                            title={`Citas de este día que quedan fuera del horario de la agenda (${etiquetaHoraMinima} – ${etiquetaHoraMaxima}). Revísalas en la vista Día o Semana.`}
                        >
                            {datosPorDia.fueraDeHorario} fuera de horario
                        </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                        {datosPorDia.totalCitas} {datosPorDia.totalCitas === 1 ? "cita" : "citas"}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                        {datosPorDia.totalBloqueos} {datosPorDia.totalBloqueos === 1 ? "bloqueo" : "bloqueos"}
                    </span>
                </div>
            </div>

            {cargando ? (
                <div className="flex items-center justify-center py-24" role="status" aria-live="polite">
                    <svg className="h-8 w-8 animate-spin text-[#007AFF]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                </div>
            ) : sinProfesionales ? (
                <div className="flex flex-col items-center justify-center gap-3 py-20">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                    </svg>
                    <p className="text-sm font-medium text-slate-400">No hay boxes ingresados en el sistema</p>
                </div>
            ) : (
                <>
                    {/* Scroll nativo del contenedor: la barra horizontal estilizada
                        (siempre visible) queda al fondo de la grilla. */}
                    <div
                        ref={contenedorScrollRef}
                        className="pano-scroll overflow-auto"
                        style={{ height: "calc(100vh - 330px)", minHeight: 520 }}
                    >
                    {/* w-max: el contenido define el ancho → scroll horizontal real */}
                    <div className="w-max">
                        {/* Encabezado — fijo arriba durante el scroll vertical */}
                        <div className="sticky top-0 z-20 flex border-b border-slate-100 bg-white">
                            <div
                                className="sticky left-0 z-30 flex shrink-0 items-end justify-center bg-white pb-2 text-[9px] font-semibold tracking-wide text-slate-400"
                                style={{ width: ANCHO_GUTTER }}
                            >
                                {husoCortoZona(fecha instanceof Date ? fecha : undefined)}
                            </div>
                            {datosPorDia.columnas.map((columna) => (
                                <EncabezadoProfesional
                                    key={columna.id}
                                    columna={columna}
                                    totalCitas={(datosPorDia.citasPorColumna.get(columna.id) ?? []).length}
                                    totalBloqueos={(datosPorDia.bloqueosPorColumna.get(columna.id) ?? []).length}
                                />
                            ))}
                        </div>

                        {/* Cuerpo — gutter horario fijo a la izquierda + una columna por profesional */}
                        <div className="flex">
                            <div
                                className="sticky left-0 z-10 shrink-0 border-r border-slate-100 bg-white"
                                style={{ width: ANCHO_GUTTER, height: alturaTotal }}
                                aria-hidden="true"
                            >
                                {horas.map((hora) => (
                                    <span
                                        key={hora}
                                        className="absolute right-2 text-[11px] font-medium tabular-nums text-slate-400"
                                        style={{ top: (hora - horaMinima) * ALTURA_HORA + 4 }}
                                    >
                                        {String(hora).padStart(2, "0")}:00
                                    </span>
                                ))}
                            </div>
                            {datosPorDia.columnas.map((columna) => {
                                const borradorCreacion = (() => {
                                    if (seleccion?.modo !== "create") return null;
                                    if (normalizarId(seleccion.cita?.id_profesional) !== columna.id) return null;
                                    const { start, end } = seleccion.draft ?? {};
                                    if (!start || !end) return null;
                                    const inicioMin = start.getHours() * 60 + start.getMinutes();
                                    const finMin = end.getHours() * 60 + end.getMinutes();
                                    const esBloqueo = Boolean(seleccion.form?.motivoBloqueo?.trim());
                                    return {
                                        start,
                                        end,
                                        inicioMin,
                                        finMin,
                                        esBloqueo,
                                        titulo: esBloqueo ? "Bloquear horario" : "Nuevo agendamiento",
                                    };
                                })();
                                return (
                                <CuerpoProfesional
                                    key={columna.id}
                                    columna={columna}
                                    citas={datosPorDia.citasPorColumna.get(columna.id) ?? []}
                                    bloqueos={datosPorDia.bloqueosPorColumna.get(columna.id) ?? []}
                                    base={base}
                                    tope={tope}
                                    alturaTotal={alturaTotal}
                                    esHoy={esHoy}
                                    minutosAhora={minutosAhora}
                                    activeFilters={activeFilters}
                                    onAbrirEvento={abrirEvento}
                                    onMouseDownFondo={iniciarArrastreCreacion}
                                    onMouseDownCita={iniciarArrastreCita}
                                    onMouseClickFondo={clicRespaldoFondo}
                                    vistaPrevia={
                                        vistaPreviaArrastre && vistaPreviaArrastre.idColumna === columna.id
                                            ? vistaPreviaArrastre
                                            : null
                                    }
                                    borradorCreacion={borradorCreacion}
                                    registrarColumnaRef={registrarColumnaRef}
                                    finArrastreRef={finArrastreRef}
                                />
                                );
                            })}
                        </div>
                    </div>
                </div>
                </>
            )}

            {/* Detalle de la cita — mismo drawer de la grilla del calendario.
                Las tarifas son las de la categoría del box de esta cita
                (misma regla que la grilla: lib/tarifasBox.js). */}
            {seleccion && (
                <AppointmentDrawer
                    reserva={seleccion.modo === "edit" ? {
                        id_reserva: seleccion.draft.id_reserva,
                        nombrePaciente: seleccion.form.nombrePaciente,
                        apellidoPaciente: seleccion.form.apellidoPaciente,
                        rut: seleccion.form.rut,
                        telefono: seleccion.form.telefono,
                        email: seleccion.form.email,
                        estadoReserva: seleccion.draft.estadoReserva,
                    } : null}
                    start={seleccion.draft.start}
                    end={seleccion.draft.end}
                    mode={seleccion.modo}
                    onClose={cerrarSeleccion}
                    onConfirmar={seleccion.modo === "create" ? confirmarCreacion : undefined}
                    onBloquear={seleccion.modo === "create" ? bloquearHorarioSeleccionado : undefined}
                    onActualizar={seleccion.modo === "edit" ? confirmarActualizacion : undefined}
                    onCambiarEstado={cambiarEstado}
                    onEliminar={eliminarSeleccion}
                    onVerFichaClinica={onVerFichaClinica}
                    cargandoFichaClinica={cargandoFichaClinica}
                    onRegistrarPaciente={onRegistrarPaciente}
                    registrandoPaciente={registrandoPaciente}
                    listaProfesionales={listaProfesionales}
                    // Cambio de agenda (box) en edición. Perfil restringido a su
                    // propia agenda: no recibe el callback y el selector no se dibuja.
                    onCambiarProfesional={idProfesionalRestringido ? undefined : cambiarProfesionalSeleccion}
                    listaPrestaciones={listaPrestaciones}
                    listaTarifasProfesional={tarifasDeBox(todasLasTarifas, listaProfesionales, seleccion.cita.id_profesional)}
                    id_profesional={seleccion.cita.id_profesional}
                    selectionDraft={seleccion.draft}
                    popupForm={seleccion.form}
                    onPopupFormChange={(campo, valor) => (
                        setSeleccion((prev) => (prev ? { ...prev, form: { ...prev.form, [campo]: valor } } : prev))
                    )}
                    actualizarHora={actualizarHoraSeleccion}
                    actualizarFecha={actualizarFechaSeleccion}
                    formatHora={formatHoraCorta}
                    formatFechaLarga={formatFechaLarga}
                    horaMinima={horaMinima}
                    horaMaxima={horaMaxima}
                />
            )}
        </div>
    );
}

// forwardRef: el calendario pasa un ref para abrir el formulario de creación
// propio de esta vista — el drawer de la grilla no se renderiza en panorámica.
export const VistaPanoramicaDiaria = forwardRef(VistaPanoramicaDiariaBase);
