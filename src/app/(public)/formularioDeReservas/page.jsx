"use client";

// Paso 3 del flujo publico: datos del paciente + confirmacion de la reserva.
// Envia id_tarifaProfesional + fecha + horaInicio (del contexto) a
// POST /reservaPacientes/insertarReservaAtencion, que asigna automaticamente
// la primera agenda libre de la categoria y responde con el lugar de atencion.
// NOTA ESTILO: version Destensa pendiente de revision del diseñador.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useReservaPublica } from "@/ContextosGlobales/ReservaPublicaContext";
import { rutValido } from "@/lib/rut";

export default function Formulario() {
    const router = useRouter();
    const { reserva, guardarDatosPaciente, asignarAgenda } = useReservaPublica();
    const [enviando, setEnviando] = useState(false);

    // Sin categoria/fecha/hora en el contexto no hay nada que reservar: se
    // ofrece volver al inicio del flujo.
    const flujoCompleto = Boolean(
        reserva.idCategoriaAtencion && reserva.fecha && reserva.horaInicio
    );

    // NICODEX: valida los campos y envia la reserva al endpoint por atenciones.
    // El backend asigna automaticamente la primera agenda libre de la categoria
    // (con GET_LOCK) y responde con el lugar de atencion asignado.
    async function enviar(evento) {
        evento.preventDefault();
        const datos = new FormData(evento.currentTarget);
        const nombre = (datos.get("nombre") ?? "").toString().trim();
        const apellido = (datos.get("apellido") ?? "").toString().trim();
        const rut = (datos.get("rut") ?? "").toString().trim();
        const correo = (datos.get("correo") ?? "").toString().trim();
        const telefono = (datos.get("telefono") ?? "").toString().trim();

        if (!nombre || !apellido || !rut || !telefono) {
            return toast.error("Completa todos los campos para continuar.");
        }
        if (!rutValido(rut)) {
            return toast.error("El RUT no es válido (revisa el dígito verificador).");
        }

        setEnviando(true);
        try {
            const res = await fetch("/reservaPacientes/insertarReservaAtencion", {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({
                    idCategoriaAtencion: Number(reserva.idCategoriaAtencion),
                    duracionMin: Number(reserva.duracionMin || 0),
                    fecha: reserva.fecha,
                    horaInicio: reserva.horaInicio,
                    nombre,
                    apellido,
                    rut,
                    telefono,
                    email: correo,
                }),
            });
            const respuesta = await res.json().catch(() => null);

            if (res.ok && respuesta?.success) {
                guardarDatosPaciente({ nombre, apellido, rut, telefono, email: correo });
                asignarAgenda(respuesta.data ?? null);
                router.push("/reservaCompletada");
                return;
            }

            if (respuesta?.message === "conflicto") {
                toast.error("La hora acaba de ocuparse. Vuelve al paso anterior y elige otra.");
                return;
            }
            toast.error("No se pudo registrar la reserva. Inténtalo nuevamente.");
        } catch (error) {
            console.error(error);
            toast.error("Error de conexión con el servidor.");
        } finally {
            setEnviando(false);
        }
    }

    return (
        <section className="relative min-h-screen bg-white py-10">
            <div className="mx-auto w-full max-w-2xl px-4">

                <Link
                    href="/seleccionFechayHora"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
                >
                    ← Volver
                </Link>

                <h1 className="mt-6 text-2xl font-bold text-slate-900">
                    Tus datos de reserva
                </h1>

                {flujoCompleto && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                        <p>
                            <span className="font-semibold text-slate-900">{reserva.nombreCategoria || "Categoría seleccionada"}</span>
                        </p>
                        <p className="mt-0.5">
                            {reserva.fecha.split("-").reverse().join("/")} a las {reserva.horaInicio}
                        </p>
                    </div>
                )}

                {flujoCompleto ? (
                    <form
                        className="mt-6 rounded-lg border border-slate-200 p-5"
                        onSubmit={enviar}
                    >
                        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                            <div className="min-w-0">
                                <label htmlFor="nombre" className="mb-1.5 block text-sm font-medium text-slate-700">
                                    Nombre
                                </label>
                                <input
                                    id="nombre"
                                    name="nombre"
                                    type="text"
                                    placeholder="Camila"
                                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-slate-900"
                                />
                            </div>

                            <div className="min-w-0">
                                <label htmlFor="apellido" className="mb-1.5 block text-sm font-medium text-slate-700">
                                    Apellido
                                </label>
                                <input
                                    id="apellido"
                                    name="apellido"
                                    type="text"
                                    placeholder="Rojas"
                                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-slate-900"
                                />
                            </div>

                            <div className="min-w-0 sm:col-span-2">
                                <label htmlFor="rut" className="mb-1.5 block text-sm font-medium text-slate-700">
                                    RUT
                                </label>
                                <input
                                    id="rut"
                                    name="rut"
                                    type="text"
                                    placeholder="12345678K"
                                    onChange={(evento) => {
                                        evento.target.value = evento.target.value.replace(/[.\-]/g, "");
                                    }}
                                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-slate-900"
                                />
                                <p className="mt-1 text-xs text-slate-400">
                                    Sin puntos ni guión · se valida el dígito verificador
                                </p>
                            </div>

                            <div className="min-w-0 sm:col-span-2">
                                <label htmlFor="correo" className="mb-1.5 block text-sm font-medium text-slate-700">
                                    Correo electrónico
                                </label>
                                <input
                                    id="correo"
                                    name="correo"
                                    type="email"
                                    placeholder="tu@correo.cl"
                                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-slate-900"
                                />
                            </div>

                            <div className="min-w-0 sm:col-span-2">
                                <label htmlFor="telefono" className="mb-1.5 block text-sm font-medium text-slate-700">
                                    Teléfono
                                </label>
                                <input
                                    id="telefono"
                                    name="telefono"
                                    type="tel"
                                    placeholder="+56 9 1234 5678"
                                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-slate-900"
                                />
                            </div>
                        </div>

                        <div className="mt-6 flex justify-center">
                            <button
                                type="submit"
                                disabled={enviando}
                                className="inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-700 disabled:opacity-60 sm:w-auto"
                            >
                                {enviando ? "Registrando..." : "Confirmar reserva"}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="mt-6 rounded-lg border border-slate-200 p-6 text-center">
                        <p className="text-sm text-slate-500">
                            No hay una selección de servicio, fecha u hora en curso.
                        </p>
                        <Link
                            href="/seleccionTratamiento"
                            className="mt-4 inline-flex items-center rounded-lg border border-slate-200 px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            Comenzar desde el paso 1
                        </Link>
                    </div>
                )}
            </div>
        </section>
    );
}
