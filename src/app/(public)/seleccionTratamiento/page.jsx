"use client";

import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { useEffect, useState } from "react";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";

export default function SeleccionTratamiento() {
    const [tarifas, setTarifas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const API = process.env.NEXT_PUBLIC_API_URL;
    const { seleccionarAtencion } = useReservaPublica();

    const router = useRouter();

    function navegar(idCategoriaAtencion) {
        router.push(`/seleccionFechayHora/${idCategoriaAtencion}`);
    }


    // NICODEX: trae todas las tarifas activas de la clinica
    async function seleccionarTodos() {
        try {
            const res = await fetch(`${API}/tarifasProfesional/seleccionarTodasTarifasConNombres`, {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                },
            });

            if (!res.ok) {
                return toast.error("No se pudo encontrar servicios disponibles. Por favor contactenos por otro medio");
            }

            const data = await res.json();
            if (Array.isArray(data)) setTarifas(data);
        } catch (error) {
            return toast.error("No se pudo encontrar servicios disponibles. Por favor contactenos por otro medio");
        } finally {
            setCargando(false);
        }
    }

    useEffect(() => {
        seleccionarTodos();
    }, []);






    return (
        <section className="min-h-screen bg-white py-10">
            <div className="mx-auto w-full max-w-5xl px-4">
                <h1 className="text-2xl font-bold text-slate-900">
                    Seleccione el servicio
                </h1>

                {cargando ? (
                    <p className="mt-6 text-sm text-slate-500">Cargando servicios...</p>
                ) : tarifas.length === 0 ? (
                    <p className="mt-6 text-sm text-slate-500">
                        No hay servicios disponibles por ahora.
                    </p>
                ) : (
                    <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {tarifas.map((tarifa) => (
                            <li key={tarifa.id_tarifaProfesional}>
                                <button
                                    type="button"
                                    onClick={() => navegar(tarifa.idCategoriaAtencion)}
                                    className="w-full rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-400 hover:bg-slate-50"
                                >
                                    <h2 className="text-base font-semibold text-slate-900">
                                        {tarifa.nombreServicio}
                                    </h2>
                                    <p className="mt-1 text-sm text-slate-500">
                                        {tarifa.descripcionCategoria}
                                    </p>
                                    <p className="mt-3 text-sm text-slate-700">
                                        Duraci&oacute;n: {tarifa.duracion_min} min
                                    </p>
                                    <p className="mt-1 text-base font-bold text-slate-900">
                                        ${Number(tarifa.precio || 0).toLocaleString("es-CL")}
                                    </p>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
