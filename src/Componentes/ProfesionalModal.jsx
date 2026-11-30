"use client";

import { fetchConCarga as fetch } from "@/lib/fetchConCarga";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@clerk/nextjs";
import { toast } from "react-hot-toast";
import ShadcnInput from "@/Componentes/shadcnInput2";
import { RutInput } from "@/Componentes/RutInput";
import { PhoneInput } from "@/Componentes/PhoneInput";
import { rutValido } from "@/lib/rut";
import { SelectDinamic } from "@/Componentes/SelectDinamic";

const ESTADO_INICIAL = {
  nombreProfesional: "",
  idCategoriaAtencion: "",
  correoContacto: "",
  numeroTelefono: "",
  rutProfesional: "",
  imagenProfesional: "",
};

const ETIQUETAS = {
  nombreProfesional: "Nombre del profesional",
  correoContacto: "Correo electrónico",
  numeroTelefono: "Teléfono",
  rutProfesional: "RUT",
};

// Obligatorios. El N° de registro de la Superintendencia es opcional: no todas
// las profesiones están en el RNPI y exigirlo lleva a inventar números.
const CAMPOS = ["nombreProfesional", "correoContacto", "numeroTelefono", "rutProfesional"];

export function validarProfesional(datos) {
  const errores = {};

  for (const campo of CAMPOS) {
    if (!String(datos[campo] ?? "").trim()) {
      // Redaccion neutra: las etiquetas mezclan genero ("Profesión /
      // Especialidad" vs "Correo electrónico") y "es obligatorio" concordaba
      // mal con las femeninas.
      errores[campo] = `Debe indicar ${ETIQUETAS[campo].toLowerCase()}.`;
    }
  }

  // El nombre admite números además de letras (ej: consultas numeradas o
  // marcas con dígitos), junto con espacios, punto, apóstrofe y guion.
  if (!errores.nombreProfesional && !/^[\p{L}\p{N}\s.'-]+$/u.test(datos.nombreProfesional.trim())) {
    errores.nombreProfesional = "Solo se permiten letras, números y espacios.";
  }

  if (!errores.correoContacto && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(datos.correoContacto.trim())) {
    errores.correoContacto = "Ingrese un correo electrónico válido.";
  }

  if (!errores.rutProfesional && !rutValido(datos.rutProfesional)) {
    errores.rutProfesional = "El RUT no es válido (revisa el dígito verificador).";
  }

  if (!datos.idCategoriaAtencion) {
    errores.idCategoriaAtencion = "Seleccione una categoría de atención.";
  }

  return errores;
}

function Campo({ etiqueta, error, htmlFor, ancho = "", opcional = false, children }) {
  return (
    <div className={`space-y-1.5 ${ancho}`}>
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-slate-700">
        {etiqueta}
        {opcional ? (
          <span className="ml-1.5 text-[11px] font-normal text-slate-400">opcional</span>
        ) : (
          <span className="ml-0.5 text-slate-400">*</span>
        )}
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

export default function ProfesionalModal({ abierto, profesional, onCerrar, onGuardado }) {
  const API = process.env.NEXT_PUBLIC_API_URL;
  const [datos, setDatos] = useState(ESTADO_INICIAL);
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [montado, setMontado] = useState(false);
  const [visible, setVisible] = useState(false);
  const [categorias, setCategorias] = useState([]);

  // NICODEX: carga las categorías de atención activas desde la base para el
  // selector. Se vuelve a pedir cada vez que el modal se abre.
  useEffect(() => {
    if (!abierto) return;
    async function cargarCategorias() {
      try {
        const res = await fetch(`${API}/categoriasAtencion/seleccionarTodos`, {
          method: "GET",
          headers: { Accept: "application/json" },
          mode: "cors",
        });
        const respuesta = await res.json().catch(() => null);
        if (res.ok && respuesta?.success) setCategorias(respuesta.data ?? []);
      } catch (_) {
        // El selector queda vacío; no bloquea el resto del formulario.
      }
    }
    cargarCategorias();
  }, [abierto]);

  const panelRef = useRef(null);
  const primerCampoRef = useRef(null);
  const focoPrevioRef = useRef(null);

  const editando = Boolean(profesional?.id_profesional);
  const { getToken } = useAuth();

  useEffect(() => setMontado(true), []);

  const actualizar = useCallback((campo, valor) => {
    setDatos((prev) => ({ ...prev, [campo]: valor }));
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

  // Al abrir: carga los datos del profesional en edicion o limpia para uno nuevo,
  // y bloquea el scroll de fondo.
  useEffect(() => {
    if (!abierto) {
      setVisible(false);
      return undefined;
    }

    setDatos(
      profesional
        ? {
            nombreProfesional: profesional.nombreProfesional ?? "",
            idCategoriaAtencion: String(profesional.idCategoriaAtencion ?? ""),
            correoContacto: profesional.correoContacto ?? "",
            numeroTelefono: profesional.numeroTelefono ?? "",
            rutProfesional: profesional.rutProfesional ?? "",
            imagenProfesional: profesional.imagenProfesional ?? "",
          }
        : ESTADO_INICIAL
    );
    setErrores({});
    setEnviando(false);
    focoPrevioRef.current = document.activeElement;

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const raf = requestAnimationFrame(() => {
      setVisible(true);
      primerCampoRef.current?.focus();
    });

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = overflowPrevio;
      if (focoPrevioRef.current instanceof HTMLElement) {
        focoPrevioRef.current.focus();
      }
    };
  }, [abierto, profesional]);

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

  async function guardar() {
    const erroresDetectados = validarProfesional(datos);

    if (Object.keys(erroresDetectados).length > 0) {
      setErrores(erroresDetectados);
      const primerError = [...CAMPOS, "idCategoriaAtencion"].find((campo) => erroresDetectados[campo]);
      panelRef.current
        ?.querySelector(`[data-campo="${primerError}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      toast.error("Revisa los campos marcados antes de continuar.");
      return;
    }

    setEnviando(true);

    // Mismos endpoints y payload que usaba el formulario de la pagina.
    const ruta = editando
      ? `${API}/profesionales/actualizarProfesional`
      : `${API}/profesionales/insertarProfesional`;

    // Body con los mismos campos que espera insertarProfesionalController:
    // nombre, descripcion, correo, telefono, rut e idCategoriaAtencion.
    const cuerpo = {
      nombreProfesional: datos.nombreProfesional.trim(),
      // Vinculo relacional con categoriaAtencion (BOX/GYM/...): une esta agenda
      // con las tarifas de la misma categoria.
      idCategoriaAtencion: Number(datos.idCategoriaAtencion),
      correoContacto: datos.correoContacto.trim(),
      numeroTelefono: datos.numeroTelefono,
      rutProfesional: datos.rutProfesional,
    };
    if (editando) {
      cuerpo.id_profesional = profesional.id_profesional;
    }

    try {
      // El token identifica a quién crea o edita (evidencia del N° de registro
      // declarado). El backend lo lee si viene; ver docs/firma/04, Fase 4.
      const token = await getToken().catch(() => null);
      const res = await fetch(ruta, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(cuerpo),
        mode: "cors",
      });

      if (!res.ok) {
        const motivo = await res.clone().json().catch(() => null);
        if (motivo?.message === "categoria-invalida") {
          setErrores((prev) => ({ ...prev, idCategoriaAtencion: "Revisa la categoría de atención." }));
          toast.error("Revisa la categoría de atención.");
          return;
        }
        toast.error(
          editando
            ? "Error al actualizar el profesional, por favor intente nuevamente."
            : "Error al insertar el profesional, por favor intente nuevamente."
        );
        return;
      }

      const respuesta = await res.json().catch(() => null);

      // El insert responde { message: "texto de exito" } y el resto { message: true }:
      // exito = 200 con message verdadero de cualquier forma.
      const guardadoOk = respuesta?.message === true || typeof respuesta?.message === "string";
      if (!guardadoOk) {
        toast.error(
          editando
            ? "Error al actualizar el profesional, por favor intente nuevamente."
            : "Error al insertar el profesional, por favor intente nuevamente."
        );
        return;
      }

      toast.success(
        editando ? "Profesional actualizado correctamente." : "Profesional registrado correctamente."
      );
      await onGuardado?.();
      onCerrar();
    } catch (error) {
      console.error(error);
      toast.error("Error de conexión con el servidor, por favor intente nuevamente.");
    } finally {
      setEnviando(false);
    }
  }

  if (!montado || !abierto) return null;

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
        aria-labelledby="profesional-modal-titulo"
        className={`font-system-apple relative flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[24px] bg-white shadow-2xl transition-all duration-300 ease-out sm:max-h-[90dvh] sm:rounded-[24px] ${
          visible ? "translate-y-0 opacity-100 sm:scale-100" : "translate-y-6 opacity-0 sm:scale-[0.98]"
        }`}
      >
        <div className="flex justify-center pt-3 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-200" />
        </div>

        <header className="flex items-center justify-between gap-4 px-6 pb-2 pt-5 sm:px-8 sm:pt-7">
          <h2 id="profesional-modal-titulo" className="text-lg font-semibold tracking-tight text-slate-900">
            {editando ? "Editar Agenda" : "Registrar Agenda"}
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
            <div data-campo="nombreProfesional" data-tour="profesional-nombre" className="sm:col-span-2">
              <Campo etiqueta="Nombre completo" error={errores.nombreProfesional} htmlFor="pr-nombre">
                <ShadcnInput
                  id="pr-nombre"
                  ref={primerCampoRef}
                  value={datos.nombreProfesional}
                  placeholder="Dr. María González"
                  onChange={(e) => actualizar("nombreProfesional", e.target.value)}
                  className={campoBase}
                />
              </Campo>
            </div>

            <div data-campo="correoContacto" data-tour="profesional-correo">
              <Campo etiqueta="Email responsable agenda" error={errores.correoContacto} htmlFor="pr-correo">
                <ShadcnInput
                  id="pr-correo"
                  value={datos.correoContacto}
                  placeholder="dra.gonzalez@clinica.cl"
                  onChange={(e) => actualizar("correoContacto", e.target.value)}
                  className={campoBase}
                />
              </Campo>
            </div>

            <div data-campo="numeroTelefono" data-tour="profesional-telefono">
              <Campo etiqueta="Teléfono responsable de la agenda" error={errores.numeroTelefono}>
                <PhoneInput
                  value={datos.numeroTelefono}
                  className="h-11"
                  onChange={(completo) => actualizar("numeroTelefono", completo)}
                />
              </Campo>
            </div>

            <div data-campo="rutProfesional" data-tour="profesional-rut" className="sm:col-span-2">
              <Campo etiqueta="RUT responsable" error={errores.rutProfesional}>
                <RutInput
                  value={datos.rutProfesional}
                  placeholder="12.345.678-9"
                  className="h-11"
                  onChange={(limpio) => actualizar("rutProfesional", limpio)}
                />
              </Campo>
            </div>


            <div data-campo="idCategoriaAtencion" className="sm:col-span-2">
              <Campo etiqueta="Categoría de atención" error={errores.idCategoriaAtencion}>
                {/* Selector vinculado al endpoint categoriasAtencion/seleccionarTodos:
                    las categorías viven en la base (BOX, GYM, ...) y esta agenda queda
                    vinculada a la elegida, igual que sus tarifas. */}
                <SelectDinamic
                  value={datos.idCategoriaAtencion}
                  onChange={(e) => actualizar("idCategoriaAtencion", e.target.value)}
                  className="rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/[0.06]"
                  options={categorias.map((c) => ({
                    value: String(c.idCategoriaAtencion),
                    label: c.descripcionCategoria,
                  }))}
                  placeholder="Selecciona una categoría de atención"
                />
                <p className="text-[12px] leading-relaxed text-slate-500">
                  Vincula esta agenda con las tarifas de la misma categoría de atención.
                </p>
              </Campo>
            </div>
          </div>

        </div>

        <footer className="flex items-center justify-end gap-2 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-5">
          <button
            type="button"
            onClick={cerrar}
            disabled={enviando}
            className="h-11 rounded-xl px-5 text-[14px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={guardar}
            disabled={enviando}
            data-tour="profesional-guardar"
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#007AFF] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[#007AFF] disabled:opacity-60"
          >
            {enviando ? (
              <>
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                Guardando...
              </>
            ) : editando ? (
              "Guardar cambios"
            ) : (
              "Registrar Agenda"
            )}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
