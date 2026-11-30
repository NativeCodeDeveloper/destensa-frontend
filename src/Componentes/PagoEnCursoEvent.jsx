"use client";

/**
 * PagoEnCursoEvent.jsx
 * Contenido visual de una reserva con pago en curso (estadoPeticion === 3).
 * Extraído de calendario/page.jsx para compartirlo con la vista panorámica
 * diaria: misma franja rayada, candado y etiqueta en ambas vistas.
 * La reserva va protegida y de solo lectura: el bloque no es editable.
 */
export function PagoEnCursoEvent({ event }) {
    return (
        <div
            title="Pago en curso · Reserva protegida y disponible solo para lectura"
            className="flex h-full w-full items-center gap-1.5 px-1.5 py-1"
            style={{
                borderLeft: "3px solid rgba(107,114,128,0.8)",
                background: "repeating-linear-gradient(45deg,rgba(156,163,175,0.08) 0px,rgba(156,163,175,0.08) 4px,transparent 4px,transparent 10px)",
            }}
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-3 w-3 flex-shrink-0 text-slate-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
            >
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
            </svg>
            <span className="truncate text-[11px] font-semibold text-slate-600">
                Pago en curso
            </span>
        </div>
    );
}
