// ═══════════════════════════════════════════════════════════════
// Notas — interfaz: la vista (tarjetas) y el editor de una nota.
//
// No guarda nada por su cuenta: todo pasa por el `ctx` que le da
// script.js (guardar, borrar, listas, tareas…), igual que la captura
// rápida. Las casillas viven en `body` como líneas «- [ ] texto», y si se
// pasaron a tarea llevan detrás « {t:ID}» con el id de la tarea.
// ═══════════════════════════════════════════════════════════════

import { createModalBase, closeModal } from "../ui/modal.js";
import { createSheetBase, closeSheet, sheetPick, deslizarParaCerrar } from "../ui/sheet.js";

const RE_CASILLA = /^- \[( |x|X)\] (.*?)(?:\s\{t:([\w-]+)\})?\s*$/;

/** Cierre del editor abierto (para cambiar de nota o salir de la vista). */
let cerrarActual = null;
/** Id de la nota abierta en el panel de PC (para marcar su tarjeta). */
let abiertaId = null;
/** Nota nueva abierta y aún sin guardar (vacía): se ve en la rejilla. */
let borrador = null;

/** Repinta en su sitio la tarjeta de una nota (al escribir en ella). */
function refrescarTarjeta(n, ctx) {
  const vieja = document.querySelector('.notas-vista [data-nota-id="' + (window.CSS && CSS.escape ? CSS.escape(n.id) : n.id) + '"]');
  if (!vieja) return;
  vieja.insertAdjacentHTML("afterend", tarjetaHtml(n, ctx));
  const nueva = vieja.nextElementSibling;
  vieja.remove();
  if (window.lucide) window.lucide.createIcons({ nodes: [nueva] });
}

/**
 * Cierra la nota abierta, si la hay, guardando lo pendiente.
 * @param {boolean} [sinRepintar] — al cambiar de vista o abrir una tarea,
 *   quien llama ya repinta.
 */
export function cerrarNotaAbierta(sinRepintar) {
  if (cerrarActual) cerrarActual(sinRepintar);
}

/**
 * Separa el cuerpo en texto libre y casillas.
 * @param {string} body
 * @returns {{texto: string, items: {done: boolean, text: string, taskId: string|null}[]}}
 */
export function trocear(body) {
  const texto = [];
  const items = [];
  String(body || "").split("\n").forEach(function (linea) {
    const m = linea.match(RE_CASILLA);
    if (m) items.push({ done: m[1] !== " ", text: m[2], taskId: m[3] || null });
    else texto.push(linea);
  });
  return { texto: texto.join("\n").replace(/\s+$/, ""), items: items };
}

/**
 * Lo contrario de trocear: el texto y, detrás, las casillas.
 * @param {string} texto
 * @param {{done: boolean, text: string, taskId: string|null}[]} items
 */
export function componer(texto, items) {
  const lineas = items
    .filter(function (it) { return it.text.trim() || it.taskId; })
    .map(function (it) {
      return "- [" + (it.done ? "x" : " ") + "] " + it.text.replace(/\n/g, " ").trim() + (it.taskId ? " {t:" + it.taskId + "}" : "");
    });
  const t = (texto || "").replace(/\s+$/, "");
  return t + (t && lineas.length ? "\n\n" : "") + lineas.join("\n");
}

/** «hoy», «ayer», «mié» o «3 dic». */
function fechaCorta(iso, ctx) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dia = new Date(d); dia.setHours(0, 0, 0, 0);
  const dif = Math.round((hoy - dia) / 864e5);
  const loc = ctx.lang === "en" ? "en-GB" : "es-ES";
  if (dif === 0) return ctx.t("date.today").toLowerCase();
  if (dif === 1) return ctx.t("date.yesterday").toLowerCase();
  if (dif > 1 && dif < 7) return d.toLocaleDateString(loc, { weekday: "short" }).replace(".", "");
  return d.toLocaleDateString(loc, { day: "numeric", month: "short" }).replace(".", "");
}

