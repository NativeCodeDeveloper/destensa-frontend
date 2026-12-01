'use client'

import { fetchConCarga as fetch } from "@/lib/fetchConCarga";
import React, {useEffect, useMemo, useRef, useState} from "react";
import { claveFechaCivil } from "@/lib/fechas";
import BotonVideoTutorial from "@/Componentes/VideoTutorial";
import toast from "react-hot-toast";
import jsPDF from "jspdf";
import { LEYENDA_FIRMA, contactoDelCentro, dibujarBloqueFirma } from "@/lib/pdfFirma";
import autoTable from "jspdf-autotable";
import ToasterClient from "@/Componentes/ToasterClient";
import ShadcnInput from "@/Componentes/shadcnInput2";
import {useEmpresaNombre} from "@/hooks/useEmpresaNombre";
import {useProfesionales} from "@/hooks/useProfesionales";
import {profesionalPorId, profesionalPorRut, rutDeProfesional, datosProfesionalParaDocumento} from "@/lib/profesional";
import EmisionDocumento from "@/Componentes/documentos/EmisionDocumento";
import { FIRMA_HABILITADA } from "@/lib/firma/apiFirma";
import { generarOrdenExamenPdf } from "@/lib/documentos/generadores/ordenExamen";
import { useDatosEmpresa } from "@/hooks/useDatosEmpresa";
import {buscarPacientePorRut} from "@/lib/buscarPaciente";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select";

