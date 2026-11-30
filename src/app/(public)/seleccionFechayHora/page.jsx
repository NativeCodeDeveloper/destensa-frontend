"use client";

// Ruta vieja del paso 2 (sin categoria). Si hay una categoria en curso en el
// contexto, redirige a la ruta dinamica /seleccionFechayHora/[idCategoriaAtencion].
// Si no, ofrece comenzar el flujo desde el paso 1.
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";

export default function SeleccionarFechayHora() {
    const router = useRouter();
    const { reserva } = useReservaPublica();

    useEffect(() => {
        if (reserva.idCategoriaAtencion) {
            router.replace(`/seleccionFechayHora/${reserva.idCategoriaAtencion}`);
        }
    }, [reserva.idCategoriaAtencion, router]);

    return (
        <section className="flex min-h-screen flex-col items-center justify-center bg-white px-4 text-center">
            <h1 className="text-2xl font-bold text-slate-900">Seleccione fecha y hora</h1>
            <p className="mt-2 max-w-md text-sm text-slate-500">
                Esta direcci&oacute;n cambi&oacute;. Comienza la reserva desde el paso 1
                para elegir el servicio y luego la fecha con las horas disponibles.
            </p>
            <Link
                href="/seleccionTratamiento"
                className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
            >
                Ir a seleccionar servicio
            </Link>
        </section>
    );
}