/** «Editada hoy, 9:12» / «Editada el 3 dic». */
function editada(iso, ctx) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const loc = ctx.lang === "en" ? "en-GB" : "es-ES";
  const hora = d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  const cuando = fechaCorta(iso, ctx);
  return ctx.t("notas.edited").replace("{when}", cuando).replace("{time}", hora);
}

/** «Creada el 18 nov» (con el año si no es este). */
function creadaEl(iso, ctx) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const loc = ctx.lang === "en" ? "en-GB" : "es-ES";
  const opts = d.getFullYear() === new Date().getFullYear()
    ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" };
  return ctx.t("notas.created").replace("{date}", d.toLocaleDateString(loc, opts).replace(".", ""));
}

/** ¿La casilla cuenta como hecha? La suya o la de su tarea. */
function hecha(it, ctx) {
  if (it.done) return true;
  if (!it.taskId) return false;
  const tk = ctx.tareaDe(it.taskId);
  return !!(tk && tk.task.done);
}

function hormigaSvg() {
  const h = document.querySelector(".capture-bar-hormiga");
  return h ? h.outerHTML.replace("capture-bar-hormiga", "nota-hormiga") : "";
}

/**
 * PC: desplegable anclado al botón, el mismo de «Lista» en el detalle de una
 * tarea (punto de color y ✓ en la elegida). Devuelve el id elegido, "" para
 * «Sin lista», o null si se cierra sin elegir.
 * @param {HTMLElement} ancla
 * @param {{value: string, label: string, color: string, active: boolean}[]} opciones
 * @param {(s: string) => string} esc
 * @returns {Promise<string|null>}
 */
function desplegableLista(ancla, opciones, esc) {
  return new Promise(function (resolve) {
    const pop = document.createElement("div");
    pop.className = "field-popover field-popover--narrow field-popover--fixed nota-popover";
    pop.setAttribute("role", "listbox");
    pop.innerHTML = '<div class="field-popover-list">' + opciones.map(function (o) {
      return '<button type="button" class="field-popover-row' + (o.active ? " active" : "") + '" data-v="' + esc(o.value) + '"' +
        ' role="option" aria-selected="' + o.active + '" style="--dot-color:' + esc(o.color) + '">' +
        '<span class="field-popover-row-dot"></span>' +
        '<span class="field-popover-row-label">' + esc(o.label) + "</span>" +
        (o.active ? '<i data-lucide="check"></i>' : "") +
      "</button>";
    }).join("") + "</div>";
    document.body.appendChild(pop);
    if (window.lucide) window.lucide.createIcons({ nodes: [pop] });

    // Debajo del botón (o encima si no cabe), sin salirse de la pantalla.
    const M = 8, r = ancla.getBoundingClientRect();
    pop.style.position = "fixed";
    pop.style.overflowY = "auto";
    const w = pop.offsetWidth || 220;
    pop.style.left = Math.max(M, Math.min(r.left, window.innerWidth - w - M)) + "px";
    const abajo = window.innerHeight - r.bottom - M, arriba = r.top - M;
    if (abajo >= Math.min(320, pop.scrollHeight) || abajo >= arriba) {
      pop.style.top = (r.bottom + 4) + "px";
      pop.style.maxHeight = Math.min(320, abajo) + "px";
    } else {
      pop.style.bottom = (window.innerHeight - r.top + 4) + "px";
      pop.style.maxHeight = Math.min(320, arriba) + "px";
    }
    ancla.setAttribute("aria-expanded", "true");

    function fin(v) {
      document.removeEventListener("mousedown", fuera, true);
      document.removeEventListener("keydown", tecla, true);
      ancla.setAttribute("aria-expanded", "false");
      pop.remove();
      resolve(v);
    }
    function fuera(e) { if (!pop.contains(e.target) && !ancla.contains(e.target)) fin(null); }
    function tecla(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fin(null); } }
    pop.addEventListener("click", function (e) {
      const b = e.target.closest("[data-v]");
      if (b) fin(b.dataset.v);
    });
    setTimeout(function () {
      document.addEventListener("mousedown", fuera, true);
      document.addEventListener("keydown", tecla, true);
    }, 0);
  });
}

/* ─────────────────────────── Vista ─────────────────────────── */

