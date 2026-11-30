"use client";

// Paso 3 del flujo público: datos del paciente y confirmación. Se envía solo la
// tarifa, la fecha y la hora: el backend recalcula duración, precio y
// disponibilidad, y asigna automáticamente un box libre.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock } from "lucide-react";
import toast from "react-hot-toast";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";
import { hoyCivil } from "@/lib/fechas";
import { formatearRut, limpiarRut, rutValido } from "@/lib/rut";
import PasosReserva from "../_reserva/PasosReserva";
import SinReservaEnCurso from "../_reserva/SinReservaEnCurso";
import { confirmarReserva } from "../_reserva/api";
import { fechaLarga, formatearDuracion, formatearPrecio } from "../_reserva/formato";

const MENSAJES_ERROR = {
    conflicto: "Esa hora acaba de ocuparse. Vuelve al paso anterior y elige otra.",
    fechaPasada: "La fecha elegida ya pasó. Elige otra fecha.",
    horaPasada: "La hora elegida ya pasó. Elige otra hora.",
    diaNoHabil: "Ese día no tiene atención. Vuelve al paso anterior y elige otra fecha.",
    fueraDeHorario: "La hora elegida está fuera del horario de atención.",
    tarifaNoEncontrada: "El tratamiento ya no está disponible. Elige otro.",
    sinConexion: "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.",
};

const CAMPOS = [
    { nombre: "nombre", etiqueta: "Nombre", tipo: "text", placeholder: "Camila", autoComplete: "given-name" },
    { nombre: "apellido", etiqueta: "Apellido", tipo: "text", placeholder: "Rojas", autoComplete: "family-name" },
    {
        nombre: "rut", etiqueta: "RUT", tipo: "text", placeholder: "12.345.678-5", ayuda: "Se valida el dígito verificador", ancho: true,
        formatear: formatearRut,
        validar: (valor) => (rutValido(valor) ? null : "El RUT no es válido (revisa el dígito verificador)."),
    },
    { nombre: "email", etiqueta: "Correo electrónico", tipo: "email", placeholder: "tu@correo.cl", autoComplete: "email", ayuda: "Opcional",opcional: true, ancho: true },
    { nombre: "telefono", etiqueta: "Teléfono", tipo: "tel", placeholder: "+56 9 1234 5678", autoComplete: "tel", ancho: true },
];

// El RUT viaja sin puntos ni guion, como lo espera el backend.
function leerPaciente(formulario) {
    const datos = new FormData(formulario);
    const paciente = Object.fromEntries(CAMPOS.map(({ nombre }) => [nombre, String(datos.get(nombre) ?? "").trim()]));
    return { ...paciente, rut: limpiarRut(paciente.rut) };
}

function validarPaciente(paciente) {
    const faltante = CAMPOS.find((c) => !c.opcional && !paciente[c.nombre]);
    if (faltante) return `Completa el campo ${faltante.etiqueta.toLowerCase()}.`;
    return CAMPOS.map((c) => c.validar?.(paciente[c.nombre])).find(Boolean) ?? null;
}

