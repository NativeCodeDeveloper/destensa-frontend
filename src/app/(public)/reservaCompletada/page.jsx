"use client";

// Paso 4 del flujo publico: confirmacion de la reserva. SOLO LEE del contexto
// global (lo que escribieron los pasos 1, 2 y 3) y limpia al salir.
// NOTA ESTILO: version neutra a la espera del diseño del diseñador.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";

const NOMBRES_MES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export default function ReservaCompletada() {
    const router = useRouter();
    const { reserva, limpiarReserva } = useReservaPublica();

    const paciente = reserva.datosPaciente;
    const completa = Boolean(
        reserva.idTarifa && reserva.fecha && reserva.horaInicio && paciente
    );

    // Sin una reserva en curso (entrada directa o refresco tras limpiar): se
    // ofrece volver al inicio del flujo.
    if (!completa) {
        return (
            <section className="flex min-h-screen items-center justify-center bg-white px-4">
                <div className="text-center">
                    <h1 className="text-2xl font-bold text-slate-900">
                        No hay una reserva en curso
                    </h1>
                    <Link
                        href="/seleccionTratamiento"
                        className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
                    >
                        Ir a seleccionar servicio
                    </Link>
                </div>
            </section>
        );
    }

    const [anio, mes, dia] = reserva.fecha.split("-");
    const fechaLarga = `${Number(dia)} de ${NOMBRES_MES[Number(mes) - 1]} de ${anio}`;

    const detalles = [
        { etiqueta: "Paciente", valor: `${paciente.nombre} ${paciente.apellido}`.trim() },
        { etiqueta: "Servicio", valor: reserva.nombreServicio },
        { etiqueta: "Categoría", valor: reserva.nombreCategoria },
        { etiqueta: "Fecha", valor: fechaLarga },
        { etiqueta: "Hora", valor: reserva.horaInicio },
        {
            etiqueta: "Lugar de atención",
            valor: reserva.agendaAsignada?.nombreProfesional ?? "Por confirmar",
        },
    ];

    function salir() {
        limpiarReserva();
        router.push("/");
    }

    return (
        <section className="min-h-screen bg-white py-10">
            <div className="mx-auto w-full max-w-md px-4">

                <h1 className="text-center text-2xl font-bold text-slate-900">
                    Su reserva ha sido{" "}
                    <span className="text-slate-700">registrada con éxito</span>
                </h1>
                <p className="mt-2 text-center text-sm text-slate-500">
                    Guarda estos datos: te contactaremos para confirmar la cita.
                </p>

                <div className="mt-6 rounded-lg border border-slate-200 p-5">
                    <div className="divide-y divide-slate-100">
                        {detalles.map((detalle) => (
                            <div
                                key={detalle.etiqueta}
                                className="flex items-start justify-between gap-4 py-3 text-sm"
                            >
                                <span className="shrink-0 text-slate-500">{detalle.etiqueta}</span>
                                <span className="text-right font-medium text-slate-900">
                                    {detalle.valor}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-[13px] leading-relaxed text-slate-600">
                        Te enviaremos un mensaje un día antes de tu atención. No olvides
                        confirmar tu cita por WhatsApp o correo en el recordatorio. ¡Te
                        esperamos!
                    </div>
                </div>

                <div className="mt-6 text-center">
                    <button
                        type="button"
                        onClick={salir}
                        className="inline-flex items-center rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-700"
                    >
                        Volver al inicio
                    </button>
                </div>
            </div>
        </section>
    );
}
