'use client'
import { fetchConCarga as fetch } from "@/lib/fetchConCarga";
import React, {useState, useEffect, useMemo} from "react";
import BotonAyuda from "@/Componentes/BotonAyuda";
import TutorialGuiadoPresupuesto from "@/Componentes/TutorialGuiadoPresupuesto";
import {
    Table,
    TableBody,
    TableCaption,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import ToasterClient from "@/Componentes/ToasterClient";
import {toast} from "react-hot-toast";

import jsPDF from "jspdf";
import { contactoDelCentro, dibujarBloqueFirma } from "@/lib/pdfFirma";
import autoTable from "jspdf-autotable";
import {SelectDinamic} from "@/Componentes/SelectDinamic";
import {InputTextDinamic} from "@/Componentes/InputTextDinamic";
import { useEmpresaNombre } from "@/hooks/useEmpresaNombre";
import { useProfesionales } from "@/hooks/useProfesionales";
import {profesionalPorId, profesionalPorRut, rutDeProfesional, datosProfesionalParaDocumento} from "@/lib/profesional";
import EmisionDocumento from "@/Componentes/documentos/EmisionDocumento";
import { FIRMA_HABILITADA } from "@/lib/firma/apiFirma";
import { generarDocumentoValorizadoPdf } from "@/lib/documentos/generadores/cotizacion";
import { useDatosEmpresa } from "@/hooks/useDatosEmpresa";
import { formatearFechaLargaCivil, hoyCivil } from "@/lib/fechas";




export default function PresupuestoTratamiento() {
    const API = process.env.NEXT_PUBLIC_API_URL;
    const empresaNombre = useEmpresaNombre();
    const listaProfesionales = useProfesionales();
    const [listaServicios, setListaServicios] = useState([]);
    const [listaPresupuesto, setListaPresupuesto] = useState([]);
    const totalPresupuesto = useMemo(
        () => listaPresupuesto.reduce((sum, el) => sum + (el.valorProducto || 0), 0),
        [listaPresupuesto]
    );
    const [nombreProfesional, setNombreProfesional] = useState("");
    const [rutProfesionalManual, setRutProfesionalManual] = useState("");
    const [nombrePaciente, setNombrePaciente] = useState("");
    const [rutaPaciente, setRutaPaciente] = useState("");

    const especialidadProfesional = useMemo(() => {
        const profesional = listaProfesionales.find(p => String(p.id_profesional) === String(nombreProfesional));
        return profesional?.descripcionProfesional || profesional?.especialidad || "";
    }, [listaProfesionales, nombreProfesional]);

    const formatoCLP = new Intl.NumberFormat("es-CL", {
        style: "currency",
        currency: "CLP",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    });

    async function getProductosServicios() {
        try {
            const res = await fetch(`${API}/producto/seleccionarProducto`,{
                method:"GET",
                headers:{Accept:"application/json"},
                mode:'cors'
            });
            if (!res.ok) {
                return toast.error("No es posible cargar los productos/Servicios, contacte a soporte");
            }else{
                const dataBackend = await res.json();
                setListaServicios(dataBackend);
            }
        }catch (error) {
            return toast.error("No es posible cargar los productos/Servicios, contacte a soporte");
        }
    }
    useEffect(() => {
        getProductosServicios();
    },[])



    function generarPresupuesto(servicioCotizado) {
        setListaPresupuesto(prev => [...prev, {...servicioCotizado, observacionCotizacion: ""}]);
    }

    function quitarDelPresupuesto(indexEliminar) {
        setListaPresupuesto(prev => prev.filter((_, i) => i !== indexEliminar));
    }

    function actualizarObservacionPresupuesto(indexActualizar, observacionCotizacion) {
        setListaPresupuesto(prev => prev.map((servicio, index) => (
            index === indexActualizar ? {...servicio, observacionCotizacion} : servicio
        )));
    }




    // ── Emisión con firma electrónica ──────────────────────────────────
    const datosEmpresa = useDatosEmpresa();
    const profesionalSeleccionado = profesionalPorId(listaProfesionales, nombreProfesional);
    const profesionalDocumento = profesionalSeleccionado
        ? {
            id_profesional: profesionalSeleccionado.id_profesional,
            ...datosProfesionalParaDocumento(profesionalSeleccionado),
            // El RUT puede haberse corregido a mano en el formulario.
            rut: rutProfesionalManual.trim() || datosProfesionalParaDocumento(profesionalSeleccionado).rut,
        }
        : null;

    async function generarCuerpoPresupuesto({ modo, borrador }) {
        // "Hoy" en la zona de la clínica, no según el reloj del equipo (CLAUDE.md).
        const fechaEmisionTexto = formatearFechaLargaCivil(hoyCivil());
        return generarDocumentoValorizadoPdf({
            modo,
            borrador,
            rotulo: "Presupuesto de tratamiento",
            folio: "",
            empresa: { empresaNombre, ...datosEmpresa },
            paciente: { nombre: nombrePaciente, rut: rutaPaciente },
            items: listaPresupuesto.map((srv) => ({ servicio: srv.tituloProducto, observacion: srv.observacionCotizacion, valor: srv.valorProducto })),
            totales: { total: totalPresupuesto },
            profesional: profesionalDocumento || { nombre: "" },
            fechaEmisionTexto,
            vigencia: "Este presupuesto tiene vigencia de 30 días desde la fecha de emisión.",
        });
    }

    async function descargarPresupuestoPDF() {
        const doc = new jsPDF("p", "mm", "letter");
        const pageW  = doc.internal.pageSize.getWidth();
        const pageH  = doc.internal.pageSize.getHeight();
        const margin = 20;
        const rightX = pageW - margin;
        const fechaGeneracion = new Date();
        const fechaEmision = fechaGeneracion.toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" });
        const horaGeneracion = fechaGeneracion.toLocaleTimeString("es-CL", {hour: "2-digit", minute: "2-digit", hour12: false});
        const folio = `N° ${String(Date.now()).slice(-6)}`; // folio temporal

        const profesionalLabel = listaProfesionales.find(p => String(p.id_profesional) === String(nombreProfesional));

        // ════════════════════════════════════════════════════════════
        // PALETA CLÍNICA: solo negro, grises y blanco. Sin gradientes.
        // ════════════════════════════════════════════════════════════
        const BLACK   = [15,  23,  42];   // texto principal
        const DARK    = [51,  65,  85];   // texto secundario
        const MID     = [100, 116, 139];  // etiquetas / subtítulos
        const LIGHT   = [148, 163, 184];  // pie, notas
        const BGLIGHT = [248, 250, 252];  // fondo alterno filas
        const BGMID   = [241, 245, 249];  // fondo de bloques de info
        const BORDER  = [203, 213, 225];  // líneas / bordes

        // ── ENCABEZADO ───────────────────────────────────────────────
        // Fondo blanco, borde inferior delgado
        doc.setFillColor(...BGLIGHT);
        doc.rect(0, 0, pageW, 32, "F");
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.4);
        doc.line(0, 32, pageW, 32);

        // Nombre de la clínica — izquierda
        doc.setFont("helvetica", "bold");
        doc.setFontSize(16);
        doc.setTextColor(...BLACK);
        doc.text(empresaNombre.toUpperCase(), margin, 14);

        // Subtítulo: plataforma
        doc.setFont("helvetica", "italic");
        doc.setFontSize(7.5);
        doc.setTextColor(...MID);
        doc.text("AgendaClínica — Healthcare Information System", margin, 20);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.text("Centro de Atención Clínica", margin, 25);

        // Tipo de documento — derecha, en caja gris
        doc.setFillColor(...BGMID);
        doc.roundedRect(rightX - 60, 6, 60, 20, 1, 1, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(...BLACK);
        doc.text("PRESUPUESTO DE TRATAMIENTO", rightX - 30, 14, { align: "center" });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...MID);
        doc.text(folio, rightX - 30, 20, { align: "center" });

        // ── DATOS DEL DOCUMENTO ──────────────────────────────────────
        let y = 42;

        // ── Caja de datos ────────────────────────────────────────────
        // Misma grilla y misma escala que detalleCotizacion, que es el
        // documento hermano: rotulos en 6.5 y valores en 8, cada dato con su
        // rotulo y acotado al ancho de su columna. Antes el nombre iba en 10pt
        // sin limite de ancho y se montaba sobre la columna del paciente, y el
        // RUT viajaba pegado al nombre con un punto medio.
        const altoCajaInfo = 30;
        doc.setFillColor(...BGMID);
        doc.roundedRect(margin, y, rightX - margin, altoCajaInfo, 1, 1, "F");
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.3);
        doc.roundedRect(margin, y, rightX - margin, altoCajaInfo, 1, 1, "S");

        const midCol = margin + (rightX - margin) / 2;
        doc.line(midCol, y + 2, midCol, y + altoCajaInfo - 2);

        const anchoSub = (midCol - margin) / 2;
        const rotuloInfo = (texto, x, posY) => {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(6.5);
            doc.setTextColor(...MID);
            doc.text(texto, x, posY);
        };
        const valorInfo = (texto, x, posY, ancho) => {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(...BLACK);
            doc.text(doc.splitTextToSize(String(texto ?? "").trim() || "—", ancho), x, posY);
        };

        // El nombre ocupa el ancho completo de su mitad: es el dato principal y
        // con media columna un nombre largo se partia en tres lineas que
        // terminaban invadiendo los rotulos de la fila de abajo.
        const anchoMitad = (midCol - margin) - 10;
        rotuloInfo("PROFESIONAL RESPONSABLE", margin + 5, y + 7);
        valorInfo(profesionalLabel?.nombreProfesional, margin + 5, y + 12, anchoMitad);
        rotuloInfo("RUT", margin + 5, y + 19);
        valorInfo(rutProfesionalManual, margin + 5, y + 24, anchoSub - 6);
        rotuloInfo("ESPECIALIDAD", margin + 5 + anchoSub, y + 19);
        valorInfo(profesionalLabel?.descripcionProfesional || profesionalLabel?.especialidad, margin + 5 + anchoSub, y + 24, anchoSub - 6);

        rotuloInfo("PACIENTE", midCol + 5, y + 7);
        valorInfo(nombrePaciente, midCol + 5, y + 12, anchoMitad);
        rotuloInfo("RUT", midCol + 5, y + 19);
        valorInfo(rutaPaciente, midCol + 5, y + 24, anchoSub - 6);
        rotuloInfo("FECHA DE EMISIÓN", midCol + 5 + anchoSub, y + 19);
        valorInfo(fechaEmision, midCol + 5 + anchoSub, y + 24, anchoSub - 6);

        // ── TABLA DE SERVICIOS ───────────────────────────────────────
        y += altoCajaInfo + 6;

        const columns = ["#", "Servicio / Procedimiento", "Observación", "Valor (CLP)"];
        const rows = listaPresupuesto.map((srv, i) => [
            String(i + 1),
            srv.tituloProducto,
            srv.observacionCotizacion?.trim() || "—",
            formatoCLP.format(srv.valorProducto)
        ]);

        autoTable(doc, {
            head: [columns],
            body: rows,
            startY: y,
            margin: { left: margin, right: margin },
            theme: "plain",
            headStyles: {
                fillColor: [51, 65, 85],   // slate-700 — oscuro neutro, NO indigo
                textColor: [255, 255, 255],
                fontStyle: "bold",
                fontSize: 7.5,
                cellPadding: { top: 4, bottom: 4, left: 5, right: 5 },
                halign: "left",
            },
            columnStyles: {
                0: { cellWidth: 10, halign: "center", textColor: [...MID] },
                1: { cellWidth: 65 },
                2: { cellWidth: "auto", textColor: [...DARK] },
                3: { cellWidth: 36, halign: "right", fontStyle: "bold" },
            },
            bodyStyles: {
                fontSize: 9,
                cellPadding: { top: 3.5, bottom: 3.5, left: 5, right: 5 },
                textColor: [...BLACK],
            },
            alternateRowStyles: {
                fillColor: [...BGLIGHT],
            },
            styles: {
                lineWidth: 0.15,
                lineColor: [...BORDER],
                overflow: "linebreak",
            },
        });

        // ── TOTALES ──────────────────────────────────────────────────
        let finalY = doc.lastAutoTable.finalY + 8;

        // Totales (22) + notas (30+10) + firma (24+21): si no caben en lo que
        // queda de hoja, van a una pagina nueva. Antes se dibujaban donde
        // terminara la tabla y con muchos servicios quedaban fuera del papel.
        const altoCierre = 22 + 40 + 45;
        if (finalY + altoCierre > pageH - 20) {
            doc.addPage();
            finalY = 40;
        }

        // Caja de total alineada a la derecha
        const boxW = 70;
        const boxX = rightX - boxW;

        doc.setFillColor(...BGMID);
        doc.roundedRect(boxX, finalY, boxW, 22, 1, 1, "F");
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.3);
        doc.roundedRect(boxX, finalY, boxW, 22, 1, 1, "S");

        // Subtotal
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(...MID);
        doc.text("Subtotal:", boxX + 5, finalY + 8);
        doc.text(formatoCLP.format(totalPresupuesto), rightX - 3, finalY + 8, { align: "right" });

        // Línea divisoria interna
        doc.setDrawColor(...BORDER);
        doc.line(boxX + 3, finalY + 11, rightX - 3, finalY + 11);

        // Total neto
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(...BLACK);
        doc.text("Total Neto:", boxX + 5, finalY + 19);
        doc.text(formatoCLP.format(totalPresupuesto), rightX - 3, finalY + 19, { align: "right" });

        // ── NOTAS CLÍNICAS ────────────────────────────────────────────
        finalY += 30;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...LIGHT);
        doc.text("• Los valores indicados están expresados en pesos chilenos (CLP) e incluyen IVA según corresponda.", margin, finalY);
        doc.text("• Este presupuesto tiene vigencia de 30 días desde la fecha de emisión.", margin, finalY + 5);
        doc.text("• Para consultas comuníquese con la clínica antes de iniciar cualquier tratamiento.", margin, finalY + 10);

        // ── ÁREA DE FIRMA ─────────────────────────────────────────────
        finalY += 24;
        const sigW = 65;
        // Firma profesional
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.3);
        doc.line(margin, finalY, margin + sigW, finalY);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...MID);
        // Antes solo decia "Firma y Timbre Profesional" y la empresa: no quedaba
        // registro de QUIEN emitio el presupuesto.
        dibujarBloqueFirma(doc, {
            x: margin + sigW / 2,
            y: finalY + 5,
            anchoMax: sigW,
            align: "center",
            salto: 4,
            nombre: profesionalLabel?.nombreProfesional || "",
            rut: rutProfesionalManual.trim(),
            especialidad: profesionalLabel?.descripcionProfesional || profesionalLabel?.especialidad || "",
            empresa: empresaNombre,
            contactoEmpresa: contactoDelCentro(datosEmpresa),
            leyenda: "Firma y Timbre Profesional",
            tamanoNombre: 6,
            tamanoDetalle: 6,
            tamanoLeyenda: 7,
            colorTexto: MID,
            colorEmpresa: MID,
        });
        // Firma paciente
        doc.setFontSize(7);
        doc.line(rightX - sigW, finalY, rightX, finalY);
        doc.text("Firma Paciente / Representante", rightX - sigW / 2, finalY + 5, { align: "center" });

        // ── PIE DE PÁGINA ─────────────────────────────────────────────
        const footerY = pageH - 12;
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.3);
        doc.line(margin, footerY - 4, rightX, footerY - 4);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(...LIGHT);
        doc.text(`Generado por AgendaClínica | ${empresaNombre}`, margin, footerY);
        doc.text(`Folio ${folio}  ·  Emisión: ${fechaEmision}, ${horaGeneracion}`, rightX, footerY, { align: "right" });

        doc.save(`presupuesto-${(nombrePaciente || "paciente").toLowerCase().replace(/\s+/g, "-")}.pdf`);
    }






    return (
        <div className="min-h-screen bg-[#FAFAFB]">
            <ToasterClient />

            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">

                {/* Header */}
                <div className="mb-8">
                    <h1 className="text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                        Presupuesto de Tratamiento
                    </h1>
                    <p className="mt-1 text-[13px] text-slate-500">Selecciona servicios para armar el presupuesto del paciente.</p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                        <a
                            href="/dashboard/ingresoProductos"
                            data-tour="presupuesto-prestaciones"
                            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-semibold text-slate-600 shadow-sm transition-all hover:border-[#E5F0FF] hover:bg-[#EBF4FF] hover:text-[#007AFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2"
                        >
                            Ir a prestaciones
                        </a>
                        <BotonAyuda
                            video={{
                                videoId: "RUGGZeSXmFk",
                                titulo: "Presupuesto de tratamiento",
                                ariaLabel: "Abrir video tutorial de presupuesto de tratamiento",
                            }}
                            tutorial={TutorialGuiadoPresupuesto}
                            tutorialProps={{ ariaLabel: "Iniciar el tutorial guiado del presupuesto de tratamiento" }}
                            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-semibold text-slate-600 shadow-sm transition-all hover:border-[#E5F0FF] hover:bg-[#EBF4FF] hover:text-[#007AFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

                    {/* Presupuesto armado - columna izquierda */}
                    <div className="lg:col-span-2 space-y-6">
                        <div data-tour="presupuesto-listado" className="rounded-[32px] border border-slate-200 bg-white shadow-sm overflow-hidden">
                            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="size-4 text-[#007AFF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z"/>
                                    </svg>
                                    <h2 className="text-sm font-semibold text-slate-700 ">Presupuesto</h2>
                                </div>
                                <span className="inline-flex items-center justify-center h-6 min-w-[24px] px-2 rounded-full text-xs font-bold bg-[#EBF4FF] text-[#007AFF]">
                                    {listaPresupuesto.length}
                                </span>
                            </div>

                            <div className="p-4">
                                {listaPresupuesto.length === 0 ? (
                                    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="size-8 text-slate-300 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m3.75 9v6m3-3H9m1.5-12H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
                                        </svg>
                                        <p className="text-sm text-slate-500">Presupuesto vacio</p>
                                        <p className="text-xs text-slate-400 mt-1">Selecciona servicios de la tabla para agregarlos.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2 max-h-[24rem] overflow-y-auto pr-1">
                                        {listaPresupuesto.map((servicio, index) => (
                                            <div
                                                key={index}
                                                className="rounded-2xl border border-slate-200 bg-white px-3.5 py-3 hover:border-slate-300 hover:shadow-sm transition-all duration-150"
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-medium text-slate-800 truncate">{servicio.tituloProducto}</p>
                                                    <p className="text-xs text-emerald-600 font-semibold">{formatoCLP.format(servicio.valorProducto)}</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => quitarDelPresupuesto(index)}
                                                        className="flex-shrink-0 inline-flex items-center justify-center h-7 w-7 rounded-md border border-red-200 bg-red-50 text-red-500 hover:bg-red-100 hover:text-red-600 transition-all active:scale-95"
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
                                                        </svg>
                                                    </button>
                                                </div>
                                                <label className="mt-3 block text-[12px] font-semibold text-slate-500">
                                                    Observacion para PDF
                                                </label>
                                                <textarea
                                                    value={servicio.observacionCotizacion || ""}
                                                    onChange={(event) => actualizarObservacionPresupuesto(index, event.target.value)}
                                                    placeholder="Ej: lugar anatomico, sesiones, diente, zona, frecuencia..."
                                                    className="mt-1 min-h-20 w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/10 placeholder:text-slate-400"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Total */}
                            <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-4 flex items-center justify-between">
                                <span className="text-sm font-semibold text-slate-600 ">Total</span>
                                <span className="text-xl font-bold text-slate-900">{formatoCLP.format(totalPresupuesto)}</span>
                            </div>

                            {/* Emisión: firma electrónica o impresión para firmar a mano */}
                            {FIRMA_HABILITADA ? (
                                <div className="border-t border-slate-100 p-3">
                                    <EmisionDocumento
                                        compacto
                                        tipoDocumento="presupuesto"
                                        titulo={`Presupuesto · ${nombrePaciente || "paciente"}`}
                                        paciente={{ nombre: nombrePaciente }}
                                        profesional={profesionalDocumento}
                                        generarCuerpoPdf={generarCuerpoPresupuesto}
                                        metadatos={{ resumen: `Presupuesto · ${listaPresupuesto.length} ítems` }}
                                        nombreArchivo={`presupuesto-${(nombrePaciente || "paciente").toLowerCase().replace(/\s+/g, "-")}`}
                                        deshabilitado={listaPresupuesto.length === 0 || !profesionalDocumento || !nombrePaciente.trim()}
                                        motivoDeshabilitado={
                                            listaPresupuesto.length === 0
                                                ? "Agrega al menos un tratamiento."
                                                : !profesionalDocumento
                                                ? "Selecciona el profesional responsable."
                                                : "Ingresa el nombre del paciente."
                                        }
                                    />
                                </div>
                            ) : (
                            <div className="px-5 py-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    data-tour="presupuesto-pdf"
                                    onClick={descargarPresupuestoPDF}
                                    disabled={listaPresupuesto.length === 0}
                                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#007AFF] rounded-xl hover:bg-[#007AFF] transition-all duration-150 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"/>
                                    </svg>
                                    Descargar PDF
                                </button>
                            </div>
                            )}
                        </div>
                    </div>


                    {/* Servicios disponibles - columna derecha */}
                    <div className="lg:col-span-3">

                        {/* Datos del profesional y paciente */}
                        <div data-tour="presupuesto-datos" className="rounded-[32px] border border-slate-200 bg-white shadow-sm overflow-hidden mb-6">
                            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" className="size-4 text-[#007AFF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"/>
                                </svg>
                                <h2 className="text-sm font-semibold text-slate-700 ">Datos del Presupuesto</h2>
                            </div>

                            <div className="p-5 space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1.5">Profesional</label>
                                        <SelectDinamic
                                            value={nombreProfesional}
                                            onChange={(e) => {
                                                const value = e.target.value;
                                                setNombreProfesional(value);
                                                setRutProfesionalManual(
                                                    rutDeProfesional(profesionalPorId(listaProfesionales, value))
                                                );
                                            }}
                                            className="rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/10"
                                            options={listaProfesionales.map(profesional => ({
                                                value: profesional.id_profesional,
                                                label: profesional.nombreProfesional
                                            }))}
                                            placeholder="Selecciona un profesional"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1.5">RUT profesional</label>
                                        <InputTextDinamic
                                            value={rutProfesionalManual}
                                            onChange={(e) => {
                                                const valor = e.target.value;
                                                setRutProfesionalManual(valor);
                                                const prof = profesionalPorRut(listaProfesionales, valor);
                                                if (prof) setNombreProfesional(prof.id_profesional);
                                            }}
                                            placeholder="Ej: 12.345.678-9"
                                            className="rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/10"
                                        />
                                        {profesionalPorRut(listaProfesionales, rutProfesionalManual) ? (
                                            <p className="mt-1 text-[11px] font-medium text-emerald-600">
                                                Profesional registrado · datos completados automáticamente
                                            </p>
                                        ) : null}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1.5">Nombre completo del paciente</label>
                                        <InputTextDinamic
                                            value={nombrePaciente}
                                            onChange={(e) => setNombrePaciente(e.target.value)}
                                            placeholder="Ej: Andrea Varela Garrido"
                                            className="rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/10"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1.5">RUT / DNI</label>
                                        <InputTextDinamic
                                            value={rutaPaciente}
                                            onChange={(e) => setRutaPaciente(e.target.value)}
                                            placeholder="Ej: 12345678-9"
                                            className="rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/10"
                                        />
                                    </div>
                                </div>

                            </div>
                        </div>

                        {/* Tabla de servicios */}
                        <div data-tour="presupuesto-catalogo" className="rounded-[32px] border border-slate-200 bg-white shadow-sm overflow-hidden">
                            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="size-4 text-[#007AFF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0l-3-3m3 3l3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"/>
                                    </svg>
                                    <h2 className="text-sm font-semibold text-slate-700 ">Servicios Disponibles</h2>
                                </div>
                                <span className="inline-flex items-center justify-center h-6 min-w-[24px] px-2 rounded-full text-xs font-bold bg-[#EBF4FF] text-[#007AFF]">
                                    {listaServicios.length}
                                </span>
                            </div>

                            <div className="overflow-x-auto">

                                <Table>
                                    <TableCaption className="font-medium text-slate-400 text-xs py-4">Selecciona un servicio para agregarlo al presupuesto</TableCaption>
                                    <TableHeader>
                                        <TableRow className="bg-slate-50 hover:bg-slate-50">
                                            <TableHead className="text-left font-semibold text-slate-400 text-xs px-4 py-3">Servicio</TableHead>
                                            <TableHead className="text-right font-semibold text-slate-400 text-xs px-4 py-3">Valor</TableHead>
                                            <TableHead className="text-center font-semibold text-slate-400 text-xs px-4 py-3 w-[120px]">Accion</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {listaServicios.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={3} className="text-center py-10 text-sm text-slate-400">
                                                    Cargando servicios...
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            listaServicios.map((servicio, index) => (
                                                <TableRow
                                                    key={index}
                                                    className={"hover:bg-slate-50 transition-colors duration-100 " + (index % 2 === 0 ? "bg-white" : "bg-slate-50/50")}
                                                >
                                                    <TableCell className="font-medium text-slate-800 text-sm px-4 py-3">{servicio.tituloProducto}</TableCell>
                                                    <TableCell className="text-right text-slate-600 text-sm px-4 py-3 font-mono">{formatoCLP.format(servicio.valorProducto)}</TableCell>
                                                    <TableCell className="text-center px-4 py-3">
                                                        <button
                                                            type="button"
                                                            onClick={() => generarPresupuesto(servicio)}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D1D1F] rounded-lg hover:bg-[#007AFF] transition-all duration-150 shadow-sm active:scale-[0.98]"
                                                        >
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/>
                                                            </svg>
                                                            Agregar
                                                        </button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
}
