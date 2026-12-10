"use client";

import { fetchConCarga as fetch } from "@/lib/fetchConCarga";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { CalendarPlus, CircleAlert } from "lucide-react";
import ShadcnInput from "@/Componentes/shadcnInput2";
import { ShadcnSelect } from "@/Componentes/shadcnSelect";
import ShadcnDatePicker from "@/Componentes/shadcnDatePicker";
import { Textarea } from "@/components/ui/textarea";
import { RutInput } from "@/Componentes/RutInput";
import { PhoneInput } from "@/Componentes/PhoneInput";
import { TIPOS_DOCUMENTO, esDocumentoExtranjero, limpiarPasaporte, limpiarRut, validarDocumento } from "@/lib/rut";
import { NOMBRES_PREVISION, previsionDesdeId, previsionIdDesdeNombre } from "@/lib/previsiones";
import { rutaAgendarPaciente } from "@/lib/agendarPaciente";
import { buscarPacientePorRut } from "@/lib/buscarPaciente";

const ESTADO_INICIAL = {
  nombre: "",
  apellido: "",
  rut: "",
  tipo_documento: TIPOS_DOCUMENTO.RUT,
  nacimiento: "",
  sexo: "",
  prevision: "FONASA",
  telefono: "",
  correo: "",
  direccion: "",
  pais: "",
  observacion1: "",
  medicamentosUsados: "",
  habitos: "",
};

// Orden de foco al primer error: sigue el orden visual del formulario.
// Solo documento, nombre, apellido y teléfono son obligatorios; el resto viaja
// con su valor por defecto ("1900-01-01", "No especifica", FONASA) o "NO
// INDICADO" cuando no se llena — el backend exige que ningún campo llegue vacío.
const CAMPOS_REQUERIDOS = [
  "rut",
  "nombre",
  "apellido",
  "telefono",
];

const ETIQUETAS = {
  nombre: "Nombres",
  apellido: "Apellidos",
  rut: "Identificación",
  nacimiento: "Fecha de nacimiento",
  sexo: "Sexo",
  prevision: "Previsión",
  telefono: "Teléfono",
  correo: "Correo electrónico",
  direccion: "Dirección residencial",
  pais: "País",
};

export function validarPaciente(datos) {
  const errores = {};

  for (const campo of CAMPOS_REQUERIDOS) {
    if (!String(datos[campo] ?? "").trim()) {
      errores[campo] = `${ETIQUETAS[campo]} es obligatorio.`;
    }
  }

  if (datos.prevision && !previsionIdDesdeNombre(datos.prevision)) {
    errores.prevision = "Seleccione una previsión válida.";
  }

  // El correo es opcional: solo se valida su formato si se ingresó uno.
  if (!errores.correo && String(datos.correo ?? "").trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(datos.correo.trim())) {
    errores.correo = "Ingrese un correo electrónico válido.";
  }

  if (!errores.rut) {
    const errorDocumento = validarDocumento({ tipo: datos.tipo_documento, valor: datos.rut });
    if (errorDocumento) errores.rut = errorDocumento;
  }

  return errores;
}

