"use client"

import {useEffect, useState} from "react";
import { fetchConCarga as fetch } from "@/lib/fetchConCarga";
import ToasterClient from "@/Componentes/ToasterClient";
import { toast } from "react-hot-toast";

export default function CategoriaAtenciones() {

    const API = process.env.NEXT_PUBLIC_API_URL;
    const [categorias, setCategorias] = useState([]);
    const [nombreCategoria, setNombreCategoria] = useState("");
    const [categoriaEnEdicion, setCategoriaEnEdicion] = useState(null);
    const [isPopupAbierto, setIsPopupAbierto] = useState(false);
    // Categoría esperando la confirmación del popup "¿está seguro?" de eliminar.
    const [categoriaAEliminar, setCategoriaAEliminar] = useState(null);
    const [eliminandoCategoria, setEliminandoCategoria] = useState(false);

    // NICODEX: trae las categorias de atencion activas (GET /categoriasAtencion/seleccionarTodos)
    // y llena la lista. Se vuelve a llamar despues de cada guardado o eliminacion.
    async function obtenerCategorias(){
        try {
            const res = await fetch(`${API}/categoriasAtencion/seleccionarTodos`,{
                method: "GET",
                headers: {
                    Accept: "application/json",
                }
            });

            if (!res.ok) {
                return toast.error("Error al obtener las categorías");

            } else {

                const respuestaBackend = await res.json();
                // Sin categorías el backend responde success:false con data null:
                // es una lista vacía válida, no un error. Si no se limpiaba el
                // estado, la última categoría eliminada seguía pintada hasta
                // refrescar la página.
                setCategorias(respuestaBackend.success ? (respuestaBackend.data ?? []) : []);
            }
        }catch (error) {
            console.error("Error al obtener las categorias:", error);
            return toast.error("Error de servidor");
        }
    }
    useEffect(() => {
        obtenerCategorias();
    }, []);


    function abrirPopup(categoria = null) {
        setCategoriaEnEdicion(categoria);
        setNombreCategoria(categoria ? categoria.descripcionCategoria : "");
        setIsPopupAbierto(true);
    }

    function cerrarPopup() {
        setIsPopupAbierto(false);
    }

    // NICODEX: guarda una categoria de atencion nueva (POST /categoriasAtencion/insertar).
    // Al guardar cierra el popup y refresca la lista desde la base.
    async function insertarCategoria(descripcionCategoria) {
        try {
            const res = await fetch(`${API}/categoriasAtencion/insertar`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ descripcionCategoria }),
            });

            if (!res.ok) {
                return toast.error("Error al registrar la categoría de atención");
            }

            const respuestaBackend = await res.json();
            if (respuestaBackend.success) {
                toast.success("Categoría de atención registrada correctamente");
                setNombreCategoria("");
                setIsPopupAbierto(false);
                await obtenerCategorias();
            } else {
                return toast.error("Error al registrar la categoría de atención");
            }
        } catch (error) {
            console.error("Error al registrar la categoria:", error);
            return toast.error("Error de servidor");
        }
    }

    // NICODEX: actualiza el nombre de una categoria existente (POST /categoriasAtencion/actualizar).
    // Al guardar cierra el popup y refresca la lista desde la base.
    async function actualizarCategoria(idCategoriaAtencion, descripcionCategoria) {
        try {
            const res = await fetch(`${API}/categoriasAtencion/actualizar`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ idCategoriaAtencion, descripcionCategoria }),
            });

            if (!res.ok) {
                return toast.error("Error al actualizar la categoría de atención");
            }

            const respuestaBackend = await res.json();
            if (respuestaBackend.success) {
                toast.success("Categoría de atención actualizada correctamente");
                setCategoriaEnEdicion(null);
                setNombreCategoria("");
                setIsPopupAbierto(false);
                await obtenerCategorias();
            } else {
                return toast.error("Error al actualizar la categoría de atención");
            }
        } catch (error) {
            console.error("Error al actualizar la categoria:", error);
            return toast.error("Error de servidor");
        }
    }

    // NICODEX: decide entre guardar y actualizar segun si se esta editando.
    async function enviarCategoria(event) {
        event.preventDefault();
        const descripcionCategoria = nombreCategoria.trim();

        if (!descripcionCategoria) {
            return toast.error("Debe escribir el nombre de la categoría. No es posible registrar categorías en blanco.");
        }

        if (categoriaEnEdicion) {
            await actualizarCategoria(categoriaEnEdicion.idCategoriaAtencion, descripcionCategoria);
        } else {
            await insertarCategoria(descripcionCategoria);
        }
    }

    // NICODEX: elimina logicamente una categoria (POST /categoriasAtencion/eliminar,
    // queda con estado 0) y refresca la lista desde la base. Solo corre despues de
    // que el popup de confirmacion aprueba la eliminacion.
    async function eliminarCategoria(categoria){
        const idCategoriaAtencion = categoria?.idCategoriaAtencion;
        try {

            if(idCategoriaAtencion === null || idCategoriaAtencion === undefined || idCategoriaAtencion === 0){
                return toast.error("No se puede eliminar la categoría de atención. Debe seleccionar una categoría de atención");
            }

            setEliminandoCategoria(true);

            const res = await fetch(`${API}/categoriasAtencion/eliminar`,{
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({idCategoriaAtencion}),
            })

            if(!res.ok){
                return toast.error("Error al eliminar la categoría de atención");
            }

            const respuestaBackend = await res.json();
            if(respuestaBackend.success){
                toast.success("Categoría de atención eliminada correctamente");
                setCategoriaAEliminar(null);
                await obtenerCategorias();
            }else{
                return toast.error("Error al eliminar la categoría de atención");
            }
        }catch (e) {
            console.error("Error al eliminar la categoria:", e);
            return toast.error("Error al eliminar la categoría de atención");
        }finally {
            setEliminandoCategoria(false);
        }
    }

    return (
        <div className="min-h-screen bg-[#FAFAFB]">
            <ToasterClient />

            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">
                {/* Header */}
                <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                            Gestión de Categorías de Atención
                        </h1>
                        <p className="mt-1 text-[13px] text-slate-500">
                            Crea y administra las categorías de atención de tus profesionales.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => abrirPopup()}
                        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#007AFF] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#0066FF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/30 active:scale-[0.98]"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                        Nueva Categoría
                    </button>
                </div>

                <div className="space-y-6">
                    {/* Lista de categorias de atencion */}
                    <div className="rounded-[32px] border border-slate-200 bg-white shadow-sm overflow-hidden">
                        <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" className="size-4 text-[#007AFF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
                                </svg>
                                <h2 className="text-sm font-semibold text-slate-700">Lista de Categorías de Atención</h2>
                            </div>
                            <span className="inline-flex items-center justify-center h-6 min-w-[24px] px-2 rounded-full text-xs font-bold bg-[#EBF4FF] text-[#007AFF]">
                                {categorias.length}
                            </span>
                        </div>

                        <div className="p-5 md:p-6">
                            {categorias.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="size-8 text-slate-300 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                                    </svg>
                                    <p className="text-sm text-slate-500">No hay categorías de atención registradas todavía.</p>
                                    <p className="text-xs text-slate-400 mt-1">Crea una nueva categoría usando el botón superior.</p>
                                </div>
                            ) : (
                                <div className="space-y-2 max-h-[32rem] overflow-y-auto pr-1">
                                    {categorias.map((categoria) => (
                                        <div
                                            key={categoria.idCategoriaAtencion}
                                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 transition-all duration-150 hover:border-slate-300 hover:shadow-sm"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#EBF4FF] text-[#007AFF]">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
                                                    </svg>
                                                </span>
                                                <h3 className="text-sm font-medium text-slate-800 truncate">{categoria.descripcionCategoria}</h3>
                                            </div>
                                            <div className="flex gap-2 flex-shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => abrirPopup(categoria)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCE4FF] bg-[#EBF4FF] px-3 py-1.5 text-xs font-semibold text-[#007AFF] hover:bg-[#E5F0FF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/10 active:scale-[0.98] transition disabled:opacity-60 disabled:cursor-not-allowed"
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                                                    </svg>
                                                    Editar
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setCategoriaAEliminar(categoria)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-200 active:scale-[0.98] transition disabled:opacity-60 disabled:cursor-not-allowed"
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                                                    </svg>
                                                    Eliminar
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Popup: formulario de categoria de atencion */}
            {isPopupAbierto && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm" onClick={cerrarPopup} />
                    <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                        {/* Header */}
                        <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-violet-50 flex items-center justify-center text-[#6E56CF]">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3.75h-1.5v17.5h9v-17.5h-1.5M6.75 3.75a2.25 2.25 0 00-2.25 2.25v14.5a2.25 2.25 0 002.25 2.25h9a2.25 2.25 0 002.25-2.25v-14.5a2.25 2.25 0 00-2.25-2.25h-1.5" />
                                </svg>
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-slate-800">{categoriaEnEdicion ? "Editar Categoría de Atención" : "Nueva Categoría de Atención"}</h3>
                                <p className="text-[11px] text-slate-400 font-medium">{categoriaEnEdicion ? "Actualiza el nombre de la categoría" : "Ingresa el nombre de la categoría"}</p>
                            </div>
                        </div>

                        {/* Formulario */}
                        <form onSubmit={enviarCategoria}>
                            <div className="space-y-4 p-6">
                                <div className="space-y-1.5">
                                    <label htmlFor="descripcionCategoria" className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                                        Nombre de la categoría
                                    </label>
                                    <input
                                        id="descripcionCategoria"
                                        name="descripcionCategoria"
                                        type="text"
                                        value={nombreCategoria}
                                        onChange={(event) => setNombreCategoria(event.target.value)}
                                        placeholder="Ej: Odontología, Psicología..."
                                        autoFocus
                                        className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-[13px] text-slate-700 shadow-sm outline-none focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/10 placeholder:text-slate-400 transition"
                                    />
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
                                <button
                                    type="button"
                                    onClick={cerrarPopup}
                                    className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition-all duration-150 hover:bg-slate-50 active:scale-[0.98]"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="rounded-2xl bg-[#007AFF] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#0066FF] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
                                >
                                    {categoriaEnEdicion ? "Actualizar" : "Ingresar Categoría"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Popup: confirmación de eliminación de categoría de atención */}
            {categoriaAEliminar && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm" onClick={() => !eliminandoCategoria && setCategoriaAEliminar(null)} />
                    <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                        {/* Header */}
                        <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-red-50 flex items-center justify-center text-red-600">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                                </svg>
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-slate-800">Eliminar categoría de atención</h3>
                                <p className="text-[11px] text-slate-400 font-medium">Esta acción no se puede deshacer desde el panel</p>
                            </div>
                        </div>

                        {/* Mensaje de confirmación */}
                        <div className="px-6 py-5 space-y-3">
                            <p className="text-sm font-semibold text-slate-800 leading-relaxed">
                                ¿Está seguro de que desea eliminar la categoría de atención <span className="text-red-600">«{categoriaAEliminar.descripcionCategoria}»</span>?
                            </p>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Si la elimina, ningún servicio ni agenda relacionada a esta categoría se verá reflejada en el sistema.
                                La categoría es el eje central del sistema de agendamiento.
                            </p>
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
                            <button
                                type="button"
                                onClick={() => setCategoriaAEliminar(null)}
                                disabled={eliminandoCategoria}
                                className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition-all duration-150 hover:bg-slate-50 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => eliminarCategoria(categoriaAEliminar)}
                                disabled={eliminandoCategoria}
                                className="rounded-2xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-red-700 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                                {eliminandoCategoria ? "Eliminando..." : "Eliminar"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
);
}
