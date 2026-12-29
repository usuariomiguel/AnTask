// ─── IMPORTS ─────────────────────────────────────────────────
import { t, getLang }                       from "./i18n/index.js";
import { escHtml }                          from "./utils/html.js";
import { capitalizeFirst }                  from "./utils/string.js";
import { getDueDateState, formatDueWeekday } from "./utils/date.js";
import { generateId }                       from "./utils/id.js";
import { parseNaturalLanguage }             from "./utils/nl-parse.js";
import { buildNLChipsHTML, formatDueLabel, formatRecurLabel } from "./utils/nl-chips.js";
import { safeLsSet }                        from "./utils/storage.js";
import { esNativo }                         from "./nativo.js";
import { appleDisponible, iconoApple }      from "./cuenta/apple.js";
import { normalizarEnlace, tituloDe, dominioDe, ENLACES_MAX } from "./utils/links.js";
import {
  createModalBase,
  closeModal,
  modalHead,
  modalPrompt,
  modalEmailPassword,
  modalConfirm,
  modalAlert,
} from "./ui/modal.js";
import {
  PROJECTS_KEY,
  ACTIVE_KEY,
  METADATA_KEY,
  TASK_PREFS_KEY,
  THEME_KEY,
  SECTIONS_KEY,
  PROFILE_KEY,
  HABITS_KEY,
  ACTIVITY_KEY,
  NOTAS_KEY,
  migrateStorageIfNeeded,
} from "./state/keys.js";
import { hayQueSembrar, sembrar, soloHayMuestra } from "./state/seed.js";
import {
  sanitizeProject,
  sanitizeTasks,
  sanitizeHabit,
  sanitizeHabits,
  recortarNota,
  contarPalabras,
  NOTA_MAX_PALABRAS,
} from "./state/sanitize.js";
import {
  isDueOn,
  isDoneOn,
  setDoneOn,
  mergeHabits,
  computeStreak,
  statsBetween,
  startDate,
  addDays,
  timesPerDay,
  countOn,
  addCountOn,
  setTimesPerDay,
  MAX_VECES,
} from "./habits/model.js";
import { openHabitsHistory } from "./habits/render-history.js";
import { showHabitCapture, etiquetaFrecuencia } from "./ui/habit-capture.js";
import { sugerenciasPara } from "./utils/title-hints.js";
import {
  loadProjects,
  loadSections,
  loadHabits,
  loadActivity,
  loadNotas,
  loadMetadata,
  loadTaskPrefs,
  loadProfile,
} from "./state/persistence.js";
import {
  registrarCompletado,
  anularCompletado,
  unirActividad,
  sanitizeActividad,
  visibles as actividadVisible,
  agruparPorDia as actividadPorDia,
} from "./activity/model.js";
import { filaActividadHTML, etiquetaDia } from "./activity/render.js";
import { sanitizeNotas, unirNotas, purgarLapidas, notasVisibles, firmaNotas } from "./notas/model.js";
import { pintarVista as pintarVistaNotas, abrirNota, cerrarNotaAbierta } from "./notas/ui.js";
import { mostrarNovedades, marcarNovedadesVistas } from "./ui/novedades.js";
import {
  IMPORTANT_LABEL,
  RECUR_LABEL,
  labelChip,
  renderDueBadge,
  renderRecurBadge,
  renderListBadge,
} from "./ui/task-badges.js";
import {
  INBOX_ID,
  projectColor as _projectColor,
  projectColorFromId as _projectColorFromId,
} from "./utils/project-color.js";
import { renderSubtasks } from "./ui/subtasks.js";
import { sheetPick, createSheetBase, closeSheet, deslizarParaCerrar } from "./ui/sheet.js";
import { showGlobalSearch as _showGlobalSearch } from "./ui/search.js";
import { showQuickCapture, isQuickCaptureOpen } from "./ui/quick-capture.js";
import {
  showProjectTemplatesModal,
  showTemplatePreview,
  buildTasksFromTemplate,
} from "./ui/project-templates.js";
import {
  showOnboarding,
  shouldShowOnboarding,
  markOnboardingDone,
} from "./ui/onboarding.js";
import { cargarGeneradorAvatar, nuevaSemillaAvatar, avatarAnimable, avatarPuedeMoverse } from "./utils/avatar.js";
import {
  initializeTheme,
  toggleThemeWithTransition,
  getThemePref,
  watchSystemTheme,
  initializeAccent,
  setAccent,
  ACCENT_KEY,
} from "./ui/theme.js";
import { initializeMode, isSimpleMode, isSimpleMobile } from "./ui/mode.js";
import { bloqueado, onCambioPro } from "./pro/pro.js";
import { abrirHojaPro, candadoPro } from "./pro/hoja-pro.js";

// sections-and-profile.js usa window.toggleThemeWithTransition para
// el fallback cuando se pulsa "Cambiar tema" sin View Transition API.
window.toggleThemeWithTransition = toggleThemeWithTransition;
window.getThemePref = getThemePref;
// sections-and-profile.js usa window.setAccent para aplicar y persistir
// el color de acento elegido en Ajustes → Apariencia.
window.setAccent = setAccent;

/**
 * Atajo no-args para la búsqueda global: inyecta los datos y los
 * callbacks que el módulo necesita (que viven en este script).
 * Se llama desde el sidebar, atajo Cmd+K, bottom-nav móvil, etc.
 */
function openGlobalSearch() {
  _showGlobalSearch({
    getProjects:        function() { return projects; },
    onNavigateToTask:   navigateToTask,
    getNotas:           function() { return notasVisibles(notas); },
    onOpenNota:         _abrirNotaPorId,
    onOpenList:         activateProject,
    colorDe:            _projectColor,
    fechaDe:            formatDueLabel,
    anilloDe:           _anilloListaHTML,
    hormiga:            function() {
      var h = document.querySelector(".capture-bar-hormiga");
      return h ? h.outerHTML.replace('class="capture-bar-hormiga"', 'class="search-hormiga"') : "";
    },
    locale:             getLang() === "en" ? "en-GB" : "es-ES",
  });
}
// Lo expone también vía window porque el inline script de
// index.html (bottom-nav móvil) usa esa referencia global.
window.showGlobalSearch = openGlobalSearch;
// El script inline de index.html (barra inferior/header móvil) necesita
// saber el modo para des-ocultar sus botones — `[hidden] { display: none
// !important }` es global, así que un `hidden=false` en JS es la única
// forma de mostrarlos, un simple override CSS por especificidad no basta.
window.isSimpleMode = isSimpleMode;

/**
 * Abre la captura rápida. Detecta proyecto destino:
 *  - Si hay proyecto activo (no Hoy) → ahí
 *  - Si no → Inbox (fallback)
 */
function openQuickCapture(opts) {
  opts = opts || {};
  showQuickCapture({
    getTarget: function() {
      var current = activeView === "project" ? getActiveProject() : null;
      if (current) return { project: current, isFallback: false };
      var inbox = projects.find(function(p) { return p.id === INBOX_ID; });
      return { project: inbox, isFallback: true };
    },
    getLists: function() {
      var inbox = projects.find(function(p) { return p.id === INBOX_ID; });
      var others = projects.filter(function(p) { return p.id !== INBOX_ID; });
      return inbox ? [inbox].concat(others) : others;
    },
    inboxId: INBOX_ID,
    onCreate: function(targetProject, rawText, overrides) {
      const created = _createTaskInProject(targetProject, rawText, overrides);
      if (!created) return;
      saveProjects();
      if (typeof opts.onTaskCreated === "function") opts.onTaskCreated(created);
      // Desde una vista que no es de lista (Hoy/Hábitos) se salta a la lista
      // donde ha ido la tarea, para que se vea. Suele ser el Inbox, pero no
      // siempre: con «#trabajo» va a Trabajo, y antes se saltaba igualmente
      // al Inbox, donde la tarea no estaba.
      if (opts.redirectToInbox && activeView !== "project") {
        activateProject(targetProject.id);
        return;
      }
      // Si la tarea va a una lista que no es la abierta, esa lista late en la
      // barra lateral (mismo gesto que al soltar una tarea arrastrada sobre
      // ella): así se ve a dónde ha ido. En la abierta ya entra la fila.
      if (!(activeView === "project" && activeProjectId === targetProject.id)) {
        _listaReceptora = targetProject.id;
      }
      renderSidebar();
      // Si la captura es para el proyecto que tenemos abierto, re-pintar tareas.
      if (activeView === "project" && activeProjectId === targetProject.id) {
        renderTasks();
      }
      // Si la captura va al Inbox y estamos en Hoy, refrescar contador Hoy.
      if (activeView === "today") renderTasks();
    },
    onToast: function(msg) { _showQuickToast(msg); },
    onClose: opts.onClose,
  });
}
window.openQuickCapture = openQuickCapture;

/** Toast minimalista que aparece arriba a la derecha durante 1.8s. */
function _showQuickToast(msg) {
  var existing = document.getElementById("quick-toast");
  if (existing) existing.remove();
  var t = document.createElement("div");
  t.id = "quick-toast";
  t.className = "quick-toast";
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(function() { t.classList.add("quick-toast-visible"); });
  setTimeout(function() {
    t.classList.remove("quick-toast-visible");
    setTimeout(function() { t.remove(); }, 280);
  }, 1800);
}

// Otros módulos (sections-and-profile.js) acceden a modalAlert/modalPrompt/
// modalEmailPassword/modalConfirm vía window.
window.modalAlert          = modalAlert;
window.modalPrompt         = modalPrompt;
window.modalEmailPassword  = modalEmailPassword;
window.modalConfirm        = modalConfirm;

// ─── ALIASES DE GLOBALES (de otros módulos cargados antes) ───
// AnsoSync NO se cachea en local: Firebase carga de forma diferida y
// window.AnsoSync puede ser null al arrancar → siempre leer en tiempo
// de ejecución con window.AnsoSync?.method().

// ─── ELEMENTOS DOM ───────────────────────────────────────────
const projectListEl    = document.getElementById("project-list");
const newProjectBtn    = document.getElementById("new-project-btn");
const ctrlBar          = document.getElementById("ctrl-bar");
const tasksPanel       = document.getElementById("tasks-panel");
const projectTitleEl   = document.getElementById("project-title");
const projectSubtitle  = document.getElementById("project-subtitle");
const projectSubtitleM = document.getElementById("project-subtitle-mobile");

/** Subtítulo de móvil: pendientes, no total (así lo pide el handoff móvil,
 *  frente al «N tareas» del de escritorio). */
function _setMobileSubtitle(pending, vencidas) {
  if (!projectSubtitleM) return;
  // En móvil solo lo esencial: lo que queda y, si lo hay, lo vencido.
  var txt = pending + " pendiente" + (pending === 1 ? "" : "s");
  if (vencidas) txt += " · " + vencidas + " vencida" + (vencidas === 1 ? "" : "s");
  projectSubtitleM.textContent = txt;
}
const taskForm         = document.getElementById("task-form");
const taskInput        = document.getElementById("task-input");
const taskList         = document.getElementById("task-list");

// ─── MOBILE FAB REFS ─────────────────────────────────────────
const mobileFab    = document.getElementById("mobile-fab");
const exportBtn        = document.getElementById("export-btn");
const importFile       = document.getElementById("import-file");
const template         = document.getElementById("task-item-template");

// ─── ESTADO ──────────────────────────────────────────────────
migrateStorageIfNeeded();

// El proyecto especial "Inbox" —siempre existe, fijo al tope de la sidebar—
// se importa de utils/project-color.js, que también lo necesita para darle
// el acento del tema en vez de un color hasheado.

let projects        = loadProjects();
let sections        = loadSections();
// Todavía sin UI que los cree: se cargan, se guardan y se sincronizan para
// que la tubería esté montada y probada antes de que exista la pantalla.
let habits          = loadHabits();
// Registro de completados con fecha y hora (ver activity/model.js).
let actividad       = loadActivity();
// Notas (dic-2026): su propio documento en la nube, unión por id. Ver
// notas/model.js. Aún sin interfaz: esta versión solo las guarda,
// sincroniza, exporta e importa.
let notas           = loadNotas();
// ¿Es esta la ventana de una nota? (PC, dic-2026). Cada nota se abre en su
// propia ventana, con la URL ?nota=<id> (y &nueva=1 si aún no existe).
// Arranca la app entera (datos, sincronización), pero solo enseña la nota.
var _NOTA_VENTANA = (function() {
  try {
    var q = new URLSearchParams(location.search);
    var id = q.get("nota");
    return id ? { id: id, nueva: q.get("nueva") === "1" } : null;
  } catch (_) { return null; }
})();
// No se suben notas hasta haber unido las de la nube (ver _syncOnNotas):
// subir antes pisaría las de otros dispositivos.
var _notasSincronizadas = false;

// Las notas se retiraron: borra de una vez su clave para no dejar datos
// huérfanos ocupando la cuota de localStorage.
try { localStorage.removeItem("antrack-notes"); } catch (_) {}
// Las recurrentes completadas se quedan marcadas hasta que llega su
// siguiente vuelta; al arrancar se comprueba si ya toca reabrirlas.
if (_reactivarRecurrentes()) saveProjects();

// Asegura que el proyecto Inbox existe (sólo la primera vez).
ensureInbox();

// Primera ejecución de verdad (sin tareas, sin hábitos y sin haber visto
// el tour): unas tareas y unos hábitos de muestra, para no estrenar la
// app contra una pantalla vacía. Ver state/seed.js.
if (hayQueSembrar(projects, habits)) {
  if (sembrar(projects, habits, INBOX_ID)) {
    saveProjects();
    saveHabits();
  }
}

// Si no hay nada activo arrancamos directos en el Inbox (sin pantalla de
// bienvenida) para que el usuario escriba ya.
let activeProjectId = localStorage.getItem(ACTIVE_KEY) || INBOX_ID;
// Vista activa: "project" (default) | "today" (vista Hoy virtual).
let activeView      = "project";

/* Se exponen AQUÍ y no junto al resto de globales, mucho más abajo: el
   arranque activa la vista en cuanto se evalúa este módulo, y esa activación
   llama a syncBnavActive(), que lee estas dos. Declaradas al final todavía
   valían `undefined` en ese momento, así que la barra inferior arrancaba sin
   ninguna pestaña marcada hasta que el usuario navegaba a mano. */
window.getActiveView = function() { return activeView; };
window.getActiveProjectId = function() { return activeProjectId; };

function ensureInbox() {
  if (projects.some(function(p) { return p.id === INBOX_ID; })) return;
  projects.unshift(sanitizeProject({
    id:        INBOX_ID,
    name:      "Inbox",
    icon:      "📥",
    color:     "",
    createdAt: new Date().toISOString(),
    tasks:     [],
  }));
  // Persistir directamente — saveProjects() todavía no está disponible
  // (es una function declaration y JS las hoista, pero el resto de
  // dependencias como AnsoSync sí podrían no estar). Mejor inline:
  try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); } catch (_) {}
}

let currentFilter      = "all";

// ─── Estado leído durante el ARRANQUE ─────────────────────────
// El bloque de arranque de más abajo pinta la primera vista mientras el
// módulo aún se está evaluando, así que todo lo que ese render lea tiene
// que estar declarado ANTES. Si se declara más abajo, un `const` da
// ReferenceError por TDZ y un `var` se lee como undefined.
var _sidebarPrevCounts = {};
var _sidebarPrevRings = {};
var _indicadorActivo = null;   // { fantasma, anim, pseudo, clave } mientras se desliza
var _anillosEnCurso = {};      // id de lista → { inicio, sube, indice, total }
var _pastillasEnCurso = {};    // clave → { entra, texto, inicio }
var _listasEnCurso = {};       // id → { entra, inicio, clon, siguiente }
var _listaReceptora = null;    // id de la lista que acaba de recibir una tarea arrastrada
// ─── PANEL DE DETALLE DE TAREA (columna derecha) ──────────────
let openDetailTaskId    = null;
// Hábito abierto en el mismo panel (PC). Excluye al de tarea: el panel
// enseña uno u otro (ver _abrirDetalleHabito).
let openDetailHabitId   = null;
let openDetailProjectId = null;
let dragSrcId          = null;
let dropIndicator      = null;
let dragSrcProjectId   = null;
let projectDropIndicator = null;

// ─── UNDO ESTADO ─────────────────────────────────────────────
let _undoStack = null;  // { projectId, task, index } | { projectId, tasks, indices }
let _undoTimer = null;

// ─── ANIMACIÓN AL MARCAR / DESMARCAR ─────────────────────────
// Lo último que ha cambiado de estado —tarea o hábito, sus ids no se
// pisan— y en qué dirección, para que solo esa fila se anime. Se guarda
// el id y no una clase sobre el nodo porque marcar en Hoy repinta la
// lista entera: el nodo que recibiría la clase deja de existir antes de
// llegar a animarse. Lo consume y lo limpia quien pinta la fila.
//
// Las dos direcciones NO comparten gesto: marcar hunde la casilla y
// rebota, desmarcar la suelta hacia fuera y vuelve, sin rebote. Completar
// es un logro y se celebra; reabrir es rectificar, y premiarlo igual
// acabaría animando a deshacer.
let _justToggledId   = null;
let _justToggledDone = false;

// ─── PREFERENCIAS Y PERFIL ────────────────────────────────────
let taskPrefs         = loadTaskPrefs();
let userProfile       = loadProfile();

// ═══════════════════════════════════════════════════════════════
// ESTILO DE FILA — siempre «Limpio» (dic-2026). Hubo un segundo estilo,
// «Tarjetas» (cada fila en su caja), con su selector en la cabecera y en
// Ajustes; se retiró. El atributo data-row-style="limpio" se sigue poniendo
// porque las reglas de las filas planas cuelgan de él.
// ═══════════════════════════════════════════════════════════════
function applyRowStyle() {
  var panel = document.getElementById("main-panel");
  if (taskList) taskList.dataset.rowStyle = "limpio";
  if (panel) panel.dataset.rowStyle = "limpio";
  // En la raíz también: la sidebar y el detalle lo leen desde ahí.
  document.documentElement.dataset.rowStyle = "limpio";
}
// La preferencia guardada del estilo ya no sirve de nada.
try { localStorage.removeItem("antrack-row-style"); } catch (e) { /* sin storage */ }

/* Predicados de los filtros, en tabla y no en una cadena de `if`: con ocho
   casos la cadena se vuelve ilegible y hay que tocarla en tres sitios para
   añadir uno. «all» no aparece a propósito —ausencia significa no filtrar—,
   así que un valor desconocido se comporta como «todas» en vez de vaciar la
   lista. Los cinco últimos vienen del handoff móvil v1. */
const TASK_FILTERS = {
  pending: function(t) { return !t.done; },
  done:    function(t) { return t.done; },
  overdue: function(t) { return !t.done && !!t.dueDate && t.dueDate < _localDateISO(new Date()); },
  today:   function(t) { return t.dueDate === _localDateISO(new Date()); },
  nodate:  function(t) { return !t.dueDate; },
  high:    function(t) { return t.priority === "high"; },
};

// En escritorio: cursor listo en "nueva tarea" al abrir.
if (taskInput && !matchMedia("(hover: none)").matches) {
  setTimeout(function () { try { taskInput.focus(); } catch (e) {} }, 650);
}

// Recordatorios por tarea — programar timers cuando AnsoNotif ya esté
// inicializado (lo hace sections-and-profile.js, que se carga después).
setTimeout(function () {
  if (window.AnsoNotif && window.AnsoNotif.scheduleTaskReminders) {
    window.AnsoNotif.scheduleTaskReminders(projects);
  }
}, 800);

// Al dispararse un recordatorio, notifications.js ya ha limpiado
// `task.reminderAt` en memoria (mismo objeto que `projects`, por
// referencia) — falta guardarlo y quitar la campana de la fila.
window.addEventListener("antrack:reminderfired", function () {
  saveAndRender();
});

// ─── CABECERA AL DESPLAZAR ───────────────────────────────────
// Con la lista movida, la cabecera se separa del contenido con una línea
// algo más marcada y una sombra corta: así se nota que arriba queda algo
// en vez de parecer que la lista empieza ahí.
(function() {
  var scroller = document.querySelector(".task-list-scroll");
  if (!scroller) return;
  var marcada = false;
  function pintar() {
    var toca = scroller.scrollTop > 4;
    if (toca === marcada) return;
    marcada = toca;
    scroller.classList.toggle("lista-desplazada", toca);
  }
  scroller.addEventListener("scroll", pintar, { passive: true });
  pintar();
})();

// ─── OCULTAR PANTALLA DE CARGA ───────────────────────────────
// Se desvanece en cuanto la app ha pintado el primer frame real.
(function() {
  var splash = document.getElementById("splash");
  if (!splash) return;
  var removed = false;
  function removeSplash() {
    if (removed || !splash.parentNode) return;
    removed = true;
    splash.remove();
  }
  requestAnimationFrame(function() {
    requestAnimationFrame(function() {
      if (!splash.parentNode) return;
      splash.classList.add("splash-done");
      splash.addEventListener("transitionend", removeSplash, { once: true });
      setTimeout(removeSplash, 500);
    });
  });
})();

// ─── ONBOARDING (primera ejecución) ──────────────────────────
// Solo se muestra si nunca se ha visto Y no hay datos previos
// (un usuario con tareas/proyectos ya creados no es "nuevo").
(function () {
  if (_NOTA_VENTANA) return;
  if (!shouldShowOnboarding()) return;

  var hasContent = projects.some(function (p) {
    return p.id !== INBOX_ID && Array.isArray(p.tasks) && p.tasks.length > 0;
  });

  if (hasContent) {
    // Usuario existente — marcamos como visto en silencio.
    markOnboardingDone();
    return;
  }

  // Usuario nuevo: verá el tour, y para él todo es nuevo. Las novedades
  // de esta tanda no le hacen falta.
  marcarNovedadesVistas();
  // Pequeño delay para que el splash termine de desvanecerse.
  setTimeout(function () { showOnboarding(); }, 700);
})();

// ─── DIFUMINADO DEL PIE DE LA LISTA (móvil) ──────────────────
// El degradado del pie solo tiene sentido si la lista no cabe y se
// desplaza: con pocas tareas se quedaba detrás de la última, a media
// pantalla, y su borde de abajo cortaba el papel (ver «lista-desborda» en
// style.css). Se vigila el tamaño de la lista y de su caja.
(function () {
  var caja = document.querySelector(".task-list-scroll");
  if (!caja || typeof ResizeObserver !== "function") return;
  function revisar() {
    caja.classList.toggle("lista-desborda", caja.scrollHeight > caja.clientHeight + 1);
  }
  var ro = new ResizeObserver(revisar);
  ro.observe(caja);
  if (taskList) ro.observe(taskList);
  revisar();
})();

// ─── NOVEDADES ───────────────────────────────────────────────
function _hayVentanaAbierta() {
  return Array.prototype.some.call(document.querySelectorAll(".modal-overlay"), function(o) {
    return !o.hidden && o.getClientRects().length > 0 && getComputedStyle(o).display !== "none" && getComputedStyle(o).visibility !== "hidden";
  });
}

// A quien ya usaba la app, una vez por tanda (ver ui/novedades.js). Con
// un poco de margen, para no salir encima del arranque; si hay una
// ventana abierta (el tour, un aviso), espera a que se cierre.
(function () {
  if (_NOTA_VENTANA) return;
  var intentos = 0;
  function probar() {
    // Solo cuentan las ventanas a la vista: el panel de Ajustes está
    // siempre en la página, escondido, y también es un .modal-overlay.
    if (_hayVentanaAbierta() && intentos++ < 20) { setTimeout(probar, 1500); return; }
    mostrarNovedades({
      t: t,
      escHtml: escHtml,
      // «Ver hábitos»: en el móvil, Hoy en la solapa Hábitos; en el PC, su vista.
      onVer: function() {
        if (!_esMovil()) { activateHabitsView(); return; }
        activateTodayView();
        var tab = document.querySelector("[data-hoy-tab='habits']");
        if (tab && _hoyTab !== "habits") tab.click();
      },
    });
  }
  setTimeout(probar, 1600);
})();

// ─── VENTANA DE UNA NOTA (PC) ────────────────────────────────
// En la ventana ?nota=<id>, la nota ocupa toda la ventana; al cerrarla
// (✕, Esc o borrarla) se cierra la ventana.
(function () {
  if (!_NOTA_VENTANA) return;
  var host = document.createElement("div");
  host.id = "nota-ventana";
  host.className = "nota-panel";
  document.body.appendChild(host);
  var nota = notas.find(function(n) { return n.id === _NOTA_VENTANA.id && !n.deleted; });
  if (!nota && !_NOTA_VENTANA.nueva) {
    host.innerHTML = '<p class="nota-ventana-vacia">' + escHtml(t("notas.window_gone")) + "</p>";
    return;
  }
  document.title = ((nota && nota.title) || t("notas.title")) + " — AnTrack";
  // Tras el arranque: el contexto de notas usa cosas que se declaran más abajo.
  setTimeout(function() { abrirNota(nota || null, _notasCtx()); }, 0);
})();

/** Ventanas de nota abiertas desde aquí, por id (para traerlas al frente). */
var _ventanasNota = {};

/**
 * PC: abre la nota en su propia ventana (o trae al frente la que ya
 * estaba). Devuelve false si no toca (móvil, app nativa, ya en una
 * ventana de nota) o si el navegador la bloquea: entonces se abre en el
 * panel, como antes.
 * @param {string|null} id  null = nota nueva
 */
function _abrirNotaEnVentana(id) {
  if (_NOTA_VENTANA || _esMovil() || esNativo()) return false;
  var nueva = !id;
  if (nueva) id = generateId();
  var w = _ventanasNota[id];
  if (w && !w.closed) { try { w.focus(); } catch (_) {} return true; }
  var url = location.pathname + "?nota=" + encodeURIComponent(id) + (nueva ? "&nueva=1" : "");
  var ancho = 460, alto = 640;
  var x = Math.max(0, (window.screenX || 0) + (window.outerWidth || 1200) - ancho - 40);
  var y = Math.max(0, (window.screenY || 0) + 60);
  try {
    w = window.open(url, "antrack-nota-" + id, "popup,width=" + ancho + ",height=" + alto + ",left=" + x + ",top=" + y);
  } catch (_) { w = null; }
  if (!w) return false;
  _ventanasNota[id] = w;
  try { w.focus(); } catch (_) {}
  return true;
}

// ─── CLOUD SYNC INIT ─────────────────────────────────────────
// Firebase carga de forma diferida (dynamic import en main.js).
// Registramos los callbacks aquí para que firebase-sync.js los recoja
// cuando termine de cargar y llame a window.AnsoSync.init() automáticamente.
window._ansoSyncCallbacks = {
  onNotas:         _syncOnNotas,
  onRemoteChange:  _syncOnRemoteChange,
  onAuthChange:    _syncOnAuthChange,
  onFirstConnect:  _syncOnFirstConnect,
};

// ─── BÚSQUEDA GLOBAL ─────────────────────────────────────────
const globalSearchBtn = document.getElementById("global-search-btn");
if (globalSearchBtn) {
  globalSearchBtn.addEventListener("click", function() { openGlobalSearch(); });
}

const shortcutsBtn = document.getElementById("shortcuts-btn");
if (shortcutsBtn) {
  shortcutsBtn.addEventListener("click", function() { showShortcutsHelp(); });
}


// ─── ATAJOS DE TECLADO GLOBALES ───────────────────────────────
document.addEventListener("keydown", function(e) {
  const tag = document.activeElement && document.activeElement.tagName;
  const isEditing = tag === "INPUT" || tag === "TEXTAREA" ||
    (document.activeElement && document.activeElement.isContentEditable);

  // Captura rápida global — funciona incluso si estás escribiendo.
  // Ctrl/Cmd + Shift + Espacio
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.code === "Space" || e.key === " ")) {
    e.preventDefault();
    if (!isQuickCaptureOpen()) openQuickCapture();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openGlobalSearch();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key === ",") {
    e.preventDefault();
    if (typeof window.openSettingsModal === "function") window.openSettingsModal();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
    e.preventDefault();
    // Mismo camino que los botones, para que el atajo también anime.
    if (typeof window.toggleSidebarCollapsed === "function") window.toggleSidebarCollapsed();
    return;
  }

  if (isEditing) return;

  if (e.key === "?") {
    e.preventDefault();
    showShortcutsHelp();
    return;
  }

});

// ═══════════════════════════════════════════════════════════════
// PICKERS / MODALES CON ESTADO DE LA APP
// (los modales genéricos viven en ./ui/modal.js)
// ═══════════════════════════════════════════════════════════════

/* Paleta cerrada de colores de lista, compartida por el selector de
   "Cambiar color" y por la hoja móvil de "Nueva lista". */
var LIST_COLORS = [
  { key: "color.red",      hex: "#ef4444" },
  { key: "color.orange",   hex: "#f97316" },
  { key: "color.amber",    hex: "#f59e0b" },
  { key: "color.gold",     hex: "#d97706" },
  { key: "color.lime",     hex: "#84cc16" },
  { key: "color.green",    hex: "#22c55e" },
  { key: "color.emerald",  hex: "#10b981" },
  { key: "color.cyan",     hex: "#06b6d4" },
  { key: "color.blue",     hex: "#3b82f6" },
  { key: "color.indigo",   hex: "#6d7ab0" },
  { key: "color.violet",   hex: "#8a6fb0" },
  { key: "color.purple",   hex: "#a855f7" },
  { key: "color.pink",     hex: "#ec4899" },
  { key: "color.brown",    hex: "#78716c" },
  { key: "color.gray",     hex: "#64748b" },
  { key: "color.silver",   hex: "#94a3b8" },
];

function showColorPicker(project) {
  var { overlay, box } = createModalBase();
  var colors = LIST_COLORS;

  var swatchesHtml = colors.map(function(c) {
    return '<button type="button" class="color-picker-swatch' +
      (project.color === c.hex ? " color-picker-swatch--active" : "") +
      '" data-color="' + c.hex + '" title="' + escHtml(t(c.key)) +
      '" style="background:' + c.hex + '"></button>';
  }).join("");

  box.classList.add("modal-box-v1");
  box.innerHTML =
    modalHead(t("project.color_picker_title"), "palette") +
    '<div class="modal-body"><div class="color-picker-grid">' + swatchesHtml + "</div></div>" +
    '<div class="modal-foot">' +
      (project.color ? '<button type="button" class="modal-btn modal-btn-cancel color-picker-clear">' + t("project.color_clear") + '</button>' : "") +
      '<button type="button" class="modal-btn modal-btn-cancel">' + t("modal.cancel") + '</button>' +
    "</div>";

  if (window.lucide) lucide.createIcons({ nodes: [box] });

  function apply(color) {
    project.color = color;
    saveProjects();
    renderSidebar();
    renderTasks(); // refresca el acento (barra izq. + check) al instante
    closeModal(overlay);
  }

  overlay._cancel = function() { closeModal(overlay); };
  box.querySelector(".modal-btn-cancel:last-child").addEventListener("click", function() { closeModal(overlay); });
  box.querySelector(".modal-head-close").addEventListener("click", function() { closeModal(overlay); });

  var clearBtn = box.querySelector(".color-picker-clear");
  if (clearBtn) clearBtn.addEventListener("click", function() { apply(""); });

  box.querySelectorAll(".color-picker-swatch").forEach(function(btn) {
    btn.addEventListener("click", function() { apply(btn.dataset.color); });
  });

  document.addEventListener("keydown", function handler(e) {
    if (e.key === "Escape") { closeModal(overlay); document.removeEventListener("keydown", handler); }
  });
}

/**
 * Hoja móvil "Nueva lista": nombre + color, con el mismo patrón
 * nombre+color+crear que el resto de hojas modales de móvil. Sin selector
 * de icono: no es un dato que guardemos hoy.
 *
 * Sustituye al `modalPrompt` genérico solo en móvil — ahí crear una lista
 * es la vía principal desde el chip "+" del Inbox y "Perfil", no un caso de
 * borde de escritorio con plantillas.
 *
 * @returns {Promise<{name: string, color: string}|null>}
 */
function showNewListSheet() {
  return new Promise(function(resolve) {
    const { overlay, sheet } = createSheetBase();

    const swatchesHtml = LIST_COLORS.map(function(c, i) {
      return '<button type="button" class="color-picker-swatch' + (i === 0 ? " color-picker-swatch--active" : "") +
        '" data-color="' + c.hex + '" title="' + escHtml(t(c.key)) +
        '" style="background:' + c.hex + '"></button>';
    }).join("");
    let selected = LIST_COLORS[0].hex;

    sheet.insertAdjacentHTML("beforeend",
      '<p class="modal-sheet-title">' + escHtml(t("sheet.new_list.title")) + '</p>' +
      '<div class="modal-sheet-body">' +
        '<input type="text" class="modal-input new-list-sheet-input" maxlength="60" placeholder="' +
          escHtml(t("project.new_prompt")) + '">' +
        '<p class="modal-sheet-heading">' + escHtml(t("sheet.new_list.color")) + '</p>' +
        '<div class="color-picker-grid">' + swatchesHtml + '</div>' +
        '<div class="modal-actions">' +
          '<button type="button" class="modal-btn modal-btn-cancel">' + escHtml(t("modal.cancel")) + '</button>' +
          '<button type="button" class="modal-btn modal-btn-confirm" disabled>' + escHtml(t("sheet.new_list.confirm")) + '</button>' +
        '</div>' +
      '</div>'
    );

    const input   = sheet.querySelector(".new-list-sheet-input");
    const confirm = sheet.querySelector(".modal-btn-confirm");
    const cancel  = sheet.querySelector(".modal-btn-cancel");

    input.addEventListener("input", function() { confirm.disabled = !input.value.trim(); });

    sheet.querySelectorAll(".color-picker-swatch").forEach(function(btn) {
      btn.addEventListener("click", function() {
        selected = btn.dataset.color;
        sheet.querySelectorAll(".color-picker-swatch").forEach(function(b) {
          b.classList.toggle("color-picker-swatch--active", b === btn);
        });
      });
    });

    let settled = false;
    function finish(value) {
      if (settled) return;
      settled = true;
      closeSheet(overlay);
      resolve(value);
    }

    overlay._cancel = function() { finish(null); };
    cancel.addEventListener("click", function() { finish(null); });
    confirm.addEventListener("click", function() {
      const name = input.value.trim();
      if (!name) return;
      finish({ name: name, color: selected });
    });
    input.addEventListener("keydown", function(e) {
      if (e.key === "Enter" && input.value.trim()) { e.preventDefault(); confirm.click(); }
    });

    setTimeout(function() { input.focus(); }, 50);
  });
}

/**
 * Modal para seleccionar un proyecto de destino
 * @param {string} excludeProjectId — ID del proyecto actual (excluirlo de la lista)
 * @returns {Promise<string|null>} — ID del proyecto elegido o null si cancela
 */
function modalProjectPicker(excludeProjectId) {
  return new Promise(function(resolve) {
    var available = projects.filter(function(p) { return p.id !== excludeProjectId; });
    if (available.length === 0) {
      modalAlert(t("task.no_other_projects"), "info");
      resolve(null);
      return;
    }
    var { overlay, box } = createModalBase();
    var listHtml = available.map(function(p) {
      var done  = p.tasks.filter(function(t) { return t.done; }).length;
      var total = p.tasks.length;
      return '<button type="button" class="modal-project-item" data-id="' + p.id + '">' +
        '<span class="modal-project-name">' + escHtml(p.name) + '</span>' +
        '<span class="modal-project-count">' + done + '/' + total + '</span>' +
        '</button>';
    }).join('');
    box.innerHTML =
      '<p class="modal-label">' + escHtml(t("task.move_title")) + '</p>' +
      '<div class="modal-project-list">' + listHtml + '</div>' +
      '<div class="modal-actions">' +
        '<button type="button" class="modal-btn modal-btn-cancel">' + escHtml(t("modal.cancel")) + '</button>' +
      '</div>';
    function doCancel() { closeModal(overlay); resolve(null); }
    overlay._cancel = doCancel;
    box.querySelector('.modal-btn-cancel').addEventListener('click', doCancel);
    box.querySelectorAll('.modal-project-item').forEach(function(btn) {
      btn.addEventListener('click', function() {
        closeModal(overlay);
        resolve(btn.dataset.id);
      });
    });
    document.addEventListener('keydown', function handler(e) {
      if (e.key === 'Escape') { doCancel(); document.removeEventListener('keydown', handler); }
    });
    setTimeout(function() {
      var first = box.querySelector('.modal-project-item');
      if (first) first.focus();
    }, 50);
  });
}

// Tema vive en ./ui/theme.js (export window arriba)

// ─── NUEVO PROYECTO ──────────────────────────────────────────
/** Crea un proyecto con un nombre dado y una lista opcional de specs de tareas. */
function _createProjectWithTasks(name, taskSpecs, opts) {
  const project = {
    id: generateId(),
    name: capitalizeFirst((name || "").trim()).slice(0, 60),
    icon:  (opts && opts.icon)  || "",
    color: (opts && opts.color) || "",
    sectionId: null,
    createdAt: new Date().toISOString(),
    tasks: (taskSpecs || []).map(function (spec) {
      return {
        id:         generateId(),
        text:       (spec.text || "").slice(0, 120),
        comment:    "",
        done:       false,
        priority:   spec.priority || null,
        dueDate:    spec.dueDate || null,
        recurDays:  spec.recurDays || null,
        reminderAt: null,
        timeLogged: 0,
        subtasks:   [],
      };
    }),
  };
  projects.push(project);
  saveProjects();
  renderSidebar();
  // Desde el selector de lista de una tarea no se salta a la lista nueva:
  // la tarea se mueve a ella y los detalles siguen abiertos.
  if (!(opts && opts.sinActivar)) activateProject(project.id);
  return project;
}

/* Extraído del handler del botón del drawer para que la pantalla «Perfil»
   pueda lanzarlo sin pulsar por código un botón que vive en otra pantalla.
   En móvil no hay galería de plantillas: crear una lista va directo a la
   hoja de nombre + color (handoff móvil) — la galería es un paso de más
   para el caso de uso principal en touch, y tapaba el cambio (el primer
   tap seguía cayendo en la misma pantalla de siempre). Las plantillas
   siguen disponibles en escritorio, donde había sitio para ese paso. */
function startNewProject() {
  if (window.matchMedia("(max-width: 768px)").matches) {
    (async function () {
      const picked = await showNewListSheet();
      if (!picked) return;
      _createProjectWithTasks(picked.name, [], { color: picked.color });
    })();
    return;
  }
  showProjectTemplatesModal({
    // Las plantillas son de Pro (pro/pro.js); la lista vacía, no.
    bloqueadas: bloqueado("plantillas"),
    onPickBlank: async function () {
      const name = await modalPrompt(t("project.new_prompt"), "", t("project.new_placeholder"));
      if (!name) return;
      _createProjectWithTasks(name, []);
    },
    onPickTemplate: async function (template) {
      if (bloqueado("plantillas")) {
        abrirHojaPro("plantillas");
        return;
      }
      const name = await showTemplatePreview(template);
      if (!name) return;
      _createProjectWithTasks(name, buildTasksFromTemplate(template), {
        icon:  template.icon,
        color: template.color || "",
      });
    },
  });
}
newProjectBtn.addEventListener("click", function() { startNewProject(); });

// ─── LIMPIAR COMPLETADAS (Ajustes → Datos, y menú del Inbox) ──
/**
 * ¿Se borra al limpiar? Las que se repiten no: marcadas solo están
 * esperando su siguiente vuelta, y borrarlas acabaría con la repetición.
 */
function _esLimpiable(task) {
  return !!task.done && !(task.recurDays > 0);
}

/** Quita las tareas completadas de las listas dadas, guarda y repinta. */
function _limpiarCompletadas(listas) {
  var abierta = _getOpenDetailTask();
  if (abierta && _esLimpiable(abierta.task) && listas.indexOf(abierta.project) !== -1) closeTaskDetail();
  listas.forEach(function(p) {
    p.tasks = p.tasks.filter(function(tk) { return !_esLimpiable(tk); });
  });
  saveAndRender();
}

var clearCompletedBtn = document.getElementById("settings-clear-completed-btn");
var _clearCompletedTimer = null;
if (clearCompletedBtn) clearCompletedBtn.addEventListener("click", async function() {
  // El resultado se dice en el propio botón: Ajustes tapa las listas y
  // sin eso parecía que no había pasado nada.
  function avisar(texto) {
    var etiqueta = clearCompletedBtn.querySelector("span");
    if (!etiqueta) return;
    etiqueta.textContent = texto;
    clearTimeout(_clearCompletedTimer);
    _clearCompletedTimer = setTimeout(function() { etiqueta.textContent = t("settings.data.clear"); }, 2500);
  }
  var n = projects.reduce(function(suma, p) { return suma + p.tasks.filter(_esLimpiable).length; }, 0);
  if (n === 0) { avisar(t("settings.data.clear_none")); return; }
  var ok = await modalConfirm(
    t(n === 1 ? "settings.data.clear_confirm_one" : "settings.data.clear_confirm_other").replace("{count}", String(n)),
    t("settings.data.clear")
  );
  if (!ok) return;
  _limpiarCompletadas(projects);
  avisar(t("settings.data.clear_ok"));
});

// ─── ELIMINAR TODO (Ajustes → Datos) ─────────────────────────
// Vacía el workspace entero: todas las listas, todas las tareas, todos
// los grupos. Confirmación reforzada porque no hay deshacer — a
// diferencia de borrar una tarea o una lista, no queda ningún registro
// del que recuperarse salvo un backup exportado a mano.
var deleteAllBtn = document.getElementById("settings-delete-all-btn");
if (deleteAllBtn) deleteAllBtn.addEventListener("click", async function() {
  const confirmed = await modalConfirm(
    t("settings.data.delete_all_confirm"),
    t("modal.delete")
  );
  if (!confirmed) return;
  projects = [];
  sections = [];
  // Sin esto el Inbox desaparecía de la sidebar: no es un elemento
  // virtual, es un proyecto real con `id: INBOX_ID` que normalmente crea
  // el arranque la primera vez. "Eliminar todo" debe dejar un workspace
  // limpio y usable, no una sidebar vacía sin ni Inbox.
  ensureInbox();
  saveProjects();
  saveSections();
  activeProjectId = null;
  localStorage.removeItem(ACTIVE_KEY);
  if (typeof window.closeSettingsModal === "function") window.closeSettingsModal();
  renderSidebar();
  activateProject(null);
});

// ─── FORMULARIO DE TAREA ─────────────────────────────────────

// ─── PREVIEW DE LENGUAJE NATURAL (chips bajo el task-input) ───
// Se pinta como un pequeño contenedor inyectado debajo del input
// principal. Lo gestionamos perezosamente: se crea cuando aparece
// el primer token detectado y se oculta cuando no hay nada que mostrar.
let _nlPreviewEl = null;
function _ensureNLPreview() {
  if (_nlPreviewEl) return _nlPreviewEl;
  if (!taskForm) return null;
  _nlPreviewEl = document.createElement("div");
  _nlPreviewEl.id = "nl-preview";
  _nlPreviewEl.className = "nl-preview";
  _nlPreviewEl.hidden = true;
  taskForm.insertAdjacentElement("afterend", _nlPreviewEl);
  return _nlPreviewEl;
}

// _formatDueLabel y _formatRecurLabel viven en ./utils/nl-chips.js

function _renderNLPreview(rawText) {
  const el = _ensureNLPreview();
  if (!el) return;

  // Si el input está vacío, ocultar.
  if (!rawText || !rawText.trim()) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }

  const p = parseNaturalLanguage(rawText);
  // En modo simple no se reconoce prioridad por texto ("p1"): la tarea
  // se queda solo con fecha/repetición, así que tampoco se previsualiza.
  const chips = buildNLChipsHTML(p);

  if (chips.length === 0) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }

  el.hidden = false;
  el.innerHTML =
    '<span class="nl-preview-arrow">↳</span>' +
    chips.join("") +
    (p.text ? '<span class="nl-preview-rest">' + escHtml(p.text) + '</span>' : "");

  if (window.lucide) window.lucide.createIcons({ nodes: [el] });
}

if (taskInput) {
  taskInput.addEventListener("input", function() { _renderNLPreview(taskInput.value); });
  taskInput.addEventListener("blur",  function() {
    // Ocultar al perder foco si no hay tokens
    setTimeout(function() {
      if (_nlPreviewEl && _nlPreviewEl.hidden === false && !taskInput.value.trim()) {
        _nlPreviewEl.hidden = true;
        _nlPreviewEl.innerHTML = "";
      }
    }, 120);
  });
}

/**
 * Crea una tarea aplicando parseo de lenguaje natural sobre el
 * texto bruto. NO persiste ni re-renderiza — eso lo decide el caller.
 */
function _createTaskInProject(project, rawText, overrides) {
  overrides = overrides || {};
  // `literal`: el texto se guarda tal cual, sin leer fechas, «p1», «cada
  // 2 días» ni «#lista» (lo usa el campo de Hoy; ver _hoyQuickAddEl).
  const parsed = overrides.literal
    ? { text: String(rawText || "").trim(), dueDate: null, priority: null, recurDays: null }
    : parseNaturalLanguage(rawText);
  const text = capitalizeFirst(parsed.text).slice(0, 120);
  if (!text) return null;

  // En modo simple no se reconoce prioridad por texto ("p1") — solo
  // fecha/repetición. Un `overrides.priority` explícito (p.ej. desde el
  // detalle en modo completo) sigue respetándose.
  const nlPriority = parsed.priority;

  const task = {
    id:         generateId(),
    text:       text,
    comment:    "",
    done:       false,
    priority:   overrides.priority || nlPriority || null,
    dueDate:    overrides.dueDate || parsed.dueDate || null,
    recurDays:  overrides.recurDays || parsed.recurDays || null,
    reminderAt: null,
    timeLogged: 0,
    subtasks:   [],
  };
  project.tasks.unshift(task);
  return task;
}

taskForm.addEventListener("submit", function(event) {
  event.preventDefault();
  // Fallback: si no hay proyecto activo (ej. usuario sale del último proyecto)
  // mandamos la tarea al Inbox automáticamente.
  let project = getActiveProject();
  if (!project) {
    project = projects.find(function(p) { return p.id === INBOX_ID; });
    if (!project) return;
  }
  const created = _createTaskInProject(project, taskInput.value);
  if (!created) return;
  taskInput.value = "";
  _renderNLPreview();
  saveAndRender();
});

// ─── MOBILE FAB ──────────────────────────────────────────────
// El FAB abre la MISMA captura rápida que el atajo de escritorio
// (preview de chips + chuleta de lenguaje natural). En vistas que no
// son de proyecto, la tarea va al Inbox y redirige allí.
//
// Antes abría un bottom-sheet propio (#fab-sheet, con su formulario y
// su backdrop). Al pasar a la captura rápida nadie volvió a llamar a
// `openFabSheet`, así que el panel ya no podía abrirse: se ha retirado
// junto con su markup y su CSS.
if (mobileFab) {
  mobileFab.addEventListener("click", function() {
    if (activeView === "notes") { _nuevaNota(); return; }
    openQuickCapture({ redirectToInbox: true });
  });
}

// Barra de captura flotante de escritorio → misma captura rápida del atajo
var captureBar = document.getElementById("capture-bar");
if (captureBar) {
  captureBar.addEventListener("click", function() {
    if (activeView === "notes") { _nuevaNota(); return; }
    openQuickCapture({ redirectToInbox: activeView !== "project" });
  });
}

// ─── EXPORTAR (workspace completo) ───────────────────────────
exportBtn.addEventListener("click", function() {
  // Un espacio con hábitos pero sin listas también es exportable: antes
  // esta salida temprana solo miraba proyectos.
  if (projects.length === 0 && habits.length === 0 && notasVisibles(notas).length === 0) {
    modalAlert(t("task.nothing_to_export"), "info");
    return;
  }
  // `account` no sirve para restaurar nada: está para que el fichero diga
  // DE QUIÉN es. Con dos cuentas (Google y correo) los backups salían
  // indistinguibles y era imposible saber cuál tenías delante.
  var _u = window.AnsoSync?.getUser?.() ?? null;
  const backup = {
    version: 3,
    exportedAt: new Date().toISOString(),
    account: _u ? { uid: _u.uid, email: _u.email || null } : null,
    projects: projects,
    sections: sections,
    habits: habits,
    activity: actividad,
    // Desde dic-2026. Los ficheros sin este campo se importan igual.
    notas: notasVisibles(notas),
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const dateStr = _localDateISO(new Date());
  link.download = "ansotask-workspace-" + dateStr + ".json";
  link.click();
  URL.revokeObjectURL(url);
});

// ─── IMPORTAR ────────────────────────────────────────────────
importFile.addEventListener("change", async function() {
  const file = importFile.files && importFile.files[0];
  if (!file) return;
  try {
    const content = await file.text();
    const parsed = JSON.parse(content);

    // ── Backup de workspace completo (version 2) ──
    if ((parsed.version === 2 || parsed.version === 3) && Array.isArray(parsed.projects)) {
      const confirmed = await modalConfirm(
        t("backup.restore_confirm"),
        t("backup.restore_title")
      );
      if (!confirmed) return;
      projects = parsed.projects.map(sanitizeProject);
      if (Array.isArray(parsed.sections)) {
        sections = parsed.sections.filter(function(s) {
          return s && typeof s.id === "string" && typeof s.name === "string";
        }).map(function(s) {
          return { id: s.id, name: s.name, collapsed: !!s.collapsed };
        });
        saveSections();
      }
      // Los hábitos llegan desde la versión 3. Un backup v2 no los trae, y
      // entonces no se tocan los que ya haya: `undefined` es "no sé nada
      // de esto", no "está vacío" — mismo criterio que _syncApplyRemote.
      if (Array.isArray(parsed.habits)) {
        habits = sanitizeHabits(parsed.habits);
        saveHabits();
      }
      // El registro de actividad se une con el que haya: restaurar una
      // copia no debe borrar lo hecho desde que se sacó.
      if (Array.isArray(parsed.activity)) {
        actividad = unirActividad(actividad, sanitizeActividad(parsed.activity));
        saveActividad();
      }
      // Las notas se unen con las que haya (gana la versión más reciente de
      // cada una): restaurar una copia no borra las escritas después.
      if (Array.isArray(parsed.notas)) {
        notas = unirNotas(notas, sanitizeNotas(parsed.notas));
        saveNotas();
      }
      // Los backups antiguos traen `standaloneNotes`: se ignoran sin fallar.
      activeProjectId = projects.length > 0 ? projects[0].id : null;
      if (activeProjectId) localStorage.setItem(ACTIVE_KEY, activeProjectId);
      else localStorage.removeItem(ACTIVE_KEY);
      saveProjects();
      renderSidebar();
      activateProject(activeProjectId);
      var secCount = Array.isArray(parsed.sections) ? parsed.sections.length : 0;
      var restoredMsg;
      if (secCount > 0) {
        restoredMsg = t("backup.restored_with_secs")
          .replace("{count}", String(projects.length))
          .replace("{sec}", String(secCount));
      } else {
        restoredMsg = (projects.length === 1 ? t("backup.restored_one") : t("backup.restored_other"))
          .replace("{count}", String(projects.length));
      }
      await modalAlert(restoredMsg, "info");
      return;
    }

    // ── Archivo de tareas sueltas (o backup antiguo de un solo proyecto) ──
    // Se AÑADEN a la lista abierta, tras confirmar. Antes sustituían sus
    // tareas sin preguntar: importar con el Inbox abierto borraba el Inbox
    // entero de un clic, sin forma de deshacerlo.
    const currentProject = getActiveProject();
    const importedTasks = Array.isArray(parsed) ? parsed : parsed.tasks;
    if (!Array.isArray(importedTasks)) {
      await modalAlert(t("backup.invalid_format"), "error");
      return;
    }
    if (!currentProject) {
      await modalAlert(t("backup.need_active"), "error");
      return;
    }
    const nuevas = sanitizeTasks(importedTasks);
    if (!nuevas.length) {
      await modalAlert(t("backup.invalid_format"), "error");
      return;
    }
    const aviso = (nuevas.length === 1 ? t("backup.add_tasks_one") : t("backup.add_tasks_other"))
      .replace("{count}", String(nuevas.length))
      .replace("{list}", escHtml(currentProject.name));
    if (!(await modalConfirm(aviso, t("backup.add_tasks_action")))) return;
    // Importar dos veces el mismo archivo, o uno exportado de aquí mismo,
    // traería ids repetidos: dos tareas con el mismo id se pisarían al
    // editarlas o borrarlas. Las que choquen reciben uno nuevo.
    const usados = new Set();
    projects.forEach(function(p) { p.tasks.forEach(function(tk) { usados.add(tk.id); }); });
    nuevas.forEach(function(tk) {
      if (usados.has(tk.id)) tk.id = generateId();
      usados.add(tk.id);
    });
    currentProject.tasks = currentProject.tasks.concat(nuevas);
    saveAndRender();
  } catch(e) {
    await modalAlert(t("backup.parse_error"), "error");
  } finally {
    importFile.value = "";
  }
});

/**
 * Pantalla «Perfil» (menú) del handoff móvil v1: grupos de filas sobre
 * tarjeta, cada una con su cuadro de color, etiqueta, contador y chevron.
 *
 * Sustituye a la cadena que había —abrir el drawer y, 300 ms después,
 * pulsar por código el botón de perfil de dentro—, que dependía de que la
 * animación hubiera terminado.
 *
 * El nombre, el avatar y el estado de cuenta se leen del DOM que
 * `_updateProfileMenu()` ya mantiene al día, en vez de recalcularlos: así
 * esta pantalla no duplica nada de la lógica de sesión.
 */
function showProfileMenu() {
  const { overlay, sheet } = createSheetBase();
  const txt = function(id, fallback) {
    const el = document.getElementById(id);
    return el && el.textContent.trim() ? el.textContent.trim() : fallback;
  };
  const signedIn = (function() {
    const u = document.getElementById("pf-sync-user");
    return !!(u && !u.hidden);
  })();

  // `edit` añade el lápiz de 44px que el handoff pide en las listas del
  // usuario. Va FUERA del botón de la fila —no se pueden anidar botones— así
  // que la fila se envuelve y el lápiz queda como hermano.
  const fila = function(attrs, color, icon, label, count, edit) {
    const btn = '<button type="button" class="pmenu-row" ' + attrs + ">" +
      '<span class="pmenu-row-ico' + (color ? " pmenu-row-ico--color" : "") + '"' +
        (color ? ' style="background:' + escHtml(color) + '"' : "") + ">" +
        // Un icono que no es de Lucide (el logo de Apple) llega ya en SVG.
        (icon.charAt(0) === "<" ? icon : '<i data-lucide="' + icon + '"></i>') +
      "</span>" +
      '<span class="pmenu-row-label">' + escHtml(label) + "</span>" +
      (count != null ? '<span class="pmenu-row-count">' + count + "</span>" : "") +
      (edit ? "" : '<i data-lucide="chevron-right" class="pmenu-row-chev"></i>') +
    "</button>";
    if (!edit) return btn;
    return '<span class="pmenu-rowwrap">' + btn +
      '<button type="button" class="pmenu-edit" data-edit="' + escHtml(edit) + '"' +
        ' aria-label="' + escHtml(t("project.rename")) + '"><i data-lucide="pencil-line"></i></button>' +
    "</span>";
  };

  const lists = projects.filter(function(p) { return p.id !== INBOX_ID; });
  let html =
    '<div class="pmenu-head">' +
      '<span class="pmenu-avatar' + (_avatarDibujado() ? ' avatar-dibujado' : '') + '">' + _avatarHtml() + "</span>" +
      "<span class='pmenu-id'>" +
        '<span class="pmenu-name">' + escHtml(txt("profile-name", "")) + "</span>" +
        '<span class="pmenu-sub">' + escHtml(txt("profile-sub", "")) + "</span>" +
      "</span>" +
      '<button type="button" class="pmenu-close" data-act="close" aria-label="' + escHtml(t("detail.close")) + '"><i data-lucide="x"></i></button>' +
    "</div>";

  const filaLista = function(p) {
    const pend = p.tasks.filter(function(x) { return !x.done; }).length;
    return fila('data-goto="' + escHtml(p.id) + '"', _projectColor(p), "list", p.name, pend, p.id);
  };

  html += '<p class="pmenu-section-label">' + escHtml(t("pmenu.lists")) + "</p>";

  if (lists.length) {
    html += "<div class='pmenu-group'>" + lists.map(filaLista).join("") + "</div>";
  }

  html += "<div class='pmenu-group'>" +
    fila('data-act="new-list"', null, "plus", t("sidebar.add_list")) +
  "</div>";

  html += "<div class='pmenu-group'>" +
    fila('data-act="settings"', null, "settings", t("profile.settings")) +
    (signedIn
      ? fila('data-act="signout"', null, "log-out", t("profile.signout"))
      : (appleDisponible() ? fila('data-act="signin-apple"', null, iconoApple(), t("profile.signin_apple")) : "") +
        fila('data-act="signin"', null, "log-in", t("profile.signin"))) +
  "</div>";

  sheet.insertAdjacentHTML("beforeend", html);
  sheet.classList.add("modal-sheet--menu");
  if (window.lucide) window.lucide.createIcons({ nodes: [sheet] });

  sheet.addEventListener("click", function(e) {
    const btn = e.target.closest("[data-goto],[data-act],[data-edit]");
    if (!btn) return;
    if (btn.dataset.edit) {
      // El menú completo (renombrar, color, ELIMINAR) — antes
      // solo renombraba, así que en móvil no había forma de borrar una
      // lista. Se ancla al lápiz ANTES de cerrar la hoja: una vez cerrada,
      // el botón sale del DOM y pierde su posición en pantalla.
      const p = projects.find(function(x) { return x.id === btn.dataset.edit; });
      closeSheet(overlay);
      if (p) _abrirHojaLista(p);
      return;
    }
    closeSheet(overlay);
    if (btn.dataset.goto) { activateProject(btn.dataset.goto); return; }
    switch (btn.dataset.act) {
      case "new-list":  startNewProject(); break;
      case "settings":  if (window.openSettingsModal) window.openSettingsModal(); break;
      // Sesión: se llama a la función real, no al botón del drawer. Trae la
      // carga bajo demanda del módulo de sincronización y el tratamiento de
      // popup cerrado / bloqueado / dominio no autorizado.
      case "signin":    if (window.antrackSignIn)  window.antrackSignIn();  break;
      case "signin-apple": if (window.antrackSignInApple) window.antrackSignInApple(); break;
      case "signout":   if (window.antrackSignOut) window.antrackSignOut(); break;
      // "close" no necesita caso: closeSheet(overlay) ya se disparó arriba.
    }
  });

  overlay._cancel = function() { closeSheet(overlay); };
}
window.showProfileMenu = showProfileMenu;

/**
 * La búsqueda dentro de la lista se retiró de Inbox/listas: en móvil ahora
 * vive como destino propio en la barra inferior (#bnav-search-btn), que abre
 * la búsqueda global — la misma que Ctrl+K en escritorio, no una por lista.
 */
function _syncListSearchVisibility() {
  const box = document.getElementById("list-search");
  if (box) box.hidden = true;
}

/**
 * Tema, estilo de fila y detalles/columnas viven en la cabecera de la
 * lista en escritorio (.view-nav-right) y junto a «Filtrar» en móvil
 * (#list-filter-actions, en el cuerpo de la lista). No suben a
 * #mobile-header-right pese al nombre: esa cabecera (.mobile-header, la
 * barra compacta con el logo) está apagada a propósito en móvil —
 * "Ajustes vive en «Perfil»" dice su propio comentario en el CSS—, así
 * que cualquier cosa que se mueva ahí queda invisible. #list-filter-actions
 * cuelga de .tasks-header, que sí se ve en móvil. Se mueven los nodos en
 * vez de duplicarlos para no tener dos botones con el mismo id ni dos
 * estados que sincronizar. Se reevalúa al cruzar el breakpoint, así que
 * redimensionar o girar el teléfono los recoloca.
 */
/**
 * Móvil: las pestañas (Todas/Pendientes/Hechas y Notas/Archivadas, que viven
 * en #list-filter-row, y Tareas/Hábitos en #hoy-tabs) van DENTRO de la caja
 * de la lista, arriba, como pestañas subrayadas (ver «PESTAÑAS SUBRAYADAS»
 * en style.css). Tareas/Hábitos, desde dic-2026, encima de la caja, como
 * pastillas sobre el kraft (ver «TAREAS | HÁBITOS EN PASTILLAS»). En el PC
 * vuelven a su sitio de siempre, encima de la caja.
 */
function _colocarPestanasMovil() {
  var caja = document.querySelector(".task-list-scroll");
  var fila = document.getElementById("list-filter-row");
  var tabs = document.getElementById("hoy-tabs");
  if (!caja || !taskList || !fila || !tabs || !tasksPanel) return;
  if (_esMovil()) {
    // Los filtros (Todas/Pendientes/Hechas, Notas/Archivadas) también van
    // fuera, sobre el kraft, como pastillas (dic-2026).
    if (fila.parentElement !== tasksPanel || fila.nextElementSibling !== caja) tasksPanel.insertBefore(fila, caja);
    // Tareas | Hábitos va fuera de la caja, sobre el kraft, como pastillas
    // (dic-2026); los filtros de las listas siguen dentro.
    if (tabs.parentElement !== tasksPanel || tabs.nextElementSibling !== caja) tasksPanel.insertBefore(tabs, caja);
  } else {
    var chips = document.getElementById("list-chips");
    if (fila.parentElement !== tasksPanel) tasksPanel.insertBefore(fila, chips || caja);
    if (tabs.parentElement !== tasksPanel) tasksPanel.insertBefore(tabs, caja);
  }
}

function _placeRowStyleControl() {
  _colocarPestanasMovil();
  const headerActions = document.querySelector(".tasks-header .view-nav-right");
  const filterActions = document.getElementById("list-filter-actions");
  if (!headerActions || !filterActions) return;
  const enMovil = window.matchMedia("(max-width: 768px)").matches;
  const destino = enMovil ? filterActions : headerActions;

  ["task-prefs-wrap"].forEach(function(id) {
    const el = document.getElementById(id);
    if (el && el.parentElement !== destino) destino.appendChild(el);
  });
  // El de claro/oscuro se queda siempre en la cabecera, junto al buscador:
  // en móvil bajaba con los otros dos a la fila de filtros, donde en modo
  // simple ni siquiera se ve. Cambiar de tema es de todos los días.
  const tema = document.getElementById("theme-toggle-btn");
  if (tema && tema.parentElement !== headerActions) headerActions.appendChild(tema);
}

/**
 * Chips de listas — igual que el prototipo v1: siempre presentes, con «Todas»
 * delante y todas las listas detrás. La activa NO desaparece, se queda
 * marcada, de modo que la fila indica a la vez dónde estás y a dónde puedes ir.
 *
 * Solo en móvil: en escritorio la sidebar está siempre visible y hace este
 * trabajo mejor. En «Hoy» tampoco, porque esa vista no es de una lista.
 */
function _renderListChips() {
  const host = document.getElementById("list-chips");
  if (!host) return;

  // El "+" tiene que verse aunque no haya ninguna lista aún: es la única
  // forma de crear la primera desde el Inbox en móvil.
  const lists = projects.filter(function(p) {
    return p.id !== INBOX_ID;
  });
  if (activeView !== "project") {
    host.hidden = true;
    host.innerHTML = "";
    return;
  }

  // Como la maqueta (movil.html): cada lista con un anillo de 10 puntos en
  // su color (los hechos rellenos), su nombre y «hechas/total». «Todas» es
  // el Inbox, la vista con el pool completo: sin anillo y con lo pendiente
  // de todo.
  const anillo = function(hechas, total, color) {
    var N = 10, k = total ? Math.round(N * hechas / total) : 0, svg = '<svg class="list-chip-anillo" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">';
    for (var i = 0; i < N; i++) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / N;
      svg += '<circle cx="' + (9 + 7 * Math.cos(a)).toFixed(2) + '" cy="' + (9 + 7 * Math.sin(a)).toFixed(2) + '" r="1.45"' +
        (i < k ? ' style="fill:' + escHtml(color) + '"' : ' class="list-chip-anillo-vacio"') + '/>';
    }
    return svg + "</svg>";
  };
  const chip = function(id, name, color, active, cuenta, anilloHtml) {
    return '<button type="button" class="list-chip' + (active ? " list-chip--active" : "") + '"' +
             ' data-chip-target="' + escHtml(id) + '"' +
             (active ? ' aria-current="true"' : "") + ">" +
             (anilloHtml || "") +
             "<span>" + escHtml(name) + "</span>" +
             (cuenta ? '<small class="list-chip-cuenta">' + cuenta + "</small>" : "") +
           "</button>";
  };

  var pendientesTodas = 0;
  projects.forEach(function(p) { (p.tasks || []).forEach(function(tk) { if (!tk.done) pendientesTodas++; }); });
  let html = chip(INBOX_ID, t("filter.all"), null, activeProjectId === INBOX_ID, String(pendientesTodas), "");
  lists.forEach(function(p) {
    var tareas = p.tasks || [];
    var hechas = tareas.filter(function(tk) { return tk.done; }).length;
    var color = p.color || _projectColorFromId(p.id);
    html += chip(p.id, p.name, color, p.id === activeProjectId,
      tareas.length ? hechas + "/" + tareas.length : "", anillo(hechas, tareas.length, color));
  });
  // "+" al final de la fila, como en WhatsApp: crear una lista es un
  // chip más, no un botón aparte en otro sitio.
  html += '<button type="button" class="list-chip list-chip--add" data-chip-add="1" aria-label="' +
    escHtml(t("sidebar.add_list")) + '"><i data-lucide="plus"></i></button>';

  host.innerHTML = html;
  host.hidden = false;
  if (window.lucide) window.lucide.createIcons({ nodes: [host] });
}

/* Búsqueda dentro de la lista que se está viendo (buscador de móvil). Es
   distinta de la búsqueda global de «Perfil»: esta filtra lo visible y no
   navega a ningún sitio. No se persiste a propósito —una búsqueda que
   sobrevive a recargar deja la lista aparentemente vacía sin motivo—. */
let currentQuery = "";

/** Normaliza para comparar sin tildes ni mayúsculas: buscar «formacion»
 *  tiene que encontrar «Formación». */
function _norm(s) {
  // NFD separa la letra de su tilde; el rango del class son los diacríticos
  // combinantes (U+0300–U+036F), que se descartan. El fichero es UTF-8, así
  // que van como caracteres y no como escapes.
  return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function _matchesQuery(task, project) {
  if (!currentQuery) return true;
  const q = _norm(currentQuery);
  if (_norm(task.text).indexOf(q) !== -1 || _norm(task.comment).indexOf(q) !== -1) return true;
  if ((task.links || []).some(function(l) { return _norm(l.title + " " + l.url).indexOf(q) !== -1; })) return true;
  // Como en la búsqueda global (Cmd+K): también por nombre de lista.
  if (project && _norm(project.name).indexOf(q) !== -1) return true;
  return false;
}

/* Iconos de las opciones de filtro. Van en un mapa porque lucide borra
   `data-lucide` del SVG que genera, así que no se pueden leer del DOM.
   Debe seguir a los `data-lucide` de #filter-panel en index.html. */
const FILTER_OPT_ICON = {
  "filter:all":     "list",
  "filter:pending": "circle-dashed",
  "filter:done":    "check-circle-2",
  "filter:overdue": "triangle-alert",
  "filter:today":   "sun",
  "filter:nodate":  "calendar",
  "filter:high":    "flag",
};

/**
 * Traduce #filter-panel a las secciones que espera `sheetPick`. Se lee del
 * DOM en vez de declararlo aparte para que las etiquetas y el estado activo
 * salgan de una sola fuente: si mañana se añade una opción al panel, la hoja
 * la hereda sin tocar nada.
 */
function _filterPanelSections() {
  const panel = document.getElementById("filter-panel");
  if (!panel) return [];
  return Array.prototype.map.call(panel.querySelectorAll(".filter-panel-section"), function(sec) {
    const headEl = sec.querySelector(".filter-panel-label");
    const options = Array.prototype.map.call(sec.querySelectorAll("[data-filter]:not([hidden])"), function(b) {
      const value = "filter:" + b.dataset.filter;
      return {
        value: value,
        icon: FILTER_OPT_ICON[value] || "list",
        label: (b.querySelector("span") || {}).textContent || value,
        active: b.classList.contains("filter-opt--active"),
      };
    });
    return { heading: headEl ? headEl.textContent : "", options: options };
  }).filter(function(s) { return s.options.length > 0; });
}

// ─── FILTROS ─────────────────────────────────────────────────

/**
 * Marca el filtro activo en los DOS sitios donde vive: el segmentado
 * visible de escritorio y las opciones del panel, que se conservan
 * porque de ahí se construye la hoja de filtros de móvil.
 * @param {string} value
 */
function _marcarFiltroActivo(value) {
  document.querySelectorAll("#list-filter-row [data-filter]").forEach(function(b) {
    var on = b.dataset.filter === value;
    b.classList.toggle("filter-opt--active", on);
    // Solo el segmentado es un grupo de pulsación; las del panel son
    // menuitemradio y su estado ya lo lleva la clase.
    if (b.classList.contains("filter-segment")) b.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function applyFilter(value) {
  var antes = _filtroActivoVisible();
  currentFilter = value;
  // El ámbito es la fila entera, no solo el panel: los tres filtros de uso
  // diario viven ahora fuera, como segmentado, y el panel los conserva para
  // la hoja de móvil. Los dos juegos tienen que marcarse a la vez.
  var previo = _filtroAnterior;
  _filtroAnterior = value;
  _marcarFiltroActivo(value);
  _updateFilterTriggerLabel();
  // Como el conmutador de Hoy: el resaltado se desliza hasta el filtro
  // nuevo y la lista entra por el lado hacia el que se va.
  var ahora = _filtroActivoVisible();
  var cambia = ahora && ahora !== antes;
  _filtroViaja = !!cambia;
  renderTasks();
  if (cambia && !_sinAnimarFilas() && taskList) {
    var desdeDerecha = _ordenFiltro(value) > _ordenFiltro(previo);
    taskList.animate([
      { transform: "translateX(" + (desdeDerecha ? 28 : -28) + "px)", opacity: 0.35 },
      { transform: "translateX(0)", opacity: 1 },
    ], { duration: 280, easing: FILA_CURVA });
  }
}
var _filtroAnterior = "all";

/** El filtro marcado en el segmentado de escritorio (uno de los tres o «Otros»). */
function _filtroActivoVisible() {
  var cont = document.getElementById("filter-segments");
  if (!cont) return null;
  var el = cont.querySelector(".filter-segment.filter-opt--active") ||
    cont.querySelector(".filter-trigger-btn.filter-trigger-btn--active");
  return el && el.getClientRects().length ? el : null;
}
window.applyFilter = applyFilter;

function _syncFilterPanel(filter) {
  _filtroAnterior = filter;
  // Marca los DOS juegos de filtros, no solo los del panel: al cambiar de
  // vista el filtro se reinicia a «Todas», y el segmentado de escritorio se
  // quedaba con «Pendientes» resaltado mientras la lista enseñaba todo.
  _marcarFiltroActivo(filter);
  var triggerBtn = document.getElementById("filter-trigger-btn");
  if (triggerBtn) triggerBtn.classList.remove("filter-trigger-btn--active");
  var labelEl = document.getElementById("filter-trigger-label");
  var isDesktop = window.matchMedia("(min-width: 769px)").matches;
  if (labelEl) labelEl.textContent = t(isDesktop ? "filter.trigger_label" : "filter.trigger_label_mobile");
}

function _updateFilterTriggerLabel() {
  var labelEl    = document.getElementById("filter-trigger-label");
  var triggerBtn = document.getElementById("filter-trigger-btn");
  if (!labelEl) return;
  // En escritorio Todas/Pendientes/Hechas ya se leen en el segmentado de al
  // lado: repetirlas aquí es redundante, así que el botón ("Otros") solo
  // cambia de texto para los filtros que NO están en ese segmentado (Hoy,
  // Vencidas, Sin fecha, Importantes). En móvil, sin el segmentado siempre
  // visible, sigue reflejando cualquier filtro activo.
  var isDesktop  = window.matchMedia("(min-width: 769px)").matches;
  var inSegments = currentFilter === "all" || currentFilter === "pending" || currentFilter === "done";
  var parts = [];
  // Antes era un ternario pending/done: con ocho filtros, cualquier otro
  // habría rotulado «Hechas». La clave se deriva del propio valor.
  if (currentFilter !== "all" && !(isDesktop && inSegments)) parts.push(t("filter." + currentFilter));
  if (triggerBtn) triggerBtn.classList.toggle("filter-trigger-btn--active", parts.length > 0);
  var texto = parts.length > 0 ? parts.join(", ") : t(isDesktop ? "filter.trigger_label" : "filter.trigger_label_mobile");
  if (labelEl.textContent === texto) return;
  var habia = labelEl.textContent;
  labelEl.textContent = texto;
  // El nuevo texto entra con un fundido en vez de sustituir al anterior de
  // golpe (no la primera vez, al pintar el botón).
  if (habia && !_sinAnimarFilas()) {
    labelEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
  }
}

// ─── BARRAS DE SCROLL: SOLO AL DESPLAZAR ─────────────────────
// En PC la barra se ve con el ratón encima de la zona o mientras se
// desplaza (ver «BARRAS DE SCROLL SOLO CUANDO HACEN FALTA» en style.css).
// Esta marca cubre el desplazamiento sin el ratón encima (teclado, rueda
// que acaba de salir) y se quita al poco de parar.
document.addEventListener("scroll", function(e) {
  var el = e.target === document ? document.scrollingElement : e.target;
  if (!el || !el.classList) return;
  el.classList.add("desplazando");
  clearTimeout(el._finDesplazar);
  el._finDesplazar = setTimeout(function() { el.classList.remove("desplazando"); }, 900);
}, { capture: true, passive: true });

// ─── RUEDA: SIN «RATÓN ENCIMA» AL DESPLAZAR ──────────────────
// Con la rueda, las filas pasan bajo el cursor y cada una encendía y
// apagaba su resaltado: ahí se iba casi la mitad de los fotogramas. Mientras
// gira, la lista no atiende al ratón (.rueda-girando en style.css); vuelve
// a los 200 ms de parar (con 120 se apagaba entre muesca y muesca). Solo lo
// enciende la rueda: arrastrar una tarea también desplaza, y necesita las filas.
(function() {
  var scroller = document.querySelector(".task-list-scroll");
  if (!scroller) return;
  var fin = null;
  function parar() {
    fin = null;
    scroller.classList.remove("rueda-girando");
  }
  function alargar() {
    clearTimeout(fin);
    fin = setTimeout(parar, 200);
  }
  scroller.addEventListener("wheel", function(e) {
    if (e.ctrlKey || !e.deltaY) return;
    if (!fin) scroller.classList.add("rueda-girando");
    alargar();
  }, { passive: true });
  scroller.addEventListener("scroll", function() { if (fin) alargar(); }, { passive: true });
})();

// ─── STORAGE EVENT ───────────────────────────────────────────
window.addEventListener("storage", function(event) {
  if (event.key === PROJECTS_KEY) {
    projects = loadProjects();
    if (_reactivarRecurrentes()) saveProjects();
    renderSidebar();
    renderTasks();
  }
  // Notas guardadas en otra ventana (la de una nota, en PC): se unen con
  // las de aquí, nota a nota, para no pisarlas al guardar después.
  if (event.key === NOTAS_KEY) {
    notas = unirNotas(notas, loadNotas());
    renderSidebar();
    if (activeView === "notes") renderTasks();
  }
  if (event.key === THEME_KEY) initializeTheme();
  if (event.key === ACCENT_KEY) initializeAccent();
});

// ═══════════════════════════════════════════════════════════════
// FUNCIONES CORE
// ═══════════════════════════════════════════════════════════════

// Expuesto a window para que notifications.js pueda saltar al
// proyecto cuando el usuario pulsa una notificación.
window.activateProject = function(id) { return activateProject(id); };
function activateProject(id) {
  activeView = "project";
  _marcarVistaHoy(false);
  activeProjectId = id;
  if (id) localStorage.setItem(ACTIVE_KEY, id);
  else localStorage.removeItem(ACTIVE_KEY);

  const project = getActiveProject();

  // Sin proyecto —id nulo, o la lista que había abierta se acaba de borrar—
  // ya no hay pantalla de estado vacío que enseñar: caemos en "Hoy", que es
  // la vista por defecto de la app desde el arranque.
  if (!project) {
    localStorage.removeItem(ACTIVE_KEY);
    activateTodayView();
    return;
  }

  if (ctrlBar) ctrlBar.hidden = false;
  if (mobileFab) mobileFab.classList.add("visible");
  tasksPanel.hidden = false;
  // Restauramos el formulario por si veníamos de la vista Hoy.
  if (taskForm) taskForm.style.display = "";
  _mostrarControlesLista();

  // Update mobile header: show project title
  var mobileHeader = document.getElementById("mobile-header");
  var mobileHeaderTitle = document.getElementById("mobile-header-title");
  var mobileHeaderCount = document.getElementById("mobile-header-count");
  if (mobileHeader) {
    mobileHeader.classList.add("mobile-header--project");
    if (mobileHeaderTitle) mobileHeaderTitle.textContent = project.name;
    if (mobileHeaderCount) mobileHeaderCount.textContent =
      project.tasks.filter(function(t) { return !t.done; }).length + " pendientes";
    // Color dot del proyecto delante del título (ancla visual).
    // Mismo hash/explícito que en el sidebar para sistema visual coherente.
    mobileHeader.style.setProperty(
      "--mobile-header-project-color",
      project.color || _projectColorFromId(project.id)
    );
  }

  projectTitleEl.textContent = project.name;
  projectSubtitle.textContent = project.tasks.length + " tarea" + (project.tasks.length !== 1 ? "s" : "");
  _setMobileSubtitle(project.tasks.filter(function(x) { return !x.done; }).length);

  currentFilter = "all";
  _syncFilterPanel("all");

  closeTaskDetail();
  renderSidebar();
  renderTasks();
  // La barra inferior no se sincronizaba al entrar en un proyecto —solo lo
  // hacían Hoy y el calendario—, así que al arrancar en Inbox, o al abrir una
  // lista, ninguna pestaña quedaba marcada.
  if (typeof window.syncBnavActive === "function") window.syncBnavActive();
}

/**
 * Activa la vista virtual "Hoy" — muestra todas las tareas
 * pendientes con dueDate <= hoy de todos los proyectos.
 */
/**
 * Marca si la vista abierta es Hoy: la cabecera con la fecha grande
 * (.ctrl-bar--hoy) y el texto de la barra de captura, «¿Qué cargamos hoy?»
 * en Hoy y «¿Qué cargamos?» en el resto (ahí la tarea no va para hoy).
 * Cambia también el data-i18n del texto, para que un cambio de idioma lo
 * vuelva a traducir con la clave buena.
 * @param {boolean} esHoy
 */
function _marcarVistaHoy(esHoy) {
  if (ctrlBar) ctrlBar.classList.toggle("ctrl-bar--hoy", esHoy);
  // Lo llaman todas las vistas al abrirse: aquí se quita también la marca
  // de Notas, que activateNotesView vuelve a poner, y se cierra la nota
  // abierta en el panel.
  if (ctrlBar) ctrlBar.classList.remove("ctrl-bar--notas");
  // Inbox o una lista: en PC su cabecera lleva la fecha en vez del
  // progreso (ver escritorio-hoja.css). El pie de la lista, quitado de
  // momento, solo sería de esas vistas: las demás lo esconden al abrirse.
  if (ctrlBar) ctrlBar.classList.toggle("ctrl-bar--lista", activeView === "project");
  var pie = document.getElementById("task-list-pie");
  if (pie && activeView !== "project") pie.hidden = true;
  cerrarNotaAbierta(true);
  var txt = document.getElementById("capture-bar-text");
  if (txt) {
    var clave = esHoy ? "capture.bar_hint_today" : "capture.bar_hint";
    txt.setAttribute("data-i18n", clave);
    txt.textContent = t(clave);
  }
}

function activateTodayView() {
  activeView = "today";
  _marcarVistaHoy(true);
  activeProjectId = null;
  localStorage.removeItem(ACTIVE_KEY);

  if (ctrlBar) ctrlBar.hidden = false;
  if (mobileFab) mobileFab.classList.add("visible");
  tasksPanel.hidden = false;
  _mostrarControlesLista();

  // El task-form no aplica en Hoy — ocultar input.
  if (taskForm) taskForm.style.display = "none";

  // Mobile header
  var mobileHeader = document.getElementById("mobile-header");
  var mobileHeaderTitle = document.getElementById("mobile-header-title");
  var mobileHeaderCount = document.getElementById("mobile-header-count");
  if (mobileHeader) mobileHeader.classList.add("mobile-header--project");
  if (mobileHeaderTitle) mobileHeaderTitle.textContent = t("view.today_title");
  if (mobileHeaderCount) mobileHeaderCount.textContent = "";

  document.title = t("view.today_title") + " — AnTrack";
  if (projectTitleEl)  projectTitleEl.textContent  = t("view.today_title");
  if (projectSubtitle) {
    // Fecha larga como en el prototipo: "Sábado, 18 de julio"
    var fecha = new Date().toLocaleDateString(getLang() === "en" ? "en-GB" : "es-ES",
      { weekday: "long", day: "numeric", month: "long" });
    projectSubtitle.textContent = fecha.charAt(0).toUpperCase() + fecha.slice(1);
  }
  if (projectSubtitleM) {
    // En móvil, la fecha con el mes abreviado: "Miércoles, 12 ago".
    // Sin esto el subtítulo se quedaba con el «N pendientes» de la lista
    // que estuviera abierta antes, porque solo se escribe al abrir una.
    var fechaM = new Date().toLocaleDateString(getLang() === "en" ? "en-GB" : "es-ES",
      { weekday: "long", day: "numeric", month: "short" });
    projectSubtitleM.textContent = fechaM.charAt(0).toUpperCase() + fechaM.slice(1);
  }

  currentFilter = "all";
  _syncFilterPanel("all");

  closeTaskDetail();
  renderSidebar();
  renderTasks();
  if (typeof window.syncBnavActive === "function") window.syncBnavActive();
}

/**
 * Activa la vista virtual "Hábitos": todos los hábitos, los que tocan hoy
 * arriba. Monta sobre el mismo panel y la misma lista que Hoy en vez de un
 * panel propio, así que filas, casillas y animaciones son las mismas sin
 * duplicar nada. El subtítulo con el número de hábitos lo escribe
 * renderHabitsView, porque cambia cada vez que se crea o se borra uno.
 */
function activateHabitsView() {
  activeView = "habits";
  _marcarVistaHoy(false);
  activeProjectId = null;
  localStorage.removeItem(ACTIVE_KEY);

  if (ctrlBar) ctrlBar.hidden = false;
  if (mobileFab) mobileFab.classList.add("visible");
  tasksPanel.hidden = false;
  _mostrarControlesLista();

  if (taskForm) taskForm.style.display = "none";

  var mobileHeader = document.getElementById("mobile-header");
  var mobileHeaderTitle = document.getElementById("mobile-header-title");
  var mobileHeaderCount = document.getElementById("mobile-header-count");
  if (mobileHeader) mobileHeader.classList.add("mobile-header--project");
  if (mobileHeaderTitle) mobileHeaderTitle.textContent = t("sidebar.habits");
  if (mobileHeaderCount) mobileHeaderCount.textContent = "";

  document.title = t("sidebar.habits") + " — AnTrack";
  if (projectTitleEl) projectTitleEl.textContent = t("sidebar.habits");

  // Todas/Pendientes/Hechas filtran tareas; aquí no hay ninguna.
  currentFilter = "all";
  _syncFilterPanel("all");

  closeTaskDetail();
  renderSidebar();
  renderTasks();
  if (typeof window.syncBnavActive === "function") window.syncBnavActive();
}


/**
 * Vista virtual "Actividad": lo completado (tareas y hábitos) con su día y
 * hora, de los últimos 90 días. Monta sobre el mismo panel y lista que
 * Hábitos; el contenido lo pinta renderActivityView.
 */
function activateActivityView() {
  // La Actividad es de Pro (pro/pro.js): sin él, la hoja de Pro y la vista
  // de antes se queda como estaba.
  if (bloqueado("actividad")) {
    abrirHojaPro("actividad");
    return;
  }
  activeView = "activity";
  _marcarVistaHoy(false);
  activeProjectId = null;
  localStorage.removeItem(ACTIVE_KEY);

  if (ctrlBar) ctrlBar.hidden = false;
  // Aquí no se crea nada: el «+» crearía una tarea que no se vería.
  if (mobileFab) mobileFab.classList.remove("visible");
  tasksPanel.hidden = false;
  _mostrarControlesLista();

  if (taskForm) taskForm.style.display = "none";

  var mobileHeader = document.getElementById("mobile-header");
  var mobileHeaderTitle = document.getElementById("mobile-header-title");
  var mobileHeaderCount = document.getElementById("mobile-header-count");
  if (mobileHeader) mobileHeader.classList.add("mobile-header--project");
  if (mobileHeaderTitle) mobileHeaderTitle.textContent = t("sidebar.activity");
  if (mobileHeaderCount) mobileHeaderCount.textContent = "";

  document.title = t("sidebar.activity") + " — AnTrack";
  if (projectTitleEl) projectTitleEl.textContent = t("sidebar.activity");

  currentFilter = "all";
  _syncFilterPanel("all");

  closeTaskDetail();
  renderSidebar();
  renderTasks();
  if (typeof window.syncBnavActive === "function") window.syncBnavActive();
}

/** Pestaña de la vista Notas: "notas" o "archivadas" (no se guarda). */
var _notasPestana = "notas";

/**
 * Vista Notas (dic-2026, maqueta «hormiga»): tarjetas en columnas, con las
 * fijadas arriba, y la pestaña de archivadas. La pinta notas/ui.js.
 */
function activateNotesView() {
  activeView = "notes";
  _marcarVistaHoy(false);
  if (ctrlBar) ctrlBar.classList.add("ctrl-bar--notas");
  activeProjectId = null;
  localStorage.removeItem(ACTIVE_KEY);

  if (ctrlBar) ctrlBar.hidden = false;
  // Aquí el «+» crea una nota (ver el clic de mobileFab).
  if (mobileFab) mobileFab.classList.add("visible");
  tasksPanel.hidden = false;
  _mostrarControlesLista();
  if (taskForm) taskForm.style.display = "none";
  // La barra de captura del PC también crea notas aquí.
  var txt = document.getElementById("capture-bar-text");
  if (txt) { txt.setAttribute("data-i18n", "notas.capture_hint"); txt.textContent = t("notas.capture_hint"); }

  document.title = t("notas.title") + " — AnTrack";
  if (projectTitleEl) projectTitleEl.textContent = t("notas.title");
  if (projectSubtitle) projectSubtitle.textContent = t("notas.sub");
  if (projectSubtitleM) projectSubtitleM.textContent = t("notas.sub");

  currentFilter = "all";
  _syncFilterPanel("all");
  closeTaskDetail();
  renderSidebar();
  renderTasks();
  if (typeof window.syncBnavActive === "function") window.syncBnavActive();
}
window.activateNotesView = activateNotesView;

/** Lo que notas/ui.js necesita de aquí (datos, listas, tareas, avisos). */
function _notasCtx() {
  return {
    t: t,
    escHtml: escHtml,
    lang: getLang(),
    notas: function() { return notas; },
    notaNueva: function() {
      var ahora = new Date().toISOString();
      return { id: (_NOTA_VENTANA && _NOTA_VENTANA.nueva) ? _NOTA_VENTANA.id : generateId(), title: "", body: "", listId: null, pinned: false, archived: false, createdAt: ahora, updatedAt: ahora };
    },
    /** Aplica cambios a una nota (o la crea), con la fecha de ahora. */
    guardar: function(nota, cambios) {
      var n = Object.assign({}, nota, cambios, { updatedAt: new Date().toISOString() });
      var i = notas.findIndex(function(x) { return x.id === n.id; });
      if (i >= 0) notas[i] = n; else notas.unshift(n);
      saveNotas();
      if (_NOTA_VENTANA) document.title = (n.title || t("notas.title")) + " — AnTrack";
      return n;
    },
    /** Borrar deja una lápida (ver notas/model.js). */
    borrar: function(id) {
      var i = notas.findIndex(function(x) { return x.id === id; });
      if (i < 0) return;
      notas[i] = Object.assign({}, notas[i], { deleted: true, updatedAt: new Date().toISOString() });
      saveNotas();
    },
    lista: function(id) { return projects.find(function(p) { return p.id === id; }) || null; },
    listas: function() { return projects; },
    nombreLista: function(p) { return p.id === INBOX_ID ? t("sidebar.inbox") : p.name; },
    colorLista: function(p) { return _projectColor(p); },
    tareaDe: function(id) {
      for (var i = 0; i < projects.length; i++) {
        var tk = (projects[i].tasks || []).find(function(x) { return x.id === id; });
        if (tk) return { task: tk, project: projects[i] };
      }
      return null;
    },
    /** «Pasar a tarea»: en la lista de la nota, o en el Inbox. */
    crearTarea: function(texto, listId) {
      var p = (listId && projects.find(function(x) { return x.id === listId; })) ||
        projects.find(function(x) { return x.id === INBOX_ID; });
      if (!p) return null;
      var tk = _createTaskInProject(p, texto, { literal: true });
      if (!tk) return null;
      saveProjects();
      renderSidebar();
      return { task: tk, project: p };
    },
    /** Completa (o reabre) la tarea de una casilla, como al marcarla en su lista. */
    marcarTarea: function(id, done) {
      var r = this.tareaDe(id);
      if (!r || r.task.done === done) return;
      r.task.done = done;
      _logCompletado(r.task, done);
      saveAndRender();
    },
    toast: _showQuickToast,
    confirmar: modalConfirm,
    /** PC: la nota en la columna derecha, en lugar del detalle de tarea. */
    /** PC: cada nota en su ventana (ver _abrirNotaEnVentana). */
    abrirEnVentana: _abrirNotaEnVentana,
    panelNota: {
      abrir: function() {
        if (_NOTA_VENTANA) return document.getElementById("nota-ventana");
        var wrap = _detailPanelEls.wrap, host = document.getElementById("nota-panel");
        if (!wrap || !host) return null;
        if (openDetailTaskId || openDetailHabitId) closeTaskDetail();
        host.innerHTML = "";
        host.className = "nota-panel";
        wrap.classList.add("task-detail-wrap--open", "task-detail-wrap--nota");
        return host;
      },
      cerrar: function(paraOtra) {
        if (_NOTA_VENTANA) { if (!paraOtra) window.close(); return; }
        var host = document.getElementById("nota-panel");
        if (host) { host.innerHTML = ""; host.className = "nota-panel"; }
        if (paraOtra) return;
        var wrap = _detailPanelEls.wrap;
        if (wrap) wrap.classList.remove("task-detail-wrap--open", "task-detail-wrap--nota");
      },
    },
    // La ventana de una nota es estrecha, pero no es el móvil.
    esMovil: function() { return !_NOTA_VENTANA && _esMovil(); },
    repintar: function() { renderSidebar(); if (activeView === "notes") renderTasks(); },
  };
}

/** Pinta la vista Notas en la lista y las pestañas en la fila de filtros. */
function renderNotasView() {
  taskList.innerHTML = "";
  taskList.classList.remove("task-list--hoy", "task-list--grupos", "task-list--project", "task-list--actividad");
  _removeHoyHeaderExtra();
  var vivas = notasVisibles(notas);
  var nNotas = vivas.filter(function(n) { return !n.archived; }).length;
  var nArch = vivas.length - nNotas;
  var fila = document.getElementById("list-filter-row");
  if (fila) {
    var pest = document.createElement("div");
    pest.className = "filter-segments notas-pestanas";
    pest.id = "notas-pestanas";
    pest.setAttribute("role", "group");
    pest.innerHTML = [["notas", t("notas.title"), nNotas], ["archivadas", t("notas.tab_archived"), nArch]].map(function(x) {
      var on = _notasPestana === x[0];
      return '<button type="button" class="filter-segment' + (on ? " filter-opt--active" : "") + '" data-notas-pestana="' + x[0] + '" aria-pressed="' + on + '">' +
        '<span>' + escHtml(x[1]) + '</span><small class="notas-pestana-n">' + x[2] + '</small></button>';
    }).join("");
    pest.addEventListener("click", function(e) {
      var b = e.target.closest("[data-notas-pestana]");
      if (!b || b.dataset.notasPestana === _notasPestana) return;
      _notasPestana = b.dataset.notasPestana;
      renderTasks();
    });
    fila.appendChild(pest);
  }
  pintarVistaNotas(taskList, _notasCtx(), _notasPestana);
}

/** Abre una nota desde el buscador: va a Notas (o a Archivadas) y la abre. */
function _abrirNotaPorId(id) {
  var nota = notas.find(function(n) { return n.id === id && !n.deleted; });
  if (!nota) return;
  _notasPestana = nota.archived ? "archivadas" : "notas";
  activateNotesView();
  abrirNota(nota, _notasCtx());
}

/** Abre una nota nueva (el «+» y la barra de captura en la vista Notas). */
function _nuevaNota() { abrirNota(null, _notasCtx()); }
window._repintarNotas = function() { renderSidebar(); if (activeView === "notes") renderTasks(); };

/** Filtros de la vista Actividad (no se guardan: al volver, todo). */
var _actTipo  = "";     // "" | "tarea" | "habito"
var _actDias  = 30;     // 7 | 30 | 90
var _actLista = "";     // nombre de lista, o "" = todas

function _actLocale() { return getLang() === "en" ? "en-GB" : "es-ES"; }

/**
 * Pinta la vista Actividad: controles arriba y un bloque por día, con la
 * misma sección que Hoy (cabecera con icono y contador) y una fila por
 * completado.
 */
function renderActivityView() {
  taskList.innerHTML = "";
  taskList.classList.remove("task-list--project", "task-list--grupos");
  taskList.classList.add("task-list--hoy", "task-list--actividad");
  _removeHoyHeaderExtra();

  var ahora = Date.now();
  var todos = actividadVisible(actividad, { dias: 90 }, ahora);
  var filtrados = actividadVisible(actividad, {
    tipo: _actTipo || undefined, dias: _actDias, lista: _actLista || undefined,
  }, ahora);

  var resumen = t("act.subtitle")
    .replace("{n}", String(_actDias))
    .replace("{count}", _plural(filtrados.length, "act.count_one", "act.count_other"));
  if (projectSubtitle) projectSubtitle.textContent = resumen;
  if (projectSubtitleM) projectSubtitleM.textContent = resumen;

  // ── Controles: tipo · periodo · lista ──
  var listas = [];
  todos.forEach(function(e) { if (e.tipo === "tarea" && e.lista && listas.indexOf(e.lista) < 0) listas.push(e.lista); });
  listas.sort(function(a, b) { return a.localeCompare(b); });
  if (_actLista && listas.indexOf(_actLista) < 0) _actLista = "";

  // Color de cada lista, del evento más reciente que la nombra.
  var colorDe = {};
  todos.forEach(function(e) { if (e.lista && !(e.lista in colorDe)) colorDe[e.lista] = e.color || ""; });

  // Mismos segmentados que los filtros de una lista (Todas · Pendientes ·
  // Hechas).
  var seg = function(grupo, valor, actual, etiqueta) {
    var on = valor === actual;
    return '<button type="button" class="act-seg-btn' + (on ? " act-seg-btn--on" : "") + '"' +
      ' data-act-' + grupo + '="' + valor + '" aria-pressed="' + on + '">' + escHtml(etiqueta) + '</button>';
  };
  var conListas = listas.length > 1 && _actTipo !== "habito";
  // En PC van en la caja de filtros, donde una lista lleva Todas ·
  // Pendientes · Hechas; en móvil esa fila no se ve y van arriba de la
  // lista.
  var filaFiltros = isSimpleMobile() ? null : document.getElementById("list-filter-row");
  var ctrl = document.createElement(filaFiltros ? "div" : "li");
  ctrl.className = "act-controles";
  ctrl.innerHTML =
    '<div class="act-seg" role="group" aria-label="' + escHtml(t("act.type_label")) + '">' +
      seg("tipo", "", _actTipo, t("act.all")) + seg("tipo", "tarea", _actTipo, t("act.tasks")) + seg("tipo", "habito", _actTipo, t("act.habits")) +
    '</div>' +
    '<div class="act-seg" role="group" aria-label="' + escHtml(t("act.range_label")) + '">' +
      [7, 30, 90].map(function(n) { return seg("dias", String(n), String(_actDias), t("act.days").replace("{n}", String(n))); }).join("") +
    '</div>' +
    // Lista: el mismo botón y desplegable que «Lista» en el detalle de
    // una tarea (punto de color, nombre y ✓ en la elegida).
    (conListas
      ? '<div class="act-seg act-lista-campo">' +
          '<button type="button" class="act-seg-btn act-lista-btn' + (_actLista ? " act-seg-btn--on" : "") + '" aria-haspopup="listbox"' +
            ' aria-label="' + escHtml(t("act.list_label")) + '">' +
            '<span class="act-lista-btn-punto"' + (_actLista && colorDe[_actLista] ? ' style="background:' + escHtml(colorDe[_actLista]) + '"' : "") + '></span>' +
            '<span>' + escHtml(_actLista || t("act.all_lists")) + '</span>' +
            '<i data-lucide="chevron-down"></i>' +
          '</button>' +
        '</div>'
      : "");
  ctrl.addEventListener("click", function(e) {
    var b = e.target.closest("button");
    if (!b || b.closest(".field-popover")) return;
    if (b.classList.contains("act-lista-btn")) {
      var campo = b.closest(".act-lista-campo");
      _openFieldPopover(campo, b, "down", function(pop, close) {
        pop.classList.add("act-lista-pop");
        var fila = function(valor, nombre, color) {
          var activa = valor === _actLista;
          return '<button type="button" class="field-popover-row' + (activa ? " active" : "") + '" data-act-lista="' + escHtml(valor) + '"' +
              (color ? ' style="--dot-color:' + escHtml(color) + '"' : "") + '>' +
            '<span class="field-popover-row-dot"' + (valor ? "" : ' data-todas="1"') + '></span>' +
            '<span class="field-popover-row-label">' + escHtml(nombre) + '</span>' +
            (activa ? '<i data-lucide="check"></i>' : "") +
          '</button>';
        };
        pop.innerHTML = '<div class="field-popover-list">' +
          fila("", t("act.all_lists"), "") +
          listas.map(function(n) { return fila(n, n, colorDe[n]); }).join("") +
        '</div>';
        pop.querySelectorAll("[data-act-lista]").forEach(function(opcion) {
          opcion.addEventListener("click", function() {
            var valor = opcion.dataset.actLista;
            close();
            if (valor === _actLista) return;
            _actLista = valor;
            renderTasks();
          });
        });
      });
      return;
    }
    if (b.dataset.actTipo !== undefined) { _actTipo = b.dataset.actTipo; if (_actTipo === "habito") _actLista = ""; }
    else if (b.dataset.actDias) _actDias = parseInt(b.dataset.actDias, 10);
    else return;
    renderTasks();
  });
  if (filaFiltros) filaFiltros.appendChild(ctrl);
  else taskList.appendChild(ctrl);

  // ── Un bloque por día ──
  var grupos = actividadPorDia(filtrados);
  if (!grupos.length) {
    var vacio = document.createElement("li");
    vacio.className = "act-vacio";
    vacio.innerHTML = '<i data-lucide="history"></i>' +
      '<p class="act-vacio-titulo">' + escHtml(t(todos.length ? "act.empty_filtered" : "act.empty_title")) + '</p>' +
      (todos.length ? "" : '<p class="act-vacio-texto">' + escHtml(t("act.empty_body")) + '</p>');
    taskList.appendChild(vacio);
  }
  grupos.forEach(function(g) {
    var sec = _hoySectionEl("activity", etiquetaDia(g.dia, ahora, _actLocale(), t), String(g.eventos.length), null, null);
    sec.list.innerHTML = g.eventos.map(function(e) { return filaActividadHTML(e, _actLocale(), t); }).join("");
    taskList.appendChild(sec.li);
  });

  if (window.lucide) lucide.createIcons();
}

/**
 * Pinta los items fijos al tope de la sidebar: vista "Hoy" + proyecto Inbox.
 * Se redibujan en cada renderSidebar().
 */
function renderPinnedItems(inboxProject) {
  // ── Item "Hoy" — vista virtual ─────────────────────────────────
  var today = _localDateISO(new Date());
  var todayCount = 0;
  projects.forEach(function(p) {
    (p.tasks || []).forEach(function(t) {
      if (!t.done && t.dueDate && t.dueDate <= today) todayCount++;
    });
  });

  var hoy = document.createElement("li");
  hoy.className = "project-item project-item-pinned project-item-today" +
    (activeView === "today" ? " active" : "");
  hoy.innerHTML =
    '<div class="project-item-top">' +
      '<span class="project-item-icon project-item-icon--system"><i data-lucide="calendar"></i></span>' +
      '<span class="project-item-name">' + t("sidebar.today") + '</span>' +
      (todayCount > 0 ? '<span class="project-item-count">' + todayCount + '</span>' : "") +
    '</div>';
  hoy.addEventListener("click", function() { activateTodayView(); });
  hoy.addEventListener("contextmenu", function(e) {
    e.preventDefault();
    e.stopPropagation();
    showTodayMenu(e.clientX, e.clientY);
  });
  projectListEl.appendChild(hoy);

  // ── Item "Hábitos" — vista virtual ─────────────────────────────
  // El contador es lo que QUEDA por marcar hoy, no el total de hábitos:
  // igual que Hoy, la píldora avisa de algo pendiente, y a cero se va.
  var habitosPendientes = _habitosPendientesHoy(today);
  var hab = document.createElement("li");
  hab.className = "project-item project-item-pinned project-item-habits" +
    (activeView === "habits" ? " active" : "");
  hab.innerHTML =
    '<div class="project-item-top">' +
      '<span class="project-item-icon project-item-icon--system"><i data-lucide="sprout"></i></span>' +
      '<span class="project-item-name">' + t("sidebar.habits") + '</span>' +
      (habitosPendientes > 0 ? '<span class="project-item-count">' + habitosPendientes + '</span>' : "") +
    '</div>';
  hab.addEventListener("click", function() { activateHabitsView(); });
  projectListEl.appendChild(hab);

  // ── Item Inbox — proyecto real, fijado ─────────────────────────
  if (inboxProject) {
    // El Inbox muestra el pool completo → su contador también.
    var pending = 0;
    projects.forEach(function(p) {
      (p.tasks || []).forEach(function(t) { if (!t.done) pending++; });
    });
    var inbox = document.createElement("li");
    inbox.className = "project-item project-item-pinned project-item-inbox" +
      (activeView === "project" && activeProjectId === INBOX_ID ? " active" : "");
    inbox.dataset.projectId = INBOX_ID;
    inbox.innerHTML =
      '<div class="project-item-top">' +
        '<span class="project-item-icon project-item-icon--system"><i data-lucide="inbox"></i></span>' +
        '<span class="project-item-name">' + t("sidebar.inbox") + '</span>' +
        (pending > 0 ? '<span class="project-item-count">' + pending + '</span>' : "") +
      '</div>';
    inbox.addEventListener("click", function() { activateProject(INBOX_ID); });
    inbox.addEventListener("contextmenu", function(e) {
      e.preventDefault();
      e.stopPropagation();
      showInboxMenu(inboxProject, e.clientX, e.clientY);
    });

    inbox.addEventListener("dragover", function(e) {
      if (!_aceptaTareaArrastrada(inboxProject)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      inbox.classList.add("project-task-drop-target");
    });
    inbox.addEventListener("dragleave", function(e) {
      if (!inbox.contains(e.relatedTarget)) {
        inbox.classList.remove("project-task-drop-target");
      }
    });
    inbox.addEventListener("drop", function(e) {
      inbox.classList.remove("project-task-drop-target");
      if (!_aceptaTareaArrastrada(inboxProject)) return;
      e.preventDefault();
      _soltarTareaEnLista(inboxProject);
    });

    projectListEl.appendChild(inbox);
  }

  // ── Item "Actividad" — vista virtual (registro de completados) ──
  var act = document.createElement("li");
  act.className = "project-item project-item-pinned project-item-activity" +
    (activeView === "activity" ? " active" : "");
  act.innerHTML =
    '<div class="project-item-top">' +
      '<span class="project-item-icon project-item-icon--system"><i data-lucide="history"></i></span>' +
      '<span class="project-item-name">' + t("sidebar.activity") + '</span>' +
      (bloqueado("actividad") ? candadoPro() : "") +
    '</div>';
  act.addEventListener("click", function() { activateActivityView(); });

  // ── Item "Notas" ──
  var notasItem = document.createElement("li");
  notasItem.className = "project-item project-item-pinned project-item-notas" +
    (activeView === "notes" ? " active" : "");
  var nNotasSide = notasVisibles(notas).filter(function(n) { return !n.archived; }).length;
  notasItem.innerHTML =
    '<div class="project-item-top">' +
      '<span class="project-item-icon project-item-icon--system"><i data-lucide="notebook-pen"></i></span>' +
      '<span class="project-item-name">' + t("notas.title") + '</span>' +
      (nNotasSide ? '<span class="project-item-count">' + nNotasSide + '</span>' : '') +
    '</div>';
  notasItem.addEventListener("click", function() { activateNotesView(); });
  // Notas antes que Actividad: se usan más a diario.
  projectListEl.appendChild(notasItem);
  projectListEl.appendChild(act);

  // ── Separador visual ───────────────────────────────────────────
  var sep = document.createElement("li");
  sep.className = "project-pinned-sep";
  sep.setAttribute("aria-hidden", "true");
  projectListEl.appendChild(sep);
}


// ── Creación inline en la sidebar, al estilo del prototipo v1: un botón
//    "+ Añadir lista" que se convierte en un input en línea; Enter confirma,
//    Escape o blur cancela. ─────────────────────────────────────────────
var _addingList = false; // input de "+ Añadir lista" activo

/** Título de sección dentro de #project-list (Vistas, Listas...). */
function _sidebarSectionLabel(text) {
  var li = document.createElement("li");
  li.className = "sidebar-section-label";
  li.textContent = text;
  return li;
}

/** Botón "+ Añadir lista". */
function _sidebarAddButton(opts) {
  var li = document.createElement("li");
  li.className = "sidebar-add-btn sidebar-add-btn--group";
  li.innerHTML = '<i data-lucide="plus"></i><span></span>';
  li.querySelector("span").textContent = opts.label;
  li.addEventListener("click", function(e) { e.stopPropagation(); opts.onClick(); });
  return li;
}

// ── «Mostrar más» en las listas de la barra lateral ─────────────
// Con muchas listas la barra se hacía larguísima: se enseñan las primeras
// (_listasMax) y un botón para desplegar el resto. Solo aparece a partir
// de dos ocultas (un «Mostrar 1 más» ocupa lo mismo que la propia lista).
// La lista abierta se ve siempre, aunque esté entre las ocultas. Lo
// desplegado se recuerda en este dispositivo.
//
// Funciones y no variables de nivel superior con valor: el primer pintado
// de la barra llega antes de que se evalúen, y saldrían undefined.
function _listasMax() { return 6; }
function _listasTodasKey() { return "antrack-sidebar-listas-todas"; }
var _listasTodas;
function _leerListasTodas() {
  if (_listasTodas === undefined) {
    try { _listasTodas = localStorage.getItem(_listasTodasKey()) === "1"; } catch (_) { _listasTodas = false; }
  }
  return _listasTodas;
}
/** Ids de las listas que acaban de aparecer al desplegar (para animarlas). */
var _listasReveladas;

function _listasVisibles(listas) {
  if (_leerListasTodas() || listas.length <= _listasMax() + 1) return listas;
  return listas.filter(function(p, i) {
    return i < _listasMax() || (activeView === "project" && p.id === activeProjectId);
  });
}

function _setListasTodas(todas) {
  _listasTodas = todas;
  try {
    if (todas) localStorage.setItem(_listasTodasKey(), "1");
    else localStorage.removeItem(_listasTodasKey());
  } catch (_) { /* sin almacenamiento: solo dura la sesión */ }
}

function _sidebarMasListasBtn(ocultas) {
  var li = document.createElement("li");
  li.className = "sidebar-add-btn sidebar-more-btn";
  li.setAttribute("role", "button");
  li.tabIndex = 0;
  var abierto = _leerListasTodas();
  li.setAttribute("aria-expanded", String(abierto));
  li.innerHTML = '<i data-lucide="' + (abierto ? "chevron-up" : "chevron-down") + '"></i><span></span>';
  li.querySelector("span").textContent = abierto
    ? t("sidebar.show_less")
    : t("sidebar.show_more").replace("{n}", String(ocultas));
  function alternar() {
    var filas = projectListEl.querySelectorAll(".project-item[data-project-id]:not(.project-item-pinned)");
    var debajo = _posicionesBajoListas();
    if (!_leerListasTodas()) {
      // Desplegar: las nuevas ocupan su sitio de una vez y aparecen con un
      // fundido; lo de debajo se desliza hasta su nuevo sitio.
      var antes = {};
      filas.forEach(function(el) { antes[el.dataset.projectId] = true; });
      _setListasTodas(true);
      _listasReveladas = { antes: antes, debajo: debajo };
      renderSidebar();
      return;
    }
    // Plegar: las que se ocultan se desvanecen en su sitio, y después lo de
    // debajo sube deslizándose a ocupar el hueco.
    var reales = projects.filter(function(p) { return p.id !== INBOX_ID; });
    _setListasTodas(false);
    var quedan = {};
    _listasVisibles(reales).forEach(function(p) { quedan[p.id] = true; });
    var salen = Array.prototype.filter.call(filas, function(el) { return !quedan[el.dataset.projectId]; });
    if (!salen.length || _sidebarSinAnimar()) { renderSidebar(); return; }
    // Las que se van se apagan rápido y, casi a la vez, lo de debajo sube
    // con un arranque suave: cuando el botón llega a una lista, ya no queda
    // texto con el que pisarse. Al terminar, el repintado lo deja todo en
    // su sitio sin más movimiento.
    var curva = "cubic-bezier(0.45, 0, 0.2, 1)";
    var DUR = 260;
    var hueco = 0;
    salen.forEach(function(el) {
      hueco += el.offsetHeight;
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: "ease-out", fill: "forwards" });
    });
    var ultima = null;
    projectListEl.querySelectorAll(".sidebar-more-btn, .sidebar-add-btn--group, .sidebar-add-input").forEach(function(el) {
      ultima = el.animate([{ transform: "translateY(0)" }, { transform: "translateY(" + (-hueco) + "px)" }],
        { duration: DUR, delay: 50, easing: curva, fill: "forwards" });
    });
    var flecha = li.querySelector("svg");
    if (flecha) flecha.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(180deg)" }], { duration: DUR, easing: curva, fill: "forwards" });
    (ultima || salen[0].getAnimations()[0]).onfinish = function() {
      _listasReveladas = null;
      renderSidebar();
    };
  }
  li.addEventListener("click", function(e) { e.stopPropagation(); alternar(); });
  li.addEventListener("keydown", function(e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); alternar(); }
  });
  // Arrastrando una tarea: pasar por encima despliega, para poder soltarla
  // en una lista oculta.
  li.addEventListener("dragover", function(e) {
    if (_leerListasTodas()) return;
    e.preventDefault();
    _setListasTodas(true);
    _listasReveladas = null;
    renderSidebar();
  });
  return li;
}

/** Dónde está cada pieza de debajo, con offsetTop (a salvo del zoom). */
function _posicionesBajoListas() {
  var pos = {};
  projectListEl.querySelectorAll(".sidebar-more-btn, .sidebar-add-btn--group, .sidebar-add-input").forEach(function(el) {
    pos[el.classList.contains("sidebar-more-btn") ? "mas" : "anadir"] = el.offsetTop;
  });
  return pos;
}

/**
 * Tras desplegar o plegar: las listas que acaban de aparecer entran con
 * un fundido escalonado (sin cambiar de alto: nacer aplastadas montaba
 * el texto de unas sobre otras), y lo de debajo se desliza desde donde
 * estaba en un solo movimiento en vez de ir a saltos.
 */
function _animarListasReveladas() {
  var estado = _listasReveladas;
  _listasReveladas = null;
  if (!estado || _sidebarSinAnimar()) return;
  var curva = "cubic-bezier(0.2, 0.8, 0.2, 1)";
  var ahora = _posicionesBajoListas();
  var DUR = 280;
  if (estado.antes) {
    // El botón baja desde donde estaba: cada lista nueva aparece cuando el
    // botón ya ha pasado por su sitio, para no dejar hueco vacío detrás ni
    // asomar por delante de él.
    var desde = estado.debajo.mas != null ? estado.debajo.mas : estado.debajo.anadir;
    var hasta = ahora.mas != null ? ahora.mas : ahora.anadir;
    var recorrido = Math.max(1, (hasta || 0) - (desde || 0));
    projectListEl.querySelectorAll(".project-item[data-project-id]:not(.project-item-pinned)").forEach(function(el) {
      if (estado.antes[el.dataset.projectId]) return;
      var f = Math.min(1, Math.max(0, (el.offsetTop - desde) / recorrido));
      // La curva del botón corre al principio: se corrige con una raíz para
      // que el retraso siga a su posición y no al tiempo.
      el.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: 160, delay: Math.round(Math.pow(f, 1.8) * DUR * 0.6), easing: "ease-out", fill: "backwards" });
    });
  }
  projectListEl.querySelectorAll(".sidebar-more-btn, .sidebar-add-btn--group, .sidebar-add-input").forEach(function(el) {
    var clave = el.classList.contains("sidebar-more-btn") ? "mas" : "anadir";
    if (estado.debajo[clave] == null || ahora[clave] == null) return;
    var delta = estado.debajo[clave] - ahora[clave];
    if (!delta) return;
    el.animate([{ transform: "translateY(" + delta + "px)" }, { transform: "translateY(0)" }],
      { duration: DUR, easing: curva });
  });
  // La flecha del botón da media vuelta en vez de cambiar de golpe.
  // Al desplegar, la flecha da media vuelta (al plegar ya la dio antes del
  // repintado).
  var flecha = estado.antes && projectListEl.querySelector(".sidebar-more-btn svg");
  if (flecha) {
    flecha.animate([{ transform: "rotate(180deg)" }, { transform: "rotate(0deg)" }],
      { duration: DUR, easing: curva });
  }
}

/** Input inline para crear una lista. */
function _sidebarInlineInput(opts) {
  var li = document.createElement("li");
  li.className = "sidebar-add-input";
  var input = document.createElement("input");
  input.type = "text";
  input.className = "sidebar-add-input-field";
  input.placeholder = opts.placeholder || "";
  input.maxLength = 60;
  var done = false;
  var commit = function() {
    if (done) return; done = true;
    opts.onCommit(input.value);
  };
  var cancel = function() {
    if (done) return; done = true;
    opts.onCancel();
  };
  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter") { e.preventDefault(); commit(); }
    else if (e.key === "Escape") { e.preventDefault(); cancel(); }
  });
  input.addEventListener("blur", function() { commit(); });
  li.appendChild(input);
  // Autofoco tras insertarse en el DOM.
  requestAnimationFrame(function() { input.focus(); input.select(); });
  return li;
}

function _commitAddList(value) {
  var name = (value || "").trim();
  _addingList = false;
  if (!name) { renderSidebar(); return; }
  _createProjectWithTasks(name, []);
}

/**
 * Sincroniza el rail de la sidebar colapsada con el estado de la app:
 * marca la vista activa y pone un punto de aviso cuando Hoy o Inbox
 * tienen tareas pendientes (equivalente al `attention` de v1).
 *
 * Se llama desde renderSidebar() para no duplicar el cómputo de contadores.
 */
function syncSidebarRail() {
  const todayBtn = document.getElementById("sidebar-rail-today");
  const inboxBtn = document.getElementById("sidebar-rail-inbox");
  if (!todayBtn || !inboxBtn) return;

  const today = _localDateISO(new Date());
  let todayCount = 0;
  let pending    = 0;
  projects.forEach(function(p) {
    (p.tasks || []).forEach(function(tk) {
      if (tk.done) return;
      pending++;
      if (tk.dueDate && tk.dueDate <= today) todayCount++;
    });
  });

  todayBtn.classList.toggle("active", activeView === "today");
  inboxBtn.classList.toggle("active", activeView === "project" && activeProjectId === INBOX_ID);

  if (todayCount > 0) todayBtn.setAttribute("data-attention", "");
  else                todayBtn.removeAttribute("data-attention");

  const activityBtn = document.getElementById("sidebar-rail-activity");
  if (activityBtn) activityBtn.classList.toggle("active", activeView === "activity");
  const notasBtn = document.getElementById("sidebar-rail-notas");
  if (notasBtn) notasBtn.classList.toggle("active", activeView === "notes");

  const habitsBtn = document.getElementById("sidebar-rail-habits");
  if (habitsBtn) {
    habitsBtn.classList.toggle("active", activeView === "habits");
    if (_habitosPendientesHoy(today) > 0) habitsBtn.setAttribute("data-attention", "");
    else                                  habitsBtn.removeAttribute("data-attention");
  }
  if (pending > 0)    inboxBtn.setAttribute("data-attention", "");
  else                inboxBtn.removeAttribute("data-attention");

}

function renderSidebar() {
  // Capture previous counts so we can animate changes
  _sidebarPrevCounts = {};
  _sidebarPrevRings = {};
  projectListEl.querySelectorAll("[data-project-id]").forEach(function(li) {
    var id = li.dataset.projectId;
    var span = li.querySelector(".project-item-count");
    if (id && span) _sidebarPrevCounts[id] = span.textContent;
    if (id && li.dataset.ringTotal) _sidebarPrevRings[id] = { done: +li.dataset.ringDone, total: +li.dataset.ringTotal };
  });
  var indicadorDesde = _posicionIndicador();
  var pastillasAntes = _leerPastillas();
  var listasAntes = _leerListas();
  projectListEl.innerHTML = "";
  // Inbox y otros proyectos se separan: Inbox vive en su propio "pin" arriba.
  const inboxProject = projects.find(function(p) { return p.id === INBOX_ID; });
  const realActive   = projects.filter(function(p) { return p.id !== INBOX_ID; });

  // ── Items fijados al tope: Hoy + Inbox ───────────────────────
  projectListEl.appendChild(_sidebarSectionLabel(t("sidebar.pinned_section")));
  renderPinnedItems(inboxProject);

  // Listas: lista plana, sin agrupar. Con muchas, solo las primeras y un
  // «Mostrar N más» (ver _listasVisibles).
  projectListEl.appendChild(_sidebarSectionLabel(t("sidebar.lists_section")));
  var visibles = _listasVisibles(realActive);
  visibles.forEach(function(p) { renderProjectItem(p); });
  var ocultas = realActive.length - visibles.length;
  if (ocultas > 0 || (_leerListasTodas() && realActive.length > _listasMax() + 1)) {
    projectListEl.appendChild(_sidebarMasListasBtn(ocultas));
  }

  // "+ Añadir lista" al final (o input activo), como en v1.
  if (_addingList) {
    projectListEl.appendChild(_sidebarInlineInput({
      placeholder: t("sidebar.list_name"),
      onCommit: function(v) { _commitAddList(v); },
      onCancel: function() { _addingList = false; renderSidebar(); },
    }));
  } else {
    projectListEl.appendChild(_sidebarAddButton({
      label: t("sidebar.add_list"),
      onClick: function() { _addingList = true; renderSidebar(); },
    }));
  }

  if (window.lucide) lucide.createIcons();
  _deslizarIndicador(indicadorDesde);
  _animarPastillas(pastillasAntes);
  _animarListas(listasAntes);
  _animarListasReveladas();
  _animarReceptora();
  syncSidebarRail();
}

// ── Indicador de la vista activa ─────────────────────────────
// Al cambiar de vista, el fondo y la barrita del activo viajan desde el
// elemento anterior en vez de saltar. La sidebar se reconstruye entera en
// cada render, así que no se puede animar el propio <li>: se mide dónde
// estaba el activo (o el fantasma, si un render llega a mitad de viaje)
// y un <li> fantasma absoluto hace el recorrido por detrás mientras el
// activo real esconde su fondo. Al terminar se retira y queda el estado
// de siempre.

function _claveActiva(li) {
  if (!li) return null;
  if (li.dataset.projectId) return li.dataset.projectId;
  if (li.classList.contains("project-item-today")) return "today";
  if (li.classList.contains("project-item-habits")) return "habits";
  if (li.classList.contains("project-item-activity")) return "activity";
  return null;
}

function _sidebarSinAnimar() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  // Móvil: la lista vive en un cajón que se cierra al elegir, nadie lo vería.
  if (window.matchMedia("(max-width: 768px)").matches) return true;
  var sb = projectListEl.closest(".sidebar");
  return !projectListEl.offsetParent || Boolean(sb && sb.classList.contains("sidebar-collapsed"));
}

function _posicionIndicador() {
  var el = _indicadorActivo ? _indicadorActivo.fantasma : projectListEl.querySelector(".project-item.active");
  // La barra va por detrás del fondo: a mitad de viaje no están en el mismo
  // sitio, así que cada uno apunta el suyo y no se deduce del otro.
  var elBarra = _indicadorActivo ? _indicadorActivo.fantasmaBarra : el;
  var desde = null;
  if (el && el.isConnected && !_sidebarSinAnimar()) {
    // offsetTop y no getBoundingClientRect: a partir de 1600px la app lleva
    // `zoom: 1.1` y el rect sale escalado mientras que offsetTop (con el que
    // se coloca el destino) no. Mezclarlos hacía que cada render, p. ej. al
    // completar una tarea, moviera el indicador unos píxeles sin cambiar de
    // vista. El desplazamiento a mitad de viaje se suma desde el transform.
    var viaje = _indicadorActivo ? new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 : 0;
    var viajeBarra = _indicadorActivo ? new DOMMatrixReadOnly(getComputedStyle(elBarra).transform).m42 : 0;
    desde = {
      clave: _indicadorActivo ? _indicadorActivo.clave : _claveActiva(el),
      top: el.offsetTop + viaje,
      topBarra: elBarra.offsetTop + viajeBarra,
      fondo: getComputedStyle(el).backgroundColor,
      barra: getComputedStyle(elBarra, "::before").backgroundColor,
    };
  }
  // El render va a sacar el fantasma del DOM: se para donde esté y el
  // siguiente viaje arranca desde ahí.
  if (_indicadorActivo) {
    _indicadorActivo.anim.cancel();
    _indicadorActivo.animBarra.cancel();
    if (_indicadorActivo.pseudo) _indicadorActivo.pseudo.cancel();
    _indicadorActivo.fantasma.remove();
    _indicadorActivo.fantasmaBarra.remove();
    _indicadorActivo = null;
  }
  return desde;
}

function _deslizarIndicador(desde) {
  var nuevo = projectListEl.querySelector(".project-item.active");
  if (!desde || !nuevo || _sidebarSinAnimar()) return;
  var destino = nuevo.offsetTop;
  if (desde.clave === _claveActiva(nuevo) && Math.abs(desde.top - destino) < 1) return;

  var fondo = getComputedStyle(nuevo).backgroundColor;
  var barra = getComputedStyle(nuevo, "::before").backgroundColor;
  var color = nuevo.style.getPropertyValue("--project-color");

  // Dos fantasmas y no uno: la barra es el ::before del fantasma, y dentro
  // del mismo elemento no puede ir a otro ritmo que su fondo. Separados, el
  // fondo llega a su sitio y la barra entra después, como arrastrada.
  var molde = function(clase) {
    var li = document.createElement("li");
    li.className = "project-item active sidebar-activo-fantasma " + clase;
    li.setAttribute("aria-hidden", "true");
    if (color) li.style.setProperty("--project-color", color);
    li.style.top = destino + "px";
    li.style.left = nuevo.offsetLeft + "px";
    li.style.width = nuevo.offsetWidth + "px";
    li.style.height = nuevo.offsetHeight + "px";
    projectListEl.appendChild(li);
    return li;
  };
  var fantasma = molde("sidebar-activo-fantasma--fondo");
  var fantasmaBarra = molde("sidebar-activo-fantasma--barra");
  nuevo.classList.add("activo-en-transito");

  var anim = fantasma.animate([
    { transform: "translateY(" + (desde.top - destino) + "px)", backgroundColor: desde.fondo },
    { transform: "translateY(0)", backgroundColor: fondo },
  ], { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });

  // La barra sale 70ms más tarde y tarda 310: 160ms de cola por detrás del
  // fondo. Con fill backwards para que durante la espera se quede donde
  // estaba, en vez de saltar ya al destino (sin animación no hay transform).
  var tiempoBarra = {
    duration: 310,
    delay: 70,
    easing: "cubic-bezier(0.25, 0.72, 0.2, 1)",
    fill: "backwards",
  };
  var animBarra = fantasmaBarra.animate([
    { transform: "translateY(" + (desde.topBarra - destino) + "px)" },
    { transform: "translateY(0)" },
  ], tiempoBarra);
  var pseudo = null;
  try {
    pseudo = fantasmaBarra.animate([{ backgroundColor: desde.barra }, { backgroundColor: barra }],
      Object.assign({ pseudoElement: "::before" }, tiempoBarra));
  } catch (_) { /* sin pseudoElement: la barra toma el color final sin fundido */ }

  _indicadorActivo = {
    fantasma: fantasma,
    fantasmaBarra: fantasmaBarra,
    anim: anim,
    animBarra: animBarra,
    pseudo: pseudo,
    clave: _claveActiva(nuevo),
  };
  // Se limpia con la barra, que es la última en llegar; hasta entonces el
  // activo real sigue con su fondo y su barra escondidos.
  animBarra.onfinish = function() {
    if (!_indicadorActivo || _indicadorActivo.animBarra !== animBarra) return;
    fantasma.remove();
    fantasmaBarra.remove();
    var real = projectListEl.querySelector(".activo-en-transito");
    if (real) real.classList.remove("activo-en-transito");
    _indicadorActivo = null;
  };
}

// ── Pastillas de Hoy, Hábitos e Inbox ────────────────────────
// Al llegar a cero la pastilla se encoge y se va en vez de desaparecer de
// golpe; al volver a haber algo, aparece con el gesto contrario. El render
// ya no la pinta cuando está a cero, así que la salida usa una copia suelta
// con el último número. Si otro render llega a mitad, se retoma donde iba.
var PASTILLA_MS = 220;

function _leerPastillas() {
  // Antes del primer render no hay nada que comparar: nada debe animarse al abrir.
  if (!projectListEl.querySelector(".project-item-pinned")) return null;
  var mapa = {};
  projectListEl.querySelectorAll(".project-item-pinned").forEach(function(li) {
    var n = li.querySelector(".project-item-count:not(.pastilla-saliendo)");
    mapa[_claveActiva(li)] = n ? n.textContent : "";
  });
  return mapa;
}

function _animarPastillas(antes) {
  var ahora = performance.now();
  projectListEl.querySelectorAll(".project-item-pinned").forEach(function(li) {
    var clave = _claveActiva(li);
    var fila = li.querySelector(".project-item-top");
    var actual = li.querySelector(".project-item-count");
    var enCurso = _pastillasEnCurso[clave];
    if (enCurso && (ahora - enCurso.inicio >= PASTILLA_MS || enCurso.entra !== Boolean(actual))) {
      delete _pastillasEnCurso[clave];
      enCurso = null;
    }
    if (!enCurso) {
      var previo = antes ? antes[clave] : undefined;
      if (previo === undefined || _sidebarSinAnimar()) return;
      if (!previo && actual)      enCurso = { entra: true };
      else if (previo && !actual) enCurso = { entra: false, texto: previo };
      else return;
      enCurso.inicio = ahora;
      _pastillasEnCurso[clave] = enCurso;
    }
    var el = actual;
    if (!enCurso.entra) {
      el = document.createElement("span");
      el.className = "project-item-count pastilla-saliendo";
      el.setAttribute("aria-hidden", "true");
      el.textContent = enCurso.texto;
      fila.appendChild(el);
    }
    var anim = el.animate(enCurso.entra
      ? [{ transform: "scale(0.4)", opacity: 0 }, { transform: "scale(1.08)", opacity: 1, offset: 0.7 }, { transform: "scale(1)", opacity: 1 }]
      : [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0.4)", opacity: 0 }],
      { duration: PASTILLA_MS, easing: enCurso.entra ? "ease-out" : "ease-in", fill: "forwards" });
    anim.currentTime = Math.min(PASTILLA_MS, ahora - enCurso.inicio);
    var registro = enCurso;
    anim.onfinish = function() {
      if (_pastillasEnCurso[clave] === registro) delete _pastillasEnCurso[clave];
      if (!registro.entra) el.remove();
      else anim.cancel();
    };
  });
}

// ── Crear y borrar listas ────────────────────────────────────
// Una lista nueva se abre en altura (y su anillo se traza); una borrada se
// cierra y las de abajo suben en vez de saltar. Como el render ya no pinta
// la borrada, se guarda una copia de su fila antes de vaciar la lista y se
// reinserta en su hueco solo para cerrarla. Únicamente con un alta o una
// baja sueltas: al importar, sincronizar o cambiar de cuenta llegan o se
// van muchas a la vez y animarlas todas sería ruido.
var LISTA_MS = 240;

function _leerListas() {
  var filas = projectListEl.querySelectorAll(".project-item[data-project-id]:not(.project-item-pinned)");
  if (!projectListEl.querySelector(".project-item-pinned")) return null;
  var orden = [];
  var copias = {};
  filas.forEach(function(li) {
    orden.push(li.dataset.projectId);
    copias[li.dataset.projectId] = li;
  });
  return { orden: orden, filas: copias };
}

function _animarListas(antes) {
  var ahora = performance.now();
  var filas = projectListEl.querySelectorAll(".project-item[data-project-id]:not(.project-item-pinned)");
  var actuales = Array.prototype.map.call(filas, function(li) { return li.dataset.projectId; });

  // Altas y bajas nuevas en este render.
  if (antes && !_sidebarSinAnimar()) {
    var nuevas = actuales.filter(function(id) { return antes.orden.indexOf(id) === -1; });
    var idas = antes.orden.filter(function(id) { return actuales.indexOf(id) === -1; });
    if (nuevas.length + idas.length === 1) {
      if (nuevas.length) {
        _listasEnCurso[nuevas[0]] = { entra: true, inicio: ahora };
      } else {
        var idx = antes.orden.indexOf(idas[0]);
        var clon = antes.filas[idas[0]].cloneNode(true);
        clon.classList.remove("active", "activo-en-transito");
        clon.classList.add("lista-saliendo");
        clon.removeAttribute("data-project-id");
        clon.setAttribute("aria-hidden", "true");
        _listasEnCurso[idas[0]] = { entra: false, inicio: ahora, clon: clon, siguiente: antes.orden.slice(idx + 1) };
      }
    }
  }

  Object.keys(_listasEnCurso).forEach(function(id) {
    var mov = _listasEnCurso[id];
    if (ahora - mov.inicio >= LISTA_MS || _sidebarSinAnimar()) { delete _listasEnCurso[id]; return; }
    var el;
    if (mov.entra) {
      el = projectListEl.querySelector('.project-item[data-project-id="' + id + '"]');
      if (!el) { delete _listasEnCurso[id]; return; }
    } else {
      // Vuelve a su hueco: delante de la primera de las que la seguían que
      // siga existiendo, o delante de «+ Añadir lista» si era la última.
      var ancla = null;
      for (var i = 0; i < mov.siguiente.length && !ancla; i++) {
        ancla = projectListEl.querySelector('.project-item[data-project-id="' + mov.siguiente[i] + '"]');
      }
      ancla = ancla || projectListEl.querySelector(".sidebar-add-btn, .sidebar-add-input");
      el = mov.clon;
      projectListEl.insertBefore(el, ancla);
    }
    // El borde (2px, transparente) también se cierra: con box-sizing border-box
    // la fila no baja de 4px y al retirarla quedaba un salto final.
    var abierta = { height: "36px", paddingTop: "6px", paddingBottom: "6px", borderTopWidth: "2px", borderBottomWidth: "2px", opacity: 1 };
    var cerrada = { height: "0px", paddingTop: "0px", paddingBottom: "0px", borderTopWidth: "0px", borderBottomWidth: "0px", opacity: 0 };
    el.style.overflow = "hidden";
    var anim = el.animate(mov.entra ? [cerrada, abierta] : [abierta, cerrada],
      { duration: LISTA_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "both" });
    anim.currentTime = ahora - mov.inicio;
    if (mov.entra) {
      var pista = el.querySelector(".project-ring-track");
      if (pista) {
        var C = (2 * Math.PI * 8).toFixed(2);
        var trazo = pista.animate([{ strokeDasharray: "0 " + C }, { strokeDasharray: C + " 0" }],
          { duration: LISTA_MS + 160, easing: "ease-out" });
        trazo.currentTime = ahora - mov.inicio;
      }
    }
    anim.onfinish = function() {
      if (_listasEnCurso[id] === mov) delete _listasEnCurso[id];
      if (mov.entra) { anim.cancel(); el.style.overflow = ""; }
      else el.remove();
    };
  });
}

// ── Soltar una tarea sobre una lista ─────────────────────────
// La fila que la recibe da un pequeño pulso con su color al repintarse,
// para confirmar a dónde ha ido la tarea (el contador ya gira solo).
function _animarReceptora() {
  var id = _listaReceptora;
  _listaReceptora = null;
  if (!id || _sidebarSinAnimar()) return;
  // El Inbox no cuelga de la lista de listas (va fijo en «Vistas»): se busca
  // en toda la barra lateral.
  var li = projectListEl.querySelector('.project-item[data-project-id="' + id + '"]') ||
    document.querySelector('.sidebar .project-item[data-project-id="' + id + '"]');
  if (!li) return;
  li.classList.add("lista-recibe");
  li.addEventListener("animationend", function() { li.classList.remove("lista-recibe"); }, { once: true });
}

// ── Anillo de progreso: el segmento que cambia se dibuja ─────
// Al completar una tarea su segmento se traza en vez de aparecer; al
// desmarcarla se recoge. Solo con un paso de ±1 y el mismo total: si
// además cambia el número de tareas el anillo se redibuja entero y no hay
// un segmento concreto que animar. Si un render llega a mitad, sigue desde
// donde iba (_anillosEnCurso) en vez de saltar al final.
var ANILLO_MS = 320;

function _animarSegmentoAnillo(fila, projectId, done, total, R, STROKE) {
  var prev = _sidebarPrevRings[projectId];
  var enCurso = _anillosEnCurso[projectId];
  var ahora = performance.now();
  if (enCurso && (enCurso.total !== total || enCurso.hasta !== done || ahora - enCurso.inicio >= ANILLO_MS)) {
    delete _anillosEnCurso[projectId];
    enCurso = null;
  }
  if (!enCurso) {
    if (!prev || prev.total !== total || Math.abs(done - prev.done) !== 1 || _sidebarSinAnimar()) return;
    enCurso = _anillosEnCurso[projectId] = {
      inicio: ahora, sube: done > prev.done, indice: Math.min(done, prev.done), total: total, hasta: done,
    };
  }
  var svg = fila.querySelector(".project-ring svg");
  var fill = fila.querySelector(".project-ring-fill");
  if (!svg || !fill) return;

  var C = 2 * Math.PI * R;
  var slot = C / total;
  var seg = parseFloat(_segmentedRingDash(total, 1, C, STROKE, ANILLO_HUECO).fill.split(" ")[0]);
  // El trazo fijo pinta los segmentos que no cambian; el que cambia va aparte.
  fill.setAttribute("stroke-dasharray", _segmentedRingDash(total, enCurso.indice, C, STROKE, ANILLO_HUECO).fill);

  var trazo = fill.cloneNode(false);
  trazo.setAttribute("class", "project-ring-fill project-ring-trazo");
  trazo.setAttribute("stroke-dashoffset", (-(enCurso.indice * slot)).toFixed(2));
  svg.appendChild(trazo);

  var lleno = seg.toFixed(2) + " " + C.toFixed(2);
  var vacio = "0 " + C.toFixed(2);
  var anim = trazo.animate([
    { strokeDasharray: enCurso.sube ? vacio : lleno, opacity: enCurso.sube ? 0 : 1 },
    { opacity: 1, offset: 0.2 },
    { strokeDasharray: enCurso.sube ? lleno : vacio, opacity: enCurso.sube ? 1 : 0 },
  ], { duration: ANILLO_MS, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)", fill: "forwards" });
  anim.currentTime = Math.min(ANILLO_MS, ahora - enCurso.inicio);
  var registro = enCurso;
  anim.onfinish = function() {
    if (_anillosEnCurso[projectId] === registro) delete _anillosEnCurso[projectId];
    // Al terminar queda el anillo estático de siempre, sin trazo suelto.
    fill.setAttribute("stroke-dasharray", _segmentedRingDash(total, done, C, STROKE, ANILLO_HUECO).fill);
    trazo.remove();
  };
}


/**
 * Patrón de dasharray para un anillo SVG segmentado: un arco por unidad
 * de `total` (no un único arco proporcional), con los primeros `done`
 * coloreados. Devuelve { track, fill } listos para `stroke-dasharray`.
 *
 * El hueco entre arcos se ata al grosor del trazo (`strokeWidth`), no a un
 * % fijo del hueco que le toca a cada unidad: con `stroke-linecap: round`
 * cada arco sobresale medio grosor a cada lado, así que un hueco más fino
 * que el trazo se ve fusionado con el vecino aunque exista en el path. Si
 * hay demasiadas unidades para el tamaño del anillo, se cede longitud de
 * arco antes que hueco: con extremos redondeados un arco casi nulo sigue
 * viéndose como un punto, pero un hueco casi nulo deja de verse del todo.
 */
// Separación visible entre arcos de los anillos de las listas (sidebar).
var ANILLO_HUECO = 1.8;

function _segmentedRingDash(total, done, C, strokeWidth, huecoVisible) {
  if (total <= 0) return { track: "none", fill: "0 " + C.toFixed(2) };
  var slot = C / total;
  // `huecoVisible`: separación que debe quedar a la vista entre arcos, ya
  // descontados los remates redondos. Sin él, el hueco de siempre (1.3 veces
  // el trazo), que en un anillo grande como el de la casilla se reducía a
  // 0.6px y el primer y el último arco parecían soldados.
  var targetGap = huecoVisible != null ? strokeWidth + huecoVisible : strokeWidth * 1.3;
  var minSeg = strokeWidth * 0.15;
  var gap = Math.max(0, Math.min(targetGap, slot - minSeg));
  var seg = slot - gap;
  var track = seg.toFixed(2) + " " + gap.toFixed(2);
  var fill = "0 " + C.toFixed(2);
  if (done > 0) {
    var parts = [];
    for (var i = 0; i < done; i++) {
      var isLast = i === done - 1;
      parts.push(seg.toFixed(2));
      parts.push((isLast ? (gap + (C - done * slot)) : gap).toFixed(2));
    }
    fill = parts.join(" ");
  }
  return { track: track, fill: fill };
}

/** El anillo de una lista, el de la barra lateral (lo usa también el buscador). */
function _anilloListaHTML(project) {
  var tareas = project.tasks || [];
  var R = 8, STROKE = 2, C = 2 * Math.PI * R;
  var dash = _segmentedRingDash(tareas.length, tareas.filter(function(x) { return x.done; }).length, C, STROKE, ANILLO_HUECO);
  return '<span class="project-ring" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 20 20">' +
    '<circle class="project-ring-track" cx="10" cy="10" r="' + R + '" fill="none" stroke-width="' + STROKE + '" stroke-linecap="round" ' +
      'stroke-dasharray="' + dash.track + '" transform="rotate(-90 10 10)"></circle>' +
    '<circle class="project-ring-fill" cx="10" cy="10" r="' + R + '" fill="none" stroke-width="' + STROKE + '" stroke-linecap="round" ' +
      'stroke-dasharray="' + dash.fill + '" transform="rotate(-90 10 10)"></circle>' +
    "</svg></span>";
}

function renderProjectItem(project) {
  const li = document.createElement("li");
  li.className = "project-item";
  li.dataset.projectId = project.id;
  if (project.id === activeProjectId) li.classList.add("active");

  const done  = project.tasks.filter(function(t) { return t.done; }).length;
  const total = project.tasks.length;

  // Las listas ya no llevan icono propio: siempre muestran el anillo de
  // progreso (el color de la lista sólo se ve aquí, en el anillo). Como v1.
  const iconBtn = null;
  const _done  = project.tasks.filter(function(t) { return t.done; }).length;
  const _total = project.tasks.length;
  const R = 8;
  const STROKE = 2;
  const C = 2 * Math.PI * R;
  const dash = _segmentedRingDash(_total, _done, C, STROKE, ANILLO_HUECO);
  li.dataset.ringDone = String(_done);
  li.dataset.ringTotal = String(_total);

  const ringEl = document.createElement("span");
  ringEl.className = "project-ring";
  ringEl.setAttribute("aria-hidden", "true");
  ringEl.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 20 20">' +
      '<circle class="project-ring-track" cx="10" cy="10" r="' + R + '" fill="none" stroke-width="' + STROKE + '" stroke-linecap="round" ' +
        'stroke-dasharray="' + dash.track + '" transform="rotate(-90 10 10)"></circle>' +
      '<circle class="project-ring-fill" cx="10" cy="10" r="' + R + '" fill="none" stroke-width="' + STROKE + '" stroke-linecap="round" ' +
        'stroke-dasharray="' + dash.fill + '" transform="rotate(-90 10 10)"></circle>' +
    '</svg>';

  const nameSpan = document.createElement("span");
  nameSpan.className = "project-item-name";
  nameSpan.textContent = project.name;
  nameSpan.title = t("project.dblclick_rename");
  nameSpan.addEventListener("dblclick", function(e) {
    e.preventDefault();
    e.stopPropagation();
    // A propósito NO se le pasa este `nameSpan`: un doble clic dispara
    // antes dos `click`, y cada uno activa la lista y repinta la sidebar,
    // así que para cuando llega aquí este nodo ya está desechado. El campo
    // tiene que ir sobre la fila viva.
    startProjectInlineEdit(project);
  });

  // Hechas y total van en su propio span para que solo gire la cifra que
  // cambia: al completar una tarea se mueve el «1» de «1/4», no la barra
  // ni el total.
  const countSpan = document.createElement("span");
  countSpan.className = "project-item-count";
  const hechasSpan = document.createElement("span");
  hechasSpan.className = "count-parte";
  hechasSpan.textContent = String(done);
  const totalSpan = document.createElement("span");
  totalSpan.className = "count-parte";
  totalSpan.textContent = String(total);
  countSpan.append(hechasSpan, "/", totalSpan);
  const prevCount = _sidebarPrevCounts[project.id];
  if (prevCount !== undefined) {
    const partes = prevCount.split("/");
    if (partes[0] !== String(done))  hechasSpan.classList.add("count-flip");
    if (partes[1] !== String(total)) totalSpan.classList.add("count-flip");
  }

  const kebabBtn = document.createElement("button");
  kebabBtn.type = "button";
  kebabBtn.className = "project-kebab-btn";
  kebabBtn.innerHTML = '<i data-lucide="ellipsis"></i>';
  kebabBtn.title = t("project.kebab_title");
  kebabBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    showProjectMenu(project, kebabBtn);
  });

  const topRow = document.createElement("div");
  topRow.className = "project-item-top";
  if (iconBtn) topRow.appendChild(iconBtn);
  else if (ringEl) topRow.appendChild(ringEl);
  topRow.appendChild(nameSpan);
  topRow.appendChild(countSpan);
  topRow.appendChild(kebabBtn);
  _animarSegmentoAnillo(topRow, project.id, _done, _total, R, STROKE);

  // Color del proyecto: explícito o fallback derivado del id (hash → hue
   // determinista). Alimenta el arco del anillo de progreso.
  li.style.setProperty("--project-color", project.color || _projectColorFromId(project.id));

  li.setAttribute("draggable", "false");
  li.appendChild(topRow);
  li.addEventListener("click", function() { activateProject(project.id); });
  li.addEventListener("contextmenu", function(e) {
    e.preventDefault();
    e.stopPropagation();
    showProjectMenu(project, kebabBtn);
  });
  initProjectDragDrop(li, project.id);

  li.addEventListener("dragover", function(e) {
    if (!_aceptaTareaArrastrada(project)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    li.classList.add("project-task-drop-target");
  });
  li.addEventListener("dragleave", function(e) {
    if (!li.contains(e.relatedTarget)) {
      li.classList.remove("project-task-drop-target");
    }
  });
  li.addEventListener("drop", function(e) {
    li.classList.remove("project-task-drop-target");
    if (!_aceptaTareaArrastrada(project)) return;
    e.preventDefault();
    _soltarTareaEnLista(project);
  });

  projectListEl.appendChild(li);
}

// ── Context menu for projects ────────────────────────────────────────────────

var _ctxMenu = null;
var _ctxCloseHandler = null;

function closeCtxMenu() {
  if (_ctxMenu) {
    _ctxMenu.remove();
    _ctxMenu = null;
  }
  document.querySelectorAll(".project-item.menu-abierto, .today-item.menu-abierto").forEach(function(li) {
    li.classList.remove("menu-abierto");
  });
  if (_ctxCloseHandler) {
    document.removeEventListener("mousedown", _ctxCloseHandler);
    _ctxCloseHandler = null;
  }
}

function positionCtxMenu(menu, anchor) {
  menu.style.position = "fixed";
  menu.style.visibility = "hidden";
  document.body.appendChild(menu);

  var rect = anchor.getBoundingClientRect();
  var mw = menu.offsetWidth;
  var mh = menu.offsetHeight;
  var vw = window.innerWidth;
  var vh = window.innerHeight;

  var left = rect.right - mw;
  if (left < 4) left = rect.left;
  if (left + mw > vw - 4) left = vw - mw - 4;

  var top = rect.bottom + 4;
  if (top + mh > vh - 4) top = rect.top - mh - 4;

  menu.style.left = left + "px";
  menu.style.top  = top  + "px";
  menu.style.visibility = "visible";
}

function positionCtxMenuAt(menu, x, y) {
  menu.style.position = "fixed";
  menu.style.visibility = "hidden";
  document.body.appendChild(menu);

  var mw = menu.offsetWidth;
  var mh = menu.offsetHeight;
  var vw = window.innerWidth;
  var vh = window.innerHeight;

  var left = x;
  if (left + mw > vw - 4) left = vw - mw - 4;
  if (left < 4) left = 4;
  var top = y;
  if (top + mh > vh - 4) top = y - mh;
  if (top < 4) top = 4;

  menu.style.left = left + "px";
  menu.style.top  = top  + "px";
  menu.style.visibility = "visible";
}

function _buildCtxMenu(items) {
  var menu = document.createElement("div");
  menu.className = "ctx-menu";
  items.forEach(function(item) {
    if (item === null) {
      var sep = document.createElement("div");
      sep.className = "ctx-sep";
      menu.appendChild(sep);
      return;
    }
    if (item.header) {
      var hdr = document.createElement("div");
      hdr.className = "ctx-header";
      hdr.textContent = item.label;
      menu.appendChild(hdr);
      return;
    }
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ctx-item" + (item.danger ? " ctx-item-danger" : "") +
      (item.checked ? " ctx-item--actual" : "");
    // Icono delante (opcional) y ✓ detrás para la opción vigente (por
    // ejemplo, la frecuencia actual de un hábito).
    if (item.icon) {
      var ico = document.createElement("span");
      ico.className = "ctx-item-ico";
      ico.innerHTML = '<i data-lucide="' + item.icon + '"></i>';
      btn.appendChild(ico);
    }
    var lbl = document.createElement("span");
    lbl.className = "ctx-item-label";
    lbl.textContent = item.label;
    btn.appendChild(lbl);
    if (item.checked) {
      btn.setAttribute("aria-current", "true");
      var marca = document.createElement("span");
      marca.className = "ctx-item-check";
      marca.innerHTML = '<i data-lucide="check"></i>';
      btn.appendChild(marca);
    }
    btn.addEventListener("click", function() {
      closeCtxMenu();
      item.action();
    });
    menu.appendChild(btn);
  });
  if (window.lucide) window.lucide.createIcons({ nodes: [menu] });
  return menu;
}

/* Renombrar una lista. Extraído del menú de proyecto porque el lápiz de la
   pantalla «Perfil» hace exactamente lo mismo (handoff móvil v1: cada lista
   del usuario lleva su botón de editar).

   Se renombra sobre la propia fila de la sidebar, igual que los títulos de
   subtarea en el panel de detalle. El diálogo solo queda como recambio
   para cuando esa fila no está a la vista: en móvil la sidebar sigue en el
   DOM pero es inalcanzable, y el lápiz de «Perfil» abre este mismo menú. */
function renameProject(project) {
  var span = _sidebarNameSpan(project.id);
  // `offsetParent` nulo = la fila existe pero no se ve (sidebar oculta en
  // móvil). Enfocar ahí un campo invisible dejaría el teclado abierto
  // sobre nada.
  if (span && span.offsetParent !== null) {
    startProjectInlineEdit(project);
    return;
  }
  return _renameProjectPrompt(project);
}

/** El `<span>` con el nombre de una lista dentro de la sidebar, si está. */
function _sidebarNameSpan(projectId) {
  if (!projectListEl) return null;
  var li = projectListEl.querySelector('li[data-project-id="' + projectId + '"]');
  return li ? li.querySelector(".project-item-name") : null;
}

/** Recambio con diálogo, para cuando no hay fila que editar (móvil). */
async function _renameProjectPrompt(project) {
  var newName = await modalPrompt(t("project.rename_prompt"), project.name, project.name);
  if (newName === null) return;
  var trimmed = capitalizeFirst(newName.trim());
  if (!trimmed || trimmed === project.name) return;
  project.name = trimmed;
  saveProjects();
  renderSidebar();
  if (project.id === activeProjectId) activateProject(project.id);
}

/**
 * Renombrar una lista escribiendo encima de su nombre en la sidebar.
 *
 * Mismo gesto y mismo componente (`input.inline-edit`) que los títulos de
 * subtarea del panel de detalle: Enter confirma, Escape descarta, y salir
 * del campo guarda.
 *
 * Resuelve la fila por sí misma en vez de recibir el nodo: quien llama
 * suele venir de un evento que ya ha provocado un repintado, y el nodo que
 * tenía en la mano ha dejado de estar en el documento.
 *
 * @param {{id: string, name: string}} project
 */
function startProjectInlineEdit(project) {
  var nameSpan = _sidebarNameSpan(project.id);
  if (!nameSpan || nameSpan.querySelector("input.inline-edit")) return;
  var current = project.name;

  var input = document.createElement("input");
  input.type = "text";
  input.className = "inline-edit project-inline-edit";
  input.value = current;
  // 60 = el tope que aplica sanitizeProject al cargar; recortar aquí evita
  // escribir algo que luego se trunca solo al recargar.
  input.maxLength = 60;
  input.setAttribute("aria-label", t("project.rename"));

  nameSpan.textContent = "";
  nameSpan.appendChild(input);
  input.focus();
  input.select();

  // `renderSidebar()` destruye el campo desde dentro de commit, y quitar
  // del DOM un elemento con el foco vuelve a disparar `blur` en algunos
  // navegadores: sin este cerrojo, se guardaría dos veces.
  var hecho = false;
  function commit() {
    if (hecho) return;
    hecho = true;
    var nuevo = capitalizeFirst(input.value.trim()).slice(0, 60);
    if (nuevo && nuevo !== current) {
      project.name = nuevo;
      saveProjects();
      renderSidebar();
      if (project.id === activeProjectId) activateProject(project.id);
    } else {
      nameSpan.textContent = current;
    }
  }

  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter")  { e.preventDefault(); input.blur(); }
    if (e.key === "Escape") { input.value = current; input.blur(); }
    e.stopPropagation();
  });
  input.addEventListener("blur", commit);
  // La fila entera abre la lista al pulsarla: sin frenar estos eventos,
  // colocar el cursor o seleccionar texto cambiaría de lista a media
  // edición.
  ["click", "mousedown", "dblclick"].forEach(function(ev) {
    input.addEventListener(ev, function(e) { e.stopPropagation(); });
  });
}

async function showProjectMenu(project, anchor) {
  closeCtxMenu();

  var items = [
    {
      icon: "palette",
      label: t("project.change_color"),
      action: function() { showColorPicker(project); }
    },
    {
      icon: "pencil-line",
      label: t("project.rename"),
      action: function() { return renameProject(project); }
    },
    null,
    {
      _id: "delete",
      icon: "trash-2",
      label: t("project.delete"),
      danger: true,
      action: async function() {
        var ok = await modalConfirm(
          t("project.confirm_delete").replace("{name}", escHtml(project.name)),
          t("modal.delete")
        );
        if (!ok) return;
        projects = projects.filter(function(p) { return p.id !== project.id; });
        if (activeProjectId === project.id) {
          var active = projects.filter(function(p) { return p.id !== INBOX_ID; });
          activeProjectId = active.length > 0 ? active[0].id : null;
        }
        saveProjects();
        renderSidebar();
        renderTasks();
      }
    }
  ];

  // El proyecto Inbox no se puede eliminar.
  if (project.id === INBOX_ID) {
    items = items.filter(function(it) {
      if (!it || it === null) return true;
      return it._id !== "delete";
    });
  }

  var menu = _buildCtxMenu(items);
  positionCtxMenu(menu, anchor);
  _ctxMenu = menu;
  // El «···» se esconde fuera del hover (ver HOVERS DE LA SIDEBAR): con el
  // menú abierto tiene que seguir visible aunque el ratón ya esté en el menú.
  var filaMenu = anchor && anchor.closest ? anchor.closest(".project-item") : null;
  if (filaMenu) filaMenu.classList.add("menu-abierto");

  requestAnimationFrame(function() {
    _ctxCloseHandler = function(e) {
      if (!menu.contains(e.target)) closeCtxMenu();
    };
    document.addEventListener("mousedown", _ctxCloseHandler);
  });
}

// ── Context menu for "Hoy" virtual view ────────────────────────────────
async function showTodayMenu(x, y) {
  closeCtxMenu();

  var today = _localDateISO(new Date());
  var pending = [];
  projects.forEach(function(p) {
    (p.tasks || []).forEach(function(t) {
      if (!t.done && t.dueDate && t.dueDate <= today) pending.push({ task: t, project: p });
    });
  });

  var items = [
    {
      icon: "check-check",
      label: pending.length > 0
        ? t("today.menu.complete_n").replace("{count}", String(pending.length))
        : t("today.menu.complete"),
      action: async function() {
        if (pending.length === 0) return;
        var ok = await modalConfirm(
          t("today.menu.complete_confirm").replace("{count}", String(pending.length)),
          t("today.menu.complete_title")
        );
        if (!ok) return;
        pending.forEach(function(it) {
          it.task.done = true;
          it.task.completedAt = Date.now();
          _logCompletado(it.task, true);
        });
        saveAndRender();
      }
    },
    {
      icon: "calendar-clock",
      label: t("today.menu.postpone_all"),
      action: async function() {
        var unfinished = pending.filter(function(it) { return !it.task.done; });
        if (unfinished.length === 0) return;
        var ok = await modalConfirm(
          (unfinished.length === 1
            ? t("today.menu.postpone_confirm_one")
            : t("today.menu.postpone_confirm_other")).replace("{count}", String(unfinished.length)),
          t("today.menu.postpone_title")
        );
        if (!ok) return;
        var tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
        var iso = _localDateISO(tomorrow);
        unfinished.forEach(function(it) { it.task.dueDate = iso; });
        saveAndRender();
      }
    }
  ];

  var menu = _buildCtxMenu(items);
  positionCtxMenuAt(menu, x, y);
  _ctxMenu = menu;

  requestAnimationFrame(function() {
    _ctxCloseHandler = function(e) {
      if (!menu.contains(e.target)) closeCtxMenu();
    };
    document.addEventListener("mousedown", _ctxCloseHandler);
  });
}

// ── Context menu for Inbox ─────────────────────────────────────────────
async function showInboxMenu(inboxProject, x, y) {
  closeCtxMenu();

  var completed = (inboxProject.tasks || []).filter(_esLimpiable);

  var items = [];

  items.push({
    icon: "list-x",
    label: completed.length > 0
      ? t("inbox.menu.clear_done_n").replace("{count}", String(completed.length))
      : t("inbox.menu.clear_done"),
    action: async function() {
      if (completed.length === 0) return;
      var ok = await modalConfirm(
        (completed.length === 1
          ? t("inbox.menu.clear_done_confirm_one")
          : t("inbox.menu.clear_done_confirm_other")).replace("{count}", String(completed.length)),
        t("inbox.menu.clear_done_title")
      );
      if (!ok) return;
      _limpiarCompletadas([inboxProject]);
    }
  });

  // Marcamos la acción "vaciar" con id para poder filtrarla cuando el inbox está vacío.
  items.push({
    _id: "empty-inbox",
    icon: "trash-2",
    label: t("inbox.menu.empty"),
    danger: true,
    action: async function() {
      if (inboxProject.tasks.length === 0) return;
      var ok = await modalConfirm(
        t("inbox.menu.empty_confirm").replace("{count}", String(inboxProject.tasks.length)),
        t("inbox.menu.empty_title")
      );
      if (!ok) return;
      inboxProject.tasks = [];
      saveAndRender();
    }
  });

  // Si no hay nada, deshabilitamos las opciones de limpieza visualmente quitándolas.
  if ((inboxProject.tasks || []).length === 0) {
    items = items.filter(function(it) {
      if (!it) return true;
      return it._id !== "empty-inbox";
    });
  }

  var menu = _buildCtxMenu(items);
  positionCtxMenuAt(menu, x, y);
  _ctxMenu = menu;

  requestAnimationFrame(function() {
    _ctxCloseHandler = function(e) {
      if (!menu.contains(e.target)) closeCtxMenu();
    };
    document.addEventListener("mousedown", _ctxCloseHandler);
  });
}

// ── End context menus ────────────────────────────────────────────────────────

/**
 * Render diff-based de la lista de tareas.
 *
 * Reutiliza nodos DOM existentes por `data-task-id`. Solo recrea
 * un nodo si:
 *   - No existía antes
 *   - El objeto task fue reemplazado (otra referencia) — pasa al
 *     hacer import o sync desde la nube, no en interacción normal
 *
 * Esto evita: clonar el template ~200 veces, atar ~30 listeners
 * por tarea, y todo el coste de lucide.createIcons() sobre nodos
 * que no han cambiado. Antes con 200 tareas era jank visible.
 */
// ═══════════════════════════════════════════════════════════════
// ANIMACIÓN DE LAS FILAS DE LA LISTA
//
// La lista se repinta entera en cada guardado, así que no se puede animar
// "al crear" o "al borrar" desde quien hace el cambio: se compara dónde
// estaba cada fila antes con dónde está después.
//
//   · la que aparece se abre en altura,
//   · la que desaparece se queda como copia suelta y se desvanece en su
//     hueco (mientras las de abajo suben con el punto siguiente),
//   · la que cambia de sitio —al completarla, al ponerle fecha, al moverla
//     a hoy— se desliza hasta su nueva posición en vez de saltar.
//
// Solo cuando el cambio es pequeño (hasta 3 altas o bajas): al cambiar de
// vista, filtrar o importar cambia la lista entera y animarla sería ruido.
// ═══════════════════════════════════════════════════════════════
// Entradas y desplazamientos: salida suave, sin rebote. El cierre va algo
// más largo porque recorre toda la altura de la fila y a 240ms se leía
// como un corte.
var FILA_MS = 280;
var FILA_SALIDA_MS = 320;
var FILA_CURVA = "cubic-bezier(0.25, 1, 0.3, 1)";
var FILA_CURVA_SALIDA = "cubic-bezier(0.33, 0, 0.15, 1)";
var _filasVistaClave = null;
// Momento del último cambio de vista: activar una vista dispara dos o tres
// repintados seguidos (sidebar, detalle, lista) y el segundo ya comparte
// clave con el primero, así que sin este margen la lista entera se animaba
// al entrar en ella.
var _filasVistaDesde = 0;

/** Identifica la vista pintada: si cambia, no se anima nada. */
function _claveVistaLista() {
  // En Actividad, sus filtros también cuentan: cambiar de tipo, periodo o
  // lista es otra lista, y entra escalonada como al cambiar de filtro.
  var act = activeView === "activity" ? [_actTipo, _actDias, _actLista].join(",") : "";
  return [activeView, activeProjectId, currentFilter, _hoySelectedDate || "", _hoyTab || "", act].join("|");
}

/** Id de un bloque de sección (Hoy) o de grupo (Inbox agrupado). */
function _idSeccion(el) {
  return el.dataset.seccion || ("grupo|" + el.dataset.groupId);
}

/** Id de tarea o de hábito de una fila de la lista. */
function _idFila(el) {
  return el.dataset.taskId || el.dataset.hoyTaskId || el.dataset.habitId || null;
}

/**
 * Posición y alto de cada fila, en píxeles de CSS. El rect va escalado por
 * el zoom de 1.1 de las pantallas grandes y los transform no, así que se
 * divide (mismo motivo que en el indicador de la barra lateral).
 */
// Por encima de este número de filas no se anima nada: medir cada fila en
// cada repintado costaba ~60ms de más con 1.500 tareas (con 500, ~8ms). En
// una lista así nadie ve el deslizamiento de una fila entre cientos.
var FILAS_MAX_ANIMAR = 400;

function _capturarFilas() {
  if (!taskList || _sinAnimarFilas()) return null;
  if (taskList.querySelectorAll("[data-task-id], [data-hoy-task-id], [data-habit-id]").length > FILAS_MAX_ANIMAR) return null;
  var zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  var base = taskList.getBoundingClientRect();
  var mapa = {};
  var secciones = {};
  taskList.querySelectorAll("[data-seccion], [data-group-id]").forEach(function(el) {
    var r = el.getBoundingClientRect();
    secciones[_idSeccion(el)] = { alto: r.height / zoom, el: el };
  });
  taskList.querySelectorAll("[data-task-id], [data-hoy-task-id], [data-habit-id]").forEach(function(el) {
    var id = _idFila(el);
    if (!id) return;
    var bloque = el.closest("[data-seccion], [data-group-id]");
    var r = el.getBoundingClientRect();
    // Se guarda el nodo, no una copia: clonar toda la lista en cada
    // repintado sería caro y al final solo se necesitan las filas que se
    // van (una o dos). El nodo sigue siendo válido aunque lo saquen del
    // documento, así que se clona entonces.
    mapa[id] = { top: (r.top - base.top) / zoom, alto: r.height / zoom, el: el,
      seccion: bloque ? _idSeccion(bloque) : null };
  });
  return {
    clave: _claveVistaLista(), filas: mapa, orden: Object.keys(mapa),
    secciones: secciones, ordenSecciones: Object.keys(secciones),
    vacio: !!taskList.querySelector(".empty-illustrated"),
  };
}

/**
 * El estado vacío («Todo al día», «No hay tareas…») entra con un fundido y
 * una subida leve, y su icono late una vez: así se lee como la respuesta a
 * lo pulsado —un filtro sin resultados, la última tarea completada— y no
 * como una lista rota. Solo cuando aparece (no estaba) o al cambiar de
 * vista; los repintados con el mismo vacío en pantalla no lo repiten.
 */
function _animarVacio(antes) {
  if (!taskList || !antes || _sinAnimarFilas()) return;
  var vacio = taskList.querySelector(".empty-illustrated");
  if (!vacio || (antes.vacio && antes.clave === _claveVistaLista())) return;
  vacio.animate([
    { opacity: 0, translate: "0 8px" },
    { opacity: 1, translate: "0 0" },
  ], { duration: 320, easing: FILA_CURVA, fill: "backwards" });
  var icono = vacio.querySelector(".empty-illustrated-badge");
  if (icono) {
    icono.animate([{ scale: "0.8" }, { scale: "1.08" }, { scale: "1" }],
      { duration: 460, delay: 90, easing: "cubic-bezier(0.34, 1.4, 0.64, 1)", fill: "backwards" });
  }
}

function _sinAnimarFilas() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Lo mismo que _anclaFilaIda, para un bloque de sección o de grupo. */
function _anclaSeccionIda(orden, clave, ahora) {
  var i = orden.indexOf(clave);
  for (var j = i + 1; j < orden.length; j++) {
    var sig = ahora[orden[j]];
    if (sig) return { padre: sig.parentNode, antesDe: sig };
  }
  for (var k = i - 1; k >= 0; k--) {
    var prev = ahora[orden[k]];
    if (prev) return { padre: prev.parentNode, antesDe: prev.nextSibling };
  }
  return { padre: taskList, antesDe: null };
}

/**
 * Dónde reinsertar la copia de una fila que se va: delante de la primera
 * de las que la seguían que siga en pantalla y, si era la última, detrás de
 * la anterior. Devuelve el padre real (la fila puede vivir dentro de un
 * bloque de sección o de grupo, no colgando de la lista).
 */
function _anclaFilaIda(orden, id, ahora) {
  var i = orden.indexOf(id);
  for (var j = i + 1; j < orden.length; j++) {
    var sig = ahora[orden[j]];
    if (sig) return { padre: sig.parentNode, antesDe: sig };
  }
  for (var k = i - 1; k >= 0; k--) {
    var prev = ahora[orden[k]];
    if (prev) return { padre: prev.parentNode, antesDe: prev.nextSibling };
  }
  return null;
}

/**
 * Entrada escalonada al cambiar de vista: las filas visibles aparecen con
 * unos milisegundos de diferencia, de arriba abajo. Solo al cambiar de vista
 * o de filtro —nunca al marcar una tarea— y solo las que se ven: escalonar
 * cien filas sería una espera, no un detalle.
 *
 * Entran TODAS las visibles. Antes había un tope de 10 y en una pantalla de
 * escritorio, donde caben más, las últimas aparecían de golpe mientras las
 * de arriba aún entraban. Para que muchas filas no alarguen la espera, el
 * paso entre una y otra se comprime: el escalonado completo nunca pasa de
 * ESCALONADO_MAX_MS, sean 5 filas o 20.
 */
var ESCALONADO_PASO_MS = 22;
var ESCALONADO_MAX_MS = 200;

// Vista sin contar el filtro: la cabecera y los filtros entran al cambiar
// de vista o de lista, no al pulsar un filtro (se estarían animando a sí
// mismos). La secuencia va de arriba abajo: título, subtítulo, filtros, y
// a la vez las filas escalonadas y al final la barra de captura.
var _filtrosVistaClave = null;

function _entradaFiltros() {
  var clave = activeView + "|" + activeProjectId;
  if (clave === _filtrosVistaClave) return;
  _filtrosVistaClave = clave;
  var visible = function(el) { return el && el.getClientRects().length > 0; };
  var entra = function(el, retraso, distancia) {
    el.animate([
      { opacity: 0, translate: "0 " + distancia + "px" },
      { opacity: 1, translate: "0 0" },
    ], { duration: 220, delay: retraso, easing: FILA_CURVA, fill: "backwards" });
  };
  ["project-title", "mobile-header-title"].forEach(function(id) {
    var el = document.getElementById(id);
    if (visible(el)) entra(el, 0, 6);
  });
  ["project-subtitle", "project-subtitle-mobile"].forEach(function(id) {
    var el = document.getElementById(id);
    if (visible(el)) entra(el, 40, 4);
  });
  var cont = document.getElementById("filter-segments");
  // Actividad no usa los filtros de las listas: tiene los suyos (en la
  // caja de filtros en PC, arriba de la lista en móvil), y entran igual,
  // grupo a grupo.
  if (activeView === "activity") cont = document.querySelector(".act-controles");
  else if (cont && cont.classList.contains("filter-segments--off")) cont = null;
  if (!cont) return;
  Array.prototype.filter.call(cont.children, visible).forEach(function(el, i) {
    entra(el, 60 + i * 25, 6);
  });
}

function _entradaEscalonada() {
  if (!taskList || _sinAnimarFilas()) return;
  _entradaFiltros();
  var filas = taskList.querySelectorAll("[data-task-id], [data-hoy-task-id], [data-habit-id], [data-act-id]");
  if (!filas.length) { _entradaBarras(0); return; }
  // Lo visible se mide contra el contenedor de scroll, con getBoundingClientRect
  // en los dos lados: así ambos van en las mismas unidades también con el zoom
  // de las pantallas grandes.
  var vista = document.querySelector(".task-list-scroll");
  var rv = vista ? vista.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
  var visibles = [];
  filas.forEach(function(el) {
    var r = el.getBoundingClientRect();
    if (r.bottom > rv.top && r.top < rv.bottom) visibles.push(el);
  });
  if (!visibles.length) { _entradaBarras(0); return; }
  var paso = visibles.length > 1
    ? Math.min(ESCALONADO_PASO_MS, ESCALONADO_MAX_MS / (visibles.length - 1))
    : 0;
  visibles.forEach(function(el, i) {
    el.animate([
      { opacity: 0, transform: "translateY(7px)" },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration: 220, delay: Math.round(i * paso), easing: FILA_CURVA, fill: "backwards" });
  });
  _entradaBarras(Math.round((visibles.length - 1) * paso));
}

/**
 * Tras el escalonado de las filas entran las barras flotantes: la de
 * captura («Pulsa para escribir») en escritorio y, en móvil, la barra de
 * navegación y el + — estas dos solo la primera vez, al abrir la app; al
 * cambiar de pantalla con ellas ya se desliza su resaltado, y más sería
 * demasiado. Arrancan justo cuando empieza a entrar la última fila, para
 * leerse como una sola secuencia de arriba abajo.
 *
 * Con la propiedad `translate` y no `transform`: la barra de captura se
 * centra con transform: translateX(-50%), y la de navegación se oculta al
 * desplazar con otro transform. `translate` se suma a ellos en vez de
 * pisarlos.
 */
var _barrasMovilEntraron = false;

function _entradaBarras(retraso) {
  var visible = function(el) { return el && el.getClientRects().length > 0; };
  var barra = document.getElementById("capture-bar");
  if (visible(barra)) {
    barra.animate([
      { translate: "0 10px", opacity: 0 },
      { translate: "0 0", opacity: 1 },
    ], { duration: 240, delay: retraso + 40, easing: FILA_CURVA, fill: "backwards" });
  }
  if (_barrasMovilEntraron || !window.matchMedia("(max-width: 768px)").matches) return;
  _barrasMovilEntraron = true;
  [document.getElementById("mobile-bottom-nav"), document.getElementById("mobile-fab")].forEach(function(el, i) {
    if (!visible(el)) return;
    el.animate([
      { translate: "0 24px", opacity: 0 },
      { translate: "0 0", opacity: 1 },
    ], { duration: 320, delay: retraso + 40 + i * 50, easing: FILA_CURVA, fill: "backwards" });
  });
}

function _animarFilas(antes) {
  if (!taskList || !antes || _sinAnimarFilas()) { _filasVistaClave = _claveVistaLista(); return; }
  // Cambio de vista, de filtro o de día: la lista es otra, no hay nada que
  // comparar.
  if (antes.clave !== _claveVistaLista() || _claveVistaLista() !== _filasVistaClave) {
    // Primer repintado de la vista nueva: no hay nada que comparar (era otra
    // lista), así que las filas entran escalonadas.
    if (_claveVistaLista() !== _filasVistaClave) _entradaEscalonada();
    _filasVistaClave = _claveVistaLista();
    _filasVistaDesde = performance.now();
    return;
  }
  if (performance.now() - _filasVistaDesde < 350) return;

  var zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  var base = taskList.getBoundingClientRect();
  var ahora = {};
  taskList.querySelectorAll("[data-task-id], [data-hoy-task-id], [data-habit-id]").forEach(function(el) {
    var id = _idFila(el);
    if (id) ahora[id] = el;
  });

  var seccionesAhora = {};
  taskList.querySelectorAll("[data-seccion], [data-group-id]").forEach(function(el) {
    seccionesAhora[_idSeccion(el)] = el;
  });
  var seccionesNuevas = Object.keys(seccionesAhora).filter(function(k) { return !antes.secciones[k]; });
  var seccionesIdas   = (antes.ordenSecciones || []).filter(function(k) { return !seccionesAhora[k]; });

  var nuevas = Object.keys(ahora).filter(function(id) { return !antes.filas[id]; });
  var idas   = antes.orden.filter(function(id) { return !ahora[id]; });
  // Altas o bajas en masa (importar, sincronizar, vaciar completadas): se
  // pinta sin más.
  var masivo = nuevas.length > 3 || idas.length > 3;

  // ── Bloques enteros: se cierran y se abren como las filas ──
  // Al mover la última vencida, «VENCIDAS» desaparecía de golpe. Ahora se
  // cierra en altura con sus filas dentro, así que la copia del bloque ya
  // incluye la fila que se va y esa no necesita la suya (ver más abajo).
  var seccionCerrandose = !masivo && seccionesIdas.length > 0 && seccionesIdas.length <= 2;
  if (seccionCerrandose) {
    seccionesIdas.forEach(function(clave) {
      var sitio = antes.secciones[clave];
      if (!sitio || !sitio.el) return;
      var ancla = _anclaSeccionIda(antes.ordenSecciones, clave, seccionesAhora);
      if (!ancla) return;
      var copia = sitio.el.cloneNode(true);
      copia.removeAttribute("data-seccion");
      copia.removeAttribute("data-group-id");
      copia.setAttribute("aria-hidden", "true");
      copia.classList.add("fila-saliendo");
      ancla.padre.insertBefore(copia, ancla.antesDe);
      copia.animate([
        { height: sitio.alto + "px", opacity: 1 },
        { opacity: 0, offset: 0.45 },
        { height: "0px", opacity: 0, marginTop: "0px", marginBottom: "0px",
          paddingTop: "0px", paddingBottom: "0px" },
      ], { duration: FILA_SALIDA_MS, easing: FILA_CURVA_SALIDA, fill: "forwards" })
        .onfinish = function() { copia.remove(); };
    });
  }

  if (!masivo && seccionesNuevas.length && seccionesNuevas.length <= 2) {
    seccionesNuevas.forEach(function(clave) {
      var el = seccionesAhora[clave];
      var alto = el.getBoundingClientRect().height / zoom;
      el.style.overflow = "hidden";
      el.animate([
        { height: "0px", opacity: 0, marginTop: "0px", marginBottom: "0px" },
        { height: alto + "px", opacity: 1 },
      ], { duration: FILA_MS, easing: FILA_CURVA })
        .onfinish = function() { el.style.overflow = ""; };
    });
  }

  // ── Lo que se va: su copia vuelve al hueco y lo cierra ──
  // En el sitio exacto que ocupaba y dentro del flujo, no flotando encima:
  // así son sus propios píxeles los que empujan hacia arriba a las de abajo
  // mientras se cierra, en vez de cruzarse un desvanecido con un
  // deslizamiento (que se leía sucio). Mismo gesto que borrar una lista en
  // la barra lateral.
  var cerrando = false;
  if (!masivo) {
    idas.forEach(function(id) {
      var sitio = antes.filas[id];
      if (!sitio || !sitio.el) return;
      // Su bloque entero se está cerrando y la copia ya la lleva dentro.
      if (sitio.seccion && seccionesIdas.indexOf(sitio.seccion) !== -1) return;
      var ancla = _anclaFilaIda(antes.orden, id, ahora);
      if (!ancla) return;
      var copia = sitio.el.cloneNode(true);
      copia.removeAttribute("data-task-id");
      copia.removeAttribute("data-hoy-task-id");
      copia.removeAttribute("data-habit-id");
      copia.setAttribute("aria-hidden", "true");
      copia.classList.add("fila-saliendo");
      ancla.padre.insertBefore(copia, ancla.antesDe);
      cerrando = true;
      copia.animate([
        { height: sitio.alto + "px", opacity: 1 },
        { opacity: 0, offset: 0.45 },
        { height: "0px", opacity: 0, marginBottom: "0px", paddingTop: "0px", paddingBottom: "0px",
          borderTopWidth: "0px", borderBottomWidth: "0px" },
      ], { duration: FILA_SALIDA_MS, easing: FILA_CURVA_SALIDA, fill: "forwards" })
        .onfinish = function() { copia.remove(); };
    });
  }

  // Solo se anima lo que se ve: al completar una tarea en una lista larga
  // se desplazan todas las de debajo, y crear cientos de animaciones para
  // filas fuera de pantalla costaba decenas de milisegundos en cada clic.
  // Franja visible, con media pantalla de margen, en coordenadas de la lista.
  var vista = document.querySelector(".task-list-scroll");
  var rv = vista ? vista.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
  var margenVista = (rv.bottom - rv.top) / 2;
  var franjaArriba = (rv.top - base.top - margenVista) / zoom;
  var franjaAbajo  = (rv.bottom - base.top + margenVista) / zoom;
  function fueraDeVista(top, alto) { return top + alto < franjaArriba || top > franjaAbajo; }

  Object.keys(ahora).forEach(function(id) {
    var el = ahora[id];
    var sitio = antes.filas[id];
    var r = el.getBoundingClientRect();
    var top = (r.top - base.top) / zoom;
    if (fueraDeVista(top, r.height / zoom) && (!sitio || fueraDeVista(sitio.top, sitio.alto))) return;

    // ── Lo que llega: se abre en altura ──
    if (!sitio) {
      if (masivo) return;
      // Dentro de un bloque que se está abriendo: ya entra con él.
      var bloque = el.closest("[data-seccion], [data-group-id]");
      if (bloque && seccionesNuevas.indexOf(_idSeccion(bloque)) !== -1) return;
      var alto = r.height / zoom;
      el.style.overflow = "hidden";
      el.animate([
        { height: "0px", opacity: 0, marginBottom: "0px" },
        { height: alto + "px", opacity: 1 },
      ], { duration: FILA_MS, easing: FILA_CURVA })
        .onfinish = function() { el.style.overflow = ""; };
      return;
    }

    // ── Lo que cambia de sitio: se desliza desde donde estaba ──
    // Con una fila cerrándose no hace falta: ya las está empujando ella, y
    // animarlas además las movería dos veces.
    if (cerrando || seccionCerrandose) return;
    if (id === _huecoSoltadoId) return;
    var salto = sitio.top - top;
    if (Math.abs(salto) < 2) return;
    el.animate([{ transform: "translateY(" + salto + "px)" }, { transform: "translateY(0)" }],
      { duration: FILA_MS, easing: FILA_CURVA });
  });

  _filasVistaClave = _claveVistaLista();
  _huecoSoltadoId = null;
}

function renderTasks() {
  // El panel de un hábito se repinta con la lista: marcarlo en la fila
  // cambia su racha y su tira de días.
  if (openDetailHabitId) _renderHabitDetail();
  // La vista de Hoy y el Inbox agrupado rehacen bloques enteros, y quitar
  // contenido por encima del punto de lectura empuja el scroll hacia
  // arriba: completar una tarea a media lista devolvía al principio.
  // Se guarda la posición y se restaura tras pintar.
  var _scroller = document.querySelector(".task-list-scroll");
  var _scrollTop = _scroller ? _scroller.scrollTop : 0;
  // Dónde estaba cada fila antes de repintar, para animar lo que entra, lo
  // que sale y lo que cambia de sitio (ver _animarFilas).
  var _filasAntes = _capturarFilas();
  _limpiarHuecoAlRepintar();
  function _restaurarScroll() {
    if (_scroller && _scroller.scrollTop !== _scrollTop) _scroller.scrollTop = _scrollTop;
    _animarVacio(_filasAntes);
    _animarFilas(_filasAntes);
  }

  // Con la app abierta al cambiar el día, las recurrentes completadas ayer
  // vuelven a estar pendientes al primer repintado.
  if (_reactivarRecurrentes()) saveProjects();

  // Antes de los returns tempranos: si no, al saltar a «Hoy» los chips de la
  // lista anterior se quedarían pintados.
  _renderListChips();
  _syncListSearchVisibility();
  _renderHoyCalStrip();
  _renderHoyTabs();
  _syncFiltrosMovil();

  // Los filtros de la barra (Todas/Pendientes/Hechas) son de tareas, y en
  // Hábitos no hay ninguna que filtrar: se quitan en vez de dejar botones
  // que no hacen nada.
  var filterSegments = document.getElementById("filter-segments");
  if (filterSegments) filterSegments.classList.toggle("filter-segments--off", activeView === "habits" || activeView === "activity" || activeView === "notes");
  // «Sin fecha» no tiene sentido en Hoy desde que Hoy no enseña las tareas
  // sin fecha (v2.56.0): la opción se esconde ahí y se queda en el Inbox y
  // en las listas.
  var optSinFecha = document.querySelector('#filter-panel [data-filter="nodate"]');
  if (optSinFecha) optSinFecha.hidden = activeView === "today";
  // Los de Actividad se pintan de nuevo en cada render; y en Hábitos, sin
  // nada que filtrar, la caja de filtros entera sobra.
  var filaFiltros = document.getElementById("list-filter-row");
  if (filaFiltros) {
    filaFiltros.querySelectorAll(".act-controles, .notas-pestanas").forEach(function(el) { el.remove(); });
    filaFiltros.classList.toggle("list-filter-row--off", activeView === "habits");
  }
  if (activeView !== "activity") taskList.classList.remove("task-list--actividad");
  _colocarIndicadorFiltros();

  // Vistas virtuales — render alternativo
  if (activeView === "today") {
    renderTodayView();
    _restaurarScroll();
    return;
  }
  if (activeView === "habits") {
    renderHabitsView();
    _restaurarScroll();
    return;
  }
  if (activeView === "activity") {
    renderActivityView();
    _restaurarScroll();
    return;
  }
  if (activeView === "notes") {
    renderNotasView();
    _restaurarScroll();
    return;
  }
  _removeHoyHeaderExtra();
  const project = getActiveProject();
  if (!project) { taskList.innerHTML = ""; _restaurarScroll(); return; }

  taskList.classList.add("task-list--project");
  // Lista plana de filas: nunca va a dos columnas (lo hacen las vistas
  // por bloques, que es donde la partición tiene sentido).
  taskList.classList.remove("task-list--hoy", "task-list--grupos");

  // El Inbox del prototipo muestra TODO el pool: sus propias tareas
  // ("Sin lista") más las de cada proyecto. En modo simple (móvil) no
  // hay UI para gestionar listas, pero eso no debe hacer invisibles
  // tareas reales que ya tuvieran una lista asignada (creadas en modo
  // completo, o antes de activar el modo simple) — el Inbox las sigue
  // trayendo aquí; lo único que cambia en simple es que van en una
  // lista plana sin agrupar (ver el bloque de `inboxGroups` más abajo).
  const isInbox = project.id === INBOX_ID;
  let items = getVisibleTasks(project).map(function(tk) {
    return { task: tk, project: project };
  });
  if (isInbox) {
    projects.forEach(function(p) {
      if (p.id === INBOX_ID) return;
      getVisibleTasks(p).forEach(function(tk) {
        items.push({ task: tk, project: p });
      });
    });
  }

  // Las completadas se quedan donde están: al marcar una tarea no se mueve
  // a ningún bloque aparte, sólo cambia de aspecto. Para verlas solas está
  // el filtro "Completadas".
  let pendingItems = items;

  // Agrupar el Inbox por proyecto (las "listas" del prototipo): cada
  // proyecto es un grupo con cabecera y punto en su color; las tareas
  // del propio Inbox van al final bajo "Sin lista".
  // En modo simple (móvil) no hay concepto de listas propias — aunque
  // existan de antes (creadas en modo completo), el Inbox las funde en
  // una sola lista plana sin cabeceras, para no reintroducir por la
  // puerta de atrás algo que el resto de la UI ya oculta.
  let inboxGroups = null;
  // Se agrupa con cualquier filtro salvo «done»: la lista de aquí son las
  // pendientes, así que los filtros nuevos (vencidas, hoy, sin fecha…) se
  // agrupan igual de bien. Antes se enumeraban los filtros permitidos, lo que
  // habría dejado los nuevos sin agrupar sin ningún motivo.
  if (isInbox && currentFilter !== "done") {
    const byProj = new Map();
    pendingItems.forEach(function(it) {
      const k = it.project.id;
      if (!byProj.has(k)) byProj.set(k, { project: it.project, items: [] });
      byProj.get(k).items.push(it);
    });
    const groups = [];
    projects.forEach(function(p) {
      if (p.id !== INBOX_ID && byProj.has(p.id)) groups.push(byProj.get(p.id));
    });
    if (byProj.has(INBOX_ID)) groups.push(byProj.get(INBOX_ID));
    // Cabeceras solo si hay algún proyecto real en juego.
    if (groups.length > 1 || (groups.length === 1 && groups[0].project.id !== INBOX_ID)) {
      inboxGroups = groups;
      pendingItems = [];
      groups.forEach(function(g) { pendingItems = pendingItems.concat(g.items); });
    }
  }

  let visible = pendingItems;

  // ── Inbox agrupado: cada proyecto es un BLOQUE separado (como las
  // secciones de Hoy), no filas dentro de un único contenedor.
  //
  // Se hace por diferencias, no rehaciendo el HTML. Vaciar el contenedor
  // y volver a colgarlo todo obliga al navegador a CANCELAR y REINICIAR
  // las animaciones de cada fila al reinsertarlas: bastaba tocar una
  // tarea para que la lista entera repitiera su entrada, y se leía como
  // si la página se recargase sola. Reutilizando bloques y filas, un
  // render que no cambia nada estructural no mueve un solo nodo.
  if (inboxGroups) {
    taskList.classList.remove("task-list--project");
    // Inbox por bloques: candidato a dos columnas en pantallas anchas.
    taskList.classList.add("task-list--grupos");

    const bloquesPrevios = new Map();
    Array.from(taskList.children).forEach(function(n) {
      if (n.dataset && n.dataset.groupId) bloquesPrevios.set(n.dataset.groupId, n);
      else n.remove();   // pie o estado vacío de un render anterior
    });

    let secPrev = null;
    inboxGroups.forEach(function(g) {
      if (g.items.length === 0) return;
      const isNone = g.project.id === INBOX_ID;
      let sec = bloquesPrevios.get(g.project.id);
      let head, ul;
      if (sec) {
        bloquesPrevios.delete(g.project.id);
        head = sec.querySelector(".inbox-group-head");
        ul   = sec.querySelector(".inbox-group-list");
      } else {
        sec = document.createElement("li");
        sec.className = "hoy-section inbox-group-block";
        sec.dataset.groupId = g.project.id;
        head = document.createElement("div");
        head.className = "inbox-group-head";
        head.insertAdjacentHTML("beforeend",
          '<span class="inbox-group-dot"></span>' +
          '<span class="inbox-group-name"></span>' +
          '<span class="inbox-group-count"></span>' +
          '<span class="inbox-group-rule"></span>');
        ul = document.createElement("ul");
        ul.className = "inbox-group-list";
        sec.appendChild(head);
        sec.appendChild(ul);
      }

      head.querySelector(".inbox-group-name").textContent = isNone
        ? t("inbox.group_none")
        : g.project.name;
      // Número pelado, como en el prototipo móvil (`GroupHead`): los
      // paréntesis eran nuestros. Igual que en las secciones de Hoy.
      head.querySelector(".inbox-group-count").textContent = String(g.items.length);
      head.querySelector(".inbox-group-dot").style.background = isNone
        ? ""
        : _projectColor(g.project);

      const filasPrevias = new Map();
      Array.from(ul.children).forEach(function(n) {
        if (n.dataset && n.dataset.taskId) filasPrevias.set(n.dataset.taskId, n);
        else n.remove();
      });

      let nodoPrev = null;
      g.items.forEach(function(it) {
        // El prototipo móvil pinta el chip de lista en toda fila, también
        // bajo cabecera de grupo. Se construye siempre y en escritorio se
        // oculta por CSS, donde la cabecera ya nombra la lista.
        let node = filasPrevias.get(it.task.id);
        if (node && node._task === it.task && node._showList === true) {
          filasPrevias.delete(it.task.id);
          _updateTaskNode(node, it.task);
        } else {
          // El objeto cambió de referencia (sync, import…): hay que rehacer
          // la fila para que los listeners apunten al nuevo `task`.
          if (node) { node.remove(); filasPrevias.delete(it.task.id); }
          node = _buildTaskNode(it.task, it.project, true);
        }
        node.style.setProperty("--task-accent", _projectColor(it.project));
        node.classList.toggle("task-item--foreign", it.project.id !== project.id);
        const destino = nodoPrev ? nodoPrev.nextSibling : ul.firstChild;
        if (destino !== node) ul.insertBefore(node, destino);
        nodoPrev = node;
      });
      filasPrevias.forEach(function(n) { n.remove(); });

      const destinoSec = secPrev ? secPrev.nextSibling : taskList.firstChild;
      if (destinoSec !== sec) taskList.insertBefore(sec, destinoSec);
      secPrev = sec;
    });
    bloquesPrevios.forEach(function(n) { n.remove(); });

    _renderTasksFooter(project, isInbox);
    if (window.lucide) lucide.createIcons();
    _restaurarScroll();
    return;
  }

  // Limpieza: si venimos de la vista "Hoy" o de otro estado, eliminamos
  // cualquier nodo huérfano (`.today-item`, `.empty-illustrated`, ...) que no
  // pertenece al diff por data-task-id. #inbox-tasks-label se libra: no es
  // una tarea, se gestiona aparte justo debajo.
  Array.from(taskList.children).forEach(function (n) {
    if (n.id === "inbox-tasks-label") return;
    if (!n.dataset || !n.dataset.taskId) n.remove();
  });

  // Inbox en modo simple: sin listas ni "Filtros" ni cabeceras de grupo,
  // la vista se quedaba en solo un contador — una etiqueta sencilla evita
  // que se sienta vacía sin reintroducir nada de lo que ya se ocultó.
  var inboxLabel = document.getElementById("inbox-tasks-label");
  if (isInbox && isSimpleMobile() && !inboxGroups) {
    if (!inboxLabel) {
      // <li> y no <div>: es hijo directo del <ul>, y un <div> ahí rompe la
      // lista para los lectores de pantalla (regla "list" de axe). Oculto a
      // ellos porque es solo un rótulo visual: si no, contaría como una
      // tarea más («1 de 3»).
      inboxLabel = document.createElement("li");
      inboxLabel.setAttribute("aria-hidden", "true");
      inboxLabel.id = "inbox-tasks-label";
      inboxLabel.className = "inbox-tasks-label";
      inboxLabel.textContent = t("inbox.tasks_label");
    }
    if (taskList.firstChild !== inboxLabel) taskList.insertBefore(inboxLabel, taskList.firstChild);
  } else if (inboxLabel) {
    inboxLabel.remove();
  }

  // Mapa de nodos existentes por id
  const existing = new Map();
  for (let i = 0; i < taskList.children.length; i++) {
    const n = taskList.children[i];
    if (n.dataset && n.dataset.taskId) existing.set(n.dataset.taskId, n);
  }

  // Build/reuse + colocar en orden
  // Si hay label de Inbox, las tareas van DESPUÉS de ella — si no,
  // taskList.firstChild sería el propio label y la primera tarea se
  // colaría por delante.
  let prevNode = inboxLabel && inboxLabel.parentNode === taskList ? inboxLabel : null;
  for (let i = 0; i < visible.length; i++) {
    const task = visible[i].task;
    const taskProject = visible[i].project;
    let node = existing.get(task.id);
    // Inbox plano (sin cabeceras de grupo): la fila de otro proyecto lleva
    // su etiqueta de lista, si no no habría forma de saber de dónde sale.
    const showList = taskProject.id !== project.id;
    if (!node || node._task !== task || node._showList !== showList) {
      // El objeto task cambió de referencia (sync remoto, import…)
      // → reconstruir el nodo entero para que los listeners apunten al nuevo task.
      if (node) node.remove();
      node = _buildTaskNode(task, taskProject, showList);
    } else {
      // Mismo objeto task → solo refrescar lo visible (barato).
      _updateTaskNode(node, task);
    }
    existing.delete(task.id);
    // Refresca el acento (color del proyecto) por si cambió el color.
    node.style.setProperty("--task-accent", _projectColor(taskProject));
    // Las tareas de otros proyectos no se reordenan desde el Inbox.
    node.classList.toggle("task-item--foreign", taskProject.id !== project.id);

    // Reordenar si es necesario (mover solo si no está en su sitio).
    const targetSibling = prevNode ? prevNode.nextSibling : taskList.firstChild;
    if (targetSibling !== node) taskList.insertBefore(node, targetSibling);
    prevNode = node;
  }

  // Eliminar nodos sobrantes (tareas filtradas o borradas)
  existing.forEach(function (n) { n.remove(); });

  // Empty state (v1): el Inbox realmente vacío lleva icono y sin CTA;
  // un proyecto/lista sin ninguna tarea invita a crear la primera; si
  // hay tareas pero el filtro activo no muestra ninguna, una sola línea.
  if (visible.length === 0) {
    const empty = document.createElement("li");
    const hasAnyTask = isInbox ? items.length > 0 : project.tasks.length > 0;

    if (!hasAnyTask && isInbox) {
      empty.className = "empty-illustrated empty-illustrated--badge";
      empty.innerHTML =
        '<div class="empty-illustrated-badge"><i data-lucide="inbox"></i></div>' +
        '<p class="empty-illustrated-title">' + t("empty.inbox.title") + '</p>' +
        '<p class="empty-illustrated-sub">' + t("empty.inbox.sub") + '</p>';
    } else if (!hasAnyTask) {
      empty.className = "empty-illustrated empty-illustrated--badge";
      empty.innerHTML =
        '<div class="empty-illustrated-badge"><i data-lucide="list-todo"></i></div>' +
        '<p class="empty-illustrated-title">' + t("empty.tasks.title_new").replace("{list}", project.name) + '</p>' +
        '<p class="empty-illustrated-sub">' + t("empty.tasks.sub_default") + '</p>' +
        '<button type="button" class="empty-illustrated-cta" data-empty-action="add">' +
          '<i data-lucide="plus"></i> ' + t("empty.cta.add_task") +
        '</button>';
    } else {
      empty.className = "empty-illustrated empty-illustrated--line";
      empty.innerHTML = '<p class="empty-illustrated-line">' + t("empty.tasks.title_filtered") + '</p>';
    }
    taskList.appendChild(empty);
    _wireEmptyStateCTA(empty);
  }

  // "Editar lista" al final de sus tareas — solo móvil (por CSS) y solo
  // para una lista real, no el Inbox: en escritorio ya está la sidebar, y
  // sin este atajo, editar una lista creada desde el chip "+" solo se
  // podía hacer desde Perfil, bastante lejos de donde se acaba de crear.
  if (!isInbox) {
    const editRow = document.createElement("li");
    editRow.className = "task-list-edit-row";
    editRow.innerHTML =
      '<button type="button" class="task-list-edit-btn"><i data-lucide="pencil-line"></i>' +
      escHtml(t("project.edit_this_list")) + "</button>";
    editRow.querySelector("button").addEventListener("click", function() {
      if (_esMovil()) { _abrirHojaLista(project); return; }
      showProjectMenu(project, this);
    });
    taskList.appendChild(editRow);
  }

  _renderTasksFooter(project, isInbox);

  if (window.lucide) lucide.createIcons();
  _restaurarScroll();
}

/** Contadores / título de la vista proyecto. El Inbox cuenta el pool completo. */
function _renderTasksFooter(project, isInbox) {
  let poolTasks = project.tasks;
  if (isInbox) {
    poolTasks = [];
    projects.forEach(function(p) {
      poolTasks = poolTasks.concat(p.tasks || []);
    });
  }
  const hoyISO = _localDateISO(new Date());
  const pendientes = poolTasks.filter(function(t) { return !t.done; });
  const pending = pendientes.length;
  const vencidas = pendientes.filter(function(t) { return t.dueDate && t.dueDate < hoyISO; }).length;
  const paraHoy  = pendientes.filter(function(t) { return t.dueDate === hoyISO; }).length;
  // La siguiente fecha por llegar (sin contar hoy ni lo vencido): es lo que
  // obligaba a recorrer la lista con la vista para saberlo.
  const proxima = pendientes
    .filter(function(t) { return t.dueDate && t.dueDate > hoyISO; })
    .map(function(t) { return t.dueDate; })
    .sort()[0];

  // Bajo el título, la fecha de hoy (maqueta del Inbox, dic-2026). Este
  // subtítulo es el de PC: el móvil tiene el suyo (_setMobileSubtitle).
  var locale = getLang() === "en" ? "en-GB" : "es-ES";
  projectSubtitle.textContent = new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  // El pie de la lista («0 de 5 hechas · 1 vencida…» con su barra), quitado
  // de momento (19-dic): el usuario no lo quiere en ninguna vista por ahora.
  // Sin esta llamada #task-list-pie se queda con su `hidden` del HTML.
  // _pintarPieLista y su CSS se quedan para cuando vuelva.
  // _pintarPieLista({
  //   total: poolTasks.length, hechas: poolTasks.length - pending, vencidas: vencidas, paraHoy: paraHoy, proxima: proxima,
  // });
  // El anillo de progreso, el mismo de Hoy y el de cada lista en la barra
  // lateral. Sin tareas no hay nada que medir y se retira. En PC no se ve
  // en las listas (ver escritorio-hoja.css), pero el móvil lo sigue usando.
  _renderHoyHeaderExtra(poolTasks.length - pending, poolTasks.length, 0);
  _setMobileSubtitle(pending, vencidas);
  var mobileHeaderCount = document.getElementById("mobile-header-count");
  if (mobileHeaderCount) mobileHeaderCount.textContent = pending + " pendiente" + (pending === 1 ? "" : "s");
  document.title = pending > 0
    ? "(" + pending + ") " + project.name + " — AnTrack"
    : project.name + " — AnTrack";
}

/**
 * Pie de una lista en PC: una barra con la parte hecha y debajo «0 de 5
 * hechas · 1 vencida · 1 para hoy · próxima: mar 23»; con todo hecho,
 * «5 de 5 hechas · todo en el hormiguero». Sin tareas no sale: la lista
 * vacía ya lo dice. El nodo se reutiliza entre renders (el diff de la
 * lista no lo toca: está fuera del <ul>), así que la barra anima su ancho
 * al marcar una tarea.
 * @param {{total:number, hechas:number, vencidas:number, paraHoy:number, proxima:(string|undefined)}} d
 */
function _pintarPieLista(d) {
  var pie = document.getElementById("task-list-pie");
  if (!pie) return;
  pie.hidden = !d.total;
  if (!d.total) return;
  var pct = Math.round((d.hechas / d.total) * 100);
  var barra = pie.querySelector(".task-list-pie-barra");
  barra.setAttribute("aria-valuenow", String(pct));
  pie.querySelector(".task-list-pie-relleno").style.width = pct + "%";
  // «{done} de {total} hechas» con la cuenta en negrita: se escapa la
  // plantilla y luego se envuelve lo que va de {done} a {total}.
  var cuenta = escHtml(t("hoy.done_of")).replace(/\{done\}(.*?)\{total\}/, function(_, medio) {
    return "<b>" + d.hechas + medio + d.total + "</b>";
  });
  var partes = [cuenta];
  if (d.vencidas) {
    partes.push('<span class="subtitle-vencidas">' +
      escHtml(_plural(d.vencidas, "header.overdue_one", "header.overdue_other")) + "</span>");
  }
  if (d.paraHoy) partes.push(escHtml(t("header.for_today").replace("{n}", String(d.paraHoy))));
  if (d.proxima) {
    partes.push(escHtml(t("header.next").replace("{date}", formatDueLabel(d.proxima).toLowerCase())));
  }
  if (d.hechas === d.total) partes.push('<span class="subtitle-hecho">' + escHtml(t("list.footer_all_done")) + "</span>");
  var html = partes.join('<span class="subtitle-sep">·</span>');
  var texto = pie.querySelector(".task-list-pie-texto");
  if (texto.innerHTML !== html) texto.innerHTML = html;
}

/** Elige singular o plural y sustituye {n}. */
function _plural(n, claveUno, claveVarios) {
  return t(n === 1 ? claveUno : claveVarios).replace("{n}", String(n));
}

/** Pinta un badge de solo lectura con la prioridad de la tarea (o nada). */
// ─── HUECOS VACÍOS DE LA FILA (escritorio) ───────────────────
// En escritorio cada tipo de chip tiene su columna fija, y cuando una
// tarea no lo tiene queda un hueco. Ese hueco se aprovecha para dos
// cosas:
//
//  · Sugerencias. Si el título insinúa una repetición ("informe
//    mensual") o que es importante ("URGENTE: …"), el hueco enseña un
//    fantasma punteado que se acepta de un clic o se descarta con la ✕.
//    La lógica vive en utils/title-hints.js.
//  · Brotes. El resto de huecos se rellena en reposo con su acción muy
//    tenue —fecha, repetir, importante— y al pasar el ratón por la fila
//    cobra fuerza.
//
// Móvil no entra: su fila no tiene columnas y se edita con su popover.

// Los descartes son POR DISPOSITIVO a propósito: guardarlos en la tarea
// los haría viajar, pero tocaría el modelo de datos y lo que se
// sincroniza, y no merece la pena arriesgar eso por una sugerencia.
const DESCARTES_KEY = "antrack-sugerencias-descartadas";

// Se consultan una vez por fila en cada repintado; releer y parsear el
// JSON de localStorage en cada una sobraba. Se invalida al escribir.
var _descartesCache = null;

/** @returns {Record<string, string[]>} */
function _leerDescartes() {
  if (_descartesCache) return _descartesCache;
  try {
    const v = JSON.parse(localStorage.getItem(DESCARTES_KEY) || "{}");
    _descartesCache = v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch (_) {
    _descartesCache = {};
  }
  return _descartesCache;
}

function _descartesDe(taskId) {
  const v = _leerDescartes()[taskId];
  return Array.isArray(v) ? v : [];
}

function _descartarSugerencia(taskId, clave) {
  const todos = Object.assign({}, _leerDescartes());
  const lista = Array.isArray(todos[taskId]) ? todos[taskId].slice() : [];
  if (lista.indexOf(clave) === -1) lista.push(clave);
  todos[taskId] = lista;
  // Se podan las tareas que ya no existen: si no, la clave crecería para
  // siempre con ids de tareas borradas.
  const vivas = new Set();
  projects.forEach(function(pr) { (pr.tasks || []).forEach(function(tk) { vivas.add(tk.id); }); });
  Object.keys(todos).forEach(function(id) { if (!vivas.has(id)) delete todos[id]; });
  _descartesCache = todos;
  try { localStorage.setItem(DESCARTES_KEY, JSON.stringify(todos)); } catch (_) { /* cuota: sin persistir */ }
}

/**
 * Botón de brote: tenue en reposo, cobra fuerza al pasar el ratón por la fila.
 *
 * Fuera del tabulador y del árbol accesible: es un atajo de ratón, no la
 * única vía —el panel de detalle hace lo mismo—, y con foco cada fila
 * sumaría tres paradas invisibles al recorrer la lista con el teclado.
 */
function _brote(tipo, iconoHtml, titulo, texto) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "chip-brote";
  b.dataset.brote = tipo;
  b.tabIndex = -1;
  b.setAttribute("aria-hidden", "true");
  b.title = titulo;
  b.innerHTML = iconoHtml;
  if (texto) {
    const s = document.createElement("span");
    s.className = "chip-brote-texto";
    s.textContent = texto;
    b.appendChild(s);
  }
  return b;
}

/**
 * Fantasma de sugerencia: un chip punteado con "?" que se acepta de un
 * clic, más una ✕ que solo asoma al pasar el ratón o al tabular.
 * A diferencia del brote sí es accesible: es información, no un atajo.
 */
function _fantasma(tipo, clave, iconoHtml, etiqueta, descripcion) {
  const w = document.createElement("span");
  w.className = "chip-sugerencia chip-sugerencia--" + tipo;

  const ok = document.createElement("button");
  ok.type = "button";
  ok.className = "chip-sugerencia-aceptar";
  ok.dataset.sugerencia = clave;
  const aria = t("sugerencia.aplicar").replace("{label}", descripcion);
  ok.setAttribute("aria-label", aria);
  ok.title = aria;
  ok.innerHTML = iconoHtml;
  if (etiqueta) {
    const s = document.createElement("span");
    s.textContent = etiqueta;
    ok.appendChild(s);
  }
  const q = document.createElement("span");
  q.className = "chip-sugerencia-q";
  q.setAttribute("aria-hidden", "true");
  q.textContent = "?";
  ok.appendChild(q);

  const x = document.createElement("button");
  x.type = "button";
  x.className = "chip-sugerencia-descartar";
  x.dataset.sugerenciaDescartar = clave;
  x.setAttribute("aria-label", t("sugerencia.descartar"));
  x.title = t("sugerencia.descartar");
  x.innerHTML = '<i data-lucide="x"></i>';

  w.appendChild(ok);
  w.appendChild(x);
  return w;
}

/**
 * La bandera de importante se quita con un clic sobre ella, igual que el
 * brote la pone. Sigue siendo un chip informativo para el lector de
 * pantalla ("Importante"): como el brote, quitarla así es un atajo de
 * ratón y el panel de detalle es la vía accesible. El tooltip sí dice lo
 * que hará el clic.
 */
function _bandera_quitable(el) {
  el.dataset.quitar = "importante";
  el.title = t("chip.remove_important");
}

/** Rellena los huecos de fecha, repetir e importante de una fila. */
function _pintarHuecos(task, node) {
  const cRecur = node.querySelector(".task-recur-container");
  const cPrio  = node.querySelector(".task-priority-container");
  const cFecha = node.querySelector(".task-due-container");
  [cRecur, cPrio, cFecha].forEach(function(c) {
    if (c) c.querySelectorAll(".chip-brote, .chip-sugerencia").forEach(function(el) { el.remove(); });
  });

  // Sin `done` a propósito. Completar no repinta los chips —reiniciaría su
  // apagado en cadena, ver `firmaChips`—, así que si esto dependiera de
  // `done`, una tarea reabierta se quedaría sin sugerencias hasta el
  // siguiente cambio de título. Se pintan siempre y el CSS las esconde
  // en las filas hechas.
  const sug = sugerenciasPara(
    { text: task.text, recurDays: task.recurDays, priority: task.priority },
    _descartesDe(task.id)
  );
  const sugRecur = sug.find(function(x) { return x.campo === "recur"; });
  const sugImp   = sug.find(function(x) { return x.campo === "importante"; });

  if (cRecur && taskPrefs.showRecur !== false && !cRecur.querySelector(".recur-badge")) {
    cRecur.appendChild(sugRecur
      ? _fantasma("recur", sugRecur.clave, '<i data-lucide="repeat"></i>', sugRecur.valor + "d", RECUR_LABEL(sugRecur.valor))
      : _brote("recur", '<i data-lucide="repeat"></i>', t("brote.recur")));
  }
  if (cPrio && taskPrefs.showPriority !== false && !cPrio.querySelector(".priority-badge")) {
    cPrio.appendChild(sugImp
      ? _fantasma("importante", sugImp.clave, '<i data-lucide="flag"></i>', "", IMPORTANT_LABEL())
      : _brote("importante", '<i data-lucide="flag"></i>', t("brote.importante")));
  }
  if (cFecha && !cFecha.querySelector(".due-badge")) {
    cFecha.appendChild(_brote("fecha", '<i data-lucide="calendar-plus"></i>', t("brote.fecha"), t("brote.fecha_corto")));
  }
}

/**
 * Lo que hace cada brote o sugerencia al pulsarlo. Es el mismo en Inbox
 * y en Hoy, así que se crea aquí una vez por fila en vez de repetirlo.
 *
 * Son <button>, y el clic de ambas filas ya ignora los botones: no
 * abren el detalle por su cuenta.
 */
function _manejadorHuecos(task, project) {
  return function(e) {
    const descartar = e.target.closest("[data-sugerencia-descartar]");
    const aceptar   = e.target.closest("[data-sugerencia]");
    const brote     = e.target.closest("[data-brote]");
    // Quitar solo en escritorio, como los brotes que ponen la bandera: en
    // móvil la fila entera se toca para abrirla, y la bandera está en medio.
    // Se comprueba antes de frenar el clic para que ahí siga abriendo.
    const quitar    = window.matchMedia("(min-width: 769px)").matches && e.target.closest("[data-quitar]");
    if (!descartar && !aceptar && !brote && !quitar) return;
    e.stopPropagation();

    if (quitar) {
      task.priority = null;
      // Quitarla a mano es rechazar la sugerencia: si el título la pide
      // ("urgente", "importante"…), sin esto el hueco volvía a proponerla
      // en el mismo instante.
      const volveria = sugerenciasPara(
        { text: task.text, recurDays: task.recurDays, priority: null },
        _descartesDe(task.id)
      ).some(function(x) { return x.campo === "importante"; });
      if (volveria) _descartarSugerencia(task.id, "importante");
      saveAndRender();
      return;
    }

    if (descartar) {
      _descartarSugerencia(task.id, descartar.dataset.sugerenciaDescartar);
      renderTasks();
      return;
    }
    if (aceptar) {
      const clave = aceptar.dataset.sugerencia;
      // Lo mismo que hace el popover de repetir: solo `recurDays`, sin
      // inventarse una fecha.
      if (clave === "importante") task.priority = "high";
      else if (clave.indexOf("recur:") === 0) task.recurDays = parseInt(clave.slice(6), 10);
      saveAndRender();
      return;
    }

    const tipo = brote.dataset.brote;
    if (tipo === "importante") {
      task.priority = "high";
      saveAndRender();
      return;
    }
    // Fecha y repetir no se reconstruyen dentro de la fila: se abre el
    // detalle con su campo ya desplegado, y así se reutilizan tal cual el
    // calendario, los atajos y las opciones de repetición.
    openTaskDetail(task.id, project.id);
    const campo = document.getElementById(tipo === "fecha" ? "task-detail-date-btn" : "task-detail-recur-btn");
    if (campo) campo.click();
  };
}

/**
 * Huecos de una fila de Hoy. Distinta de _pintarHuecos porque aquí no hay
 * contenedores por chip: los chips cuelgan directamente de `.today-meta`
 * y el CSS los coloca en su columna por clase, así que brotes y fantasmas
 * van al mismo sitio y se colocan igual.
 *
 * Sin brote de fecha, a diferencia de Inbox: en Hoy toda fila ya tiene su
 * fecha (Vencidas), su píldora "Mover a hoy" (Sin fecha) o es de hoy por
 * definición (Para hoy). No queda ningún hueco de fecha que rellenar.
 */
function _pintarHuecosHoy(task, meta) {
  if (!meta) return;
  const sug = sugerenciasPara(
    { text: task.text, recurDays: task.recurDays, priority: task.priority },
    _descartesDe(task.id)
  );
  const sugRecur = sug.find(function(x) { return x.campo === "recur"; });
  const sugImp   = sug.find(function(x) { return x.campo === "importante"; });

  if (taskPrefs.showPriority !== false && !task.priority) {
    meta.appendChild(sugImp
      ? _fantasma("importante", sugImp.clave, '<i data-lucide="flag"></i>', "", IMPORTANT_LABEL())
      : _brote("importante", '<i data-lucide="flag"></i>', t("brote.importante")));
  }
  if (taskPrefs.showRecur !== false && !task.recurDays) {
    meta.appendChild(sugRecur
      ? _fantasma("recur", sugRecur.clave, '<i data-lucide="repeat"></i>', sugRecur.valor + "d", RECUR_LABEL(sugRecur.valor))
      : _brote("recur", '<i data-lucide="repeat"></i>', t("brote.recur")));
  }
}

function renderPriorityBadge(task, container) {
  if (!container) return;
  container.innerHTML = "";
  // Completar ya no esconde los chips: la fila completada sigue diciendo
  // de qué lista era y qué prioridad tenía. Lo único que cambia es que
  // el título se apaga.
  if (!task.priority) return;
  // Ya no hay niveles: una bandera roja es "importante", sin más.
  const badge = document.createElement("span");
  badge.className = "priority-badge";
  labelChip(badge, IMPORTANT_LABEL());
  _bandera_quitable(badge);
  badge.innerHTML = '<i data-lucide="flag"></i>';
  container.appendChild(badge);
}

/** Pinta un badge de solo lectura con la campana de recordatorio (o nada). */
function renderReminderBadge(task, container) {
  if (!container) return;
  container.innerHTML = "";
  if (!task.reminderAt) return;
  const badge = document.createElement("span");
  badge.className = "reminder-badge";
  labelChip(badge, t("chip.reminder_label"));
  badge.innerHTML = '<i data-lucide="bell"></i>';
  container.appendChild(badge);
}

/**
 * Elimina una tarea con soporte de deshacer. Compartida por el atajo de
 * teclado, el menú contextual y el pie del panel de detalle.
 */
function deleteTaskWithUndo(task, project) {
  const taskIndex = project.tasks.findIndex(function(tk) { return tk.id === task.id; });
  if (taskIndex === -1) return;
  _undoStack = { projectId: project.id, task: JSON.parse(JSON.stringify(task)), index: taskIndex };
  if (openDetailTaskId === task.id) closeTaskDetail();
  project.tasks = project.tasks.filter(function(tk) { return tk.id !== task.id; });
  saveAndRender();
  showUndoToast();
}

// ─── ENLACES ADJUNTOS ─────────────────────────────────────────
// Una tarea puede llevar enlaces (Drive, un PDF, Figma…). Se guardan con
// la tarea, así que se sincronizan y van en la copia como el resto. Solo
// http(s): ver utils/links.js.

/** Añade un enlace a la tarea abierta. Devuelve false si no es válido. */
function _anadirEnlace(texto) {
  var open = _getOpenDetailTask();
  if (!open) return false;
  var url = normalizarEnlace(texto);
  if (!url) return false;
  var task = open.task;
  if (!Array.isArray(task.links)) task.links = [];
  if (task.links.some(function(l) { return l.url === url; })) return true;   // ya estaba
  if (task.links.length >= ENLACES_MAX) return false;
  task.links.push({ id: generateId(), url: url, title: tituloDe(url) });
  _enlaceRecienAnadido = url;
  saveAndRenderDetail();
  return true;
}

var _enlaceRecienAnadido = null;

function _avisarEnlaceNoValido() {
  var input = _detailPanelEls.linkInput;
  if (!input) return;
  input.classList.remove("campo-no-valido");
  void input.offsetWidth;
  input.classList.add("campo-no-valido");
  input.setAttribute("aria-invalid", "true");
  input.title = t("detail.link_invalid");
  setTimeout(function() { input.classList.remove("campo-no-valido"); input.removeAttribute("aria-invalid"); input.title = ""; }, 1200);
}

/** Lista de enlaces del panel de detalle. */
function _pintarEnlacesDetalle(task) {
  var els = _detailPanelEls;
  if (!els.links) return;
  var enlaces = Array.isArray(task.links) ? task.links : [];
  if (els.linkCount) els.linkCount.textContent = enlaces.length ? " · " + enlaces.length : "";
  els.links.innerHTML = "";
  enlaces.forEach(function(l) {
    var li = document.createElement("li");
    li.className = "task-link";
    li.dataset.linkId = l.id;
    var a = document.createElement("a");
    a.className = "task-link-a";
    a.href = l.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.title = l.url;
    a.innerHTML = '<span class="task-link-ico"><i data-lucide="link"></i></span>' +
      '<span class="task-link-cuerpo"><span class="task-link-titulo"></span><span class="task-link-dominio"></span></span>' +
      '<i data-lucide="arrow-up-right" class="task-link-abrir"></i>';
    var dominio = dominioDe(l.url);
    a.querySelector(".task-link-titulo").textContent = l.title || dominio;
    // Si el nombre ya es el dominio, no se repite debajo.
    if ((l.title || dominio) === dominio) a.querySelector(".task-link-dominio").remove();
    else a.querySelector(".task-link-dominio").textContent = dominio;
    var quitar = document.createElement("button");
    quitar.type = "button";
    quitar.className = "task-link-quitar";
    quitar.setAttribute("aria-label", t("detail.link_remove"));
    quitar.title = t("detail.link_remove");
    quitar.innerHTML = '<i data-lucide="x"></i>';
    quitar.addEventListener("click", function() {
      var open = _getOpenDetailTask();
      if (!open || !Array.isArray(open.task.links)) return;
      open.task.links = open.task.links.filter(function(x) { return x.id !== l.id; });
      if (_sinAnimarFilas()) { saveAndRenderDetail(); return; }
      li.animate([{ opacity: 1, transform: "translateX(0)" }, { opacity: 0, transform: "translateX(8px)" }],
        { duration: 160, easing: "ease-in" }).onfinish = saveAndRenderDetail;
    });
    li.appendChild(a);
    li.appendChild(quitar);
    els.links.appendChild(li);
    if (_enlaceRecienAnadido === l.url && !_sinAnimarFilas()) {
      li.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 220, easing: FILA_CURVA });
    }
  });
  _enlaceRecienAnadido = null;
  if (window.lucide) window.lucide.createIcons({ nodes: [els.links] });
}

/** Duplica una tarea (con sus subtareas) justo debajo del original. */
function duplicateTask(task, project) {
  const idx = project.tasks.findIndex(function(tk) { return tk.id === task.id; });
  if (idx === -1) return;
  const copy = JSON.parse(JSON.stringify(task));
  copy.id = generateId();
  copy.subtasks = (copy.subtasks || []).map(function(s) { return Object.assign({}, s, { id: generateId() }); });
  copy.links = (copy.links || []).map(function(l) { return Object.assign({}, l, { id: generateId() }); });
  project.tasks.splice(idx + 1, 0, copy);
  saveAndRender();
}

/**
 * Actualiza el estado visible de un nodo de tarea sin tocar
 * listeners. Asume que el nodo ya fue construido por _buildTaskNode.
 */
/**
 * Escribe el título de una fila dentro de su `.title-ink`, el span en
 * línea donde se pinta el barrido de completar. Va en un span y no en el
 * contenedor porque éste ocupa toda la fila: el degradado se repartía
 * sobre ese ancho y un título corto se apagaba en una fracción del
 * recorrido. Un elemento en línea mide lo que miden sus letras.
 *
 * Reutiliza el span si ya está: las filas de lista se refrescan en sitio
 * al marcarlas y el barrido es una transición, que solo corre sobre un
 * elemento que ya existía. Un span recién creado nace en su estado final.
 */
function _setRowTitle(el, text) {
  // El título puede llevar detrás el indicador de enlaces (ver
  // _pintarIndicadorEnlaces): se busca la tinta entre los hijos en vez de
  // exigir que sea el único, o se rehacía en cada repintado y cortaba el
  // tachado animado al completar.
  var ink = el.firstElementChild;
  if (!ink || !ink.classList.contains("title-ink") || el.firstChild !== ink) {
    ink = document.createElement("span");
    ink.className = "title-ink";
    var ind = el.querySelector(":scope > .title-links");
    el.replaceChildren(ink);
    if (ind) el.appendChild(ind);
  }
  if (ink.textContent !== text) ink.textContent = text;
}

/**
 * Clip de enlaces tras el título de la fila: icono y número, solo si la
 * tarea tiene alguno. Va dentro del título y no en las columnas de chips
 * de escritorio, que tienen un hueco fijo por tipo y no hay sitio libre.
 */
function _pintarIndicadorEnlaces(el, task) {
  if (!el) return;
  var n = Array.isArray(task.links) ? task.links.length : 0;
  var ind = el.querySelector(":scope > .title-links");
  if (!n) { if (ind) ind.remove(); return; }
  if (!ind) {
    ind = document.createElement("span");
    ind.className = "title-links";
    el.appendChild(ind);
  }
  var etiqueta = _plural(n, "row.links_one", "row.links_other");
  if (ind.dataset.n !== String(n)) {
    ind.dataset.n = String(n);
    ind.innerHTML = '<i data-lucide="link"></i><span></span>';
    ind.querySelector("span").textContent = String(n);
    if (window.lucide) window.lucide.createIcons({ nodes: [ind] });
  }
  ind.title = etiqueta;
  ind.setAttribute("aria-label", etiqueta);
}

function _updateTaskNode(node, task) {
  const checkbox = node.querySelector(".task-toggle");
  const text     = node.querySelector(".task-text");

  checkbox.checked    = task.done;
  checkbox.setAttribute("aria-label", _toggleLabel(task.done));
  _pintarAnilloSubtareas(checkbox.parentElement, task);
  _setRowTitle(text, task.text);
  _pintarIndicadorEnlaces(text, task);
  node.classList.toggle("done", task.done);

  // A diferencia de Hoy, esta fila NO se recrea al marcarla: se refresca
  // en sitio. Así que la clase se pone aquí y se retira sola al acabar,
  // porque si se quedara pegada la animación no volvería a dispararse.
  // Se filtra por nombre: `animationend` burbujea, y cualquier otra
  // animación de la fila la cortaría antes de tiempo.
  if (_justToggledId === task.id) {
    const clase = _justToggledDone ? "task-item--celebrate" : "task-item--reopen";
    const anim  = _justToggledDone ? "check-pop" : "check-release";
    _justToggledId = null;
    node.classList.add(clase);
    node.addEventListener("animationend", function onToggleEnd(e) {
      if (e.animationName !== anim) return;
      node.classList.remove(clase);
      node.removeEventListener("animationend", onToggleEnd);
    });
  }

  // Los chips se rehacen a base de vaciar y volver a crear el nodo, así que
  // repintarlos sin necesidad reinicia sus transiciones y provoca un
  // parpadeo en TODA la lista cada vez que se toca una sola tarea. Con una
  // firma de lo que les afecta, un render que no cambia nada no los toca.
  const firmaChips = [
    task.priority || "",
    task.reminderAt || "",
    task.dueDate || "",
    task.recurDays || "",
    node._showList && node._project ? node._project.id : "",
    node._showList && node._project ? node._project.name : "",
    getLang(),
    // Preferencias de detalles visibles: cambiarlas desde el modal debe
    // repintar los chips aunque la tarea en sí no haya cambiado.
    taskPrefs.showPriority, taskPrefs.showReminder, taskPrefs.showList, taskPrefs.showRecur,
    isSimpleMobile(),
    // Las sugerencias salen del título y dependen de lo descartado:
    // cambiar cualquiera de los dos tiene que repintar los huecos.
    task.text || "",
    _descartesDe(task.id).join(","),
  ].join("|");
  if (node._firmaChips !== firmaChips) {
    node._firmaChips = firmaChips;
    if (taskPrefs.showPriority === false) node.querySelector(".task-priority-container").innerHTML = "";
    else renderPriorityBadge(task, node.querySelector(".task-priority-container"));
    if (taskPrefs.showReminder === false) node.querySelector(".task-reminder-container").innerHTML = "";
    else renderReminderBadge(task, node.querySelector(".task-reminder-container"));
    // La etiqueta de lista solo aparece si la fila no cuelga de una cabecera
    // de grupo que ya la nombre (lo decide _buildTaskNode y queda en el nodo).
    if (taskPrefs.showList === false) node.querySelector(".task-list-container").innerHTML = "";
    else renderListBadge(node._showList ? node._project : null,
                    node.querySelector(".task-list-container"));
    renderDueBadge(task, node.querySelector(".task-due-container"));
    if (taskPrefs.showRecur === false) node.querySelector(".task-recur-container").innerHTML = "";
    else renderRecurBadge(task, node.querySelector(".task-recur-container"));
    _pintarHuecos(task, node);
  }

  // El panel de detalle (columna derecha) sustituye a la expansión en la
  // fila — solo marcamos si su panel está abierto (barra de acento).
  node.classList.toggle("detail-open", openDetailTaskId === task.id);

  // El texto se corta con puntos suspensivos: el tooltip lo deja leer
  // entero (mismo detalle que la fila de v1).
  text.title = task.text;
}

/**
 * Crea un nodo de tarea desde el template, ata todos los listeners
 * (que capturan `task` y `project` en closure), y aplica el estado
 * visual inicial vía _updateTaskNode. Se cachea la referencia al
 * task en `node._task` para detectar cambios de identidad.
 */
function _buildTaskNode(task, project, showList) {
    const node       = template.content.firstElementChild.cloneNode(true);
    node.setAttribute("data-task-id", task.id);
    // El proyecto de la fila y si debe mostrar su etiqueta de lista viajan
    // con el nodo: _updateTaskNode los reutiliza al refrescar sin rebuild.
    node._project    = project;
    node._showList   = !!showList;
    node.setAttribute("draggable", "false");
    // Color del proyecto → el check de completar usa este acento.
    node.style.setProperty("--task-accent", _projectColor(project));

    const checkbox = node.querySelector(".task-toggle");
    const text     = node.querySelector(".task-text");

    // Brotes y sugerencias de los huecos vacíos (ver _pintarHuecos).
    const onHueco = _manejadorHuecos(task, project);
    node.querySelector(".task-meta").addEventListener("click", onHueco);
    node.querySelector(".task-due-container").addEventListener("click", onHueco);

    // Badge de fecha vencida: pulsable, mueve la tarea a hoy sin abrir el panel.
    node.querySelector(".task-due-container").addEventListener("click", function(e) {
      const btn = e.target.closest('[data-due-action="move-today"]');
      if (!btn) return;
      e.stopPropagation();
      task.dueDate = _localDateISO(new Date());
      saveAndRender();
    });

    checkbox.addEventListener("click", function(e) { e.stopPropagation(); });
    // El cambio se aplica y repinta en el acto. Antes se esperaba a que
    // corriese una animación de fila (460ms al completar, 220 al
    // descompletar) y marcar varias seguidas se sentía pegajoso; la
    // celebración de ahora es solo visual y no retiene nada.
    checkbox.addEventListener("change", function() {
      task.done = checkbox.checked;
      _justToggledId   = task.id;
      _justToggledDone = task.done;
      _logCompletado(task, task.done);
      if (task.done && task.recurDays) {
        // La tarea SE QUEDA marcada y con su fecha: completarla no la hacía
        // desaparecer de Hoy en el acto, que es lo que se veía antes al
        // adelantar la fecha aquí mismo. El salto a la siguiente vuelta lo
        // hace `_reactivarRecurrentes()` cuando llega el día.
        saveAndRender();
        _showRecurToast(task.recurDays, _proximaRecurrencia(task));
        return;
      }
      saveAndRender();
    });

    // Sin renombrar por doble clic: la fila entera es un solo objetivo
    // clicable (abre el detalle). Para renombrar está «Renombrar» en el
    // menú de la tarea, que llama al mismo startInlineEdit.

    function openTaskActionsMenu(anchorOrPoint) {
      closeCtxMenu();

      var items = [
        { icon: "pencil-line", label: t("action.rename"),   action: function() { startInlineEdit(text, task); } },
        { icon: "panel-right-open", label: t("detail.open"),     action: function() { openTaskDetail(task.id, project.id); } },
        { icon: "copy", label: t("action.duplicate"), action: function() { duplicateTask(task, project); } },
        null,
        {
          icon: "folder-input",
          label: t("task.move_to_project"),
          action: async function() {
            var targetId = await modalProjectPicker(project.id);
            if (!targetId) return;
            var target = projects.find(function(p) { return p.id === targetId; });
            if (!target) return;
            var idx = project.tasks.findIndex(function(tk) { return tk.id === task.id; });
            if (idx === -1) return;
            var moved = project.tasks.splice(idx, 1)[0];
            if (openDetailTaskId === moved.id) openDetailProjectId = target.id;
            target.tasks.unshift(moved);
            saveAndRender();
          }
        },
        { icon: "trash-2", label: t("action.delete"), danger: true, action: function() { deleteTaskWithUndo(task, project); } },
      ];

      var menu = _buildCtxMenu(items);
      if (anchorOrPoint && typeof anchorOrPoint.x === "number") {
        positionCtxMenuAt(menu, anchorOrPoint.x, anchorOrPoint.y);
      } else {
        positionCtxMenu(menu, anchorOrPoint);
      }
      _ctxMenu = menu;
      requestAnimationFrame(function() {
        _ctxCloseHandler = function(ev) {
          if (!menu.contains(ev.target)) closeCtxMenu();
        };
        document.addEventListener("mousedown", _ctxCloseHandler);
      });
    }

    // ── Menú contextual (click derecho) ──────────────────────
    node.addEventListener("contextmenu", async function(e) {
      if (e.target.closest("button, input")) return;
      e.preventDefault();
      if (_hoyArrastre) return;   // mantener pulsado para reordenar
      // Móvil: mantener pulsado abre la misma hoja que tocar.
      if (_esMovil()) { _abrirHojaTarea(task, project); return; }
      openTaskActionsMenu({ x: e.clientX, y: e.clientY });
    });

    // ── Pulsar la fila abre el panel de detalle; volver a pulsarla lo
    // cierra. Antes cerrarlo pedía doble clic. ──
    node.addEventListener("click", function(e) {
      if (e.target.closest("button")) return;
      if (e.target.closest("input")) return;
      // Móvil: hoja desde abajo con lo rápido (fecha, repetir, importante)
      // y las acciones (ver _abrirHojaTarea).
      if (isSimpleMobile()) { _abrirHojaTarea(task, project); return; }
      if (openDetailTaskId === task.id) { closeTaskDetail(); return; }
      openTaskDetail(task.id, project.id);
    });
    node.addEventListener("keydown", function(e) {
      if (e.target.closest("button, input")) return;

      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (isSimpleMobile()) { _abrirHojaTarea(task, project); return; }
        // Alterna, como el clic y como anuncia el modal de atajos.
        if (openDetailTaskId === task.id) { closeTaskDetail(); return; }
        openTaskDetail(task.id, project.id);
        return;
      }

      if (e.key === "e" || e.key === "E") {
        e.preventDefault();
        startInlineEdit(text, task);
        return;
      }

      if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        checkbox.click();
        return;
      }

      if (e.key === "Delete") {
        e.preventDefault();
        deleteTaskWithUndo(task, project);
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        const items = Array.from(taskList.querySelectorAll(".task-item"));
        const idx = items.indexOf(node);
        if (idx > 0) items[idx - 1].focus();
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        const items = Array.from(taskList.querySelectorAll(".task-item"));
        const idx = items.indexOf(node);
        if (idx < items.length - 1) items[idx + 1].focus();
        return;
      }
    });

    // En el móvil se reordena como en Hoy; en el PC, arrastrando (que además
    // deja soltarla en una lista de la barra lateral).
    if (_esMovil()) _reordenableEnLista(node);
    else initDragDrop(node, task.id);
    if (window.matchMedia("(max-width: 768px)").matches) {
      initSwipeGesture(node, task, project);
    }

    // Marcar referencia para detectar cambio de objeto en renders
    // futuros y aplicar el estado visual inicial.
    node._task = task;
    _updateTaskNode(node, task);
    return node;
}

// ═══════════════════════════════════════════════════════════════
// PANEL DE DETALLE DE TAREA (columna derecha, prototipo v1)
//
// Las características de la tarea (prioridad, estado, fecha,
// repetición, aviso, nota, subtareas, mover de lista) ya no se editan
// en la fila — se editan aquí, en un panel fijo a la derecha, con el
// mismo mecanismo de "empuje" (ancho animado) que el sidebar.
// ═══════════════════════════════════════════════════════════════

const _detailPanelEls = {
  wrap:         document.getElementById("task-detail-wrap"),
  back:         document.getElementById("task-detail-back"),
  backLabel:    document.getElementById("task-detail-back-label"),
  menuBtn:      document.getElementById("task-detail-menu-btn"),
  close:        document.getElementById("task-detail-close"),
  toggle:       document.getElementById("task-detail-toggle"),
  title:        document.getElementById("task-detail-title"),
  comment:      document.getElementById("task-detail-comment"),
  priority:     document.getElementById("task-detail-priority"),
  dateField:    document.getElementById("task-detail-date-field"),
  dateBtn:      document.getElementById("task-detail-date-btn"),
  dateText:     document.getElementById("task-detail-date-text"),
  dateRapidas:  document.getElementById("task-detail-date-rapidas"),
  recurField:   document.getElementById("task-detail-recur-field"),
  recurBtn:     document.getElementById("task-detail-recur-btn"),
  recurText:    document.getElementById("task-detail-recur-text"),
  reminderField:document.getElementById("task-detail-reminder-field"),
  reminderBtn:  document.getElementById("task-detail-reminder-btn"),
  reminderText: document.getElementById("task-detail-reminder-text"),
  subtasks:     document.getElementById("task-detail-subtasks"),
  subtaskForm:  document.getElementById("task-detail-subtask-form"),
  subtaskInput: document.getElementById("task-detail-subtask-input"),
  subtaskCount: document.getElementById("task-detail-subtask-count"),
  links:        document.getElementById("task-detail-links"),
  linkForm:     document.getElementById("task-detail-link-form"),
  linkInput:    document.getElementById("task-detail-link-input"),
  linkCount:    document.getElementById("task-detail-link-count"),
  projectField: document.getElementById("task-detail-project-field"),
  projectBtn:   document.getElementById("task-detail-project-btn"),
  projectText:  document.getElementById("task-detail-project-text"),
  projectChevron: document.getElementById("task-detail-project-chevron"),
  deleteBtn:    document.getElementById("task-detail-delete-btn"),
};

/** Busca la tarea/proyecto abiertos en el panel. Null si ya no existen
 *  (borrados, movidos por sync…) — el caller debe cerrar el panel. */
function _getOpenDetailTask() {
  if (!openDetailTaskId || !openDetailProjectId) return null;
  const project = projects.find(function(p) { return p.id === openDetailProjectId; });
  if (!project) return null;
  const task = project.tasks.find(function(tk) { return tk.id === openDetailTaskId; });
  if (!task) return null;
  return { task: task, project: project };
}

/**
 * Marca la fila cuyo panel está abierto y desmarca la anterior. Antes se
 * repintaba la lista entera solo para esto, y con muchas tareas el panel
 * tardaba en arrancar.
 */
function _marcarFilaAbierta() {
  if (!taskList) return;
  taskList.querySelectorAll("[data-task-id], [data-hoy-task-id], [data-habit-id]").forEach(function(fila) {
    var d = fila.dataset;
    fila.classList.toggle("detail-open", d.habitId
      ? d.habitId === openDetailHabitId
      : Boolean(openDetailTaskId) && (d.taskId || d.hoyTaskId) === openDetailTaskId);
  });
}

function openTaskDetail(taskId, projectId) {
  cerrarNotaAbierta(true);
  // Abrir con el panel ya abierto es cambiar de tarea, no un relevo con
  // el rail: ahí no hay nada que retirar.
  var yaAbierto = Boolean(_detailPanelEls.wrap)
    && _detailPanelEls.wrap.classList.contains("task-detail-wrap--open");
  // De qué lado viene la tarea nueva, para que su contenido entre por ahí.
  var desde = "abrir";
  if (yaAbierto) {
    var filaVieja = openDetailTaskId && taskList
      ? taskList.querySelector('[data-task-id="' + openDetailTaskId + '"], [data-hoy-task-id="' + openDetailTaskId + '"]') : null;
    var filaNueva = taskList
      ? taskList.querySelector('[data-task-id="' + taskId + '"], [data-hoy-task-id="' + taskId + '"]') : null;
    desde = (filaVieja && filaNueva)
      ? (filaNueva.getBoundingClientRect().top > filaVieja.getBoundingClientRect().top ? "abajo" : "arriba")
      : "cambio";
  }
  openDetailTaskId    = taskId;
  openDetailProjectId = projectId;
  _soltarPanelHabito();
  if (_detailPanelEls.wrap) _detailPanelEls.wrap.classList.add("task-detail-wrap--open");
  // Los campos del panel son los de otra tarea: no se comparan con los suyos.
  _detalleCampos = null;
  document.body.classList.add("task-detail-active");
  _renderTaskDetail();
  _cascadaDetalle(desde);
  _marcarFilaAbierta();
  // .task-detail-wrap anima su ancho (62px → 100%/340px) durante
  // 220ms. _renderTaskDetail() ya llamó a
  // _autoGrowTitle() en ese mismo instante, con el textarea todavía
  // estrecho a mitad de esa transición — el título se envolvía en un
  // montón de líneas y esa altura enorme se quedaba fijada para
  // siempre (en móvil, literalmente toda la pantalla). Al terminar la
  // transición de ancho, se vuelve a medir con el layout ya asentado.
  if (_detailPanelEls.wrap) {
    _detailPanelEls.wrap.addEventListener("transitionend", function onEnd(e) {
      if (e.propertyName !== "width" || e.target !== _detailPanelEls.wrap) return;
      _detailPanelEls.wrap.removeEventListener("transitionend", onEnd);
      _autoGrowTitle();
    });
  }
}

function closeTaskDetail() {
  if (!openDetailTaskId && !openDetailHabitId) return;
  openDetailTaskId    = null;
  openDetailProjectId = null;
  _soltarPanelHabito();
  if (_detailPanelEls.wrap) _detailPanelEls.wrap.classList.remove("task-detail-wrap--open");
  document.body.classList.remove("task-detail-active");
  _marcarFilaAbierta();
}

// ═══════════════════════════════════════════════════════════════
// POPOVERS DE CAMPO (fecha, hora, repetir, aviso, lista)
//
// Sustituyen a los modal-box del prototipo anterior: se anclan al
// campo del panel (como en el prototipo v1), no tapan la pantalla.
// Solo uno puede estar abierto a la vez; clic fuera o Escape cierra.
// ═══════════════════════════════════════════════════════════════
let _openPopover = null; // { el, anchorBtn, onDoc, onEsc }

function _closeFieldPopover() {
  if (!_openPopover) return;
  const p = _openPopover;
  _openPopover = null;
  document.removeEventListener("mousedown", p.onDoc, true);
  document.removeEventListener("keydown", p.onEsc, true);
  if (p.anchorBtn) p.anchorBtn.classList.remove("field-btn-open");
  p.el.remove();
}

/**
 * Abre un popover anclado a `fieldEl` (el wrapper `.task-detail-field`,
 * para que ocupe todo el ancho del campo como en el prototipo).
 * Si ya había uno abierto para el mismo botón, simplemente lo cierra
 * (toggle). `buildFn(pop, close)` rellena el contenido.
 */
function _openFieldPopover(fieldEl, anchorBtn, placement, buildFn) {
  const wasOpenForSameBtn = _openPopover && _openPopover.anchorBtn === anchorBtn;
  _closeFieldPopover();
  if (wasOpenForSameBtn) return;

  const pop = document.createElement("div");
  pop.className = "field-popover" + (placement === "up" ? " field-popover--up" : "");

  // En móvil, dentro de una fila a dos columnas (Prioridad+Fecha,
  // Repetir+Recordatorio), el popover se monta como HERMANO de la fila
  // en vez de dentro del campo: si viviera dentro, el campo abierto tenía
  // que ocupar toda la fila para que el popover cupiera entero, dejando al
  // campo vecino huérfano a media columna con un hueco muerto al lado. Como
  // hermano de la fila, ambos campos se quedan intactos arriba y el
  // desplegable aparece debajo, a todo el ancho del panel.
  const row = fieldEl.closest(".task-detail-field-row");
  const isMobile = window.matchMedia("(max-width: 768px)").matches;
  if (row && isMobile) {
    row.parentNode.insertBefore(pop, row.nextSibling);
  } else {
    fieldEl.appendChild(pop);
  }
  if (anchorBtn) anchorBtn.classList.add("field-btn-open");

  function close() { _closeFieldPopover(); }
  buildFn(pop, close);
  if (window.lucide) window.lucide.createIcons({ nodes: [pop] });

  const onDoc = function(e) { if (!fieldEl.contains(e.target) && !pop.contains(e.target)) close(); };
  const onEsc = function(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  setTimeout(function() {
    document.addEventListener("mousedown", onDoc, true);
    document.addEventListener("keydown", onEsc, true);
  }, 0);
  _openPopover = { el: pop, anchorBtn: anchorBtn, onDoc: onDoc, onEsc: onEsc };
}

/** ISO YYYY-MM-DD en hora LOCAL (no UTC como Date#toISOString). */
function _localDateISO(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function _openDatePopover(fieldEl, anchorBtn) {
  const openTask = _getOpenDetailTask();
  if (!openTask) return;
  const task = openTask.task;
  const init = task.dueDate ? new Date(task.dueDate + "T00:00") : new Date();
  let vy = init.getFullYear();
  let vm = init.getMonth();

  _openFieldPopover(fieldEl, anchorBtn, "down", function(pop, close) {
    function render() {
      const localeD = getLang() === "en" ? "en-GB" : "es-ES";
      const todayISO = _localDateISO(new Date());
      const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowISO = _localDateISO(tomorrow);
      const inWeek = new Date(); inWeek.setDate(inWeek.getDate() + 7);
      const inWeekISO = _localDateISO(inWeek);
      const first = new Date(vy, vm, 1);
      const monthTitle = first.toLocaleDateString(localeD, { month: "long", year: "numeric" });
      const offset = (first.getDay() + 6) % 7; // lunes = 0
      const nDays = new Date(vy, vm + 1, 0).getDate();
      const mondayRef = new Date(2024, 0, 1); // un lunes
      const dowNames = Array.from({ length: 7 }, function(_, i) {
        const d = new Date(mondayRef); d.setDate(mondayRef.getDate() + i);
        return d.toLocaleDateString(localeD, { weekday: "narrow" }).toUpperCase();
      });

      let cellsHtml = "";
      for (let i = 0; i < offset; i++) cellsHtml += '<span class="field-popover-cal-empty">·</span>';
      for (let day = 1; day <= nDays; day++) {
        const iso = vy + "-" + String(vm + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
        const cls = ["field-popover-cal-day"];
        if (iso === task.dueDate) cls.push("field-popover-cal-day--selected");
        else if (iso === todayISO) cls.push("field-popover-cal-day--today");
        cellsHtml += '<span class="' + cls.join(" ") + '" data-day-iso="' + iso + '">' + day + '</span>';
      }

      pop.innerHTML =
        '<div class="field-popover-chips">' +
          '<button type="button" class="field-popover-chip' + (task.dueDate === todayISO ? " active" : "") + '" data-quick="today">' + t("date.today") + '</button>' +
          '<button type="button" class="field-popover-chip' + (task.dueDate === tomorrowISO ? " active" : "") + '" data-quick="tomorrow">' + t("date.tomorrow") + '</button>' +
          '<button type="button" class="field-popover-chip' + (task.dueDate === inWeekISO ? " active" : "") + '" data-quick="week">' + t("date.in_week") + '</button>' +
          (task.dueDate ? '<button type="button" class="field-popover-chip field-popover-chip--clear" data-quick="clear">' + t("modal.clear") + '</button>' : "") +
        '</div>' +
        '<div class="field-popover-cal-head">' +
          '<button type="button" class="field-popover-cal-nav" data-cal-nav="-1" aria-label="Mes anterior">‹</button>' +
          '<span class="field-popover-cal-title">' + escHtml(monthTitle) + '</span>' +
          '<button type="button" class="field-popover-cal-nav" data-cal-nav="1" aria-label="Mes siguiente">›</button>' +
        '</div>' +
        '<div class="field-popover-cal-grid">' +
          dowNames.map(function(d) { return '<span class="field-popover-cal-dow">' + d + '</span>'; }).join("") +
          cellsHtml +
        '</div>';

      pop.querySelector('[data-cal-nav="-1"]').addEventListener("click", function() {
        vm--; if (vm < 0) { vm = 11; vy--; }
        render();
      });
      pop.querySelector('[data-cal-nav="1"]').addEventListener("click", function() {
        vm++; if (vm > 11) { vm = 0; vy++; }
        render();
      });
      pop.querySelectorAll("[data-quick]").forEach(function(btn) {
        btn.addEventListener("click", function() {
          const q = btn.dataset.quick;
          task.dueDate = q === "today" ? todayISO : q === "tomorrow" ? tomorrowISO : q === "week" ? inWeekISO : null;
          saveAndRender();
          close();
        });
      });
      pop.querySelectorAll("[data-day-iso]").forEach(function(el) {
        el.addEventListener("click", function() {
          task.dueDate = el.dataset.dayIso;
          saveAndRender();
          close();
        });
      });
    }
    render();
  });
}

function _openRecurPopover(fieldEl, anchorBtn) {
  const openTask = _getOpenDetailTask();
  if (!openTask) return;
  const task = openTask.task;
  const presets = [
    { label: t("recur.daily"),        days: 1  },
    { label: t("recur.every_2_days"), days: 2  },
    { label: t("recur.weekly"),       days: 7  },
    { label: t("recur.biweekly"),     days: 14 },
    { label: t("recur.monthly"),      days: 30 },
  ];

  _openFieldPopover(fieldEl, anchorBtn, "down", function(pop, close) {
    const rowsHtml = presets.map(function(p) {
      const active = task.recurDays === p.days;
      return '<button type="button" class="field-popover-row' + (active ? " active" : "") + '" data-days="' + p.days + '">' +
        '<span class="field-popover-row-label">' + p.label + '</span>' +
        (active ? '<i data-lucide="check"></i>' : "") +
      '</button>';
    }).join("");
    const isPreset = task.recurDays != null && presets.some(function(p) { return p.days === task.recurDays; });

    pop.innerHTML =
      '<div class="field-popover-list">' + rowsHtml + '</div>' +
      '<div class="field-popover-sep"></div>' +
      '<div class="field-popover-input-row">' +
        '<input type="number" min="1" max="3650" placeholder="' + t("modal_recur.custom_placeholder") + '" value="' +
          (task.recurDays && !isPreset ? task.recurDays : "") + '" />' +
        (task.recurDays ? '<button type="button" class="field-popover-chip field-popover-chip--clear">' + t("modal.clear") + '</button>' : "") +
      '</div>';

    pop.querySelectorAll("[data-days]").forEach(function(btn) {
      btn.addEventListener("click", function() {
        task.recurDays = parseInt(btn.dataset.days, 10);
        saveAndRender();
        close();
      });
    });
    const input = pop.querySelector('input[type="number"]');
    input.addEventListener("keydown", function(e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const v = parseInt(input.value, 10);
      task.recurDays = (isNaN(v) || v <= 0) ? null : Math.min(v, 3650);
      saveAndRender();
      close();
    });
    const clearBtn = pop.querySelector(".field-popover-chip--clear");
    if (clearBtn) clearBtn.addEventListener("click", function() {
      task.recurDays = null;
      saveAndRender();
      close();
    });
  });
}

// ═══════════════════════════════════════════════════════════════
// HOJA DE TAREA (móvil)
//
// Tocar una tarea —o mantenerla pulsada— abre una hoja desde abajo con
// lo justo del móvil: título editable, fecha, repetir, subtareas, enlaces,
// duplicar y eliminar (con deshacer). Lo demás (importante, listas, detalle
// completo) es de escritorio.
// Sustituye al panel que se abría dentro de la lista (empujaba las filas
// y repetía el título) y al menú flotante de escritorio.
// ═══════════════════════════════════════════════════════════════
function _abrirHojaTarea(task, project) {
  var base = createSheetBase();
  var overlay = base.overlay, sheet = base.sheet;
  sheet.classList.add("hoja-tarea");
  var cerrada = false;

  function cerrar() {
    if (cerrada) return;
    guardarTitulo();
    cerrada = true;
    closeSheet(overlay);
  }
  overlay._cancel = cerrar;
  // Deslizar hacia abajo la cierra, como el clic fuera.
  deslizarParaCerrar(sheet, cerrar);

  function hoyMas(n) { var d = new Date(); d.setDate(d.getDate() + n); return _localDateISO(d); }

  /**
   * Cambia la fecha y cierra. En Hoy, el calendario salta a ese día (su
   * semana o su mes) y lo deja elegido, para ver la tarea donde ha ido a
   * parar en vez de que desaparezca de la lista. Si es hoy, vuelve a Hoy;
   * si se quita la fecha, no se mueve nada.
   */
  function ponerFecha(nueva) {
    guardarTitulo();
    task.dueDate = nueva;
    if (nueva && activeView === "today" && isSimpleMobile()) {
      var hoyISO = _localDateISO(new Date());
      _hoySelectedDate = nueva === hoyISO ? null : nueva;
      _hoyCalViewISO = nueva;
      _hoyTab = "tasks";
    }
    saveAndRender();
    cerrar();
  }

  function guardarTitulo() {
    var input = sheet.querySelector(".hoja-tarea-titulo");
    if (!input || cerrada) return;
    var nuevo = capitalizeFirst(input.value.trim()).slice(0, 120);
    if (nuevo && nuevo !== task.text) { task.text = nuevo; saveAndRender(); }
  }

  /** Pone o quita el aviso y lo programa, igual que el panel de escritorio. */
  function ponerAviso(iso) {
    task.reminderAt = iso;
    saveAndRender();
    if (window.AnsoNotif && window.AnsoNotif.scheduleTaskReminders) window.AnsoNotif.scheduleTaskReminders(projects);
    if (iso) _comprobarAvisosParaRecordatorio();
    if (!cerrada) pintar();
  }

  function pintar() {
    var hoy = hoyMas(0), manana = hoyMas(1), semana = hoyMas(7);
    var rapidas = [[hoy, t("date.today")], [manana, t("date.tomorrow")], [semana, t("date.in_week")]];
    var esRapida = rapidas.some(function(r) { return r[0] === task.dueDate; });
    var otra = task.dueDate && !esRapida;
    var chip = function(valor, etiqueta) {
      var on = task.dueDate === valor;
      return '<button type="button" class="hoja-chip' + (on ? " hoja-chip--on" : "") + '" data-fecha="' + valor + '" aria-pressed="' + on + '">' +
        escHtml(etiqueta) + '</button>';
    };
    var enlaces = Array.isArray(task.links) ? task.links : [];
    var subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    var subsHechas = subs.filter(function(x) { return x.done; }).length;

    var html =
      '<div class="hoja-tarea-cab">' +
        // La lista, arriba como en la maqueta: píldora con su color.
        '<button type="button" class="hoja-tarea-lista" data-accion="lista" aria-label="' + escHtml(t("detail.list") + ": " + project.name) + '" style="--proj-color:' + escHtml(_projectColor(project)) + '">' +
          '<span class="hoja-tarea-lista-punto" aria-hidden="true"></span>' +
          '<span class="hoja-tarea-lista-nombre">' + escHtml(project.name) + '</span>' +
          '<i data-lucide="chevron-down"></i>' +
        '</button>' +
        '<input type="text" class="hoja-tarea-titulo" maxlength="120" aria-label="' + escHtml(t("action.rename")) + '">' +
      '</div>' +
      '<div class="hoja-tarea-seccion">' +
        '<p class="hoja-tarea-rotulo">' + escHtml(t("detail.due_date")) + '</p>' +
        '<div class="hoja-chips">' +
          rapidas.map(function(r) { return chip(r[0], r[1]); }).join("") +
          '<label class="hoja-chip hoja-chip--fecha' + (otra ? " hoja-chip--on" : "") + '">' +
            '<i data-lucide="calendar"></i><span>' + escHtml(otra ? formatDueLabel(task.dueDate) : t("hoja.pick_date")) + '</span>' +
            '<input type="date" class="hoja-chip-input" value="' + (task.dueDate || "") + '" aria-label="' + escHtml(t("hoja.pick_date")) + '">' +
          '</label>' +
          (task.dueDate ? '<button type="button" class="hoja-chip hoja-chip--quitar" data-fecha="" aria-label="' + escHtml(t("detail.no_date")) + '"><i data-lucide="x"></i></button>' : "") +
        '</div>' +
      '</div>' +
      '<div class="hoja-tarea-filas">' +
        '<button type="button" class="hoja-fila" data-accion="repetir">' +
          '<span class="hoja-accion-ico"><i data-lucide="repeat"></i></span>' +
          '<span class="hoja-fila-texto">' + escHtml(t("detail.recur")) + '</span>' +
          '<span class="hoja-fila-valor">' + escHtml(task.recurDays ? _etiquetaRepeticion(task.recurDays) : t("detail.no_recur")) + '</span>' +
          '<i data-lucide="chevron-right" class="hoja-fila-flecha"></i>' +
        '</button>' +
        // Sin modo simple (dic-2026): también importante, lista y aviso.
        '<button type="button" class="hoja-fila hoja-fila--importante' + (task.priority ? " hoja-fila--on" : "") + '" data-accion="importante" aria-pressed="' + (task.priority ? "true" : "false") + '">' +
          '<span class="hoja-accion-ico"><i data-lucide="flag"></i></span>' +
          '<span class="hoja-fila-texto">' + escHtml(t("detail.priority_important")) + '</span>' +
          '<span class="hoja-interruptor" aria-hidden="true"></span>' +
        '</button>' +
        '<button type="button" class="hoja-fila" data-accion="recordatorio">' +
          '<span class="hoja-accion-ico"><i data-lucide="bell"></i></span>' +
          '<span class="hoja-fila-texto">' + escHtml(t("detail.reminder")) + '</span>' +
          '<span class="hoja-fila-valor">' + escHtml(task.reminderAt ? _formatReminderLabel(task.reminderAt) : t("detail.no_reminder")) + '</span>' +
          '<i data-lucide="chevron-right" class="hoja-fila-flecha"></i>' +
          '<input type="datetime-local" class="hoja-aviso-input" tabindex="-1" aria-hidden="true" value="' +
            escHtml(task.reminderAt && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(task.reminderAt) ? task.reminderAt.slice(0, 16) : "") + '">' +
        '</button>' +
      '</div>' +
      // Subtareas: la misma lista que en el detalle de escritorio (casilla,
      // separación entre filas y × para quitar).
      '<div class="hoja-tarea-seccion hoja-tarea-subtareas">' +
        '<p class="hoja-tarea-rotulo">' + escHtml(t("detail.subtasks")) + (subs.length ? " · " + subsHechas + "/" + subs.length : "") + '</p>' +
        '<form class="task-detail-subtask-form hoja-subtarea-form" novalidate>' +
          '<button type="submit" aria-label="' + escHtml(t("detail.subtask_placeholder")) + '"><i data-lucide="plus"></i></button>' +
          '<input type="text" class="hoja-subtarea-input" maxlength="120" autocomplete="off" placeholder="' + escHtml(t("detail.subtask_placeholder")) + '">' +
        '</form>' +
        '<ul class="subtask-list task-detail-subtasks hoja-subtareas"></ul>' +
      '</div>' +
      // Enlaces: los mismos que en el detalle de escritorio.
      '<div class="hoja-tarea-seccion hoja-tarea-enlaces">' +
        '<p class="hoja-tarea-rotulo">' + escHtml(t("detail.links")) + (enlaces.length ? " · " + enlaces.length : "") + '</p>' +
        '<form class="task-detail-subtask-form hoja-enlace-form" novalidate>' +
          '<button type="submit" aria-label="' + escHtml(t("detail.link_add")) + '"><i data-lucide="plus"></i></button>' +
          '<input type="text" class="hoja-enlace-input" inputmode="url" maxlength="2048" autocomplete="off" spellcheck="false"' +
            ' placeholder="' + escHtml(t("detail.link_placeholder")) + '">' +
        '</form>' +
        '<ul class="task-detail-links">' + enlaces.map(function(l) {
          var dominio = dominioDe(l.url);
          var nombre = l.title || dominio;
          return '<li class="task-link">' +
            '<a class="task-link-a" href="' + escHtml(l.url) + '" target="_blank" rel="noopener noreferrer">' +
              '<span class="task-link-ico"><i data-lucide="link"></i></span>' +
              '<span class="task-link-cuerpo"><span class="task-link-titulo">' + escHtml(nombre) + '</span>' +
                (nombre !== dominio ? '<span class="task-link-dominio">' + escHtml(dominio) + '</span>' : "") + '</span>' +
              '<i data-lucide="arrow-up-right" class="task-link-abrir"></i>' +
            '</a>' +
            '<button type="button" class="task-link-quitar" data-quitar-enlace="' + escHtml(l.id) + '" aria-label="' + escHtml(t("detail.link_remove")) + '"><i data-lucide="x"></i></button>' +
          '</li>';
        }).join("") + '</ul>' +
      '</div>' +
      '<div class="hoja-tarea-seccion hoja-tarea-nota">' +
        '<p class="hoja-tarea-rotulo">' + escHtml(t("detail.note")) + '</p>' +
        '<textarea class="hoja-nota" rows="3" placeholder="' + escHtml(t("detail.note_placeholder")) + '" aria-label="' + escHtml(t("detail.note")) + '"></textarea>' +
      '</div>' +
      '<div class="hoja-tarea-acciones">' +
        '<button type="button" class="hoja-accion" data-accion="duplicar">' +
          '<span class="hoja-accion-ico"><i data-lucide="copy"></i></span><span>' + escHtml(t("action.duplicate")) + '</span>' +
        '</button>' +
        '<button type="button" class="hoja-accion hoja-accion--peligro" data-accion="eliminar">' +
          '<span class="hoja-accion-ico"><i data-lucide="trash-2"></i></span><span>' + escHtml(t("action.delete")) + '</span>' +
        '</button>' +
      '</div>';

    var grip = sheet.querySelector(".modal-sheet-grip");
    sheet.innerHTML = "";
    if (grip) sheet.appendChild(grip);
    sheet.insertAdjacentHTML("beforeend", html);
    var input = sheet.querySelector(".hoja-tarea-titulo");
    input.value = task.text;
    input.addEventListener("keydown", function(e) {
      if (e.key === "Enter") { e.preventDefault(); input.blur(); }
    });
    input.addEventListener("blur", guardarTitulo);

    var nota = sheet.querySelector(".hoja-nota");
    nota.value = task.comment || "";
    var notaTimer = null;
    nota.addEventListener("input", function() {
      var limpio = recortarNota(nota.value);
      if (limpio !== nota.value) nota.value = limpio;
      task.comment = limpio;
      clearTimeout(notaTimer);
      notaTimer = setTimeout(saveProjects, 400);
    });
    nota.addEventListener("blur", function() { clearTimeout(notaTimer); saveProjects(); });

    // Aviso a una fecha y hora a medida (la opción «Otra…» del selector).
    var aviso = sheet.querySelector(".hoja-aviso-input");
    aviso.addEventListener("click", function(e) { e.stopPropagation(); });
    aviso.addEventListener("change", function() {
      if (!aviso.value) return;
      ponerAviso(aviso.value);
    });

    // Fecha a medida: el selector nativo escribe hoy al abrirse y dispara
    // «change»; se guarda al cerrarse (blur), igual que en el panel de antes.
    var fecha = sheet.querySelector(".hoja-chip-input");
    var pendiente = null;
    fecha.addEventListener("change", function() { pendiente = fecha.value || null; });
    fecha.addEventListener("blur", function() {
      if (pendiente === null) return;
      var elegida = pendiente; pendiente = null;
      if (elegida === (task.dueDate || null)) return;
      ponerFecha(elegida);
    });
    sheet.querySelector(".hoja-chip--fecha").addEventListener("click", function(e) {
      if (e.target === fecha) return;
      e.preventDefault();
      if (typeof fecha.showPicker === "function") { try { fecha.showPicker(); return; } catch (_) {} }
      fecha.focus();
    });

    // Subtareas: la lista de siempre (ui/subtasks.js) y su alta.
    renderSubtasks(task, sheet.querySelector(".hoja-subtareas"), {
      onMutation: function() { guardarTitulo(); saveAndRender(); pintar(); },
      onEditStart: startSubtaskInlineEdit,
    });
    var formSub = sheet.querySelector(".hoja-subtarea-form");
    var inputSub = sheet.querySelector(".hoja-subtarea-input");
    formSub.addEventListener("submit", function(e) {
      e.preventDefault();
      var val = capitalizeFirst(inputSub.value.trim()).slice(0, 120);
      if (!val) return;
      if (!Array.isArray(task.subtasks)) task.subtasks = [];
      task.subtasks.unshift({ id: generateId(), text: val, done: false });
      guardarTitulo();
      saveAndRender();
      pintar();
      var nuevo = sheet.querySelector(".hoja-subtarea-input");
      if (nuevo) nuevo.focus();
    });

    // Enlaces: escribir + Intro, o pegar uno (se añade al momento).
    var formEnlace = sheet.querySelector(".hoja-enlace-form");
    var inputEnlace = sheet.querySelector(".hoja-enlace-input");
    function anadirEnlace(texto) {
      var url = normalizarEnlace(texto);
      if (!url) return false;
      if (!Array.isArray(task.links)) task.links = [];
      if (!task.links.some(function(l) { return l.url === url; }) && task.links.length < ENLACES_MAX) {
        task.links.push({ id: generateId(), url: url, title: tituloDe(url) });
        saveAndRender();
      }
      guardarTitulo();
      pintar();
      return true;
    }
    formEnlace.addEventListener("submit", function(e) {
      e.preventDefault();
      if (!anadirEnlace(inputEnlace.value)) {
        inputEnlace.classList.remove("campo-no-valido");
        void inputEnlace.offsetWidth;
        inputEnlace.classList.add("campo-no-valido");
      }
    });
    inputEnlace.addEventListener("paste", function(e) {
      var texto = (e.clipboardData || window.clipboardData).getData("text");
      if (!inputEnlace.value.trim() && normalizarEnlace(texto)) { e.preventDefault(); anadirEnlace(texto); }
    });

    if (window.lucide) window.lucide.createIcons({ nodes: [sheet] });
  }

  sheet.addEventListener("click", async function(e) {
    var chip = e.target.closest("[data-fecha]");
    if (chip) {
      ponerFecha(chip.dataset.fecha || null);
      return;
    }
    var quitar = e.target.closest("[data-quitar-enlace]");
    if (quitar) {
      task.links = (task.links || []).filter(function(l) { return l.id !== quitar.dataset.quitarEnlace; });
      saveAndRender();
      guardarTitulo();
      pintar();
      return;
    }
    var b = e.target.closest("[data-accion]");
    if (!b) return;
    var a = b.dataset.accion;
    if (a === "importante") {
      guardarTitulo();
      task.priority = task.priority ? null : "high";
      saveAndRender();
      pintar();
      return;
    }
    if (a === "lista") {
      guardarTitulo();
      var opcionesLista = projects.map(function(p) {
        return { value: p.id, icon: p.id === INBOX_ID ? "inbox" : "tag", label: escHtml(p.name), active: p.id === project.id };
      });
      // Al final, crear una lista sin salir de la tarea: la hoja de nombre y
      // color (la del «+» del Inbox), y la tarea pasa a ella.
      opcionesLista.push({ value: "__nueva__", icon: "plus", label: escHtml(t("sheet.new_list.title")), active: false });
      var destinoId = await sheetPick(escHtml(t("detail.list")), [{ options: opcionesLista }]);
      if (destinoId === "__nueva__") {
        var nuevaLista = await showNewListSheet();
        if (!nuevaLista) return;
        destinoId = _createProjectWithTasks(nuevaLista.name, [], { color: nuevaLista.color, sinActivar: true }).id;
      }
      if (!destinoId || destinoId === project.id) return;
      var destino = projects.find(function(p) { return p.id === destinoId; });
      var idxT = project.tasks.findIndex(function(tk) { return tk.id === task.id; });
      if (!destino || idxT === -1) return;
      destino.tasks.unshift(project.tasks.splice(idxT, 1)[0]);
      project = destino;
      saveAndRender();
      if (!cerrada) pintar();
      return;
    }
    if (a === "recordatorio") {
      guardarTitulo();
      var opcionesAviso = _presetsAviso().map(function(p) {
        return { value: p.iso, icon: "bell", label: escHtml(p.label), active: false };
      }).concat([{ value: "otro", icon: "calendar-clock", label: escHtml(t("hoja.reminder_custom")), active: false }]);
      if (task.reminderAt) opcionesAviso.push({ value: "quitar", icon: "bell-off", label: escHtml(t("modal.clear")), active: false });
      var elegido = await sheetPick(escHtml(t("detail.reminder")), [{ options: opcionesAviso }]);
      if (!elegido) return;
      if (elegido === "quitar") { ponerAviso(null); return; }
      if (elegido === "otro") {
        var campo = sheet.querySelector(".hoja-aviso-input");
        if (campo && typeof campo.showPicker === "function") { try { campo.showPicker(); return; } catch (_) {} }
        if (campo) campo.focus();
        return;
      }
      ponerAviso(elegido);
      return;
    }
    if (a === "repetir") {
      guardarTitulo();
      var dias = await _elegirRepeticion(task.recurDays);
      if (dias === undefined) return;
      task.recurDays = dias;
      saveAndRender();
      if (!cerrada) pintar();
      return;
    }
    if (a === "duplicar") {
      cerrar();
      duplicateTask(task, project);
    } else if (a === "eliminar") {
      // Con deshacer, como al deslizar la fila.
      cerrar();
      deleteTaskWithUndo(task, project);
    }
  });

  pintar();
}

function _esMovil() { return window.matchMedia("(max-width: 768px)").matches; }

// ═══════════════════════════════════════════════════════════════
// HOJA DE LISTA (móvil)
//
// Editar una lista con la misma hoja desde abajo que una tarea: el nombre
// se escribe encima (se guarda al salir del campo o al cerrar), el color
// se elige tocando una muestra y abajo queda «Eliminar lista». Antes era
// un menú flotante con tres opciones que abrían cada una su ventana.
// ═══════════════════════════════════════════════════════════════
function _abrirHojaLista(project) {
  var base = createSheetBase();
  var overlay = base.overlay, sheet = base.sheet;
  sheet.classList.add("hoja-tarea", "hoja-lista");
  var cerrada = false;

  function guardarNombre() {
    var input = sheet.querySelector(".hoja-tarea-titulo");
    if (!input || cerrada) return;
    var nuevo = capitalizeFirst(input.value.trim()).slice(0, 60);
    if (!nuevo || nuevo === project.name) return;
    project.name = nuevo;
    saveProjects();
    renderSidebar();
    if (project.id === activeProjectId) activateProject(project.id);
    else renderTasks();
  }
  function cerrar() {
    if (cerrada) return;
    guardarNombre();
    cerrada = true;
    closeSheet(overlay);
  }
  overlay._cancel = cerrar;

  function pintar() {
    var tareas = project.tasks || [];
    var hechas = tareas.filter(function(tk) { return tk.done; }).length;
    var muestras = LIST_COLORS.map(function(c) {
      var on = project.color === c.hex;
      return '<button type="button" class="hoja-color' + (on ? " hoja-color--on" : "") + '" data-color="' + c.hex + '"' +
        ' style="--muestra:' + c.hex + '" aria-label="' + escHtml(t(c.key)) + '" aria-pressed="' + on + '"></button>';
    }).join("");
    var html =
      '<div class="hoja-tarea-cab">' +
        '<input type="text" class="hoja-tarea-titulo" maxlength="60" aria-label="' + escHtml(t("project.rename")) + '">' +
      '</div>' +
      '<p class="hoja-lista-resumen">' + escHtml(t("hoy.done_of").replace("{done}", String(hechas)).replace("{total}", String(tareas.length))) + '</p>' +
      '<div class="hoja-tarea-seccion">' +
        '<p class="hoja-tarea-rotulo">' + escHtml(t("project.color_picker_title")) + '</p>' +
        '<div class="hoja-colores">' + muestras +
          '<button type="button" class="hoja-color hoja-color--sin' + (!project.color ? " hoja-color--on" : "") + '" data-color=""' +
            ' aria-label="' + escHtml(t("project.color_clear")) + '" aria-pressed="' + !project.color + '"><i data-lucide="circle-slash"></i></button>' +
        '</div>' +
      '</div>' +
      '<div class="hoja-tarea-acciones">' +
        '<button type="button" class="hoja-accion hoja-accion--peligro" data-accion="eliminar">' +
          '<span class="hoja-accion-ico"><i data-lucide="trash-2"></i></span><span>' + escHtml(t("project.delete")) + '</span>' +
        '</button>' +
      '</div>';
    var grip = sheet.querySelector(".modal-sheet-grip");
    sheet.innerHTML = "";
    if (grip) sheet.appendChild(grip);
    sheet.insertAdjacentHTML("beforeend", html);
    var input = sheet.querySelector(".hoja-tarea-titulo");
    input.value = project.name;
    input.addEventListener("keydown", function(e) {
      if (e.key === "Enter") { e.preventDefault(); input.blur(); }
    });
    input.addEventListener("blur", guardarNombre);
    if (window.lucide) window.lucide.createIcons({ nodes: [sheet] });
  }

  sheet.addEventListener("click", async function(e) {
    var muestra = e.target.closest("[data-color]");
    if (muestra) {
      guardarNombre();
      project.color = muestra.dataset.color;
      saveProjects();
      renderSidebar();
      renderTasks();
      pintar();
      return;
    }
    var b = e.target.closest('[data-accion="eliminar"]');
    if (!b) return;
    cerrar();
    var ok = await modalConfirm(
      t("project.confirm_delete").replace("{name}", escHtml(project.name)),
      t("modal.delete")
    );
    if (!ok) return;
    projects = projects.filter(function(p) { return p.id !== project.id; });
    if (activeProjectId === project.id) activateProject(INBOX_ID);
    saveProjects();
    renderSidebar();
    renderTasks();
  });

  pintar();
}

// ═══════════════════════════════════════════════════════════════
// HOJA DE HÁBITO (móvil)
//
// La misma hoja desde abajo que las tareas: nombre editable, sus detalles
// (racha, cumplimiento del último mes, desde cuándo y los últimos 14 días),
// frecuencia, ver estadísticas y eliminar. En PC lo mismo va en el panel
// de detalle (ver _abrirDetalleHabito).
// ═══════════════════════════════════════════════════════════════
function _abrirHojaHabito(habit) {
  var base = createSheetBase();
  var overlay = base.overlay, sheet = base.sheet;
  sheet.classList.add("hoja-tarea", "hoja-habito");
  var cerrada = false;

  function guardarNombre() {
    var input = sheet.querySelector(".hoja-tarea-titulo");
    if (!input || cerrada) return;
    var nuevo = capitalizeFirst(input.value.trim()).slice(0, 60);
    if (nuevo && nuevo !== habit.name) { habit.name = nuevo; saveHabits(); renderTasks(); renderSidebar(); }
  }
  function cerrar() {
    if (cerrada) return;
    guardarNombre();
    cerrada = true;
    closeSheet(overlay);
  }
  overlay._cancel = cerrar;
  // Deslizar hacia abajo la cierra, como el clic fuera.
  deslizarParaCerrar(sheet, cerrar);

  function pintar() {
    var d = _datosHabitoHTML(habit);
    var html =
      '<div class="hoja-tarea-cab">' +
        '<input type="text" class="hoja-tarea-titulo" maxlength="60" aria-label="' + escHtml(t("action.rename")) + '">' +
      '</div>' +
      '<div class="hoja-tarea-seccion">' +
        d.datos +
        '<p class="hoja-tarea-rotulo hoja-habito-rotulo">' + escHtml(t("hoja.habit_last_days")) + '</p>' +
        d.tira +
      '</div>' +
      '<div class="hoja-tarea-filas">' +
        '<button type="button" class="hoja-fila" data-accion="frecuencia">' +
          '<span class="hoja-accion-ico"><i data-lucide="repeat"></i></span>' +
          '<span class="hoja-fila-texto">' + escHtml(t("hoy.habit_freq_header")) + '</span>' +
          '<span class="hoja-fila-valor">' + escHtml(_etiquetaFrecuencia(habit)) + '</span>' +
          '<i data-lucide="chevron-right" class="hoja-fila-flecha"></i>' +
        '</button>' +
        _filaVecesHTML(habit, "hoja-fila") +
      '</div>' +
      '<div class="hoja-tarea-acciones">' +
        '<button type="button" class="hoja-accion" data-accion="estadisticas">' +
          '<span class="hoja-accion-ico"><i data-lucide="chart-column"></i></span><span>' + escHtml(t("hist.open")) + '</span>' +
        '</button>' +
        '<button type="button" class="hoja-accion hoja-accion--peligro" data-accion="eliminar">' +
          '<span class="hoja-accion-ico"><i data-lucide="trash-2"></i></span><span>' + escHtml(t("action.delete")) + '</span>' +
        '</button>' +
      '</div>';
    var grip = sheet.querySelector(".modal-sheet-grip");
    sheet.innerHTML = "";
    if (grip) sheet.appendChild(grip);
    sheet.insertAdjacentHTML("beforeend", html);
    var input = sheet.querySelector(".hoja-tarea-titulo");
    input.value = habit.name;
    input.addEventListener("keydown", function(e) { if (e.key === "Enter") { e.preventDefault(); input.blur(); } });
    input.addEventListener("blur", guardarNombre);
    if (window.lucide) window.lucide.createIcons({ nodes: [sheet] });
  }

  sheet.addEventListener("click", async function(e) {
    var bv = e.target.closest("[data-veces]");
    if (bv) { _pasoVeces(habit, parseInt(bv.dataset.veces, 10)); if (!cerrada) pintar(); return; }
    var b = e.target.closest("[data-accion]");
    if (!b) return;
    var a = b.dataset.accion;
    if (a === "frecuencia") {
      guardarNombre();
      var actualN = habit.schedule === "everyN" ? habit.everyNDays : null;
      var opciones = [
        { value: "1", icon: "repeat", label: escHtml(t("hoy.habit_freq_daily")), active: !actualN },
        { value: "2", icon: "calendar-clock", label: escHtml(t("hoy.habit_freq_everyn").replace("{n}", "2")), active: actualN === 2 },
        { value: "3", icon: "calendar-clock", label: escHtml(t("hoy.habit_freq_everyn").replace("{n}", "3")), active: actualN === 3 },
        { value: "otro", icon: "pencil-line", label: escHtml(actualN && actualN > 3 ? t("hoy.habit_freq_everyn").replace("{n}", String(actualN)) : t("hoja.recur_custom")), active: !!(actualN && actualN > 3) },
      ];
      var v = await sheetPick(escHtml(t("hoy.habit_freq_header")), [{ options: opciones }]);
      if (v === null) return;
      var n = v === "otro" ? Math.round(Number(await modalPrompt(t("hoy.habit_freq_prompt"), actualN ? String(actualN) : "4", "4"))) : parseInt(v, 10);
      _ponerFrecuencia(habit, n);
      if (!cerrada) pintar();
      return;
    }
    if (a === "estadisticas") {
      cerrar();
      openHabitsHistory(habits, _localDateISO(new Date()), actividad);
      return;
    }
    if (a === "eliminar") {
      if (await _eliminarHabito(habit)) cerrar();
    }
  });

  pintar();
}

/**
 * Borra un hábito tras confirmarlo. Sin deshacer: `_undoStack` está atado
 * a listas y tareas, por eso aquí se pregunta antes. Devuelve si se borró.
 */
async function _eliminarHabito(habit) {
  var ok = await modalConfirm(t("hoy.habit_confirm_delete").replace("{name}", escHtml(habit.name)), t("modal.delete"));
  if (!ok) return false;
  habits = habits.filter(function(h) { return h.id !== habit.id; });
  saveHabits(); renderTasks(); renderSidebar();
  return true;
}

/** Racha, % del último mes, desde cuándo y la tira de 14 días (hoja y panel). */
function _datosHabitoHTML(habit) {
  var hoy = _localDateISO(new Date());
  var racha = computeStreak(habit, hoy);
  var mes = statsBetween(habit, addDays(hoy, -29), hoy);
  var pct = mes.due ? Math.round(mes.done / mes.due * 100) : 0;
  var locale = getLang() === "en" ? "en-GB" : "es-ES";
  var desde = new Date(startDate(habit) + "T00:00").toLocaleDateString(locale, { day: "numeric", month: "short" });
  var dias = "";
  for (var i = 13; i >= 0; i--) {
    var d = addDays(hoy, -i);
    var estado = !isDueOn(habit, d) ? "libre" : isDoneOn(habit, d) ? "hecho" : (d === hoy ? "pendiente" : "fallado");
    dias += '<span class="hoja-habito-dia hoja-habito-dia--' + estado + '" title="' + escHtml(d) + '"></span>';
  }
  return {
    datos: '<div class="hoja-habito-datos">' +
        '<div class="hoja-habito-dato"><span class="hoja-habito-valor"><i data-lucide="flame"></i>' + racha + '</span><span class="hoja-habito-etq">' + escHtml(t("hist.streak")) + '</span></div>' +
        '<div class="hoja-habito-dato"><span class="hoja-habito-valor">' + pct + '%</span><span class="hoja-habito-etq">' + escHtml(t("hoja.habit_month")) + '</span></div>' +
        '<div class="hoja-habito-dato"><span class="hoja-habito-valor">' + escHtml(desde) + '</span><span class="hoja-habito-etq">' + escHtml(t("hoja.habit_since")) + '</span></div>' +
      '</div>',
    tira: '<div class="hoja-habito-tira" aria-hidden="true">' + dias + '</div>',
  };
}

function _etiquetaFrecuencia(habit) {
  return habit.schedule === "everyN" && habit.everyNDays > 1
    ? t("hoy.habit_freq_everyn").replace("{n}", String(habit.everyNDays))
    : t("hoy.habit_freq_daily");
}

/**
 * Fila «Veces al día − N +» con su ayuda (hoja del móvil y panel del PC).
 * Con más de una, la casilla del día se va llenando con cada toque.
 */
function _filaVecesHTML(habit, cls) {
  var n = timesPerDay(habit);
  return '<div class="' + cls + ' hab-veces">' +
      '<span class="hoja-accion-ico"><i data-lucide="hash"></i></span>' +
      '<span class="hoja-fila-texto">' + escHtml(t("hsem.times_header")) + '</span>' +
      '<span class="hab-paso">' +
        '<button type="button" data-veces="-1" aria-label="' + escHtml(t("hsem.times_less")) + '"' + (n <= 1 ? " disabled" : "") + '><i data-lucide="minus"></i></button>' +
        '<b class="hab-paso-n">' + n + '</b>' +
        '<button type="button" data-veces="1" aria-label="' + escHtml(t("hsem.times_more")) + '"' + (n >= MAX_VECES ? " disabled" : "") + '><i data-lucide="plus"></i></button>' +
      '</span>' +
    '</div>' +
    '<p class="hab-veces-ayuda">' + escHtml(t("hsem.times_help")) + '</p>';
}

/** Una vez más o menos al día; los días hechos siguen hechos (setTimesPerDay). */
function _pasoVeces(habit, delta) {
  var n = timesPerDay(habit) + delta;
  if (n < 1 || n > MAX_VECES) return;
  setTimesPerDay(habit, n);
  saveHabits();
  renderTasks();
  renderSidebar();
  if (openDetailHabitId === habit.id) _renderHabitDetail();
}

/** Pone la frecuencia: 1 = cada día; si no, cada N días (hasta 365). */
function _ponerFrecuencia(habit, n) {
  if (!Number.isFinite(n) || n < 1) return;
  if (n === 1) { habit.schedule = "daily"; habit.everyNDays = null; }
  else { habit.schedule = "everyN"; habit.everyNDays = Math.min(n, 365); }
  saveHabits(); renderTasks(); renderSidebar();
}

// ═══════════════════════════════════════════════════════════════
// DETALLE DE HÁBITO EN PC
//
// El mismo panel de la derecha que una tarea, con lo de la hoja de móvil:
// nombre, racha, % del mes, desde cuándo, últimos 14 días, frecuencia,
// historial y eliminar (el pie del panel). El cuerpo de la tarea se
// oculta por CSS con .task-detail-panel--habito.
// ═══════════════════════════════════════════════════════════════

function _abrirDetalleHabito(habit) {
  var els = _detailPanelEls;
  if (!els.wrap) return;
  cerrarNotaAbierta(true);
  // Pulsar el que ya está abierto lo cierra, como con las tareas.
  if (openDetailHabitId === habit.id) { closeTaskDetail(); return; }
  var yaAbierto = els.wrap.classList.contains("task-detail-wrap--open");
  openDetailTaskId = null;
  openDetailProjectId = null;
  openDetailHabitId = habit.id;
  var panel = document.getElementById("task-detail-panel");
  if (panel) panel.classList.add("task-detail-panel--habito");
  var cejilla = panel && panel.querySelector(".task-detail-eyebrow");
  if (cejilla) cejilla.textContent = t("detail.habit_title");
  els.wrap.classList.add("task-detail-wrap--open");
  document.body.classList.add("task-detail-active");
  _renderHabitDetail();
  _marcarFilaAbierta();
  _cascadaDetalle(yaAbierto ? "cambio" : "abrir");
}

/** Deja el panel en modo tarea; si no hay tarea abierta, lo cierra. Sin repintar. */
function _soltarPanelHabito() {
  if (!openDetailHabitId) return;
  openDetailHabitId = null;
  var panel = document.getElementById("task-detail-panel");
  if (panel) panel.classList.remove("task-detail-panel--habito");
  var cejilla = panel && panel.querySelector(".task-detail-eyebrow");
  if (cejilla) cejilla.textContent = t("detail.title");
  if (!openDetailTaskId) {
    if (_detailPanelEls.wrap) _detailPanelEls.wrap.classList.remove("task-detail-wrap--open");
    document.body.classList.remove("task-detail-active");
  }
}

function _renderHabitDetail() {
  var habit = habits.find(function(h) { return h.id === openDetailHabitId; });
  var cuerpo = document.getElementById("habit-detail-body");
  // Borrado (o quitado por sync), o fuera de las vistas que enseñan
  // hábitos: el panel se cierra.
  if (!habit || !cuerpo || (activeView !== "habits" && activeView !== "today")) { _soltarPanelHabito(); return; }

  var titulo = cuerpo.querySelector(".habit-detail-title");
  var escribiendo = titulo && document.activeElement === titulo && titulo.dataset.habitId === habit.id;
  var texto = escribiendo ? titulo.value : habit.name;
  var d = _datosHabitoHTML(habit);
  cuerpo.innerHTML =
    '<div class="task-detail-title-row">' +
      '<textarea class="task-detail-title habit-detail-title" rows="1" maxlength="60" aria-label="' + escHtml(t("action.rename")) + '"></textarea>' +
    '</div>' +
    '<div class="task-detail-field task-detail-section">' +
      '<span class="task-detail-label"><i data-lucide="chart-column"></i> <span>' + escHtml(t("detail.habit_summary")) + '</span></span>' +
      d.datos +
    '</div>' +
    '<div class="task-detail-field task-detail-section">' +
      '<span class="task-detail-label"><i data-lucide="calendar-days"></i> <span>' + escHtml(t("hoja.habit_last_days")) + '</span></span>' +
      d.tira +
    '</div>' +
    '<div class="task-detail-field task-detail-section habit-detail-freq">' +
      '<span class="task-detail-label"><i data-lucide="repeat"></i> <span>' + escHtml(t("hoy.habit_freq_header")) + '</span></span>' +
      '<button type="button" class="task-detail-field-btn habit-detail-freq-btn">' +
        '<span>' + escHtml(_etiquetaFrecuencia(habit)) + '</span><i data-lucide="chevron-down"></i>' +
      '</button>' +
    '</div>' +
    '<div class="task-detail-field task-detail-section habit-detail-veces">' +
      _filaVecesHTML(habit, "habit-detail-veces-fila") +
    '</div>' +
    '<div class="task-detail-field task-detail-section">' +
      '<button type="button" class="task-detail-field-btn habit-detail-hist-btn">' +
        '<i data-lucide="chart-column"></i><span>' + escHtml(t("hist.open")) + '</span>' +
      '</button>' +
    '</div>';

  titulo = cuerpo.querySelector(".habit-detail-title");
  titulo.dataset.habitId = habit.id;
  titulo.value = texto;
  var crecer = function() { titulo.style.height = "auto"; titulo.style.height = titulo.scrollHeight + "px"; };
  crecer();
  if (escribiendo) { titulo.focus(); titulo.setSelectionRange(texto.length, texto.length); }
  titulo.addEventListener("input", crecer);
  titulo.addEventListener("keydown", function(e) {
    if (e.key === "Enter") { e.preventDefault(); titulo.blur(); }
    else if (e.key === "Escape") { e.stopPropagation(); titulo.value = habit.name; titulo.blur(); }
  });
  titulo.addEventListener("blur", function() {
    var nuevo = capitalizeFirst(titulo.value.trim()).slice(0, 60);
    if (!nuevo) { titulo.value = habit.name; crecer(); return; }
    if (nuevo === habit.name) return;
    habit.name = nuevo;
    saveHabits(); renderTasks(); renderSidebar();
  });

  cuerpo.querySelector(".habit-detail-veces").addEventListener("click", function(e) {
    var bv = e.target.closest("[data-veces]");
    if (bv) _pasoVeces(habit, parseInt(bv.dataset.veces, 10));
  });

  var campoFrec = cuerpo.querySelector(".habit-detail-freq");
  var btnFrec = campoFrec.querySelector(".habit-detail-freq-btn");
  btnFrec.addEventListener("click", function() {
    var actualN = habit.schedule === "everyN" ? habit.everyNDays : null;
    _openFieldPopover(campoFrec, btnFrec, "down", function(pop, close) {
      var fila = function(valor, etiqueta, activa) {
        return '<button type="button" class="field-popover-row' + (activa ? " active" : "") + '" data-frec="' + valor + '">' +
          '<span class="field-popover-row-label">' + escHtml(etiqueta) + '</span>' +
          (activa ? '<i data-lucide="check"></i>' : "") +
        '</button>';
      };
      var otro = !!(actualN && actualN > 3);
      pop.innerHTML = '<div class="field-popover-list">' +
        fila("1", t("hoy.habit_freq_daily"), !actualN) +
        fila("2", t("hoy.habit_freq_everyn").replace("{n}", "2"), actualN === 2) +
        fila("3", t("hoy.habit_freq_everyn").replace("{n}", "3"), actualN === 3) +
        fila("otro", otro ? t("hoy.habit_freq_everyn").replace("{n}", String(actualN)) : t("hoja.recur_custom"), otro) +
      '</div>';
      pop.querySelectorAll("[data-frec]").forEach(function(b) {
        b.addEventListener("click", async function() {
          close();
          var v = b.dataset.frec;
          if (v !== "otro") { _ponerFrecuencia(habit, parseInt(v, 10)); return; }
          var txt = await modalPrompt(t("hoy.habit_freq_prompt"), actualN ? String(actualN) : "4", "4");
          if (txt === null) return;
          _ponerFrecuencia(habit, Math.round(Number(txt)));
        });
      });
    });
  });

  cuerpo.querySelector(".habit-detail-hist-btn").addEventListener("click", function() {
    openHabitsHistory(habits, _localDateISO(new Date()), actividad);
  });

  if (window.lucide) window.lucide.createIcons({ nodes: [cuerpo] });
}

/** «Diario», «Cada 2 días», «Semanal»… (corto, para la hoja). */
function _etiquetaRepeticion(d) {
  var fijas = { 1: "recur.daily", 2: "recur.every_2_days", 7: "recur.weekly", 14: "recur.biweekly", 30: "recur.monthly" };
  return fijas[d] ? t(fijas[d]) : t("hoja.recur_every_n").replace("{n}", String(d));
}

/**
 * Hoja para elegir cada cuánto se repite. Devuelve los días, null para
 * «No se repite», o undefined si se cierra sin elegir.
 */
async function _elegirRepeticion(actual) {
  var PRESETS = [1, 2, 7, 14, 30];
  var esPreset = actual && PRESETS.indexOf(actual) >= 0;
  var opciones = [{ value: "0", icon: "circle-slash", label: escHtml(t("detail.no_recur")), active: !actual }]
    .concat(PRESETS.map(function(d) {
      return { value: String(d), icon: "repeat", label: escHtml(_etiquetaRepeticion(d)), active: actual === d };
    }))
    .concat([{ value: "otro", icon: "pencil-line", label: escHtml(actual && !esPreset ? _etiquetaRepeticion(actual) : t("hoja.recur_custom")), active: !!(actual && !esPreset) }]);
  var v = await sheetPick(escHtml(t("detail.recur")), [{ options: opciones }]);
  if (v === null) return undefined;
  if (v === "0") return null;
  if (v !== "otro") return parseInt(v, 10);
  var txt = await modalPrompt(t("hoja.recur_custom_prompt"), actual && !esPreset ? String(actual) : "", t("modal_recur.custom_short"));
  var n = parseInt(txt, 10);
  if (!txt || !isFinite(n) || n < 1) return undefined;
  return Math.min(n, 3650);
}

/** Avisos rápidos: en 1 h, en 4 h, esta tarde (si aún no ha pasado),
 *  mañana a las 9 y en 2 días a las 9. Fecha local «AAAA-MM-DDTHH:MM». */
function _presetsAviso() {
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function iso(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  var now = new Date(), out = [];
  out.push({ label: t("reminder.preset.in_1h"), iso: iso(new Date(now.getTime() + 3600000)) });
  out.push({ label: t("reminder.preset.in_4h"), iso: iso(new Date(now.getTime() + 4 * 3600000)) });
  var tarde = new Date(now); tarde.setHours(18, 0, 0, 0);
  if (tarde.getTime() > now.getTime()) out.push({ label: t("reminder.preset.this_evening"), iso: iso(tarde) });
  var manana = new Date(now); manana.setDate(manana.getDate() + 1); manana.setHours(9, 0, 0, 0);
  out.push({ label: t("reminder.preset.tomorrow_9am"), iso: iso(manana) });
  var en2 = new Date(now); en2.setDate(en2.getDate() + 2); en2.setHours(9, 0, 0, 0);
  out.push({ label: t("reminder.preset.in_2_days"), iso: iso(en2) });
  return out;
}

function _openReminderPopover(fieldEl, anchorBtn) {
  const openTask = _getOpenDetailTask();
  if (!openTask) return;
  const task = openTask.task;

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function toLocalISO(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
           "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  const now = new Date();
  const presets = [];
  presets.push({ label: t("reminder.preset.in_1h"), iso: toLocalISO(new Date(now.getTime() + 60 * 60 * 1000)) });
  presets.push({ label: t("reminder.preset.in_4h"), iso: toLocalISO(new Date(now.getTime() + 4 * 60 * 60 * 1000)) });
  const eveningToday = new Date(now); eveningToday.setHours(18, 0, 0, 0);
  if (eveningToday.getTime() > now.getTime()) {
    presets.push({ label: t("reminder.preset.this_evening"), iso: toLocalISO(eveningToday) });
  }
  const tomMorning = new Date(now); tomMorning.setDate(tomMorning.getDate() + 1); tomMorning.setHours(9, 0, 0, 0);
  presets.push({ label: t("reminder.preset.tomorrow_9am"), iso: toLocalISO(tomMorning) });
  const in2 = new Date(now); in2.setDate(in2.getDate() + 2); in2.setHours(9, 0, 0, 0);
  presets.push({ label: t("reminder.preset.in_2_days"), iso: toLocalISO(in2) });

  _openFieldPopover(fieldEl, anchorBtn, "down", function(pop, close) {
    const currentVal = (task.reminderAt && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(task.reminderAt))
      ? task.reminderAt.slice(0, 16)
      : "";

    pop.innerHTML =
      '<div class="field-popover-list">' +
        presets.map(function(p) {
          return '<button type="button" class="field-popover-row" data-iso="' + p.iso + '"><span class="field-popover-row-label">' + p.label + '</span></button>';
        }).join("") +
      '</div>' +
      '<div class="field-popover-sep"></div>' +
      '<div class="field-popover-input-row">' +
        '<input type="datetime-local" value="' + currentVal + '" />' +
        (task.reminderAt ? '<button type="button" class="field-popover-chip field-popover-chip--clear">' + t("modal.clear") + '</button>' : "") +
      '</div>';

    function afterChange() {
      saveAndRender();
      if (window.AnsoNotif && window.AnsoNotif.scheduleTaskReminders) {
        window.AnsoNotif.scheduleTaskReminders(projects);
      }
    }

    pop.querySelectorAll("[data-iso]").forEach(function(btn) {
      btn.addEventListener("click", function() {
        task.reminderAt = btn.dataset.iso;
        afterChange();
        close();
        _comprobarAvisosParaRecordatorio();
      });
    });
    const input = pop.querySelector('input[type="datetime-local"]');
    input.addEventListener("change", function() {
      if (!input.value) return;
      task.reminderAt = input.value;
      afterChange();
      close();
      _comprobarAvisosParaRecordatorio();
    });
    const clearBtn = pop.querySelector(".field-popover-chip--clear");
    if (clearBtn) clearBtn.addEventListener("click", function() {
      task.reminderAt = null;
      afterChange();
      close();
    });
  });
}

/**
 * Un recordatorio solo avisa con las notificaciones activadas (en Ajustes y
 * con permiso del navegador); si no, se guardaba sin más y nunca llegaba.
 * Al poner uno se comprueba: si están apagadas se ofrece activarlas ahí
 * mismo, y si el navegador las bloquea o no las admite se explica por qué
 * no va a avisar. El recordatorio se guarda igual en todos los casos.
 */
async function _comprobarAvisosParaRecordatorio() {
  var avisos = window.AnsoNotif;
  if (!avisos || avisos.isEnabled()) return;
  if (!avisos.isSupported()) { modalAlert(t("notif.reminder_unsupported"), "info"); return; }
  if (avisos.permission() === "denied") { modalAlert(t("notif.reminder_blocked"), "info"); return; }
  var activar = await modalConfirm(t("notif.reminder_off"), t("notif.reminder_enable"));
  if (!activar) return;
  var activadas = await avisos.requestEnable();
  // Ajustes › Notificaciones pinta su interruptor por su cuenta.
  document.dispatchEvent(new CustomEvent("antrack:notif-changed"));
  if (!activadas) modalAlert(t("notif.reminder_blocked"), "info");
}

function _openProjectPopover(fieldEl, anchorBtn) {
  const openTask = _getOpenDetailTask();
  if (!openTask) return;
  const currentProjectId = openTask.project.id;

  _openFieldPopover(fieldEl, anchorBtn, "down", function(pop, close) {
    const rowsHtml = projects.map(function(p) {
      const active = p.id === currentProjectId;
      return '<button type="button" class="field-popover-row' + (active ? " active" : "") + '" data-project-id="' + p.id + '"' +
          ' style="--dot-color:' + escHtml(_projectColor(p)) + '">' +
        '<span class="field-popover-row-dot"></span>' +
        '<span class="field-popover-row-label">' + escHtml(p.name) + '</span>' +
        (active ? '<i data-lucide="check"></i>' : "") +
      '</button>';
    }).join("");
    pop.innerHTML = '<div class="field-popover-list">' + rowsHtml + '</div>' +
      // Crear una lista sin salir de la tarea: al terminar, la tarea pasa a ella.
      '<div class="field-popover-sep"></div>' +
      '<button type="button" class="field-popover-row field-popover-row--nueva" data-new-project>' +
        '<i data-lucide="plus"></i>' +
        '<span class="field-popover-row-label">' + escHtml(t("sheet.new_list.title")) + '</span>' +
      '</button>';

    function moverA(targetId) {
      if (targetId === currentProjectId) return;
      const stillOpen = _getOpenDetailTask();
      if (!stillOpen) return;
      const target = projects.find(function(p) { return p.id === targetId; });
      if (!target) return;
      const idx = stillOpen.project.tasks.findIndex(function(tk) { return tk.id === stillOpen.task.id; });
      if (idx === -1) return;
      const moved = stillOpen.project.tasks.splice(idx, 1)[0];
      target.tasks.unshift(moved);
      openDetailProjectId = target.id;
      saveAndRender();
    }

    pop.querySelectorAll("[data-project-id]").forEach(function(btn) {
      btn.addEventListener("click", function() {
        const targetId = btn.dataset.projectId;
        close();
        moverA(targetId);
      });
    });

    // Móvil: la hoja de nombre y color (la del «+» del Inbox). PC: el nombre,
    // como «Nueva lista» en blanco.
    pop.querySelector("[data-new-project]").addEventListener("click", async function() {
      close();
      let nombre, color = "";
      if (window.matchMedia("(max-width: 768px)").matches) {
        const picked = await showNewListSheet();
        if (!picked) return;
        nombre = picked.name; color = picked.color;
      } else {
        nombre = await modalPrompt(t("project.new_prompt"), "", t("project.new_placeholder"));
        if (!nombre) return;
      }
      const nueva = _createProjectWithTasks(nombre, [], { color: color, sinActivar: true });
      moverA(nueva.id);
    });
  });
}

function _formatReminderLabel(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return t("detail.no_reminder");
  const localeR = getLang() === "en" ? "en-GB" : "es-ES";
  return d.toLocaleString(localeR, { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Ajusta el alto del textarea del título a su contenido — sin esto un
 *  título largo quedaba en una caja de 2 líneas con scroll interno en
 *  vez de crecer, y no se podía leer entero. */
function _autoGrowTitle() {
  var el = _detailPanelEls.title;
  if (!el) return;
  el.style.height = "auto";
  el.style.height = el.scrollHeight + "px";
}

/** Pinta el panel con el estado actual de la tarea abierta (si hay alguna). */
// ═══════════════════════════════════════════════════════════════
// ANIMACIONES DEL PANEL DE DETALLE
//
// El panel ya entraba y salía, pero su interior cambiaba de golpe: al
// abrirlo todo estaba ya puesto, las subtareas aparecían y desaparecían sin
// más, y los campos pasaban de «Sin fecha» a «Mañana» sin avisar.
// ═══════════════════════════════════════════════════════════════
var DETALLE_MS = 240;
var _detalleCampos  = null;     // valores de los campos del repintado anterior

/** Dónde está y cómo está cada subtarea antes de rehacer la lista. */
function _capturarSubtareas(cont, taskId) {
  if (!cont || _sinAnimarFilas()) return null;
  var base = cont.getBoundingClientRect();
  var zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  var filas = {};
  var orden = [];
  cont.querySelectorAll("[data-subtask-id]").forEach(function(el) {
    var r = el.getBoundingClientRect();
    filas[el.dataset.subtaskId] = {
      el: el, top: (r.top - base.top) / zoom, alto: r.height / zoom,
      hecha: el.dataset.subtaskDone === "1",
    };
    orden.push(el.dataset.subtaskId);
  });
  return { taskId: taskId, filas: filas, orden: orden };
}

/**
 * Altas, bajas y marcado de subtareas, con el mismo lenguaje que las filas
 * de la lista: la nueva se abre en altura, la borrada se cierra en su hueco
 * y la marcada se barre de izquierda a derecha.
 */
// Barridos recientes por subtarea: marcar una dispara varios repintados
// seguidos (guardar, lista, panel) y cada uno rehace la lista entera; sin
// esta memoria, el segundo repintado se llevaba por delante el barrido a
// medias. La clase se vuelve a poner sobre la fila nueva mientras dure.
var _subBarridos = {};

function _aplicarBarridos(cont) {
  var ahora = performance.now();
  Object.keys(_subBarridos).forEach(function(id) {
    if (_subBarridos[id].hasta < ahora) { delete _subBarridos[id]; return; }
    var fila = cont.querySelector('[data-subtask-id="' + id + '"]');
    var texto = fila && fila.querySelector(".subtask-text");
    if (texto && !texto.classList.contains(_subBarridos[id].clase)) {
      texto.classList.add(_subBarridos[id].clase);
    }
  });
}

function _animarSubtareas(cont, antes, taskId) {
  if (!cont || _sinAnimarFilas()) return;
  if (!antes || antes.taskId !== taskId) { _aplicarBarridos(cont); return; }
  var ahora = {};
  cont.querySelectorAll("[data-subtask-id]").forEach(function(el) { ahora[el.dataset.subtaskId] = el; });
  var nuevas = Object.keys(ahora).filter(function(id) { return !antes.filas[id]; });
  var idas   = antes.orden.filter(function(id) { return !ahora[id]; });
  if (nuevas.length > 3 || idas.length > 3) { _aplicarBarridos(cont); return; }

  idas.forEach(function(id) {
    var sitio = antes.filas[id];
    if (!sitio || !sitio.el) return;
    var i = antes.orden.indexOf(id);
    var siguiente = null;
    for (var j = i + 1; j < antes.orden.length && !siguiente; j++) siguiente = ahora[antes.orden[j]] || null;
    var copia = sitio.el.cloneNode(true);
    copia.removeAttribute("data-subtask-id");
    copia.setAttribute("aria-hidden", "true");
    copia.classList.add("fila-saliendo");
    cont.insertBefore(copia, siguiente);
    copia.animate([
      { height: sitio.alto + "px", opacity: 1 },
      { opacity: 0, offset: 0.45 },
      { height: "0px", opacity: 0, paddingTop: "0px", paddingBottom: "0px" },
    ], { duration: DETALLE_MS, easing: FILA_CURVA_SALIDA, fill: "forwards" })
      .onfinish = function() { copia.remove(); };
  });

  Object.keys(ahora).forEach(function(id) {
    var el = ahora[id];
    var sitio = antes.filas[id];
    if (!sitio) {
      if (idas.length) return;   // reemplazo: ya lo cuenta la que se va
      el.animate([
        { height: "0px", opacity: 0, paddingTop: "0px", paddingBottom: "0px" },
        { height: el.getBoundingClientRect().height + "px", opacity: 1 },
      ], { duration: DETALLE_MS, easing: FILA_CURVA });
      return;
    }
    // Marcada o desmarcada: barrido sobre el texto, como en las tareas.
    var hecha = el.dataset.subtaskDone === "1";
    if (hecha !== sitio.hecha) {
      _subBarridos[id] = {
        clase: hecha ? "sub-barrido" : "sub-barrido-undo",
        hasta: performance.now() + 500,
      };
    }
  });
  _aplicarBarridos(cont);
}

/** Un campo que estrena valor: el texto entra y el botón da un toque. */
function _animarCampoDetalle(btn, texto) {
  if (!btn || _sinAnimarFilas()) return;
  btn.animate([{ scale: "0.96" }, { scale: "1" }],
    { duration: 240, easing: "cubic-bezier(0.34, 1.4, 0.64, 1)" });
  if (texto) texto.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
}

/** Valores de los campos, para saber cuál ha cambiado en el repintado. */
function _camposDetalle(task, project) {
  return {
    taskId: task.id,
    fecha: task.dueDate || "",
    repetir: task.recurDays || "",
    aviso: task.reminderAt || "",
    lista: project.id,
    importante: task.priority ? "1" : "",
    subtareas: (task.subtasks || []).filter(function(s) { return s.done; }).length + "/" + (task.subtasks || []).length,
  };
}

/**
 * Al abrir el panel, su contenido entra en cascada detrás de él; al cambiar
 * de tarea con el panel abierto, entra desplazándose en la dirección del
 * salto (desde abajo si la tarea nueva estaba más abajo), que si no el
 * cambio pasaba desapercibido.
 */
function _cascadaDetalle(desde) {
  var body = document.getElementById(openDetailHabitId ? "habit-detail-body" : "task-detail-body");
  if (!body || _sinAnimarFilas()) return;
  var bloques = Array.prototype.filter.call(body.children, function(el) {
    return el.getClientRects().length > 0;
  });
  var retraso = desde === "abrir" ? 140 : 0;
  var salto = desde === "abajo" ? 10 : desde === "arriba" ? -10 : 8;
  bloques.forEach(function(el, i) {
    el.animate([
      { opacity: 0, translate: "0 " + salto + "px" },
      { opacity: 1, translate: "0 0" },
    ], { duration: DETALLE_MS, delay: retraso + i * 35, easing: FILA_CURVA, fill: "backwards" });
  });
}

/**
 * Cuenta de palabras de la nota. Solo se ve a partir del 80 % del límite:
 * con notas normales sería ruido. Al llegar al tope se marca en otro color.
 */
function _pintarContadorNota() {
  const el = document.getElementById("task-detail-note-count");
  const campo = _detailPanelEls.comment;
  if (!el || !campo) return;
  const n = contarPalabras(campo.value);
  if (n < NOTA_MAX_PALABRAS * 0.8) { el.hidden = true; return; }
  const loc = getLang() === "en" ? "en-GB" : "es-ES";
  el.hidden = false;
  el.textContent = t("detail.note_words")
    .replace("{n}", n.toLocaleString(loc))
    .replace("{max}", NOTA_MAX_PALABRAS.toLocaleString(loc));
  el.classList.toggle("nota-contador--tope", n >= NOTA_MAX_PALABRAS);
}

/**
 * La nota crece con el texto, hasta un 60 % del alto de la ventana; a
 * partir de ahí se desplaza dentro. Con notas largas, un cuadro fijo de
 * pocas líneas obligaba a leerlas por una rendija.
 */
function _crecerNota() {
  const campo = _detailPanelEls.comment;
  if (!campo || !campo.isConnected) return;
  campo.style.height = "auto";
  const tope = Math.round(window.innerHeight * 0.6);
  campo.style.height = Math.min(campo.scrollHeight + 4, tope) + "px";
  campo.style.overflowY = campo.scrollHeight + 4 > tope ? "auto" : "hidden";
}

function _renderTaskDetail() {
  const open = _getOpenDetailTask();
  if (!open) { closeTaskDetail(); return; }
  const task = open.task, project = open.project;
  const els  = _detailPanelEls;

  els.toggle.checked = task.done;
  els.toggle.setAttribute("aria-label", _toggleLabel(task.done));
  _pintarAnilloSubtareas(els.toggle.parentElement, task);
  if (document.activeElement !== els.title)   els.title.value   = task.text;
  if (document.activeElement !== els.comment) els.comment.value = task.comment || "";
  _pintarContadorNota();
  _crecerNota();
  els.title.classList.toggle("done", task.done);
  _autoGrowTitle();

  // Sin niveles: el botón único se activa si la tarea tiene cualquier
  // prioridad puesta (solo "high" puede llegar aquí, pero un valor
  // heredado de datos viejos —"medium"/"low"— también debe leerse
  // como "importante").
  els.priority.classList.toggle("active", !!task.priority);

  // Fecha: Hoy / Mañana / En 1 semana a la vista; «Otra» abre el
  // calendario y, si la fecha no es una de las rápidas, la muestra.
  var _rapidas = [0, 1, 7].map(function(n, i) {
    var d = new Date(); d.setDate(d.getDate() + n);
    return [_localDateISO(d), t(["date.today", "date.tomorrow", "date.in_week"][i])];
  });
  var fechaRapida = _rapidas.some(function(r) { return r[0] === task.dueDate; });
  var fechaOtra = !!task.dueDate && !fechaRapida;
  if (els.dateRapidas) {
    els.dateRapidas.innerHTML = _rapidas.map(function(r) {
      var on = r[0] === task.dueDate;
      return '<button type="button" class="task-detail-chip' + (on ? " task-detail-chip--on" : "") + '" data-fecha-rapida="' + r[0] + '" aria-pressed="' + on + '">' + escHtml(r[1]) + "</button>";
    }).join("");
  }
  els.dateText.textContent     = fechaOtra ? formatDueLabel(task.dueDate) : t("detail.other_date");
  // Sin otra fecha, el botón es solo el icono (no cabía en una línea con
  // los tres rápidos); con ella, muestra la fecha.
  els.dateBtn.classList.toggle("task-detail-chip--icono", !fechaOtra);
  els.dateBtn.setAttribute("aria-label", fechaOtra ? formatDueLabel(task.dueDate) : t("hoja.pick_date"));
  els.dateBtn.title = t("hoja.pick_date");
  els.recurText.textContent    = task.recurDays  ? formatRecurLabel(task.recurDays) : t("detail.no_recur");
  els.reminderText.textContent = task.reminderAt ? _formatReminderLabel(task.reminderAt) : t("detail.no_reminder");
  els.projectText.textContent  = project.name;

  // Color del botón de fecha/hora: mismo código que el due-badge de la
  // fila (hoy / vencida / con el color de la lista) — sin esto el panel
  // no reflejaba ninguna de las señales de urgencia que sí se ven fuera.
  var dueState = task.dueDate ? getDueDateState(task.dueDate) : null;
  // `--proj-color` se pone en el CAMPO (el contenedor), no en el botón:
  // la etiqueta en píldora de arriba (.task-detail-label) también lo
  // necesita para teñirse a juego (ver :has() en CSS), y una custom
  // property en el estilo inline del botón no la heredan sus hermanos.
  if (els.dateField) {
    if (task.dueDate) els.dateField.style.setProperty("--proj-color", _projectColor(project));
    else els.dateField.style.removeProperty("--proj-color");
  }
  [[els.dateBtn, fechaOtra]].forEach(function(pair) {
    var btn = pair[0], active = pair[1];
    btn.classList.toggle("task-detail-field-btn--has-value", active);
    btn.classList.toggle("task-detail-field-btn--due-today", active && !!dueState && dueState.cls === "due-today");
    btn.classList.toggle("task-detail-field-btn--due-overdue", active && !!dueState && dueState.cls === "due-overdue");
  });
  els.reminderBtn.classList.toggle("task-detail-field-btn--reminder-set", !!task.reminderAt);
  els.recurBtn.classList.toggle("task-detail-field-btn--recur-set", !!task.recurDays);
  // Lista: siempre tiene una (Inbox si no hay otra), así que siempre se
  // tiñe de su color — igual que el punto de la fila en la sidebar.
  if (els.projectField) els.projectField.style.setProperty("--proj-color", _projectColor(project));
  if (els.projectBtn) els.projectBtn.classList.add("task-detail-field-btn--has-value");
  if (els.backLabel) els.backLabel.textContent = project.name;

  var subAntes = _capturarSubtareas(els.subtasks, task.id);
  renderSubtasks(task, els.subtasks, {
    onMutation:  saveAndRenderDetail,
    onEditStart: startSubtaskInlineEdit,
  });
  _animarSubtareas(els.subtasks, subAntes, task.id);
  // «SUBTAREAS · 1/3»: el progreso junto al título de la sección. Sin
  // subtareas, solo el título.
  if (els.subtaskCount) {
    var subs = task.subtasks || [];
    els.subtaskCount.textContent = subs.length
      ? " · " + subs.filter(function(s) { return s.done; }).length + "/" + subs.length
      : "";
  }

  _pintarEnlacesDetalle(task);

  // Campos que estrenan valor y contador de subtareas que cambia.
  var campos = _camposDetalle(task, project);
  var previo = _detalleCampos;
  _detalleCampos = campos;
  if (previo && previo.taskId === campos.taskId) {
    if (previo.fecha !== campos.fecha)       _animarCampoDetalle(els.dateBtn, els.dateText);
    if (previo.repetir !== campos.repetir)   _animarCampoDetalle(els.recurBtn, els.recurText);
    if (previo.aviso !== campos.aviso)       _animarCampoDetalle(els.reminderBtn, els.reminderText);
    if (previo.lista !== campos.lista)       _animarCampoDetalle(els.projectBtn, els.projectText);
    if (previo.importante !== campos.importante) _animarCampoDetalle(els.priority, null);
    if (previo.subtareas !== campos.subtareas && els.subtaskCount && !_sinAnimarFilas()) {
      els.subtaskCount.animate([
        { transform: "translateY(-55%)", opacity: 0 },
        { transform: "translateY(0)", opacity: 1 },
      ], { duration: 260, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" });
    }
  }

  if (window.lucide) window.lucide.createIcons({ nodes: [els.priority, els.subtasks] });
}

/** Ata los listeners del panel una sola vez (elementos estáticos del DOM,
 *  no plantillas por tarea) — cada handler resuelve la tarea abierta al
 *  vuelo vía _getOpenDetailTask() para no depender de closures viejas. */
function _initTaskDetailPanel() {
  const els = _detailPanelEls;
  if (!els.wrap) return;

  if (els.close) els.close.addEventListener("click", closeTaskDetail);
  if (els.back)  els.back.addEventListener("click", closeTaskDetail);

  if (els.menuBtn) {
    els.menuBtn.addEventListener("click", function(e) {
      e.stopPropagation();
      closeCtxMenu();
      const open = _getOpenDetailTask();
      if (!open) return;
      const items = [
        { icon: "pencil-line", label: t("action.rename"), action: function() { els.title.focus(); els.title.select(); } },
        { icon: "copy", label: t("action.duplicate"), action: function() {
            const cur = _getOpenDetailTask();
            if (cur) duplicateTask(cur.task, cur.project);
          } },
        { icon: "trash-2", label: t("action.delete"), danger: true, action: function() {
            const cur = _getOpenDetailTask();
            if (cur) deleteTaskWithUndo(cur.task, cur.project);
          } },
      ];
      const menu = _buildCtxMenu(items);
      positionCtxMenu(menu, els.menuBtn);
      _ctxMenu = menu;
      requestAnimationFrame(function() {
        _ctxCloseHandler = function(ev) {
          if (!menu.contains(ev.target)) closeCtxMenu();
        };
        document.addEventListener("mousedown", _ctxCloseHandler);
      });
    });
  }

  document.addEventListener("keydown", function(e) {
    if (e.key !== "Escape" || (!openDetailTaskId && !openDetailHabitId)) return;
    // Deja que el modal se cierre primero. Solo uno que se vea: el de
    // Ajustes vive siempre en el DOM, oculto, y bloqueaba el Escape.
    var modalVisible = Array.prototype.some.call(document.querySelectorAll(".modal-overlay"), function(el) {
      return el.getClientRects().length > 0;
    });
    if (modalVisible) return;
    closeTaskDetail();
  });

  if (els.toggle) {
    els.toggle.addEventListener("change", function() {
      const open = _getOpenDetailTask();
      if (!open) return;
      open.task.done = els.toggle.checked;
      _logCompletado(open.task, open.task.done);
      saveAndRender();
    });
  }

  if (els.title) {
    els.title.addEventListener("input", function() {
      _autoGrowTitle();
      const open = _getOpenDetailTask();
      if (!open) return;
      open.task.text = els.title.value.slice(0, 120);
      saveProjects();
      renderTasks();
    });
    els.title.addEventListener("blur", function() {
      const open = _getOpenDetailTask();
      if (!open) return;
      const clean = capitalizeFirst(els.title.value.trim()).slice(0, 120);
      open.task.text = clean || open.task.text;
      saveAndRender();
    });
  }

  if (els.comment) {
    let commentTimer = null;
    els.comment.addEventListener("input", function() {
      const open = _getOpenDetailTask();
      if (!open) return;
      // Hasta 3.000 palabras (ver recortarNota). Si se pasa —al pegar un
      // texto largo, sobre todo— se recorta en el propio campo, para que lo
      // que se ve sea lo que se guarda.
      const limpio = recortarNota(els.comment.value);
      if (limpio !== els.comment.value) els.comment.value = limpio;
      open.task.comment = limpio;
      _pintarContadorNota();
      _crecerNota();
      clearTimeout(commentTimer);
      commentTimer = setTimeout(function() {
        saveProjects();
        // La nota se guarda sola y no lo decía: un destello corto del borde
        // confirma que lo escrito ya está a salvo.
        if (_sinAnimarFilas()) return;
        els.comment.classList.add("nota-guardada");
        setTimeout(function() { els.comment.classList.remove("nota-guardada"); }, 700);
      }, 400);
    });
  }

  if (els.priority) {
    // Interruptor, no selector: cada clic alterna importante/sin marcar.
    els.priority.addEventListener("click", function() {
      const open = _getOpenDetailTask();
      if (!open) return;
      open.task.priority = open.task.priority ? null : "high";
      saveAndRender();
    });
  }

  if (els.dateBtn) {
    els.dateBtn.addEventListener("click", function(e) {
      e.stopPropagation();
      _openDatePopover(els.dateField, els.dateBtn);
    });
  }
  // Botones rápidos de fecha: tocar la que ya está puesta la quita.
  if (els.dateField) {
    els.dateField.addEventListener("click", function(e) {
      var b = e.target.closest("[data-fecha-rapida]");
      if (!b) return;
      var open = _getOpenDetailTask();
      if (!open) return;
      _closeFieldPopover();
      var v = b.dataset.fechaRapida;
      open.task.dueDate = open.task.dueDate === v ? null : v;
      saveAndRender();
    });
  }

  if (els.recurBtn) {
    els.recurBtn.addEventListener("click", function(e) {
      e.stopPropagation();
      _openRecurPopover(els.recurField, els.recurBtn);
    });
  }

  if (els.reminderBtn) {
    els.reminderBtn.addEventListener("click", function(e) {
      e.stopPropagation();
      _openReminderPopover(els.reminderField, els.reminderBtn);
    });
  }

  if (els.subtaskForm) {
    els.subtaskForm.addEventListener("submit", function(e) {
      e.preventDefault();
      const open = _getOpenDetailTask();
      if (!open) return;
      const val = els.subtaskInput.value.trim().slice(0, 120);
      if (!val) return;
      open.task.subtasks.unshift({ id: generateId(), text: val, done: false });
      els.subtaskInput.value = "";
      saveAndRenderDetail();
    });
  }

  if (els.linkForm) {
    els.linkForm.addEventListener("submit", function(e) {
      e.preventDefault();
      if (_anadirEnlace(els.linkInput.value)) els.linkInput.value = "";
      else _avisarEnlaceNoValido();
    });
    // Pegar un enlace en el campo lo añade sin tener que pulsar Intro.
    els.linkInput.addEventListener("paste", function(e) {
      var texto = (e.clipboardData || window.clipboardData).getData("text");
      if (!els.linkInput.value.trim() && normalizarEnlace(texto)) {
        e.preventDefault();
        _anadirEnlace(texto);
      }
    });
  }

  // Ctrl+V con el panel abierto y el foco fuera de un campo de texto:
  // si lo pegado es un enlace, se adjunta. Solo enlaces claros (con
  // http(s):// o www.): pegar texto suelto no debe hacer nada aquí.
  var panelDetalle = document.getElementById("task-detail-panel");
  if (panelDetalle) {
    document.addEventListener("paste", function(e) {
      if (!_getOpenDetailTask()) return;
      var dest = e.target;
      if (dest && dest.closest && (dest.closest("input, textarea, [contenteditable='true']"))) return;
      if (!panelDetalle.contains(document.activeElement) && !panelDetalle.matches(":hover")) return;
      var texto = (e.clipboardData || window.clipboardData).getData("text");
      if (!normalizarEnlace(texto, { estricto: true })) return;
      e.preventDefault();
      _anadirEnlace(texto);
    });
  }

  if (els.projectBtn) {
    els.projectBtn.addEventListener("click", function(e) {
      e.stopPropagation();
      _openProjectPopover(els.projectField, els.projectBtn);
    });
  }

  if (els.deleteBtn) {
    els.deleteBtn.addEventListener("click", function() {
      const habito = openDetailHabitId && habits.find(function(h) { return h.id === openDetailHabitId; });
      if (habito) { _eliminarHabito(habito); return; }
      const open = _getOpenDetailTask();
      if (open) deleteTaskWithUndo(open.task, open.project);
    });
  }
}
_initTaskDetailPanel();

/**
 * Wirea el CTA "Añadir tarea" de un empty state. En móvil dispara
 * el FAB sheet (captura rápida que cae al Inbox o al proyecto activo).
 * En desktop pone foco en el input de creación de tareas si está
 * visible, o también dispara el FAB sheet como fallback.
 */
function _wireEmptyStateCTA(emptyNode) {
  var cta = emptyNode.querySelector("[data-empty-action='add']");
  if (!cta) return;
  cta.addEventListener("click", function(e) {
    e.preventDefault();
    var fab = document.getElementById("mobile-fab");
    var taskInput = document.getElementById("task-input");
    var captureBarEl = document.getElementById("capture-bar");
    if (taskInput && taskInput.offsetParent !== null) {
      taskInput.focus();
    } else if (fab && fab.offsetParent !== null) {
      fab.click();
    } else if (captureBarEl && captureBarEl.offsetParent !== null) {
      // En escritorio la creación va por la barra de captura flotante: el
      // form de #task-input está oculto ahí (ver .task-form en CSS), así
      // que sin este fallback el CTA no hacía nada.
      captureBarEl.click();
    }
  });
}

// renderSubtasks() vive en ./ui/subtasks.js

// ═══════════════════════════════════════════════════════════════
// VISTA HOY (virtual — atraviesa todos los proyectos)
// ═══════════════════════════════════════════════════════════════

// ── Tira de calendario de Hoy (solo modo simple en móvil) ──
//
// Semana actual por defecto, desplegable a mes. Un punto bajo el número
// marca los días que tienen alguna tarea, y tocar un día filtra la lista
// de abajo a ese día (ver la rama de `_hoySelectedDate` en
// renderTodayView), donde además el quick-add crea ya con esa fecha.
var _hoyCalExpanded  = false;  // false = semana, true = mes
var _hoyCalViewISO   = null;   // semana/mes que se está mirando (ISO); null = hoy
var _hoySelectedDate = null;   // día tocado (ISO), o null = Hoy normal

/** Suma días a un ISO y devuelve el ISO resultante. */
function _hoyCalAddDays(iso, n) {
  var d = new Date(iso + "T00:00");
  d.setDate(d.getDate() + n);
  return _localDateISO(d);
}

/** Lunes de la semana que contiene el ISO dado. */
function _hoyCalMondayOf(iso) {
  var d = new Date(iso + "T00:00");
  return _hoyCalAddDays(iso, -((d.getDay() + 6) % 7));
}

/** Map ISO → nº de tareas ese día (para los puntitos, hasta 3). */
/**
 * Tareas por día: pendientes y hechas por separado. Los puntos del
 * calendario hablan de lo que queda por hacer, y un día pasado con
 * pendientes se pinta como vencido.
 */
function _hoyCalTareasPorDia() {
  var map = new Map();
  projects.forEach(function(p) {
    (p.tasks || []).forEach(function(tk) {
      if (!tk.dueDate) return;
      var d = map.get(tk.dueDate) || { pend: 0, hechas: 0 };
      if (tk.done) d.hechas++; else d.pend++;
      map.set(tk.dueDate, d);
    });
  });
  return map;
}

/**
 * Hábitos que tocaban un día y cuántos se hicieron (para el anillo del
 * calendario en la solapa de Hábitos).
 */
function _hoyCalHabitosDelDia(iso) {
  var tocan = 0, hechos = 0;
  habits.forEach(function(h) {
    if (!isDueOn(h, iso)) return;
    tocan++;
    if (isDoneOn(h, iso)) hechos++;
  });
  return { tocan: tocan, hechos: hechos };
}

/**
 * Pestaña activa dentro de Hoy: tareas o hábitos. Solo modo simple en
 * móvil — en escritorio y en modo completo Hoy sigue mostrando las dos
 * cosas seguidas, sin conmutador.
 *
 * No se persiste a propósito: Hoy se abre en "Tareas", que es lo que se
 * viene a mirar; los hábitos son una parada aparte dentro del día.
 */
var _hoyTab = "tasks";

/**
 * Pinta el conmutador Tareas | Hábitos. Mismo patrón que
 * `_renderListChips`: un host vacío en el HTML que se rellena y se
 * muestra u oculta según la vista y el modo.
 */
/**
 * Los tres filtros (Todas/Pendientes/Hechas) en móvil.
 *
 * Solo en la vista de lista: en Hoy ese mismo hueco lo ocupa el
 * conmutador Tareas|Hábitos, y apilar los dos dejaría dos barras
 * segmentadas seguidas diciendo cosas distintas.
 *
 * El modo simple oculta la fila de filtros entera; aquí se reactiva solo
 * para esto, y el CSS deja fuera a mano lo demás que vive en esa fila
 * (el desplegable "Filtrar" con sus 7 opciones y los controles de
 * apariencia), que en simple sigue sin tener sitio.
 */
function _syncFiltrosMovil() {
  var fila = document.getElementById("list-filter-row");
  if (!fila) return;
  fila.classList.toggle("list-filter-row--movil",
    isSimpleMobile() && (activeView === "project" || activeView === "notes"));
}

function _renderHoyTabs() {
  var host = document.getElementById("hoy-tabs");
  if (!host) return;
  if (activeView !== "today" || !isSimpleMobile()) {
    host.hidden = true;
    return;
  }
  host.hidden = false;
  host.querySelectorAll("[data-hoy-tab]").forEach(function(btn) {
    var activo = btn.dataset.hoyTab === _hoyTab;
    btn.classList.toggle("hoy-tab--active", activo);
    btn.setAttribute("aria-pressed", String(activo));
  });

  // Progreso del día en cada pestaña: se ve cómo va lo otro sin cambiar.
  // Tareas cuenta lo mismo que el «X de Y hechas» de la cabecera.
  var hoyISO = _localDateISO(new Date());
  var hechasT = 0, totalT = 0;
  projects.forEach(function(p) {
    (p.tasks || []).forEach(function(tk) {
      if (!tk.dueDate) return;
      if (tk.dueDate === hoyISO) { totalT++; if (tk.done) hechasT++; }
      else if (tk.dueDate < hoyISO && !tk.done) totalT++;
    });
  });
  var habHoy = _hoyCalHabitosDelDia(hoyISO);
  [["tasks", hechasT, totalT], ["habits", habHoy.hechos, habHoy.tocan]].forEach(function(c) {
    var el = host.querySelector('[data-hoy-count="' + c[0] + '"]');
    if (!el) return;
    el.hidden = c[2] === 0;
    el.textContent = c[1] + "/" + c[2];
    el.classList.toggle("hoy-tab-count--hecho", c[2] > 0 && c[1] === c[2]);
  });


  // El FAB crea tareas en el Inbox: en la solapa de Hábitos no pinta
  // nada, y además el alta de hábito ya tiene su propia fila.
  if (mobileFab) mobileFab.classList.toggle("visible", _hoyTab !== "habits");

  // Historial: solo en la solapa de Hábitos y solo si hay alguno que
  // enseñar. Con la lista vacía abriría un mapa en blanco.
  var histBtn = document.getElementById("hoy-tabs-hist");
  if (histBtn) {
    histBtn.hidden = _hoyTab !== "habits" || habits.length === 0;
    histBtn.setAttribute("aria-label", t("hist.open"));
    histBtn.title = t("hist.open");
  }

}

/**
 * Lleva el resaltado de un segmentado hasta `activo`, deslizándose o de
 * golpe. Se mide con offsetLeft/offsetTop (posición de maquetación) y no
 * con getBoundingClientRect: al entrar en una vista los filtros llegan con
 * una animación que los desplaza unos píxeles, y medir en ese momento
 * dejaba el resaltado descolocado. Se suben los offsets hasta el carril
 * porque «Otros» vive dentro de un envoltorio con position:relative.
 */
function _moverIndicador(host, ind, activo, viaja) {
  // Sin viaje (cambio de vista, primer pintado), el texto tampoco hace
  // fundido: el resaltado aparece ya debajo y la letra pasaba de oscura a
  // clara en 0,2 s, así que se veía letra oscura sobre verde. Los offsets
  // de abajo fuerzan el cálculo de estilos con la transición quitada.
  if (!viaja) host.classList.add("seg-sin-fundido");
  var x = 0, y = 0, el = activo;
  while (el && el !== host) {
    x += el.offsetLeft; y += el.offsetTop;
    var padre = el.offsetParent;
    if (padre && padre !== host) { x += padre.clientLeft; y += padre.clientTop; }
    el = padre;
  }
  if (!viaja) ind.classList.add("sin-transicion");
  ind.style.transform = "translate(" + x + "px, " + y + "px)";
  ind.style.width = activo.offsetWidth + "px";
  ind.style.height = activo.offsetHeight + "px";
  if (!viaja) {
    ind.getBoundingClientRect();   // aplica sin transición
    ind.classList.remove("sin-transicion");
    host.classList.remove("seg-sin-fundido");
  }
}

/**
 * Resaltado de los filtros (Todas · Pendientes · Hechas · Otros): el mismo
 * gesto que el conmutador Tareas/Hábitos de Hoy. Solo viaja cuando el
 * cambio lo pide el usuario (applyFilter); en un repintado o al cambiar de
 * vista se coloca sin moverse.
 */
var _filtroViaja = false;

function _colocarIndicadorFiltros() {
  var host = document.getElementById("filter-segments");
  var viaja = _filtroViaja && !_sinAnimarFilas();
  _filtroViaja = false;
  if (!host) return;
  var ind = host.querySelector(".seg-indicador");
  var activo = host.classList.contains("filter-segments--off") ? null : _filtroActivoVisible();
  if (!activo) {
    if (ind) ind.hidden = true;
    return;
  }
  if (!ind) {
    ind = document.createElement("span");
    ind.className = "seg-indicador";
    ind.setAttribute("aria-hidden", "true");
    host.insertBefore(ind, host.firstChild);
    host.classList.add("con-indicador");
    viaja = false;
  }
  if (ind.hidden) { ind.hidden = false; viaja = false; }
  _moverIndicador(host, ind, activo, viaja);
}

/** Orden de los filtros en el segmentado, para saber hacia qué lado se va. */
function _ordenFiltro(f) {
  var i = ["all", "pending", "done"].indexOf(f);
  return i < 0 ? 3 : i;
}

(function _wireHoyTabs() {
  var host = document.getElementById("hoy-tabs");
  if (!host) return;
  host.addEventListener("click", function(e) {
    if (e.target.closest("#hoy-tabs-hist")) {
      openHabitsHistory(habits, _localDateISO(new Date()), actividad);
      return;
    }
    var btn = e.target.closest("[data-hoy-tab]");
    if (!btn || btn.dataset.hoyTab === _hoyTab) return;
    // El contenido entra por el lado hacia el que se va: Hábitos está a la
    // derecha de Tareas, así que llega desde la derecha, y al volver, desde
    // la izquierda.
    var desdeDerecha = btn.dataset.hoyTab === "habits";
    _hoyTab = btn.dataset.hoyTab;
    renderTasks();
    if (!_sinAnimarFilas() && taskList) {
      taskList.animate([
        { transform: "translateX(" + (desdeDerecha ? 28 : -28) + "px)", opacity: 0.35 },
        { transform: "translateX(0)", opacity: 1 },
      ], { duration: 280, easing: FILA_CURVA });
    }
  });
})();

/** «Diciembre 2026» (sin el «de» de es-ES). */
function _hoyCalMesAnio(d, locale) {
  return d.toLocaleDateString(locale, { month: "long" }) + " " + d.getFullYear();
}

/** Día de la semana en tres letras y mayúsculas («LUN», «MIÉ»), sin el punto
 *  final que ponen algunas locales («lun.»). */
function _hoyCalDiaCorto(d, locale) {
  return d.toLocaleDateString(locale, { weekday: "short" }).replace(/\.$/, "").slice(0, 3).toUpperCase();
}

var _hoyCalSinClick = 0;

function _renderHoyCalStrip() {
  var host = document.getElementById("hoy-cal-strip");
  if (!host) return;
  // En las dos solapas, pero cada una marca lo suyo: en Tareas, puntos
  // con lo pendiente de cada día; en Hábitos, un anillo con la parte de
  // los hábitos de ese día que se hicieron.
  if (activeView !== "today" || !isSimpleMobile()) {
    host.hidden = true;
    host.innerHTML = "";
    return;
  }

  var localeD = getLang() === "en" ? "en-GB" : "es-ES";
  var todayISO = _localDateISO(new Date());
  var viewISO  = _hoyCalViewISO || todayISO;
  var modoHabitos = _hoyTab === "habits";
  // Aquí y no arriba del archivo: el primer render llega antes de que se
  // evalúen las variables de nivel superior, y saldrían undefined.
  var tareasPorDia = modoHabitos ? null : _hoyCalTareasPorDia();

  // Abreviaturas de tres letras (Lun, Mar, Mié…), empezando en lunes
  // (2024-01-01 fue lunes). Algunas locales las devuelven con punto
  // final ("lun."), que aquí sobra.
  var mondayRef = new Date(2024, 0, 1);
  var dowNames = Array.from({ length: 7 }, function(_, i) {
    var d = new Date(mondayRef); d.setDate(mondayRef.getDate() + i);
    return d.toLocaleDateString(localeD, { weekday: "narrow" }).toUpperCase();
  });

  function celda(iso, num, fueraDeMes) {
    var cls = ["hoy-cal-day"];
    var d = new Date(iso + "T00:00");
    var finde = d.getDay() === 0 || d.getDay() === 6;
    var esHoy = iso === todayISO;
    var elegido = iso === _hoySelectedDate;
    if (fueraDeMes) cls.push("hoy-cal-day--muted");
    if (finde) cls.push("hoy-cal-day--finde");
    if (esHoy) cls.push("hoy-cal-day--today");
    if (elegido) cls.push("hoy-cal-day--selected");
    if (iso < todayISO) cls.push("hoy-cal-day--pasado");
    // Los puntos cuentan lo que queda por hacer; un día pasado con
    // pendientes va en el rojo de «vencidas», que es lo que urge ver. Un
    // día con todo hecho deja un punto tenue. Con nada, uno invisible: si
    // faltara, ese día mediría menos y la rejilla bailaría.
    var datos = modoHabitos ? { pend: 0, hechas: 0 } : (tareasPorDia.get(iso) || { pend: 0, hechas: 0 });
    var vencido = datos.pend > 0 && iso < todayISO;
    var n = Math.min(datos.pend, 3);
    var dotsHtml;
    var anilloHtml = "";
    var hab = modoHabitos && iso <= todayISO ? _hoyCalHabitosDelDia(iso) : null;
    var habBarra = "";
    if (hab && hab.tocan > 0) {
      // Progreso de los hábitos de ese día sin agrandar la pieza (dic-2026:
      // el anillo hacía las cajas más altas que en Tareas y en el mes
      // desplegado no cabía). Una barrita en el hueco de los puntos: un
      // tramo por hábito hasta 4; con más, los tramos quedan en rayitas y
      // pasa a ser una barra continua que se llena con el porcentaje.
      var pct = Math.round(hab.hechos / hab.tocan * 100);
      var segs = "";
      if (hab.tocan <= 4) {
        for (var sg = 0; sg < hab.tocan; sg++) segs += '<span class="hoy-cal-hab-seg' + (sg < hab.hechos ? " hoy-cal-hab-seg--on" : "") + '"></span>';
      } else {
        segs = '<span class="hoy-cal-hab-seg hoy-cal-hab-seg--continua" style="--p:' + pct + '%"></span>';
      }
      habBarra = '<span class="hoy-cal-dots hoy-cal-hab" aria-hidden="true" data-hechos="' + hab.hechos + '" data-tocan="' + hab.tocan + '">' + segs + '</span>';
      if (pct === 100) cls.push("hoy-cal-day--completo");
    }
    if (modoHabitos) {
      dotsHtml = habBarra || '<span class="hoy-cal-dots"><span class="hoy-cal-dot hoy-cal-dot--off"></span></span>';
    } else if (n > 0) {
      dotsHtml = '<span class="hoy-cal-dots">' +
        ('<span class="hoy-cal-dot' + (vencido ? " hoy-cal-dot--vencido" : "") + '"></span>').repeat(n) +
        '</span>';
    } else if (datos.hechas > 0) {
      dotsHtml = '<span class="hoy-cal-dots"><span class="hoy-cal-dot hoy-cal-dot--hecho"></span></span>';
    } else {
      dotsHtml = '<span class="hoy-cal-dots"><span class="hoy-cal-dot hoy-cal-dot--off"></span></span>';
    }
    // Sin esto, el lector de pantalla solo decía «23».
    var etiqueta = capitalizeFirst(d.toLocaleDateString(localeD, { weekday: "long", day: "numeric", month: "long" }));
    if (esHoy) etiqueta += " · " + t("date.today");
    if (datos.pend > 0) {
      etiqueta += " · " + _plural(datos.pend, "header.pending_one", "header.pending_other");
    }
    if (hab && hab.tocan > 0) {
      etiqueta += " · " + t("hoy.cal_habits_label").replace("{n}", String(hab.hechos)).replace("{total}", String(hab.tocan));
    }
    return '<button type="button" class="' + cls.join(" ") + '" data-cal-day="' + iso + '"' +
      ' aria-label="' + escHtml(etiqueta) + '"' +
      ' aria-pressed="' + (elegido ? "true" : "false") + '"' +
      (esHoy ? ' aria-current="date"' : "") + '>' +
      // La letra del día dentro de la celda (maqueta movil.html); solo se
      // ve en la vista de semana, en la de mes manda la fila de cabecera.
      '<span class="hoy-cal-day-l" aria-hidden="true">' + escHtml(_hoyCalDiaCorto(d, localeD)) + '</span>' +
      '<span class="hoy-cal-day-num">' + anilloHtml + '<span class="hoy-cal-day-txt">' + num + '</span></span>' +
      dotsHtml +
    '</button>';
  }

  var titulo, cellsHtml = "";
  if (_hoyCalExpanded) {
    var vd    = new Date(viewISO + "T00:00");
    var vy    = vd.getFullYear(), vm = vd.getMonth();
    var first = new Date(vy, vm, 1);
    titulo    = _hoyCalMesAnio(first, localeD);
    var offset = (first.getDay() + 6) % 7;
    var nDays  = new Date(vy, vm + 1, 0).getDate();
    // Las semanas se completan con los días de los meses vecinos, en
    // tenue (maqueta): antes los huecos quedaban vacíos.
    for (var i = offset; i > 0; i--) {
      var isoP = _localDateISO(new Date(vy, vm, 1 - i));
      cellsHtml += celda(isoP, new Date(vy, vm, 1 - i).getDate(), true);
    }
    for (var day = 1; day <= nDays; day++) {
      var isoM = vy + "-" + String(vm + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
      cellsHtml += celda(isoM, day, false);
    }
    var resto = (7 - (offset + nDays) % 7) % 7;
    for (var j = 1; j <= resto; j++) {
      cellsHtml += celda(_localDateISO(new Date(vy, vm + 1, j)), j, true);
    }
  } else {
    var lunes = _hoyCalMondayOf(viewISO);
    var finde = _hoyCalAddDays(lunes, 6);
    // Un solo mes: el del día elegido si está en esta semana; si no, el de
    // la mayoría de la semana (el del jueves). Antes, al cruzar de mes, salía
    // «Nov – dic 2026».
    var refISO = _hoySelectedDate >= lunes && _hoySelectedDate <= finde ? _hoySelectedDate : _hoyCalAddDays(lunes, 3);
    titulo = _hoyCalMesAnio(new Date(refISO + "T00:00"), localeD);
    for (var k = 0; k < 7; k++) {
      var isoS = _hoyCalAddDays(lunes, k);
      cellsHtml += celda(isoS, new Date(isoS + "T00:00").getDate(), false);
    }
  }

  // ¿El periodo a la vista incluye hoy? Si no, se ofrece volver: con las
  // flechas hacían falta tantos toques como meses de ida.
  var fueraDeHoy = _hoyCalExpanded
    ? viewISO.slice(0, 7) !== todayISO.slice(0, 7)
    : _hoyCalMondayOf(viewISO) !== _hoyCalMondayOf(todayISO);

  host.innerHTML =
    '<div class="hoy-cal-head">' +
      // Desplegar a la izquierda del título; las flechas, a la derecha.
      '<button type="button" class="hoy-cal-toggle" data-cal-toggle aria-label="' +
        escHtml(t(_hoyCalExpanded ? "hoy.cal_collapse" : "hoy.cal_expand")) + '">' +
        '<i data-lucide="' + (_hoyCalExpanded ? "chevron-up" : "chevron-down") + '"></i>' +
      '</button>' +
      '<span class="hoy-cal-title">' + escHtml(capitalizeFirst(titulo)) + '</span>' +
      (fueraDeHoy ? '<button type="button" class="hoy-cal-volver" data-cal-today>' + escHtml(t("date.today")) + '</button>' : "") +
      '<button type="button" class="hoy-cal-nav" data-cal-step="-1" aria-label="' + escHtml(t("hoy.cal_prev")) + '"><i data-lucide="chevron-left"></i></button>' +
      '<button type="button" class="hoy-cal-nav" data-cal-step="1" aria-label="' + escHtml(t("hoy.cal_next")) + '"><i data-lucide="chevron-right"></i></button>' +
    '</div>' +
    '<div class="hoy-cal-grid ' + (_hoyCalExpanded ? "hoy-cal-grid--mes" : "hoy-cal-grid--semana") + '">' +
      dowNames.map(function(d) { return '<span class="hoy-cal-dow">' + d + '</span>'; }).join("") +
      cellsHtml +
    '</div>';
  host.hidden = false;
  // La fila del mes solo se ve con el mes desplegado o fuera de la semana de
  // hoy (para volver). En la semana de hoy no aporta nada: el día está en
  // la cabecera y en la tira (dic-2026).
  host.classList.toggle("hoy-cal-strip--cabeza", _hoyCalExpanded || fueraDeHoy);
  if (window.lucide) window.lucide.createIcons({ nodes: [host] });

  function irPaso(paso) {
      if (_hoyCalExpanded) {
        var d = new Date(viewISO + "T00:00");
        // Al día 1 antes de sumar meses: en un día 29-31, sumar un mes corto
        // se desbordaría al siguiente (31 de enero + 1 mes = 2 o 3 de marzo).
        d.setDate(1);
        d.setMonth(d.getMonth() + paso);
        _hoyCalViewISO = _localDateISO(d);
      } else {
        _hoyCalViewISO = _hoyCalAddDays(viewISO, paso * 7);
      }
      _renderHoyCalStrip();
      if (_hoyTab === "habits") renderTasks();
  }
  host.querySelectorAll("[data-cal-step]").forEach(function(btn) {
    btn.addEventListener("click", function() { irPaso(parseInt(btn.dataset.calStep, 10)); });
  });
  // Deslizar la tira (o el mes) a los lados pasa de semana (o de mes);
  // hacia abajo despliega el mes y hacia arriba lo recoge.
  var rejilla = host.querySelector(".hoy-cal-grid");
  var x0 = null, y0 = 0;
  rejilla.addEventListener("touchstart", function(e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  rejilla.addEventListener("touchend", function(e) {
    if (x0 == null) return;
    var p = e.changedTouches[0], dx = p.clientX - x0, dy = p.clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      _hoyCalSinClick = Date.now() + 400;
      irPaso(dx < 0 ? 1 : -1);
    } else if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx) * 1.5 && (dy > 0) !== _hoyCalExpanded) {
      _hoyCalSinClick = Date.now() + 400;
      var tg = host.querySelector("[data-cal-toggle]");
      if (tg) tg.click();
    }
  }, { passive: true });
  var volverBtn = host.querySelector("[data-cal-today]");
  if (volverBtn) volverBtn.addEventListener("click", function() {
    _hoyCalViewISO = todayISO;
    _renderHoyCalStrip();
    if (_hoyTab === "habits") renderTasks();
  });
  var toggleBtn = host.querySelector("[data-cal-toggle]");
  if (toggleBtn) toggleBtn.addEventListener("click", function() {
    // El mes aparecía de golpe: se mide antes y después y se anima el alto.
    var alto = host.getBoundingClientRect().height;
    _hoyCalExpanded = !_hoyCalExpanded;
    _renderHoyCalStrip();
    if (_sinAnimarFilas()) return;
    var nuevo = host.getBoundingClientRect().height;
    host.animate([{ height: alto + "px" }, { height: nuevo + "px" }],
      { duration: 260, easing: FILA_CURVA })
      .onfinish = function() { host.style.height = ""; };
    host.style.overflow = "hidden";
    setTimeout(function() { host.style.overflow = ""; }, 280);
  });
  host.querySelectorAll("[data-cal-day]").forEach(function(btn) {
    btn.addEventListener("click", function() {
      if (Date.now() < _hoyCalSinClick) return;   // el toque que acaba un deslizamiento
      var iso = btn.dataset.calDay;
      // Volver a tocar el día ya seleccionado deshace el filtro: sin esto,
      // la única salida sería el botón "Volver a Hoy" de la sección.
      // Y tocar HOY es volver a Hoy, no "elegir el día de hoy": antes se
      // quedaba en modo día, con su «Volver a hoy» puesto y sin hábitos.
      _hoySelectedDate = (iso === _hoySelectedDate || iso === todayISO) ? null : iso;
      renderTasks();
    });
  });
}

function renderTodayView() {
  taskList.innerHTML = "";
  taskList.classList.remove("task-list--project", "task-list--grupos");
  taskList.classList.add("task-list--hoy");
  var today = _localDateISO(new Date());

  // Agrupar como el prototipo: vencidas / para hoy (incluye las hechas hoy,
  // para el progreso) / sin fecha como sugeridas.
  var overdueRaw = [], todaysRaw = [], nodateRaw = [];
  projects.forEach(function(p) {
    (p.tasks || []).forEach(function(tk) {
      if (!tk.dueDate) { nodateRaw.push({ task: tk, project: p }); return; }
      if (tk.dueDate < today) { overdueRaw.push({ task: tk, project: p }); }
      else if (tk.dueDate === today) todaysRaw.push({ task: tk, project: p });
    });
  });

  // Las stats/anillo de progreso salen siempre del conjunto sin filtrar de
  // "para hoy" — si dependieran de lo que hay filtrado, seleccionar
  // "Hechas" en la barra falsearía el progreso mostrado.
  var hoyDoneStats  = todaysRaw.filter(function(x) { return x.task.done; }).length;
  var totalHoyStats = overdueRaw.filter(function(x) { return !x.task.done; }).length + todaysRaw.length;

  // El filtro de la barra (Todas/Pendientes/Hechas/…) se aplica sobre los
  // tres grupos — como son ortogonales al agrupado por fecha, "Vencidas"/
  // "Hoy"/"Sin fecha" del panel simplemente aíslan su sección.
  var overdue, todays, nodate;
  if (currentFilter !== "all" && TASK_FILTERS[currentFilter]) {
    var _pred = TASK_FILTERS[currentFilter];
    overdue = overdueRaw.filter(function(it) { return _pred(it.task); });
    todays  = todaysRaw.filter(function(it) { return _pred(it.task); });
    nodate  = nodateRaw.filter(function(it) { return _pred(it.task); });
  } else {
    // Sin filtro: "vencidas" y "sin fecha" mantienen su comportamiento de
    // siempre y no muestran hechas (solo "para hoy" las lleva, para el
    // anillo de progreso).
    overdue = overdueRaw.filter(function(it) { return !it.task.done; });
    todays  = todaysRaw;
    nodate  = nodateRaw.filter(function(it) { return !it.task.done; });
  }

  // Importante primero, empatando por fecha; el resto no distingue orden.
  function prioOf(x) {
    return x.task.priority === "high" ? 0 : 1;
  }
  function byDue(a, b) {
    if (a.task.dueDate !== b.task.dueDate) {
      return a.task.dueDate < b.task.dueDate ? -1 : 1;
    }
    return prioOf(a) - prioOf(b);
  }
  overdue.sort(byDue);
  todays.sort(byDue);
  nodate.sort(function(a, b) { return prioOf(a) - prioOf(b); });
  // Encima del automático, el orden que se haya puesto a mano en cada sección.
  overdue = _ordenHoy(overdue, "overdue");
  todays  = _ordenHoy(todays, "today");
  nodate  = _ordenHoy(nodate, "nodate");
  // Con un filtro solo se ve parte de la sección: reordenar ahí dejaría el
  // resto con puestos viejos. Igual que en las listas.
  var reordenar = currentFilter === "all";
  function filaHoy(sec, it, tono) {
    var fila = renderTodayItem(it.task, it.project, today, tono);
    if (reordenar) _reordenableEnHoy(fila, sec.list, function(ids) { _guardarOrdenHoy(tono, ids); });
    sec.list.appendChild(fila);
  }

  // Se declaran aquí arriba y no junto a su sección porque el anillo de la
  // cabecera, unas líneas más abajo, ya los necesita: al ser `var`, tenerlos
  // después los dejaba en `undefined` y tumbaba el render entero.
  //
  // Los hábitos de hoy no entran en `hoyDoneStats`/`totalHoyStats`: un
  // hábito no es una tarea y no debe mover el progreso de las tareas, ver el
  // typedef Habit en state/types.js.
  var habitsHoy = _hoyHabitsDeHoy(today);
  var habitsHechos = habitsHoy.filter(function(h) { return isDoneOn(h, today); }).length;

  // Stats + anillo de progreso en la cabecera: siempre sobre el total real
  // del día, no sobre lo que deja ver el filtro seleccionado.
  // El anillo cuenta lo que la solapa está enseñando: en Hábitos, los
  // hábitos que tocaban hoy; en Tareas, las tareas. Antes desaparecía en
  // Hábitos porque seguía contando tareas, que era justo lo que no se
  // veía; contarlo bien es mejor que quitarlo.
  //
  // Los hábitos no tienen "vencidas" —o toca hoy o no toca—, así que ese
  // tercer dato va a cero y la segunda línea del bloque no se pinta.
  if (isSimpleMobile() && _hoyTab === "habits") {
    _renderHoyHeaderExtra(habitsHechos, habitsHoy.length, 0);
  } else {
    _renderHoyHeaderExtra(hoyDoneStats, totalHoyStats, overdueRaw.filter(function(x) { return !x.task.done; }).length);
  }

  // Junto a la fecha, lo que queda del día: sin esto había que restar de
  // cabeza el «7 de 10 hechas» de la derecha.
  if (projectSubtitle && activeView === "today") {
    var quedanHoy = totalHoyStats - hoyDoneStats;
    var fechaLarga = new Date().toLocaleDateString(getLang() === "en" ? "en-GB" : "es-ES",
      { weekday: "long", day: "numeric", month: "long" });
    fechaLarga = fechaLarga.charAt(0).toUpperCase() + fechaLarga.slice(1);
    projectSubtitle.innerHTML = escHtml(fechaLarga) +
      (quedanHoy > 0
        ? '<span class="subtitle-sep">·</span>' + escHtml(t("header.left").replace("{n}", String(quedanHoy)))
        : '<span class="subtitle-sep">·</span><span class="subtitle-hecho">' + escHtml(t("header.all_done")) + "</span>");
    _pintarHoyFecha(quedanHoy, hoyDoneStats, totalHoyStats,
      overdueRaw.filter(function(x) { return !x.task.done; }).length);
  }

  // ── Día concreto elegido en la tira de calendario (modo simple móvil) ──
  // Sustituye a los tres bloques de siempre por uno solo con las tareas de
  // ese día. Las stats de la cabecera siguen siendo las de HOY (ya
  // calculadas arriba): son el progreso del día real, no el de lo que se
  // esté mirando de paso.
  // Solo en la solapa de Tareas: en Hábitos este bloque se colaba y
  // enseñaba las tareas de ese día en lugar de los hábitos.
  if (isSimpleMobile() && _hoySelectedDate && _hoyTab === "tasks") {
    var delDia = [];
    projects.forEach(function(p) {
      (p.tasks || []).forEach(function(tk) {
        if (tk.dueDate === _hoySelectedDate) delDia.push({ task: tk, project: p });
      });
    });
    if (currentFilter !== "all" && TASK_FILTERS[currentFilter]) {
      var _predDia = TASK_FILTERS[currentFilter];
      delDia = delDia.filter(function(it) { return _predDia(it.task); });
    }
    delDia.sort(function(a, b) { return prioOf(a) - prioOf(b); });

    // Formato corto ("vie, 21 ago"): el largo ("viernes, 21 de agosto")
    // no cabe junto al contador y al botón de volver, y los empujaba a
    // una segunda línea.
    var fechaCorta = new Date(_hoySelectedDate + "T00:00").toLocaleDateString(
      getLang() === "en" ? "en-GB" : "es-ES",
      { weekday: "short", day: "numeric", month: "short" });
    var secD = _hoySectionEl("today", capitalizeFirst(fechaCorta), String(delDia.length),
      t("hoy.back_to_today"), function() { _hoySelectedDate = null; renderTasks(); });
    delDia.forEach(function(it) {
      secD.list.appendChild(renderTodayItem(it.task, it.project, today,
        it.task.dueDate < today ? "overdue" : it.task.dueDate === today ? "today" : "nodate"));
    });
    secD.li.appendChild(_hoyQuickAddEl(_hoySelectedDate, t("hoy.day_quickadd_ph")));
    taskList.appendChild(secD.li);

    // Lo que se completó ESE día, estuviera previsto para cuando fuera: la
    // lista de arriba agrupa por fecha prevista, no por cuándo se hizo.
    // Las que ya salen arriba no se repiten.
    var yaArriba = {};
    delDia.forEach(function(it) { yaArriba[it.task.id] = true; });
    var hechasDia = actividadVisible(actividad, { tipo: "tarea" }).filter(function(e) {
      return e.dia === _hoySelectedDate && !yaArriba[e.ref];
    });
    if (hechasDia.length) {
      var secHe = _hoySectionEl("hechas", t("act.done_that_day"), String(hechasDia.length), null, null);
      secHe.list.innerHTML = hechasDia.map(function(e) { return filaActividadHTML(e, _actLocale(), t); }).join("");
      taskList.appendChild(secHe.li);
    }

    if (window.lucide) lucide.createIcons();
    if (_hoyQuickAddRefocus) {
      _hoyQuickAddRefocus = false;
      var qaD = taskList.querySelector(".hoy-quickadd-input");
      if (qaD) qaD.focus();
    }
    return;
  }

  // Lo mismo en la solapa de Hábitos: los que tocaban ese día, marcables
  // si ya pasó (para apuntar uno que se olvidó) y bloqueados si aún no ha
  // llegado.
  // Móvil, solapa Hábitos: la semana a la vista (maqueta habitos-semana),
  // con o sin un día elegido en la tira.
  if (isSimpleMobile() && _hoyTab === "habits") {
    _renderHabitosSemana(today);
    return;
  }

  if (isSimpleMobile() && _hoySelectedDate && _hoyTab === "habits") {
    var diaH = _hoySelectedDate;
    var futuroH = diaH > today;
    var tocanH = habits.filter(function(h) { return isDueOn(h, diaH); });
    var hechosH = tocanH.filter(function(h) { return isDoneOn(h, diaH); }).length;
    var fechaCortaH = new Date(diaH + "T00:00").toLocaleDateString(
      getLang() === "en" ? "en-GB" : "es-ES",
      { weekday: "short", day: "numeric", month: "short" });
    var secHD = _hoySectionEl("habits", capitalizeFirst(fechaCortaH),
      tocanH.length ? hechosH + "/" + tocanH.length : null,
      t("hoy.back_to_today"), function() { _hoySelectedDate = null; renderTasks(); });
    tocanH.forEach(function(h) {
      secHD.list.appendChild(_renderHabitItem(h, diaH, false, futuroH));
    });
    if (!tocanH.length) {
      var vacioH = document.createElement("p");
      vacioH.className = "hoy-dia-vacio";
      vacioH.textContent = t("hoy.habits_day_empty");
      secHD.li.appendChild(vacioH);
    }
    taskList.appendChild(secHD.li);
    if (window.lucide) lucide.createIcons();
    return;
  }

  // Con el conmutador puesto, cada pestaña enseña una cosa: los hábitos
  // dejan de ir debajo de las tareas y pasan a su propia solapa. En
  // escritorio y modo completo no hay conmutador y se ven las dos.
  var conTabs = isSimpleMobile();
  var verTareas  = !conTabs || _hoyTab === "tasks";
  var verHabitos = !conTabs || _hoyTab === "habits";

  // ── Vencidas ──
  if (verTareas && overdue.length > 0) {
    // En móvil, rótulos y botón cortos: «Mover todas a hoy» no cabía en
    // la misma línea que la cabecera y la partía en dos.
    var secV = _hoySectionEl("overdue", t("hoy.overdue"), String(overdue.length),
      t(isSimpleMobile() ? "hoy.all_to_today" : "hoy.move_all"), function() { _hoySetDueToday(overdue); });
    overdue.forEach(function(it) { filaHoy(secV, it, "overdue"); });
    taskList.appendChild(secV.li);
  }

  // ── Para hoy — siempre visible, con quick-add contextual ──
  if (verTareas) {
  // Sin contador: el «X de Y hechas» de la cabecera de Hoy ya lo dice.
  var secH = _hoySectionEl("today", t("hoy.for_today"), null, null, null);
  todays.forEach(function(it) { filaHoy(secH, it, "today"); });
  // Fuera de la lista, no dentro: la lista es la tarjeta redondeada y su
  // `overflow: hidden` le comía el borde. El quick-add es su propia caja
  // debajo, separada por un hueco.
  secH.li.appendChild(_hoyQuickAddEl(today));
  taskList.appendChild(secH.li);
  }

  // ── Hábitos ──
  // Siempre visible, aunque no haya ninguno: su fila de alta es el único
  // camino para crear el primero.
  if (verHabitos) {
  // El hueco de acción de la cabecera es justo el sitio del historial: en
  // móvil `_hoySectionEl` colapsa la etiqueta a solo icono con su
  // aria-label, así que no hace falta nada aparte para esa pantalla.
  var secHab = _hoySectionEl("habits", t("hoy.habits"),
    habitsHechos + "/" + habitsHoy.length,
    habits.length > 0 ? t("hist.open") : null,
    habits.length > 0 ? function() { openHabitsHistory(habits, _localDateISO(new Date()), actividad); } : null);
  habitsHoy.forEach(function(h) {
    var filaH = _renderHabitItem(h, today);
    _reordenableEnHoy(filaH, secHab.list, _guardarOrdenHabitos);
    secHab.list.appendChild(filaH);
  });
  // Fuera de la lista, igual que el quick-add de "Para hoy": la lista es la
  // tarjeta redondeada y su `overflow: hidden` se comería el borde.
  secHab.li.appendChild(_hoyHabitAddEl());
  // Con el conmutador puesto, la pestaña "Hábitos" ya hace de rótulo
  // justo encima y la cabecera de la sección lo repetía.
  if (conTabs) secHab.li.classList.add("hoy-section--headless");
  taskList.appendChild(secHab.li);
  }

  // «Sin fecha · sugeridas» se quitó de Hoy (dic-2026, lo pidió el
  // usuario): Hoy enseña solo lo que toca hoy y lo vencido. Las tareas sin
  // fecha siguen en el Inbox y en sus listas.

  if (window.lucide) lucide.createIcons();

  if (_hoyQuickAddRefocus) {
    _hoyQuickAddRefocus = false;
    // `:not(.hoy-quickadd--habit)`: ahora hay dos quick-adds en Hoy y este
    // selector se quedaba con el primero del DOM sin distinguir cuál.
    var qa = taskList.querySelector(".hoy-quickadd:not(.hoy-quickadd--habit) .hoy-quickadd-input");
    if (qa) qa.focus();
  }

  if (_hoyHabitAddRefocus) {
    _hoyHabitAddRefocus = false;
    var qh = taskList.querySelector(".hoy-quickadd--habit .hoy-quickadd-input");
    if (qh) qh.focus();
  }
}

// ── Piezas de la vista Hoy ──

var _hoyQuickAddRefocus = false;


/**
 * @param {string} tone         overdue | today | nodate | habits
 * @param {string} label
 * @param {string} count        texto libre ("3", "2/5"…)
 * @param {string|null} actionLabel
 * @param {Function|null} onAction
 * @param {string} [actionIcon] icono del botón de acción; "arrow-right" por
 *                              defecto, que es lo que piden las secciones de
 *                              tareas ("mover todas a hoy"). Hábitos pasa un
 *                              "plus", que es un alta y no un traslado.
 */
function _hoySectionEl(tone, label, count, actionLabel, onAction, actionIcon) {
  var li = document.createElement("li");
  li.className = "hoy-section hoy-section--" + tone;
  // Identifica la sección para animar su cierre y su apertura (ver
  // _animarFilas). Con el rótulo además del tono: «Para hoy» y el día
  // elegido en la tira del calendario comparten tono.
  li.dataset.seccion = tone + "|" + label;
  var head = document.createElement("div");
  head.className = "hoy-section-head";
  // Icono por tono, como el prototipo: sol para hoy, aviso para lo vencido
  // y bandeja para lo que no tiene fecha. Sustituye al punto de color.
  // Hábitos con brote y no con `repeat`: ese es el icono de repetir una
  // tarea, y compartirlo hacía que las dos cosas se leyeran como una.
  var ICONO_TONO = { overdue: "triangle-alert", today: "sun", nodate: "inbox", habits: "sprout", "habits-later": "calendar-clock", activity: "calendar-check", hechas: "circle-check" };
  head.insertAdjacentHTML("beforeend",
    '<i data-lucide="' + (ICONO_TONO[tone] || "sun") + '" class="hoy-section-ico"></i>' +
    '<span class="hoy-section-title"></span>' +
    (count != null ? '<span class="hoy-section-count"></span>' : '') +
    '<span class="hoy-section-rule"></span>');
  head.querySelector(".hoy-section-title").textContent = label;
  // Sin paréntesis: el contador va en píldora, no entre signos. `null` =
  // sección sin contador (Para hoy: ya lo da la cabecera).
  if (count != null) head.querySelector(".hoy-section-count").textContent = count;
  if (actionLabel && onAction) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hoy-section-action";
    btn.innerHTML = '<i data-lucide="' + (actionIcon || "arrow-right") + '"></i> ';
    // La etiqueta va en su propio span: en móvil no cabe junto al rótulo de
    // la sección y se oculta, dejando el botón como icono con `aria-label`.
    var lbl = document.createElement("span");
    lbl.className = "hoy-section-action-label";
    lbl.textContent = actionLabel;
    btn.appendChild(lbl);
    btn.setAttribute("aria-label", actionLabel);
    btn.title = actionLabel;
    btn.addEventListener("click", onAction);
    head.appendChild(btn);
  }
  var list = document.createElement("ul");
  list.className = "hoy-section-list";
  li.appendChild(head);
  li.appendChild(list);
  return { li: li, list: list };
}

/**
 * Una línea de ayuda bajo la cabecera de una sección de Hoy, solo en móvil:
 * qué hay ahí y qué se puede hacer. Va justo antes de la lista (con la
 * cabecera oculta, como en Hábitos, queda arriba del todo).
 */
// ═══════════════════════════════════════════════════════════════
// REORDENAR DENTRO DE UNA SECCIÓN DE HOY
//
// Vencidas, Para hoy y Sin fecha juntan tareas de varias listas, así que su
// orden no puede ser el de cada lista: cada tarea guarda su puesto en
// `hoyOrden` ({ s: sección, n: puesto }), que viaja con la sincronización.
// Las que no tienen puesto en esa sección (nuevas, o que vienen de otra)
// van detrás, en el orden automático de siempre. Los hábitos sí tienen una
// sola lista: se reordena `habits` tal cual.
//
// Ratón: se arrastra la fila. Táctil: mantener pulsado y mover; si se
// suelta sin mover, abre la hoja como siempre (se reenvía el contextmenu).
// Teclado: Alt + ↑/↓ con la fila enfocada.
// ═══════════════════════════════════════════════════════════════
var HOY_PULSACION_MS = 380;
var _hoyArrastre = null;

/** Con orden propio en esa sección primero (por puesto); el resto detrás. */
function _ordenHoy(items, tono) {
  var con = [], sin = [];
  items.forEach(function(it) {
    var o = it.task.hoyOrden;
    (o && o.s === tono ? con : sin).push(it);
  });
  con.sort(function(a, b) { return a.task.hoyOrden.n - b.task.hoyOrden.n; });
  return con.concat(sin);
}

function _guardarOrdenHoy(tono, ids) {
  var porId = {};
  projects.forEach(function(p) { (p.tasks || []).forEach(function(tk) { porId[tk.id] = tk; }); });
  ids.forEach(function(id, i) { if (porId[id]) porId[id].hoyOrden = { s: tono, n: i }; });
  saveAndRender();
}

/** Los hábitos de la sección se recolocan en los huecos que ya ocupaban. */
function _guardarOrdenHabitos(ids) {
  var porId = {}, puestos = [];
  habits.forEach(function(h, i) {
    porId[h.id] = h;
    if (ids.indexOf(h.id) !== -1) puestos.push(i);
  });
  puestos.forEach(function(p, k) { habits[p] = porId[ids[k]]; });
  saveHabits();
  renderTasks();
}

function _idFilaHoy(el) {
  return el.dataset.hoyTaskId || el.dataset.habitId || el.dataset.taskId || null;
}

/** El contenedor que hace scroll (en móvil, el documento). */
function _scrollerDe(el) {
  for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    var oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement || document.documentElement;
}

/**
 * Hace que `li` se pueda reordenar dentro de `lista`. `alSoltar(ids)` recibe
 * los ids de la sección en su orden nuevo.
 *
 * Lo usan también las listas e Inbox en el móvil (ver _reordenableEnLista),
 * para que mover una tarea se vea y se sienta igual en todas partes. Para
 * ellas: `lista` puede ser null (el contenedor de la fila cuando empieza el
 * gesto: la fila se crea antes de colgarla), `filasDe(lista)` dice qué filas
 * entran en juego y `puede()` si se puede reordenar ahora mismo.
 */
function _reordenableEnHoy(li, listaFija, alSoltar, opciones) {
  opciones = opciones || {};
  li.classList.add("hoy-reordenable");
  var lista = listaFija;

  function filas() {
    if (opciones.filasDe) return opciones.filasDe(lista);
    return Array.prototype.filter.call(lista.children, function(el) {
      return el.classList.contains("today-item") && _idFilaHoy(el);
    });
  }

  function empezar(yInicio) {
    lista = listaFija || li.parentElement;
    if (!lista || (opciones.puede && !opciones.puede())) return false;
    var fs = filas();
    var srcIndex = fs.indexOf(li);
    if (fs.length < 2 || srcIndex === -1) return false;
    var scroller = _scrollerDe(lista);
    var info = fs.map(function(el) {
      var r = el.getBoundingClientRect();
      return { el: el, top: r.top, alto: r.height };
    });
    var vecina = info[srcIndex + 1] || info[srcIndex - 1];
    var paso = Math.abs(vecina.top - info[srcIndex].top) || info[srcIndex].alto;
    _hoyArrastre = {
      li: li, info: info, srcIndex: srcIndex, destino: srcIndex, paso: paso,
      zoom: parseFloat(getComputedStyle(document.documentElement).zoom) || 1,
      y0: yInicio, y: yInicio, scroller: scroller, s0: scroller.scrollTop, movido: false,
    };
    lista.classList.add("hoy-lista--reordenando");
    li.classList.add("hoy-fila--arrastrada");
    document.body.classList.add("hoy-arrastrando");
    _autoScroll();
    return true;
  }

  function mover(y) {
    var a = _hoyArrastre;
    if (!a || a.li !== li) return;
    a.y = y;
    var src = a.info[a.srcIndex];
    var ultima = a.info[a.info.length - 1];
    var dy = (y - a.y0) + (a.scroller.scrollTop - a.s0);
    if (Math.abs(dy) > 4) a.movido = true;
    // Se pinta sin salir de la sección (de la primera fila a la última), pero
    // el destino sale de dónde está de verdad el puntero: con el tope, el
    // margen de 8px impedía llegar al primer y al último puesto.
    var dyVisto = Math.max(a.info[0].top - src.top, Math.min(ultima.top + ultima.alto - (src.top + src.alto), dy));
    li.style.transform = "translateY(" + (dyVisto / a.zoom) + "px)";

    var centro = src.top + src.alto / 2 + dy;
    var otras = a.info.filter(function(_, i) { return i !== a.srcIndex; });
    var destino = 0;
    otras.forEach(function(f, j) {
      var margen = j < a.destino ? -DROP_MARGEN : DROP_MARGEN;
      if (centro > f.top + f.alto / 2 + margen) destino = j + 1;
    });
    if (destino === a.destino && a.pintado) return;
    a.destino = destino;
    a.pintado = true;
    a.info.forEach(function(f, i) {
      if (i === a.srcIndex) return;
      var j = i > a.srcIndex ? i - 1 : i;
      var puesto = j < destino ? j : j + 1;
      var salto = (puesto - i) * a.paso / a.zoom;
      f.el.style.transform = salto ? "translateY(" + salto + "px)" : "";
    });
  }

  function terminar() {
    lista.classList.remove("hoy-lista--reordenando");
    li.classList.remove("hoy-fila--arrastrada");
    document.body.classList.remove("hoy-arrastrando");
  }

  function cancelar() {
    var a = _hoyArrastre;
    _hoyArrastre = null;
    if (!a) return;
    a.info.forEach(function(f) { f.el.style.transform = ""; });
    terminar();
  }

  /** @returns {boolean} si cambió algo */
  function soltar() {
    var a = _hoyArrastre;
    if (!a || a.destino === a.srcIndex) { cancelar(); return false; }
    _hoyArrastre = null;
    var ids = a.info.filter(function(_, i) { return i !== a.srcIndex; })
      .map(function(f) { return _idFilaHoy(f.el); });
    ids.splice(a.destino, 0, _idFilaHoy(li));
    terminar();
    // Los transform se quedan puestos: el repintado mide las filas donde se
    // ven, así que no saltan; la soltada se asienta desde donde se dejó.
    alSoltar(ids);
    return true;
  }

  // ── Ratón ──
  li.addEventListener("mousedown", function(e) {
    if (e.button !== 0 || _hoyArrastre) return;
    if (e.target.closest("button, input, a, textarea, select, [contenteditable]")) return;
    var x0 = e.clientX, y0 = e.clientY, activo = false;
    function alMover(ev) {
      if (!activo) {
        if (Math.abs(ev.clientX - x0) < 5 && Math.abs(ev.clientY - y0) < 5) return;
        activo = empezar(y0);
        if (!activo) { quitar(); return; }
      }
      ev.preventDefault();
      mover(ev.clientY);
    }
    function alSoltarRaton() {
      quitar();
      if (!activo) return;
      soltar();
      // El clic que sigue al soltar abriría el detalle: se descarta.
      // Si el ratón se soltó fuera de la fila no llega ningún clic: el
      // filtro se retira solo en el siguiente ciclo.
      function tragar(ev) { ev.stopPropagation(); ev.preventDefault(); }
      window.addEventListener("click", tragar, true);
      setTimeout(function() { window.removeEventListener("click", tragar, true); }, 0);
    }
    function alTecla(ev) { if (ev.key === "Escape" && activo) { quitar(); cancelar(); } }
    function quitar() {
      document.removeEventListener("mousemove", alMover);
      document.removeEventListener("mouseup", alSoltarRaton);
      document.removeEventListener("keydown", alTecla);
    }
    document.addEventListener("mousemove", alMover);
    document.addEventListener("mouseup", alSoltarRaton);
    document.addEventListener("keydown", alTecla);
  });

  // ── Táctil ──
  var temporizador = null, tx0 = 0, ty0 = 0;
  li.addEventListener("touchstart", function(e) {
    if (e.touches.length !== 1 || _hoyArrastre) return;
    if (e.target.closest("button, input, a, textarea, select")) return;
    tx0 = e.touches[0].clientX; ty0 = e.touches[0].clientY;
    clearTimeout(temporizador);
    temporizador = setTimeout(function() {
      temporizador = null;
      if (empezar(ty0) && navigator.vibrate) { try { navigator.vibrate(12); } catch (_) {} }
    }, HOY_PULSACION_MS);
  }, { passive: true });

  li.addEventListener("touchmove", function(e) {
    var t0 = e.touches[0];
    if (!_hoyArrastre || _hoyArrastre.li !== li) {
      // Se mueve antes de tiempo: es scroll o deslizar, no reordenar.
      if (temporizador && (Math.abs(t0.clientX - tx0) > 8 || Math.abs(t0.clientY - ty0) > 8)) {
        clearTimeout(temporizador); temporizador = null;
      }
      return;
    }
    e.preventDefault();
    mover(t0.clientY);
  }, { passive: false });

  li.addEventListener("touchend", function(e) {
    clearTimeout(temporizador); temporizador = null;
    var a = _hoyArrastre;
    if (!a || a.li !== li) return;
    // Sin el clic sintético que vendría después (abriría la hoja dos veces).
    e.preventDefault();
    if (a.movido) { soltar(); return; }
    // Mantener pulsado sin mover: lo de siempre, abrir su hoja.
    cancelar();
    li.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  });

  li.addEventListener("touchcancel", function() {
    clearTimeout(temporizador); temporizador = null;
    if (_hoyArrastre && _hoyArrastre.li === li) cancelar();
  });

  // El scroll automático vuelve a colocar la fila con la misma y.
  li.addEventListener("hoy-reordenar-mover", function(e) { mover(e.detail); });

  // ── Teclado ──
  li.addEventListener("keydown", function(e) {
    if (e.target !== li || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    lista = listaFija || li.parentElement;
    if (!lista || (opciones.puede && !opciones.puede())) return;
    e.preventDefault();
    var ids = filas().map(_idFilaHoy);
    var i = ids.indexOf(_idFilaHoy(li));
    var j = e.key === "ArrowUp" ? i - 1 : i + 1;
    if (i === -1 || j < 0 || j >= ids.length) return;
    ids.splice(i, 1);
    ids.splice(j, 0, _idFilaHoy(li));
    var id = _idFilaHoy(li);
    alSoltar(ids);
    // Tras el repintado, el foco sigue en la misma fila.
    var nueva = taskList.querySelector('[data-hoy-task-id="' + id + '"], [data-habit-id="' + id + '"], .task-item[data-task-id="' + id + '"]');
    if (nueva) nueva.focus();
  });
}

/** Scroll automático cerca de los bordes mientras se arrastra. */
function _autoScroll() {
  var a = _hoyArrastre;
  if (!a) return;
  var sc = a.scroller;
  var esDoc = sc === document.scrollingElement || sc === document.documentElement;
  var arriba = esDoc ? 0 : sc.getBoundingClientRect().top;
  var abajo  = esDoc ? window.innerHeight : sc.getBoundingClientRect().bottom;
  var BORDE = 64, v = 0;
  if (a.y < arriba + BORDE) v = -Math.ceil((arriba + BORDE - a.y) / 6);
  else if (a.y > abajo - BORDE) v = Math.ceil((a.y - (abajo - BORDE)) / 6);
  if (v) {
    var antes = sc.scrollTop;
    sc.scrollTop += v;
    if (sc.scrollTop !== antes) {
      // Mover de nuevo con la misma y: el scroll ha corrido la fila.
      a.li.dispatchEvent(new CustomEvent("hoy-reordenar-mover", { detail: a.y }));
    }
  }
  requestAnimationFrame(_autoScroll);
}

/**
 * Listas e Inbox en el móvil: el mismo gesto que en Hoy (mantener pulsado,
 * la fila se levanta y las demás se apartan), en vez del arrastre nativo del
 * navegador, que sacaba una copia translúcida de la fila y no apartaba nada.
 *
 * Solo entre tareas de la MISMA lista y seguidas: en el Inbox se ven las de
 * todas, pero el orden de cada una vive en su lista, y moverla entre las de
 * otra no se podría guardar. Lo que se guarda: esas tareas, en el orden
 * nuevo, en los huecos que ya ocupaban en su lista (las ocultas no se mueven).
 */
function _reordenableEnLista(li) {
  _reordenableEnHoy(li, null, _guardarOrdenLista, {
    puede: function() { return currentFilter === "all"; },
    filasDe: function(lista) {
      var propia = _listaDeTarea(li.dataset.taskId);
      if (!propia) return [];
      var hermanas = Array.prototype.filter.call(lista.children, function(el) {
        return el.classList.contains("task-item") && el.dataset.taskId;
      });
      // El tramo seguido de filas de su lista alrededor de la suya.
      var i = hermanas.indexOf(li);
      var deSuLista = function(el) { var p = _listaDeTarea(el.dataset.taskId); return p && p.id === propia.id; };
      var a = i, b = i;
      while (a > 0 && deSuLista(hermanas[a - 1])) a--;
      while (b < hermanas.length - 1 && deSuLista(hermanas[b + 1])) b++;
      return i === -1 ? [] : hermanas.slice(a, b + 1);
    },
  });
}

function _guardarOrdenLista(ids) {
  var lista = _listaDeTarea(ids[0]);
  if (!lista) return;
  var porId = {}, puestos = [];
  lista.tasks.forEach(function(tk, i) {
    porId[tk.id] = tk;
    if (ids.indexOf(tk.id) !== -1) puestos.push(i);
  });
  if (puestos.length !== ids.length) return;
  puestos.forEach(function(p, k) { lista.tasks[p] = porId[ids[k]]; });
  // Las filas se reutilizan al repintar: los transform que las dejan donde
  // se ven se quitan justo después de medirlas (ver _limpiarHuecoAlRepintar),
  // y desde ahí cada una se asienta en su sitio nuevo.
  taskList.classList.add("lista-con-hueco");
  saveAndRender();
}

/** Acción masiva del prototipo: fija dueDate=hoy en las tareas dadas. */
function _hoySetDueToday(items) {
  if (!items || items.length === 0) return;
  var today = _localDateISO(new Date());
  items.forEach(function(it) { it.task.dueDate = today; });
  saveProjects();
  renderTasks();
  renderSidebar();
}

/**
 * Quick-add contextual de la vista Hoy: crea en el Inbox. `todayStr` es la
 * fecha que se le pone a la tarea nueva si el texto no traía una propia —
 * con un día elegido en la tira de calendario es ese día, no hoy.
 */
function _hoyQuickAddEl(todayStr, placeholder) {
  // `div`, no `li`: cuelga del bloque de sección, no de un `ul`, y un `li`
  // suelto ahí es HTML inválido (axe lo marca como «serious»).
  var li = document.createElement("div");
  li.className = "hoy-quickadd";
  li.innerHTML =
    '<span class="hoy-quickadd-ico"><i data-lucide="plus"></i></span>' +
    '<input type="text" class="hoy-quickadd-input" maxlength="120" autocomplete="off">' +
    '<button type="button" class="hoy-quickadd-btn" hidden><i data-lucide="plus"></i> ' +
      '<span></span></button>';
  var input = li.querySelector(".hoy-quickadd-input");
  var btn = li.querySelector(".hoy-quickadd-btn");
  input.placeholder = placeholder || t("hoy.quickadd_ph");
  btn.querySelector("span").textContent = t("task.add_btn");
  function submit() {
    var value = input.value.trim();
    if (!value) return;
    var inbox = projects.find(function(p) { return p.id === INBOX_ID; });
    if (!inbox) return;
    // Sin atajos: lo que se escribe aquí es el título y va al día de la
    // sección (hoy, o el elegido en la tira). Escribir «mañana» o «p1» no
    // la mandaba a otro sitio sin querer; para eso está la captura rápida.
    var created = _createTaskInProject(inbox, value, { literal: true, dueDate: todayStr });
    if (!created) return;
    saveProjects();
    _hoyQuickAddRefocus = true;
    renderTasks();
    renderSidebar();
  }
  input.addEventListener("input", function() { btn.hidden = input.value.trim() === ""; });
  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter") { e.preventDefault(); submit(); }
    else if (e.key === "Escape") { input.value = ""; btn.hidden = true; input.blur(); }
  });
  btn.addEventListener("mousedown", function(e) { e.preventDefault(); });
  btn.addEventListener("click", submit);
  li.addEventListener("click", function(e) { if (e.target === li) input.focus(); });
  return li;
}

// ── Hábitos en Hoy (fase 2a) ─────────────────────────────────
// La tubería de datos ya venía hecha (loadHabits/saveHabits/sync); esto
// es lo primero que la usa. `statsBetween` sigue esperando a tener
// historial que enseñar; la racha ya sale en la propia fila.

var _hoyHabitAddRefocus = false;

/** Hábitos que tocan hoy. `isDueOn` ya descarta archivados y futuros. */
function _hoyHabitsDeHoy(todayISO) {
  return habits.filter(function(h) { return isDueOn(h, todayISO); });
}

/** Hábitos que tocan hoy y siguen sin marcar: el aviso de la sidebar y del rail. */
function _habitosPendientesHoy(todayISO) {
  return _hoyHabitsDeHoy(todayISO).filter(function(h) { return !isDoneOn(h, todayISO); }).length;
}

/**
 * Vista "Hábitos": los que tocan hoy arriba, con su alta, y debajo los que
 * no tocan hoy. Reutiliza las secciones, filas y alta de Hoy.
 *
 * Los de otros días se enseñan con la casilla desactivada en vez de
 * esconderlos: la vista es el sitio donde ver TODOS, y es desde aquí
 * donde se editan o se borran. Marcarlos hoy no se permite porque sumaría
 * un día que no tocaba y la racha dejaría de contar lo que promete.
 */
function renderHabitsView() {
  taskList.innerHTML = "";
  taskList.classList.remove("task-list--project", "task-list--grupos");
  taskList.classList.add("task-list--hoy");
  var today = _localDateISO(new Date());

  // Los archivados se quedan fuera: archivar es precisamente sacarlos de la
  // vista, y `isDueOn` ya los descarta de los de hoy.
  var activos = habits.filter(function(h) { return !h.archived; });
  var deHoy   = activos.filter(function(h) { return isDueOn(h, today); });
  var hechos  = deHoy.filter(function(h) { return isDoneOn(h, today); }).length;

  // «2 de 3 para hoy · mejor racha 12 días»: el estado del día y el dato que
  // engancha, en vez del total de hábitos, que ya se ve en la lista.
  var mejorRacha = activos.reduce(function(max, h) {
    return Math.max(max, computeStreak(h, today));
  }, 0);
  var cuenta = deHoy.length
    ? t("habits.today_of").replace("{done}", String(hechos)).replace("{total}", String(deHoy.length))
    : t("habits.none_today");
  if (projectSubtitle) {
    projectSubtitle.innerHTML = escHtml(cuenta) + (mejorRacha > 0
      ? '<span class="subtitle-sep">·</span>' +
        escHtml(_plural(mejorRacha, "habits.best_streak_one", "habits.best_streak_other"))
      : "");
  }
  if (projectSubtitleM) projectSubtitleM.textContent = cuenta;

  // El anillo de la derecha mide el día, no el total: lo que tocaba hoy
  // frente a lo ya marcado, igual que en la solapa Hábitos del móvil.
  _renderHoyHeaderExtra(hechos, deHoy.length, 0);

  var abrirHistorial = activos.length > 0
    ? function() { openHabitsHistory(habits, _localDateISO(new Date()), actividad); }
    : null;
  // Todos los hábitos con la semana en línea (dic-2026): la casilla de hoy
  // marca, las de días pasados apuntan uno olvidado y el nombre abre sus
  // detalles. Sustituye a la lista «Para hoy / Otros días».
  _renderHabitosSemana(today, { lunes: _hoyCalMondayOf(today), historial: abrirHistorial });
}

/**
 * Fila de un hábito. Reaprovecha el CSS de `.today-item` (misma caja,
 * misma casilla) en vez de un juego de clases paralelo.
 *
 * Sin `initSwipeGesture`: ese gesto lee `task.done`/`task.dueDate` y sus
 * dos acciones son "mover a hoy" y borrar, que no significan nada aquí.
 */
function _renderHabitItem(habit, todayISO, noTocaHoy, futuro) {
  var hecho = !noTocaHoy && isDoneOn(habit, todayISO);
  // Se consume al leerlo: la celebración es de este repintado y de ninguno
  // más, o volvería a saltar cada vez que la lista se vuelve a pintar.
  var tocado  = _justToggledId === habit.id;
  var celebra = tocado && _justToggledDone;
  var reabre  = tocado && !_justToggledDone;
  if (tocado) _justToggledId = null;

  var li = document.createElement("li");
  li.className = "today-item today-item--habit" +
    (openDetailHabitId === habit.id ? " detail-open" : "") +
    (hecho ? " today-item--done" : "") +
    (noTocaHoy ? " today-item--notdue" : "") +
    (celebra ? " today-item--celebrate" : "") +
    (reabre ? " today-item--reopen" : "");
  // Identifica la fila para las animaciones de la lista (entrar, salir,
  // cambiar de sitio): sin esto los hábitos se quedaban fuera.
  li.dataset.habitId = habit.id;

  var check = _todayCheckEl(hecho, noTocaHoy ? t("habits.not_due") : futuro ? t("hoy.habit_future") : t("hoy.habit_done_toggle"));
  var cb = check.cb;
  // Un día que no tocaba no se puede marcar: sumaría a la racha algo que
  // `computeStreak` no cuenta, y el historial enseñaría días fantasma. Un
  // día que aún no ha llegado, tampoco.
  cb.disabled = !!noTocaHoy || !!futuro;
  if (futuro) li.classList.add("today-item--notdue");
  cb.addEventListener("click", function(e) { e.stopPropagation(); });
  cb.addEventListener("change", function() {
    setDoneOn(habit, todayISO, cb.checked);
    _registrarHabito(habit, todayISO, cb.checked);
    _justToggledId   = habit.id;
    _justToggledDone = cb.checked;
    saveHabits();
    renderTasks();
    // Los hábitos no cuentan en los contadores de LISTAS (ver el typedef
    // Habit en state/types.js), pero sí en su propio ítem de la sidebar y
    // en el aviso del rail, que se quedarían con la cifra de antes.
    renderSidebar();
  });

  var text = document.createElement("span");
  text.className = "today-text";
  _setRowTitle(text, habit.name);

  li.appendChild(check.wrap);
  li.appendChild(text);

  // La racha se enseña a partir de dos días: con uno no hay nada que
  // sostener todavía, y la píldora saldría en todas las filas el primer
  // día de cada hábito sin decir nada.
  var racha = computeStreak(habit, _localDateISO(new Date()));
  if (racha >= 2) {
    var streakEl = document.createElement("span");
    streakEl.className = "habit-streak";
    streakEl.textContent = String(racha);
    streakEl.title = t("hist.streak");
    li.appendChild(streakEl);
  }

  // Varias veces al día: lo que lleva hoy («3/8»). La casilla marca el día
  // entero de golpe.
  if (timesPerDay(habit) > 1) {
    var veces = document.createElement("span");
    veces.className = "today-date-pill";
    veces.textContent = countOn(habit, todayISO) + "/" + timesPerDay(habit);
    li.appendChild(veces);
  }

  // Cada N días: se dice en la propia fila, o no hay forma de saber por
  // qué un hábito aparece unos días sí y otros no.
  if (habit.schedule === "everyN" && habit.everyNDays > 1) {
    var freq = document.createElement("span");
    freq.className = "today-date-pill";
    freq.textContent = t("hoy.habit_freq_everyn").replace("{n}", String(habit.everyNDays));
    li.appendChild(freq);
  }

  li.addEventListener("click", function(e) {
    if (e.target.closest("button, input")) return;
    // Móvil: la misma hoja desde abajo que las tareas, con los detalles
    // del hábito (ver _abrirHojaHabito).
    // PC: sus detalles en el panel de la derecha, como una tarea.
    if (_esMovil()) _abrirHojaHabito(habit);
    else _abrirDetalleHabito(habit);
  });
  li.addEventListener("contextmenu", function(e) {
    if (!_esMovil() || e.target.closest("button, input")) return;
    e.preventDefault();
    if (_hoyArrastre) return;   // mantener pulsado para reordenar
    _abrirHojaHabito(habit);
  });
  // Alcanzable con el teclado, como las filas de tarea: Tab llega a ella e
  // Intro o Espacio abren sus detalles.
  li.tabIndex = 0;
  li.addEventListener("keydown", function(e) {
    if (e.target !== li) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (_esMovil()) _abrirHojaHabito(habit); else _abrirDetalleHabito(habit); }
  });

  return li;
}

// ── Hábitos: la semana a la vista (móvil, dic-2026) ──
// Maqueta docs/disenos/hormiga/habitos-semana.html. Cada hábito con sus
// siete casillas grandes, una por día de la semana de la tira de arriba
// (que hace de cabecera de las columnas): hecha, en oliva con el tick de
// la app; hoy, con filete; tocaba y no se hizo, pieza de papel; no tocaba,
// tachada; por llegar, solo el contorno.

var HSEM_TICK = '<svg class="hsem-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 12.8c1.1.6 2.4 2 3.6 3.6.6.8 1.1 1.3 1.5 1.1.4-.2 1-1.2 1.8-2.6C13 11.2 16.2 6.9 20.6 4.4"/></svg>';

/** Número de semana ISO (lunes a domingo; la 1 es la del primer jueves). */
function _semanaISO(iso) {
  var d = new Date(iso + "T00:00");
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  var ene4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - ene4) / 864e5 - 3 + ((ene4.getDay() + 6) % 7)) / 7);
}

/** Lunes de la semana que enseña la tira (la del día elegido si está desplegada). */
function _hsemLunes(today) {
  return _hoyCalMondayOf(_hoyCalExpanded ? (_hoySelectedDate || today) : (_hoyCalViewISO || today));
}

/**
 * La semana de hábitos. Móvil: la solapa Hábitos de Hoy, con la semana de
 * la tira. PC: la vista Hábitos, siempre con la semana actual (`opts.lunes`)
 * y el botón del historial en la cabecera (`opts.historial`).
 */
function _renderHabitosSemana(today, opts) {
  opts = opts || {};
  var lunes = opts.lunes || _hsemLunes(today);
  var dias = [];
  for (var i = 0; i < 7; i++) dias.push(_hoyCalAddDays(lunes, i));
  var locale = getLang() === "en" ? "en-GB" : "es-ES";
  var activos = habits.filter(function(h) { return !h.archived; });

  var li = document.createElement("li");
  li.className = "hoy-section hoy-section--habits hoy-section--headless hsem";
  li.dataset.seccion = "habits|semana";

  // «Esta semana · 14–20 dic» y «SEMANA 51».
  var dIni = new Date(dias[0] + "T00:00"), dFin = new Date(dias[6] + "T00:00");
  var rango = dIni.getMonth() === dFin.getMonth()
    ? dIni.getDate() + "–" + dFin.toLocaleDateString(locale, { day: "numeric", month: "short" })
    : dIni.toLocaleDateString(locale, { day: "numeric", month: "short" }) + " – " + dFin.toLocaleDateString(locale, { day: "numeric", month: "short" });
  rango = rango.replace(/\./g, "");
  var estaSemana = lunes === _hoyCalMondayOf(today);
  var nSemana = _semanaISO(lunes);
  var cab = document.createElement("div");
  cab.className = "hsem-cab";
  li.appendChild(cab);
  var totHechos = 0, totTocaban = 0;

  // Las letras de los días, una vez arriba, alineadas con las casillas.
  var letras = t("hsem.days").split(",");
  var diasFila = document.createElement("div");
  diasFila.className = "hsem-dias-fila";
  diasFila.setAttribute("aria-hidden", "true");
  diasFila.innerHTML = '<div class="hsem-dias">' + dias.map(function(iso, i) {
    return '<span' + (iso === today ? ' class="hsem-dia-hoy"' : "") + '>' + escHtml(letras[i] || "") + '</span>';
  }).join("") + '</div>';
  li.appendChild(diasFila);

  var hormiga = document.querySelector(".capture-bar-hormiga");
  var hormigaHTML = hormiga ? hormiga.outerHTML.replace('class="capture-bar-hormiga"', 'class="hsem-hormiga"') : "";

  var lista = document.createElement("div");
  lista.className = "hsem-lista";
  activos.forEach(function(h) {
    var fila = document.createElement("div");
    fila.className = "hsem-habito" + (openDetailHabitId === h.id ? " detail-open" : "");
    fila.dataset.habitId = h.id;

    var tocaban = 0, hechos = 0;
    var casillas = dias.map(function(iso) {
      var toca = isDueOn(h, iso), hecho = isDoneOn(h, iso);
      var futuro = iso > today, esHoy = iso === today;
      var meta = timesPerDay(h), cuenta = countOn(h, iso);
      if (toca && iso <= today) { tocaban++; if (hecho) hechos++; }
      var etiqueta = capitalizeFirst(new Date(iso + "T00:00").toLocaleDateString(locale, { weekday: "long", day: "numeric" }));
      if (hecho) {
        return '<button type="button" class="hsem-c hsem-c--hecho' + (esHoy ? " hsem-c--hoy" : "") + '" data-dia="' + iso + '" aria-pressed="true" aria-label="' + escHtml(etiqueta + " · " + t("hsem.done")) + '">' + HSEM_TICK + '</button>';
      }
      if (futuro) return '<span class="hsem-c ' + (toca ? "hsem-c--futuro" : "hsem-c--libre") + '" title="' + escHtml(t(toca ? "hoy.habit_future" : "habits.not_due")) + '"></span>';
      // A medias (varias veces al día): se llena desde abajo, con la cuenta.
      if (meta > 1 && cuenta > 0) {
        return '<button type="button" class="hsem-c hsem-c--parcial' + (esHoy ? " hsem-c--hoy" : "") + '" data-dia="' + iso + '" style="--p:' + Math.round(cuenta / meta * 100) + '%"' +
          ' aria-label="' + escHtml(etiqueta + " · " + t("hsem.count_of").replace("{n}", String(cuenta)).replace("{total}", String(meta))) + '">' +
          '<span class="hsem-cant">' + cuenta + '</span></button>';
      }
      if (!toca) return '<span class="hsem-c hsem-c--libre" title="' + escHtml(t("habits.not_due")) + '"></span>';
      return '<button type="button" class="hsem-c hsem-c--falta' + (esHoy ? " hsem-c--hoy" : "") + '" data-dia="' + iso + '" aria-pressed="false" aria-label="' + escHtml(etiqueta + " · " + t("hsem.not_done")) + '"></button>';
    }).join("");

    var subs = [];
    if (h.schedule === "everyN" && h.everyNDays > 1) subs.push(etiquetaFrecuencia(h.everyNDays));
    if (timesPerDay(h) > 1) subs.push(t("hsem.per_day").replace("{n}", String(timesPerDay(h))));
    var sub = subs.join(" · ");
    var racha = computeStreak(h, today);
    totHechos += hechos; totTocaban += tocaban;
    // Móvil: icono y nombre arriba, casillas debajo. PC: todo en una fila
    // (ver «HÁBITOS: LA SEMANA» en style.css).
    fila.innerHTML =
      '<span class="hsem-av" aria-hidden="true"><i data-lucide="' + _iconoHabito(h) + '"></i></span>' +
      '<div class="hsem-h-cab">' +
        '<button type="button" class="hsem-nom"><span class="hsem-nom-tx">' + escHtml(h.name) + '</span>' + (sub ? '<small>' + escHtml(sub) + '</small>' : "") + '</button>' +
        (racha >= 2 ? '<span class="hsem-racha" title="' + escHtml(t("hist.streak")) + '">' + hormigaHTML + racha + '</span>' : "") +
      '</div>' +
      '<div class="hsem-grid">' + casillas + '</div>' +
      '<span class="hsem-cuenta"><b>' + hechos + '</b>/' + tocaban + '</span>';

    // Móvil: la hoja desde abajo. PC: los detalles en el panel de la derecha.
    fila.querySelector(".hsem-nom").addEventListener("click", function() {
      if (_esMovil()) _abrirHojaHabito(h); else _abrirDetalleHabito(h);
    });
    fila.querySelectorAll("[data-dia]").forEach(function(b) {
      var iso = b.dataset.dia;
      // Con una vez al día, tocar marca o desmarca. Con varias, cada toque
      // suma una (hasta la meta) y mantener pulsado quita una.
      b.addEventListener("click", function() {
        if (Date.now() < _hsemSinClick) return;
        if (timesPerDay(h) > 1) _hsemCambiar(h, iso, 1);
        else _hsemCambiar(h, iso, isDoneOn(h, iso) ? -1 : 1);
      });
      var timer = null, x0 = 0, y0 = 0;
      b.addEventListener("touchstart", function(e) {
        var p = e.touches[0]; x0 = p.clientX; y0 = p.clientY;
        clearTimeout(timer);
        timer = setTimeout(function() {
          timer = null;
          _hsemSinClick = Date.now() + 700;
          if (navigator.vibrate) navigator.vibrate(12);
          _hsemCambiar(h, iso, -1);
        }, 480);
      }, { passive: true });
      b.addEventListener("touchmove", function(e) {
        var p = e.touches[0];
        if (Math.abs(p.clientX - x0) > 8 || Math.abs(p.clientY - y0) > 8) { clearTimeout(timer); timer = null; }
      }, { passive: true });
      ["touchend", "touchcancel"].forEach(function(ev) { b.addEventListener(ev, function() { clearTimeout(timer); timer = null; }); });
      // Con ratón, el botón derecho quita una. Con el dedo ya lo hace el
      // temporizador (Android además lanza contextmenu: no se repite).
      b.addEventListener("contextmenu", function(e) {
        e.preventDefault();
        if (Date.now() < _hsemSinClick) return;
        _hsemCambiar(h, iso, -1);
      });
    });
    lista.appendChild(fila);
  });
  li.appendChild(lista);

  // «Esta semana · 21–27 dic» y, a la derecha, «4 de 7 hechos».
  cab.innerHTML = '<h3>' + escHtml(estaSemana ? t("hsem.this_week") : t("hsem.week")) +
    ' <span>' + escHtml(rango) + '</span></h3>' +
    '<span class="hsem-total">' + t("hsem.total").replace("{n}", "<b>" + totHechos + "</b>").replace("{total}", String(totTocaban)) + '</span>';
  if (opts.historial) {
    var hist = document.createElement("button");
    hist.type = "button";
    hist.className = "hoy-section-action hsem-historial";
    hist.innerHTML = '<i data-lucide="arrow-right"></i> <span class="hoy-section-action-label">' + escHtml(t("hist.open")) + '</span>';
    hist.addEventListener("click", opts.historial);
    cab.appendChild(hist);
  }

  var anadir = document.createElement("button");
  anadir.type = "button";
  anadir.className = "hsem-anadir";
  anadir.innerHTML = '<span class="hsem-av hsem-av--mas"><i data-lucide="plus"></i></span><span>' + escHtml(t("hoy.habit_name_ph")) + '</span>';
  anadir.addEventListener("click", _abrirCapturaHabito);
  li.appendChild(anadir);

  var nota = document.createElement("button");
  nota.type = "button";
  nota.className = "hsem-nota";
  nota.innerHTML = '<i data-lucide="notebook-pen"></i><span>' + escHtml(t("hsem.note")) + '</span>';
  nota.addEventListener("click", function() { _abrirNotaSemana(lunes, nSemana, rango); });
  li.appendChild(nota);

  taskList.appendChild(li);
  if (window.lucide) lucide.createIcons();
}

/**
 * Icono de un hábito: el suyo si lo tiene (campo `icon`, nombre de Lucide)
 * y, si no, uno que cuadre con el nombre; si nada cuadra, un brote.
 * Solo nombres registrados en setup-lucide.js.
 */
var HABITO_ICONOS = [
  [/agua|beber|water|drink/i, "droplet"],
  [/le[eé]r|libro|p[aá]ginas|read|book/i, "book-open"],
  [/correo|e-?mail|mail|inbox/i, "mail"],
  [/carpeta|archivo|ordenar|folder|files|tidy/i, "folder"],
  [/gimnasio|gym|pesas|entrenar|workout|flexiones/i, "dumbbell"],
  [/andar|caminar|pasear|pasos|walk|steps/i, "footprints"],
  [/bici|bike|cycl/i, "bike"],
  [/meditar|respirar|medita|mindful|breath/i, "brain"],
  [/pastilla|medicaci|vitamina|pill|medic/i, "pill"],
  [/caf[eé]|t[eé]\b|coffee|tea\b/i, "coffee"],
  [/fruta|verdura|manzana|fruit|veg/i, "apple"],
  [/comer|cenar|desayun|almorz|pan\b|cocinar|eat|cook|breakfast|lunch|dinner/i, "utensils"],
  [/dormir|acostar|siesta|sleep|bed/i, "bed"],
  [/escribir|diario|journal|write/i, "pencil-line"],
  [/guitarra|piano|m[uú]sica|cantar|music|guitar|sing/i, "music"],
  [/ingl[eé]s|idioma|franc[eé]s|alem[aá]n|english|language|spanish/i, "languages"],
  [/ahorr|gasto|dinero|save|money|budget/i, "wallet"],
];
function _iconoHabito(h) {
  if (h.icon && (h.icon === "sprout" || HABITO_ICONOS.some(function(x) { return x[1] === h.icon; }))) return h.icon;
  for (var i = 0; i < HABITO_ICONOS.length; i++) if (HABITO_ICONOS[i][0].test(h.name || "")) return HABITO_ICONOS[i][1];
  return "sprout";
}

var _hsemSinClick = 0;   // tras mantener pulsado, el clic que llega detrás no suma

/** Suma o quita una vez a un día de la cuadrícula y repinta. */
function _hsemCambiar(h, iso, delta) {
  var antes = isDoneOn(h, iso), cuenta = countOn(h, iso);
  if (delta > 0 && antes) {
    // Ya está completo: un latido y nada más (para quitar, mantener pulsado).
    var c = taskList.querySelector('.hsem-habito[data-habit-id="' + h.id + '"] [data-dia="' + iso + '"]');
    if (c && !_sinAnimarFilas()) c.animate([{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 220 });
    return;
  }
  if (delta < 0 && cuenta === 0) return;
  addCountOn(h, iso, delta);
  var despues = isDoneOn(h, iso);
  if (antes !== despues) _registrarHabito(h, iso, despues);
  saveHabits();
  renderTasks();
  renderSidebar();
  if (delta > 0) {
    var nueva = taskList.querySelector('.hsem-habito[data-habit-id="' + h.id + '"] [data-dia="' + iso + '"]');
    if (nueva && !_sinAnimarFilas()) nueva.classList.add("hsem-c--pop");
  }
}

/** «Añadir un hábito…»: la captura rápida con los atajos de hábito. */
function _abrirCapturaHabito() {
  showHabitCapture({
    onCreate: function(d) {
      habits.push(sanitizeHabit({
        name: d.name,
        schedule: d.everyNDays > 1 ? "everyN" : "daily",
        everyNDays: d.everyNDays > 1 ? d.everyNDays : null,
        timesPerDay: d.veces > 1 ? d.veces : null,
      }));
      saveHabits();
      renderTasks();
      renderSidebar();
    },
  });
}

/** «¿Qué tal tu semana?»: la nota de esa semana; si no existe, se crea. */
function _abrirNotaSemana(lunes, nSemana, rango) {
  var titulo = t("hsem.note_title").replace("{n}", String(nSemana)).replace("{r}", rango) + " · " + lunes.slice(0, 4);
  var nota = notas.find(function(n) { return !n.deleted && n.title === titulo; });
  var ctx = _notasCtx();
  if (!nota) nota = ctx.guardar(ctx.notaNueva(), { title: titulo });
  abrirNota(nota, ctx);
}

/** Alta rápida de hábito. Espejo de `_hoyQuickAddEl`, ver la nota del maxlength. */
function _hoyHabitAddEl() {
  var wrap = document.createElement("div");
  // Reutiliza el aspecto del quick-add de tareas; el modificador --habit
  // es el que permite refocalizar el correcto tras repintar (ver abajo).
  wrap.className = "hoy-quickadd hoy-quickadd--habit";
  wrap.innerHTML =
    '<span class="hoy-quickadd-ico"><i data-lucide="plus"></i></span>' +
    // 60, no 120: `sanitizeHabit` recorta el nombre a 60 y lo que sobre se
    // perdería en silencio al recargar.
    '<input type="text" class="hoy-quickadd-input" maxlength="60" autocomplete="off">' +
    '<button type="button" class="hoy-quickadd-btn" hidden><i data-lucide="plus"></i> <span></span></button>';
  var input = wrap.querySelector(".hoy-quickadd-input");
  var btn = wrap.querySelector(".hoy-quickadd-btn");
  input.placeholder = t("hoy.habit_name_ph");
  btn.querySelector("span").textContent = t("task.add_btn");

  function submit() {
    // Primera letra en mayúscula, como los títulos de tarea y las listas.
    var value = capitalizeFirst(input.value.trim());
    if (!value) return;
    // Por sanitizeHabit y no a mano: es quien pone id, createdAt, log y
    // el resto de campos con sus reglas, sin duplicarlas aquí.
    habits.push(sanitizeHabit({ name: value }));
    saveHabits();
    _hoyHabitAddRefocus = true;
    renderTasks();
    renderSidebar();
  }

  input.addEventListener("input", function() { btn.hidden = input.value.trim() === ""; });
  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter") { e.preventDefault(); submit(); }
    else if (e.key === "Escape") { input.value = ""; btn.hidden = true; input.blur(); }
  });
  btn.addEventListener("mousedown", function(e) { e.preventDefault(); });
  btn.addEventListener("click", submit);
  wrap.addEventListener("click", function(e) { if (e.target === wrap) input.focus(); });
  return wrap;
}

/** Stats "N de M hechas · X vencidas" + anillo de progreso en la cabecera. */
/**
 * Cabecera de Hoy con la fecha grande (maqueta «hormiga»): el número del
 * día y, a su lado, «● Hoy», el día de la semana y «de diciembre · N sin
 * hacer». Sin el progreso de la hormiga: el anillo de la derecha se queda.
 * El mes y lo que queda van en spans separados porque en el móvil cada uno
 * va en su línea (no cabe en una junto al anillo).
 * En el móvil, en lugar del mes, va el resumen «2/6 hechas · 2 vencidas»
 * (maqueta movil.html), que sustituye al anillo: los dos se pintan y el
 * CSS enseña el que toca.
 * @param {number} quedan Tareas de hoy sin hacer.
 * @param {number} hechas Tareas de hoy hechas.
 * @param {number} total Tareas de hoy.
 * @param {number} vencidas Tareas vencidas sin hacer.
 */
function _pintarHoyFecha(quedan, hechas, total, vencidas) {
  var host = document.getElementById("hoy-fecha");
  if (!host) return;
  var en = getLang() === "en";
  var locale = en ? "en-GB" : "es-ES";
  var d = new Date();
  var mes = d.toLocaleDateString(locale, { month: "long" });
  host.querySelector(".hoy-fecha-dia").textContent = String(d.getDate());
  // «Hoy» y, solo en el móvil (CSS), «, martes 22»: allí no está el número
  // grande, que repetía el día de la tira (dic-2026).
  host.querySelector(".hoy-fecha-eyebrow").innerHTML = escHtml(t("view.today_title")) +
    '<span class="hoy-fecha-eb-dia">' + escHtml(", " + d.toLocaleDateString(locale, { weekday: "long", day: "numeric" })) + "</span>";
  host.querySelector(".hoy-fecha-dsem").textContent = d.toLocaleDateString(locale, { weekday: "long" });
  var saludo = host.querySelector(".hoy-fecha-saludo");
  if (!saludo) {
    saludo = document.createElement("span");
    saludo.className = "hoy-fecha-saludo";
    host.querySelector(".hoy-fecha-dsem").after(saludo);
    // En el móvil, tocar la fecha despliega el mes (la fila del mes ya no
    // está a la vista; ver _renderHoyCalStrip).
    host.addEventListener("click", function() {
      if (!_esMovil()) return;
      var tg = document.querySelector("#hoy-cal-strip [data-cal-toggle]");
      if (tg) tg.click();
    });
  }
  saludo.textContent = _saludoHoy(d);
  host.querySelector(".hoy-fecha-mes").innerHTML =
    '<span class="hoy-fecha-mesnombre">' + escHtml(en ? mes : "de " + mes) + "</span>" +
    '<span class="subtitle-sep">·</span>' +
    (quedan > 0
      ? '<span class="hoy-fecha-quedan">' + escHtml(t("header.left").replace("{n}", String(quedan))) + "</span>"
      : '<span class="hoy-fecha-quedan subtitle-hecho">' + escHtml(t("header.all_done")) + "</span>");
  var resumen = host.querySelector(".hoy-fecha-resumen");
  if (!resumen) {
    resumen = document.createElement("span");
    resumen.className = "hoy-fecha-resumen";
    host.querySelector(".hoy-fecha-txt").appendChild(resumen);
  }
  // Un día sin tareas no enseña «0/0 hechas»: solo las vencidas, si hay.
  var partes = [];
  if (total > 0) partes.push(escHtml(t("hoy.done_slash")).replace("{done}/{total}", "<b>" + hechas + "/" + total + "</b>"));
  if (vencidas > 0) partes.push('<span class="subtitle-vencidas">' + vencidas + " " +
    escHtml(vencidas === 1 ? t("hoy.overdue_one") : t("hoy.overdue_other")) + "</span>");
  resumen.innerHTML = partes.join('<span class="subtitle-sep">·</span>');
}

var _nombreCuenta = "";

/** «Buenos días, Ana»: según la hora, con el nombre del perfil o de la cuenta. */
function _saludoHoy(d) {
  var h = d.getHours();
  var s = t(h >= 6 && h < 14 ? "hoy.hello_morning" : h >= 14 && h < 21 ? "hoy.hello_afternoon" : "hoy.hello_night");
  var nombre = (userProfile.name && userProfile.name.trim()) || _nombreCuenta;
  return nombre ? t("hoy.hello_name").replace("{saludo}", s).replace("{nombre}", nombre) : s;
}

function _renderHoyHeaderExtra(done, total, overdueN) {
  var host = document.querySelector(".tasks-header .header-actions");
  if (!host) return;
  var el = document.getElementById("hoy-header-extra");
  // Sin tareas no hay progreso que enseñar: un «0 de 0 hechas 0%» en una
  // lista recién creada es ruido. El subtítulo ya dice que está vacía.
  if (!total) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement("div");
    el.id = "hoy-header-extra";
    el.className = "hoy-header-extra";
    host.insertBefore(el, host.firstChild);
  }
  var pct = total > 0 ? Math.round((done / total) * 100) : 0;
  // Anillo de 44 con r=18 (handoff móvil v1). A 42/17 el «100%» centrado
  // llegaba a rozar el trazo; dos píxeles más de diámetro le dan sitio sin
  // engordar el stroke. En móvil sube a 50 (r=21, mismo hueco de 1,75px
  // entre el borde del trazo y la caja); el tamaño va aquí y no solo en
  // CSS porque el SVG se dibuja con estas medidas. El ancho/alto de
  // .hoy-ring acompaña en style.css.
  var SZ = 44, R = 18, STROKE = 4.5;
  if (window.matchMedia("(max-width: 768px)").matches) { SZ = 50; R = 21; }
  var C = 2 * Math.PI * R;
  // Mismo anillo segmentado que las listas del sidebar: un arco por tarea
  // de hoy en vez de un único arco proporcional.
  var dash = _segmentedRingDash(total, done, C, STROKE);
  // El punto va en su propio span: en móvil las vencidas caen a una segunda
  // línea —como pide la ficha— y ahí el separador sobra.
  var overdueTxt = overdueN > 0
    ? '<p class="hoy-stats-overdue">' + overdueN + " " +
      (overdueN === 1 ? t("hoy.overdue_one") : t("hoy.overdue_other")) + "</p>"
    : "";
  // La cuenta va en su propio span y no suelta dentro de .hoy-stats: en
  // móvil se oculta (las pestañas Tareas/Hábitos ya la dicen) y las
  // vencidas, que no están en ninguna otra parte, tienen que quedarse.
  // «N de M hechas» va por piezas porque en PC se lee «N/M» en grande con
  // «hechas · 2 vencidas» debajo (ver escritorio-cajas.css); en móvil las
  // piezas seguidas dan la frase entera.
  var piezas = t("hoy.done_of").split(/\{done\}|\{total\}/);
  var statsHtml =
    '<span class="hoy-stats-done"><strong>' + done + "</strong>" +
    '<span class="hoy-stats-de">' + piezas[1] + "</span>" +
    '<span class="hoy-stats-total">' + total + "</span>" +
    '<span class="hoy-stats-pie">' + piezas[2] + "</span></span>" +
    overdueTxt;

  // El primer render construye el SVG; a partir de ahí se parchea en vez
  // de rehacer el innerHTML entero, para no perder el foco/tooltip del
  // anillo en cada actualización de stats.
  var bar = el.querySelector(".hoy-ring-bar");
  if (bar) {
    // La cabecera se repinta dos o tres veces por acción: solo se toca lo que
    // ha cambiado de verdad, o cada repintado cortaría a medias el dibujo del
    // anillo y la cuenta del porcentaje.
    var mismo = el.dataset.done === String(done) && el.dataset.total === String(total);
    if (el.dataset.stats !== statsHtml) {
      el.querySelector(".hoy-stats").innerHTML = statsHtml;
      el.dataset.stats = statsHtml;
    }
    if (mismo) return;
    _terminarProgresoHoy(el);
    var previo = { done: Number(el.dataset.done), total: Number(el.dataset.total), pct: Number(el.dataset.pct) };
    el.dataset.done = done;
    el.dataset.total = total;
    el.dataset.pct = pct;
    el.querySelector(".hoy-ring-pct").textContent = pct + "%";
    el.querySelector(".hoy-ring-track").setAttribute("stroke-dasharray", dash.track);
    bar.setAttribute("stroke-dasharray", dash.fill);
    _animarProgresoHoy(el, previo, done, total, pct, C, STROKE);
    return;
  }
  el.dataset.done = done;
  el.dataset.total = total;
  el.dataset.pct = pct;
  el.dataset.stats = statsHtml;

  el.innerHTML =
    '<span class="hoy-stats">' + statsHtml + "</span>" +
    '<span class="hoy-ring" title="' + t("hoy.ring_title") + '">' +
      '<svg width="' + SZ + '" height="' + SZ + '" viewBox="0 0 ' + SZ + ' ' + SZ + '" aria-hidden="true">' +
        '<circle cx="' + SZ / 2 + '" cy="' + SZ / 2 + '" r="' + R + '" fill="none" class="hoy-ring-track" stroke-width="' + STROKE + '" stroke-linecap="round" ' +
          'stroke-dasharray="' + dash.track + '"></circle>' +
        '<circle cx="' + SZ / 2 + '" cy="' + SZ / 2 + '" r="' + R + '" fill="none" class="hoy-ring-bar" stroke-width="' + STROKE + '" stroke-linecap="round" ' +
          'stroke-dasharray="' + dash.fill + '"></circle>' +
      "</svg>" +
      '<span class="hoy-ring-pct">' + pct + "%</span>" +
    "</span>";
}

/**
 * Progreso de Hoy al completar o desmarcar una tarea:
 *  · el tramo que cambia se dibuja (o se recoge) en el anillo, como en las
 *    listas de la barra lateral;
 *  · el porcentaje cuenta hasta el valor nuevo en vez de saltar;
 *  · la cifra de «N de M hechas» gira, como los contadores de la barra;
 *  · al llegar al 100 %, el anillo late una vez con un brillo suave y
 *    «Todo hecho» entra en el subtítulo.
 * Solo con un paso de ±1 y el mismo total: si cambia el número de tareas
 * el anillo se redibuja entero y no hay un tramo concreto que animar.
 */
var PROGRESO_MS = 340;

function _animarProgresoHoy(el, previo, done, total, pct, C, STROKE) {
  if (_sinAnimarFilas() || !previo.total) return;
  var mismoTotal = previo.total === total;

  // Tramo del anillo
  var bar = el.querySelector(".hoy-ring-bar");
  var svg = el.querySelector(".hoy-ring svg");
  if (mismoTotal && Math.abs(done - previo.done) === 1 && bar && svg) {
    var sube = done > previo.done;
    var indice = Math.min(done, previo.done);
    var slot = C / total;
    var seg = parseFloat(_segmentedRingDash(total, 1, C, STROKE).fill.split(" ")[0]);
    bar.setAttribute("stroke-dasharray", _segmentedRingDash(total, indice, C, STROKE).fill);
    var trazo = bar.cloneNode(false);
    trazo.classList.add("hoy-ring-trazo");
    trazo.setAttribute("stroke-dashoffset", (-(indice * slot)).toFixed(2));
    svg.appendChild(trazo);
    var lleno = seg.toFixed(2) + " " + C.toFixed(2);
    var vacio = "0 " + C.toFixed(2);
    var anim = trazo.animate([
      { strokeDasharray: sube ? vacio : lleno, opacity: sube ? 0 : 1 },
      { opacity: 1, offset: 0.2 },
      { strokeDasharray: sube ? lleno : vacio, opacity: sube ? 1 : 0 },
    ], { duration: PROGRESO_MS, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)", fill: "forwards" });
    el._anilloAnim = anim;
    anim.onfinish = function() {
      bar.setAttribute("stroke-dasharray", _segmentedRingDash(total, done, C, STROKE).fill);
      trazo.remove();
      if (el._anilloAnim === anim) el._anilloAnim = null;
    };
  }

  // Porcentaje que cuenta
  var pctEl = el.querySelector(".hoy-ring-pct");
  if (pctEl && previo.pct !== pct && !isNaN(previo.pct)) {
    var desde = previo.pct;
    var t0 = performance.now();
    var paso = function() {
      // performance.now() y no la marca del fotograma que pasa rAF: esa marca
      // es la del inicio del fotograma y puede ir por detrás de t0, con lo que
      // k salía negativo y el primer fotograma pintaba un porcentaje absurdo
      // (en un navegador con la línea de tiempo alterada, «-1181470%»).
      var k = Math.max(0, Math.min(1, (performance.now() - t0) / PROGRESO_MS));
      var suave = 1 - Math.pow(1 - k, 3);
      pctEl.textContent = Math.round(desde + (pct - desde) * suave) + "%";
      el._pctRaf = k < 1 ? requestAnimationFrame(paso) : null;
    };
    el._pctRaf = requestAnimationFrame(paso);
    el._pctFinal = pct;
  }

  // Cifra de «N de M hechas»
  var cifra = el.querySelector(".hoy-stats strong");
  if (cifra && previo.done !== done) {
    cifra.animate([
      { transform: "translateY(" + (done > previo.done ? "-60%" : "60%") + ")", opacity: 0 },
      { transform: "translateY(0)", opacity: 1 },
    ], { duration: 280, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" });
  }

  // Al 100 %: latido con brillo y «Todo hecho» entrando
  if (done === total && previo.done < previo.total) {
    var anillo = el.querySelector(".hoy-ring");
    if (anillo) {
      anillo.animate([
        { scale: "1", filter: "drop-shadow(0 0 0 transparent)" },
        { scale: "1.12", filter: "drop-shadow(0 0 7px color-mix(in srgb, var(--c-primary-500) 70%, transparent))", offset: 0.4 },
        { scale: "1", filter: "drop-shadow(0 0 0 transparent)" },
      ], { duration: 620, delay: PROGRESO_MS - 80, easing: "ease-out" });
    }
    requestAnimationFrame(function() {
      document.querySelectorAll("#project-subtitle .subtitle-hecho, #project-subtitle-mobile .subtitle-hecho").forEach(function(h) {
        h.animate([
          { opacity: 0, translate: "0 4px" },
          { opacity: 1, translate: "0 0" },
        ], { duration: 320, delay: PROGRESO_MS - 80, easing: FILA_CURVA, fill: "backwards" });
      });
    });
  }
}

/** Da por acabadas las animaciones de progreso en curso (llega otro cambio). */
function _terminarProgresoHoy(el) {
  if (el._anilloAnim) el._anilloAnim.finish();
  if (el._pctRaf) {
    cancelAnimationFrame(el._pctRaf);
    el._pctRaf = null;
  }
}

function _removeHoyHeaderExtra() {
  var el = document.getElementById("hoy-header-extra");
  if (el) el.remove();
}


/**
 * Casilla de Hoy y de hábitos: el input más el MISMO tick SVG que las
 * filas de lista sacan de la plantilla de index.html.
 *
 * El tick era aquí una máscara CSS sobre un ::after, y una máscara no se
 * puede recorrer con stroke-dashoffset: aparecía de golpe mientras en las
 * listas se dibujaba, y encima a otro tamaño. Con el SVG en el DOM las
 * tres vistas comparten tick, medida y trazo, y basta el CSS de
 * `.task-check` para todas.
 *
 * @param {boolean} checked
 * @param {string} ariaLabel
 * @returns {{wrap: HTMLElement, cb: HTMLInputElement}}
 */
/**
 * Etiqueta de la casilla de completar. Dice lo que hará al pulsarla, no el
 * estado: "Marcar como hecha" o, si ya lo está, "Reabrir tarea". Estaba
 * escrita a mano en español en la plantilla, el detalle y Hoy, y se oía
 * igual con la app en inglés.
 */
function _toggleLabel(done) {
  return done ? t("hoy.reopen") : t("task.toggle_done");
}

/**
 * Anillo de subtareas en la casilla de completar, como la maqueta «hormiga»:
 * 10 puntos alrededor de la casilla (que conserva su círculo), rellenos en
 * el acento según la parte de subtareas hechas (2 de 5 → 4 puntos). Al ser
 * proporcional vale para cualquier número de subtareas. Sin subtareas o ya
 * hecha, se quita. Al marcar o desmarcar una, los puntos que cambian laten.
 * El SVG va encima del input sin tocar su tamaño ni su zona táctil.
 */
var ANILLO_PUNTOS = 10;
function _pintarAnilloSubtareas(wrap, task) {
  if (!wrap) return;
  var subs = task.subtasks || [];
  var anillo = wrap.querySelector(".task-subring");
  if (!subs.length || task.done) {
    if (anillo) anillo.remove();
    wrap.classList.remove("con-subtareas");
    delete wrap.dataset.subtareas;
    return;
  }
  var total = subs.length;
  var hechas = subs.filter(function(s) { return s.done; }).length;
  var llenos = Math.round(ANILLO_PUNTOS * hechas / total);
  // Con alguna hecha, al menos un punto: si no, 1 de 12 no se vería.
  if (hechas > 0 && llenos === 0) llenos = 1;
  var antes = wrap.dataset.subtareas ? Number(wrap.dataset.subtareas.split("/")[2]) : null;

  if (!anillo) {
    var NS = "http://www.w3.org/2000/svg";
    anillo = document.createElementNS(NS, "svg");
    anillo.setAttribute("class", "task-subring");
    anillo.setAttribute("viewBox", "0 0 38 38");
    anillo.setAttribute("aria-hidden", "true");
    anillo.setAttribute("focusable", "false");
    for (var i = 0; i < ANILLO_PUNTOS; i++) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / ANILLO_PUNTOS;
      var c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", (19 + 16.5 * Math.cos(a)).toFixed(2));
      c.setAttribute("cy", (19 + 16.5 * Math.sin(a)).toFixed(2));
      c.setAttribute("r", "1.5");
      anillo.appendChild(c);
    }
    wrap.insertBefore(anillo, wrap.querySelector(".task-check"));
  }
  Array.prototype.forEach.call(anillo.children, function(c, i) {
    c.setAttribute("class", i < llenos ? "task-subring-lleno" : "task-subring-vacio");
  });
  wrap.classList.add("con-subtareas");
  wrap.dataset.subtareas = hechas + "/" + total + "/" + llenos;

  // Latido de los puntos que cambian (no al pintar por primera vez).
  if (antes === null || antes === llenos) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (var k = Math.min(antes, llenos); k < Math.max(antes, llenos); k++) {
    var punto = anillo.children[k];
    if (!punto || !punto.animate) continue;
    punto.style.transformOrigin = punto.getAttribute("cx") + "px " + punto.getAttribute("cy") + "px";
    punto.animate([{ transform: "scale(1)" }, { transform: "scale(1.9)" }, { transform: "scale(1)" }],
      { duration: 320, easing: "cubic-bezier(0.34, 1.4, 0.64, 1)" });
  }
}

function _todayCheckEl(checked, ariaLabel) {
  var wrap = document.createElement("span");
  wrap.className = "task-toggle-wrap";

  var cb = document.createElement("input");
  cb.type = "checkbox";
  cb.className = "today-check";
  cb.checked = checked;
  cb.setAttribute("aria-label", ariaLabel);

  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "task-check");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  var path = document.createElementNS(NS, "path");
  path.setAttribute("d", "M4.2 12.8c1.1.6 2.4 2 3.6 3.6.6.8 1.1 1.3 1.5 1.1.4-.2 1-1.2 1.8-2.6C13 11.2 16.2 6.9 20.6 4.4");
  path.setAttribute("pathLength", "21");
  svg.appendChild(path);

  wrap.appendChild(cb);
  wrap.appendChild(svg);
  return { wrap: wrap, cb: cb };
}

function renderTodayItem(task, project, todayStr, tone) {
  // Cuando la tarea NO tiene fecha (caso smart list "Sin fecha" o sección
  // "sugeridas"), el badge de fecha se omite y no marcamos overdue.
  var hasDate   = !!task.dueDate;
  var due       = hasDate ? new Date(task.dueDate + "T00:00:00") : null;
  var diff      = hasDate ? Math.floor((due - new Date(todayStr + "T00:00:00")) / 86400000) : 0;
  // Como el resto de la app: relativo solo para ayer/hoy/mañana, el resto
  // (incluidas las vencidas) muestra "vie 20 jul", no "hace Nd".
  var dateLabel = !hasDate ? ""
    : diff === 0 ? t("date.today")
    : diff === 1 ? t("date.tomorrow")
    : diff === -1 ? t("date.yesterday")
    : formatDueWeekday(task.dueDate);
  var overdue = hasDate && diff < 0;
  var done = !!task.done;
  // Se consume al leerlo: la animación es de este repintado y de ninguno
  // más, o volvería a saltar cada vez que la lista se vuelve a pintar.
  var tocado  = _justToggledId === task.id;
  var celebra = tocado && _justToggledDone;
  var reabre  = tocado && !_justToggledDone;
  if (tocado) _justToggledId = null;

  var li = document.createElement("li");
  li.className = "today-item" +
    (tone ? " today-item--" + tone : "") +
    (done ? " today-item--done" : "") +
    (celebra ? " today-item--celebrate" : "") +
    (reabre ? " today-item--reopen" : "") +
    (overdue ? " today-overdue" : "") +
    // Misma marca que .task-item en Inbox/listas: sin esto, abrir el
    // panel de detalle de una tarea desde Hoy no resaltaba su fila.
    (openDetailTaskId === task.id ? " detail-open" : "");
  // Color del proyecto → el check de completar usa este acento.
  li.style.setProperty("--task-accent", _projectColor(project));

  // Para refrescar su anillo de subtareas sin repintar Hoy. No es
  // data-task-id a propósito: el render de listas reutiliza los nodos que lo
  // llevan y una fila de Hoy no es una de las suyas.
  li.dataset.hoyTaskId = task.id;

  // Checkbox para marcar hecha / reabrir
  var check = _todayCheckEl(done, _toggleLabel(done));
  _pintarAnilloSubtareas(check.wrap, task);
  var cb = check.cb;
  cb.addEventListener("click", function(e) { e.stopPropagation(); });
  cb.addEventListener("change", function() {
    if (!cb.checked) {
      // Reabrir una tarea hecha hoy (visible en la sección "Para hoy")
      task.done = false;
      _justToggledId   = task.id;
      _justToggledDone = false;
      _logCompletado(task, false);
      saveProjects();
      renderTasks();
      renderSidebar();
      return;
    }
    // Las recurrentes se quedan marcadas y con su fecha: adelantarla aquí
    // las hacía desaparecer de Hoy nada más completarlas. Reaparecen
    // pendientes cuando llega su vuelta (`_reactivarRecurrentes`).
    task.done = true;
    _justToggledId   = task.id;
    _justToggledDone = true;
    _logCompletado(task, true);
    saveProjects();
    renderTasks();
    renderSidebar();
    if (task.recurDays) _showRecurToast(task.recurDays, _proximaRecurrencia(task));
  });

  var text = document.createElement("span");
  text.className = "today-text";
  _setRowTitle(text, task.text);
  _pintarIndicadorEnlaces(text, task);

  li.appendChild(check.wrap);
  li.appendChild(text);

  // Chips y acciones en un contenedor: en escritorio es display:contents
  // (misma fila) y en móvil salta a una segunda línea con sangría.
  var meta = document.createElement("span");
  meta.className = "today-meta";
  li.appendChild(meta);

  if (task.priority && taskPrefs.showPriority !== false) {
    var pEl = document.createElement("span");
    // Mismo chip que la fila del task-list — comparten clase, no una copia.
    // Ya no hay niveles: la bandera roja es la única marca de "importante".
    pEl.className = "priority-badge";
    labelChip(pEl, IMPORTANT_LABEL());
    _bandera_quitable(pEl);
    pEl.innerHTML = '<i data-lucide="flag"></i>';
    meta.appendChild(pEl);
  }

  if (task.reminderAt && taskPrefs.showReminder !== false) {
    var rEl = document.createElement("span");
    // Mismo chip que la fila del task-list — comparten clase, no una copia.
    rEl.className = "reminder-badge";
    labelChip(rEl, t("chip.reminder_label"));
    rEl.innerHTML = '<i data-lucide="bell"></i>';
    meta.appendChild(rEl);
  }

  // Repetición: mismo chip mono que en el task-list. Completar no lo
  // esconde —igual que la prioridad y la fecha— solo apaga el título.
  // Va antes que la lista: mismo orden que la plantilla de index.html.
  var tieneRecur = false;
  if (taskPrefs.showRecur !== false) {
    var recurWrap = document.createElement("span");
    recurWrap.className = "today-recur";
    renderRecurBadge(task, recurWrap);
    tieneRecur = !!recurWrap.firstChild;
    if (tieneRecur) meta.appendChild(recurWrap);
  }

  // Brotes y sugerencias en los huecos vacíos, como en Inbox. Hoy recrea
  // la fila en cada repintado, así que no hace falta firma que los
  // invalide: se pintan de cero cada vez.
  _pintarHuecosHoy(task, meta);
  meta.addEventListener("click", _manejadorHuecos(task, project));

  // Etiqueta de lista (el `LabelTag` de v1) — aquí además es pulsable
  // y lleva al proyecto, que es lo que ya hacía esta vista. Las tareas
  // del Inbox no llevan ninguna: v1 omite la píldora cuando no hay
  // lista, para no dejar cápsulas vacías.
  if (project.id !== INBOX_ID && taskPrefs.showList !== false) {
    var projBadge = document.createElement("button");
    projBadge.type = "button";
    projBadge.className = "task-list-badge today-project-badge";
    projBadge.textContent = project.name;
    // Color efectivo, no `project.color` a secas: si no, las listas sin color
    // elegido (las importadas de un .json) salían con el chip gris mientras
    // la franja de acento de su propia fila sí iba coloreada.
    projBadge.style.setProperty("--proj-color", _projectColor(project));
    // El texto visible es solo el nombre: sin esto un lector anunciaba
    // "Rutina, botón" sin decir qué hace.
    projBadge.title = t("chip.go_to_list").replace("{name}", project.name);
    projBadge.setAttribute("aria-label", projBadge.title);
    projBadge.addEventListener("click", function(e) {
      e.stopPropagation();
      activateProject(project.id);
      if (typeof navigateToTask === "function") {
        setTimeout(function() { navigateToTask(project.id, task.id); }, 60);
      }
    });
    meta.appendChild(projBadge);
  }

  // Mover/programar a hoy: antes era un botón con texto ("Mover a hoy",
  // "Programar hoy") que aparecía en hover — ocupaba más que la propia
  // fecha que ya se estaba mostrando al lado. Ahora es la fecha misma la
  // que actúa: una píldora compacta con flecha, pulsable en cualquier
  // tamaño de pantalla. "Sin fecha" no tiene píldora que reaprovechar, así
  // que la suya dice "Hoy" directamente.
  // En "Para hoy" no se pinta la fecha: ahí solo entran tareas cuyo
  // `dueDate` ES hoy (ver el reparto en `todaysRaw`), así que la píldora
  // decía "Hoy" dentro de una sección que ya se titula así. Ocupaba sitio
  // para repetir el encabezado. En el resto de secciones sí aporta —una
  // vencida dice cuánto lleva, una sugerida dice para cuándo es— y en la
  // tira de calendario las tareas de otro día llegan con otro `tone`.
  if (dateLabel && tone !== "today") {
    var dateText = dateLabel;
    var dEl = document.createElement("span");
    dEl.className = "today-date-pill" +
      (overdue ? " today-date-pill--overdue" : "");
    if (overdue && !done) {
      dEl.innerHTML = '<span class="today-date-label"></span><i data-lucide="arrow-right"></i>';
      dEl.querySelector(".today-date-label").textContent = dateText;
      dEl.title = t("hoy.move_one");
      dEl.addEventListener("click", function(e) {
        e.stopPropagation();
        task.dueDate = todayStr;
        saveProjects();
        renderTasks();
        renderSidebar();
      });
    } else {
      dEl.textContent = dateText;
    }
    // Cuelga de la FILA, no de `meta`. En escritorio no cambia nada porque
    // `.today-meta` es `display: contents` y sus hijos ya se maquetaban como
    // hermanos; en móvil, en cambio, `meta` salta a una segunda línea y la
    // fecha tiene que quedarse arriba, pegada al borde derecho.
    li.appendChild(dEl);
  } else if (!done && tone === "nodate") {
    var noDateEl = document.createElement("span");
    noDateEl.className = "today-date-pill today-date-pill--action";
    noDateEl.innerHTML = '<span class="today-date-label"></span><i data-lucide="arrow-right"></i>';
    noDateEl.querySelector(".today-date-label").textContent = t("hoy.move_one");
    noDateEl.title = t("hoy.schedule_one");
    noDateEl.addEventListener("click", function(e) {
      e.stopPropagation();
      task.dueDate = todayStr;
      saveProjects();
      renderTasks();
      renderSidebar();
    });
    li.appendChild(noDateEl);
  }

  // Clic en la fila → abre el panel de detalle, igual que en una lista, para
  // poder editar sin salir de Hoy. Antes saltaba al proyecto, lo que sacaba
  // de la vista; para eso está el chip con el nombre de la lista.
  // Volver a pulsar la fila abierta lo cierra.
  li.addEventListener("click", function(e) {
    if (e.target.closest("button, input")) return;
    // En el móvil, la hoja (la misma que en el Inbox).
    if (isSimpleMobile()) { _abrirHojaTarea(task, project); return; }
    if (openDetailTaskId === task.id) { closeTaskDetail(); return; }
    openTaskDetail(task.id, project.id);
  });
  // Móvil: mantener pulsado abre la misma hoja (antes Hoy no tenía menú).
  li.addEventListener("contextmenu", function(e) {
    if (e.target.closest("button, input")) return;
    if (!_esMovil()) return;
    e.preventDefault();
    if (_hoyArrastre) return;   // mantener pulsado para reordenar
    _abrirHojaTarea(task, project);
  });
  // Alcanzable con el teclado, como las filas de las listas: Tab llega a
  // ella e Intro o Espacio hacen lo mismo que el clic.
  li.tabIndex = 0;
  li.addEventListener("keydown", function(e) {
    if (e.target !== li) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); li.click(); }
  });

  // Mismo gesto que en Inbox/listas (mover a hoy / eliminar) — antes solo
  // estaba en _buildTaskNode, así que Hoy no tenía swipe.
  if (window.matchMedia("(max-width: 768px)").matches) {
    initSwipeGesture(li, task, project);
  }

  return li;
}

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function getActiveProject() {
  return projects.find(function(p) { return p.id === activeProjectId; }) || null;
}

function getVisibleTasks(project) {
  let tasks = project.tasks.slice();
  const pred = TASK_FILTERS[currentFilter];
  if (pred) tasks = tasks.filter(pred);
  if (currentQuery) tasks = tasks.filter(function(tk) { return _matchesQuery(tk, project); });

  return tasks;
}

function startInlineEdit(textSpan, task) {
  if (textSpan.querySelector("input.inline-edit")) return;
  const current = task.text;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "inline-edit";
  input.value = current;
  input.maxLength = 120;
  textSpan.textContent = "";
  textSpan.appendChild(input);
  input.focus();
  input.select();

  function commit() {
    const newText = capitalizeFirst(input.value.trim()).slice(0, 120);
    if (newText && newText !== current) {
      task.text = newText;
      saveAndRender();
    } else {
      _setRowTitle(textSpan, current);
      _pintarIndicadorEnlaces(textSpan, task);
    }
  }
  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter")  { e.preventDefault(); input.blur(); }
    if (e.key === "Escape") { input.value = current; input.blur(); }
    e.stopPropagation();
  });
  input.addEventListener("blur", commit);
  input.addEventListener("click", function(e) { e.stopPropagation(); });
}

function startSubtaskInlineEdit(textSpan, subtask) {
  if (textSpan.querySelector("input.inline-edit")) return;
  const current = subtask.text;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "inline-edit subtask-inline-edit";
  input.value = current;
  input.maxLength = 120;
  textSpan.textContent = "";
  textSpan.appendChild(input);
  input.focus();
  input.select();

  function commit() {
    const newText = capitalizeFirst(input.value.trim()).slice(0, 120);
    if (newText && newText !== current) {
      subtask.text = newText;
      saveAndRenderDetail();
    } else {
      textSpan.textContent = current;
    }
  }
  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter")  { e.preventDefault(); input.blur(); }
    if (e.key === "Escape") { input.value = current; input.blur(); }
    e.stopPropagation();
  });
  input.addEventListener("blur", commit);
  input.addEventListener("click", function(e) { e.stopPropagation(); });
}

/**
 * Anota (o retira) en el historial de la tarea que hoy se ha completado.
 *
 * Solo para tareas con repetición: son las únicas que vuelven, así que las
 * únicas cuyo historial dice algo. Sin esto no queda ni rastro de las
 * vueltas anteriores —`_reactivarRecurrentes()` reescribe `done`/`dueDate`
 * en cada ciclo—, y ese historial es la materia prima de las rachas y del
 * mapa de calor de hábitos.
 *
 * Se apunta el día REAL en que se marcó, no su `dueDate`: completar el
 * martes una tarea que vencía el domingo son dos hechos distintos, y el
 * histórico debe reflejar cuándo se hizo de verdad.
 *
 * Al desmarcar se borra la entrada de hoy para que un clic sin querer no
 * deje un día contado para siempre. `_reactivarRecurrentes()` no pasa por
 * aquí, así que sus `done = false` automáticos no tocan el historial.
 *
 * @param {object}  task
 * @param {boolean} done
 */
function _logCompletado(task, done) {
  _registrarTarea(task, done);
  if (!task.recurDays) return;
  var hoy = _localDateISO(new Date());
  if (done) {
    if (!task.log) task.log = {};
    task.log[hoy] = 1;
  } else if (task.log) {
    delete task.log[hoy];
  }
}

/** Fecha de la siguiente vuelta de una tarea con repetición. */
function _proximaRecurrencia(task) {
  var next = new Date();
  if (task.dueDate) next = new Date(task.dueDate + "T00:00:00");
  next.setDate(next.getDate() + task.recurDays);
  return _localDateISO(next);
}

/**
 * Reabre las tareas con repetición cuya vuelta ya ha llegado.
 *
 * Completar una recurrente la deja marcada y con la fecha de esta vuelta,
 * para que siga a la vista el resto del día. Es aquí donde, al pasar el
 * día, salta a la siguiente fecha y vuelve a quedar pendiente. El bucle
 * cubre el caso de no abrir la app en varios ciclos.
 *
 * @returns {boolean} true si cambió algo (hay que guardar)
 */
function _reactivarRecurrentes() {
  var hoy = _localDateISO(new Date());
  var cambios = false;
  projects.forEach(function(p) {
    p.tasks.forEach(function(task) {
      if (!task.recurDays || !task.done || !task.dueDate) return;
      if (task.dueDate >= hoy) return;
      var next = new Date(task.dueDate + "T00:00:00");
      var guarda = 0;
      do {
        next.setDate(next.getDate() + task.recurDays);
        guarda++;
      } while (_localDateISO(next) < hoy && guarda < 1000);
      task.dueDate = _localDateISO(next);
      task.done = false;
      cambios = true;
    });
  });
  return cambios;
}

function _showRecurToast(days, nextDate) {
  var msg = t("toast.task_recurred");
  if (nextDate) {
    var d = new Date(nextDate + "T00:00:00");
    msg += " · vence " + d.toLocaleDateString("es-ES", { day: "2-digit", month: "short" });
  }
  var toast = document.createElement("div");
  toast.className = "recur-toast";
  toast.textContent = msg;
  document.body.appendChild(toast);
  requestAnimationFrame(function() { toast.classList.add("recur-toast-visible"); });
  setTimeout(function() {
    toast.classList.remove("recur-toast-visible");
    toast.addEventListener("transitionend", function() { toast.remove(); }, { once: true });
    setTimeout(function() { toast.remove(); }, 500);
  }, 2800);
}

// ═══════════════════════════════════════════════════════════════
// SWIPE GESTURES (mobile)
// ═══════════════════════════════════════════════════════════════

/* La clave va literal dentro de cada función y NO en una `var` de módulo a
   propósito: el primer render se dispara mientras el módulo aún se está
   evaluando, así que una var de nivel superior todavía valdría `undefined` y
   acabaríamos escribiendo en la clave "undefined" —con lo que el tutorial se
   repetiría siempre—. Ver la deuda conocida del arranque. */

/** ¿Toca enseñar el tutorial del deslizamiento? Una vez por dispositivo, y
 *  nunca si el usuario ha pedido menos movimiento. */
function _shouldHintSwipe() {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try { return !localStorage.getItem("antrack_swipe_hinted"); } catch (_) { return false; }
}

/** Marca el tutorial como visto. */
function _markSwipeHinted() {
  try { localStorage.setItem("antrack_swipe_hinted", "1"); } catch (_) {}
}

function initSwipeGesture(node, task, project) {
  var THRESHOLD   = 80;   // px needed to trigger action
  var MAX_OVER    = 140;  // max visual translation
  var startX = 0, startY = 0, currentX = 0;
  var tracking = false, axisLocked = false, isHorizontal = false;

  // Handoff móvil v1: derecha → mover a hoy, izquierda → eliminar. Antes
  // estaba al revés, con el gesto destructivo en la dirección constructiva.
  // "Mover a hoy" se deshabilita si ya está hecha o si ya vence hoy.
  var canMoveToday = !task.done && task.dueDate !== _localDateISO(new Date());

  var content = document.createElement("div");
  content.className = "task-swipe-content";
  while (node.firstChild) content.appendChild(node.firstChild);
  node.appendChild(content);

  // Deslizar a la DERECHA descubre el panel pegado a la izquierda.
  var actToday = document.createElement("div");
  actToday.className = "task-swipe-act task-swipe-act-today" + (canMoveToday ? "" : " task-swipe-act-disabled");
  actToday.innerHTML = '<i data-lucide="sun"></i><span class="task-swipe-act-label">' + t("date.today") + "</span>";
  node.appendChild(actToday);

  // Deslizar a la IZQUIERDA descubre el panel pegado a la derecha.
  var actDelete = document.createElement("div");
  actDelete.className = "task-swipe-act task-swipe-act-delete";
  actDelete.innerHTML = '<span class="task-swipe-act-label">' + t("action.delete") + '</span><i data-lucide="trash-2"></i>';
  node.appendChild(actDelete);

  if (window.lucide) window.lucide.createIcons({ nodes: [actToday, actDelete] });

  // Tutorial de una sola vez (handoff móvil v1): la primera fila se aparta
  // 54px y vuelve, para que se vea que las filas se deslizan. La bandera se
  // escribe AL EMPEZAR, no al terminar: si se guardase al final, un re-render
  // dentro de esos 2s volvería a lanzarlo.
  if (canMoveToday && !node.previousElementSibling && _shouldHintSwipe()) {
    _markSwipeHinted();
    setTimeout(function() {
      node.classList.add("task-swipe-activo");
      content.style.transition = "transform 0.45s cubic-bezier(0.22,1,0.36,1)";
      content.style.transform  = "translateX(54px)";
      actToday.style.opacity   = 0.85;
      setTimeout(function() {
        content.style.transform = "translateX(0)";
        actToday.style.opacity  = 0;
        _finSwipe(500);
      }, 700);
    }, 900);
  }

  // La fila recorta lo que se mueve solo mientras dura el gesto (ver
  // .task-swipe-activo); se quita cuando la vuelta a su sitio ha acabado.
  var finSwipeTimer = null;
  function _finSwipe(ms) {
    clearTimeout(finSwipeTimer);
    finSwipeTimer = setTimeout(function() { node.classList.remove("task-swipe-activo"); }, ms);
  }

  node.addEventListener("touchstart", function(e) {
    if (e.touches.length !== 1) return;
    var t = e.touches[0];
    startX = t.clientX;
    startY = t.clientY;
    currentX = 0;
    tracking = true;
    axisLocked = false;
    isHorizontal = false;
    content.style.transition = "none";
  }, { passive: true });

  node.addEventListener("touchmove", function(e) {
    if (!tracking || e.touches.length !== 1) return;
    // Mantenida para reordenar (Hoy): el gesto es suyo, no un deslizar.
    if (_hoyArrastre) { tracking = false; content.style.transform = "translateX(0)"; _finSwipe(0); return; }
    var t = e.touches[0];
    var dx = t.clientX - startX;
    var dy = t.clientY - startY;

    if (!axisLocked) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      isHorizontal = Math.abs(dx) > Math.abs(dy);
      axisLocked = true;
      if (!isHorizontal) { tracking = false; return; }
      clearTimeout(finSwipeTimer);
      node.classList.add("task-swipe-activo");
    }

    if (!isHorizontal) return;
    e.preventDefault();

    // Sin acción configurada en ese lado (derecha deshabilitada cuando no se
    // puede mover a hoy) → goma blanda en vez del recorrido completo.
    if (dx > 0 && !canMoveToday) dx *= 0.35;

    // Resist past threshold
    if (Math.abs(dx) > THRESHOLD) {
      var over = Math.abs(dx) - THRESHOLD;
      var sign = dx > 0 ? 1 : -1;
      dx = sign * (THRESHOLD + over * 0.25);
    }
    dx = Math.max(-MAX_OVER, Math.min(MAX_OVER, dx));
    currentX = dx;

    content.style.transform = "translateX(" + dx + "px)";

    // El panel del lado que se está descubriendo entra según el progreso.
    var pct = Math.min(Math.abs(dx) / THRESHOLD, 1);
    if (dx > 0) {
      actToday.style.opacity  = canMoveToday ? pct : 0;
      actDelete.style.opacity = 0;
    } else if (dx < 0) {
      actDelete.style.opacity = pct;
      actToday.style.opacity  = 0;
    } else {
      actToday.style.opacity  = 0;
      actDelete.style.opacity = 0;
    }
    // Al llegar al umbral el panel se "arma": lo marcamos para que el CSS
    // pueda dar el realce sin que el JS tenga que conocer los colores.
    actToday.classList.toggle("task-swipe-act-armed", dx >= THRESHOLD && canMoveToday);
    actDelete.classList.toggle("task-swipe-act-armed", dx <= -THRESHOLD);
  }, { passive: false });

  node.addEventListener("touchend", function() {
    if (!tracking) return;
    tracking = false;

    var dx = currentX;
    content.style.transition = "transform 0.22s cubic-bezier(0.25,0.46,0.45,0.94)";
    actToday.style.transition  = "opacity 0.18s";
    actDelete.style.transition = "opacity 0.18s";

    if (dx >= THRESHOLD && canMoveToday) {
      // Swipe derecha → mover a hoy
      content.style.transform = "translateX(110%)";
      setTimeout(function() {
        task.dueDate = _localDateISO(new Date());
        saveAndRender();
      }, 200);
    } else if (dx <= -THRESHOLD) {
      // Swipe izquierda → eliminar
      content.style.transform = "translateX(-110%)";
      setTimeout(function() {
        deleteTaskWithUndo(task, project);
      }, 200);
    } else {
      // Snap back
      content.style.transform = "translateX(0)";
      actToday.style.opacity  = 0;
      actDelete.style.opacity = 0;
      actToday.classList.remove("task-swipe-act-armed");
      actDelete.classList.remove("task-swipe-act-armed");
      _finSwipe(260);
    }
  });

  node.addEventListener("touchcancel", function() {
    if (!tracking) return;
    tracking = false;
    content.style.transition = "transform 0.22s cubic-bezier(0.25,0.46,0.45,0.94)";
    content.style.transform  = "translateX(0)";
    actToday.style.opacity   = 0;
    actDelete.style.opacity  = 0;
    actToday.classList.remove("task-swipe-act-armed");
    actDelete.classList.remove("task-swipe-act-armed");
    _finSwipe(260);
  });
}

// ═══════════════════════════════════════════════════════════════
// DRAG & DROP
// ═══════════════════════════════════════════════════════════════

function initDragDrop(node, taskId) {
  // Solo activo en filtro "all": con cualquier otro, el orden visual ya
  // no es el orden real del array y arrastrar reordenaría a ciegas.
  if (currentFilter !== "all") return;

  // Sin icono de "agarre": se arrastra la fila entera, siempre que el
  // gesto no empiece sobre un control interactivo (botón, checkbox,
  // input o texto en edición). Las tareas de otros proyectos (Inbox
  // agrupado) no se reordenan desde ahí.
  function isInteractiveTarget(target) {
    return !!target.closest("button, input, a, [contenteditable]");
  }
  // Las tareas de otras listas que enseña el Inbox también se arrastran:
  // no para reordenarlas ahí (ver _reordenableAqui), sino para soltarlas en
  // una lista de la sidebar. Antes quedaban bloqueadas del todo y desde el
  // Inbox solo se podían mover las tareas que vivían en el propio Inbox.
  node.addEventListener("mousedown", function(e) {
    if (isInteractiveTarget(e.target)) return;
    node.setAttribute("draggable", "true");
  });
  node.addEventListener("touchstart", function(e) {
    if (isInteractiveTarget(e.target)) return;
    node.setAttribute("draggable", "true");
  }, { passive: true });

  node.addEventListener("dragend", function() {
    node.setAttribute("draggable", "false");
  });

  node.addEventListener("dragstart", function(e) {
    dragSrcId = taskId;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", taskId);
    _empezarHueco(node);
    setTimeout(function() {
      node.classList.add("drag-ghost");
      if (_hueco) node.classList.add("drag-oculta");
    }, 0);
    document.body.classList.add("task-dragging");
  });

  node.addEventListener("dragend", function() {
    _cancelarHueco();
    node.classList.remove("drag-ghost", "drag-oculta");
    node.setAttribute("draggable", "false");
    removeDropIndicator();
    dragSrcId = null;
    document.body.classList.remove("task-dragging");
    document.querySelectorAll(".project-task-drop-target").forEach(function(el) {
      el.classList.remove("project-task-drop-target");
    });
  });

  node.addEventListener("dragover", function(e) {
    if (_hueco) return;   // lo lleva el contenedor (ver _moverHueco)
    if (!dragSrcId || dragSrcId === taskId || !_reordenableAqui(node)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    showDropIndicator(node, e.clientY);
  });

  node.addEventListener("dragleave", function(e) {
    // Solo quitar si el ratón sale del taskList completamente
    if (!e.relatedTarget || !taskList.contains(e.relatedTarget)) {
      removeDropIndicator();
    }
  });

  node.addEventListener("drop", function(e) {
    if (_hueco) return;   // lo lleva el contenedor (ver _soltarEnHueco)
    e.preventDefault();
    if (!dragSrcId || dragSrcId === taskId || !_reordenableAqui(node)) { removeDropIndicator(); return; }

    const project = getActiveProject();
    if (!project) return;

    const srcIdx  = project.tasks.findIndex(function(t) { return t.id === dragSrcId; });
    const destIdx = project.tasks.findIndex(function(t) { return t.id === taskId; });
    if (srcIdx === -1 || destIdx === -1) { removeDropIndicator(); return; }

    // El mismo lado que marcaba la línea (con su margen), no uno recalculado:
    // si no, soltar cerca de la mitad podía caer al otro lado.
    const rect   = node.getBoundingClientRect();
    const isAfter = (_dropSlot && _dropSlot.node === node)
      ? _dropSlot.isAfter
      : e.clientY > rect.top + rect.height / 2;

    // Al quitar la tarea de su sitio, las de detrás suben una posición: si el
    // destino estaba detrás del origen, su índice ya es uno menos. Antes, al
    // soltar «delante de» una tarea más abajo, caía una posición de más.
    const [moved] = project.tasks.splice(srcIdx, 1);
    const insertAt = isAfter
      ? (destIdx >= srcIdx ? destIdx : destIdx + 1)
      : (destIdx > srcIdx ? destIdx - 1 : destIdx);

    project.tasks.splice(Math.max(0, insertAt), 0, moved);

    removeDropIndicator();
    saveAndRender();
  });
}

// ═══════════════════════════════════════════════════════════════
// HUECO AL ARRASTRAR (listas)
//
// En vez de una línea, las filas se apartan y dejan un hueco del tamaño de
// la tarea donde va a caer; la tarea arrastrada deja de ocupar su sitio y
// las de debajo suben a cubrirlo. Todo con transform, sin tocar el
// maquetado, así que ninguna fila cambia de sitio "de verdad" hasta soltar.
//
// El hueco se calcula con la posición del ratón contra dónde estaban las
// filas al empezar (no contra la fila que queda debajo, que se está
// moviendo): así no hay rebotes. Con un margen de 8px en cada límite.
//
// Solo en una lista normal, donde todas las filas se pueden reordenar. En el
// Inbox agrupado o con tareas de otras listas se mantiene la línea.
// ═══════════════════════════════════════════════════════════════
var _hueco = null;
var _huecoSoltadoId = null;   // la que acaba de caer: no se anima al repintar

function _huecoDisponible() {
  if (_sinAnimarFilas() || activeView !== "project") return false;
  if (taskList.classList.contains("task-list--grupos")) return false;
  return !taskList.querySelector(".task-item.task-item--foreign");
}

function _empezarHueco(src) {
  _hueco = null;
  if (!_huecoDisponible()) return;
  var scroller = document.querySelector(".task-list-scroll");
  var desplazado = scroller ? scroller.scrollTop : 0;
  var zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  var filas = Array.prototype.slice.call(taskList.querySelectorAll(".task-item[data-task-id]"));
  var srcIndex = filas.indexOf(src);
  if (srcIndex === -1 || filas.length < 2) return;
  var info = filas.map(function(el) {
    var r = el.getBoundingClientRect();
    return { el: el, top: r.top + desplazado, alto: r.height };
  });
  // Lo que ocupa la tarea: su alto más el hueco hasta la siguiente fila.
  var siguiente = info[srcIndex + 1] || info[srcIndex - 1];
  var paso = Math.abs(siguiente.top - info[srcIndex].top);
  if (!paso) paso = info[srcIndex].alto;
  _hueco = {
    src: src, srcIndex: srcIndex, filas: info, paso: paso, zoom: zoom,
    scroller: scroller, destino: srcIndex,
  };
  taskList.classList.add("lista-con-hueco");
}

/** Índice (entre las demás filas) donde caería la tarea con el ratón en y. */
function _indiceHueco(clientY) {
  var h = _hueco;
  var y = clientY + (h.scroller ? h.scroller.scrollTop : 0);
  var otras = h.filas.filter(function(_, i) { return i !== h.srcIndex; });
  var indice = 0;
  otras.forEach(function(f, j) {
    var mitad = f.top + f.alto / 2;
    // Margen: para pasar un límite hay que cruzarlo 8px; si no, se queda.
    var margen = j < h.destino ? -DROP_MARGEN : DROP_MARGEN;
    if (y > mitad + margen) indice = j + 1;
  });
  return indice;
}

function _moverHueco(clientY) {
  var h = _hueco;
  var destino = _indiceHueco(clientY);
  if (destino === h.destino && h.pintado) return;
  h.destino = destino;
  h.pintado = true;
  h.filas.forEach(function(f, i) {
    if (i === h.srcIndex) return;
    var j = i > h.srcIndex ? i - 1 : i;              // su puesto sin la arrastrada
    var puesto = j < destino ? j : j + 1;            // su puesto con el hueco
    var salto = (puesto - i) * h.paso / h.zoom;      // -1, 0 o +1 filas
    f.el.style.transform = salto ? "translateY(" + salto + "px)" : "";
  });
}

function _soltarEnHueco() {
  var h = _hueco;
  var project = getActiveProject();
  if (!h || !project) return;
  var otras = h.filas.filter(function(_, i) { return i !== h.srcIndex; });
  var srcId = h.src.dataset.taskId;
  var srcIdx = project.tasks.findIndex(function(t) { return t.id === srcId; });
  if (srcIdx === -1) { _cancelarHueco(); return; }
  var moved = project.tasks.splice(srcIdx, 1)[0];
  // Delante de la que ocupa ese puesto o, si es el final, al final.
  var ancla = otras[h.destino];
  var insertAt = ancla
    ? project.tasks.findIndex(function(t) { return t.id === ancla.el.dataset.taskId; })
    : project.tasks.length;
  project.tasks.splice(insertAt === -1 ? project.tasks.length : insertAt, 0, moved);
  _huecoSoltadoId = srcId;
  h.src.classList.remove("drag-oculta");
  saveAndRender();
}

/** Cierra el hueco sin soltar (Escape, soltar fuera): las filas vuelven. */
function _cancelarHueco() {
  var h = _hueco;
  _hueco = null;
  taskList.classList.remove("lista-con-hueco");
  if (!h) return;
  h.filas.forEach(function(f) { f.el.style.transform = ""; });
}

/**
 * Al repintar con un hueco abierto (al soltar, o si una tarea cae en una
 * lista de la barra lateral) se quitan los transform sin transición: la
 * captura de posiciones ya se hizo con las filas donde se veían, así que el
 * repintado no las mueve.
 */
function _limpiarHuecoAlRepintar() {
  if (!taskList.classList.contains("lista-con-hueco")) return;
  taskList.classList.remove("lista-con-hueco");
  taskList.querySelectorAll(".task-item").forEach(function(el) {
    el.style.transform = "";
  });
  _hueco = null;
}

// El contenedor recibe el arrastre en todo su alto, también sobre el hueco
// vacío (donde no hay fila que lo reciba).
if (taskList) {
  taskList.addEventListener("dragover", function(e) {
    if (!_hueco || !dragSrcId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    _moverHueco(e.clientY);
  });
  taskList.addEventListener("drop", function(e) {
    if (!_hueco || !dragSrcId) return;
    e.preventDefault();
    _soltarEnHueco();
  });
}

/** Lista a la que pertenece una tarea (la de la fila, no la vista abierta). */
function _listaDeTarea(taskId) {
  return projects.find(function(p) {
    return (p.tasks || []).some(function(t) { return t.id === taskId; });
  }) || null;
}

/**
 * Reordenar dentro de la vista solo tiene sentido entre tareas de la lista
 * abierta: en el Inbox las de otras listas se ven mezcladas, pero su orden
 * vive en su propia lista y arrastrarlas ahí lo cambiaría a ciegas.
 */
function _reordenableAqui(filaDestino) {
  var origen = _listaDeTarea(dragSrcId);
  return Boolean(origen && origen.id === activeProjectId && !filaDestino.classList.contains("task-item--foreign"));
}

/**
 * Mueve la tarea arrastrada a `destino` (una lista de la sidebar o el Inbox).
 * Se busca en su lista real y no en la vista abierta: desde el Inbox se
 * arrastran también tareas de otras listas. Soltarla en su propia lista no
 * hace nada.
 */
function _soltarTareaEnLista(destino) {
  if (!dragSrcId || dragSrcProjectId || !destino) return false;
  var origen = _listaDeTarea(dragSrcId);
  if (!origen || origen.id === destino.id) return false;
  var idx = origen.tasks.findIndex(function(t) { return t.id === dragSrcId; });
  if (idx === -1) return false;
  var movida = origen.tasks.splice(idx, 1)[0];
  destino.tasks.push(movida);
  _listaReceptora = destino.id;
  saveAndRender();
  return true;
}

/** ¿Acepta `destino` la tarea que se está arrastrando? */
function _aceptaTareaArrastrada(destino) {
  if (!dragSrcId || dragSrcProjectId || !destino) return false;
  var origen = _listaDeTarea(dragSrcId);
  return Boolean(origen && origen.id !== destino.id);
}

/**
 * Línea que marca dónde caerá la tarea al soltarla.
 *
 * Antes se borraba y se volvía a crear en cada `dragover` (unas 20 veces por
 * segundo) y además iba dentro de la lista: ocupaba 6px y empujaba las filas.
 * Cada vez que se recreaba repetía su animación de entrada —de ahí que
 * palpitase— y el empujón podía pasar el ratón al otro lado de la mitad de
 * la fila, con lo que la línea saltaba de antes a después y vuelta. Solo se
 * quedaba quieta en un píxel exacto.
 *
 * Ahora es una sola línea que flota encima de la lista (no mueve nada), solo
 * se recoloca cuando cambia el hueco de verdad y tiene un margen alrededor
 * de la mitad de la fila para no dudar justo en el límite. El `drop` usa
 * este mismo hueco, así que la tarea cae exactamente donde marcaba la línea.
 */
var _dropSlot = null;          // { node, isAfter } del hueco marcado
var DROP_MARGEN = 8;           // px alrededor de la mitad antes de cambiar de lado

function showDropIndicator(targetNode, clientY) {
  const rect = targetNode.getBoundingClientRect();
  const mitad = rect.top + rect.height / 2;
  let isAfter = clientY > mitad;
  // Mismo nodo y ratón cerca de la mitad: se mantiene el lado que ya había.
  if (_dropSlot && _dropSlot.node === targetNode && Math.abs(clientY - mitad) < DROP_MARGEN) {
    isAfter = _dropSlot.isAfter;
  }
  if (_dropSlot && _dropSlot.node === targetNode && _dropSlot.isAfter === isAfter && dropIndicator) return;
  _dropSlot = { node: targetNode, isAfter: isAfter };

  if (!dropIndicator) {
    dropIndicator = document.createElement("div");
    dropIndicator.className = "drop-indicator";
    dropIndicator.setAttribute("aria-hidden", "true");
    taskList.appendChild(dropIndicator);
  }
  // En el centro del hueco entre filas (3px), medido en píxeles de CSS: el
  // rect viene escalado por el zoom de las pantallas grandes.
  const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  const base = taskList.getBoundingClientRect();
  const y = ((isAfter ? rect.bottom + 1.5 : rect.top - 1.5) - base.top) / zoom;
  dropIndicator.style.top = y + "px";
  dropIndicator.style.left = ((rect.left - base.left) / zoom) + "px";
  dropIndicator.style.width = (rect.width / zoom) + "px";
}

function removeDropIndicator() {
  if (dropIndicator) { dropIndicator.remove(); dropIndicator = null; }
  _dropSlot = null;
}

// ─── PROJECT DRAG & DROP ──────────────────────────────────────
function initProjectDragDrop(li, projectId) {
  li.setAttribute("draggable", "true");

  li.addEventListener("dragstart", function(e) {
    // No iniciar drag si el gesto comienza sobre un control interactivo.
    if (e.target.closest(".project-kebab-btn, .project-item-icon")) {
      e.preventDefault();
      return;
    }
    dragSrcProjectId = projectId;
    e.dataTransfer.effectAllowed = "move";
    setTimeout(function() { li.classList.add("drag-ghost"); }, 0);
    document.body.classList.add("project-dragging");
  });

  li.addEventListener("dragend", function() {
    li.classList.remove("drag-ghost");
    removeProjectDropIndicator();
    dragSrcProjectId = null;
    document.body.classList.remove("project-dragging");
  });

  li.addEventListener("dragover", function(e) {
    if (!dragSrcProjectId || dragSrcProjectId === projectId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    showProjectDropIndicator(li, e.clientY);
  });

  li.addEventListener("dragleave", function(e) {
    if (!e.relatedTarget || !projectListEl.contains(e.relatedTarget)) {
      removeProjectDropIndicator();
    }
  });

  li.addEventListener("drop", function(e) {
    e.preventDefault();
    if (!dragSrcProjectId || dragSrcProjectId === projectId) {
      removeProjectDropIndicator(); return;
    }
    const srcIdx  = projects.findIndex(function(p) { return p.id === dragSrcProjectId; });
    const destIdx = projects.findIndex(function(p) { return p.id === projectId; });
    if (srcIdx === -1 || destIdx === -1) { removeProjectDropIndicator(); return; }

    const rect = li.getBoundingClientRect();
    const isAfter = e.clientY > rect.top + rect.height / 2;

    const [moved] = projects.splice(srcIdx, 1);
    var newIdx = destIdx > srcIdx ? destIdx - 1 : destIdx;
    if (isAfter) newIdx += 1;
    projects.splice(Math.max(0, Math.min(newIdx, projects.length)), 0, moved);

    removeProjectDropIndicator();
    saveProjects();
    renderSidebar();
    if (window.lucide) lucide.createIcons();
  });
}

function showProjectDropIndicator(targetNode, clientY) {
  removeProjectDropIndicator();
  const rect = targetNode.getBoundingClientRect();
  const isAfter = clientY > rect.top + rect.height / 2;
  projectDropIndicator = document.createElement("div");
  projectDropIndicator.className = "drop-indicator";
  if (isAfter) targetNode.after(projectDropIndicator);
  else         targetNode.before(projectDropIndicator);
}

function removeProjectDropIndicator() {
  if (projectDropIndicator) { projectDropIndicator.remove(); projectDropIndicator = null; }
}

// ═══════════════════════════════════════════════════════════════
// UNDO TOAST
// ═══════════════════════════════════════════════════════════════

function showUndoToast() {
  // Remove any existing toast
  const existing = document.getElementById("undo-toast");
  if (existing) existing.remove();
  if (_undoTimer) clearTimeout(_undoTimer);

  const toast = document.createElement("div");
  toast.id = "undo-toast";
  toast.className = "undo-toast";
  toast.innerHTML =
    '<span class="undo-toast-msg">' + t("toast.task_deleted") + '</span>' +
    '<button type="button" class="undo-toast-btn">' + t("toast.undo") + '</button>' +
    '<div class="undo-toast-bar"></div>';

  document.body.appendChild(toast);

  requestAnimationFrame(function() {
    toast.classList.add("undo-toast-visible");
    // Trigger bar animation
    const bar = toast.querySelector(".undo-toast-bar");
    if (bar) bar.style.animationDuration = "5s";
  });

  toast.querySelector(".undo-toast-btn").addEventListener("click", function() {
    undoDelete();
    dismissUndoToast();
  });

  _undoTimer = setTimeout(function() {
    dismissUndoToast();
    _undoStack = null;
  }, 5000);
}

function dismissUndoToast() {
  if (_undoTimer) { clearTimeout(_undoTimer); _undoTimer = null; }
  const toast = document.getElementById("undo-toast");
  if (!toast) return;
  toast.classList.remove("undo-toast-visible");
  // Respaldo por plazo: sin transición (o si el navegador la salta), el
  // toast se quedaba en el DOM para siempre.
  var removed = false;
  function remove() {
    if (removed || !toast.parentNode) return;
    removed = true;
    toast.remove();
  }
  toast.addEventListener("transitionend", remove, { once: true });
  setTimeout(remove, 350);
}

function undoDelete() {
  if (!_undoStack) return;
  const project = projects.find(function(p) { return p.id === _undoStack.projectId; });
  if (!project) return;

  if (Array.isArray(_undoStack.tasks)) {
    // Bulk delete: restaurar en orden de índice ascendente
    var pairs = _undoStack.tasks.map(function(t, i) {
      return { task: t, index: _undoStack.indices[i] };
    });
    pairs.sort(function(a, b) { return a.index - b.index; });
    pairs.forEach(function(p) {
      var idx = Math.min(p.index, project.tasks.length);
      project.tasks.splice(idx, 0, p.task);
    });
  } else {
    // Single delete
    var safeIndex = Math.min(_undoStack.index, project.tasks.length);
    project.tasks.splice(safeIndex, 0, _undoStack.task);
  }

  _undoStack = null;
  saveAndRender();
}

// ═══════════════════════════════════════════════════════════════
// BARRA DE LA LISTA: BUSCADOR, FILTROS Y PREFERENCIAS
// ═══════════════════════════════════════════════════════════════

(function() {
  // ── Filter panel toggle ──────────────────────────────────────
  // Buscador de la lista (móvil).
  var listSearch = document.getElementById("list-search-input");
  var listSearchClear = document.getElementById("list-search-clear");
  if (listSearch) {
    listSearch.addEventListener("input", function() {
      currentQuery = listSearch.value.trim();
      if (listSearchClear) listSearchClear.hidden = !currentQuery;
      renderTasks();
    });
    listSearch.addEventListener("keydown", function(e) {
      // Escape limpia y desenfoca, como en el prototipo.
      if (e.key === "Escape") { listSearch.value = ""; currentQuery = ""; if (listSearchClear) listSearchClear.hidden = true; renderTasks(); listSearch.blur(); }
    });
  }
  if (listSearchClear) {
    listSearchClear.addEventListener("click", function() {
      listSearch.value = ""; currentQuery = ""; listSearchClear.hidden = true;
      renderTasks(); listSearch.focus();
    });
  }

  // Coloca el control de vista según el breakpoint, ahora y al cruzarlo.
  _placeRowStyleControl();
  window.matchMedia("(max-width: 768px)").addEventListener("change", _placeRowStyleControl);

  // Chips de listas — delegado, porque el contenido se repinta en cada render.
  var listChips = document.getElementById("list-chips");
  if (listChips) {
    listChips.addEventListener("click", function(e) {
      if (e.target.closest("[data-chip-add]")) { startNewProject(); return; }
      var chip = e.target.closest("[data-chip-target]");
      if (chip) activateProject(chip.dataset.chipTarget);
    });
  }

  // ── Móvil: deslizar para pasar de vista (dic-2026) ──
  // Hoy ↔ Inbox ↔ Notas, en el orden de la barra de abajo: deslizar a la
  // izquierda va a la siguiente y a la derecha a la anterior. Una lista
  // (Trabajo…) cuenta como el Inbox. Solo fuera de las tareas —que tienen
  // su propio deslizamiento (hoy / eliminar)— y fuera de la fila de chips,
  // que se desplaza a los lados. La vista sigue al dedo; si no se llega al
  // umbral, vuelve a su sitio.
  (function() {
    var panel = document.getElementById("main-panel");
    if (!panel) return;
    var UMBRAL = 70;
    var x0 = 0, y0 = 0, dx = 0, estado = null; // null | "dudando" | "lista" | "no"
    var caja = null;

    var VISTAS = ["today", "inbox", "notes"];
    function vistaActual() {
      if (activeView === "today") return 0;
      if (activeView === "notes") return 2;
      if (activeView === "project") return 1;
      return -1; // Hábitos, Actividad: sin gesto
    }
    function abrirVista(i) {
      if (VISTAS[i] === "today") activateTodayView();
      else if (VISTAS[i] === "notes") activateNotesView();
      else activateProject(INBOX_ID);
      if (typeof window.syncBnavActive === "function") window.syncBnavActive();
    }
    function sinMovimiento() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
    function mover(x, conTransicion) {
      if (!caja) return;
      caja.style.transition = conTransicion ? "transform 0.22s ease, opacity 0.22s ease" : "none";
      caja.style.transform = x ? "translateX(" + x + "px)" : "";
      caja.style.opacity = x ? String(Math.max(0.55, 1 - Math.abs(x) / 400)) : "";
    }

    panel.addEventListener("touchstart", function(e) {
      estado = null;
      if (!_esMovil() || vistaActual() < 0 || e.touches.length !== 1) return;
      var t0 = e.target;
      if (t0.closest(".task-item, .today-item, #list-chips, input, textarea, [contenteditable='true'], .modal-overlay")) return;
      caja = document.querySelector(".task-list-scroll");
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0;
      estado = "dudando";
    }, { passive: true });

    panel.addEventListener("touchmove", function(e) {
      if (!estado || estado === "no") return;
      var mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (estado === "dudando") {
        if (Math.abs(mx) < 12 && Math.abs(my) < 12) return;
        // Si el gesto es más vertical que horizontal, es un scroll: fuera.
        estado = Math.abs(mx) > Math.abs(my) * 1.3 ? "lista" : "no";
        if (estado === "no") return;
      }
      dx = mx;
      var i = vistaActual();
      // En los extremos (no hay anterior / siguiente) el arrastre se frena.
      var tope = (dx > 0 && i <= 0) || (dx < 0 && i >= VISTAS.length - 1);
      if (!sinMovimiento()) mover(tope ? dx * 0.2 : dx * 0.6, false);
    }, { passive: true });

    function soltar() {
      if (estado !== "lista") { estado = null; return; }
      estado = null;
      var i = vistaActual();
      var destino = dx <= -UMBRAL ? i + 1 : dx >= UMBRAL ? i - 1 : i;
      if (i < 0 || destino === i || destino < 0 || destino >= VISTAS.length) { mover(0, true); return; }
      var dir = dx < 0 ? -1 : 1;
      var cajaVieja = caja;
      var cambiar = function() {
        if (cajaVieja) { cajaVieja.style.transition = "none"; cajaVieja.style.transform = ""; cajaVieja.style.opacity = ""; }
        abrirVista(destino);
        var nueva = document.querySelector(".task-list-scroll");
        if (nueva && !sinMovimiento()) {
          nueva.animate([
            { transform: "translateX(" + (-dir * 60) + "px)", opacity: 0.4 },
            { transform: "translateX(0)", opacity: 1 },
          ], { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
        }
      };
      if (sinMovimiento() || !caja) { cambiar(); return; }
      mover(dir * window.innerWidth * 0.5, true);
      setTimeout(cambiar, 150);
    }
    panel.addEventListener("touchend", soltar);
    panel.addEventListener("touchcancel", function() { if (estado === "lista") mover(0, true); estado = null; });
  })();

  // Cierra los desplegables de la barra de vista, menos el que se le pase.
  //
  // Los tres frenan la propagación del click en su botón para que el
  // cierre global (el listener de `document`, al final de este IIFE) no
  // los tape nada más abrirlos. El efecto colateral era que saltar de uno
  // a otro dejaba los dos abiertos, porque ese cierre global no llegaba a
  // correr nunca: así que cada botón cierra a sus vecinos a mano.
  function _closeViewBarPanels(excepto) {
    if (filterPanel && filterPanel !== excepto) {
      filterPanel.hidden = true;
      if (filterTriggerBtn) filterTriggerBtn.classList.remove("open");
    }
    if (taskPrefsPanel && taskPrefsPanel !== excepto) {
      taskPrefsPanel.hidden = true;
      if (taskPrefsBtn) taskPrefsBtn.setAttribute("aria-expanded", "false");
    }
  }

  var filterTriggerBtn = document.getElementById("filter-trigger-btn");
  var filterPanel      = document.getElementById("filter-panel");
  if (filterTriggerBtn && filterPanel) {
    filterTriggerBtn.addEventListener("click", function(e) {
      e.stopPropagation();
      _closeViewBarPanels(filterPanel);

      // En móvil, hoja en vez de desplegable (handoff móvil v1, «Filtrar»).
      // El valor lleva el prefijo "filter:" porque `sheetPick` es genérico
      // y lo devuelve tal cual llegó en `_filterPanelSections()`.
      if (window.matchMedia("(max-width: 768px)").matches) {
        var sections = _filterPanelSections();
        sheetPick(t("filter.trigger_label"), sections).then(function(picked) {
          if (!picked) return;
          applyFilter(picked.slice(picked.indexOf(":") + 1));
        });
        return;
      }

      var opening = filterPanel.hidden;
      filterPanel.hidden = !opening;
      filterTriggerBtn.classList.toggle("open", opening);
    });
  }

  // ── Segmentado visible (escritorio) ──────────────────────────
  var filterSegments = document.getElementById("filter-segments");
  if (filterSegments) {
    filterSegments.addEventListener("click", function(e) {
      var btn = e.target.closest("[data-filter]");
      if (btn) applyFilter(btn.dataset.filter);
    });
  }

  // ── Filter options ───────────────────────────────────────────
  if (filterPanel) {
    filterPanel.addEventListener("click", function(e) {
      var btn = e.target.closest("[data-filter]");
      if (btn) { applyFilter(btn.dataset.filter); filterPanel.hidden = true; if (filterTriggerBtn) filterTriggerBtn.classList.remove("open"); }
    });
  }

  // ── Task-prefs panel (qué detalles se ven en la fila): un checklist,
  // cada opción es independiente y alterna su propio check sin cerrar el
  // panel. ──
  var taskPrefsBtn   = document.getElementById("task-prefs-btn");
  var taskPrefsPanel = document.getElementById("task-prefs-panel");
  if (taskPrefsBtn && taskPrefsPanel) {
    _syncTaskPrefsPanel();
    taskPrefsBtn.addEventListener("click", function(e) {
      e.stopPropagation();
      _closeViewBarPanels(taskPrefsPanel);
      var opening = taskPrefsPanel.hidden;
      if (opening) _syncTaskPrefsPanel();
      taskPrefsPanel.hidden = !opening;
      taskPrefsBtn.setAttribute("aria-expanded", opening ? "true" : "false");
    });
    taskPrefsPanel.addEventListener("click", function(e) {
      var opt = e.target.closest("[data-pref-key]");
      if (!opt) return;
      // Cada click solo alterna su propio check — sin esto, el listener de "cerrar al
      // hacer click fuera" (en document, más abajo) también se dispara por
      // el burbujeo y cierra el panel en cada toggle.
      e.stopPropagation();
      var key = opt.dataset.prefKey;
      taskPrefs[key] = !_taskPrefOn(key);
      saveTaskPrefs();
      applyTaskPrefs();
      _syncTaskPrefsPanel();
      renderTasks();
    });
  }

  // ── Close dropdowns on outside click ─────────────────────────
  document.addEventListener("click", function() {
    _closeViewBarPanels(null);
  });
})();

window.activateTodayView = activateTodayView;

/** Barra de filtros, formulario y rótulo de la vista, a la vista. */
function _mostrarControlesLista() {
  var listFilterRow = document.getElementById("list-filter-row");
  if (listFilterRow) listFilterRow.style.display = "";
  var taskFormEl = document.getElementById("task-form");
  if (taskFormEl) taskFormEl.style.display = "";
  var eyebrow = document.getElementById("view-eyebrow");
  if (eyebrow) eyebrow.textContent = t("view.eyebrow_tasks");
}


// ═══════════════════════════════════════════════════════════════
// ATAJOS DE TECLADO — MODAL DE AYUDA
// ═══════════════════════════════════════════════════════════════

function showShortcutsHelp() {
  const { overlay, box } = createModalBase();
  box.classList.add("modal-box-shortcuts");

  function row(keys, desc) {
    return '<div class="sc-row"><span class="sc-keys">' + keys + '</span>' +
           '<span class="sc-desc">' + desc + '</span></div>';
  }
  function group(title, rows) {
    return '<div class="sc-group"><div class="sc-group-title">' + title + '</div>' + rows + '</div>';
  }

  box.innerHTML =
    '<p class="modal-label">Atajos de teclado</p>' +
    '<div class="shortcuts-cols">' +
      group("General",
        row('<kbd>Ctrl</kbd>+<kbd>B</kbd>', 'Mostrar / ocultar sidebar') +
        row('<kbd>Ctrl</kbd>+<kbd>K</kbd>', 'Búsqueda global') +
        row('<kbd>Ctrl</kbd>+<kbd>,</kbd>', 'Ajustes') +
        row('<kbd>Ctrl</kbd>+<kbd>⇧</kbd>+<kbd>Espacio</kbd>', 'Captura rápida (al Inbox)')
      ) +
      group("En una tarea",
        row('<kbd>↑</kbd> <kbd>↓</kbd>', 'Navegar entre tareas') +
        row('<kbd>⏎</kbd> / <kbd>Espacio</kbd>', 'Expandir / colapsar tarea') +
        row('<kbd>E</kbd>', 'Editar texto de la tarea') +
        row('<kbd>D</kbd>', 'Marcar hecha / pendiente') +
        row('<kbd>⌫</kbd>', 'Eliminar tarea (con deshacer)') +
        row('<kbd>⎋</kbd>', 'Cerrar modal abierto')
      ) +
      group("Al crear tarea — sintaxis natural",
        row('<kbd>mañana</kbd> <kbd>hoy</kbd> <kbd>viernes</kbd>', 'Fecha límite') +
        row('<kbd>en 3 días</kbd> <kbd>15/3</kbd>', 'Fecha relativa o numérica') +
        row('<kbd>todos los lunes</kbd> <kbd>cada 2 días</kbd>', 'Recurrencia') +
        row('<kbd>#etiqueta</kbd>', 'Crear/asignar etiqueta') +
        row('<kbd>?</kbd>', 'Ver esta lista de atajos')
      ) +
    '</div>' +
    '<div class="modal-actions">' +
      '<button class="modal-btn modal-btn-confirm">Cerrar</button>' +
    '</div>';

  const btn = box.querySelector(".modal-btn-confirm");
  function doClose() { closeModal(overlay); }
  overlay._cancel = doClose;
  btn.addEventListener("click", doClose);
  setTimeout(function() { btn.focus(); }, 50);
}
window.showShortcutsHelp = showShortcutsHelp;

// ═══════════════════════════════════════════════════════════════
// BÚSQUEDA GLOBAL
// ═══════════════════════════════════════════════════════════════

// showGlobalSearch() vive en ./ui/search.js — aquí usamos openGlobalSearch()


window.navigateToTask = function(projectId, taskId) { return navigateToTask(projectId, taskId); };
function navigateToTask(projectId, taskId) {
  activateProject(projectId);
  // After render, flash-highlight the task
  requestAnimationFrame(function() {
    requestAnimationFrame(function() {
      const nodes = document.querySelectorAll("#task-list .task-item");
      nodes.forEach(function(node) {
        // match by text content approach: compare rendered text
        // We stored taskId in a data attr so let's find it via the visible list
      });
      // Expand and scroll to the task by searching the live DOM
      // We need to find it — inject data-task-id into rendered nodes
      const target = document.querySelector('[data-task-id="' + taskId + '"]');
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.add("task-highlight");
      setTimeout(function() { target.classList.remove("task-highlight"); }, 2000);
    });
  });
}

function saveAndRender() {
  saveProjects();
  renderTasks();
  renderSidebar();
  if (openDetailTaskId) _renderTaskDetail();
}

/**
 * Guarda y repinta SOLO el panel de detalle.
 *
 * Para lo que vive únicamente ahí — las subtareas — llamar a
 * saveAndRender() reconstruía además la lista y el sidebar entero, que no
 * muestran nada derivado de las subtareas: los contadores del sidebar son
 * de tareas, y la fila no tiene indicador de subtareas. Era trabajo tirado
 * y se notaba como un salto de toda la interfaz.
 */
function saveAndRenderDetail() {
  saveProjects();
  if (openDetailTaskId) _renderTaskDetail();
  // El panel no repinta la lista, pero marcar o añadir una subtarea cambia
  // el anillo de la casilla en la fila: se retoca solo ese.
  var abierta = _getOpenDetailTask();
  if (abierta && taskList) {
    taskList.querySelectorAll('[data-task-id="' + abierta.task.id + '"] .task-toggle-wrap, [data-hoy-task-id="' + abierta.task.id + '"] .task-toggle-wrap')
      .forEach(function(wrap) { _pintarAnilloSubtareas(wrap, abierta.task); });
    // Igual con el clip de enlaces tras el título.
    taskList.querySelectorAll('[data-task-id="' + abierta.task.id + '"] .task-text, [data-hoy-task-id="' + abierta.task.id + '"] .today-text')
      .forEach(function(el) { _pintarIndicadorEnlaces(el, abierta.task); });
  }
}

// ─── PERSISTENCIA ────────────────────────────────────────────

/** Muestra el modal de cuota llena con botón de exportar workspace. */
function _showQuotaModal() {
  var { overlay, box } = createModalBase();
  box.innerHTML =
    '<p class="modal-label" style="color:var(--c-danger,#ef4444)">⚠ ' + t("quota.title") + '</p>' +
    '<p style="font-size:0.88rem;color:var(--text-secondary);line-height:1.6;margin-bottom:1.2rem">' +
      t("quota.body") +
    '</p>' +
    '<div class="modal-actions">' +
      '<button class="modal-btn modal-btn-confirm" id="_quota-export">' + t("quota.export_btn") + '</button>' +
      '<button class="modal-btn modal-btn-cancel" id="_quota-close">' + t("quota.close_btn") + '</button>' +
    '</div>';

  if (window.lucide) lucide.createIcons({ nodes: [box] });

  overlay._cancel = function() { closeModal(overlay); };
  box.querySelector("#_quota-close").addEventListener("click", function() { closeModal(overlay); });
  box.querySelector("#_quota-export").addEventListener("click", function() {
    closeModal(overlay);
    exportBtn.click();
  });
}

/**
 * El estado que viaja a la nube, construido en un único sitio.
 *
 * Los siete puntos que llaman a `scheduleSave` pasaban los campos sueltos
 * y en el mismo orden; centralizarlo aquí hace que añadir uno sea una
 * línea en vez de siete, y evita que unos envíen más que otros.
 */
function _workspace() {
  return { projects: projects, sections: sections, habits: habits, activity: actividad };
}

/** Persiste las notas y, si ya se unieron con la nube, las sube. */
function saveNotas() {
  notas = purgarLapidas(notas);
  const ok = safeLsSet(NOTAS_KEY, JSON.stringify(notas), _showQuotaModal);
  if (!ok) return;
  if (_notasSincronizadas) window.AnsoSync?.scheduleSaveNotas?.(notas);
}

/**
 * Llegan las notas de la nube (la primera lectura o un cambio de otro
 * dispositivo): se UNEN con las de aquí, nota a nota, y si el resultado
 * no es lo que hay en la nube (aquí había alguna más nueva o que la nube
 * no tiene), se sube. Las de antes de iniciar sesión se quedan en la
 * cuenta: unir nunca tira una nota.
 * @param {any[]} remotas
 * @param {boolean} primera
 */
function _syncOnNotas(remotas, primera) {
  var deLaNube = purgarLapidas(sanitizeNotas(remotas));
  var unidas = purgarLapidas(unirNotas(notas, deLaNube));
  var cambian = firmaNotas(unidas) !== firmaNotas(notas);
  notas = unidas;
  safeLsSet(NOTAS_KEY, JSON.stringify(notas), _showQuotaModal);
  _notasSincronizadas = true;
  if (firmaNotas(unidas) !== firmaNotas(deLaNube)) window.AnsoSync?.scheduleSaveNotas?.(notas);
  if (cambian && typeof window._repintarNotas === "function") window._repintarNotas();
  void primera;
}

/** Persiste el registro de actividad y programa la subida. Espejo de saveHabits(). */
function saveActividad() {
  const ok = safeLsSet(ACTIVITY_KEY, JSON.stringify(actividad), _showQuotaModal);
  if (!ok) return;
  var user = window.AnsoSync?.getUser?.() ?? null;
  if (user) _saveAccountCache(user.uid);
  window.AnsoSync?.scheduleSave?.(_workspace());
}

/**
 * Apunta (o anula) en el registro un completado de tarea. Se llama desde
 * _logCompletado, por donde pasan TODOS los caminos que completan una.
 */
function _registrarTarea(task, done) {
  if (done) {
    var lista = null;
    projects.some(function(p) {
      if ((p.tasks || []).indexOf(task) >= 0) { lista = p; return true; }
      return false;
    });
    actividad = registrarCompletado(actividad, {
      tipo: "tarea", ref: task.id, texto: task.text,
      lista: lista ? (lista.id === INBOX_ID ? t("sidebar.inbox") : lista.name) : "",
      color: lista && lista.color ? lista.color : "",
    });
  } else {
    actividad = anularCompletado(actividad, "tarea", task.id, null);
  }
  saveActividad();
}

/** Igual para un hábito, en el día que se marca (puede ser uno pasado). */
function _registrarHabito(habit, dia, done) {
  actividad = done
    ? registrarCompletado(actividad, { tipo: "habito", ref: habit.id, texto: habit.name, dia: dia })
    : anularCompletado(actividad, "habito", habit.id, dia);
  saveActividad();
}

/**
 * Persiste los hábitos en local y programa la subida a la nube.
 * Espejo de `saveSections()`.
 */
function saveHabits() {
  const ok = safeLsSet(HABITS_KEY, JSON.stringify(habits), _showQuotaModal);
  if (!ok) return;
  var user = window.AnsoSync?.getUser?.() ?? null;
  if (user) _saveAccountCache(user.uid);
  // El argumento afirma que la lista local es la verdad, aunque quede
  // vacía: el usuario acaba de tocarla. Sin esto, borrar el último
  // hábito no viajaría nunca a los demás dispositivos.
  window.AnsoSync?.scheduleSave?.(_workspace(true));
}

function saveProjects() {
  const ok = safeLsSet(PROJECTS_KEY, JSON.stringify(projects), _showQuotaModal);
  if (!ok) return;
  const now = new Date().toISOString();
  localStorage.setItem(METADATA_KEY, JSON.stringify({ lastSavedAt: now }));
  var user = window.AnsoSync?.getUser?.() ?? null;
  if (user) _saveAccountCache(user.uid);
  window.AnsoSync?.scheduleSave?.(_workspace());
  if (window.AnsoNotif?.scheduleTaskReminders) {
    window.AnsoNotif.scheduleTaskReminders(projects);
  }
}


function saveTaskPrefs() {
  localStorage.setItem(TASK_PREFS_KEY, JSON.stringify(taskPrefs));
}

function applyTaskPrefs() {
  document.body.classList.toggle("tasks-compact", taskPrefs.compactView === true);
}

// Los 4 de detalle vienen encendidos por defecto: "on" es cualquier valor
// salvo `false` explícito — mismo criterio que sus guardas en el render de
// filas.
function _taskPrefOn(key) {
  return taskPrefs[key] !== false;
}

function _syncTaskPrefsPanel() {
  var panel = document.getElementById("task-prefs-panel");
  if (!panel) return;
  panel.querySelectorAll("[data-pref-key]").forEach(function(b) {
    var on = _taskPrefOn(b.dataset.prefKey);
    b.classList.toggle("task-prefs-opt--active", on);
    b.setAttribute("aria-checked", on ? "true" : "false");
  });
}

function saveSections() {
  const ok = safeLsSet(SECTIONS_KEY, JSON.stringify(sections), _showQuotaModal);
  if (!ok) return;
  const now = new Date().toISOString();
  localStorage.setItem(METADATA_KEY, JSON.stringify({ lastSavedAt: now }));
  var user = window.AnsoSync?.getUser?.() ?? null;
  if (user) _saveAccountCache(user.uid);
  window.AnsoSync?.scheduleSave?.(_workspace());
}

// initializeTheme() / applyTheme() viven en ./ui/theme.js

// ── AUTO BACKUP SYSTEM ──────────────────────────────────────────
const AUTO_BACKUP_PREFIX = "autoBackup_";
const MAX_AUTO_BACKUPS = 10; // Mantener máximo 10 backups automáticos
const AUTO_BACKUP_INTERVAL_DAYS = 2; // Cada 2 días

function saveAutoBackup() {
  const now = new Date();
  const dateStr = _localDateISO(now); // YYYY-MM-DD en hora local
  const key = AUTO_BACKUP_PREFIX + dateStr;
  const data = {
    projects: projects,
    activeProjectId: activeProjectId,
    timestamp: now.toISOString(),
    version: "auto-backup"
  };
  // El auto-backup falla silenciosamente si no hay espacio — no molestamos
  // al usuario con el modal de cuota en un proceso en segundo plano.
  const ok = safeLsSet(key, JSON.stringify(data), function() {});
  if (!ok) return;
  cleanOldAutoBackups();
}

function cleanOldAutoBackups() {
  const keys = Object.keys(localStorage).filter(k => k.startsWith(AUTO_BACKUP_PREFIX));
  if (keys.length <= MAX_AUTO_BACKUPS) return;

  // Ordenar por fecha descendente (más reciente primero)
  keys.sort((a, b) => {
    const dateA = new Date(a.replace(AUTO_BACKUP_PREFIX, ''));
    const dateB = new Date(b.replace(AUTO_BACKUP_PREFIX, ''));
    return dateB - dateA;
  });

  // Eliminar los más antiguos, dejando solo MAX_AUTO_BACKUPS
  const toDelete = keys.slice(MAX_AUTO_BACKUPS);
  toDelete.forEach(k => localStorage.removeItem(k));
}

function checkAutoBackup() {
  const lastBackupKey = localStorage.getItem("lastAutoBackup");
  if (!lastBackupKey) {
    // Primer backup
    saveAutoBackup();
    localStorage.setItem("lastAutoBackup", new Date().toISOString());
    return;
  }

  const lastBackupDate = new Date(lastBackupKey);
  const now = new Date();
  const daysSinceLastBackup = (now - lastBackupDate) / (1000 * 60 * 60 * 24);

  if (daysSinceLastBackup >= AUTO_BACKUP_INTERVAL_DAYS) {
    saveAutoBackup();
    localStorage.setItem("lastAutoBackup", now.toISOString());
  }
}

// ── INITIALIZATION ──────────────────────────────────────────────
window.addEventListener("load", function() {
  loadProjects();
  renderSidebar();
  renderTasks();
  initializeTheme();
  checkAutoBackup(); // Verificar backup automático al cargar
});
// ── SIDEBAR COLAPSAR/EXPANDIR (solo escritorio) ─────────────────
(function () {
  const COLLAPSED_KEY = "anso-sidebar-collapsed";
  const sidebarEl        = document.querySelector(".sidebar");
  const mainPanel        = document.getElementById("main-panel");
  const collapseBtn      = document.getElementById("sidebar-collapse-btn");
  // Rail colapsado (v1): marca y avatar despliegan; buscar/Hoy/Inbox navegan.
  const railExpand       = document.getElementById("sidebar-rail-expand");
  const railAvatar       = document.getElementById("sidebar-rail-avatar");
  const railSearch       = document.getElementById("sidebar-rail-search");
  const railToday        = document.getElementById("sidebar-rail-today");
  const railHabits       = document.getElementById("sidebar-rail-habits");
  const railActivity     = document.getElementById("sidebar-rail-activity");
  const railNotas        = document.getElementById("sidebar-rail-notas");
  const railInbox        = document.getElementById("sidebar-rail-inbox");

  function aplicarPlegado(collapsed) {
    sidebarEl.classList.toggle("sidebar-collapsed", collapsed);
    mainPanel.classList.toggle("sidebar-is-collapsed", collapsed);
    if (collapsed) syncSidebarRail();
  }

  // El ancho ya se animaba, pero el contenido cambiaba de golpe: al plegar
  // desaparecía antes de estrecharse y al desplegar aparecía entero y se
  // estrujaba mientras la columna crecía. Ahora, al plegar, el contenido se
  // desvanece primero y luego se estrecha; al desplegar, la columna crece
  // con el contenido invisible y a su ancho final (se descubre, no se
  // estruja) y aparece cuando ya hay sitio. Un segundo clic a medias
  // termina el anterior al instante y arranca el nuevo.
  var plegadoEnCurso = [];
  // Estado al que va, no el que se ve: a mitad de un plegado la clase aún no
  // ha cambiado, y un segundo Ctrl+B tiene que invertir el destino.
  var plegadoDestino = sidebarEl ? sidebarEl.classList.contains("sidebar-collapsed") : false;
  function cortarPlegado() {
    plegadoEnCurso.forEach(function(a) { a.cancel(); });
    plegadoEnCurso = [];
    sidebarEl.classList.remove("sidebar-desplegando");
  }

  function setSidebarCollapsed(collapsed, sinAnimar) {
    if (!sidebarEl || !mainPanel) return;
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    plegadoDestino = collapsed;
    cortarPlegado();
    var quieto = sinAnimar
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || window.matchMedia("(max-width: 768px)").matches
      || sidebarEl.classList.contains("sidebar-collapsed") === collapsed;
    if (quieto) { aplicarPlegado(collapsed); return; }

    var contenido = Array.prototype.filter.call(sidebarEl.children, function(el) {
      return !el.classList.contains("sidebar-rail");
    });
    var rail = sidebarEl.querySelector(".sidebar-rail");
    function fundir(els, de, a, opciones) {
      els.forEach(function(el) {
        plegadoEnCurso.push(el.animate([{ opacity: de }, { opacity: a }], Object.assign({ fill: "both" }, opciones)));
      });
    }

    if (collapsed) {
      fundir(contenido, 1, 0, { duration: 110, easing: "ease-in" });
      var salida = plegadoEnCurso[plegadoEnCurso.length - 1];
      salida.onfinish = function() {
        if (plegadoEnCurso.indexOf(salida) === -1) return;
        cortarPlegado();
        aplicarPlegado(true);
        if (rail) fundir([rail], 0, 1, { duration: 200, delay: 120, easing: "ease-out" });
      };
    } else {
      if (rail) fundir([rail], 1, 0, { duration: 90, easing: "ease-in" });
      var fuera = plegadoEnCurso[plegadoEnCurso.length - 1];
      var desplegar = function() {
        cortarPlegado();
        sidebarEl.classList.add("sidebar-desplegando");
        aplicarPlegado(false);
        fundir(contenido, 0, 1, { duration: 200, delay: 170, easing: "ease-out" });
        var entrada = plegadoEnCurso[plegadoEnCurso.length - 1];
        entrada.onfinish = function() {
          if (plegadoEnCurso.indexOf(entrada) === -1) return;
          cortarPlegado();
        };
      };
      if (fuera) fuera.onfinish = function() { if (plegadoEnCurso.indexOf(fuera) !== -1) desplegar(); };
      else desplegar();
    }
  }
  window.toggleSidebarCollapsed = function() {
    if (sidebarEl) setSidebarCollapsed(!plegadoDestino);
  };

  if (collapseBtn)    collapseBtn.addEventListener("click",    function () { setSidebarCollapsed(true); });
  if (railExpand)     railExpand.addEventListener("click",     function () { setSidebarCollapsed(false); });
  if (railAvatar)     railAvatar.addEventListener("click",     function () { setSidebarCollapsed(false); });
  if (railSearch)     railSearch.addEventListener("click",     function () { openGlobalSearch(); });
  if (railToday)      railToday.addEventListener("click",      function () { activateTodayView(); });
  if (railHabits)     railHabits.addEventListener("click",     function () { activateHabitsView(); });
  if (railActivity)   railActivity.addEventListener("click",   function () { activateActivityView(); });
  if (railNotas)      railNotas.addEventListener("click",      function () { activateNotesView(); });
  if (railInbox)      railInbox.addEventListener("click",      function () { activateProject(INBOX_ID); });

  // Restaurar estado solo en escritorio
  if (window.innerWidth > 768) {
    if (localStorage.getItem(COLLAPSED_KEY) === "1") setSidebarCollapsed(true, true);
  }
})();

// ═══════════════════════════════════════════════════════════════
// CLOUD SYNC CALLBACKS
// ═══════════════════════════════════════════════════════════════

// ─── Claves por cuenta ────────────────────────────────────────
// Cada usuario tiene su propio espacio en localStorage:
//   anso-projects-{uid}, anso-sections-{uid}, anso-meta-{uid},
//   antask-habits-{uid}
// Las claves anónimas (sin uid) son exclusivas del modo local.

function _acctKey(uid)      { return PROJECTS_KEY + "-" + uid; }
function _acctSectKey(uid)  { return SECTIONS_KEY + "-" + uid; }
function _acctMetaKey(uid)  { return METADATA_KEY + "-" + uid; }
function _acctHabitsKey(uid){ return HABITS_KEY + "-" + uid; }
function _acctActKey(uid)   { return ACTIVITY_KEY + "-" + uid; }

function _saveAccountCache(uid) {
  var now = new Date().toISOString();
  safeLsSet(_acctKey(uid),       JSON.stringify(projects), _showQuotaModal);
  safeLsSet(_acctSectKey(uid),   JSON.stringify(sections), _showQuotaModal);
  safeLsSet(_acctHabitsKey(uid), JSON.stringify(habits),   _showQuotaModal);
  safeLsSet(_acctActKey(uid),    JSON.stringify(actividad), _showQuotaModal);
  safeLsSet(_acctMetaKey(uid), JSON.stringify({ lastSavedAt: now }), _showQuotaModal);
}

var _syncWasConnected = false;

function _syncOnAuthChange(user) {
  _updateProfileMenu(user);
  if (!user && _syncWasConnected) {
    _clearLocalData();
  }
  _syncWasConnected = Boolean(user);
}

function _clearLocalData() {
  // Al cerrar sesión: limpiamos el espacio anónimo para que no contamine
  // el siguiente login. Los datos de la cuenta quedan en anso-projects-{uid}
  // y en la nube — no se pierden.
  projects          = [];
  sections          = [];
  habits            = [];
  actividad         = [];
  notas             = [];
  _notasSincronizadas = false;
  activeProjectId   = null;
  activeView        = "project";
  _marcarVistaHoy(false);

  // localStorage del espacio anónimo
  localStorage.removeItem(PROJECTS_KEY);
  localStorage.removeItem(SECTIONS_KEY);
  localStorage.removeItem(HABITS_KEY);
  localStorage.removeItem(ACTIVITY_KEY);
  localStorage.removeItem(NOTAS_KEY);
  localStorage.removeItem(METADATA_KEY);
  localStorage.removeItem(ACTIVE_KEY);

  // El Inbox es estructural — siempre debe existir. Recrearlo tras el clear.
  ensureInbox();

  // Reset visual completo (panel vacío + sidebar repintada).
  activateProject(null);
}

function _updateProfileMenu(user) {
  var pfSigninBtn    = document.getElementById("pf-signin-btn");
  var pfSyncUser     = document.getElementById("pf-sync-user");
  var pfSyncSep      = document.getElementById("pf-sync-sep");
  var pfSyncName     = document.getElementById("pf-sync-name");
  var pfSignoutBtn   = document.getElementById("pf-signout-btn");
  var pfAvatar       = document.getElementById("profile-avatar");
  var pfAvatarTop    = document.getElementById("profile-avatar-top");
  var settingsAvatar = document.getElementById("settings-avatar");
  var pfName         = document.getElementById("profile-name");
  var pfNameTop      = document.getElementById("profile-name-top");
  var settingsName   = document.getElementById("settings-name");
  var pfSub          = document.getElementById("profile-sub");
  var pfSubTop       = document.getElementById("profile-sub-top");
  var settingsSub    = document.getElementById("settings-sub");
  var settingsSigninBtn         = document.getElementById("settings-signin-btn");
  var settingsSigninAppleBtn    = document.getElementById("settings-signin-apple-btn");
  var settingsSigninEmailBtn    = document.getElementById("settings-signin-email-btn");
  var settingsSigninPasswordBtn = document.getElementById("settings-signin-password-btn");
  var settingsSyncUser          = document.getElementById("settings-sync-user");

  if (pfSyncSep)   pfSyncSep.hidden   = false;
  if (pfSigninBtn) pfSigninBtn.hidden = Boolean(user);
  if (pfSyncUser)  pfSyncUser.hidden  = !user;
  if (settingsSigninBtn)         settingsSigninBtn.hidden         = Boolean(user);
  if (settingsSigninAppleBtn)    settingsSigninAppleBtn.hidden    = Boolean(user) || !appleDisponible();
  // En la app nativa no: el enlace del correo abriría el navegador, no la app.
  if (settingsSigninEmailBtn)    settingsSigninEmailBtn.hidden    = Boolean(user) || esNativo();
  if (settingsSigninPasswordBtn) settingsSigninPasswordBtn.hidden = Boolean(user);
  if (settingsSyncUser)          settingsSyncUser.hidden          = !user;
  // Borrar la cuenta solo tiene sentido con una abierta.
  var settingsDeleteRow = document.getElementById("settings-delete-account-row");
  if (settingsDeleteRow) settingsDeleteRow.hidden = !user;

  // Valores base según el modo (cuenta Google vs. local).
  var baseName, baseInitial;
  // El saludo de Hoy usa el nombre del perfil y, si no hay, el de la cuenta.
  _nombreCuenta = user && user.displayName ? user.displayName.trim().split(/\s+/)[0] : "";
  if (user) {
    baseInitial = user.displayName ? user.displayName.charAt(0).toUpperCase() : (user.email ? user.email.charAt(0).toUpperCase() : "☁");
    baseName = user.displayName || user.email || t("profile.user_default");
    if (pfSub)      pfSub.innerHTML     = '<span class="profile-sync-dot"></span>' + t("profile.synced");
    if (pfSubTop)   pfSubTop.textContent = user.email || user.displayName || t("profile.sync_active");
    if (settingsSub) settingsSub.textContent = user.email || user.displayName || t("profile.sync_active");
    if (pfSyncName) pfSyncName.textContent = user.email || user.displayName || "";
    if (pfSignoutBtn) pfSignoutBtn.addEventListener("click", function() { window.AnsoSync?.signOut?.(); });
  } else {
    baseInitial = "A";
    baseName = "antrack";
    if (pfSub)       pfSub.textContent       = t("profile.local");
    if (pfSubTop)    pfSubTop.textContent    = t("profile.local_storage");
    if (settingsSub) settingsSub.textContent = t("profile.local_storage");
  }

  // El nombre local tiene prioridad. La inicial queda de reserva: se ve
  // mientras carga el dibujo y si el estilo no llega a cargar.
  var name  = (userProfile.name && userProfile.name.trim()) || baseName;
  var avatarValue = name ? name.charAt(0).toUpperCase() : baseInitial;

  var avatares = [
    pfAvatar, pfAvatarTop, settingsAvatar,
    // La pestaña «Perfil» de la barra inferior lleva el mismo avatar: en el
    // handoff ese destino se identifica por la cara, no por un icono.
    document.getElementById("bnav-avatar"),
    // En modo simple la barra inferior enseña Ajustes con el mismo avatar.
    document.getElementById("bnav-avatar-ajustes"),
    document.getElementById("sidebar-rail-avatar"),
  ];
  avatares.forEach(function(el) { _applyAvatar(el, avatarValue, null); });
  _pintarAvatarDibujado(avatares, avatarValue);
  if (pfName)       pfName.textContent       = name;
  if (settingsName) settingsName.textContent = name;
  if (pfNameTop) pfNameTop.textContent = name;
}

// El menú de perfil móvil se construye como HTML: copia lo que tenga el
// avatar de la sidebar (la inicial escapada o el <img> ya generado).
function _avatarDibujado() {
  var el = document.getElementById("profile-avatar");
  return Boolean(el && el.classList.contains("avatar-dibujado"));
}
function _avatarHtml() {
  var el = document.getElementById("profile-avatar");
  return el ? el.innerHTML : "A";
}

function _applyAvatar(el, value, uri) {
  if (!el) return;
  el.classList.toggle("avatar-dibujado", Boolean(uri));
  if (!uri) { el.textContent = value; return; }
  var img = document.createElement("img");
  img.src = uri;
  img.alt = "";
  el.replaceChildren(img);
}

// La semilla vive solo en el perfil local (no entra en la exportación JSON).
function _pintarAvatarDibujado(avatares, avatarValue) {
  if (!userProfile.avatarSeed) {
    userProfile.avatarSeed = nuevaSemillaAvatar();
    saveProfile();
  }
  var seed = userProfile.avatarSeed;
  cargarGeneradorAvatar().then(function(pintar) {
    // Quieto siempre a la vista; animado solo con el ratón encima del botón
    // que lo lleva (ver avatarAnimable en utils/avatar.js: el animado
    // constante costaba ~11 % de CPU con la app en reposo).
    var uri = pintar(seed);
    var animado = pintar(seed, true);
    avatares.forEach(function(el) {
      _applyAvatar(el, avatarValue, uri);
      var img = el && el.querySelector("img");
      if (img) avatarAnimable(el.closest("button, .settings-account-row") || el, img, uri, animado);
    });
  }).catch(function() { /* sin estilo: se queda la inicial */ });
}

function saveProfile() {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(userProfile)); } catch (_) {}
}

// Modal de edición del perfil local: el avatar y el nombre. El avatar se
// elige entre caras generadas (Clay); «Otras caras» saca otra tanda y la
// elegida se queda siempre la primera para no perderla al barajar.
var AVATARES_POR_TANDA = 8;
function showProfileModal() {
  var { overlay, box } = createModalBase();

  box.classList.add("modal-box-v1");
  box.innerHTML =
    modalHead(t("profile.edit_title"), "user-round") +
    '<div class="modal-body">' +
      '<div class="profile-avatar-picker">' +
        '<div class="profile-avatar-picker-head">' +
          '<span class="profile-avatar-picker-label" id="profile-avatar-label">' + escHtml(t("profile.avatar")) + '</span>' +
          '<button type="button" class="settings-btn profile-avatar-shuffle"><i data-lucide="shuffle"></i><span>' + escHtml(t("profile.avatar_shuffle")) + '</span></button>' +
        '</div>' +
        '<div class="profile-avatar-grid" role="radiogroup" aria-labelledby="profile-avatar-label"></div>' +
      '</div>' +
      '<label class="profile-avatar-picker-label" for="profile-name-input">' + escHtml(t("profile.name_label")) + '</label>' +
      '<input class="modal-input profile-name-input" id="profile-name-input" type="text" maxlength="40"' +
        ' placeholder="' + escHtml(t("profile.name_placeholder")) + '"' +
        ' value="' + escHtml(userProfile.name || "") + '" autocomplete="off"/>' +
    '</div>' +
    '<div class="modal-foot">' +
      '<button type="button" class="modal-btn modal-btn-cancel profile-cancel">' + t("modal.cancel") + '</button>' +
      '<button type="button" class="modal-btn modal-btn-confirm profile-save">' + t("modal.save") + '</button>' +
    '</div>';
  if (window.lucide) window.lucide.createIcons({ nodes: [box] });

  var nameInput = box.querySelector('.profile-name-input');
  var grid = box.querySelector('.profile-avatar-grid');
  var semillaElegida = userProfile.avatarSeed || nuevaSemillaAvatar();
  var candidatas = [];

  function pintarCandidatas() {
    grid.replaceChildren();
    candidatas.forEach(function(semilla, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "profile-avatar-option avatar-dibujado";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-label", t("profile.avatar_option").replace("{n}", String(i + 1)));
      b.dataset.seed = semilla;
      b.addEventListener("click", function() { elegir(semilla, false); });
      grid.appendChild(b);
    });
    cargarGeneradorAvatar().then(function(pintar) {
      pintarAvatar = pintar;
      grid.querySelectorAll(".profile-avatar-option").forEach(function(b) {
        var img = document.createElement("img");
        img.alt = "";
        b.replaceChildren(img);
      });
      elegir(semillaElegida, false);
    }).catch(function() { /* sin estilo: quedan los discos vacíos */ });
    elegir(semillaElegida, false);
  }

  // Solo la cara elegida se mueve (y solo con el diálogo abierto): ocho
  // animadas a la vez costaban lo mismo que ocho avatares en la barra.
  var pintarAvatar = null;
  function elegir(semilla, enfocar) {
    semillaElegida = semilla;
    grid.querySelectorAll(".profile-avatar-option").forEach(function(b) {
      var si = b.dataset.seed === semilla;
      b.setAttribute("aria-checked", String(si));
      b.tabIndex = si ? 0 : -1;
      if (si && enfocar) b.focus();
      var img = b.querySelector("img");
      if (img && pintarAvatar) {
        var src = pintarAvatar(b.dataset.seed, si && avatarPuedeMoverse());
        if (img.getAttribute("src") !== src) img.src = src;
      }
    });
  }

  function nuevaTanda() {
    candidatas = [semillaElegida];
    while (candidatas.length < AVATARES_POR_TANDA) candidatas.push(nuevaSemillaAvatar());
    pintarCandidatas();
  }

  // Flechas para moverse entre caras, como en un grupo de radios.
  grid.addEventListener("keydown", function(e) {
    var paso = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 })[e.key];
    if (!paso) return;
    e.preventDefault();
    var i = candidatas.indexOf(semillaElegida);
    elegir(candidatas[(i + paso + candidatas.length) % candidatas.length], true);
  });
  box.querySelector('.profile-avatar-shuffle').addEventListener('click', nuevaTanda);
  nuevaTanda();

  function save() {
    userProfile.name = nameInput.value.trim();
    userProfile.avatarSeed = semillaElegida;
    // Limpia el emoji que hubiera guardado de antes: sin selector no habría
    // forma de quitarlo y el avatar se quedaría clavado.
    userProfile.icon = "";
    saveProfile();
    _updateProfileMenu(window.AnsoSync?.getUser?.() ?? null);
    closeModal(overlay);
  }

  overlay._cancel = function() { closeModal(overlay); };
  box.querySelector('.profile-cancel').addEventListener('click', function() { closeModal(overlay); });
  box.querySelector('.modal-head-close').addEventListener('click', function() { closeModal(overlay); });
  box.querySelector('.profile-save').addEventListener('click', save);

  nameInput.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') { e.preventDefault(); save(); }
  });

  setTimeout(function() { nameInput.focus(); nameInput.select(); }, 50);
}
window.showProfileModal = showProfileModal;

// Expuesta para que doSignIn() (sections-and-profile.js, otro módulo) pueda
// forzar un repintado tras un login fallido — sin esto, si algo dejaba el
// menú de perfil en un estado "conectado" que no correspondía al usuario
// real de Firebase, no había forma de corregirlo desde fuera hasta el
// siguiente onAuthStateChanged (que con un login fallido puede no llegar).
window._updateProfileMenu = _updateProfileMenu;

/** ¿Tiene algún proyecto de la lista al menos una tarea real? */
function _hasRealTasks(list) {
  return Array.isArray(list) && list.some(function(p) {
    return p && Array.isArray(p.tasks) && p.tasks.length > 0;
  });
}

/**
 * ¿Hay algo que perder en este espacio de trabajo?
 *
 * Cuenta tareas Y hábitos. Antes las comparaciones de "quién gana" al
 * sincronizar miraban solo `p.tasks.length`, así que un dispositivo con
 * tareas pero sin hábitos se declaraba "con contenido", ganaba el
 * desempate y subía `habits: []`. Como en mergeHabits() es el remoto
 * quien decide QUÉ hábitos existen, esa lista vacía los borraba en
 * todos los dispositivos.
 *
 * @param {any[]} proyectos
 * @param {any[]} [habitos]
 * @returns {boolean}
 */
function _tieneContenido(proyectos, habitos) {
  return _hasRealTasks(proyectos) || (Array.isArray(habitos) && habitos.length > 0);
}

/**
 * Impide que un dispositivo sin hábitos borre los de la nube al subir.
 *
 * Una lista vacía no significa "he borrado todos mis hábitos", significa
 * casi siempre "aquí nunca hubo ninguno" — un portátil recién estrenado,
 * por ejemplo. Antes de subir, si este dispositivo no tiene ninguno y la
 * nube sí, se adoptan los de la nube en vez de aplastarlos.
 *
 * Contrapartida asumida, la misma que ya acepta mergeLogs(): borrar
 * TODOS los hábitos en un dispositivo no viaja a otro que aún los tenga,
 * que los reintroduciría. Se prefiere eso a perderlos: vaciar la lista
 * entera es rarísimo y se deshace en un minuto; perder meses de racha,
 * no.
 *
 * @param {{habits?: any[]}|null} cloudData
 * @param {string|null} uid
 */
function _noPisarHabitosDeLaNube(cloudData, uid) {
  if (habits.length > 0) return;
  if (!cloudData || !Array.isArray(cloudData.habits) || cloudData.habits.length === 0) return;
  habits = sanitizeHabits(cloudData.habits);
  try {
    localStorage.setItem(HABITS_KEY, JSON.stringify(habits));
    if (uid) localStorage.setItem(_acctHabitsKey(uid), JSON.stringify(habits));
  } catch (e) { /* cuota llena: el guardado normal ya avisa */ }
}

/**
 * Antes de subir lo local, une el registro de actividad de la nube: subir
 * el local tal cual pisaría los completados de otros dispositivos (el
 * guardado reemplaza el campo entero).
 * @param {{activity?: any[]}|null} cloudData
 */
function _unirActividadDeLaNube(cloudData) {
  if (!cloudData || !Array.isArray(cloudData.activity)) return;
  actividad = unirActividad(actividad, sanitizeActividad(cloudData.activity));
  try { localStorage.setItem(ACTIVITY_KEY, JSON.stringify(actividad)); } catch (e) { /* el guardado normal avisa */ }
}

/**
 * Tareas creadas en este dispositivo que ni la nube ni la caché de la
 * cuenta conocen todavía.
 *
 * Firebase se carga aparte (ver sync-loader.js) y la sesión tarda unos
 * segundos en resolverse. Lo que se crea en ese rato se guarda en local
 * pero no en la caché de la cuenta, porque saveProjects() aún no ve al
 * usuario. Al conectar, la nube o esa caché sustituían a `projects` y la
 * tarea desaparecía: «la primera que creo al abrir no se crea».
 *
 * @param {string} uid
 * @param {any[]|undefined} remoteProjects
 * @returns {{projectId: string, task: any}[]}
 */
function _tareasSinSubir(uid, remoteProjects) {
  var conocidas = {};
  var cache = [];
  try { cache = JSON.parse(localStorage.getItem(_acctKey(uid)) || "[]"); } catch (e) { cache = []; }
  [cache, remoteProjects || []].forEach(function(lista) {
    lista.forEach(function(p) {
      (p && Array.isArray(p.tasks) ? p.tasks : []).forEach(function(tk) { if (tk && tk.id) conocidas[tk.id] = true; });
    });
  });
  var nuevas = [];
  projects.forEach(function(p) {
    p.tasks.forEach(function(tk) { if (!conocidas[tk.id]) nuevas.push({ projectId: p.id, task: tk }); });
  });
  return nuevas;
}

/**
 * Vuelve a meter esas tareas en su lista (o en el Inbox si la lista ya no
 * existe), en el mismo orden, y las guarda y sube.
 * @param {{projectId: string, task: any}[]} nuevas
 */
function _recolocarTareasSinSubir(nuevas) {
  if (!nuevas.length) return;
  for (var i = nuevas.length - 1; i >= 0; i--) {
    var n = nuevas[i];
    var destino = projects.find(function(p) { return p.id === n.projectId; }) ||
      projects.find(function(p) { return p.id === INBOX_ID; });
    if (!destino || destino.tasks.some(function(tk) { return tk.id === n.task.id; })) continue;
    destino.tasks.unshift(n.task);
  }
  saveProjects();
  renderSidebar();
  renderTasks();
}

function _syncOnFirstConnect(cloudData) {
  var user = window.AnsoSync?.getUser?.() ?? null;
  if (!user) return;
  var uid = user.uid;

  // ── ¿Tiene esta cuenta caché propio en este dispositivo? ──────
  var hasAccountCache = localStorage.getItem(_acctKey(uid)) !== null;

  if (hasAccountCache) {
    // Lo creado antes de que la sesión estuviera lista, antes de que la
    // nube o la caché sustituyan lo que hay en memoria.
    var sinSubir = _tareasSinSubir(uid, cloudData && cloudData.projects);
    _primerContactoCuenta(cloudData, uid);
    _recolocarTareasSinSubir(sinSubir);
    return;
  }
  _primerContactoSinCache(cloudData, uid);
}

/** Primera conexión en un dispositivo que ya usó esta cuenta. */
function _primerContactoCuenta(cloudData, uid) {
  // Dispositivo ya usado con esta cuenta → comparar caché vs nube
  if (!cloudData || !Array.isArray(cloudData.projects)) {
    // Nube vacía → subir caché local
    try {
      projects = JSON.parse(localStorage.getItem(_acctKey(uid)) || "[]").map(sanitizeProject);
      sections = JSON.parse(localStorage.getItem(_acctSectKey(uid)) || "[]");
      habits   = sanitizeHabits(JSON.parse(localStorage.getItem(_acctHabitsKey(uid)) || "[]"));
      actividad = sanitizeActividad(JSON.parse(localStorage.getItem(_acctActKey(uid)) || "[]"));
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
      localStorage.setItem(SECTIONS_KEY, JSON.stringify(sections));
      localStorage.setItem(HABITS_KEY,   JSON.stringify(habits));
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(actividad));
      renderSidebar(); renderTasks();
    } catch(e) {}
    window.AnsoSync?.scheduleSave?.(_workspace());
    return;
  }
  var cachedMeta = JSON.parse(localStorage.getItem(_acctMetaKey(uid)) || "null");
  var localTime  = cachedMeta && cachedMeta.lastSavedAt ? new Date(cachedMeta.lastSavedAt).getTime() : 0;
  var cloudTime  = cloudData.updatedAt ? cloudData.updatedAt.toMillis() : 0;
  var cachedProjects  = JSON.parse(localStorage.getItem(_acctKey(uid)) || "[]");
  var cachedHabits    = JSON.parse(localStorage.getItem(_acctHabitsKey(uid)) || "[]");
  var cloudHasContent = _tieneContenido(cloudData.projects, cloudData.habits);
  var localHasContent = _tieneContenido(cachedProjects, cachedHabits);

  // Una caché local VACÍA con marca de tiempo más reciente no debe ganar
  // nunca a datos reales de la nube: solo dice "aquí no se guardó nada
  // desde entonces", no "esto es lo correcto". Sin esta excepción, un
  // dispositivo recién limpiado que cachea su vacío se queda sordo a la
  // nube para siempre, aunque tenga todas las tareas esperando ahí.
  if (cloudTime >= localTime || (cloudHasContent && !localHasContent)) {
    _syncApplyRemote(cloudData, uid);
  } else {
    // Caché local más reciente → restaurar y subir
    try {
      projects = JSON.parse(localStorage.getItem(_acctKey(uid)) || "[]").map(sanitizeProject);
      sections = JSON.parse(localStorage.getItem(_acctSectKey(uid)) || "[]");
      habits   = sanitizeHabits(JSON.parse(localStorage.getItem(_acctHabitsKey(uid)) || "[]"));
      actividad = sanitizeActividad(JSON.parse(localStorage.getItem(_acctActKey(uid)) || "[]"));
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
      localStorage.setItem(SECTIONS_KEY, JSON.stringify(sections));
      localStorage.setItem(HABITS_KEY,   JSON.stringify(habits));
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(actividad));
      renderSidebar(); renderTasks();
    } catch(e) {}
    _noPisarHabitosDeLaNube(cloudData, uid);
    _unirActividadDeLaNube(cloudData);
    window.AnsoSync?.scheduleSave?.(_workspace());
  }
  return;
}

/** Primera conexión con esta cuenta en este dispositivo. */
function _primerContactoSinCache(cloudData, uid) {
  // ── Primera vez con esta cuenta en este dispositivo ───────────
  // Solo cuenta como "datos anónimos" si hay tareas reales.
  // Proyectos vacíos auto-creados (Inbox) no deben disparar el modal de conflicto.
  // Y tampoco las tareas y hábitos de muestra que se siembran al estrenar
  // la app: no son datos de nadie, así que si es lo único que hay se
  // adopta la nube sin preguntar en vez de abrir el modal de conflicto.
  var hasAnonymousData = _tieneContenido(projects, habits) && !soloHayMuestra(projects, habits);

  if (!cloudData || !Array.isArray(cloudData.projects)) {
    // Sin datos en la nube → inicializar caché con lo que haya en local
    _saveAccountCache(uid);
    if (projects.length > 0) window.AnsoSync?.scheduleSave?.(_workspace());
    return;
  }

  if (!hasAnonymousData) {
    // Sin datos locales → usar nube directamente
    _syncApplyRemote(cloudData, uid);
    return;
  }

  // ── Posible conflicto: hay datos locales Y datos en la nube ───
  // Si los timestamps son muy cercanos, es probablemente la misma sesión
  // (caso: usuario ya tenía cuenta y es la primera vez tras esta actualización)
  var anonMeta   = loadMetadata();
  var anonTime   = anonMeta.lastSavedAt ? new Date(anonMeta.lastSavedAt).getTime() : 0;
  var cloudTime2 = cloudData.updatedAt ? cloudData.updatedAt.toMillis() : 0;

  if (Math.abs(cloudTime2 - anonTime) < 15000) {
    // Menos de 15 s de diferencia → misma sesión, usar la más reciente
    if (cloudTime2 >= anonTime) _syncApplyRemote(cloudData, uid);
    else {
      _noPisarHabitosDeLaNube(cloudData, uid);
      _unirActividadDeLaNube(cloudData);
      _saveAccountCache(uid);
      window.AnsoSync?.scheduleSave?.(_workspace());
    }
    return;
  }

  // Diferencia significativa → preguntar al usuario
  _showSyncConflictModal(cloudData, uid);
}

function _showSyncConflictModal(cloudData, uid) {
  var localCount = projects.length;
  var cloudCount = Array.isArray(cloudData.projects) ? cloudData.projects.length : 0;
  var { overlay, box } = createModalBase();

  var bodyKey = "sync.conflict_body_" +
    (localCount === 1 ? "one_" : "other_") +
    (cloudCount === 1 ? "one"   : "other");
  var conflictBody = t(bodyKey)
    .replace("{local}", String(localCount))
    .replace("{cloud}", String(cloudCount));

  box.innerHTML =
    '<p class="modal-label">' + t("sync.conflict_title") + '</p>' +
    '<p style="font-size:0.88rem;color:var(--text-secondary);margin-bottom:1.2rem;line-height:1.55">' + conflictBody + '</p>' +
    '<div class="modal-actions" style="flex-direction:column;gap:0.5rem">' +
      '<button type="button" class="modal-btn modal-btn-confirm" id="_sc-cloud">' + t("sync.use_cloud") + '</button>' +
      '<button type="button" class="modal-btn modal-btn-cancel" id="_sc-local">' + t("sync.use_local") + '</button>' +
    '</div>';

  // No se puede cerrar con Escape — el usuario debe elegir
  overlay._cancel = null;

  box.querySelector("#_sc-cloud").addEventListener("click", function() {
    closeModal(overlay);
    // Elección explícita: aquí sí se descarta lo local, historiales incluidos.
    _syncApplyRemote(cloudData, uid, { reemplazar: true });
  });

  box.querySelector("#_sc-local").addEventListener("click", function() {
    closeModal(overlay);
    // "Usar lo local" habla de las TAREAS, que es lo que compara el
    // diálogo y lo único que enseña. No es permiso para tirar unos
    // hábitos que este dispositivo ni siquiera tiene.
    _noPisarHabitosDeLaNube(cloudData, uid);
      _unirActividadDeLaNube(cloudData);
    _saveAccountCache(uid);
    window.AnsoSync?.scheduleSave?.(_workspace());
  });
}

/**
 * @param {{projects: any[], sections?: any[], habits?: any[]}} remote
 * @param {any} remoteUpdatedAt
 */
function _syncOnRemoteChange(remote, remoteUpdatedAt) {
  var user = window.AnsoSync?.getUser?.() ?? null;
  var uid  = user ? user.uid : null;
  var remoteProjects = remote.projects;

  // Igual que en la primera conexión: si lo que llega de la nube es más
  // viejo que la última vez que este dispositivo guardó, se ignora. Sin
  // esto, un dispositivo que sube por error un estado antiguo (p.ej. tras
  // arrancar con la caché offline de Firestore desactualizada) pisaba sin
  // avisar los datos buenos de cualquier otro dispositivo conectado.
  if (uid && remoteUpdatedAt && typeof remoteUpdatedAt.toMillis === "function") {
    var cachedMeta = JSON.parse(localStorage.getItem(_acctMetaKey(uid)) || "null");
    var localTime  = cachedMeta && cachedMeta.lastSavedAt ? new Date(cachedMeta.lastSavedAt).getTime() : 0;
    // Mismo motivo que en _syncOnFirstConnect: un local vacío con marca de
    // tiempo reciente no debe silenciar datos reales de la nube para siempre.
    var localEmptyButNewer = remoteUpdatedAt.toMillis() < localTime &&
      _hasRealTasks(remoteProjects) && !_hasRealTasks(projects);
    if (remoteUpdatedAt.toMillis() < localTime && !localEmptyButNewer) {
      console.warn("AnsoSync: cambio remoto descartado por ser más antiguo que el local");
      return;
    }
  }

  _syncApplyRemote(remote, uid);
}

/**
 * Vuelca en local lo que llega de la nube.
 *
 * Recibe el objeto entero y no los campos sueltos: son cinco puntos de
 * llamada y, con la firma posicional, cada campo nuevo obligaba a
 * tocarlos todos (mismo motivo que en `scheduleSave`).
 *
 * @param {{projects: any[], sections?: any[], habits?: any[]}} remote
 * @param {string|null} uid
 */
/**
 * @param {{projects: any[], sections?: any[], habits?: any[]}} remote
 * @param {string|null} uid
 * @param {{reemplazar?: boolean}} [opts] — `reemplazar` descarta el estado
 *   local en vez de fundirlo. Solo para cuando el usuario ha elegido
 *   explícitamente "usar la nube" en el modal de conflicto: ahí fundir
 *   sería desobedecer lo que acaba de pedir.
 */
async function _syncApplyRemote(remote, uid, opts) {
  try {
    var cleanProjects = (remote.projects || []).map(sanitizeProject);
    var remoteSections = remote.sections;
    // Los hábitos pueden no venir: un cliente con la versión anterior no
    // los escribe. `undefined` significa "no sé nada de esto", que no es
    // lo mismo que "está vacío" — en ese caso se deja lo que haya en
    // local en vez de borrarlo.
    var remoteHabits = null;
    if (Array.isArray(remote.habits)) {
      remoteHabits = sanitizeHabits(remote.habits);
      // Los historiales se UNEN, no se pisan: si este dispositivo marcó un
      // día que el snapshot todavía no lleva, pisarlo borraría la marca y
      // rompería una racha. Qué hábitos existen lo sigue mandando el
      // remoto — ver mergeHabits() para el detalle y su contrapartida.
      if (!(opts && opts.reemplazar)) {
        remoteHabits = mergeHabits(habits, remoteHabits);
      }
    }

    // Actividad: se UNE por id (lo anulado gana), salvo que el usuario haya
    // elegido explícitamente quedarse con la nube.
    var remoteAct = null, actividadDifiere = false;
    if (Array.isArray(remote.activity)) {
      var deLaNube = sanitizeActividad(remote.activity);
      remoteAct = (opts && opts.reemplazar) ? deLaNube : unirActividad(actividad, deLaNube);
      var firma = function(lista) { return lista.map(function(e) { return e.id + (e.anulado ? "x" : ""); }).sort().join(","); };
      actividadDifiere = firma(remoteAct) !== firma(deLaNube);
    }

    // Write to localStorage first — if this throws we haven't touched memory yet.
    localStorage.removeItem(PROJECTS_KEY);
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(cleanProjects));
    if (Array.isArray(remoteSections)) {
      localStorage.setItem(SECTIONS_KEY, JSON.stringify(remoteSections));
    }
    if (remoteHabits) {
      localStorage.setItem(HABITS_KEY, JSON.stringify(remoteHabits));
    }
    if (remoteAct) localStorage.setItem(ACTIVITY_KEY, JSON.stringify(remoteAct));

    // Commit to memory only after successful persistence.
    projects = cleanProjects;
    ensureInbox();
    if (Array.isArray(remoteSections)) sections = remoteSections;
    if (remoteHabits) habits = remoteHabits;
    if (remoteAct) actividad = remoteAct;

    if (uid) _saveAccountCache(uid);
    // Este dispositivo tenía completados que la nube aún no: se suben. Con
    // la unión, el otro dispositivo recibe lo mismo que ya tiene y no
    // vuelve a subir, así que no hay ida y vuelta infinita.
    if (actividadDifiere && uid) window.AnsoSync?.scheduleSave?.(_workspace());

    renderSidebar();
    // Sin condición: renderTasks() ya decide solo qué pintar —la vista
    // Hoy, el Inbox, o vaciar la lista si no hay proyecto—. Antes esto
    // estaba detrás de un `if (getActiveProject())`, y en Hoy NO hay
    // proyecto activo: los datos de la nube entraban en memoria y en
    // localStorage, pero la pantalla se quedaba con lo de antes. El
    // usuario veía cero hábitos teniéndolos ya cargados, y de ahí a
    // "se me han borrado" y a tocar cosas que sí destruyen hay un paso.
    renderTasks();
  } catch (e) {
    console.warn("AnsoSync: error aplicando cambios remotos:", e);
  }
}

// ─── ARRANQUE ────────────────────────────────────────────────
// Se ejecuta al final del fichero (no justo tras declarar el DOM) para que
// todas las const/let de nivel superior que usan las funciones de render
// (TASK_FILTERS, currentQuery, etc.) ya estén inicializadas.
try { initializeTheme(); } catch(e) { console.error("initializeTheme error:", e); }
// En «Automático», la app cambia sola si el dispositivo pasa a oscuro (o a
// claro) con ella abierta. El selector de Ajustes se resincroniza.
try { watchSystemTheme(function() { if (window.syncThemeSeg) window.syncThemeSeg(); }); } catch(e) { console.error("watchSystemTheme error:", e); }
try { initializeAccent(); } catch(e) { console.error("initializeAccent error:", e); }
// Al cambiar la sesión o el estado de Pro: el color guardado vuelve (o se
// queda en oliva) y la barra lateral pone o quita el candado de Actividad.
onCambioPro(function () {
  try { initializeAccent(); } catch(e) { console.error("initializeAccent error:", e); }
  try { renderSidebar(); } catch(e) { console.error("renderSidebar error:", e); }
});
try { initializeMode(); } catch(e) { console.error("initializeMode error:", e); }
try { applyTaskPrefs(); } catch(e) { console.error("applyTaskPrefs error:", e); }
try { applyRowStyle(); } catch(e) { console.error("applyRowStyle error:", e); }
try { renderSidebar(); } catch(e) { console.error("renderSidebar error:", e); }
// Vista por defecto: "Hoy" (ya no se muestra la pantalla de estado vacío).
// Sólo se restaura una lista/proyecto si fue abierto explícitamente (hay una
// clave ACTIVE_KEY guardada y ese proyecto aún existe). En cualquier otro caso
// —incluido el arranque limpio o el "modo simple"— entramos directos en Hoy.
try {
  var _bootActive = localStorage.getItem(ACTIVE_KEY);
  if (_bootActive && projects.some(function(p) { return p.id === _bootActive; })) {
    activateProject(_bootActive);
  } else {
    activateTodayView();
  }
} catch(e) { console.error("boot view error:", e); }
try { _updateProfileMenu(window.AnsoSync?.getUser?.() ?? null); } catch(e) { console.error("_updateProfileMenu error:", e); }
