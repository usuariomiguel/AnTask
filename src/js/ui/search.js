// ═══════════════════════════════════════════════════════════════
// Búsqueda global — paleta de comandos (maqueta «hormiga», #buscar)
//
// Filtros Todo · Tareas · Notas · Listas con su cuenta (Tab los recorre),
// resultados por grupos —tareas, notas, listas y las hechas al final— y
// la primera fila marcada para abrirla con Enter.
//
// El módulo no conoce el estado de la app: recibe los datos y la
// navegación por callbacks. Se abre desde el botón «Buscar» de la barra
// lateral, Ctrl+K y la lupa del móvil con la misma API.
// ═══════════════════════════════════════════════════════════════

import { createModalBase, closeModal } from "./modal.js";
import { escHtml } from "../utils/html.js";
import { t } from "../i18n/index.js";

/**
 * @typedef {Object} SearchDeps
 * @property {() => Array<any>} getProjects
 * @property {(projectId: string, taskId: string) => void} onNavigateToTask
 * @property {() => Array<any>} [getNotas]   Notas vivas (sin las borradas).
 * @property {(notaId: string) => void} [onOpenNota]
 * @property {(projectId: string) => void} [onOpenList]
 * @property {(project: any) => string} [colorDe]      Color de la lista.
 * @property {(iso: string) => string} [fechaDe]       «Hoy», «vie 20 jul»…
 * @property {(project: any) => string} [anilloDe]     El anillo de la barra lateral (HTML).
 * @property {() => string} [hormiga]                  La hormiga del pie (HTML).
 * @property {string} [locale]
 */

/** Grupos en el orden en que salen. */
const GRUPOS = ["tareas", "notas", "listas", "hechas"];

/** Filtros: cada uno enseña uno o varios grupos. */
const FILTROS = [
  { id: "todo",   grupos: GRUPOS },
  { id: "tareas", grupos: ["tareas", "hechas"] },
  { id: "notas",  grupos: ["notas"] },
  { id: "listas", grupos: ["listas"] },
];

/** Cuántas filas por grupo con «Todo»; con un filtro concreto, hasta TOPE. */
const MAX_EN_TODO = { tareas: 6, notas: 3, listas: 3, hechas: 3 };
const TOPE = 50;
/** Sin nada escrito, «Todo» abre con las primeras pendientes (como v1). */
const MAX_REPOSO = 7;

/**
 * Texto buscable de una nota: el cuerpo sin las marcas internas de las
 * casillas («- [ ] », «- [x] » y el « {t:id}» de las pasadas a tarea).
 * @param {string} body
 */
