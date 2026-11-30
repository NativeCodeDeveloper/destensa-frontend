"use client";

// Paso 4 del flujo público: confirmación. Solo lee el contexto que escribieron
// los pasos anteriores y lo limpia al salir. El box asignado no se muestra al
// paciente: es una decisión interna de la clínica.
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";
import PasosReserva from "../_reserva/PasosReserva";
import SinReservaEnCurso from "../_reserva/SinReservaEnCurso";
import { fechaLarga, formatearDuracion, formatearPrecio } from "../_reserva/formato";

export default function ReservaCompletada() {
    const router = useRouter();
    const { reserva, listo, limpiarReserva } = useReservaPublica();
    const paciente = reserva.datosPaciente;

    if (!listo) return null;
    if (!reserva.idTarifa || !reserva.fecha || !reserva.horaInicio || !paciente) return <SinReservaEnCurso />;

    const detalles = [
        { etiqueta: "Paciente", valor: `${paciente.nombre} ${paciente.apellido}` },
        { etiqueta: "Tratamiento", valor: reserva.nombreServicio },
        { etiqueta: "Fecha", valor: <span className="first-letter:uppercase">{fechaLarga(reserva.fecha)}</span> },
        { etiqueta: "Hora", valor: `${reserva.horaInicio} – ${reserva.horaFinalizacion}` },
        { etiqueta: "Duración", valor: formatearDuracion(reserva.duracionMin) },
        { etiqueta: "Valor", valor: formatearPrecio(reserva.precio) },
    ];

    function volverAlInicio() {
        limpiarReserva();
        router.push("/");
    }

    return (
        <section className="min-h-screen py-10 sm:py-14">
            <div className="mx-auto w-full max-w-5xl px-4">
                <PasosReserva actual={4} />

                <div className="mx-auto mt-10 max-w-md">
                    <div className="text-center">
                        <CheckCircle2 className="mx-auto size-14 text-marca" strokeWidth={1.5} aria-hidden />
                        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">¡Reserva confirmada!</h1>
                        <p className="mt-2 text-[15px] text-slate-500">Guarda estos datos para tu atención.</p>
                    </div>

                    <dl className="mt-8 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5">
                        {detalles.map(({ etiqueta, valor }) => (
                            <div key={etiqueta} className="flex items-start justify-between gap-4 py-3.5 text-sm">
                                <dt className="shrink-0 text-slate-500">{etiqueta}</dt>
                                <dd className="text-right font-medium text-slate-900">{valor}</dd>
                            </div>
                        ))}
                    </dl>

                    <p className="mt-4 rounded-2xl bg-ambar-suave p-4 text-[13px] leading-relaxed text-slate-700">
                        Te enviaremos un recordatorio un día antes de tu atención. Si necesitas cambiar la hora, escríbenos por WhatsApp.
                    </p>

                    <button
                        type="button"
                        onClick={volverAlInicio}
                        className="mt-6 w-full rounded-xl bg-marca px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-marca-oscuro"
                    >
                        Volver al inicio
                    </button>
                </div>
            </div>
        </section>
    );
}
