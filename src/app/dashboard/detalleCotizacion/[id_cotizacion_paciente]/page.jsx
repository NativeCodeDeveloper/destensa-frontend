"use client";

import { fetchConCarga as fetch } from "@/lib/fetchConCarga";
import {useEffect, useMemo, useRef, useState} from "react";
import { useProfesionales } from "@/hooks/useProfesionales";
import { profesionalPorNombre, datosProfesionalParaDocumento } from "@/lib/profesional";
import { formatRut } from "@/lib/designTokens";
import {useParams, useRouter} from "next/navigation";
import {jsPDF} from "jspdf";
import {autoTable} from "jspdf-autotable";
import { dibujarBloqueFirma, altoBloqueFirma, contactoDelCentro } from "@/lib/pdfFirma";
import EmisionDocumento from "@/Componentes/documentos/EmisionDocumento";
import { FIRMA_HABILITADA } from "@/lib/firma/apiFirma";
import { generarCotizacionPdf } from "@/lib/documentos/generadores/cotizacion";
import {toast, Toaster} from "react-hot-toast";
import TutorialGuiadoDetalleCotizaciones from "@/Componentes/TutorialGuiadoDetalleCotizaciones";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
    ArrowLeft,
    ChevronDown,
    CircleCheck,
    ClipboardList,
    FileDown,
    FileText,
    IdCard,
    LoaderCircle,
    Mail,
    Package,
    Phone,
    Plus,
    Save,
    Search,
    Stethoscope,
    Trash2,
    UserRound,
    WalletCards
} from "lucide-react";

function formatearMonto(valor) {
    return new Intl.NumberFormat("es-CL", {
        style: "currency",
        currency: "CLP",
        maximumFractionDigits: 0
    }).format(valor);
}