/** HTML de la tarjeta de una nota en la rejilla. */
function tarjetaHtml(n, ctx) {
  const esc = ctx.escHtml, t = ctx.t;
  const p = trocear(n.body);
  const titulo = n.title.trim() || (p.texto.split("\n")[0] || "").slice(0, 60) || t("notas.untitled");
  const textoPrevio = n.title.trim() ? p.texto : p.texto.split("\n").slice(1).join("\n");
  const lst = n.listId ? ctx.lista(n.listId) : null;
  const MAX = 5;
  const items = p.items.slice(0, MAX).map(function (it, i) {
    const ok = hecha(it, ctx);
    return '<li class="nota-item' + (ok ? " nota-item--ok" : "") + '">' +
      '<button type="button" class="nota-casilla" data-casilla="' + i + '" aria-pressed="' + ok + '" aria-label="' + esc(it.text) + '"><i data-lucide="check"></i></button>' +
      '<span class="nota-item-texto">' + esc(it.text) + "</span></li>";
  }).join("");
  return '<article class="nota-tarjeta' + (n.pinned ? " nota-tarjeta--fijada" : "") + (n.id === abiertaId ? " nota-tarjeta--abierta" : "") + '" data-nota-id="' + esc(n.id) + '" tabindex="0">' +
    (n.pinned ? '<span class="nota-cinta" aria-hidden="true"></span>' : "") +
    '<h3 class="nota-tit">' + esc(titulo) + "</h3>" +
    (textoPrevio.trim() ? '<p class="nota-texto">' + esc(textoPrevio.trim().slice(0, 280)) + "</p>" : "") +
    (items ? '<ul class="nota-items">' + items + "</ul>" : "") +
    (p.items.length > MAX ? '<p class="nota-mas">' + esc(t("notas.more").replace("{n}", String(p.items.length - MAX))) + "</p>" : "") +
    '<div class="nota-pie">' +
      (lst ? '<span class="nota-lista" style="--proj-color:' + esc(ctx.colorLista(lst)) + '">' + esc(lst.name) + "</span>" : "<span></span>") +
      "<span>" + esc(fechaCorta(n.updatedAt, ctx)) + "</span>" +
    "</div></article>";
}

/**
 * Pinta las tarjetas en `host` (el <ul> de la lista de tareas).
 * @param {HTMLElement} host
 * @param {any} ctx
 * @param {"notas"|"archivadas"} pestana
 */
export function pintarVista(host, ctx, pestana) {
  const esc = ctx.escHtml, t = ctx.t;
  const todas = ctx.notas().filter(function (n) { return !n.deleted; });
  // La nota nueva que se está escribiendo sale ya, aunque aún no se guarde.
  if (borrador && pestana !== "archivadas" && !todas.some(function (n) { return n.id === borrador.id; })) todas.unshift(borrador);
  const lista = todas
    .filter(function (n) { return pestana === "archivadas" ? n.archived : !n.archived; })
    .sort(function (a, b) { return (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0); });

  function tarjeta(n) { return tarjetaHtml(n, ctx); }

  function seccion(tituloSec, notas) {
    if (!notas.length) return "";
    return (tituloSec
      ? '<div class="hoy-section-head notas-cab"><span class="hoy-section-title">' + esc(tituloSec) + '</span><span class="hoy-section-rule"></span></div>'
      : "") +
      '<div class="notas-rejilla">' + notas.map(tarjeta).join("") + "</div>";
  }

  let html;
  if (!lista.length) {
    html = '<div class="notas-vacio">' + hormigaSvg() +
      "<p><b>" + esc(t(pestana === "archivadas" ? "notas.empty_archived" : "notas.empty")) + "</b></p>" +
      (pestana === "archivadas" ? "" : "<p>" + esc(t("notas.empty_hint")) + "</p>") + "</div>";
  } else if (pestana === "archivadas") {
    html = seccion("", lista);
  } else {
    const fijadas = lista.filter(function (n) { return n.pinned; });
    const resto = lista.filter(function (n) { return !n.pinned; });
    html = seccion(fijadas.length ? t("notas.pinned") : "", fijadas) +
      seccion(fijadas.length && resto.length ? t("notas.others") : "", resto);
  }

  const li = document.createElement("li");
  li.className = "notas-vista";
  li.innerHTML = html;
  host.appendChild(li);
  if (window.lucide) window.lucide.createIcons({ nodes: [li] });

  li.addEventListener("click", function (e) {
    const tarj = e.target.closest("[data-nota-id]");
    if (!tarj) return;
    const nota = ctx.notas().find(function (n) { return n.id === tarj.dataset.notaId; });
    if (!nota) return;
    const cas = e.target.closest("[data-casilla]");
    if (cas) {
      // Marcar desde la tarjeta, sin abrir la nota.
      const p = trocear(nota.body);
      const it = p.items[Number(cas.dataset.casilla)];
      if (!it) return;
      it.done = !hecha(it, ctx);
      if (it.taskId) ctx.marcarTarea(it.taskId, it.done);
      ctx.guardar(nota, { body: componer(p.texto, p.items) });
      ctx.repintar();
      return;
    }
    if (nota.id === abiertaId) { cerrarNotaAbierta(); return; }
    abrirNota(nota, ctx);
  });
  li.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    const tarj = e.target.closest("[data-nota-id]");
    if (!tarj || e.target !== tarj) return;
    const nota = ctx.notas().find(function (n) { return n.id === tarj.dataset.notaId; });
    if (nota) abrirNota(nota, ctx);
  });
}