function Campo({ etiqueta, requerido, error, htmlFor, ancho = "", children }) {
  return (
    <div className={`space-y-1.5 ${ancho}`}>
      <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
        <span>{etiqueta}</span>
        {requerido ? (
          <span className="text-[10px] font-semibold text-slate-400">
            (Obligatorio)
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[12px] font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default function NuevoPacienteModal({ abierto, onCerrar, onCreado, alAgendarExistente }) {
  const API = process.env.NEXT_PUBLIC_API_URL;
  const router = useRouter();
  const [datos, setDatos] = useState(ESTADO_INICIAL);
  const [errores, setErrores] = useState({});
  // null | "registrar" | "agendar": cuál botón del footer está enviando.
  const [enviando, setEnviando] = useState(null);
  const [montado, setMontado] = useState(false);
  const [visible, setVisible] = useState(false);

  // Chequeo en vivo del documento (mismo patrón del drawer de reservas:
  // debounce de 350 ms + AbortController contra /pacientes/buscarRutEspecifico).
  const [pacienteExistente, setPacienteExistente] = useState(null);
  const [buscandoPaciente, setBuscandoPaciente] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState("");

  // Paciente cargado desde el buscador por nombre: mientras exista, el footer
  // ofrece "Actualizar y Agendar" sobre esa fila (id_paciente).
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState(null);
  // Contador de cargas: si se selecciona otro paciente mientras la respuesta
  // anterior sigue en vuelo, la vieja llega tarde y no debe pintar nada.
  const cargaNombreRef = useRef(0);

  const panelRef = useRef(null);
  const focoPrevioRef = useRef(null);

  const esExtranjero = esDocumentoExtranjero(datos.tipo_documento);

  useEffect(() => setMontado(true), []);

  const actualizar = useCallback((campo, valor) => {
    setDatos((prev) => ({ ...prev, [campo]: valor }));
    // El error se limpia al corregir, no al reenviar: evita dejar el campo en rojo
    // mientras la persona ya lo esta arreglando.
    setErrores((prev) => {
      if (!prev[campo]) return prev;
      const next = { ...prev };
      delete next[campo];
      return next;
    });
  }, []);

  const cerrar = useCallback(() => {
    if (enviando) return;
    onCerrar();
  }, [enviando, onCerrar]);

  // Reset al abrir, y bloqueo del scroll de fondo mientras esta abierto.
  useEffect(() => {
    if (!abierto) {
      setVisible(false);
      return undefined;
    }

    setDatos(ESTADO_INICIAL);
    setErrores({});
    setEnviando(null);
    setPacienteExistente(null);
    setBuscandoPaciente(false);
    setErrorBusqueda("");
    setPacienteSeleccionado(null);
    setNombrePaciente("");
    setListaPacientes([]);
    focoPrevioRef.current = document.activeElement;

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const raf = requestAnimationFrame(() => {
      setVisible(true);
      // El documento es el primer campo del flujo: el foco parte ahí. RutInput
      // no expone ref, así que se toma el primer input del panel (el input del
      // documento; las pestañas RUT/Pasaporte/DNI son botones).
      panelRef.current?.querySelector("input")?.focus();
    });

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = overflowPrevio;
      if (focoPrevioRef.current instanceof HTMLElement) {
        focoPrevioRef.current.focus();
      }
    };
  }, [abierto]);

  // Escape cierra; Tab queda contenido dentro del panel.
  useEffect(() => {
    if (!abierto) return undefined;

    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.stopPropagation();
        cerrar();
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) return;

      const focusables = panelRef.current.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );

      if (focusables.length === 0) return;

      const primero = focusables[0];
      const ultimo = focusables[focusables.length - 1];

      if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        primero.focus();
      } else if (event.shiftKey && document.activeElement === primero) {
        event.preventDefault();
        ultimo.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [abierto, cerrar]);

  // Deja al paciente listo para agendar: en el calendario el handler precarga
  // los datos y abre el drawer; sin handler propio (listaPacientes) navega a la
  // ruta de precarga ya probada (sessionStorage + ?agendar=<id>).
  function agendarConPaciente(paciente) {
    onCerrar();
    if (typeof alAgendarExistente === "function") {
      alAgendarExistente(paciente);
      return;
    }
    router.push(rutaAgendarPaciente(paciente));
  }

  // Documento ya registrado: el flujo pasa a ser agendar, no registrar.
  function agendarExistente() {
    if (!pacienteExistente) return;
    agendarConPaciente(pacienteExistente);
  }

  // Igual que el drawer de reservas: 350 ms de debounce, AbortController y
  // coincidencia exacta del documento limpio. Con formato incompleto no se
  // consulta nada.
  useEffect(() => {
    const documentoBusqueda = esExtranjero
      ? limpiarPasaporte(datos.rut)
      : limpiarRut(datos.rut);

    setPacienteExistente(null);
    setErrorBusqueda("");

    const largoValido = esExtranjero
      ? documentoBusqueda.length >= 5
      : documentoBusqueda.length === 8 || documentoBusqueda.length === 9;

    if (!largoValido) {
      setBuscandoPaciente(false);
      return undefined;
    }

    const controlador = new AbortController();
    const temporizador = setTimeout(async () => {
      try {
        setBuscandoPaciente(true);
        const res = await fetch(`${API}/pacientes/buscarRutEspecifico`, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ rut: documentoBusqueda }),
          mode: "cors",
          signal: controlador.signal,
        });

        if (!res.ok) {
          throw new Error("No fue posible consultar el documento.");
        }

        const respuesta = await res.json();
        const pacientes = Array.isArray(respuesta) ? respuesta : respuesta ? [respuesta] : [];
        const coincidencia = pacientes.find(
          (paciente) =>
            (esExtranjero ? limpiarPasaporte(paciente?.rut) : limpiarRut(paciente?.rut)) === documentoBusqueda
        );

        if (!controlador.signal.aborted) {
          setPacienteExistente(coincidencia || null);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setErrorBusqueda("No fue posible consultar los datos del paciente.");
        }
      } finally {
        if (!controlador.signal.aborted) {
          setBuscandoPaciente(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(temporizador);
      controlador.abort();
    };
  }, [API, esExtranjero, datos.rut]);

  // ¿El documento del formulario sigue siendo el del paciente cargado? Se comparan
  // limpios: la BD puede guardar el RUT con formato distinto al del input.
  function documentoSinCambios() {
    if (!pacienteSeleccionado) return false;
    const limpiar = esExtranjero ? limpiarPasaporte : limpiarRut;
    return limpiar(datos.rut) === limpiar(pacienteSeleccionado.rut);
  }

  function validarAntesDeEnviar(opciones = {}) {
    const erroresDetectados = validarPaciente(datos);

    // Al actualizar, un documento antiguo mal cargado no debe bloquear la edición
    // del resto de los datos si el documento no se tocó (misma regla que usa
    // paciente/[id_paciente] al guardar).
    if (
      opciones.conservarDocumentoOriginal &&
      erroresDetectados.rut &&
      documentoSinCambios()
    ) {
      delete erroresDetectados.rut;
    }

    if (Object.keys(erroresDetectados).length > 0) {
      setErrores(erroresDetectados);
      const primerError = CAMPOS_REQUERIDOS.find((campo) => erroresDetectados[campo]);
      panelRef.current
        ?.querySelector(`[data-campo="${primerError}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      toast.error("Revisa los campos marcados antes de continuar.");
      return false;
    }
    return true;
  }



    const [listaPacientes, setListaPacientes] = useState([])
    const [nombrePaciente, setNombrePaciente] = useState("")
    async function buscarPacientesPorNombre(nombreBuscado, { signal } = {}) {
        const nombre = nombreBuscado.trim();

        if (!nombre) {
            setListaPacientes([]);
            return;
        }

        try {
            const res = await fetch(`${API}/pacientes/contieneNombre`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({nombre}),
                mode: "cors",
                cache: "no-cache",
                signal,
            });

            // Sin coincidencias el backend responde 400 'sindato': se limpia la
            // lista para que no queden opciones viejas de una búsqueda anterior.
            const dataSimilar = res.ok ? await res.json() : null;
            if (!signal?.aborted) {
                setListaPacientes(Array.isArray(dataSimilar) ? dataSimilar : []);
            }

        } catch (err) {
            if (err.name !== "AbortError") {
                console.log(err);
                toast.error("Ha habido un problema en el servidor. Intenta nuevamente o contacta a soporte.");
            }
        }
    }

    // Mismo patrón del chequeo por documento: 350 ms de debounce y
    // AbortController para no golpear la API con cada tecla.
    useEffect(() => {
        const nombre = nombrePaciente.trim();

        if (nombre.length < 4) {
            setListaPacientes([]);
            return undefined;
        }

        const controlador = new AbortController();
        const temporizador = setTimeout(() => {
            buscarPacientesPorNombre(nombre, { signal: controlador.signal });
        }, 350);

        return () => {
            clearTimeout(temporizador);
            controlador.abort();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nombrePaciente]);




  async function buscarPacienteEspecificoPorId(id_paciente) {
        const cargaId = ++cargaNombreRef.current;
        try {

            if (id_paciente === null || id_paciente === undefined) {
                return toast.error("No hay un paciente válido seleccionado.");
            }

            const res = await fetch(`${API}/pacientes/pacientesEspecifico`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    id_paciente: id_paciente,
                }),
            });

            if (!res.ok) {
                throw new Error("Error al buscar paciente.");
            }

            const respuesta = await res.json();
            const paciente = Array.isArray(respuesta) ? respuesta[0] : respuesta;

            if (!paciente || typeof paciente !== "object") {
                throw new Error("No se encontraron los datos del paciente.");
            }

            // Se seleccionó otro paciente mientras esta respuesta estaba en
            // vuelo: llega tarde y no debe pisar los datos recién cargados.
            if (cargaId !== cargaNombreRef.current) return;

            setPacienteSeleccionado(paciente);
            setDatos({
                ...ESTADO_INICIAL,
                nombre: String(paciente.nombre ?? ""),
                apellido: String(paciente.apellido ?? ""),
                rut: String(paciente.rut ?? ""),
                tipo_documento: paciente.tipo_documento ?? TIPOS_DOCUMENTO.RUT,
                nacimiento: paciente.nacimiento ? String(paciente.nacimiento).slice(0, 10) : "",
                sexo: String(paciente.sexo ?? ""),
                prevision: paciente.prevision_id
                  ? previsionDesdeId(paciente.prevision_id)
                  : ESTADO_INICIAL.prevision,
                telefono: String(paciente.telefono ?? ""),
                correo: String(paciente.correo ?? ""),
                direccion: String(paciente.direccion ?? ""),
                pais: String(paciente.pais ?? ""),
                observacion1: String(paciente.observacion1 ?? ""),
                medicamentosUsados: String(paciente.medicamentosUsados ?? ""),
                habitos: String(paciente.habitos ?? ""),
            });
            setErrores({});
            setListaPacientes([]);
            toast.success("Datos del paciente cargados.");
        } catch (error) {
            console.error("Error al buscar paciente:", error);
            toast.error(error.message || "No fue posible cargar los datos del paciente.");
        }
  }

  // POST a /pacientes/pacientesActualizar para el paciente cargado desde el
  // buscador por nombre y, si el backend acepta los cambios, el modal se cierra
  // con el paciente precargado para elegir la hora de la reserva (mismo camino
  // que "Registrar y Agendar"). Mismas convenciones que la inserción: el backend
  // rechaza campos vacíos y avisa 'duplicado' si el documento ya existe en otro
  // paciente — en ese caso el modal queda abierto y NO se agenda.
  async function actualizarYAgendar() {
    const idPaciente = pacienteSeleccionado?.id_paciente;
    if (!idPaciente) return;
    if (!validarAntesDeEnviar({ conservarDocumentoOriginal: true })) return;

    setEnviando("actualizar");
    try {
      const res = await fetch(`${API}/pacientes/pacientesActualizar`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          nombre: datos.nombre.trim(),
          apellido: datos.apellido.trim(),
          rut: datos.rut,
          tipo_documento: datos.tipo_documento,
          nacimiento: datos.nacimiento || "1900-01-01",
          sexo: datos.sexo.trim() || "No especifica",
          prevision_id: previsionIdDesdeNombre(datos.prevision) || previsionIdDesdeNombre("FONASA"),
          telefono: datos.telefono,
          correo: datos.correo.trim(),
          direccion: datos.direccion.trim() || "NO INDICADO",
          pais: datos.pais.trim() || "NO INDICADO",
          observacion1: datos.observacion1,
          apoderado: "",
          apoderado_rut: "",
          medicamentosUsados: datos.medicamentosUsados,
          habitos: datos.habitos,
          comentariosAdicionales: "",
          id_paciente: idPaciente,
        }),
        mode: "cors",
      });

      const respuesta = await res.json().catch(() => null);

      if (respuesta?.message === "duplicado") {
        setErrores({ rut: "Ya existe un paciente registrado con este documento." });
        toast.error("El documento pertenece a otro paciente. No se puede duplicar.");
        return;
      }

      if (!res.ok || respuesta?.message !== true) {
        toast.error(
          "No se pudo actualizar el paciente. Intenta nuevamente o contacta a soporte."
        );
        return;
      }

      toast.success("Datos del paciente actualizados. Completa la reserva en la agenda.");
      await onCreado?.();
      // El insert no aplica acá (el paciente ya existe): se agenda con los datos
      // del formulario recién guardados, sin recargar la fila del servidor
      // porque el modal se cierra de inmediato.
      agendarConPaciente(pacienteDesdeFormulario());
    } catch (error) {
      console.error(error);
      toast.error(
        "No se pudo actualizar el paciente. Intenta nuevamente o contacta a soporte."
      );
    } finally {
      setEnviando(null);
    }
  }





  // POST a /pacientes/pacientesInsercion. Devuelve true solo si se creó;
  // los errores (duplicado, fallo del servidor, red) se informan acá dentro.
  async function enviarInsercion() {
    try {
      const res = await fetch(`${API}/pacientes/pacientesInsercion`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          nombre: datos.nombre.trim(),
          apellido: datos.apellido.trim(),
          rut: datos.rut,
          tipo_documento: datos.tipo_documento,
          // Opcionales con las mismas convenciones que usa el calendario al crear
          // pacientes desde reservas; el backend rechaza campos vacíos.
          nacimiento: datos.nacimiento || "1900-01-01",
          sexo: datos.sexo.trim() || "No especifica",
          prevision_id: previsionIdDesdeNombre(datos.prevision) || previsionIdDesdeNombre("FONASA"),
          telefono: datos.telefono,
          correo: datos.correo.trim(),
          direccion: datos.direccion.trim() || "NO INDICADO",
          pais: datos.pais.trim() || "NO INDICADO",
          observacion1: datos.observacion1,
          apoderado: "",
          apoderado_rut: "",
          medicamentosUsados: datos.medicamentosUsados,
          habitos: datos.habitos,
          comentariosAdicionales: "",
        }),
        mode: "cors",
      });

      const respuesta = await res.json().catch(() => null);

      if (respuesta?.message === "duplicado") {
        setErrores({ rut: "Ya existe un paciente registrado con este documento." });
        toast.error("Paciente ya existe. No se puede duplicar el documento.");
        return false;
      }

      if (!res.ok || respuesta?.message !== true) {
        toast.error(
          "No se pudo registrar el paciente. Intenta nuevamente o contacta a soporte."
        );
        return false;
      }
      return true;
    } catch (error) {
      console.error(error);
      toast.error(
        "No se pudo registrar el paciente. Intenta nuevamente o contacta a soporte."
      );
      return false;
    }
  }

  // Los datos del formulario con la forma de fila de pacienteDatos (lo que
  // consumen los handlers de agendamiento).
  function pacienteDesdeFormulario() {
    return {
      nombre: datos.nombre.trim(),
      apellido: datos.apellido.trim(),
      rut: datos.rut,
      tipo_documento: datos.tipo_documento,
      telefono: datos.telefono,
      correo: datos.correo.trim(),
    };
  }

  async function registrar() {
    // Con el documento ya registrado el botón llega deshabilitado; el guard
    // cubre el envío por teclado.
    if (pacienteExistente) return;
    if (!validarAntesDeEnviar()) return;

    setEnviando("registrar");
    try {
      if (!(await enviarInsercion())) return;
      toast.success("Paciente ingresado correctamente.");
      await onCreado?.();
      onCerrar();
    } finally {
      setEnviando(null);
    }
  }

  // "Registrar y Agendar": crea el paciente y deja sus datos precargados en la
  // agenda para completar la reserva de inmediato.
  async function registrarYAgendar() {
    if (pacienteExistente) return;
    if (!validarAntesDeEnviar()) return;

    setEnviando("agendar");
    try {
      if (!(await enviarInsercion())) return;
      toast.success("Paciente ingresado correctamente. Completa la reserva en la agenda.");
      await onCreado?.();
      // El insert no devuelve el id: se recupera por documento para agendar con
      // la fila real; si la búsqueda falla, se precarga desde el formulario.
      const creado = await buscarPacientePorRut(datos.rut).catch(() => null);
      agendarConPaciente(creado || pacienteDesdeFormulario());
    } finally {
      setEnviando(null);
    }
  }

  if (!montado || !abierto) return null;

  // Los inputs compartidos traen border-blue-800; tailwind-merge deja ganar a la
  // clase que se pasa despues, asi el modal se mantiene monocromo.
  const campoBase =
    "h-11 rounded-xl border-slate-200 placeholder:text-slate-400 focus:border-slate-900";
  return createPortal(
    <div data-tour-modal className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div
        onClick={cerrar}
        className={`absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] transition-opacity duration-300 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nuevo-paciente-titulo"
        className={`relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] bg-white shadow-2xl transition-all duration-300 ease-out sm:max-h-[90dvh] sm:rounded-[24px] ${
          visible ? "translate-y-0 opacity-100 sm:scale-100" : "translate-y-6 opacity-0 sm:scale-[0.98]"
        }`}
      >
        {/* Tirador: en mobile el panel se comporta como hoja inferior. */}
        <div className="flex justify-center pt-3 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-200" />
        </div>

        <header className="flex items-center justify-between gap-4 px-6 pb-2 pt-5 sm:px-8 sm:pt-7">
          <h2 id="nuevo-paciente-titulo" className="text-lg font-semibold tracking-tight text-slate-900">
            Nuevo Paciente
          </h2>






          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-4 sm:px-8">
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">


<Campo
  etiqueta="Buscar por nombre del paciente"
  htmlFor="np-buscar-nombre"
  ancho="sm:col-span-2"
>
  <div>
    <input
      id="np-buscar-nombre"
      type="text"
      list="np-lista-pacientes"
      value={nombrePaciente}
      onChange={(event) => {
        const nombre = event.target.value;
        setNombrePaciente(nombre);
        const seleccionado = listaPacientes.find(
          (paciente) =>
            `${paciente.nombre ?? ""} ${paciente.apellido ?? ""}`.trim() === nombre
        );
        if (seleccionado) {
          buscarPacienteEspecificoPorId(seleccionado.id_paciente);
        } else {
          // Texto libre sin selección: el botón de actualización deja de
          // ofrecer un paciente que ya no es el del formulario.
          setPacienteSeleccionado(null);
        }
      }}
      placeholder="Escribe el nombre del paciente"
      autoComplete="off"
      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
    />

    <datalist id="np-lista-pacientes">
      {listaPacientes.map((paciente, index) => {
        const nombreCompleto =
          `${paciente.nombre ?? ""} ${paciente.apellido ?? ""}`.trim();

        return nombreCompleto ? (
          <option
            key={paciente.rut ?? `${nombreCompleto}-${index}`}
            value={nombreCompleto}
          />
        ) : null;
      })}
    </datalist>
  </div>
</Campo>

            {/* Documento primero: define si el paciente ya existe o se registra. */}
            <div data-campo="rut" className="space-y-1.5 sm:col-span-2">
              <label className="block text-[13px] font-medium text-slate-700">
                Documento de identidad<span className="ml-0.5 text-slate-400">(Obligatorio)</span>
              </label>
              <RutInput
                permitirExtranjero
                tipoDocumento={datos.tipo_documento}
                onTipoDocumentoChange={(tipo) => actualizar("tipo_documento", tipo)}
                value={datos.rut}
                className="h-11"
                onChange={(limpio) => actualizar("rut", limpio)}
              />
              {buscandoPaciente ? (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white/80 px-3 py-2 text-[11px] font-medium text-slate-500">
                  <svg className="h-3.5 w-3.5 animate-spin text-[#007AFF]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Buscando paciente...
                </div>
              ) : null}
              {errorBusqueda ? (
                <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-600">
                  {errorBusqueda}
                </p>
              ) : null}
              {errores.rut ? (
                <p role="alert" className="text-[12px] font-medium text-red-600">
                  {errores.rut}
                </p>
              ) : null}
            </div>

            {/* Documento ya registrado: se agenda con el paciente, no se duplica. */}
            {pacienteExistente ? (
              <div
                role="alert"
                className="relative overflow-hidden rounded-2xl border border-[#007AFF]/25 bg-gradient-to-br from-white/90 via-[#F4F9FF]/85 to-[#EAF3FF]/80 px-4 py-4 shadow-[0_12px_32px_rgba(0,122,255,0.10)] backdrop-blur-xl sm:col-span-2"
              >
                <div className="absolute -right-10 -top-12 h-28 w-28 rounded-full bg-[#007AFF]/10 blur-2xl" />
                <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#007AFF]/15 bg-[#007AFF]/10 text-[#007AFF]">
                      <CircleAlert className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#007AFF]">
                        Paciente identificado
                      </p>
                      <p className="mt-1 text-[13px] font-semibold leading-5 text-slate-800">
                        {pacienteExistente.nombre} {pacienteExistente.apellido}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
                        Ya está registrado con este documento. Puedes continuar su atención sin duplicar el paciente.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={agendarExistente}
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/60 bg-[#007AFF] px-5 text-[11px] font-bold tracking-wide text-white shadow-[0_8px_20px_rgba(0,122,255,0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#006BE6] hover:shadow-[0_12px_24px_rgba(0,122,255,0.30)] active:translate-y-0 active:scale-[0.98] sm:w-auto"
                  >
                    <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                    Agendar ahora
                  </button>
                </div>
              </div>
            ) : null}

            <div data-campo="nombre">
              <Campo etiqueta="Nombre" requerido error={errores.nombre} htmlFor="np-nombre">
                <ShadcnInput
                  id="np-nombre"
                  value={datos.nombre}
                  placeholder="Juan"
                  onChange={(e) => actualizar("nombre", e.target.value)}
                  className={campoBase}
                />
              </Campo>
            </div>

            <div data-campo="apellido">
              <Campo etiqueta="Apellido" requerido error={errores.apellido} htmlFor="np-apellido">
                <ShadcnInput
                  id="np-apellido"
                  value={datos.apellido}
                  placeholder="Pérez"
                  onChange={(e) => actualizar("apellido", e.target.value)}
                  className={campoBase}
                />
              </Campo>
            </div>

            <div data-campo="nacimiento">
              <Campo etiqueta="Fecha de nacimiento" error={errores.nacimiento}>
                <ShadcnDatePicker
                  label=""
                  className="h-11 w-full rounded-xl border-slate-200"
                  placeholder="Seleccione fecha"
                  value={datos.nacimiento}
                  onChange={(valor) => actualizar("nacimiento", valor)}
                />
              </Campo>
            </div>

            <div data-campo="sexo">
              <Campo etiqueta="Sexo" error={errores.sexo} htmlFor="np-sexo">
                <ShadcnInput
                  id="np-sexo"
                  value={datos.sexo}
                  placeholder="Femenino"
                  onChange={(e) => actualizar("sexo", e.target.value)}
                  className={campoBase}
                />
              </Campo>
            </div>

            <div data-campo="prevision">
              <Campo etiqueta="Previsión" error={errores.prevision}>
                <ShadcnSelect
                  nombreDefault="Seleccione Previsión"
                  opciones={NOMBRES_PREVISION}
                  value={datos.prevision}
                  className="h-11 w-full rounded-xl border-slate-200"
                  onChange={(valor) => actualizar("prevision", valor)}
                />
              </Campo>
            </div>

            <div data-campo="telefono">
              <Campo etiqueta="Teléfono" requerido error={errores.telefono}>
                <PhoneInput
                  value={datos.telefono}
                  className="h-11"
                  onChange={(completo) => actualizar("telefono", completo)}
                />
              </Campo>
            </div>

            <div data-campo="correo">
              <Campo etiqueta="Email" error={errores.correo} htmlFor="np-correo">
                <ShadcnInput
                  id="np-correo"
                  value={datos.correo}
                  placeholder="juan@email.com"
                  onChange={(e) => actualizar("correo", e.target.value)}
                  className={campoBase}
                />
              </Campo>
            </div>

            <div data-campo="pais">
              <Campo etiqueta="País" error={errores.pais} htmlFor="np-pais">
                <ShadcnInput
                  id="np-pais"
                  value={datos.pais}
                  placeholder="Chile"
                  onChange={(e) => actualizar("pais", e.target.value)}
                  className={campoBase}
                />
              </Campo>
            </div>

            <div data-campo="direccion" className="sm:col-span-2">
              <Campo etiqueta="Dirección" error={errores.direccion} htmlFor="np-direccion">
                <ShadcnInput
                  id="np-direccion"
                  value={datos.direccion}
                  placeholder="Av. Providencia 1234, Santiago"
                  onChange={(e) => actualizar("direccion", e.target.value)}
                  className={campoBase}
                />
              </Campo>
            </div>

            <Campo etiqueta="Medicamentos" htmlFor="np-medicamentos">
              <ShadcnInput
                id="np-medicamentos"
                value={datos.medicamentosUsados}
                placeholder="Medicamentos actuales"
                onChange={(e) => actualizar("medicamentosUsados", e.target.value)}
                className={campoBase}
              />
            </Campo>

            <Campo etiqueta="Hábitos" htmlFor="np-habitos" ancho="sm:col-span-2">
              <ShadcnInput
                id="np-habitos"
                value={datos.habitos}
                placeholder="Fumador, actividad física, etc."
                onChange={(e) => actualizar("habitos", e.target.value)}
                className={campoBase}
              />
            </Campo>

            <Campo etiqueta="Notas" htmlFor="np-observacion" ancho="sm:col-span-2">
              <Textarea
                id="np-observacion"
                value={datos.observacion1}
                onChange={(e) => actualizar("observacion1", e.target.value)}
                placeholder="Alergias, condiciones previas..."
                className="min-h-[96px] rounded-xl border-slate-200 placeholder:text-slate-400 focus:border-slate-900 focus:ring-0"
              />
            </Campo>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-5">
          <button
            type="button"
            onClick={cerrar}
            disabled={enviando}
            className="h-11 rounded-xl px-5 text-[14px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            Cancelar
          </button>
          {pacienteSeleccionado ? (
            <button
              type="button"
              onClick={actualizarYAgendar}
              disabled={Boolean(enviando)}
              title={`Actualiza los datos de ${pacienteSeleccionado.nombre ?? ""} ${pacienteSeleccionado.apellido ?? ""} y pasa a elegir la hora`.trim()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-[14px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              {enviando === "actualizar" ? (
                <>
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                  Actualizando y agendando...
                </>
              ) : (
                "Actualizar y Agendar"
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={registrar}
            disabled={enviando || Boolean(pacienteExistente)}
            title={pacienteExistente ? "El documento ya está registrado: agenda con el paciente existente o corrige el número." : undefined}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-[14px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            {enviando === "registrar" ? (
              <>
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                Registrando...
              </>
            ) : (
              "Registrar Paciente"
            )}
          </button>
          <button
            type="button"
            onClick={registrarYAgendar}
            disabled={enviando || Boolean(pacienteExistente)}
            title={pacienteExistente ? "El documento ya está registrado: agenda con el paciente existente o corrige el número." : undefined}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#007AFF] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[#007AFF] disabled:opacity-60"
          >
            {enviando === "agendar" ? (
              <>
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                Registrando y agendando...
              </>
            ) : (
              "Registrar y Agendar"
            )}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
