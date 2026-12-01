/* Tarifas por box (agenda del dashboard).
 *
 * En Destensa cada box (fila de `profesionales`) pertenece a una categoría de
 * atención, y las tarifas se definen por categoría. Este módulo es la única
 * regla para saber qué categoría tiene un box y qué tarifas le corresponden:
 * la usan la grilla del calendario y la vista panorámica, así no se desalinean.
 *
 * Funciones puras: reciben las listas ya cargadas y no llaman a la API. */

const normalizarId = (valor) => (valor === null || valor === undefined ? "" : String(valor));

/** { id, nombre } de la categoría del box, o null si no la tiene (datos antiguos). */
export function categoriaDeBox(boxes, idBox) {
  const id = normalizarId(idBox);
  if (!id) return null;
  const box = (boxes ?? []).find((b) => normalizarId(b.id_profesional) === id);
  if (!box?.idCategoriaAtencion) return null;
  return {
    id: normalizarId(box.idCategoriaAtencion),
    nombre: String(box.categoriaProfesional ?? "").trim(),
  };
}

/** Tarifas activas de la categoría del box; [] si el box no tiene categoría. */
export function tarifasDeBox(tarifas, boxes, idBox) {
  const categoria = categoriaDeBox(boxes, idBox);
  if (!categoria) return [];
  return (tarifas ?? []).filter((tarifa) => normalizarId(tarifa.idCategoriaAtencion) === categoria.id);
}

/**
 * Una cita solo puede pasar a un box de su misma categoría. Si el box de origen
 * no tiene categoría (datos antiguos) no se restringe. Devuelve null si el
 * cambio es válido, o el nombre de la categoría exigida si no lo es.
 */
export function categoriaExigidaParaMover(boxes, idBoxOrigen, idBoxDestino) {
  const origen = categoriaDeBox(boxes, idBoxOrigen);
  if (!origen) return null;
  const destino = categoriaDeBox(boxes, idBoxDestino);
  return destino?.id === origen.id ? null : (origen.nombre || "la misma categoría");
}