function textoNota(body) {
  return String(body || "")
    .replace(/^- \[[ xX]\] /gm, "")
    .replace(/\s\{t:[\w-]+\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Trocito del texto alrededor de lo encontrado, para enseñar por qué sale
 * una nota cuyo título no lo dice.
 * @param {string} texto
 * @param {string} q
 */
function fragmento(texto, q) {
  const at = norm(texto).indexOf(norm(q));
  if (at < 0) return texto.slice(0, 60);
  // Unas palabras antes de lo encontrado, empezando en una palabra entera.
  let ini = Math.max(0, at - 16);
  if (ini > 0) {
    const espacio = texto.indexOf(" ", ini);
    ini = espacio > -1 && espacio < at ? espacio + 1 : ini;
  }
  const fin = at + q.length + 40;
  return (ini > 0 ? "…" : "") + texto.slice(ini, fin) + (fin < texto.length ? "…" : "");
}

/**
 * Normaliza para comparar: minúsculas y sin diacríticos, como el
 * `norm()` de v1. Así "titulacion" encuentra "titulación".
 * @param {string} s
 */
function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Envuelve los matches en `<mark>` para resaltar. Escapa HTML. */
function highlightMatch(text, q) {
  const safe = escHtml(text);
  if (!q) return safe;
  // Se busca sobre el texto normalizado pero se resalta sobre el
  // original: si no, "titulacion" no marcaría nada en "titulación".
  const base = norm(safe);
  const needle = norm(q);
  let out = "";
  let i = 0;
  for (;;) {
    const at = base.indexOf(needle, i);
    if (at === -1 || !needle) { out += safe.slice(i); break; }
    out += safe.slice(i, at) + '<mark class="search-hl">' +
           safe.slice(at, at + needle.length) + "</mark>";
    i = at + needle.length;
  }
  return out;
}

/**
 * Todo lo que se puede encontrar, por grupos y sin recortar.
 * Las tareas casan por su texto y su nota; las listas, por el nombre.
 * Con `q` vacío no hay búsqueda: cada grupo trae lo suyo para hojear.
 * @param {SearchDeps} deps
 * @param {string} q
 */
function buscar(deps, q) {
  const nq = norm(q);
  const casa = function (s) { return !nq || norm(s).includes(nq); };
  const proyectos = (deps.getProjects() || []).filter(function (p) { return !p.archived; });
  const tareas = [], hechas = [];
  proyectos.forEach(function (project) {
    (project.tasks || []).forEach(function (task) {
      if (!casa(task.text) && !(nq && norm(task.comment || "").includes(nq))) return;
      (task.done ? hechas : tareas).push({ task: task, project: project });
    });
  });
  const notas = (typeof deps.getNotas === "function" ? (deps.getNotas() || []) : [])
    .filter(function (n) { return casa(n.title) || (nq && norm(textoNota(n.body)).includes(nq)); });
  const listas = proyectos.filter(function (p) { return casa(p.name); });
  return {
    tareas: tareas.map(function (r) { return Object.assign({ tipo: "tarea" }, r); }),
    hechas: hechas.map(function (r) { return Object.assign({ tipo: "tarea" }, r); }),
    notas: notas.map(function (n) { return { tipo: "nota", nota: n }; }),
    listas: listas.map(function (p) { return { tipo: "lista", project: p }; }),
  };
}

/** Fecha corta de una nota: «lun» esta semana, «12 dic» antes. */
function fechaNota(iso, locale) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const dias = (Date.now() - d.getTime()) / 86400000;
  return dias < 6
    ? d.toLocaleDateString(locale, { weekday: "short" }).replace(".", "")
    : d.toLocaleDateString(locale, { day: "numeric", month: "short" }).replace(".", "");
}

/**
 * Abre el modal de búsqueda global.
 *
 * @param {SearchDeps} deps
 */
export function showGlobalSearch(deps) {
  const { overlay, box } = createModalBase();
  const locale = deps.locale || "es-ES";

  // Paleta tipo "spotlight": overlay superior, la lupa con el campo sin
  // borde y la píldora Esc, los filtros, los resultados y el pie.
  overlay.classList.add("modal-overlay--top", "modal-overlay--buscar");
  box.className = "modal-box modal-box-search";
  box.innerHTML =
    '<div class="search-head">' +
      '<i data-lucide="search" class="search-head-ico"></i>' +
      // Patrón combobox: el input mantiene el foco y `aria-activedescendant`
      // apunta a la fila activa, así un lector de pantalla la anuncia al
      // moverse con las flechas sin que el foco salte de sitio.
      '<input class="search-input" type="text" maxlength="100" autocomplete="off"' +
        ' role="combobox" aria-expanded="true" aria-controls="search-results"' +
        ' aria-autocomplete="list" aria-label="' + t("sidebar.search") + '"' +
        ' placeholder="' + t("search.placeholder") + '" />' +
      '<button type="button" class="search-esc" aria-label="' + t("modal.close") + '">Esc</button>' +
    '</div>' +
    '<div class="search-filtros" role="tablist" aria-label="' + t("search.filters_aria") + '">' +
      FILTROS.map(function (f) {
        return '<button type="button" class="search-filtro" role="tab" data-filtro="' + f.id + '" tabindex="-1">' +
          escHtml(t("search.f_" + f.id)) + '<span class="search-filtro-n"></span></button>';
      }).join("") +
    '</div>' +
    '<div id="search-results" class="search-results" role="listbox" aria-label="' + t("search.results_aria") + '"></div>' +
    '<div class="search-foot">' +
      '<span class="search-foot-hint"><kbd>↑</kbd><kbd>↓</kbd>' + escHtml(t("search.hint_move")) + '</span>' +
      '<span class="search-foot-hint"><kbd>↵</kbd>' + escHtml(t("search.hint_enter")) + '</span>' +
      '<span class="search-foot-hint"><kbd>Tab</kbd>' + escHtml(t("search.hint_filter")) + '</span>' +
      '<span class="search-foot-hormiga" aria-hidden="true"></span>' +
    '</div>';

  if (window.lucide) window.lucide.createIcons({ nodes: [box] });
  const hormiga = typeof deps.hormiga === "function" ? deps.hormiga() : "";
  if (hormiga) box.querySelector(".search-foot-hormiga").innerHTML = hormiga;

  const input   = box.querySelector(".search-input");
  const results = box.querySelector("#search-results");
  const esc     = box.querySelector(".search-esc");
  const botones = Array.from(box.querySelectorAll(".search-filtro"));

  /** @type {Array<any>} */
  let visibles = [];
  let sel = 0;
  let filtro = "todo";

  function doClose() { closeModal(overlay); }
  overlay._cancel = doClose;
  esc.addEventListener("click", doClose);

  function abrir(i) {
    const r = visibles[i];
    if (!r) return;
    doClose();
    if (r.tipo === "nota") {
      if (typeof deps.onOpenNota === "function") deps.onOpenNota(r.nota.id);
    } else if (r.tipo === "lista") {
      if (typeof deps.onOpenList === "function") deps.onOpenList(r.project.id);
    } else if (typeof deps.onNavigateToTask === "function") {
      deps.onNavigateToTask(r.project.id, r.task.id);
    }
  }

  /** Marca visualmente la fila activa y la deja a la vista. */
  function pintarSeleccion() {
    const filas = results.querySelectorAll(".search-result-item");
    filas.forEach(function (el, i) {
      const on = i === sel;
      el.classList.toggle("search-result-item--sel", on);
      el.setAttribute("aria-selected", on ? "true" : "false");
    });
    const activa = filas[sel];
    if (activa) {
      input.setAttribute("aria-activedescendant", activa.id);
      if (activa.scrollIntoView) activa.scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  /** La parte derecha de una tarea: «Hoy · ● Trabajo». */
  function ladoTarea(r) {
    const fecha = r.task.dueDate && typeof deps.fechaDe === "function"
      ? deps.fechaDe(r.task.dueDate) : t("search.no_date");
    const color = typeof deps.colorDe === "function" ? deps.colorDe(r.project) : "";
    return '<span class="search-result-fecha">' + escHtml(fecha) + ' ·</span>' +
      '<span class="search-result-punto" style="background:' + escHtml(color) + '"></span>' +
      '<span class="search-result-list">' + escHtml(r.project.name) + "</span>";
  }

  function fila(r, i, q) {
    const el = document.createElement("button");
    el.type = "button";
    el.id = "search-opt-" + i;
    el.setAttribute("role", "option");
    let izq = "", texto = "", der = "";
    if (r.tipo === "nota") {
      const n = r.nota;
      const titulo = n.title.trim() || textoNota(n.body).slice(0, 60) || t("notas.untitled");
      const enTitulo = !q || norm(titulo).includes(norm(q));
      el.className = "search-result-item search-result-nota";
      izq = '<span class="search-result-caja"><i data-lucide="notebook-pen"></i></span>';
      texto = highlightMatch(titulo, q) +
        (enTitulo ? "" : '<small class="search-result-frag">' + highlightMatch(fragmento(textoNota(n.body), q), q) + "</small>");
      der = '<span class="search-result-list">' + escHtml(n.archived ? t("notas.tab_archived") : fechaNota(n.updatedAt || n.createdAt, locale)) + "</span>";
    } else if (r.tipo === "lista") {
      const p = r.project;
      const hechas = (p.tasks || []).filter(function (x) { return x.done; }).length;
      el.className = "search-result-item search-result-lista";
      el.style.setProperty("--project-color", typeof deps.colorDe === "function" ? deps.colorDe(p) : "");
      izq = '<span class="search-result-caja">' + (typeof deps.anilloDe === "function" ? deps.anilloDe(p) : "") + "</span>";
      texto = highlightMatch(p.name, q);
      der = '<span class="search-result-list">' + hechas + "/" + (p.tasks || []).length + "</span>";
    } else {
      el.className = "search-result-item" + (r.task.done ? " search-result-done" : "");
      izq = '<span class="search-result-check"></span>';
      texto = highlightMatch(r.task.text, q);
      der = ladoTarea(r);
    }
    el.innerHTML = izq +
      '<span class="search-result-text">' + texto + "</span>" +
      '<span class="search-result-dcha">' + der + '<kbd class="search-result-enter" aria-hidden="true">↵</kbd></span>';
    // El ratón manda sobre el teclado: pasar por encima selecciona, para
    // que no haya dos "activos" a la vez.
    el.addEventListener("mouseenter", function () { sel = i; pintarSeleccion(); });
    el.addEventListener("click", function () { abrir(i); });
    return el;
  }

  function pintar() {
    const q = input.value.trim();
    const todo = buscar(deps, q);
    const def = FILTROS.find(function (f) { return f.id === filtro; });

    // Cuentas de los filtros: solo con algo escrito (sin búsqueda no hay
    // nada que contar).
    botones.forEach(function (b) {
      const f = FILTROS.find(function (x) { return x.id === b.dataset.filtro; });
      const n = f.grupos.reduce(function (s, g) { return s + todo[g].length; }, 0);
      const on = f.id === filtro;
      b.classList.toggle("search-filtro--on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.querySelector(".search-filtro-n").textContent = q ? String(n) : "";
    });

    visibles = [];
    results.innerHTML = "";
    const grupos = !q && filtro === "todo" ? ["tareas"] : def.grupos;
    grupos.forEach(function (g) {
      const tope = !q && filtro === "todo" ? MAX_REPOSO : filtro === "todo" ? MAX_EN_TODO[g] : TOPE;
      const filas = todo[g].slice(0, tope);
      if (!filas.length) return;
      const cab = document.createElement("p");
      cab.className = "search-group";
      cab.setAttribute("role", "presentation");
      cab.innerHTML = '<span>' + escHtml(t("search.g_" + g)) + '</span><span class="search-group-puntos"></span>';
      results.appendChild(cab);
      filas.forEach(function (r) {
        results.appendChild(fila(r, visibles.length, q));
        visibles.push(r);
      });
    });

    if (!visibles.length) {
      results.innerHTML = q
        ? '<p class="search-hint">' + escHtml(t("search.no_results")) + ' <em>' + escHtml(q) + "</em></p>"
        : '<p class="search-hint">' + escHtml(t("search.nothing")) + "</p>";
    } else if (window.lucide) {
      window.lucide.createIcons({ nodes: [results] });
    }
    sel = 0;
    pintarSeleccion();
  }

  function elegirFiltro(id) {
    if (id === filtro) return;
    filtro = id;
    pintar();
  }

  botones.forEach(function (b) {
    b.addEventListener("click", function () {
      elegirFiltro(b.dataset.filtro);
      input.focus();
    });
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { doClose(); return; }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      sel = Math.min(sel + 1, visibles.length - 1);
      pintarSeleccion();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      sel = Math.max(sel - 1, 0);
      pintarSeleccion();
    } else if (e.key === "Enter") {
      e.preventDefault();
      abrir(sel);
    } else if (e.key === "Tab") {
      // Tab recorre los filtros (Mayús+Tab hacia atrás) sin sacar el foco
      // del campo.
      e.preventDefault();
      const i = FILTROS.findIndex(function (f) { return f.id === filtro; });
      const paso = e.shiftKey ? FILTROS.length - 1 : 1;
      elegirFiltro(FILTROS[(i + paso) % FILTROS.length].id);
    }
    // El resto de teclas no salen del modal: fuera esperan los atajos
    // globales de la app y dispararían acciones sobre la lista de detrás.
    e.stopPropagation();
  });

  input.addEventListener("input", pintar);

  // Abre con contenido: las primeras tareas, no una caja vacía.
  pintar();
  setTimeout(function () { input.focus(); }, 50);
}