function obtenerFechaLocalActual() {
    const fecha = new Date();
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

function formatearFechaDocumento(fecha) {
    const [anio, mes, dia] = String(fecha ?? "").split("-");
    return anio && mes && dia ? `${dia}/${mes}/${anio}` : "-";
}

function BotonEnviarCotizacionCorreo({
    enviando,
    envioConfirmado,
    onClick
}) {
    const procesando = enviando && !envioConfirmado;
    const claseEstado = envioConfirmado
        ? "bg-emerald-600 shadow-emerald-200 hover:bg-emerald-600"
        : procesando
            ? "bg-slate-800 shadow-slate-300"
            : "bg-slate-900 shadow-slate-300 hover:bg-slate-800 active:scale-[0.98]";

    return (
        <button
            type="button"
            onClick={onClick}
            disabled={enviando}
            aria-busy={procesando}
            aria-live="polite"
            className={`relative inline-flex h-11 w-full min-w-[205px] cursor-pointer items-center justify-center overflow-hidden rounded-lg px-5 text-xs font-bold text-white shadow-lg transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 disabled:cursor-wait disabled:active:scale-100 sm:w-auto ${claseEstado}`}
        >
            {procesando ? (
                <span
                    className="absolute inset-0 bg-white/10 motion-safe:animate-pulse"
                    aria-hidden="true"
                />
            ) : null}

            <span className="relative flex items-center justify-center gap-2">
                {envioConfirmado ? (
                    <>
                        <CircleCheck
                            className="h-5 w-5 motion-safe:animate-in motion-safe:zoom-in motion-safe:duration-300"
                            aria-hidden="true"
                        />
                        <span>Envío aceptado</span>
                    </>
                ) : procesando ? (
                    <>
                        <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true"/>
                        <span>Procesando envío</span>
                        <span className="flex items-end gap-1" aria-hidden="true">
                            <span className="h-1 w-1 rounded-full bg-white motion-safe:animate-bounce [animation-delay:-0.3s]"/>
                            <span className="h-1 w-1 rounded-full bg-white motion-safe:animate-bounce [animation-delay:-0.15s]"/>
                            <span className="h-1 w-1 rounded-full bg-white motion-safe:animate-bounce"/>
                        </span>
                    </>
                ) : (
                    <>
                        <Mail className="h-4 w-4" aria-hidden="true"/>
                        <span>Enviar por correo</span>
                    </>
                )}
            </span>
        </button>
    );
}

export default function DetalleCotizacion() {
    const {id_cotizacion_paciente} = useParams();
    const router = useRouter();
    const API = process.env.NEXT_PUBLIC_API_URL;

    const [datosEmpresa, setDatosEmpresa] = useState(null);
    const [fechaEmisionPDF, setFechaEmisionPDF] = useState(obtenerFechaLocalActual);
    const [enviandoCotizacionCorreo, setEnviandoCotizacionCorreo] = useState(false);
    const [envioCotizacionCorreoConfirmado, setEnvioCotizacionCorreoConfirmado] = useState(false);
    // Permite recuperar el RUT del profesional para el pie de firma del PDF.
    const listaProfesionales = useProfesionales();
    const [observacionesDetalle, setObservacionesDetalle] = useState("");
    const envioCotizacionCorreoEnCursoRef = useRef(false);

    async function cargarDatosEmpresaCotizacion() {
        try {
            const res = await fetch(`${API}/datosempresa/seleccionartodos`, {
                method: "GET",
                headers: {
                    "Accept": "application/json",
                },
                mode: "cors",
                cache: "no-cache"
            });

            if (!res.ok) {
                return toast.error(`No se pudieron cargar los datos de la empresa.`);
            }

            const data = await res.json();
            const empresa = Array.isArray(data) ? data[0] : data;

            if (!empresa) {
                return toast.error(`No existen datos activos de la empresa.`);
            }

            setDatosEmpresa(empresa);
        } catch (error) {
            return toast.error(`Ocurrió un problema al cargar los datos de la empresa.`);
        }
    }

    useEffect(() => {
        cargarDatosEmpresaCotizacion();
    }, []);

    const[cotizacionSeleccionada, setCotizacionSeleccionada] = useState([]);
    async function cargarDatosCotizacion_especifica_por_id(id_cotizacion_paciente) {
        try {
            if(!id_cotizacion_paciente){
                return toast.error(`No hay se ha seleccionado ninguna categoria, por lo que no se pueden mostrar el detalle.`);
            }

            const res = await fetch(`${API}/cotizacionPaciente/seleccionarCotizacionEspecifica`,{
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                body: JSON.stringify({id_cotizacion_paciente}),
                mode: "cors",
                cache: "no-cache"
            })

            if (!res.ok) {
                return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);
            }

            const data = await res.json();
            const cotizaciones = Array.isArray(data) ? data : data ? [data] : [];
            const cotizacion = cotizaciones[0] ?? null;
            const abonoRecibido = cotizacion?.abono_paciente;
            const observacionesDetalle = cotizacion?.observacionesDetalleCotizacion;

            setCotizacionSeleccionada(cotizaciones);
            setAbonoPaciente(
                abonoRecibido === null || abonoRecibido === undefined
                    ? null
                    : Math.max(0, Number(abonoRecibido) || 0)
            );
            setObservacionesDetalle(observacionesDetalle ?? "");

        }catch(error) {
            return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);
        }
    }

    useEffect(() => {
        if(id_cotizacion_paciente){
            cargarDatosCotizacion_especifica_por_id(id_cotizacion_paciente)
        }else {
            return;
        }
    }, [id_cotizacion_paciente]);






    async function insertarNuevoDetalle(
        id_cotizacion,
        producto_servicio_cotizado,
        valor_producto_cotizado,
        observacion_producto_cotizado
    ){
        try {

            if(!id_cotizacion || !producto_servicio_cotizado || !valor_producto_cotizado){
                return toast.error(`Debe completar todos los campos obligatorios.`);
            }

            if(observacion_producto_cotizado === null || observacion_producto_cotizado === ""){
                observacion_producto_cotizado = "Sin observaciones";
            }

            const res = await fetch(`${API}/detalleCotizacion/insertarDetalle`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                body: JSON.stringify({
                    id_cotizacion,
                    producto_servicio_cotizado,
                    valor_producto_cotizado,
                    observacion_producto_cotizado
                }),
                mode: "cors",
                cache: "no-cache"
            });

            if (!res.ok) {
                return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);
            }

            const respuestaBackend = await res.json();

            if(respuestaBackend.message === true){
                await cargarDetalleCotizacion(id_cotizacion, true)
                return toast.success(`Prestacion agregada correctamente.`);
            }

            if(respuestaBackend.message === false){
                return toast.error(`No se pudo agregar la prestacion.`);
            }

            if(respuestaBackend.message === `sindata` || respuestaBackend.message.includes(`sindata`)){
                return toast.error(`Faltan datos obligatorios para añadir prestacion a la cotizacion`);

            }else {
                return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);

            }
        }catch(error) {
            return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);
        }
    }




    async function eliminarDetalleEspecifico(
        id_detalle,
        id_cotizacion
    ){
        try {

            if(!id_detalle ){
                return toast.error(`Debe seleccionar al menos un elemento del detalle de la cotizacion`);
            }

            const res = await fetch(`${API}/detalleCotizacion/eliminarDetalle`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                body: JSON.stringify({
                    id_detalle
                }),
                mode: "cors",
                cache: "no-cache"
            });

            if (!res.ok) {
                return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte. No se pudo eliminar elemento de la lista.`);
            }

            const respuestaBackend = await res.json();

            if(respuestaBackend.message === true){
                await cargarDetalleCotizacion(id_cotizacion, true)
                return toast.success(`Elemento eliminado correctamente.`);
            }

            if(respuestaBackend.message === false){
                return toast.error(`No se pudo eliminar el elemento.`);
            }

            if(respuestaBackend.message === `sindata` || respuestaBackend.message.includes(`sindata`)){
                return toast.error(`Faltan datos obligatorios para eliminar el elemento de la cotizacion`);

            }else {
                return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);

            }
        }catch(error) {
            return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);
        }
    }

    async function guardarObservacionDetalle(id_detalle, observacion_producto_cotizado, id_cotizacion) {
        try {
            if (!id_detalle || !observacion_producto_cotizado) {
                return toast.error(`No se pudo identificar el detalle de la cotización.`);
            }

            const res = await fetch(`${API}/detalleCotizacion/actualizarDetalle `, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                body: JSON.stringify({
                    id_detalle,
                    observacion_producto_cotizado
                }),
                mode: "cors",
                cache: "no-cache"
            });

            if (!res.ok) {
                return toast.error(`No se pudo guardar la observación.`);
            }

            const respuestaBackend = await res.json();

            if (respuestaBackend.message === true) {
                await cargarDetalleCotizacion(id_cotizacion);
                return toast.success(`Observación guardada correctamente.`);
            }

            if(respuestaBackend.message === false){
                return toast.error(`No se pudo guardar la observación.`);
            }

            if(respuestaBackend.message === `sindata` || respuestaBackend.message.includes(`sindata`)){
                return toast.error(`Faltan datos obligatorios para guardar la observación.`);
            }

            return toast.error(`No se pudo guardar la observación.`);

        } catch (error) {
            return toast.error(`Ocurrió un problema al guardar la observación.`);
        }
    }



    const [productos, setProductos] = useState([]);
    const [categorias, setCategorias] = useState([]);
    const [subcategorias, setSubcategorias] = useState([]);
    const [subSubcategorias, setSubSubcategorias] = useState([]);
    const [catalogoCargando, setCatalogoCargando] = useState(true);

    async function obtenerListaProductos() {
        try {
            setCatalogoCargando(true);

            const respuestas = await Promise.all([
                fetch(`${API}/producto/seleccionarProducto`, {
                    method: "GET",
                    headers: {"Accept": "application/json"},
                    mode: "cors",
                    cache: "no-cache"
                }),
                fetch(`${API}/categorias/seleccionarCategoria`, {
                    method: "GET",
                    headers: {"Accept": "application/json"},
                    mode: "cors",
                    cache: "no-cache"
                }),
                fetch(`${API}/subcategorias/seleccionarSubCategoria`, {
                    method: "GET",
                    headers: {"Accept": "application/json"},
                    mode: "cors",
                    cache: "no-cache"
                }),
                fetch(`${API}/subsubcategorias/seleccionarTodas`, {
                    method: "GET",
                    headers: {"Accept": "application/json"},
                    mode: "cors",
                    cache: "no-cache"
                })
            ]);

            if (respuestas.some((respuesta) => !respuesta.ok)) {
                throw new Error("No fue posible cargar el catálogo completo.");
            }

            const [
                dataProductos,
                dataCategorias,
                dataSubcategorias,
                dataSubSubcategorias
            ] = await Promise.all(respuestas.map((respuesta) => respuesta.json()));

            setProductos(Array.isArray(dataProductos) ? dataProductos : []);
            setCategorias(Array.isArray(dataCategorias) ? dataCategorias : []);
            setSubcategorias(Array.isArray(dataSubcategorias) ? dataSubcategorias : []);
            setSubSubcategorias(Array.isArray(dataSubSubcategorias) ? dataSubSubcategorias : []);

        }catch(error) {
            setProductos([]);
            setCategorias([]);
            setSubcategorias([]);
            setSubSubcategorias([]);
            return toast.error(`No se pudo cargar el catálogo de productos y sus categorías.`);
        } finally {
            setCatalogoCargando(false);
        }
    }

    useEffect(() => {
        obtenerListaProductos();
    },[])



    const [detalleCotizacionArray, setDetalleCotizacionArray] = useState([]);
    const [detalleCotizacionCargado, setDetalleCotizacionCargado] = useState(false);
    const temporizadorActualizacionTotalRef = useRef(null);

    async function cargarDetalleCotizacion(id_cotizacion, sincronizarTotal = false) {
        try {
            if(!id_cotizacion){
                return toast.error(`No se ha seleccionado ninguna cotizacion para ver su detalle`);
            }

            setDetalleCotizacionCargado(false);

            const res = await fetch(`${API}/detalleCotizacion/seleccionarPorIdCotizacion`,{
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                body: JSON.stringify({ id_cotizacion }),
                cache: "no-cache"
            })

            if(!res.ok){
                return toast.error(`Ocurrio un problema al obtener el detalle de la cotizacion.`);
            }

            const dataDetalleCotizacion = await res.json();
            setDetalleCotizacionArray(dataDetalleCotizacion);
            setDetalleCotizacionCargado(true);

            let contadorTotalAcumulado = 0;

            dataDetalleCotizacion.forEach(elemento => {
                contadorTotalAcumulado += Number(elemento.valor_producto_cotizado) || 0;
            });

            if (sincronizarTotal) {
                const abonoAjustado = Math.min(
                    Math.max(0, Number(abonoAplicado) || 0),
                    contadorTotalAcumulado
                );

                setAbonoPaciente(abonoAjustado);
                programarActualizacionTotal(contadorTotalAcumulado, abonoAjustado);
            }

        }catch (e) {
            return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);
        }
    }

    useEffect(() => {
        cargarDetalleCotizacion(id_cotizacion_paciente);
    }, [id_cotizacion_paciente]);





    const [abono_paciente, setAbonoPaciente] = useState(null);

    async function actualizarValorTotalAutomaticamente(
        totalTratamiento,
        abono_paciente,
        id_cotizacion_paciente
    ) {
        try {
            if(!id_cotizacion_paciente || totalTratamiento === null || totalTratamiento === undefined){
                return toast.error(`El valor total proporcionado no es válido.`);
            }

            const totalNormalizado = Math.max(0, Number(totalTratamiento) || 0);
            const abonoNormalizado = Math.min(
                Math.max(0, Number(abono_paciente) || 0),
                totalNormalizado
            );

            const totalCalculado = totalNormalizado - abonoNormalizado;

            const res = await fetch(`${API}/cotizacionPaciente/actualizarTotal`,{
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                body: JSON.stringify({
                    total_presupuesto_cotizado: totalCalculado,
                    abono_paciente: abonoNormalizado,
                    total_tratamiento: totalNormalizado,
                    id_cotizacion_paciente
                })
            })

            if(!res.ok){
                return toast.error(`Ocurrio un problema al actualizar el total de la cotizacion.`);
            }

            const respuestaBackend = await res.json();

            if(respuestaBackend.message === true){
                setCotizacionSeleccionada((cotizacionesActuales) =>
                    cotizacionesActuales.map((cotizacion) =>
                        cotizacion.id_cotizacion_paciente === Number(id_cotizacion_paciente)
                            || String(cotizacion.id_cotizacion_paciente) === String(id_cotizacion_paciente)
                            ? {
                                ...cotizacion,
                                total_presupuesto_cotizado: totalCalculado,
                                abono_paciente: abonoNormalizado
                            }
                            : cotizacion
                    )
                );
                return true;
            }

            if(respuestaBackend.message === false){
                return toast.error(`Ocurrio un problema al actualizar el total de la cotizacion.`);

            }

            if(respuestaBackend.message === `sindata` || respuestaBackend.message.includes(`sindata`)){
                return toast.error(`Faltan datos para actualizar el total`);
            }

        }catch (e) {
            return toast.error(`Ocurrio un problema en el servidor por favor contacte a soporte.`);
        }
    }

    function programarActualizacionTotal(totalTratamiento, abonoPaciente) {
        if (temporizadorActualizacionTotalRef.current) {
            clearTimeout(temporizadorActualizacionTotalRef.current);
        }

        temporizadorActualizacionTotalRef.current = setTimeout(() => {
            actualizarValorTotalAutomaticamente(
                totalTratamiento,
                abonoPaciente,
                id_cotizacion_paciente
            );
        }, 400);
    }

    useEffect(() => {
        return () => {
            if (temporizadorActualizacionTotalRef.current) {
                clearTimeout(temporizadorActualizacionTotalRef.current);
            }
        };
    }, []);



    async function enviarCotizacionCorreo(id_cotizacion_paciente, fechaEmisionPDF) {
        if (envioCotizacionCorreoEnCursoRef.current) {
            return;
        }

        if (!id_cotizacion_paciente) {
            return toast.error(`No se pudo identificar la cotización que desea enviar.`);
        }

        if (!fechaEmisionPDF) {
            return toast.error(`Debe seleccionar una fecha de emisión antes de enviar la cotización.`);
        }

        envioCotizacionCorreoEnCursoRef.current = true;
        setEnvioCotizacionCorreoConfirmado(false);
        setEnviandoCotizacionCorreo(true);

        const inicioAnimacionEnvio = Date.now();
        const esperarAnimacionMinima = async () => {
            const tiempoTranscurrido = Date.now() - inicioAnimacionEnvio;
            const tiempoRestante = Math.max(0, 700 - tiempoTranscurrido);

            if (tiempoRestante > 0) {
                await new Promise((resolve) => setTimeout(resolve, tiempoRestante));
            }
        };

        const toastEnvio = toast.loading(`Enviando cotización por correo...`);

        try {
            const res = await fetch(`${API}/envioCotizacionCorreo/enviarCotizacion`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                body: JSON.stringify({
                    id_cotizacion_paciente,
                    fecha_emision: fechaEmisionPDF
                }),
                mode: "cors",
                cache: "no-store"
            });

            const respuestaBackend = await res.json();
            await esperarAnimacionMinima();

            if (!res.ok || respuestaBackend.message !== true) {
                const mensajeError = typeof respuestaBackend.error === "string"
                    ? respuestaBackend.error
                    : `Ocurrió un error al enviar la cotización por correo. Consulte a soporte técnico.`;

                toast.error(mensajeError, {id: toastEnvio});
                return false;
            }

            setEnvioCotizacionCorreoConfirmado(true);

            toast.success(
                cotizacionActual?.correo
                    ? `Cotización aceptada para envío a ${cotizacionActual.correo}.`
                    : `Cotización aceptada para envío.`,
                {id: toastEnvio}
            );

            await new Promise((resolve) => setTimeout(resolve, 1200));
            return true;
        } catch (error) {
            await esperarAnimacionMinima();
            console.error("Error al enviar la cotización por correo:", error);
            toast.error(
                `Ocurrió un error al enviar la cotización por correo. Consulte a soporte técnico.`,
                {id: toastEnvio}
            );
            return false;
        } finally {
            envioCotizacionCorreoEnCursoRef.current = false;
            setEnviandoCotizacionCorreo(false);
            setEnvioCotizacionCorreoConfirmado(false);
        }
    }



    async function actualizarObservacion(
        observacionesDetalleCotizacion,
        id_cotizacion_paciente
    ) {
        try {

            if(!observacionesDetalleCotizacion || !id_cotizacion_paciente) {
                return toast.error(`Debe seleccionar una cotizacion especifica y llenar el campo de observacion con una observacion (No se admiten Campos Vacios)`);
            }


            const res = await fetch(`${API}/cotizacionPaciente/actualizarObservacion`,{
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                body: JSON.stringify({
                    observacionesDetalleCotizacion,
                    id_cotizacion_paciente
                }),
                mode: "cors",
                cache: "no-store"
            })

            if(!res.ok) {
                return toast.error(`Ocurrió un error al actualizar la observación. Consulte a soporte técnico.`);
            }

            const respuestaBackend = await res.json();

            if(respuestaBackend.message === true) {
                return toast.success(`Observación actualizada !`);
            }
            if(respuestaBackend.message === false) {
                return toast.error(`No se pudo actualizar la observación. Consulte a soporte técnico.`);
            }
            if(respuestaBackend.message === `sindata`) {
                return toast.error(`No se pudo actualizar la observación. Falta informacion.`);
            }else {
                return toast.error(`No se pudo actualizar la observación. Consulte a soporte técnico.`);
            }
        }catch(error) {
            return toast.error(`Ocurrió un error al actualizar la observación. Consulte a soporte técnico.`);
        }
    }







    //************************************************************************************************************************


    // Guarda el texto utilizado para buscar productos o servicios en el catálogo.
    const [busquedaCatalogo, actualizarBusquedaCatalogo] = useState("");

    // Guarda la categoría seleccionada para filtrar el catálogo.
    const [categoriaSeleccionada, actualizarCategoriaSeleccionada] = useState("todas");

    // Guarda la subcategoría seleccionada dentro de la categoría activa.
    const [subcategoriaSeleccionada, actualizarSubcategoriaSeleccionada] = useState("todas");

    // Guarda la sub-subcategoría seleccionada dentro de la subcategoría activa.
    const [subSubcategoriaSeleccionada, actualizarSubSubcategoriaSeleccionada] = useState("todas");

    // Indica si el listado superior de prestaciones y servicios se encuentra desplegado.
    const [listadoPrestacionesVisible, actualizarListadoPrestacionesVisible] = useState(true);

    const nombresCategorias = useMemo(() => new Map(
        categorias.map((categoria) => [
            String(categoria.id_categoriaProducto),
            categoria.descripcionCategoria
        ])
    ), [categorias]);

    const nombresSubcategorias = useMemo(() => new Map(
        subcategorias.map((subcategoria) => [
            String(subcategoria.id_subcategoria),
            subcategoria.descripcionCategoria
        ])
    ), [subcategorias]);

    const nombresSubSubcategorias = useMemo(() => new Map(
        subSubcategorias.map((subSubcategoria) => [
            String(subSubcategoria.id_subsubcategoria),
            subSubcategoria.descripcionSubSubCategoria
        ])
    ), [subSubcategorias]);

    const categoriasDisponibles = useMemo(() => {
        const idsCategoriasConProductos = new Set(
            productos.map((producto) => String(producto.categoriaProducto))
        );

        return categorias.filter((categoria) =>
            idsCategoriasConProductos.has(String(categoria.id_categoriaProducto))
        );
    }, [categorias, productos]);

    const subcategoriasDisponibles = useMemo(() => {
        if (categoriaSeleccionada === "todas") {
            return [];
        }

        const idsSubcategoriasConProductos = new Set(
            productos
                .filter((producto) => String(producto.categoriaProducto) === categoriaSeleccionada)
                .map((producto) => String(producto.subcategoria))
        );

        return subcategorias.filter((subcategoria) =>
            String(subcategoria.id_categoriaProducto) === categoriaSeleccionada
            && idsSubcategoriasConProductos.has(String(subcategoria.id_subcategoria))
        );
    }, [categoriaSeleccionada, productos, subcategorias]);

    const subSubcategoriasDisponibles = useMemo(() => {
        if (subcategoriaSeleccionada === "todas") {
            return [];
        }

        const idsSubSubcategoriasConProductos = new Set(
            productos
                .filter((producto) => String(producto.subcategoria) === subcategoriaSeleccionada)
                .map((producto) => String(producto.subsubcategoria))
        );

        return subSubcategorias.filter((subSubcategoria) =>
            String(subSubcategoria.id_subcategoria) === subcategoriaSeleccionada
            && idsSubSubcategoriasConProductos.has(String(subSubcategoria.id_subsubcategoria))
        );
    }, [productos, subcategoriaSeleccionada, subSubcategorias]);

    const elementosCatalogoVisibles = useMemo(() => {
        const texto = busquedaCatalogo.trim().toLowerCase();

        return productos.filter((elemento) => {
            const nombreCategoria = nombresCategorias.get(String(elemento.categoriaProducto))
                ?? elemento.descripcionCategoria
                ?? "";
            const nombreSubcategoria = nombresSubcategorias.get(String(elemento.subcategoria)) ?? "";
            const nombreSubSubcategoria = nombresSubSubcategorias.get(String(elemento.subsubcategoria)) ?? "";
            const coincideCategoria = categoriaSeleccionada === "todas"
                || String(elemento.categoriaProducto) === categoriaSeleccionada;
            const coincideSubcategoria = subcategoriaSeleccionada === "todas"
                || String(elemento.subcategoria) === subcategoriaSeleccionada;
            const coincideSubSubcategoria = subSubcategoriaSeleccionada === "todas"
                || String(elemento.subsubcategoria) === subSubcategoriaSeleccionada;
            const coincideBusqueda = !texto || [
                elemento.tituloProducto,
                nombreCategoria,
                nombreSubcategoria,
                nombreSubSubcategoria,
                elemento.descripcionProducto
            ].some((valor) => String(valor ?? "").toLowerCase().includes(texto));

            return coincideCategoria
                && coincideSubcategoria
                && coincideSubSubcategoria
                && coincideBusqueda;
        });
    }, [
        busquedaCatalogo,
        categoriaSeleccionada,
        nombresCategorias,
        nombresSubcategorias,
        nombresSubSubcategorias,
        subcategoriaSeleccionada,
        subSubcategoriaSeleccionada,
        productos
    ]);

    const totalCotizacion = useMemo(() => {
        return detalleCotizacionArray.reduce(
            (total, elemento) => total + (Number(elemento.valor_producto_cotizado) || 0),
            0
        );
    }, [detalleCotizacionArray]);

    const saldoRegistrado = Number(cotizacionSeleccionada[0]?.total_presupuesto_cotizado);
    const abonoInferido = detalleCotizacionCargado && Number.isFinite(saldoRegistrado)
        ? Math.max(totalCotizacion - saldoRegistrado, 0)
        : null;
    const abonoAplicado = abono_paciente === null
        ? abonoInferido
        : Math.max(0, Number(abono_paciente) || 0);
    const saldoPendiente = Math.max(totalCotizacion - (abonoAplicado ?? 0), 0);

    const totalItemsCotizacion = useMemo(() => {
        return detalleCotizacionArray.length;
    }, [detalleCotizacionArray]);

    const cotizacionActual = cotizacionSeleccionada[0] ?? null;

    function volverACarpetaPaciente() {
        if (cotizacionActual?.id_paciente) {
            router.push(`/dashboard/FichasPacientes/${cotizacionActual.id_paciente}`);
            return;
        }

        router.back();
    }

    function volverACotizaciones() {
        if (cotizacionActual?.id_paciente) {
            router.push(`/dashboard/cotizacionesPaciente/${cotizacionActual.id_paciente}`);
            return;
        }

        router.back();
    }

    function cambiarCategoria(nuevaCategoria) {
        actualizarCategoriaSeleccionada(nuevaCategoria);
        actualizarSubcategoriaSeleccionada("todas");
        actualizarSubSubcategoriaSeleccionada("todas");
    }

    function cambiarSubcategoria(nuevaSubcategoria) {
        actualizarSubcategoriaSeleccionada(nuevaSubcategoria);
        actualizarSubSubcategoriaSeleccionada("todas");
    }

    function actualizarObservacionElemento(idDetalle, nuevaObservacion) {
        setDetalleCotizacionArray((detallesActuales) =>
            detallesActuales.map((detalle) =>
                detalle.id_detalle === idDetalle
                    ? {...detalle, observacion_producto_cotizado: nuevaObservacion}
                    : detalle
            )
        );
    }

    function cambiarAbonoPaciente(nuevoAbono) {
        const montoIngresado = Math.max(0, Number(nuevoAbono) || 0);
        const montoNormalizado = Math.min(montoIngresado, totalCotizacion);

        if (montoIngresado > totalCotizacion) {
            toast.error(`El abono no puede ser mayor que el total del tratamiento.`);
        }

        setAbonoPaciente(montoNormalizado);
        programarActualizacionTotal(totalCotizacion, montoNormalizado);
    }

    // ── Emisión con firma electrónica (EmisionDocumento) ─────────────────
    // El profesional del documento es el registrado cuyo nombre calza con el
    // solicitante de la cotización; sin calce no se puede firmar por él.
    const profesionalRegistrado = profesionalPorNombre(listaProfesionales, cotizacionActual?.profesional_solicitante_nombre);
    const profesionalDocumento = profesionalRegistrado
        ? { id_profesional: profesionalRegistrado.id_profesional, ...datosProfesionalParaDocumento(profesionalRegistrado) }
        : null;

    async function generarCuerpoCotizacion({ modo, borrador }) {
        const fechaEmisionTexto = fechaEmisionPDF
            ? new Date(`${fechaEmisionPDF}T00:00:00`).toLocaleDateString("es-CL", {day: "2-digit", month: "long", year: "numeric"})
            : "-";
        return generarCotizacionPdf({
            modo,
            borrador,
            empresa: datosEmpresa || {},
            cotizacion: { ...cotizacionActual, id_cotizacion_paciente },
            detalle: detalleCotizacionArray,
            totales: { total: totalCotizacion, abono: abonoAplicado ?? 0, saldo: saldoPendiente },
            profesional: profesionalDocumento || { nombre: cotizacionActual?.profesional_solicitante_nombre || "" },
            fechaEmisionTexto,
        });
    }

    function exportarPresupuestoPDF() {
        if (!cotizacionActual) {
            return toast.error(`No se pudieron cargar los datos de la cotización.`);
        }

        if (!datosEmpresa) {
            return toast.error(`Los datos de la empresa todavía no están disponibles.`);
        }

        if (!fechaEmisionPDF) {
            return toast.error(`Debe seleccionar una fecha para generar el PDF.`);
        }

        const documento = new jsPDF("p", "mm", "letter");
        const anchoPagina = documento.internal.pageSize.getWidth();
        const altoPagina = documento.internal.pageSize.getHeight();
        const margen = 20;
        const rightX = anchoPagina - margen;

        // Paleta clínica estándar Agenda Clínica: solo negro, grises y blanco. Sin gradientes.
        const BLACK = [15, 23, 42];
        const DARK = [51, 65, 85];
        const MID = [100, 116, 139];
        const LIGHT = [148, 163, 184];
        const BGLIGHT = [248, 250, 252];
        const BGMID = [241, 245, 249];
        const BORDE = [203, 213, 225];

        const nombreEmpresa = String(datosEmpresa.empresaNombre ?? "").trim() || "-";
        const folio = `N° ${id_cotizacion_paciente}`;
        // Momento real de la descarga, distinto de la fecha de emisión que
        // elige el usuario: los otros siete documentos ya lo imprimen.
        const momentoDescarga = new Date();
        const descargaTexto = `${momentoDescarga.toLocaleDateString("es-CL")} ${momentoDescarga.toLocaleTimeString("es-CL", {hour: "2-digit", minute: "2-digit", hour12: false})}`;

        const fechaEmisionTexto = fechaEmisionPDF
            ? new Date(`${fechaEmisionPDF}T00:00:00`).toLocaleDateString("es-CL", {day: "2-digit", month: "long", year: "numeric"})
            : "-";
        const nombrePacienteTexto = `${cotizacionActual.nombre ?? ""} ${cotizacionActual.apellido ?? ""}`.trim() || "-";
        // Se formatea solo para el PDF (12.345.678-9). Lo que quedo guardado en
        // el backend no cambia: formatRut es presentacion pura.
        const rutPacienteTexto = formatRut(String(cotizacionActual.rut ?? "").trim());
        const profesionalTexto = String(cotizacionActual.profesional_solicitante_nombre ?? "").trim() || "-";
        // Datos del profesional registrado que calce exactamente con ese nombre.
        // Sirven tanto para la caja de arriba como para el pie de firma: si no
        // calza, profesionalPorNombre devuelve null y los campos quedan vacios
        // en vez de atribuirle un RUT a otra persona.
        const registrado = profesionalPorNombre(listaProfesionales, profesionalTexto);
        const datosDelProfesional = datosProfesionalParaDocumento(registrado);
        const hayAbono = Number(abonoAplicado) > 0;

        function dibujarEncabezado() {
            documento.setFillColor(...BGLIGHT);
            documento.rect(0, 0, anchoPagina, 32, "F");
            documento.setDrawColor(...BORDE);
            documento.setLineWidth(0.4);
            documento.line(0, 32, anchoPagina, 32);

            documento.setFont("helvetica", "bold");
            documento.setFontSize(16);
            documento.setTextColor(...BLACK);
            documento.text(nombreEmpresa.toUpperCase(), margen, 14);

            documento.setFont("helvetica", "italic");
            documento.setFontSize(7.5);
            documento.setTextColor(...MID);
            documento.text("AgendaClínica — Healthcare Information System", margen, 20);

            documento.setFont("helvetica", "normal");
            documento.setFontSize(7.5);
            documento.text("Centro de Atención Clínica", margen, 25);

            documento.setFillColor(...BGMID);
            documento.roundedRect(rightX - 60, 6, 60, 20, 1, 1, "F");
            documento.setFont("helvetica", "bold");
            documento.setFontSize(8);
            documento.setTextColor(...BLACK);
            documento.text("COTIZACIÓN CLÍNICA", rightX - 30, 14, {align: "center"});
            documento.setFont("helvetica", "normal");
            documento.setFontSize(7);
            documento.setTextColor(...MID);
            documento.text(folio, rightX - 30, 20, {align: "center"});
        }

        // didDrawPage lo llama por cada pagina de la tabla, y al final se
        // llama otra vez para la ultima: la ultima pagina terminaba con el pie
        // impreso dos veces, uno encima del otro.
        const paginasConPie = new Set();
        function dibujarPiePagina() {
            const paginaActual = documento.internal.getCurrentPageInfo().pageNumber;
            if (paginasConPie.has(paginaActual)) return;
            paginasConPie.add(paginaActual);
            const posicionPie = altoPagina - 12;
            documento.setDrawColor(...BORDE);
            documento.setLineWidth(0.3);
            documento.line(margen, posicionPie - 4, rightX, posicionPie - 4);
            documento.setFont("helvetica", "normal");
            documento.setFontSize(6.5);
            documento.setTextColor(...LIGHT);
            documento.text(`Generado por AgendaClínica | ${nombreEmpresa}  ·  Descarga: ${descargaTexto}`, margen, posicionPie);
            documento.text(`Folio ${folio}  ·  Emisión: ${fechaEmisionTexto}`, rightX, posicionPie, {align: "right"});
        }

        dibujarEncabezado();

        // ── Caja de datos ────────────────────────────────────────────────
        // Todo en la misma escala: rotulos en 6.5 y valores en 8. Antes el
        // nombre del profesional iba en 10, el paciente en 9 y la fecha en 8.5,
        // y el nombre terminaba siendo el texto mas grande del documento.
        // Cada dato lleva su rotulo: el RUT del paciente iba pegado al nombre
        // con un punto medio y sin decir que era.
        let y = 42;
        const altoCaja = 30;
        documento.setFillColor(...BGMID);
        documento.roundedRect(margen, y, rightX - margen, altoCaja, 1, 1, "F");
        documento.setDrawColor(...BORDE);
        documento.setLineWidth(0.3);
        documento.roundedRect(margen, y, rightX - margen, altoCaja, 1, 1, "S");

        const midCol = margen + (rightX - margen) / 2;
        documento.line(midCol, y + 2, midCol, y + altoCaja - 2);

        const anchoSub = (midCol - margen) / 2;      // media columna
        const colIzqA = margen + 5;
        const colIzqB = margen + 5 + anchoSub;
        const colDerA = midCol + 5;
        const colDerB = midCol + 5 + anchoSub;

        const rotulo = (texto, x, posY) => {
            documento.setFont("helvetica", "normal");
            documento.setFontSize(6.5);
            documento.setTextColor(...MID);
            documento.text(texto, x, posY);
        };
        const valor = (texto, x, posY, ancho) => {
            documento.setFont("helvetica", "normal");
            documento.setFontSize(8);
            documento.setTextColor(...BLACK);
            documento.text(documento.splitTextToSize(String(texto ?? "-").trim() || "-", ancho), x, posY);
        };

        // El nombre ocupa el ancho completo de su mitad: es el dato principal y
        // con media columna un nombre largo se parte en tres lineas que invaden
        // los rotulos de la fila de abajo.
        const anchoMitad = (midCol - margen) - 10;

        // Izquierda: profesional
        rotulo("PROFESIONAL RESPONSABLE", colIzqA, y + 7);
        valor(profesionalTexto, colIzqA, y + 12, anchoMitad);
        rotulo("RUT", colIzqA, y + 19);
        valor(datosDelProfesional.rut, colIzqA, y + 24, anchoSub - 6);
        rotulo("ESPECIALIDAD", colIzqB, y + 19);
        valor(datosDelProfesional.especialidad, colIzqB, y + 24, anchoSub - 6);

        // Derecha: paciente
        rotulo("PACIENTE", colDerA, y + 7);
        valor(nombrePacienteTexto, colDerA, y + 12, anchoMitad);
        rotulo("RUT", colDerA, y + 19);
        valor(rutPacienteTexto, colDerA, y + 24, anchoSub - 6);
        rotulo("FECHA DE EMISIÓN", colDerB, y + 19);
        valor(fechaEmisionTexto, colDerB, y + 24, anchoSub - 6);

        y += altoCaja + 6;

        autoTable(documento, {
            head: [["#", "Servicio / Procedimiento", "Observación", "Valor (CLP)"]],
            body: detalleCotizacionArray.map((elemento, index) => [
                String(index + 1),
                elemento.producto_servicio_cotizado,
                elemento.observacion_producto_cotizado?.trim() || "—",
                formatearMonto(elemento.valor_producto_cotizado)
            ]),
            startY: y,
            margin: {left: margen, right: margen, bottom: 26},
            theme: "plain",
            headStyles: {
                fillColor: DARK,
                textColor: [255, 255, 255],
                fontStyle: "bold",
                fontSize: 7.5,
                cellPadding: {top: 4, bottom: 4, left: 5, right: 5},
                halign: "left"
            },
            columnStyles: {
                0: {cellWidth: 12, halign: "center", textColor: MID,
                    cellPadding: {top: 4, bottom: 4, left: 1, right: 1}},
                1: {cellWidth: 76},
                2: {cellWidth: "auto", textColor: DARK},
                3: {cellWidth: 34, halign: "right", fontStyle: "bold"}
            },
            bodyStyles: {
                fontSize: 9,
                cellPadding: {top: 3.5, bottom: 3.5, left: 5, right: 5},
                textColor: BLACK
            },
            alternateRowStyles: {fillColor: BGLIGHT},
            styles: {
                lineWidth: 0.15,
                lineColor: BORDE,
                overflow: "linebreak"
            },
            didDrawPage: (data) => {
                if (data.pageNumber > 1) dibujarEncabezado();
                dibujarPiePagina();
            }
        });

        let finalY = documento.lastAutoTable.finalY + 8;
        const boxW = 76;
        const boxAltura = hayAbono ? 30 : 22;
        const boxX = rightX - boxW;

        if (finalY + boxAltura > altoPagina - 55) {
            documento.addPage();
            dibujarEncabezado();
            finalY = 42;
        }

        documento.setFillColor(...BGMID);
        documento.roundedRect(boxX, finalY, boxW, boxAltura, 1, 1, "F");
        documento.setDrawColor(...BORDE);
        documento.setLineWidth(0.3);
        documento.roundedRect(boxX, finalY, boxW, boxAltura, 1, 1, "S");

        documento.setFont("helvetica", "normal");
        documento.setFontSize(8.5);
        documento.setTextColor(...MID);
        documento.text("Subtotal:", boxX + 5, finalY + 8);
        documento.text(formatearMonto(totalCotizacion), rightX - 3, finalY + 8, {align: "right"});

        let lineaTotalY = finalY + 11;
        let totalLabelY = finalY + 19;

        if (hayAbono) {
            documento.text("Abono paciente:", boxX + 5, finalY + 15);
            documento.text(`- ${formatearMonto(abonoAplicado)}`, rightX - 3, finalY + 15, {align: "right"});
            lineaTotalY = finalY + 18;
            totalLabelY = finalY + 26;
        }

        documento.setDrawColor(...BORDE);
        documento.line(boxX + 3, lineaTotalY, rightX - 3, lineaTotalY);

        documento.setFont("helvetica", "bold");
        documento.setFontSize(11);
        documento.setTextColor(...BLACK);
        documento.text(hayAbono ? "Saldo Pendiente:" : "Total Neto:", boxX + 5, totalLabelY);
        documento.text(formatearMonto(hayAbono ? saldoPendiente : totalCotizacion), rightX - 3, totalLabelY, {align: "right"});

        finalY += boxAltura + 8;
        documento.setFont("helvetica", "normal");
        documento.setFontSize(7);
        documento.setTextColor(...LIGHT);
        documento.text("• Los valores indicados están expresados en pesos chilenos (CLP) e incluyen IVA según corresponda.", margen, finalY);
        documento.text("• Esta cotización tiene vigencia de 30 días desde la fecha de emisión.", margen, finalY + 5);
        documento.text("• Para consultas comuníquese con la clínica antes de iniciar cualquier tratamiento.", margen, finalY + 10);

        finalY += 24;

        const sigW = 65;
        const datosFirma = {
            nombre: profesionalTexto,
            rut: datosDelProfesional.rut,
            especialidad: datosDelProfesional.especialidad,
            empresa: nombreEmpresa,
            contactoEmpresa: contactoDelCentro(datosEmpresa),
            anchoMax: sigW,
            salto: 4,
            tamanoNombre: 7,
            tamanoDetalle: 6,
            tamanoLeyenda: 7,
        };

        // El alto se calcula, no se asume: un nombre o una especialidad largos
        // envuelven y el bloque crece. Antes habia un 22 fijo que alcanzaba solo
        // para el caso corto; con un nombre largo la firma caia sobre el pie.
        documento.setFont("helvetica", "normal");
        const altoFirma = 5 + altoBloqueFirma(documento, datosFirma);
        if (finalY + altoFirma > altoPagina - 22) {
            documento.addPage();
            dibujarEncabezado();
            finalY = 48;
        }

        documento.setDrawColor(...BORDE);
        documento.setLineWidth(0.3);
        documento.line(margen, finalY, margen + sigW, finalY);
        documento.setFont("helvetica", "normal");
        documento.setFontSize(7);
        documento.setTextColor(...MID);
        documento.setFontSize(6);
        if (profesionalTexto && profesionalTexto !== "-") {
            // RUT y especialidad solo si el nombre calza con un profesional
            // registrado, para no atribuirle datos al profesional equivocado.
            dibujarBloqueFirma(documento, {
                ...datosFirma,
                x: margen + sigW / 2,
                y: finalY + 5,
                align: "center",
                leyenda: "Firma y Timbre Profesional",
                colorTexto: MID,
                colorEmpresa: MID,
            });
        } else {
            documento.setFontSize(7);
            documento.text("Timbre y firma profesional", margen + sigW / 2, finalY + 5, {align: "center"});
            documento.setFontSize(6);
            documento.text(nombreEmpresa, margen + sigW / 2, finalY + 9, {align: "center"});
            if (datosFirma.contactoEmpresa) {
                documento.text(datosFirma.contactoEmpresa, margen + sigW / 2, finalY + 13, {align: "center", maxWidth: sigW});
            }
        }

        documento.setFontSize(7);
        documento.line(rightX - sigW, finalY, rightX, finalY);
        documento.text("Firma Paciente / Representante", rightX - sigW / 2, finalY + 5, {align: "center"});

        dibujarPiePagina();

        const nombrePacienteArchivo = `${cotizacionActual.nombre ?? ""}-${cotizacionActual.apellido ?? ""}`
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "");

        documento.save(`presupuesto-${id_cotizacion_paciente}-${nombrePacienteArchivo || "paciente"}.pdf`);
    }

    return (
        <div className="min-h-screen bg-[#FAFAFB] text-slate-900">
            <Toaster/>
            <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-8 md:py-10 2xl:max-w-none">
                <header className="mb-7 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
                    <div className="min-w-0">
                        <div className="mb-5 flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
                            <button
                                type="button"
                                onClick={volverACarpetaPaciente}
                                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-200 focus-visible:ring-offset-2"
                                title="Volver a la carpeta del paciente"
                                aria-label="Volver a la carpeta del paciente"
                            >
                                <UserRound className="h-4 w-4"/>
                                Volver a la carpeta del paciente
                            </button>
                            <button
                                type="button"
                                onClick={volverACotizaciones}
                                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-200 focus-visible:ring-offset-2"
                                title="Volver a cotizaciones"
                                aria-label="Volver a cotizaciones"
                            >
                                <ArrowLeft className="h-4 w-4"/>
                                Volver a cotizaciones
                            </button>
                        </div>
                        <div>
                            <h1 className="text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                                Detalle de cotización #{id_cotizacion_paciente}
                            </h1>
                            <p className="mt-2 max-w-2xl text-[13px] text-slate-500">
                                Selecciona productos y servicios para construir el detalle económico del tratamiento.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 xl:items-end">
                        <div data-tour="detalle-cotizacion-acciones" className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                            <TutorialGuiadoDetalleCotizaciones
                                etiqueta="Tutorial Guiado"
                                ariaLabel="Iniciar el tutorial guiado del detalle de la cotización"
                                className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 sm:w-auto"
                                claseIcono="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#EBF4FF] text-[#007AFF]"
                            />
                            <label className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm sm:w-auto">
                                <span className="text-[12px] font-medium text-slate-400">
                                    Fecha PDF
                                </span>
                                <input
                                    type="date"
                                    value={fechaEmisionPDF}
                                    onChange={(evento) => setFechaEmisionPDF(evento.target.value)}
                                    disabled={enviandoCotizacionCorreo}
                                    aria-label="Fecha de emisión del PDF"
                                    className="bg-transparent text-xs font-semibold text-slate-700 outline-none disabled:cursor-wait disabled:text-slate-400"
                                />
                            </label>
                            {!FIRMA_HABILITADA && (<>
                            <button
                                type="button"
                                onClick={exportarPresupuestoPDF}
                                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#007AFF]/20 bg-white px-4 text-xs font-semibold text-[#007AFF] shadow-sm transition hover:border-[#007AFF]/30 hover:bg-[#007AFF]/[0.06] active:scale-[0.98] sm:w-auto"
                            >
                                <FileDown className="h-4 w-4"/>
                                Exportar PDF
                            </button>
                            <BotonEnviarCotizacionCorreo
                                enviando={enviandoCotizacionCorreo}
                                envioConfirmado={envioCotizacionCorreoConfirmado}
                                onClick={() => enviarCotizacionCorreo(id_cotizacion_paciente, fechaEmisionPDF)}
                            />
                            </>)}
                        </div>
                        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
                            <div className="flex h-14 flex-col justify-center rounded-lg border border-slate-200 bg-white px-4 shadow-sm">
                                <span className="text-[12px] font-medium text-slate-400">Ítems</span>
                                <span className="mt-1 text-[12px] font-bold leading-none text-slate-900">{totalItemsCotizacion} ítems</span>
                            </div>
                            <div className="col-span-2 flex h-14 flex-col justify-center rounded-lg border border-[#007AFF]/20 bg-[#007AFF]/[0.06] px-4 shadow-sm">
                                <span className="text-[12px] font-medium text-[#007AFF]">Saldo pendiente</span>
                                {cotizacionSeleccionada.map((element, index) => {
                                    return(
                                        <span key={element.id_cotizacion_paciente ?? index} className="mt-1 text-[14px] font-bold leading-none text-[#007AFF]">{formatearMonto(element.total_presupuesto_cotizado)}</span>
                                    )
                                })}
                            </div>
                        </div>
                    </div>
                </header>

                {FIRMA_HABILITADA && cotizacionActual ? (

                    <section className="mb-4">

                        <EmisionDocumento

                            tipoDocumento="cotizacion"

                            titulo={`Cotización N° ${id_cotizacion_paciente}`}

                            referencia={{ tabla: "cotizaciones_pacientes", id: Number(id_cotizacion_paciente) }}

                            paciente={{

                                id_paciente: cotizacionActual.id_paciente,

                                nombre: `${cotizacionActual.nombre ?? ""} ${cotizacionActual.apellido ?? ""}`.trim(),

                                correo: cotizacionActual.correo,

                            }}

                            profesional={profesionalDocumento}

                            generarCuerpoPdf={generarCuerpoCotizacion}

                            metadatos={{ resumen: `Cotización N° ${id_cotizacion_paciente} · ${detalleCotizacionArray.length} ítems` }}

                            nombreArchivo={`cotizacion-${id_cotizacion_paciente}`}

                            deshabilitado={!fechaEmisionPDF || !datosEmpresa || detalleCotizacionArray.length === 0 || !profesionalDocumento}

                            motivoDeshabilitado={

                                !profesionalDocumento

                                    ? "El profesional solicitante no coincide con un profesional registrado."

                                    : detalleCotizacionArray.length === 0

                                    ? "Agrega al menos un ítem para emitir la cotización."

                                    : "Selecciona la fecha del documento."

                            }

                        />

                    </section>

                ) : null}

                <section data-tour="detalle-cotizacion-paciente" className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between md:px-5">
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#007AFF] text-base font-bold text-white shadow-md shadow-[#007AFF]/10">
                                {cotizacionActual?.nombre?.charAt(0) ?? ""}{cotizacionActual?.apellido?.charAt(0) ?? ""}
                            </div>
                            <div className="min-w-0">
                                <h2 className="truncate text-base font-bold leading-tight text-slate-900">
                                    {cotizacionActual?.nombre} {cotizacionActual?.apellido}
                                </h2>
                                <p className="mt-1 text-[12px] font-semibold text-slate-400">
                                    ID paciente #{cotizacionActual?.id_paciente ?? "-"}
                                </p>
                            </div>
                        </div>
                        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#007AFF]/20 bg-[#007AFF]/[0.06] px-3 py-1.5 text-[11px] font-bold text-[#007AFF]">
                            <FileText className="size-3.5" aria-hidden="true"/>
                            Cotización #{id_cotizacion_paciente}
                        </div>
                    </div>

                    <dl className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                        <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5">
                            <IdCard className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true"/>
                            <div className="min-w-0">
                                <dt className="text-[12px] font-bold text-slate-400">RUT</dt>
                                <dd className="mt-0.5 truncate font-mono text-xs font-semibold text-slate-700" title={cotizacionActual?.rut}>
                                    {formatRut(String(cotizacionActual?.rut ?? "")) || "-"}
                                </dd>
                            </div>
                        </div>
                        <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5">
                            <Phone className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true"/>
                            <div className="min-w-0">
                                <dt className="text-[12px] font-bold text-slate-400">Teléfono</dt>
                                <dd className="mt-0.5 truncate text-xs font-semibold text-slate-700" title={cotizacionActual?.telefono}>
                                    {cotizacionActual?.telefono || "-"}
                                </dd>
                            </div>
                        </div>
                        <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5 lg:col-span-1 sm:col-span-2 xl:col-span-1">
                            <Mail className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true"/>
                            <div className="min-w-0">
                                <dt className="text-[12px] font-bold text-slate-400">Correo</dt>
                                <dd className="mt-0.5 truncate text-xs font-semibold text-slate-700" title={cotizacionActual?.correo}>
                                    {cotizacionActual?.correo || "-"}
                                </dd>
                            </div>
                        </div>
                        <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5">
                            <ClipboardList className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true"/>
                            <div className="min-w-0">
                                <dt className="text-[12px] font-bold text-slate-400">Cotización</dt>
                                <dd className="mt-0.5 truncate text-xs font-semibold text-slate-700" title={cotizacionActual?.nombre_cotizacion}>
                                    {cotizacionActual?.nombre_cotizacion || "-"}
                                </dd>
                            </div>
                        </div>
                        <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-slate-50/70 px-3 py-2.5">
                            <Stethoscope className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true"/>
                            <div className="min-w-0">
                                <dt className="text-[12px] font-bold text-slate-400">Profesional</dt>
                                <dd className="mt-0.5 truncate text-xs font-semibold text-slate-700" title={cotizacionActual?.profesional_solicitante_nombre}>
                                    {cotizacionActual?.profesional_solicitante_nombre || "-"}
                                </dd>
                            </div>
                        </div>
                    </dl>
                </section>

                <section data-tour="detalle-cotizacion-observaciones" className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="grid items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
                        <label className="block min-w-0">
                            <span className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                                <span className="text-xs font-bold text-slate-700">Observaciones</span>
                                <span className="text-[10px] text-slate-400">Notas generales del presupuesto o tratamiento.</span>
                            </span>
                            <Textarea
                                value={observacionesDetalle}
                                onChange={(evento) => setObservacionesDetalle(evento.target.value)}
                                placeholder="Escribe una observación general"
                                aria-label="Observaciones generales de la cotización"
                                className="min-h-16 resize-y bg-slate-50/60 text-[13px] leading-relaxed text-slate-700 placeholder:text-slate-400 focus-visible:bg-white"
                            />
                        </label>
                        <button
                            onClick={() => actualizarObservacion(observacionesDetalle, id_cotizacion_paciente)}
                            type="button"
                            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1D1D1F] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[#007AFF] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/40 focus-visible:ring-offset-2 lg:w-auto"
                        >
                            <Save className="size-4" aria-hidden="true"/>
                            Guardar observación
                        </button>
                    </div>
                </section>

                <div className="flex flex-col gap-6">
                    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div data-tour="detalle-cotizacion-catalogo" className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                            <div className="flex items-center gap-3">
                                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#007AFF] text-white">
                                    <ClipboardList className="h-3.5 w-3.5"/>
                                </div>
                                <h2 className="text-sm font-semibold text-slate-800">Listado de prestaciones y servicios</h2>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-[#EBF4FF] px-2 text-[11px] font-bold text-[#007AFF]">
                                    {elementosCatalogoVisibles.length} de {productos.length}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => actualizarListadoPrestacionesVisible((visible) => !visible)}
                                    aria-expanded={listadoPrestacionesVisible}
                                    aria-controls="listado-prestaciones"
                                    title={listadoPrestacionesVisible ? "Contraer listado" : "Desplegar listado"}
                                    className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:border-[#007AFF]/20 hover:bg-[#007AFF]/[0.06] hover:text-[#007AFF]"
                                >
                                    <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${listadoPrestacionesVisible ? "rotate-180" : ""}`}/>
                                </button>
                            </div>
                        </div>

                        {listadoPrestacionesVisible && (
                            <div id="listado-prestaciones">
                                <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/30 p-4 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.3fr)_repeat(3,minmax(170px,1fr))]">
                                    <label className="block">
                                        <span className="mb-1.5 block text-[12px] font-medium text-slate-400">Buscar</span>
                                        <div className="relative">
                                            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"/>
                                            <input
                                                value={busquedaCatalogo}
                                                onChange={(evento) => actualizarBusquedaCatalogo(evento.target.value)}
                                                placeholder="Nombre, categoría o descripción"
                                                className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-700 shadow-xs outline-none transition focus:border-[#007AFF]/30 focus:ring-2 focus:ring-[#007AFF]/10"
                                            />
                                        </div>
                                    </label>
                                    <label className="block">
                                        <span className="mb-1.5 block text-[12px] font-medium text-slate-400">Categoría</span>
                                        <Select value={categoriaSeleccionada} onValueChange={cambiarCategoria} disabled={catalogoCargando}>
                                            <SelectTrigger className="w-full bg-white" aria-label="Filtrar por categoría">
                                                <SelectValue placeholder="Todas las categorías"/>
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    <SelectItem value="todas">Todas las categorías</SelectItem>
                                                    {categoriasDisponibles.map((categoria) => (
                                                        <SelectItem
                                                            key={categoria.id_categoriaProducto}
                                                            value={String(categoria.id_categoriaProducto)}
                                                        >
                                                            {categoria.descripcionCategoria}
                                                        </SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                    </label>
                                    <label className="block">
                                        <span className="mb-1.5 block text-[12px] font-medium text-slate-400">Subcategoría</span>
                                        <Select
                                            value={subcategoriaSeleccionada}
                                            onValueChange={cambiarSubcategoria}
                                            disabled={categoriaSeleccionada === "todas" || catalogoCargando}
                                        >
                                            <SelectTrigger className="w-full bg-white" aria-label="Filtrar por subcategoría">
                                                <SelectValue placeholder="Todas las subcategorías"/>
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    <SelectItem value="todas">Todas las subcategorías</SelectItem>
                                                    {subcategoriasDisponibles.map((subcategoria) => (
                                                        <SelectItem
                                                            key={subcategoria.id_subcategoria}
                                                            value={String(subcategoria.id_subcategoria)}
                                                        >
                                                            {subcategoria.descripcionCategoria}
                                                        </SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                    </label>
                                    <label className="block">
                                        <span className="mb-1.5 block text-[12px] font-medium text-slate-400">Sub-subcategoría</span>
                                        <Select
                                            value={subSubcategoriaSeleccionada}
                                            onValueChange={actualizarSubSubcategoriaSeleccionada}
                                            disabled={subcategoriaSeleccionada === "todas" || catalogoCargando}
                                        >
                                            <SelectTrigger className="w-full bg-white" aria-label="Filtrar por sub-subcategoría">
                                                <SelectValue placeholder="Todas las sub-subcategorías"/>
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    <SelectItem value="todas">Todas las sub-subcategorías</SelectItem>
                                                    {subSubcategoriasDisponibles.map((subSubcategoria) => (
                                                        <SelectItem
                                                            key={subSubcategoria.id_subsubcategoria}
                                                            value={String(subSubcategoria.id_subsubcategoria)}
                                                        >
                                                            {subSubcategoria.descripcionSubSubCategoria}
                                                        </SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                    </label>
                                </div>

                                <div className="max-h-[320px] overflow-auto">
                                    <Table className="text-sm">
                                <TableHeader className="sticky top-0 z-10 bg-white">
                                    <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                                        <TableHead className="px-4 py-3 text-[12px] font-semibold text-slate-500">Nombre</TableHead>
                                        <TableHead className="px-4 py-3 text-[12px] font-semibold text-slate-500">Categoria</TableHead>
                                        <TableHead className="px-4 py-3 text-[12px] font-semibold text-slate-500">Sub-Categoria</TableHead>
                                        <TableHead className="px-4 py-3 text-[12px] font-semibold text-slate-500">Sub-Sub-Categoria</TableHead>
                                        <TableHead className="hidden px-4 py-3 text-[12px] font-semibold text-slate-500 md:table-cell">Descripcion</TableHead>
                                        <TableHead className="px-4 py-3 text-right text-[12px] font-semibold text-slate-500">Valor</TableHead>
                                        <TableHead className="w-[140px] px-4 py-3 text-center text-[12px] font-semibold text-slate-500">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody className="divide-y divide-slate-100">
                                    {catalogoCargando && (
                                        <TableRow>
                                            <TableCell colSpan={7} className="py-10 text-center text-sm text-slate-400">
                                                <span className="inline-flex items-center gap-2">
                                                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>
                                                    Cargando catálogo y categorías
                                                </span>
                                            </TableCell>
                                        </TableRow>
                                    )}
                                    {!catalogoCargando && elementosCatalogoVisibles.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={7} className="py-12 text-center text-sm text-slate-400">
                                                No se encontraron servicios o productos
                                            </TableCell>
                                        </TableRow>
                                    )}
                                    {!catalogoCargando && elementosCatalogoVisibles.map((elemento, index) => (
                                        <TableRow
                                            key={elemento.id_producto ?? [
                                                elemento.tituloProducto,
                                                elemento.categoriaProducto,
                                                elemento.subcategoria,
                                                elemento.subsubcategoria,
                                                index
                                            ].join("-")}
                                            className="transition-colors duration-150 hover:bg-slate-50"
                                        >
                                            <TableCell className="max-w-[200px] truncate px-4 py-3 font-medium text-slate-800">
                                                {elemento.tituloProducto}
                                            </TableCell>
                                            <TableCell className="px-4 py-3 text-slate-500">
                                                {nombresCategorias.get(String(elemento.categoriaProducto)) ?? elemento.descripcionCategoria ?? "—"}
                                            </TableCell>
                                            <TableCell className="px-4 py-3 text-slate-500">
                                                {nombresSubcategorias.get(String(elemento.subcategoria)) ?? "—"}
                                            </TableCell>

                                            <TableCell className="px-4 py-3 text-slate-500">
                                                {nombresSubSubcategorias.get(String(elemento.subsubcategoria)) ?? "—"}
                                            </TableCell>

                                            <TableCell className="hidden max-w-[250px] truncate px-4 py-3 text-slate-500 md:table-cell">
                                                {elemento.descripcionProducto}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap px-4 py-3 text-right font-semibold text-emerald-600">
                                                {formatearMonto(elemento.valorProducto)}
                                            </TableCell>
                                            <TableCell className="px-4 py-3">
                                                <div className="flex items-center justify-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => insertarNuevoDetalle(
                                                            id_cotizacion_paciente,
                                                            elemento.tituloProducto,
                                                            elemento.valorProducto
                                                        )}
                                                        className="inline-flex items-center justify-center gap-1 rounded-md border border-[#CCE4FF] bg-[#EBF4FF] px-2.5 py-1.5 text-xs font-semibold text-[#007AFF] transition hover:bg-[#E5F0FF] active:scale-[0.97]"
                                                        aria-label={`Agregar ${elemento.tituloProducto} a la cotización`}
                                                    >
                                                        <Plus className="h-3.5 w-3.5"/>
                                                        Agregar
                                                    </button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                                    </Table>
                                </div>
                            </div>
                        )}
                    </section>

                    <main className="min-w-0 overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-sm">
                        <div data-tour="detalle-cotizacion-detalle" className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                            <div className="flex items-center gap-3">
                                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#007AFF] text-white">
                                    <ClipboardList className="h-3.5 w-3.5"/>
                                </div>
                                <h2 className="text-sm font-semibold text-slate-800">Detalle de la cotización</h2>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] font-semibold text-slate-500">ID Cotización: {id_cotizacion_paciente}</span>
                                <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-[#EBF4FF] px-2 text-[11px] font-bold text-[#007AFF]">
                                    {detalleCotizacionArray.length}
                                </span>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <Table className="min-w-[940px] table-fixed text-sm">
                                <TableHeader>
                                    <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                                        <TableHead className="w-[30%] px-4 py-3 text-[12px] font-semibold text-slate-500">Producto o servicio</TableHead>
                                        <TableHead className="w-[15%] px-4 py-3 text-right text-[12px] font-semibold text-slate-500">Precio unitario</TableHead>
                                        <TableHead className="w-[32%] px-4 py-3 text-[12px] font-semibold text-slate-500">Observación</TableHead>
                                        <TableHead className="w-[8%] px-4 py-3 text-center text-[12px] font-semibold text-slate-500">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody className="divide-y divide-slate-100">
                                    {detalleCotizacionArray.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={5} className="py-12 text-center text-sm text-slate-400">
                                                La cotización está vacía. Agrega productos o servicios desde el listado.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                    {detalleCotizacionArray.map((elemento, index) => (
                                        <TableRow
                                            key={elemento.id_detalle}
                                            className="transition-colors duration-150 hover:bg-slate-50"
                                        >
                                            <TableCell className="px-4 py-2.5">
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                                                        elemento.producto_servicio_cotizado === "producto"
                                                            ? "bg-[#F2F2F7] text-[#C76A00]"
                                                            : "bg-sky-50 text-sky-600"
                                                    }`}>
                                                        {elemento.producto_servicio_cotizado === "producto"
                                                            ? <Package className="h-3.5 w-3.5"/>
                                                            : <Stethoscope className="h-3.5 w-3.5"/>}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-[13px] font-semibold text-slate-800">{elemento.producto_servicio_cotizado}</p>
                                                    </div>
                                                </div>
                                            </TableCell>



                                            <TableCell className="whitespace-nowrap px-4 py-2.5 text-right text-[13px] font-medium text-slate-500">
                                                {formatearMonto(elemento.valor_producto_cotizado)}
                                            </TableCell>

                                            <TableCell className="px-4 py-2.5">
                                                <input
                                                    type="text"
                                                    value={elemento.observacion_producto_cotizado ?? ""}
                                                    onChange={(evento) => actualizarObservacionElemento(
                                                        elemento.id_detalle, evento.target.value, id_cotizacion_paciente)}
                                                    placeholder="Agregar observación"
                                                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/10"
                                                />
                                            </TableCell>





                                            <TableCell className="px-4 py-2.5">
                                                <div className="flex items-center justify-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => guardarObservacionDetalle(
                                                            elemento.id_detalle,
                                                            elemento.observacion_producto_cotizado,
                                                            id_cotizacion_paciente
                                                        )}
                                                        className="mr-2 flex h-8 w-8 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 active:scale-[0.97]"
                                                        title="Guardar observación"
                                                        aria-label={`Guardar observación de ${elemento.producto_servicio_cotizado}`}
                                                    >
                                                        <Save className="h-3.5 w-3.5"/>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => eliminarDetalleEspecifico(
                                                            elemento.id_detalle,
                                                            id_cotizacion_paciente)}
                                                        className="flex h-8 w-8 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100 active:scale-[0.97]"
                                                        title="Quitar de la cotización"
                                                        aria-label={`Quitar ${elemento.producto_servicio_cotizado} de la cotización`}
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5"/>
                                                    </button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>

                        <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-4">
                            <div data-tour="detalle-cotizacion-abono" className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(280px,420px)_1fr] xl:items-end">
                                <div>
                                    <div className="mb-2 flex items-center gap-2">
                                        <WalletCards className="h-4 w-4 text-[#007AFF]"/>
                                        <div className="flex flex-wrap items-baseline gap-x-2">
                                            <p className="text-xs font-semibold text-slate-700">Abono del paciente</p>
                                            <p className="text-[10px] text-slate-400">Se descuenta del total.</p>
                                        </div>
                                    </div>
                                    <label className="flex h-9 overflow-hidden rounded-lg border border-slate-200 bg-white transition focus-within:border-[#007AFF] focus-within:ring-2 focus-within:ring-[#007AFF]/10">
                                        <span className="flex w-9 shrink-0 items-center justify-center border-r border-slate-200 text-xs font-bold text-slate-400">$</span>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                            max={totalCotizacion}
                                            value={abonoAplicado ?? ""}
                                            onChange={(evento) => cambiarAbonoPaciente(evento.target.value.replace(/\D/g, ""))}
                                            disabled={abonoAplicado === null}
                                            aria-label="Monto abonado por el paciente"
                                            className="min-w-0 flex-1 bg-transparent px-3 text-[13px] font-semibold text-slate-700 outline-none disabled:cursor-wait disabled:text-slate-400"
                                        />
                                    </label>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:divide-x sm:divide-slate-200">
                                    <div className="sm:px-4">
                                        <p className="text-[12px] font-semibold text-slate-400">Total tratamiento</p>
                                        <p className="mt-1 text-base font-semibold text-slate-700">{formatearMonto(totalCotizacion)}</p>
                                    </div>
                                    <div className="sm:px-4">
                                        <p className="text-[12px] font-semibold text-slate-400">Abono paciente</p>
                                        <p className="mt-1 text-base font-semibold text-emerald-600">
                                            {abonoAplicado === null
                                                ? "Cargando..."
                                                : `- ${formatearMonto(abonoAplicado)}`}
                                        </p>
                                    </div>
                                    <div className="sm:pl-4 sm:text-right">
                                        <p className="text-[12px] font-semibold text-slate-500">Saldo pendiente</p>
                                        <p className="mt-1 text-xl font-bold text-[#007AFF]">{formatearMonto(saldoPendiente)}</p>
                                    </div>
                                </div>

                            </div>
                            <div className="mt-5 grid grid-cols-1 gap-2 border-t border-slate-200 pt-4 sm:grid-cols-2 lg:flex lg:flex-wrap lg:justify-end">
                                <label className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm sm:col-span-2 lg:w-auto">
                                    <span className="text-[12px] font-medium text-slate-400">
                                        Fecha PDF
                                    </span>
                                    <input
                                        type="date"
                                        value={fechaEmisionPDF}
                                        onChange={(evento) => setFechaEmisionPDF(evento.target.value)}
                                        disabled={enviandoCotizacionCorreo}
                                        aria-label="Fecha de emisión del PDF"
                                        className="bg-transparent text-xs font-semibold text-slate-700 outline-none disabled:cursor-wait disabled:text-slate-400"
                                    />
                                </label>
                                {!FIRMA_HABILITADA && (<>
                                <button
                                    type="button"
                                    onClick={exportarPresupuestoPDF}
                                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#007AFF]/20 bg-white px-4 text-xs font-semibold text-[#007AFF] shadow-sm transition hover:border-[#007AFF]/30 hover:bg-[#007AFF]/[0.06] active:scale-[0.98] lg:w-auto"
                                >
                                    <FileDown className="h-4 w-4"/>
                                    Exportar PDF
                                </button>
                                <BotonEnviarCotizacionCorreo
                                    enviando={enviandoCotizacionCorreo}
                                    envioConfirmado={envioCotizacionCorreoConfirmado}
                                    onClick={() => enviarCotizacionCorreo(id_cotizacion_paciente, fechaEmisionPDF)}
                                />
                                </>)}
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        </div>
    );
}
