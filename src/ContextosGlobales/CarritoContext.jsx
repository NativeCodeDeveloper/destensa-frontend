"use client";
import { createContext, useContext, useEffect, useState } from "react";

const CarritoContext = createContext(null);

export default function CarritoProvider({ children }) {

    // Siempre inicia vacío: servidor y cliente pintan lo mismo en la primera
    // pasada (sin hydration mismatch). El carrito guardado se recupera después
    // del montaje, en el efecto de carga.
    const [carrito, setCarrito] = useState([]);
    const [listo, setListo] = useState(false);

    // NICODEX: recupera el carrito guardado DESPUÉS del montaje (evita el
    // hydration mismatch del initializer) y valida la estructura: si el storage
    // contiene algo que no es un array, se ignora y el carrito arranca vacío.
    useEffect(() => {
        try {
            const saved = localStorage.getItem("carrito");
            if (!saved) return;
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) setCarrito(parsed);
        } catch (err) {
            console.error("Error al leer localStorage:", err);
        } finally {
            setListo(true);
        }
    }, []);

    // NICODEX: persiste el carrito en cada cambio, pero solo cuando la carga
    // inicial ya ocurrió: sin este guard, el primer render escribiría "[]"
    // sobre el carrito guardado antes de haberlo recuperado.
    useEffect(() => {
        if (!listo) return;
        try {
            localStorage.setItem("carrito", JSON.stringify(carrito));
        } catch (err) {
            console.error("Error al guardar en localStorage:", err);
        }
    }, [carrito, listo]);

    return (
        <CarritoContext.Provider value={[carrito, setCarrito]}>
            {children}
        </CarritoContext.Provider>
    );
}

export const useCarritoGlobal = () => {
    const context = useContext(CarritoContext);
    if (!context) {
        throw new Error("useCarritoGlobal debe usarse dentro de un <CarritoProvider>");
    }
    return context;
};
