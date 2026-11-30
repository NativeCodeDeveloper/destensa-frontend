'use client'
// ABM de tarifas por categoria de atencion (modelo nuevo: la tarifa no pertenece
// a un profesional; se vincula a una categoria que a su vez une con las agendas).
import { fetchConCarga as fetch } from "@/lib/fetchConCarga";
import React, { useEffect, useState } from 'react';
import { InputNumberDinamic } from "@/Componentes/InputNumberDinamic";
import { ButtonDinamic } from "@/Componentes/ButtonDinamic";
import { SelectDinamic } from "@/Componentes/SelectDinamic";
import TutorialGuiadoTarifa from "@/Componentes/TutorialGuiadoTarifa";
import ToasterClient from "@/Componentes/ToasterClient";
import toast from 'react-hot-toast';
import { useTour } from "@/ContextosGlobales/TourContext";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"

export default function TarifaServicio() {
    const { actualizarCantidadTarifas, continuarTourTrasGuardarTarifa } = useTour();
    const [listaServiciosProfesionales, setListaServiciosProfesionales] = useState([]);
    const [listaTarifasProfesionales, setListaTarifasProfesionales] = useState([]);
    const [nombreServicio, setNombreServicio] = useState('');


    const [id_tarifaProfesional, setId_tarifaProfesional] = useState("");
    const [servicio_id, setservicio_id] = useState("");
    const [precioConsulta, setPrecioConsulta] = useState('');
    const [duracionServicio, setDuracionServicio] = useState('');

    const API = process.env.NEXT_PUBLIC_API_URL;


    // NICODEX: trae todas las tarifas activas (con nombre de su categoria de atencion y
    // servicio) y llena la tabla "Tarifas registradas". Tambien informa al tour la cantidad.
    async function seleccionarTodasTarifasProfesionales() {
        actualizarCantidadTarifas(null);
        try {
            const res = await fetch(`${API}/tarifasProfesional/seleccionarTodasTarifasConNombres`, {
                method: 'GET',
                headers: {Accept: 'application/json'},
                mode: 'cors'
            })

            if (!res.ok) {
                return toast.error('Error al cargar los Tarifas y Servicios Profesionales, por favor intente nuevamente.');
            }else{

                const respustaBackend = await res.json();
                if(Array.isArray(respustaBackend)){
                    setListaTarifasProfesionales(respustaBackend);
                    actualizarCantidadTarifas(respustaBackend.length);

                }else{
                    return toast.error('Error al cargar los Tarifas y Servicios Profesionales, por favor intente nuevamente .');
                }
            }
        }catch (error) {

            return toast.error('Error al cargar los tarifas por favor intente nuevamente.');
        }
    }
    useEffect(() => {
        seleccionarTodasTarifasProfesionales();
        return () => actualizarCantidadTarifas(null);
    }, []);


    // NICODEX: pide la tarifa por id y rellena el formulario para editarla
    // (categoria de atencion, servicio, precio y duracion). La dispara el boton "Seleccionar".
    async function seleccionarTarifaProfesional(id_tarifaProfesional) {
        try {
            if(id_tarifaProfesional === null || id_tarifaProfesional === undefined || id_tarifaProfesional === ''){
                return toast.error('Por favor seleccione una tarifa para continuar con la edición.');
            }

            const res = await fetch(`${API}/tarifasProfesional/seleccionarTarifaProfesional`, {
                method: 'POST',
                headers: {Accept: 'application/json',
                    'Content-Type': 'application/json'},
                body: JSON.stringify({id_tarifaProfesional}),
                mode: 'cors'
            })

            if (!res.ok) {
                return toast.error('Error al seleccionar la tarifa deseada, por favor intente nuevamente.');

            }else{

                const respustaBackend = await res.json();

                if(Array.isArray(respustaBackend) && respustaBackend.length > 0){
                    setservicio_id(respustaBackend[0].servicio_id);
                    setIdCategoriaAtencion(String(respustaBackend[0].idCategoriaAtencion ?? ""));
                    setPrecioConsulta(respustaBackend[0].precio);
                    setDuracionServicio(respustaBackend[0].duracion_min);
                    setId_tarifaProfesional(respustaBackend[0].id_tarifaProfesional);
                    return toast.success('Tarifa seleccionada para edición.');

                }else{
                    return toast.error('Error al seleccionar la tarifa seleccionada, por favor intente nuevamente.');
                }
            }

        }catch (error) {

            return toast.error('Error al seleccionar la tarifa seleccionada, por favor intente nuevamente.');
        }
    }




    // NICODEX: valida el formulario y guarda una tarifa nueva. Al guardar limpia el
    // formulario, refresca la tabla y retoma el tutorial guiado si estaba pausado.
    async function insertarTarifaProfesional(id,servicio_id,precio,duracion_min) {
        try {
            if(id === null || id === '' || id === undefined){
                return toast.error('Debe seleccionar una categoria de atención.');
            }
            if(!servicio_id || !precio || !duracion_min){
                return toast.error('Complete todos los campos: Categoria, Servicio, Precio y Duración.');
            }

            const idCategoriaAtencion = Number(id);
            const res = await fetch(`${API}/tarifasProfesional/insertarTarifaProfesional`, {
                method: 'POST',
                headers: {Accept: 'application/json',
                    'Content-Type': 'application/json'},
                body: JSON.stringify({idCategoriaAtencion,servicio_id,precio,duracion_min}),
                mode: 'cors'
            })

            if (!res.ok) {
                return toast.error('No se pudo guardar la tarifa. Intente nuevamente.');
            }else{
                const respustaBackend = await res.json();

                if(respustaBackend.message === true){
                    setNombreServicio('');
                    setPrecioConsulta('');
                    setDuracionServicio('');
                    setIdCategoriaAtencion('');
                    setservicio_id('');
                    setId_tarifaProfesional('');
                    await seleccionarTodasTarifasProfesionales();
                    continuarTourTrasGuardarTarifa();

                    return toast.success('Tarifa guardada correctamente.');

                }else{
                    return toast.error('No se pudo guardar la tarifa. Intente nuevamente.');
                }
            }
        }catch (error) {
            return toast.error('Error de conexión al guardar la tarifa. Intente nuevamente.');
        }
    }



    // NICODEX: trae el catalogo de servicios disponibles para el selector "Seleccionar Servicio".
    async function seleccionarTodosServiciosProfesionales() {
        try {
            const res = await fetch(`${API}/serviciosProfesionales/seleccionarTodosServiciosProfesionales`, {
                method: 'GET',
                headers: {Accept: 'application/json'},
                mode: 'cors'
            })

            if (!res.ok) {
                return toast.error('Error al cargar los Servicios Profesionales, por favor intente nuevamente.');
            }else{

                const respustaBackend = await res.json();
                if(respustaBackend){
                    setListaServiciosProfesionales(respustaBackend);

                }else{
                    return toast.error('Error al cargar los Servicios Profesionales, por favor intente nuevamente .');
                }
            }
        }catch (error) {

            return toast.error('Error al cargar los Servicios Profesionales, por favor intente nuevamente.');
        }
    }

    useEffect(() => {
        seleccionarTodosServiciosProfesionales();
    }, []);



    const[idCategoriaAtencion, setIdCategoriaAtencion] = useState("");
    const [categorias, setCategorias] = useState([]);
    // NICODEX: trae las categorias de atencion activas para el selector de categoria.
    async function obtenerCategoriasAtencion() {
        try {
            const res = await fetch(`${API}/categoriasAtencion/seleccionarTodos`, {
                method: 'GET',
                headers: {Accept: 'application/json'},
                mode: 'cors'
            })

            if (!res.ok) {
                return toast.error('Error al cargar las categorias de las atenciones');

            }else{
                const respuesta = await res.json();

                if(respuesta.success){
                    setCategorias(respuesta.data);

                }else{
                    return toast.error('Error al cargar las categorias de atencion, por favor intente nuevamente.');
                }
            }
        }catch (error) {
            return toast.error('Desconexion con el servidor');
        }
    }

    useEffect(() => {
        obtenerCategoriasAtencion();
    }, []);


    // NICODEX: valida el formulario y actualiza la tarifa seleccionada. Al terminar
    // limpia el formulario y refresca la tabla.
    async function actualizarTarifaProfesional(idCategoriaAtencion,servicio_id,precio,duracion_min,id_tarifaProfesional) {
        try {

            if(idCategoriaAtencion === null || idCategoriaAtencion === undefined || idCategoriaAtencion === ''){
                return toast.error('Seleccione una categoría de atención.');
            }

            if(servicio_id === null || servicio_id === undefined || servicio_id === ''){
                return toast.error('Seleccione un servicio.');
            }
            if(precio === null || precio === undefined || precio === 0){
                return toast.error('Ingrese un precio.');
            }
            if(duracion_min === null || duracion_min === undefined || duracion_min === 0){
                return toast.error('Ingrese una duración.');
            }
            if( id_tarifaProfesional=== null || id_tarifaProfesional === undefined || id_tarifaProfesional === 0){
                return toast.error('Seleccione una tarifa.');
            }

            const res = await fetch(`${API}/tarifasProfesional/actualizarTarifaProfesional`, {
                method: 'POST',
                headers: {Accept: 'application/json',
                    'Content-Type': 'application/json'},
                body: JSON.stringify({idCategoriaAtencion,servicio_id,precio,duracion_min,id_tarifaProfesional}),
                mode: 'cors'
            })

            if (!res.ok) {
                return toast.error('No se pudo actualizar la tarifa. Intente nuevamente.');

            }else{
                const respustaBackend = await res.json();

                if(respustaBackend.message === true){
                    setNombreServicio('');
                    setIdCategoriaAtencion('');
                    setPrecioConsulta('');
                    setDuracionServicio('');
                    setservicio_id('');
                    setId_tarifaProfesional('');
                    await seleccionarTodasTarifasProfesionales();
                    return toast.success('Tarifa actualizada correctamente.');

                }else{
                    return toast.error('No se pudo actualizar la tarifa. Intente nuevamente.');
                }
            }
        }catch (error) {
            return toast.error('Error de conexión al actualizar la tarifa. Intente nuevamente.');
        }
    }

    // NICODEX: elimina logicamente la tarifa seleccionada (queda con estado 0 en la base,
    // no se borra la fila). Al terminar limpia el formulario y refresca la tabla.
    async function eliminarTarifaProfesional(id_tarifaProfesional) {
        try {
            if(!id_tarifaProfesional){
                return toast.error('Debe seleccionar una tarifa para eliminarla.');
            }

            const res = await fetch(`${API}/tarifasProfesional/eliminarTarifaProfesional`, {
                method: 'POST',
                headers: {Accept: 'application/json',
                    'Content-Type': 'application/json'},
                body: JSON.stringify({id_tarifaProfesional}),
                mode: 'cors'
            })

            if (!res.ok) {
                return toast.error('No se pudo eliminar la tarifa. Intente nuevamente.');

            }else{
                const respustaBackend = await res.json();

                if(respustaBackend.message === true){
                    setNombreServicio('');
                    setPrecioConsulta('');
                    setDuracionServicio('');
                    setIdCategoriaAtencion('');
                    setservicio_id('');
                    setId_tarifaProfesional('');
                    await seleccionarTodasTarifasProfesionales();
                    return toast.success('Tarifa eliminada correctamente.');

                }else{
                    return toast.error('No se pudo eliminar la tarifa. Intente nuevamente.');
                }
            }
        }catch (error) {
            return toast.error('Error de conexión al eliminar la tarifa. Intente nuevamente.');
        }
    }


    return (
        <div className="min-h-screen bg-[#FAFAFB]">
            <ToasterClient />
            <div className="mx-auto w-full max-w-6xl px-6 py-10">

                {/* Header */}
                <div className="mb-8 rounded-[32px] border border-slate-200 bg-white/90 p-6 shadow-sm">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-col gap-1">
                            <h1 className="text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                                Cobro por Consulta o Servicio
                            </h1>
                            <p className="text-sm text-slate-500">
                                Consultas y valores por cada atención
                            </p>
                        </div>
                        <TutorialGuiadoTarifa
                            ariaLabel="Iniciar el tutorial guiado de tarifas de servicios agendables"
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-semibold text-slate-600 shadow-sm transition-all hover:border-[#E5F0FF] hover:bg-[#EBF4FF] hover:text-[#007AFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2 sm:self-auto"
                            claseIcono="flex size-4 shrink-0 items-center justify-center text-[#007AFF]"
                        />
                    </div>
                </div>

                {/* Selectores */}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <div className="rounded-[32px] border border-slate-200 bg-white p-6 shadow-sm" data-tour="tarifa-select-profesional">
                        <div className="space-y-1 mb-5">
                            <h2 className="text-base font-semibold text-slate-900">Seleccione el tipo de Categoria de Atencion</h2>
                            <p className="text-sm text-slate-500">Seleccione la categoria del servicio al cual corresponden las agendas.</p>
                        </div>
                        <div className="flex flex-col gap-3">
                            <SelectDinamic
                                value={idCategoriaAtencion}
                                onChange={(e) => setIdCategoriaAtencion(e.target.value)}
                                className="rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/[0.06]"
                                options={categorias.map(categoria => ({
                                    value: categoria.idCategoriaAtencion,
                                    label: categoria.descripcionCategoria
                                }))}
                                placeholder="Selecciona una categoría"
                            />
                        </div>
                    </div>

                    <div className="rounded-[32px] border border-slate-200 bg-white p-6 shadow-sm" data-tour="tarifa-select-servicio">
                        <div className="space-y-1 mb-5">
                            <h2 className="text-base font-semibold text-slate-900">Seleccionar Servicio</h2>
                            <p className="text-sm text-slate-500">Seleccione un servicio para asignar tarifa.</p>
                        </div>
                        <div className="flex flex-col gap-3">
                            <SelectDinamic
                                value={servicio_id}
                                onChange={(e) => {
                                    const id = e.target.value;
                                    setservicio_id(id);
                                    const serv = listaServiciosProfesionales.find(s => String(s.id_servicioProfesional) === String(id));
                                    setNombreServicio(serv?.nombreServicio || '');
                                }}
                                className="rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/[0.06]"
                                options={listaServiciosProfesionales.map(servicio => ({
                                    value: servicio.id_servicioProfesional,
                                    label: servicio.nombreServicio
                                }))}
                                placeholder="Selecciona un servicio"
                            />
                        </div>
                    </div>
                </div>

                {/* Form */}
                <div className="mt-6 rounded-[32px] border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-col gap-6">

                        <div className="space-y-1">
                            <h2 className="text-base font-semibold text-slate-900">
                                Ingreso y edición
                                <span className="ml-2 text-slate-400">(Tarifa)</span>
                            </h2>
                            <p className="text-sm text-slate-500">
                                Complete los campos para registrar o actualizar una tarifa.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:grid-cols-2">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-slate-700">Categoría:</span>
                                <span className="text-sm text-slate-900">
                                    {categorias.find(categoria => String(categoria.idCategoriaAtencion) === String(idCategoriaAtencion))?.descripcionCategoria || "No se ha seleccionado ninguna categoría"}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-slate-700">Servicio:</span>
                                <span className="text-sm text-slate-900">
                                    {nombreServicio || "No se ha seleccionado ningún servicio"}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2" data-tour="tarifa-precio-duracion">
                            <div className="space-y-1.5">
                                <label className="text-sm font-medium text-slate-700">Precio de la consulta</label>
                                <InputNumberDinamic
                                    value={precioConsulta}
                                    onChange={(e) => setPrecioConsulta(e.target.value)}
                                    placeholder="Ej: 70000"
                                    className="w-full rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/[0.06]"
                                />
                                <p className="text-xs text-slate-400">Solo se permiten valores numéricos.</p>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-sm font-medium text-slate-700">Duración del servicio (minutos)</label>
                                <InputNumberDinamic
                                    value={duracionServicio}
                                    onChange={(e) => setDuracionServicio(e.target.value)}
                                    placeholder="Ej: 50"
                                    className="w-full rounded-xl border-slate-200 focus:border-[#007AFF] focus:ring-[#007AFF]/[0.06]"
                                />
                                <p className="text-xs text-slate-400">Solo se permiten valores numéricos.</p>
                            </div>
                        </div>

                        <div className="flex flex-col gap-3 border-t border-slate-100 pt-6 sm:flex-row" data-tour="tarifa-guardar">
                            <ButtonDinamic
                                onClick={() => insertarTarifaProfesional(idCategoriaAtencion, servicio_id, precioConsulta, duracionServicio)}
                                className="rounded-xl bg-[#007AFF] text-white shadow-sm hover:bg-[#007AFF] transition-colors"
                            >
                                Guardar Tarifa
                            </ButtonDinamic>

                            <ButtonDinamic
                                onClick={() =>  actualizarTarifaProfesional(idCategoriaAtencion,servicio_id,precioConsulta,duracionServicio,id_tarifaProfesional)}
                                className="rounded-xl bg-[#007AFF] text-white shadow-sm hover:bg-[#007AFF] transition-colors"
                            >
                                Actualizar Tarifa
                            </ButtonDinamic>

                            <ButtonDinamic
                                onClick={() => eliminarTarifaProfesional(id_tarifaProfesional)}
                                className="bg-[#FF3B30] hover:bg-[#FF3B30]"
                            >
                                Eliminar Tarifa
                            </ButtonDinamic>
                        </div>
                    </div>
                </div>



                <div data-tour="tarifa-listado" className="mt-8 rounded-[32px] border border-slate-200 bg-white shadow-sm overflow-hidden">
                    <div className="space-y-1 mb-0 p-6 pb-5 border-b border-slate-100">
                        <h2 className="text-base font-semibold text-slate-900">Tarifas registradas</h2>
                        <p className="text-sm text-slate-500">Lista de valores por categoría de atención.</p>
                    </div>
                    <div className="overflow-x-auto">
                    <Table className="min-w-[600px]">
                        <TableHeader>
                            <TableRow className="bg-slate-50 hover:bg-slate-50">
                                <TableHead className="text-[12px] font-bold text-slate-400">Categoria de Atencion</TableHead>
                                <TableHead className="text-[12px] font-bold text-slate-400">Servicio</TableHead>
                                <TableHead className="text-[12px] font-bold text-slate-400">Duración</TableHead>
                                <TableHead className="text-[12px] font-bold text-slate-400 text-right">Valor</TableHead>
                                <TableHead className="text-[12px] font-bold text-slate-400 text-center">Acción</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {listaTarifasProfesionales.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center text-sm text-slate-400 py-8">
                                        No hay tarifas registradas.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                listaTarifasProfesionales.map((tarifa, index) => (
                                    <TableRow key={tarifa.id_tarifaProfesional || index} className="hover:bg-slate-50/50 transition-colors">
                                        <TableCell className="font-medium text-slate-900">{tarifa.descripcionCategoria}</TableCell>
                                        <TableCell className="text-slate-600">{tarifa.nombreServicio}</TableCell>
                                        <TableCell className="text-slate-600">{tarifa.duracion_min} min</TableCell>
                                        <TableCell className="text-right font-semibold text-slate-900">${tarifa.precio}</TableCell>
                                        <TableCell className="text-center">
                                            <ButtonDinamic
                                                onClick={() =>seleccionarTarifaProfesional(tarifa.id_tarifaProfesional)}
                                                className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-200"
                                            >
                                                Seleccionar
                                            </ButtonDinamic>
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
    );
}
