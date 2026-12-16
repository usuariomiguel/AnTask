// @ts-check
// ═══════════════════════════════════════════════════════════════
// Sanitización de datos (input no confiable → forma canónica)
//
// Estas funciones se aplican al cargar datos desde localStorage,
// desde import de backup, o desde sincronización Firebase.
// Garantizan que todo lo que entra al estado tiene una estructura
// estable, sin importar lo que venga de fuera.
//
// Lo que conocen lo validan; lo que no, lo CONSERVAN (desde la v2.75.0,
// ver utils/conservar.js): así una versión vieja no se come el campo
// nuevo que haya escrito una versión más reciente.
// ═══════════════════════════════════════════════════════════════

import { generateId } from "../utils/id.js";
import { sanitizeLinks } from "../utils/links.js";
import { conDesconocidos } from "../utils/conservar.js";

// Los campos que esta versión conoce de cada cosa. Lo que no esté aquí se
// CONSERVA tal cual (ver utils/conservar.js): así una versión vieja no se
// come el campo nuevo de una versión más reciente. Al añadir un campo,
// va también en su lista; si no, se copiaría sin validar.
const CAMPOS_SUBTAREA = new Set(["id", "text", "done"]);
const CAMPOS_TAREA = new Set(["hoyOrden", "id", "text", "comment", "done", "priority", "dueDate",
  "recurDays", "reminderAt", "timeLogged", "log", "subtasks", "links"]);
const CAMPOS_HABITO = new Set(["id", "name", "icon", "color", "schedule", "everyNDays", "timesPerDay", "createdAt", "archived", "log"]);
const CAMPOS_LISTA = new Set(["id", "name", "createdAt", "tasks", "sectionId", "icon", "color"]);
// Campos que la app tuvo y quitó a propósito: se siguen tirando.
const RETIRADOS_TAREA = new Set(["dueTime", "labels", "status"]);
const RETIRADOS_LISTA = new Set(["archived", "labels"]);

/** @typedef {import("./types.js").Subtask}          Subtask */
/** @typedef {import("./types.js").Task}             Task */
/** @typedef {import("./types.js").Project}          Project */
/** @typedef {import("./types.js").Priority}         Priority */

// La prioridad ya no tiene niveles: una tarea es "importante" o no lo es.
// `medium`/`low` se aceptan solo para no perder datos de antes de este
// cambio (localStorage viejo, backups, sync) — se colapsan a "high" al
// entrar, que es el único valor que la UI puede volver a escribir.
const VALID_PRIORITIES = ["high", "medium", "low"];
/**
 * @param {any} p
 * @returns {Priority}
 */
function normalizePriority(p) {
  return VALID_PRIORITIES.includes(p) ? "high" : null;
}

/**
 * @param {any} input
 * @returns {Subtask[]}
 */
export function sanitizeSubtasks(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter(function (s) { return s && typeof s.text === "string"; })
    .map(function (s) {
      return conDesconocidos(s, {
        id:   typeof s.id === "string" ? s.id : generateId(),
        text: s.text.trim().slice(0, 120),
        done: Boolean(s.done),
      }, CAMPOS_SUBTAREA);
    })
    .filter(function (s) { return s.text.length > 0; });
}

/**
 * Historial de completados de una tarea con repetición: {"YYYY-MM-DD": n}.
 *
 * Las claves son fechas libres que llegan de localStorage, de un backup o
 * de la nube, así que se filtran a fondo: cualquier clave que no sea una
 * fecha ISO, o cuyo valor no sea un número positivo, se descarta en vez de
 * arrastrarse. `n` es siempre 1 hoy — se guarda como número, y no como
 * booleano, para que un día pueda contar repeticiones ("3 de 8 vasos")
 * sin migrar los datos ya escritos.
 *
 * @param {any} input
 * @returns {Record<string, number>}
 */
export function sanitizeCompletionLog(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  /** @type {Record<string, number>} */
  const out = {};
  Object.keys(input).forEach(function (k) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
    const v = Number(input[k]);
    if (Number.isFinite(v) && v > 0) out[k] = v;
  });
  return out;
}

/**
 * @param {any} input
 * @returns {Task[]}
 */
/**
 * Límite de la nota de una tarea: 3.000 palabras. Con un tope de caracteres
 * además, por si alguien pega un texto sin espacios: la nota viaja dentro
 * del único documento de sincronización, que Firestore limita a 1 MB.
 */
export const NOTA_MAX_PALABRAS = 3000;
export const NOTA_MAX_CARACTERES = 30000;

/** Palabras de un texto (trozos separados por espacios). */
export function contarPalabras(texto) {
  const m = String(texto || "").match(/\S+/g);
  return m ? m.length : 0;
}

/**
 * Recorta una nota a NOTA_MAX_PALABRAS palabras y NOTA_MAX_CARACTERES
 * caracteres, sin tocar los espacios ni los saltos de línea de lo que queda.
 */
