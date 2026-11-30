import Link from "next/link";

/** Se muestra cuando se entra a un paso sin haber completado los anteriores. */
export default function SinReservaEnCurso({ titulo = "No hay una reserva en curso" }) {
    return (
        <section className="flex min-h-[70vh] items-center justify-center px-4">
            <div className="max-w-sm text-center">
                <h1 className="text-2xl font-bold text-slate-900">{titulo}</h1>
                <p className="mt-2 text-sm text-slate-500">Comienza eligiendo el tratamiento que necesitas.</p>
                <Link
                    href="/seleccionTratamiento"
                    className="mt-6 inline-flex items-center rounded-xl bg-marca px-5 py-2.5 text-sm font-semibold text-white hover:bg-marca-oscuro"
                >
                    Elegir tratamiento
                </Link>
            </div>
        </section>
    );
}
