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
import { TIPOS_DOCUMENTO, esDocumentoExtranjero, formatearRut, limpiarPasaporte, limpiarRut, validarDocumento } from "@/lib/rut";
import { celularParaBackend, errorCelular, formatearCelular } from "@/lib/paginaPublica/celular";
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
    rutInvalido: "El RUT no es válido (revisa el dígito verificador).",
    "documento-invalido": "El documento debe tener entre 5 y 20 letras o números.",
    "tipo-documento-invalido": "Elige el tipo de documento.",
    telefonoInvalido: "Ingresa un celular chileno de 9 dígitos que empiece con 9.",
    sinConexion: "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.",
};

// Campo del documento según el tipo. Chile usa RUT (módulo 11); quien no tiene RUT
// reserva con pasaporte o DNI/cédula de su país (sin dígito verificador).
const DOCUMENTOS = {
    [TIPOS_DOCUMENTO.RUT]: { etiqueta: "RUT", placeholder: "12.345.678-5", ayuda: "Se valida el dígito verificador", formatear: formatearRut },
    [TIPOS_DOCUMENTO.PASAPORTE]: { etiqueta: "N° de pasaporte", placeholder: "AB1234567", ayuda: "Letras y números, sin espacios ni guiones", formatear: limpiarPasaporte },
    [TIPOS_DOCUMENTO.DNI]: { etiqueta: "N° de DNI o cédula", placeholder: "30123456", ayuda: "Letras y números, sin espacios ni guiones", formatear: limpiarPasaporte },
};

function camposDelFormulario(tipoDocumento) {
    return [
        { nombre: "nombre", etiqueta: "Nombre", tipo: "text", placeholder: "Camila", autoComplete: "given-name" },
        { nombre: "apellido", etiqueta: "Apellido", tipo: "text", placeholder: "Rojas", autoComplete: "family-name" },
        {
            nombre: "rut", tipo: "text", autoComplete: "off", ancho: true, ...DOCUMENTOS[tipoDocumento],
            validar: (valor) => validarDocumento({ tipo: tipoDocumento, valor }) || null,
        },
        { nombre: "email", etiqueta: "Correo electrónico", tipo: "email", placeholder: "tu@correo.cl", autoComplete: "email", ayuda: "Opcional", opcional: true, ancho: true },
        {
            nombre: "telefono", etiqueta: "Celular", tipo: "tel", inputMode: "numeric", prefijo: "+56", placeholder: "9 1234 5678",
            autoComplete: "tel-national", ayuda: "Te enviaremos el recordatorio a este número", ancho: true,
            formatear: formatearCelular,
            validar: (valor) => errorCelular(valor) || null,
        },
    ];
}

function leerFormulario(formulario, campos) {
    const datos = new FormData(formulario);
    return Object.fromEntries(campos.map(({ nombre }) => [nombre, String(datos.get(nombre) ?? "").trim()]));
}

function validarPaciente(valores, campos) {
    const faltante = campos.find((c) => !c.opcional && !valores[c.nombre]);
    if (faltante) return `Completa el campo ${faltante.etiqueta.toLowerCase()}.`;
    return campos.map((c) => c.validar?.(valores[c.nombre])).find(Boolean) ?? null;
}

// Lo que espera el backend: documento limpio con su tipo y celular "+569XXXXXXXX".
// El backend vuelve a validar y normalizar: el front solo adelanta el aviso.
function pacienteParaBackend(valores, tipoDocumento) {
    return {
        ...valores,
        rut: esDocumentoExtranjero(tipoDocumento) ? limpiarPasaporte(valores.rut) : limpiarRut(valores.rut),
        tipo_documento: tipoDocumento,
        telefono: celularParaBackend(valores.telefono),
    };
}