/* ─────────────────────────── Editor ─────────────────────────── */

/**
 * Abre una nota (o una nueva, con `nota = null`). Se guarda sola mientras
 * se escribe; una nota nueva que se cierra vacía no se crea.
 * @param {any|null} nota
 * @param {any} ctx
 */
/**
 * Trocea un texto pegado en líneas para casillas: quita las viñetas
 * («- », «• », «1. ») y la casilla («[ ]», «[x]», que la deja hecha) y
 * descarta las líneas vacías. `marca` dice si la línea traía viñeta o
 * casilla (para saber si lo pegado era una lista).
 * @param {string} pegado
 * @returns {{hecha: boolean, marca: boolean, text: string}[]}
 */
export function trocearPegado(pegado) {
  const CASILLA = /^\s*(?:[-*•]\s+)?\[([ xX]?)\]\s*/;
  const VINETA = /^\s*(?:[-*•·]|\d+[.)])\s+/;
  return pegado.split(/\r?\n|\r/).map(function (l) {
    const m = CASILLA.exec(l);
    return {
      hecha: !!(m && /x/i.test(m[1])),
      marca: !!m || VINETA.test(l),
      text: l.replace(CASILLA, "").replace(VINETA, "").trim(),
    };
  }).filter(function (l) { return l.text; });
}

