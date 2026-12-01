// ── Bloque de firma de los PDF ───────────────────────────────────────────────
// Todos los PDF de la plataforma cierran con la firma del profesional, y todos
// dibujaban su nombre con un doc.text() suelto, sin ancho maximo. Un nombre
// largo ("Maria de los Angeles Fernandez Undurraga") se sale del bloque: al
// estar alineado a la derecha crece hacia la izquierda y se monta sobre el
// resto del contenido; centrado se desborda por ambos lados.
//
// Este helper parte el nombre en las lineas que quepan y devuelve cuanto creció
// el bloque, para que quien lo llama corra hacia abajo lo que viene despues
// (RUT, especialidad, leyenda, empresa) y recalcule el salto de pagina.
//
// Para un nombre que ya cabia en una linea el resultado es identico al de
// antes: devuelve 0 y no mueve nada.

/**
 * Dibuja el nombre del profesional respetando un ancho maximo.
 *
 * @param {object} doc        instancia de jsPDF
 * @param {object} opciones
 * @param {string} opciones.nombre    nombre a imprimir
 * @param {number} opciones.x         punto de anclaje horizontal
 * @param {number} opciones.y         linea base de la primera linea
 * @param {number} opciones.anchoMax  ancho disponible, en las unidades del doc
 * @param {string} [opciones.align]   "right" | "center" | "left"
 * @param {number} [opciones.salto]   separacion entre lineas
 * @returns {number} milimetros extra que ocupo el nombre (0 si cupo en una)
 */
export function dibujarNombreFirma(doc, { nombre, x, y, anchoMax, align = "right", salto = 5 }) {
    const texto = String(nombre ?? "").trim() || "-";
    const lineas = doc.splitTextToSize(texto, anchoMax);

    lineas.forEach((linea, i) => {
        doc.text(linea, x, y + i * salto, { align });
    });

    return (lineas.length - 1) * salto;
}

/**
 * Cuanto va a crecer el bloque por un nombre largo, sin dibujar nada. Sirve
 * para decidir un salto de pagina ANTES de empezar a dibujar la firma.
 *
 * Usa las medidas de fuente activas en el doc, asi que hay que llamarlo con la
 * misma fuente y tamaño con los que despues se dibujara el nombre.
 */
export function altoExtraNombreFirma(doc, { nombre, anchoMax, salto = 5 }) {
    const texto = String(nombre ?? "").trim() || "-";
    return (doc.splitTextToSize(texto, anchoMax).length - 1) * salto;
}

// ── Qué lleva el pie ─────────────────────────────────────────────────────────
// En Destensa el pie NO imprime los datos del profesional: el profesional los
// pone a mano con su timbre. El pie queda como:
//
//     ____________________________
//     Timbre y firma profesional
//     Nombre del centro
//     Dirección · Teléfono
//
// Para volver a imprimir nombre, RUT, especialidad y registro SIS, dejar
// MOSTRAR_DATOS_PROFESIONAL en true (los documentos siguen enviándolos).
export const MOSTRAR_DATOS_PROFESIONAL = false;
export const LEYENDA_FIRMA = "Timbre y firma profesional";

/** "Dirección · Teléfono" del centro (fila de datos_empresa), o "" si no hay. */
export function contactoDelCentro(datosEmpresa) {
    return [datosEmpresa?.contactoDireccion, datosEmpresa?.contactoTelefono]
        .map((valor) => String(valor ?? "").trim())
        .filter(Boolean)
        .join(" · ");
}

// Con MOSTRAR_DATOS_PROFESIONAL en false se descartan los datos del profesional
// y toda leyenda no vacía pasa a ser LEYENDA_FIRMA (una leyenda "" se respeta:
// es el documento que ya rotula la raya por su cuenta).
function camposVisibles({ nombre, rut, especialidad, registroSis, leyenda }) {
    if (MOSTRAR_DATOS_PROFESIONAL) return { nombre: String(nombre ?? "").trim() || "-", rut, especialidad, registroSis, leyenda };
    return { nombre: "", rut: "", especialidad: "", registroSis: "", leyenda: leyenda ? LEYENDA_FIRMA : "" };
}

