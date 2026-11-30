import { Check } from "lucide-react";

const PASOS = ["Tratamiento", "Fecha y hora", "Tus datos", "Confirmación"];

/** Indicador de avance del flujo público. `actual` parte en 1. */
export default function PasosReserva({ actual }) {
    return (
        <ol className="flex items-center gap-2" aria-label="Pasos de la reserva">
            {PASOS.map((nombre, i) => {
                const numero = i + 1;
                const hecho = numero < actual;
                const activo = numero === actual;
                return (
                    <li key={nombre} className="flex min-w-0 flex-1 items-center gap-2" aria-current={activo ? "step" : undefined}>
                        <span
                            className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                                hecho ? "bg-marca text-white" : activo ? "bg-ambar text-marca-oscuro" : "bg-slate-100 text-slate-400"
                            }`}
                        >
                            {hecho ? <Check className="size-3.5" strokeWidth={3} /> : numero}
                        </span>
                        <span className={`hidden truncate text-sm sm:block ${activo ? "font-semibold text-slate-900" : "text-slate-500"}`}>
                            {nombre}
                        </span>
                        {numero < PASOS.length && <span className="h-px flex-1 bg-slate-200" aria-hidden />}
                    </li>
                );
            })}
        </ol>
    );
}
