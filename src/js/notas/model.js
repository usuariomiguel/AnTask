// @ts-check
// ═══════════════════════════════════════════════════════════════
// Notas — modelo de datos (sin interfaz).
//
// Las notas viajan en su PROPIO documento de Firestore
// (users/{uid}/workspace/notas), no en workspace/data con las tareas:
// son texto largo y, si llenaran el tope de 1 MB de ese documento, también
// dejarían de sincronizarse las tareas.
//
// Se sincronizan UNIENDO por id, como el registro de actividad: de cada
// nota gana la versión con `updatedAt` más reciente, y nunca se tira una
// nota que solo tiene un dispositivo. Borrar no quita la nota de la lista:
// la marca `deleted` (una «lápida») con su fecha, para que el borrado
// también gane en los demás dispositivos. Las lápidas se purgan a los
// LAPIDA_DIAS días.
//
// Compatibilidad hacia delante: sanitizeNota CONSERVA los campos que no
// conoce. Así, cuando una versión nueva añada uno, una versión vieja que
// reciba la nota y la vuelva a guardar no se lo come.
// ═══════════════════════════════════════════════════════════════

/** @typedef {import("../state/types.js").Nota} Nota */

/** Tope del texto de una nota (caracteres): ~3.000 palabras. */
export const NOTA_MAX_CUERPO = 20000;
export const NOTA_MAX_TITULO = 120;
/** Días que se guarda una nota borrada antes de olvidarla del todo. */
export const LAPIDA_DIAS = 60;

/** @param {unknown} v @returns {v is string} */
function esTexto(v) { return typeof v === "string"; }

/** ISO válido o null. @param {unknown} v */
function fechaISO(v) {
  if (!esTexto(v)) return null;
  const t = Date.parse(v);
  return isNaN(t) ? null : new Date(t).toISOString();
}

/**
 * Valida una nota. Devuelve null si no se puede salvar (sin id).
 * Conserva los campos desconocidos (ver cabecera).
 * @param {any} n
 * @returns {Nota|null}
 */
export function sanitizeNota(n) {
  if (!n || typeof n !== "object" || !esTexto(n.id) || !n.id) return null;
  const ahora = new Date().toISOString();
  const creada = fechaISO(n.createdAt) || fechaISO(n.updatedAt) || ahora;
  /** @type {Nota} */
  const limpia = Object.assign({}, n, {
    id:        n.id,
    title:     esTexto(n.title) ? n.title.slice(0, NOTA_MAX_TITULO) : "",
    body:      esTexto(n.body) ? n.body.slice(0, NOTA_MAX_CUERPO) : "",
    listId:    esTexto(n.listId) && n.listId ? n.listId : null,
    pinned:    n.pinned === true,
    archived:  n.archived === true,
    createdAt: creada,
    updatedAt: fechaISO(n.updatedAt) || creada,
  });
  if (n.deleted === true) limpia.deleted = true;
  else delete limpia.deleted;
  return limpia;
}

/**
 * Valida una lista de notas: descarta las rotas y, si un id se repite, se
 * queda con la más reciente.
 * @param {unknown} lista
 * @returns {Nota[]}
 */
export function sanitizeNotas(lista) {
  if (!Array.isArray(lista)) return [];
  return unirNotas([], lista.map(sanitizeNota).filter(Boolean));
}

/** @param {Nota} n */
function marca(n) { return Date.parse(n.updatedAt) || 0; }

/**
 * Une dos listas de notas por id: de cada una gana la de `updatedAt` más
 * reciente (a igualdad, la borrada, para que un borrado no «resucite»).
 * Orden del resultado: el de `a`, y detrás las que solo trae `b`.
 * @param {Nota[]} a
 * @param {Nota[]} b
 * @returns {Nota[]}
 */
export function unirNotas(a, b) {
  /** @type {Map<string, Nota>} */
  const porId = new Map();
  /** @type {string[]} */
  const orden = [];
  [a || [], b || []].forEach(function (lista) {
    lista.forEach(function (n) {
      if (!n || !n.id) return;
      const ya = porId.get(n.id);
      if (!ya) { porId.set(n.id, n); orden.push(n.id); return; }
      const mn = marca(n), my = marca(ya);
      if (mn > my || (mn === my && n.deleted && !ya.deleted)) porId.set(n.id, n);
    });
  });
  return orden.map(function (id) { return /** @type {Nota} */ (porId.get(id)); });
}

/**
 * Quita las lápidas de más de LAPIDA_DIAS días.
 * @param {Nota[]} notas
 * @param {number} [ahora] ms, para las pruebas
 * @returns {Nota[]}
 */
export function purgarLapidas(notas, ahora) {
  const limite = (ahora || Date.now()) - LAPIDA_DIAS * 864e5;
  return notas.filter(function (n) { return !n.deleted || marca(n) >= limite; });
}

/** Las notas que se ven (sin las borradas). @param {Nota[]} notas */
export function notasVisibles(notas) {
  return notas.filter(function (n) { return !n.deleted; });
}

/**
 * Firma para saber si dos listas son iguales a efectos de sincronizar.
 * @param {Nota[]} notas
 */
export function firmaNotas(notas) {
  return notas.map(function (n) { return n.id + "@" + n.updatedAt + (n.deleted ? "x" : ""); }).sort().join(",");
}