export function recortarNota(texto) {
  let s = String(texto || "");
  if (s.length > NOTA_MAX_CARACTERES) s = s.slice(0, NOTA_MAX_CARACTERES);
  const re = /\S+/g;
  let n = 0, m;
  while ((m = re.exec(s))) {
    if (++n === NOTA_MAX_PALABRAS) return s.slice(0, m.index + m[0].length);
  }
  return s;
}

const SECCIONES_HOY = ["overdue", "today", "nodate"];

/**
 * Puesto a mano en una sección de Hoy, o null.
 * @param {any} o
 * @returns {{s: "overdue"|"today"|"nodate", n: number}|null}
 */
export function sanitizeHoyOrden(o) {
  if (!o || typeof o !== "object" || !SECCIONES_HOY.includes(o.s)) return null;
  const n = Number(o.n);
  return Number.isInteger(n) && n >= 0 && n < 100000 ? { s: o.s, n } : null;
}

export function sanitizeTasks(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter(function (i) { return i && typeof i.text === "string"; })
    .map(function (i) {
      const hoyOrden = sanitizeHoyOrden(i.hoyOrden);
      return conDesconocidos(i, {
        // Solo si lo tiene: las tareas sin orden a mano no llevan el campo.
        ...(hoyOrden ? { hoyOrden } : {}),
        id:         typeof i.id === "string" ? i.id : generateId(),
        text:       i.text.trim().slice(0, 120),
        comment:    typeof i.comment === "string" ? recortarNota(i.comment.trim()) : "",
        done:       Boolean(i.done),
        priority:   normalizePriority(i.priority),
        dueDate:    typeof i.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(i.dueDate) ? i.dueDate : null,
        recurDays:  (typeof i.recurDays === "number" && i.recurDays > 0) ? i.recurDays : null,
        reminderAt: typeof i.reminderAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(i.reminderAt) ? i.reminderAt : null,
        timeLogged: (typeof i.timeLogged === "number" && i.timeLogged > 0) ? i.timeLogged : 0,
        log:        sanitizeCompletionLog(i.log),
        subtasks:   sanitizeSubtasks(i.subtasks),
        links:      sanitizeLinks(i.links),
      }, CAMPOS_TAREA, RETIRADOS_TAREA);
    })
    .filter(function (i) { return i.text.length > 0; });
}

const VALID_SCHEDULES = ["daily", "everyN"];

/**
 * @param {any} h
 * @returns {import("./types.js").Habit}
 */
export function sanitizeHabit(h) {
  h = (h && typeof h === "object") ? h : {};

  // "everyN" sin un N usable no significa nada, así que degrada a diario
  // en vez de quedar como un horario imposible de evaluar. N=1 ya ES
  // diario: se colapsa para no tener dos formas de decir lo mismo.
  let schedule = VALID_SCHEDULES.includes(h.schedule) ? h.schedule : "daily";
  let everyNDays = null;
  if (schedule === "everyN") {
    const n = Math.round(Number(h.everyNDays));
    if (Number.isFinite(n) && n > 1) everyNDays = Math.min(n, 365);
    else schedule = "daily";
  }

  // Veces al día: 2 o más (hasta 50); con 1 o nada es de una vez y no se guarda.
  const veces = Math.round(Number(h.timesPerDay));
  const timesPerDay = Number.isFinite(veces) && veces >= 2 ? Math.min(veces, 50) : null;

  const createdAt = (typeof h.createdAt === "string" && !isNaN(Date.parse(h.createdAt)))
    ? h.createdAt
    : new Date().toISOString();

  return conDesconocidos(h, {
    id:         typeof h.id === "string" ? h.id : generateId(),
    name:       typeof h.name === "string" ? h.name.trim().slice(0, 60) : "",
    icon:       typeof h.icon === "string" ? h.icon : "",
    color:      typeof h.color === "string" ? h.color : "",
    schedule:   /** @type {"daily"|"everyN"} */ (schedule),
    everyNDays: everyNDays,
    timesPerDay: timesPerDay,
    createdAt:  createdAt,
    archived:   !!h.archived,
    log:        sanitizeCompletionLog(h.log),
  }, CAMPOS_HABITO);
}

/**
 * @param {any} input
 * @returns {import("./types.js").Habit[]}
 */
export function sanitizeHabits(input) {
  if (!Array.isArray(input)) return [];
  return input
    .map(sanitizeHabit)
    .filter(function (h) { return h.name.length > 0; });
}

/**
 * @param {any} p
 * @returns {Project}
 */
export function sanitizeProject(p) {
  return conDesconocidos(p, {
    id:        typeof p.id === "string" ? p.id : generateId(),
    name:      typeof p.name === "string" ? p.name.trim().slice(0, 60) : "Sin nombre",
    createdAt: p.createdAt || new Date().toISOString(),
    tasks:     sanitizeTasks(p.tasks),
    sectionId: typeof p.sectionId === "string" ? p.sectionId : null,
    icon:      typeof p.icon === "string" ? p.icon : "",
    color:     typeof p.color === "string" ? p.color : "",
  }, CAMPOS_LISTA, RETIRADOS_LISTA);
}
