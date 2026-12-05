"use client";

// Paso 1 del flujo público: el paciente elige un tratamiento (tarifa). La tarifa
// define categoría, duración y precio; el box lo asigna el backend al confirmar.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, RotateCw, SearchX } from "lucide-react";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";
import PasosReserva from "../_reserva/PasosReserva";
import { obtenerTratamientos } from "../_reserva/api";
import { formatearDuracion, formatearPrecio } from "../_reserva/formato";

const TODAS = "todas";

function agruparPorCategoria(tratamientos) {
    const grupos = new Map();
    for (const tratamiento of tratamientos) {
        const id = tratamiento.idCategoriaAtencion;
        if (!grupos.has(id)) grupos.set(id, { id, nombre: tratamiento.descripcionCategoria, tratamientos: [] });
        grupos.get(id).tratamientos.push(tratamiento);
    }
    return [...grupos.values()];
}

export default function SeleccionTratamiento() {
    const router = useRouter();
    const { seleccionarAtencion } = useReservaPublica();
    const [tratamientos, setTratamientos] = useState([]);
    const [estado, setEstado] = useState("cargando"); // cargando | listo | error
    const [filtro, setFiltro] = useState(TODAS);

    const cargar = useCallback(async () => {
        setEstado("cargando");
        try {
            setTratamientos(await obtenerTratamientos());
            setEstado("listo");
        } catch {
            setEstado("error");
        }
    }, []);

    useEffect(() => {
        cargar();
    }, [cargar]);

    const categorias = useMemo(() => agruparPorCategoria(tratamientos), [tratamientos]);
    const visibles = filtro === TODAS ? categorias : categorias.filter((c) => c.id === filtro);

    function elegir(tratamiento) {
        seleccionarAtencion(tratamiento);
        router.push(`/seleccionFechayHora/${tratamiento.idCategoriaAtencion}`);
    }

    return (
        <section className="min-h-screen py-10 sm:py-14">
            <div className="mx-auto w-full max-w-5xl px-4">
                <PasosReserva actual={1} />

                <header className="mt-10">
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Elige tu tratamiento</h1>
                    <p className="mt-2 max-w-xl text-[15px] text-slate-500">
                        Selecciona la atención que necesitas. En el siguiente paso, revisa y selecciona la hora disponible.
                    </p>
                </header>

                {estado === "listo" && categorias.length > 1 && (
                    <div className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filtrar por categoría">
                        <ChipFiltro activo={filtro === TODAS} onClick={() => setFiltro(TODAS)}>Todas</ChipFiltro>
                        {categorias.map((c) => (
                            <ChipFiltro key={c.id} activo={filtro === c.id} onClick={() => setFiltro(c.id)}>{c.nombre}</ChipFiltro>
                        ))}
                    </div>
                )}

                <div className="mt-8">
                    {estado === "cargando" && <GrillaCargando />}
                    {estado === "error" && <EstadoError onReintentar={cargar} />}
                    {estado === "listo" && categorias.length === 0 && <EstadoVacio />}
                    {estado === "listo" && visibles.map((categoria) => (
                        <div key={categoria.id} className="mb-10 last:mb-0">
                            <h2 className="mb-4 text-sm font-semibold text-slate-900">{categoria.nombre}</h2>
                            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {categoria.tratamientos.map((tratamiento) => (
                                    <li key={tratamiento.id_tarifaProfesional}>
                                        <TarjetaTratamiento tratamiento={tratamiento} onElegir={elegir} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

function TarjetaTratamiento({ tratamiento, onElegir }) {
    return (
        <button
            type="button"
            onClick={() => onElegir(tratamiento)}
            className="group flex h-full w-full flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-marca/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca focus-visible:ring-offset-2"
        >
            <span className="text-xs font-medium text-marca">{tratamiento.descripcionCategoria}</span>
            <span className="mt-1 text-lg font-semibold leading-snug text-slate-900">{tratamiento.nombreServicio}</span>
            <span className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                <Clock className="size-3.5" aria-hidden />
                {formatearDuracion(tratamiento.duracion_min)}
            </span>
            <span className="mt-auto flex items-end justify-between gap-3 pt-6">
                {/* Sin precio (0 o sin dato) la tarjeta no lo muestra. */}
                {Number(tratamiento.precio) > 0 && (
                    <span className="text-xl font-bold text-slate-900">{formatearPrecio(tratamiento.precio)}</span>
                )}
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-marca">
                    Reservar
                    <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
            </span>
        </button>
    );
}

function ChipFiltro({ activo, onClick, children }) {
    return (
        <button
            type="button"
            role="tab"
            aria-selected={activo}
            onClick={onClick}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
                activo ? "border-marca bg-marca text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
        >
            {children}
        </button>
    );
}


function GrillaCargando() {
    return (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Cargando tratamientos">
            {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="h-3 w-20 rounded bg-slate-100" />
                    <div className="mt-3 h-5 w-3/4 rounded bg-slate-100" />
                    <div className="mt-4 h-6 w-16 rounded-full bg-slate-100" />
                    <div className="mt-8 h-6 w-24 rounded bg-slate-100" />
                </li>
            ))}
        </ul>
    );
}

function EstadoError({ onReintentar }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="font-semibold text-slate-900">No pudimos cargar los tratamientos</p>
            <p className="mt-1 text-sm text-slate-500">Revisa tu conexión e inténtalo de nuevo, o contáctanos por WhatsApp.</p>
            <button
                type="button"
                onClick={onReintentar}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-marca px-5 py-2.5 text-sm font-semibold text-white hover:bg-marca-oscuro"
            >
                <RotateCw className="size-4" aria-hidden />
                Reintentar
            </button>
        </div>
    );
}

function EstadoVacio() {
    return (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <SearchX className="mx-auto size-8 text-slate-300" aria-hidden />
            <p className="mt-3 font-semibold text-slate-900">Aún no hay tratamientos disponibles</p>
            <p className="mt-1 text-sm text-slate-500">Escríbenos por WhatsApp y te ayudamos a agendar.</p>
        </div>
    );
}