export default function FormularioDeReservas() {
    const router = useRouter();
    const { reserva, listo, guardarDatosPaciente, asignarAgenda } = useReservaPublica();
    const [enviando, setEnviando] = useState(false);
    const yaConfirmada = Boolean(reserva.agendaAsignada);

    // Volver con "atrás" después de confirmar no debe permitir reenviar (duplicaría la reserva).
    useEffect(() => {
        if (listo && yaConfirmada) router.replace("/reservaCompletada");
    }, [listo, yaConfirmada, router]);

    if (!listo || yaConfirmada) return null;
    if (!reserva.idTarifa || !reserva.fecha || !reserva.horaInicio || reserva.fecha < hoyCivil()) return <SinReservaEnCurso />;

    async function enviar(evento) {
        evento.preventDefault();
        const paciente = leerPaciente(evento.currentTarget);
        const error = validarPaciente(paciente);
        if (error) return toast.error(error);

        setEnviando(true);
        try {
            const asignada = await confirmarReserva({
                idTarifa: reserva.idTarifa,
                fecha: reserva.fecha,
                horaInicio: reserva.horaInicio,
                paciente,
            });
            guardarDatosPaciente(paciente);
            // Marca la reserva como confirmada aunque el backend no devuelva detalle.
            asignarAgenda(asignada ?? { confirmada: true });
            router.push("/reservaCompletada");
        } catch (err) {
            toast.error(MENSAJES_ERROR[err.codigo] ?? "No se pudo registrar la reserva. Inténtalo nuevamente.");
        } finally {
            setEnviando(false);
        }
    }

    return (
        <section className="min-h-screen py-10 sm:py-14">
            <div className="mx-auto w-full max-w-5xl px-4">
                <PasosReserva actual={3} />

                <Link
                    href={`/seleccionFechayHora/${reserva.idCategoriaAtencion}`}
                    className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
                >
                    <ArrowLeft className="size-4" aria-hidden /> Cambiar fecha u hora
                </Link>

                <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">Completa tus datos</h1>
                <p className="mt-1 text-[15px] text-slate-500">Los usaremos solo para gestionar tu atención.</p>

                <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                    <form onSubmit={enviar} noValidate className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                            {CAMPOS.map((campo) => (
                                <Campo key={campo.nombre} {...campo} />
                            ))}
                        </div>
                        <button
                            type="submit"
                            disabled={enviando}
                            className="mt-6 w-full rounded-xl bg-marca px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-marca-oscuro disabled:opacity-60"
                        >
                            {enviando ? "Confirmando reserva..." : "Confirmar reserva"}
                        </button>
                    </form>

                    <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-6">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Tu reserva</p>
                        <p className="mt-2 text-lg font-semibold text-slate-900">{reserva.nombreServicio}</p>
                        <p className="text-sm text-marca">{reserva.nombreCategoria}</p>
                        <ul className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-sm text-slate-600">
                            <li className="flex items-center gap-2.5">
                                <CalendarDays className="size-4 text-slate-400" aria-hidden />
                                <span className="first-letter:uppercase">{fechaLarga(reserva.fecha)}</span>
                            </li>
                            <li className="flex items-center gap-2.5">
                                <Clock className="size-4 text-slate-400" aria-hidden />
                                {reserva.horaInicio} – {reserva.horaFinalizacion} · {formatearDuracion(reserva.duracionMin)}
                            </li>
                        </ul>
                        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                            <span className="text-sm text-slate-500">Valor</span>
                            <span className="text-lg font-bold text-slate-900">{formatearPrecio(reserva.precio)}</span>
                        </div>
                    </aside>
                </div>
            </div>
        </section>
    );
}

// Campos con `validar` muestran su error al salir del campo y lo limpian al corregir.
function Campo({ nombre, etiqueta, tipo, placeholder, autoComplete, ayuda, opcional, ancho, formatear, validar }) {
    const [error, setError] = useState(null);

    function alCambiar(evento) {
        if (formatear) evento.target.value = formatear(evento.target.value);
        if (error && validar) setError(validar(evento.target.value));
    }

    function alSalir(evento) {
        const valor = evento.target.value.trim();
        if (validar && valor) setError(validar(valor));
    }

    return (
        <div className={`min-w-0 ${ancho ? "sm:col-span-2" : ""}`}>
            <label htmlFor={nombre} className="mb-1.5 block text-sm font-medium text-slate-700">{etiqueta}</label>
            <input
                id={nombre}
                name={nombre}
                type={tipo}
                placeholder={placeholder}
                autoComplete={autoComplete}
                required={!opcional}
                aria-invalid={Boolean(error)}
                aria-describedby={`${nombre}-ayuda`}
                onChange={alCambiar}
                onBlur={alSalir}
                className={`w-full rounded-xl border bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:ring-2 ${
                    error ? "border-red-400 focus:border-red-500 focus:ring-red-500/15" : "border-slate-200 focus:border-marca focus:ring-marca/15"
                }`}
            />
            <p id={`${nombre}-ayuda`} className={`mt-1 text-xs ${error ? "text-red-600" : "text-slate-400"}`}>
                {error ?? ayuda}
            </p>
        </div>
    );
}