export default function FormularioDeReservas() {
    const router = useRouter();
    const { reserva, listo, guardarDatosPaciente, asignarAgenda } = useReservaPublica();
    const [enviando, setEnviando] = useState(false);
    const [tipoDocumento, setTipoDocumento] = useState(TIPOS_DOCUMENTO.RUT);
    const campos = camposDelFormulario(tipoDocumento);
    const yaConfirmada = Boolean(reserva.agendaAsignada);

    // Volver con "atrás" después de confirmar no debe permitir reenviar (duplicaría la reserva).
    useEffect(() => {
        if (listo && yaConfirmada) router.replace("/reservaCompletada");
    }, [listo, yaConfirmada, router]);

    if (!listo || yaConfirmada) return null;
    if (!reserva.idTarifa || !reserva.fecha || !reserva.horaInicio || reserva.fecha < hoyCivil()) return <SinReservaEnCurso />;

    async function enviar(evento) {
        evento.preventDefault();
        const valores = leerFormulario(evento.currentTarget, campos);
        const error = validarPaciente(valores, campos);
        if (error) return toast.error(error);
        const paciente = pacienteParaBackend(valores, tipoDocumento);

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
                        <SelectorDocumento tipo={tipoDocumento} onCambiar={setTipoDocumento} />
                        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                            {campos.map((campo) => (
                                // El campo del documento se reinicia al cambiar de tipo.
                                <Campo key={campo.nombre === "rut" ? `rut-${tipoDocumento}` : campo.nombre} {...campo} />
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
                        {/* Sin precio (0 o sin dato) la fila "Valor" no se muestra. */}
                        {Number(reserva.precio) > 0 && (
                            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                                <span className="text-sm text-slate-500">Valor</span>
                                <span className="text-lg font-bold text-slate-900">{formatearPrecio(reserva.precio)}</span>
                            </div>
                        )}
                    </aside>
                </div>
            </div>
        </section>
    );
}

// RUT para quien tiene; si no, pasaporte o DNI/cédula de su país.
function SelectorDocumento({ tipo, onCambiar }) {
    const extranjero = esDocumentoExtranjero(tipo);
    const opcion = (activo) => `rounded-lg px-3 py-2 text-sm font-medium transition ${
        activo ? "bg-white text-marca shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"
    }`;
    return (
        <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-slate-700">Documento de identidad</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                <button type="button" aria-pressed={!extranjero} onClick={() => onCambiar(TIPOS_DOCUMENTO.RUT)} className={opcion(!extranjero)}>
                    RUT
                </button>
                <button type="button" aria-pressed={extranjero} onClick={() => !extranjero && onCambiar(TIPOS_DOCUMENTO.PASAPORTE)} className={opcion(extranjero)}>
                    Pasaporte u otro documento
                </button>
            </div>
            {extranjero && (
                <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de documento">
                    {[[TIPOS_DOCUMENTO.PASAPORTE, "Pasaporte"], [TIPOS_DOCUMENTO.DNI, "DNI o cédula"]].map(([valor, texto]) => (
                        <button
                            key={valor}
                            type="button"
                            role="radio"
                            aria-checked={tipo === valor}
                            onClick={() => onCambiar(valor)}
                            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                                tipo === valor ? "border-marca bg-marca-suave text-marca" : "border-slate-200 text-slate-600 hover:border-slate-300"
                            }`}
                        >
                            {texto}
                        </button>
                    ))}
                </div>
            )}
        </fieldset>
    );
}

// Campos con `validar` muestran su error al salir del campo y lo limpian al corregir.
function Campo({ nombre, etiqueta, tipo, inputMode, prefijo, placeholder, autoComplete, ayuda, opcional, ancho, formatear, validar }) {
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
            <div className="relative">
                {prefijo && (
                    <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-sm font-medium text-slate-500" aria-hidden>
                        {prefijo}
                    </span>
                )}
                <input
                    id={nombre}
                    name={nombre}
                    type={tipo}
                    inputMode={inputMode}
                    placeholder={placeholder}
                    autoComplete={autoComplete}
                    required={!opcional}
                    aria-invalid={Boolean(error)}
                    aria-describedby={`${nombre}-ayuda`}
                    onChange={alCambiar}
                    onBlur={alSalir}
                    className={`w-full rounded-xl border bg-white py-3 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:ring-2 ${
                        prefijo ? "pl-14" : "pl-4"
                    } ${
                        error ? "border-red-400 focus:border-red-500 focus:ring-red-500/15" : "border-slate-200 focus:border-marca focus:ring-marca/15"
                    }`}
                />
            </div>
            <p id={`${nombre}-ayuda`} className={`mt-1 text-xs ${error ? "text-red-600" : "text-slate-400"}`}>
                {error ?? ayuda}
            </p>
        </div>
    );
}