export function abrirNota(nota, ctx) {
  // PC: la nota se abre en su propia ventana (si el navegador lo deja).
  if (!ctx.esMovil() && ctx.abrirEnVentana && ctx.abrirEnVentana(nota ? nota.id : null)) return;
  const esc = ctx.escHtml, t = ctx.t;
  const nueva = !nota;
  let actual = nota ? Object.assign({}, nota) : ctx.notaNueva();
  let creada = !nueva;
  const p = trocear(actual.body);
  let texto = p.texto;
  let items = p.items;

  // Otra nota abierta: se guarda y se cierra antes (sin repintar: lo hace
  // esta al abrirse).
  if (cerrarActual) cerrarActual(true, true);

  // Móvil: hoja desde abajo. PC: la columna derecha, como el detalle de
  // una tarea (ctx.panelNota la abre y devuelve el hueco vacío).
  const movil = ctx.esMovil();
  const panel = movil ? null : ctx.panelNota.abrir();
  const base = panel ? null : (movil ? createSheetBase() : createModalBase());
  const overlay = base ? base.overlay : null;
  const caja = panel || (movil ? base.sheet : base.box);
  caja.classList.add("nota-editor");
  if (!movil && !panel) caja.classList.add("modal-box");
  let cerrada = false;
  let timer = null;
  // En PC el panel es siempre el mismo elemento: los oyentes de esta nota se
  // quitan al retirarla, o se sumaban uno por nota abierta (borrar pedía
  // confirmar tantas veces como notas se hubieran abierto).
  const oyentes = new AbortController();
  const sig = { signal: oyentes.signal };
  abiertaId = panel ? actual.id : null;
  borrador = nueva ? actual : null;

  function vacia() {
    return !actual.title.trim() && !texto.trim() && !items.some(function (it) { return it.text.trim(); });
  }

  function guardarYa() {
    clearTimeout(timer);
    timer = null;
    if (!creada && vacia()) return;
    const cambios = { title: actual.title, body: componer(texto, items), listId: actual.listId, pinned: actual.pinned, archived: actual.archived };
    actual = ctx.guardar(actual, cambios);
    creada = true;
    if (borrador) borrador = null;
    refrescarTarjeta(actual, ctx);
    pintarMeta();
    const g = caja.querySelector(".nota-ed-guardada");
    if (g) { g.classList.remove("nota-ed-guardada--si"); void g.offsetWidth; g.classList.add("nota-ed-guardada--si"); }
  }
  function programar() {
    clearTimeout(timer);
    timer = setTimeout(guardarYa, 400);
  }

  /** Quita el editor de la pantalla (hoja, modal o panel). */
  function retirar(paraOtra) {
    cerrada = true;
    if (cerrarActual === cerrar) cerrarActual = null;
    abiertaId = null;
    borrador = null;
    oyentes.abort();
    if (panel) {
      // Si se abre otra nota, el panel se queda abierto y solo se vacía.
      ctx.panelNota.cerrar(!!paraOtra);
    } else {
      (movil ? closeSheet : closeModal)(overlay);
    }
  }
  function cerrar(sinRepintar, paraOtra) {
    if (cerrada) return;
    if (timer) guardarYa();
    retirar(paraOtra);
    if (!sinRepintar) ctx.repintar();
  }
  cerrarActual = cerrar;
  if (overlay) overlay._cancel = function () { cerrar(); };
  // Móvil: deslizar la hoja hacia abajo la cierra (y guarda), como tocar fuera.
  if (movil) deslizarParaCerrar(caja, function () { cerrar(); });
  // En el panel no hay velo: Esc lo cierra desde dentro.
  function alEsc(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); } }
  if (panel) caja.addEventListener("keydown", alEsc, sig);

  function filaItem(it, i) {
    const ok = hecha(it, ctx);
    const tk = it.taskId ? ctx.tareaDe(it.taskId) : null;
    const accion = tk
      ? '<span class="nota-ed-entarea"><i data-lucide="calendar-check"></i>' + esc(t("notas.in_list").replace("{list}", ctx.nombreLista(tk.project))) + "</span>"
      : (it.text.trim() && !ok ? '<button type="button" class="nota-ed-atarea" data-atarea="' + i + '"><i data-lucide="arrow-right"></i>' + esc(t("notas.to_task")) + "</button>" : "");
    return '<li class="nota-ed-item' + (ok ? " nota-ed-item--ok" : "") + '" data-i="' + i + '">' +
      '<button type="button" class="nota-casilla" data-marcar="' + i + '" aria-pressed="' + ok + '" aria-label="' + esc(it.text || t("notas.add_item")) + '"><i data-lucide="check"></i></button>' +
      '<input type="text" class="nota-ed-item-texto" maxlength="200" value="' + esc(it.text) + '" data-texto="' + i + '" aria-label="' + esc(t("notas.add_item")) + '">' +
      accion +
      '<button type="button" class="nota-ed-quitar" data-quitar="' + i + '" aria-label="' + esc(t("modal.clear")) + '"><i data-lucide="x"></i></button>' +
    "</li>";
  }

  function pintarItems() {
    const ul = caja.querySelector(".nota-ed-items");
    ul.innerHTML = items.map(filaItem).join("");
    if (window.lucide) window.lucide.createIcons({ nodes: [ul] });
    // Aviso de la hormiga: la última casilla pasada a tarea y aún sin hacer.
    const aviso = caja.querySelector(".nota-ed-aviso");
    let conTarea = null;
    items.forEach(function (it) {
      if (!it.taskId || hecha(it, ctx)) return;
      const tk = ctx.tareaDe(it.taskId);
      if (tk) conTarea = { it: it, tk: tk };
    });
    aviso.hidden = !conTarea;
    if (conTarea) {
      aviso.querySelector(".nota-ed-aviso-texto").innerHTML = t("notas.task_notice")
        .replace("{item}", "<b>«" + esc(conTarea.it.text) + "»</b>")
        .replace("{list}", esc(ctx.nombreLista(conTarea.tk.project)));
    }
  }

  /** Fechas bajo la cabecera: «Editada hoy, 9:12 · Creada el 18 nov». Una
   *  nota nueva aún no tiene ninguna. */
  function pintarMeta() {
    const m = caja.querySelector(".nota-ed-meta");
    if (!m) return;
    m.hidden = !creada;
    if (!creada) return;
    m.querySelector(".nota-ed-editada").textContent = editada(actual.updatedAt, ctx);
    m.querySelector(".nota-ed-creada").textContent = creadaEl(actual.createdAt, ctx);
  }

  function pintarCab() {
    const lst = actual.listId ? ctx.lista(actual.listId) : null;
    const b = caja.querySelector('[data-acc="lista"]');
    b.style.setProperty("--proj-color", lst ? ctx.colorLista(lst) : "transparent");
    b.querySelector("span").textContent = lst ? lst.name : t("notas.no_list");
    b.classList.toggle("nota-ed-lista--sin", !lst);
    const fijar = caja.querySelector('[data-acc="fijar"]');
    fijar.setAttribute("aria-pressed", String(!!actual.pinned));
    fijar.setAttribute("aria-label", t(actual.pinned ? "notas.unpin" : "notas.pin"));
    fijar.title = fijar.getAttribute("aria-label");
    const arch = caja.querySelector('[data-acc="archivar"]');
    arch.setAttribute("aria-pressed", String(!!actual.archived));
    arch.setAttribute("aria-label", t(actual.archived ? "notas.unarchive" : "notas.archive"));
    arch.title = arch.getAttribute("aria-label");
  }

  const herr = function (acc, icono) {
    return '<button type="button" class="nota-ed-herr" data-acc="' + acc + '"><i data-lucide="' + icono + '"></i></button>';
  };
  caja.insertAdjacentHTML("beforeend",
    '<div class="nota-ed-cab">' +
      '<button type="button" class="nota-ed-lista" data-acc="lista"><span></span><i data-lucide="chevron-down"></i></button>' +
      '<span class="nota-ed-hueco"></span>' +
      herr("fijar", "pin") + herr("archivar", "archive") +
      '<button type="button" class="nota-ed-herr" data-acc="borrar" aria-label="' + esc(t("notas.delete")) + '" title="' + esc(t("notas.delete")) + '"><i data-lucide="trash-2"></i></button>' +
      '<button type="button" class="nota-ed-herr nota-ed-cerrar" data-acc="cerrar" aria-label="' + esc(t("modal.close")) + '"><i data-lucide="x"></i></button>' +
    "</div>" +
    '<p class="nota-ed-meta"><span class="nota-ed-editada"></span><span class="nota-ed-meta-sep" aria-hidden="true">·</span><span class="nota-ed-creada"></span></p>' +
    '<input type="text" class="nota-ed-titulo" maxlength="120" placeholder="' + esc(t("notas.title_ph")) + '" aria-label="' + esc(t("notas.title_ph")) + '">' +
    '<textarea class="nota-ed-texto" placeholder="' + esc(t("notas.body_ph")) + '" aria-label="' + esc(t("notas.body_ph")) + '"></textarea>' +
    // Añadir casilla, encima de la lista como en las subtareas: la nueva
    // entra la primera.
    '<button type="button" class="nota-ed-anadir" data-acc="anadir"><i data-lucide="square-check"></i>' + esc(t("notas.add_item")) + "</button>" +
    '<ul class="nota-ed-items"></ul>' +
    '<div class="nota-ed-aviso" hidden>' + hormigaSvg() + '<span class="nota-ed-aviso-texto"></span></div>' +
    '<p class="nota-ed-guardada" aria-live="polite"><i></i>' + esc(t("notas.saved")) + "</p>");
  if (window.lucide) window.lucide.createIcons({ nodes: [caja] });

  const titulo = caja.querySelector(".nota-ed-titulo");
  const area = caja.querySelector(".nota-ed-texto");
  titulo.value = actual.title;
  area.value = texto;
  // El campo crece con lo escrito. Para medirse se encoge un instante a
  // «auto»: con la nota desplazada, la caja se quedaba corta, el navegador
  // subía la vista y al crecer ya no volvía (la vista saltaba al escribir).
  // Se guarda la posición de la caja que se desplaza y se devuelve.
  function crecer() {
    var caja = area.closest(".nota-panel, .nota-editor");
    var top = caja ? caja.scrollTop : 0;
    area.style.height = "auto";
    area.style.height = Math.max(120, area.scrollHeight) + "px";
    if (caja && caja.scrollTop !== top) caja.scrollTop = top;
  }
  pintarCab();
  pintarMeta();
  pintarItems();
  requestAnimationFrame(crecer);

  titulo.addEventListener("input", function () { actual.title = titulo.value; programar(); }, sig);
  titulo.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); area.focus(); } }, sig);
  area.addEventListener("input", function () { texto = area.value; crecer(); programar(); }, sig);

  caja.addEventListener("input", function (e) {
    const i = e.target.dataset && e.target.dataset.texto;
    if (i === undefined) return;
    items[Number(i)].text = e.target.value;
    programar();
  }, sig);
  caja.addEventListener("keydown", function (e) {
    const i = e.target.dataset && e.target.dataset.texto;
    if (i === undefined) return;
    const n = Number(i);
    if (e.key === "Enter") {
      // Intro: otra casilla debajo.
      e.preventDefault();
      items.splice(n + 1, 0, { done: false, text: "", taskId: null });
      pintarItems();
      const sig = caja.querySelector('[data-texto="' + (n + 1) + '"]');
      if (sig) sig.focus();
    } else if (e.key === "Backspace" && !e.target.value && !items[n].taskId) {
      // Borrar en una casilla vacía la quita y vuelve a la de arriba.
      e.preventDefault();
      items.splice(n, 1);
      pintarItems();
      programar();
      const ant = caja.querySelector('[data-texto="' + Math.max(0, n - 1) + '"]');
      if (ant) ant.focus(); else area.focus();
    }
  }, sig);

  // Pegar varias líneas en una casilla: una casilla por línea. Lo que había
  // en la casilla se respeta: lo pegado entra donde está el cursor.
  // En el texto de la nota, solo si lo pegado es una lista (todas las líneas
  // con viñeta o casilla): entonces van como casillas arriba de las demás,
  // como «Añadir casilla». Un texto normal se pega como texto.
  caja.addEventListener("paste", function (e) {
    const enTexto = e.target === area;
    const i = e.target.dataset && e.target.dataset.texto;
    if (i === undefined && !enTexto) return;
    const pegado = (e.clipboardData && e.clipboardData.getData("text")) || "";
    if (!/[\r\n]/.test(pegado)) return;
    const lineas = trocearPegado(pegado);
    if (!lineas.length) return;
    if (enTexto) {
      if (lineas.length < 2 || !lineas.every(function (l) { return l.marca; })) return;
      e.preventDefault();
      items.unshift.apply(items, lineas.map(function (l) { return { done: l.hecha, text: l.text.slice(0, 200), taskId: null }; }));
      pintarItems();
      guardarYa();
      const ult = caja.querySelector('[data-texto="' + (lineas.length - 1) + '"]');
      if (ult) ult.focus();
      return;
    }
    e.preventDefault();
    const n = Number(i);
    const campo = e.target;
    const antes = campo.value.slice(0, campo.selectionStart);
    const despues = campo.value.slice(campo.selectionEnd);
    const nuevas = lineas.map(function (l, k) {
      let texto = l.text;
      if (k === 0) texto = antes + texto;
      if (k === lineas.length - 1) texto = texto + despues;
      return { done: l.hecha, text: texto.slice(0, 200), taskId: null };
    });
    // La primera ocupa la casilla actual (conserva su tarea, si la tiene).
    items[n].text = nuevas[0].text;
    if (nuevas[0].done && !items[n].taskId) items[n].done = true;
    items.splice.apply(items, [n + 1, 0].concat(nuevas.slice(1)));
    pintarItems();
    guardarYa();
    const ult = caja.querySelector('[data-texto="' + (n + nuevas.length - 1) + '"]');
    if (ult) { ult.focus(); ult.setSelectionRange(ult.value.length - despues.length, ult.value.length - despues.length); }
  }, sig);

  caja.addEventListener("click", async function (e) {
    const marcar = e.target.closest("[data-marcar]");
    if (marcar) {
      const it = items[Number(marcar.dataset.marcar)];
      it.done = !hecha(it, ctx);
      // Una casilla pasada a tarea se marca con la tarea: marcarla aquí la
      // completa allí también (y desmarcarla, la reabre).
      if (it.taskId) ctx.marcarTarea(it.taskId, it.done);
      guardarYa();
      pintarItems();
      return;
    }
    const quitar = e.target.closest("[data-quitar]");
    if (quitar) {
      items.splice(Number(quitar.dataset.quitar), 1);
      guardarYa();
      pintarItems();
      return;
    }
    const atarea = e.target.closest("[data-atarea]");
    if (atarea) {
      const it = items[Number(atarea.dataset.atarea)];
      if (!it || !it.text.trim()) return;
      const hecho = ctx.crearTarea(it.text.trim(), actual.listId);
      if (!hecho) return;
      it.taskId = hecho.task.id;
      guardarYa();
      pintarItems();
      ctx.toast(t("notas.task_created").replace("{list}", ctx.nombreLista(hecho.project)));
      return;
    }
    const b = e.target.closest("[data-acc]");
    if (!b) return;
    const acc = b.dataset.acc;
    if (acc === "cerrar") { cerrar(); return; }
    if (acc === "anadir") {
      items.unshift({ done: false, text: "", taskId: null });
      pintarItems();
      const prim = caja.querySelector('[data-texto="0"]');
      if (prim) prim.focus();
      return;
    }
    if (acc === "fijar") { actual.pinned = !actual.pinned; pintarCab(); guardarYa(); return; }
    if (acc === "archivar") {
      actual.archived = !actual.archived;
      pintarCab();
      guardarYa();
      ctx.toast(t(actual.archived ? "notas.archived_toast" : "notas.unarchived_toast"));
      cerrar();
      return;
    }
    if (acc === "lista") {
      // Abierto: un segundo clic en el botón lo cierra (lo hace «fuera»).
      if (b.getAttribute("aria-expanded") === "true") return;
      let v;
      if (movil) {
        const opciones = [{ value: "", icon: "circle-slash", label: esc(t("notas.no_list")), active: !actual.listId }]
          .concat(ctx.listas().map(function (l) {
            return { value: l.id, icon: "tag", label: esc(ctx.nombreLista(l)), active: l.id === actual.listId };
          }));
        v = await sheetPick(esc(t("detail.list")), [{ options: opciones }]);
      } else {
        v = await desplegableLista(b, [{ value: "", label: t("notas.no_list"), color: "transparent", active: !actual.listId }]
          .concat(ctx.listas().map(function (l) {
            return { value: l.id, label: ctx.nombreLista(l), color: ctx.colorLista(l), active: l.id === actual.listId };
          })), esc);
      }
      if (v === null) return;
      actual.listId = v || null;
      pintarCab();
      guardarYa();
      return;
    }
    if (acc === "borrar") {
      if (!creada) { clearTimeout(timer); timer = null; retirar(); ctx.repintar(); return; }
      const ok = await ctx.confirmar(t("notas.confirm_delete"), t("modal.delete"));
      if (!ok) return;
      clearTimeout(timer); timer = null;
      ctx.borrar(actual.id);
      retirar();
      ctx.repintar();
    }
  }, sig);

  if (panel || nueva) ctx.repintar();
  setTimeout(function () { (nueva ? titulo : area).focus(); }, 60);
}