/**
 * Dibuja el pie de firma completo, en el orden unico que usan todos los
 * documentos de la plataforma:
 *
 *     Nombre del profesional
 *     RUT: 12.345.678-9
 *     Especialidad
 *     Reg. Superintendencia de Salud N° 438291   (si lo tiene)
 *     Firma y timbre profesional
 *     Nombre del centro
 *
 * Antes cada PDF lo armaba por su cuenta y habian quedado distintos entre si:
 * unos ponian la leyenda arriba del nombre, cuatro no mostraban la
 * especialidad y uno tampoco el centro. Con un solo dibujante, los siete
 * documentos quedan iguales y siguen iguales al cambiarlos.
 *
 * La ALINEACION si es de cada documento: los que comparten fila con la firma
 * del paciente van centrados en su columna, y los que cierran la pagina van
 * pegados al margen derecho.
 *
 * Las lineas vacias se omiten: un profesional sin RUT no deja un "RUT:" suelto.
 *
 * @returns {number} alto total ocupado, para calcular saltos de pagina
 */
export function dibujarBloqueFirma(doc, {
    x,
    y,
    anchoMax,
    align = "right",
    salto = 5,
    nombre,
    rut,
    especialidad,
    registroSis,
    leyenda = LEYENDA_FIRMA,
    empresa,
    contactoEmpresa,
    tamanoNombre = 9,
    tamanoDetalle = 8,
    tamanoLeyenda = 9,
    colorTexto = [71, 85, 105],
    colorEmpresa = [148, 163, 184],
}) {
    const visibles = camposVisibles({ nombre, rut, especialidad, registroSis, leyenda });
    let cursor = y;

    // Cada linea se dibuja por separado y en la posicion calculada. Pasarle el
    // arreglo completo a jsPDF seria mas corto, pero ahi el espaciado lo decide
    // el motor segun el tamaño de fuente, no el "salto" del bloque: los campos
    // de distinto tamaño quedarian con separaciones distintas y el cursor no
    // sabria cuanto bajo realmente.
    const escribir = (texto, tamano) => {
        doc.setFontSize(tamano);
        doc.splitTextToSize(String(texto), anchoMax).forEach((linea) => {
            doc.text(linea, x, cursor, { align });
            cursor += salto;
        });
    };

    doc.setFont("helvetica", "normal");
    doc.setTextColor(...colorTexto);

    if (visibles.nombre) escribir(visibles.nombre, tamanoNombre);
    if (visibles.rut) escribir(`RUT: ${String(visibles.rut).trim()}`, tamanoDetalle);
    if (visibles.especialidad) escribir(String(visibles.especialidad).trim(), tamanoDetalle);
    if (visibles.registroSis) escribir(`Reg. Superintendencia de Salud N° ${String(visibles.registroSis).trim()}`, tamanoDetalle);
    if (visibles.leyenda) escribir(visibles.leyenda, tamanoLeyenda);
    if (empresa || contactoEmpresa) doc.setTextColor(...colorEmpresa);
    if (empresa) escribir(String(empresa), tamanoDetalle);
    if (contactoEmpresa) escribir(String(contactoEmpresa), tamanoDetalle);

    // cursor quedo una posicion mas abajo de la ultima linea escrita.
    return Math.max(cursor - salto - y, 0);
}

/**
 * Alto que ocupara el bloque, sin dibujarlo. Para decidir saltos de pagina.
 *
 * Cuenta las lineas REALES de cada campo, no una por campo: una especialidad
 * larga ocupa dos renglones y hay que reservarlos, si no el bloque termina
 * pisando el pie de pagina.
 */
export function altoBloqueFirma(doc, {
    nombre,
    rut,
    especialidad,
    registroSis,
    leyenda = true,
    empresa,
    contactoEmpresa,
    anchoMax,
    salto = 5,
    tamanoNombre = 9,
    tamanoDetalle = 8,
    tamanoLeyenda = 9,
}) {
    // Cada campo se mide con el tamaño con el que se va a dibujar: un texto que
    // en 9pt ocupa tres lineas puede caber en dos a 8pt. Medir todo con la
    // misma fuente daba un alto equivocado.
    const tamanoPrevio = doc.getFontSize();
    const contar = (texto, tamano) => {
        if (!texto) return 0;
        doc.setFontSize(tamano);
        return doc.splitTextToSize(String(texto), anchoMax).length;
    };

    const visibles = camposVisibles({ nombre, rut, especialidad, registroSis, leyenda });
    const lineas =
        contar(visibles.nombre, tamanoNombre) +
        contar(visibles.rut ? `RUT: ${visibles.rut}` : "", tamanoDetalle) +
        contar(visibles.especialidad, tamanoDetalle) +
        contar(visibles.registroSis ? `Reg. Superintendencia de Salud N° ${visibles.registroSis}` : "", tamanoDetalle) +
        (visibles.leyenda ? 1 : 0) +
        contar(empresa, tamanoDetalle) +
        contar(contactoEmpresa, tamanoDetalle);

    doc.setFontSize(tamanoPrevio);
    return Math.max(lineas - 1, 0) * salto;
}