export default function ExamenDocumento() {
    const API = process.env.NEXT_PUBLIC_API_URL;
    const empresaNombre = useEmpresaNombre();
    const listaProfesionales = useProfesionales();

    const [nombrePaciente, setNombrePaciente] = useState("");
    const [rutPaciente, setRutPaciente] = useState("");
    const [buscandoPaciente, setBuscandoPaciente] = useState(false);
    const [idProfesional, setIdProfesional] = useState("");
    const [nombreProfesional, setNombreProfesional] = useState("");
    const [rutProfesional, setRutProfesional] = useState("");
    const [fechaSolicitud, setFechaSolicitud] = useState(claveFechaCivil(new Date()));
    const [listaExamenes, setListaExamenes] = useState([]);
    const [listaExamenesSolicitados, setListaExamenesSolicitados] = useState([]);
    const [busquedaExamen, setBusquedaExamen] = useState("");
    const rutBuscadoRef = useRef("");
    // Paciente registrado encontrado por RUT: vincula el documento firmado a su carpeta.
    const [pacienteVinculado, setPacienteVinculado] = useState(null);
    const datosEmpresa = useDatosEmpresa();

    const especialidadProfesional = useMemo(() => {
        const profesional = listaProfesionales.find(p => String(p.id_profesional) === String(idProfesional));
        return profesional?.descripcionProfesional || profesional?.especialidad || "";
    }, [listaProfesionales, idProfesional]);

    function formatearGeneracionPDF(fecha) {
        const fechaTexto = fecha.toLocaleDateString("es-CL");
        const horaTexto = fecha.toLocaleTimeString("es-CL", {hour: "2-digit", minute: "2-digit", hour12: false});
        return `Generado: ${fechaTexto} ${horaTexto}`;
    }

    async function autocompletarPaciente() {
        const rutConsultado = rutPaciente.trim();
        if (!rutConsultado) return;
        rutBuscadoRef.current = rutConsultado;
        setBuscandoPaciente(true);
        try {
            const paciente = await buscarPacientePorRut(rutConsultado);
            if (rutBuscadoRef.current !== rutConsultado) return;
            setPacienteVinculado(paciente || null);
            if (paciente) {
                setNombrePaciente(`${paciente.nombre || ""} ${paciente.apellido || ""}`.trim());
                toast.success("Datos del paciente completados automáticamente.");
            }
        } catch (error) {
            if (rutBuscadoRef.current === rutConsultado) {
                toast.error("No fue posible buscar los datos del paciente. Intente nuevamente.");
            }
        } finally {
            if (rutBuscadoRef.current === rutConsultado) setBuscandoPaciente(false);
        }
    }

    const formatoCLP = new Intl.NumberFormat("es-CL", {
        style: "currency",
        currency: "CLP",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    });

    async function seleccionarTodosExamenes() {
        try {
            const res = await fetch(`${API}/examenes/seleccionarTodosExamenes`, {
                method: "GET",
                headers: {Accept: "application/json"},
                mode: "cors"
            });

            if (!res.ok) {
                return toast.error("No fue posible cargar los exámenes clínicos.");
            }

            const respuestaBackend = await res.json();

            if (respuestaBackend) {
                setListaExamenes(respuestaBackend);
            } else {
                return toast.error("No fue posible obtener la lista de exámenes.");
            }
        } catch (error) {
            return toast.error("Error al cargar exámenes, contacte a soporte.");
        }
    }

    useEffect(() => {
        seleccionarTodosExamenes();
    }, []);

    function agregarExamen(examen) {
        if (!examen?.id_examen) {
            return toast.error("Debe seleccionar un examen válido.");
        }

        const existe = listaExamenesSolicitados.some((item) => item.id_examen === examen.id_examen);

        if (existe) {
            return toast.error("El examen ya fue agregado al documento.");
        }

        setListaExamenesSolicitados((prev) => [...prev, examen]);
        toast.success(`Examen "${examen.nombre_examen}" agregado.`);
    }

    function quitarExamen(idExamen) {
        setListaExamenesSolicitados((prev) => prev.filter((item) => item.id_examen !== idExamen));
    }

    function limpiarDocumento() {
        rutBuscadoRef.current = "";
        setBuscandoPaciente(false);
        setNombrePaciente("");
        setRutPaciente("");
        setPacienteVinculado(null);
        setIdProfesional("");
        setNombreProfesional("");
        setRutProfesional("");
        setListaExamenesSolicitados([]);
        setBusquedaExamen("");
        setFechaSolicitud(claveFechaCivil(new Date()));
    }

    const listaExamenesFiltrados = useMemo(() => {
        const termino = busquedaExamen.trim().toLowerCase();

        if (!termino) {
            return listaExamenes;
        }

        return listaExamenes.filter((examen) => {
            const nombre = examen.nombre_examen?.toLowerCase() || "";
            const descripcion = examen.descripcion_examen?.toLowerCase() || "";
            return nombre.includes(termino) || descripcion.includes(termino);
        });
    }, [listaExamenes, busquedaExamen]);

    const totalExamenes = listaExamenesSolicitados.length;
    const totalReferencia = listaExamenesSolicitados.reduce((acc, examen) => acc + Number(examen.valor_examen || 0), 0);

    // ── Emisión con firma electrónica ──────────────────────────────────
    const profesionalSeleccionado = profesionalPorId(listaProfesionales, idProfesional);
    const profesionalDocumento = profesionalSeleccionado
        ? {
            id_profesional: profesionalSeleccionado.id_profesional,
            ...datosProfesionalParaDocumento(profesionalSeleccionado),
            rut: rutProfesional.trim() || datosProfesionalParaDocumento(profesionalSeleccionado).rut,
        }
        : null;

    async function generarCuerpoOrden({ modo, borrador }) {
        return generarOrdenExamenPdf({
            modo,
            borrador,
            empresa: { empresaNombre, ...datosEmpresa },
            paciente: { nombre: nombrePaciente.trim(), rut: rutPaciente.trim() },
            profesional: profesionalDocumento || { nombre: nombreProfesional.trim() },
            examenes: listaExamenesSolicitados,
            fechaEmisionTexto: fechaSolicitud
                ? new Date(`${fechaSolicitud}T00:00:00`).toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" })
                : "",
        });
    }

    const motivoOrdenIncompleta = !nombrePaciente.trim() || !rutPaciente.trim()
        ? "Completa los datos del paciente."
        : !profesionalDocumento
        ? "Selecciona el profesional solicitante."
        : !fechaSolicitud
        ? "Selecciona la fecha del documento."
        : listaExamenesSolicitados.length === 0
        ? "Agrega al menos un examen."
        : "";

    async function generarDocumentoPDF() {
        if (!nombrePaciente.trim()) {
            return toast.error("Debe ingresar el nombre del paciente.");
        }

        if (!rutPaciente.trim()) {
            return toast.error("Debe ingresar el RUT del paciente.");
        }

        if (!nombreProfesional.trim()) {
            return toast.error("Debe seleccionar el profesional.");
        }

        if (!fechaSolicitud) {
            return toast.error("Debe seleccionar la fecha del documento.");
        }

        if (listaExamenesSolicitados.length === 0) {
            return toast.error("Debe agregar al menos un examen al documento.");
        }

        const doc = new jsPDF("p", "mm", "letter");
        const pageW = doc.internal.pageSize.getWidth();
        const pageH = doc.internal.pageSize.getHeight();
        const margin = 18;
        const rightX = pageW - margin;
        const contentLeft = margin + 4;
        const contentRight = rightX - 4;
        const contentWidth = contentRight - contentLeft;
        const columnWidth = contentWidth / 2;

        doc.setDrawColor(45, 45, 45);
        doc.setLineWidth(0.4);
        doc.rect(margin, 14, rightX - margin, pageH - 28);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(16);
        doc.setTextColor(25, 25, 25);
        doc.text(empresaNombre.toUpperCase(), contentLeft, 24);

        doc.setFont("helvetica", "italic");
        doc.setFontSize(7.5);
        doc.setTextColor(90, 90, 90);
        doc.text("AgendaClínica — Healthcare Information System", contentLeft, 29);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(90, 90, 90);
        doc.text("Orden de exámenes clínicos", contentLeft, 33);

        doc.setDrawColor(60, 60, 60);
        doc.setLineWidth(0.6);
        doc.line(contentLeft, 37, contentRight, 37);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(40, 40, 40);
        doc.text("ORDEN DE EXÁMENES", contentRight, 22, {align: "right"});

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(`Fecha de emisión: ${new Date(`${fechaSolicitud}T00:00:00`).toLocaleDateString("es-CL")}   ·   ${formatearGeneracionPDF(new Date())}`, contentRight, 28, {align: "right"});

        let y = 44;

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(95, 95, 95);
        doc.text("DATOS DEL PACIENTE", contentLeft, y);

        doc.setDrawColor(185, 185, 185);
        doc.setLineWidth(0.2);
        doc.line(contentLeft, y + 2, contentRight, y + 2);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.text("Paciente", contentLeft, y + 10);
        doc.text("RUT", contentLeft + 108, y + 10);
        doc.text("Profesional solicitante", contentLeft, y + 21);
        doc.text("RUT profesional", contentLeft + 108, y + 21);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(25, 25, 25);
        doc.text(nombrePaciente.trim() || "-", contentLeft, y + 16);
        doc.text(rutPaciente.trim() || "-", contentLeft + 108, y + 16);
        doc.text(doc.splitTextToSize(nombreProfesional.trim() || "-", contentWidth / 2 - 4), contentLeft, y + 27);
        doc.text(rutProfesional.trim() || "-", contentLeft + 108, y + 27);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.text("Especialidad / cargo", contentLeft, y + 34);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(doc.splitTextToSize(especialidadProfesional || "-", contentWidth - 4), contentLeft, y + 40);

        y = 90;

        const rows = [];
        for (let i = 0; i < listaExamenesSolicitados.length; i += 2) {
            const examenIzquierdo = listaExamenesSolicitados[i];
            const examenDerecho = listaExamenesSolicitados[i + 1];

            rows.push([
                examenIzquierdo ? `${i + 1}. ${examenIzquierdo.nombre_examen || "-"}` : "",
                examenDerecho ? `${i + 2}. ${examenDerecho.nombre_examen || "-"}` : ""
            ]);
        }

        autoTable(doc, {
            head: [["Examen solicitado", "Examen solicitado"]],
            body: rows,
            startY: y,
            margin: {left: contentLeft, right: contentLeft},
            theme: "grid",
            headStyles: {
                fillColor: [238, 238, 238],
                textColor: [35, 35, 35],
                fontStyle: "bold",
                fontSize: 8,
                cellPadding: {top: 4, bottom: 4, left: 4, right: 4},
                lineColor: [145, 145, 145],
                lineWidth: 0.2,
            },
            columnStyles: {
                0: {cellWidth: columnWidth},
                1: {cellWidth: columnWidth},
            },
            bodyStyles: {
                fontSize: 8.5,
                textColor: [35, 35, 35],
                cellPadding: {top: 3.5, bottom: 3.5, left: 4, right: 4},
                lineColor: [200, 200, 200],
                lineWidth: 0.15,
            },
            alternateRowStyles: {
                fillColor: [250, 250, 250],
            },
            styles: {
                lineWidth: 0.15,
                overflow: "linebreak",
            },
            tableWidth: contentWidth,
        });

        let finalY = doc.lastAutoTable.finalY + 10;

        doc.setDrawColor(120, 120, 120);
        doc.setLineWidth(0.25);
        doc.line(contentRight - 51, finalY, contentRight, finalY);

        finalY += 8;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(25, 25, 25);
        doc.text("Total exámenes:", contentRight - 51, finalY);
        doc.text(String(listaExamenesSolicitados.length), contentRight, finalY, {align: "right"});

        finalY += 7;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(95, 95, 95);
        doc.text("Orden de exámenes", contentRight, finalY, {align: "right"});

        const footerY = pageH - 18;
        const firmaY = Math.min(Math.max(finalY + 22, pageH - 52), footerY - 24);
        doc.setDrawColor(135, 135, 135);
        doc.setLineWidth(0.3);
        doc.line(contentLeft, firmaY, contentLeft + 66, firmaY);
        doc.line(contentRight - 66, firmaY, contentRight, firmaY);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(90, 90, 90);
        doc.text(LEYENDA_FIRMA, contentLeft, firmaY + 5);
        doc.text("Recepción paciente", contentRight, firmaY + 5, {align: "right"});

        // Antes iba todo en una linea separada por puntos medios; con un nombre
        // largo se pasaba del ancho y la etiqueta "RUT" quedaba cortada.
        dibujarBloqueFirma(doc, {
            x: contentLeft,
            y: firmaY + 10,
            anchoMax: 66, // el largo de la raya de firma
            align: "left",
            salto: 3.2,
            nombre: nombreProfesional.trim(),
            rut: rutProfesional.trim(),
            especialidad: especialidadProfesional || "",
            empresa: empresaNombre,
            contactoEmpresa: contactoDelCentro(datosEmpresa),
            leyenda: "",   // la leyenda de este documento ya va sobre la raya
            tamanoNombre: 6.5,
            tamanoDetalle: 6.5,
            tamanoLeyenda: 6.5,
            colorTexto: [120, 120, 120],
            colorEmpresa: [120, 120, 120],
        });

        doc.setDrawColor(190, 190, 190);
        doc.line(contentLeft, footerY - 5, contentRight, footerY - 5);
        doc.setFontSize(7);
        doc.setTextColor(110, 110, 110);
        doc.text(`Generado por AgendaClínica | ${empresaNombre} — Para solicitud interna o entrega al paciente.`, contentLeft, footerY);
        doc.text("Exámenes clínicos", contentRight, footerY, {align: "right"});

        const nombrePacienteArchivo = `${nombrePaciente || "paciente"}`
            .trim()
            .replace(/\s+/g, "-")
            .toLowerCase();

        doc.save(`orden-examenes-${nombrePacienteArchivo || "paciente"}.pdf`);
        toast.success("PDF generado correctamente.");
    }

    return (
        <div className="min-h-screen bg-[#FAFAFB]">
            <ToasterClient/>

            <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 md:py-10">
                <div className="mb-8">
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <h1 className="text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                                Orden de exámenes
                            </h1>
                            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                                Completa los antecedentes clínicos básicos y arma una orden de exámenes con un formato sobrio, legible y adecuado para entrega hospitalaria.
                            </p>
                            <BotonVideoTutorial
                                videoId="w7lKsLYkDmU"
                                titulo="Orden de exámenes"
                                etiqueta="Video tutorial"
                                ariaLabel="Abrir video tutorial de solicitud de exámenes"
                                className="mt-4 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-semibold text-slate-600 shadow-sm transition-all hover:border-[#E5F0FF] hover:bg-[#EBF4FF] hover:text-[#007AFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2"
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                <p className="text-[12px] font-semibold text-slate-400">Catálogo</p>
                                <p className="mt-1 text-sm font-semibold text-slate-900">{listaExamenes.length}</p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                <p className="text-[12px] font-semibold text-slate-400">Paciente</p>
                                <p className="mt-1 text-sm font-semibold text-slate-900">{nombrePaciente.trim() || "-"}</p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                <p className="text-[12px] font-semibold text-slate-400">Seleccionados</p>
                                <p className="mt-1 text-sm font-semibold text-slate-900">{totalExamenes}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
                    <div className="space-y-6 xl:col-span-2">
                        <div className="overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-sm">
                            <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-3">
                                <h2 className="text-sm font-semibold text-slate-700">Datos del documento</h2>
                            </div>

                            <div className="space-y-5 p-5">
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700">Nombre del paciente</label>
                                    <ShadcnInput
                                        value={nombrePaciente}
                                        placeholder="Ej: Juan Pérez González"
                                        onChange={(e) => setNombrePaciente(e.target.value)}
                                        className="w-full"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                                        RUT del paciente {buscandoPaciente && <span className="text-slate-400 font-normal">(buscando...)</span>}
                                    </label>
                                    <ShadcnInput
                                        value={rutPaciente}
                                        placeholder="Ej: 12.345.678-9"
                                        onChange={(e) => { setRutPaciente(e.target.value); setPacienteVinculado(null); }}
                                        onBlur={autocompletarPaciente}
                                        className="w-full"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700">Profesional solicitante</label>
                                    <Select
                                        value={idProfesional}
                                        onValueChange={(value) => {
                                            setIdProfesional(value);
                                            const prof = profesionalPorId(listaProfesionales, value);
                                            setNombreProfesional(prof?.nombreProfesional || "");
                                            setRutProfesional(rutDeProfesional(prof));
                                        }}
                                    >
                                        <SelectTrigger className="h-10 w-full rounded-md border-slate-200 bg-white text-sm text-slate-900 shadow-none">
                                            <SelectValue placeholder="Seleccionar..." />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-xl border-slate-200 bg-white">
                                            {listaProfesionales.map((p) => (
                                                <SelectItem key={p.id_profesional} value={String(p.id_profesional)} className="rounded-lg py-2">
                                                    {p.nombreProfesional}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700">RUT del profesional</label>
                                    <ShadcnInput
                                        value={rutProfesional}
                                        placeholder="Ej: 12.345.678-9"
                                        onChange={(e) => {
                                            const valor = e.target.value;
                                            setRutProfesional(valor);
                                            const prof = profesionalPorRut(listaProfesionales, valor);
                                            if (prof) {
                                                setIdProfesional(String(prof.id_profesional));
                                                setNombreProfesional(prof.nombreProfesional || "");
                                            }
                                        }}
                                        className="w-full"
                                    />
                                    {profesionalPorRut(listaProfesionales, rutProfesional) ? (
                                        <p className="mt-1 text-[11px] font-medium text-emerald-600">
                                            Profesional registrado · datos completados automáticamente
                                        </p>
                                    ) : null}
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700">Fecha del documento</label>
                                    <input
                                        type="date"
                                        value={fechaSolicitud}
                                        onChange={(e) => setFechaSolicitud(e.target.value)}
                                        className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                                    />
                                </div>

                                <div className="flex flex-wrap gap-2 pt-1">
                                    {!FIRMA_HABILITADA && <button
                                        type="button"
                                        onClick={generarDocumentoPDF}
                                        className="inline-flex items-center gap-2 rounded-xl bg-[#007AFF] hover:bg-[#007AFF] px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 16v-8m0 8l-3-3m3 3l3-3M4 19h16"/>
                                        </svg>
                                        Generar PDF
                                    </button>}
                                    <button
                                        type="button"
                                        onClick={limpiarDocumento}
                                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition-all duration-150 hover:border-slate-300 hover:bg-slate-100"
                                    >
                                        Limpiar
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-sm">
                            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 bg-slate-50/50">
                                <div className="h-8 w-8 rounded-xl bg-[#E5F0FF] flex items-center justify-center">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-[#007AFF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                                </div>
                                <h2 className="text-sm font-semibold text-slate-800">Resumen del documento</h2>
                            </div>

                            <div className="grid grid-cols-1 gap-px bg-slate-100 sm:grid-cols-2">
                                <div className="bg-white px-5 py-4 sm:col-span-2">
                                    <p className="text-[12px] font-bold text-slate-400 mb-1">Nombre completo</p>
                                    <p className="text-[13px] font-semibold text-slate-900">
                                        {nombrePaciente.trim() || "-"}
                                    </p>
                                </div>
                                <div className="bg-white px-5 py-4">
                                    <p className="text-[12px] font-bold text-slate-400 mb-1">RUT</p>
                                    <p className="text-[13px] font-semibold text-slate-900">{rutPaciente.trim() || "-"}</p>
                                </div>
                                <div className="bg-white px-5 py-4">
                                    <p className="text-[12px] font-bold text-slate-400 mb-1">Profesional</p>
                                    <p className="text-[13px] font-semibold text-slate-900">{nombreProfesional.trim() || "-"}</p>
                                </div>
                                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                    <p className="text-[12px] font-semibold text-slate-500">Fecha solicitud</p>
                                    <p className="mt-1 text-sm font-semibold text-slate-900">
                                        {fechaSolicitud ? new Date(`${fechaSolicitud}T00:00:00`).toLocaleDateString("es-CL") : "-"}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-6 xl:col-span-3">
                        <div className="overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-sm">
                            <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-3">
                                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                                    <div>
                                        <h2 className="text-sm font-semibold text-slate-700">Catálogo de exámenes</h2>
                                        <p className="mt-1 text-xs text-slate-500">Selecciona los exámenes que aparecerán en la orden clínica.</p>
                                    </div>
                                    <div className="w-full md:w-72">
                                        <ShadcnInput
                                            value={busquedaExamen}
                                            placeholder="Buscar examen o descripción"
                                            onChange={(e) => setBusquedaExamen(e.target.value)}
                                            className="w-full"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="max-h-[420px] space-y-3 overflow-y-auto p-5">
                                {listaExamenesFiltrados.length === 0 ? (
                                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
                                        No se encontraron exámenes con ese criterio.
                                    </div>
                                ) : (
                                    listaExamenesFiltrados.map((examen) => {
                                        const yaAgregado = listaExamenesSolicitados.some((item) => item.id_examen === examen.id_examen);

                                        return (
                                            <div
                                                key={examen.id_examen}
                                                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-150 hover:border-sky-200 hover:bg-sky-50/20"
                                            >
                                                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                                                    <div className="space-y-1">
                                                        <p className="text-base font-semibold text-slate-900">{examen.nombre_examen}</p>
                                                        <p className="text-sm leading-relaxed text-slate-600">
                                                            {examen.descripcion_examen || "Sin descripción registrada."}
                                                        </p>
                                                        <div className="flex flex-wrap items-center gap-2 pt-1">
                                                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                                                                Ref. {formatoCLP.format(Number(examen.valor_examen || 0))}
                                                            </span>
                                                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                                                                ID {examen.id_examen}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => agregarExamen(examen)}
                                                        disabled={yaAgregado}
                                                        // w-full en móvil y ancho fijo desde md: el texto cambia
                                                        // de "Agregar al documento" a "Agregado" y el botón se
                                                        // encogía a la mitad, dejando la columna despareja.
                                                        // shrink-0 evita además que lo apriete una descripción larga.
                                                        className={`inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-150 md:w-[196px] ${
                                                            yaAgregado
                                                                ? "cursor-not-allowed border border-emerald-200 bg-emerald-50 text-emerald-700"
                                                                : "bg-[#007AFF] hover:bg-[#007AFF] text-white shadow-sm"
                                                        }`}
                                                    >
                                                        {yaAgregado ? "Agregado" : "Agregar al documento"}
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-sm">
                            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 bg-slate-50/50">
                                <div className="flex items-center gap-3">
                                    <div className="h-8 w-8 rounded-xl bg-slate-100 flex items-center justify-center">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                                    </div>
                                    <h2 className="text-sm font-semibold text-slate-800">Exámenes seleccionados</h2>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">{totalExamenes} exámenes</span>
                                    <span className="inline-flex items-center rounded-lg border border-[#CCE4FF] bg-[#EBF4FF] px-2.5 py-1 text-[11px] font-semibold text-[#007AFF]">Ref. {formatoCLP.format(totalReferencia)}</span>
                                </div>
                            </div>

                            <div className="space-y-3 p-5">
                                {listaExamenesSolicitados.length === 0 ? (
                                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
                                        Aún no hay exámenes agregados al documento.
                                    </div>
                                ) : (
                                    listaExamenesSolicitados.map((examen, index) => (
                                        <div
                                            key={examen.id_examen}
                                            className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 md:flex-row md:items-start md:justify-between"
                                        >
                                            <div className="flex items-start gap-3">
                                                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1D1D1F] text-xs font-bold text-white">
                                                    {index + 1}
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-sm font-semibold text-slate-900">{examen.nombre_examen}</p>
                                                    <p className="text-sm text-slate-600">{examen.descripcion_examen || "Sin descripción registrada."}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                                                    {formatoCLP.format(Number(examen.valor_examen || 0))}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => quitarExamen(examen.id_examen)}
                                                    className="inline-flex items-center rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.08] px-3 py-2 text-xs font-semibold text-[#C4291D] transition-colors duration-150 hover:bg-[#FF3B30]/[0.12]"
                                                >
                                                    Quitar
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}

                                {FIRMA_HABILITADA ? (
                                    <div className="border-t border-slate-100 pt-4">
                                        <EmisionDocumento
                                            tipoDocumento="orden_examen"
                                            titulo={`Orden de exámenes · ${nombrePaciente.trim() || "paciente"}`}
                                            referencia={{ tabla: "examenes_clinicos" }}
                                            paciente={{
                                                id_paciente: pacienteVinculado?.id_paciente,
                                                nombre: nombrePaciente.trim(),
                                                correo: pacienteVinculado?.correo,
                                            }}
                                            profesional={profesionalDocumento}
                                            generarCuerpoPdf={generarCuerpoOrden}
                                            metadatos={{ resumen: `Orden de exámenes · ${listaExamenesSolicitados.length} exámenes` }}
                                            nombreArchivo={`orden-examenes-${(nombrePaciente || "paciente").trim().replace(/\s+/g, "-").toLowerCase()}`}
                                            deshabilitado={Boolean(motivoOrdenIncompleta)}
                                            motivoDeshabilitado={motivoOrdenIncompleta}
                                        />
                                    </div>
                                ) : null}
                                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                                    {!FIRMA_HABILITADA && <button
                                        type="button"
                                        onClick={generarDocumentoPDF}
                                        className="inline-flex items-center gap-2 rounded-xl bg-[#007AFF] hover:bg-[#007AFF] px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150"
                                    >
                                        Generar documento PDF
                                    </button>}
                                    <button
                                        type="button"
                                        onClick={() => setListaExamenesSolicitados([])}
                                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-all duration-150 hover:bg-slate-50"
                                    >
                                        Vaciar selección
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
