// ═══════════════════════════════════════════════════════════════
// Captura rápida de hábitos (dic-2026, maqueta habitos-semana.html)
//
// La misma hoja que la captura de tareas (hormiga encima, campo con lo
// reconocido resaltado, píldoras, pista y pie con botones), pero con los
// atajos de un hábito: cada cuánto se hace y cuántas veces al día.
// Reutiliza las clases de la captura de tareas para heredar su aspecto.
// ═══════════════════════════════════════════════════════════════

import { createModalBase, closeModal } from "./modal.js";
import { escHtml } from "../utils/html.js";
import { t } from "../i18n/index.js";
import { parseHabito } from "../habits/parse.js";

const FRECUENCIAS = [1, 2, 3, 7];
const VECES = [1, 2, 3, 4, 5, 6, 8, 10];

/** «Cada día», «Cada 3 días», «Cada semana». */
export function etiquetaFrecuencia(n) {
  if (!n || n <= 1) return t("hoy.habit_freq_daily");
  if (n === 7) return t("hsem.weekly");
  return t("hoy.habit_freq_everyn").replace("{n}", String(n));
}

/** «Una vez al día», «8 al día». */
function etiquetaVeces(n) {
  return !n || n <= 1 ? t("hsem.once_a_day") : t("hsem.per_day").replace("{n}", String(n));
}

/**
 * @param {{onCreate: (datos: {name: string, everyNDays: number, veces: number}) => void, onClose?: () => void}} deps
 */
export function showHabitCapture(deps) {
  const { overlay, box } = createModalBase();
  overlay.classList.add("modal-overlay--top");
  box.className = "modal-box modal-box-quick modal-box-quick--habito";

  // Lo elegido a mano en los botones del pie pisa lo escrito.
  const elegido = { frec: null, veces: null };
  let popEl = null, popDe = null;

  const herr = function (cls, icono, etiqueta) {
    return '<button type="button" class="qc-herr ' + cls + '" aria-expanded="false" aria-haspopup="listbox">' +
      '<i data-lucide="' + icono + '"></i><span class="qc-oculto">' + escHtml(etiqueta) + '</span></button>';
  };
  const hormigaSvg = document.querySelector(".capture-bar-hormiga");
  box.innerHTML =
    '<span class="qc-hormiga" aria-hidden="true">' + (hormigaSvg ? hormigaSvg.outerHTML : "") + '</span>' +
    '<div class="qc-campo">' +
      '<div class="qc-resaltado" aria-hidden="true"></div>' +
      '<input class="quick-capture-input" type="text" maxlength="80" autocomplete="off"' +
        ' aria-label="' + escHtml(t("habitcap.title")) + '"' +
        ' placeholder="' + escHtml(t("habitcap.placeholder")) + '" />' +
    '</div>' +
    '<div class="qc-valores" hidden></div>' +
    '<p class="qc-pista"></p>' +
    '<div class="quick-capture-footer">' +
      herr("qc-frec-trigger", "repeat", t("hoy.habit_freq_header")) +
      herr("qc-veces-trigger", "hash", t("hsem.times_header")) +
      '<span class="quick-capture-spacer"></span>' +
      '<button type="button" class="quick-capture-submit" disabled>' +
        '<i data-lucide="arrow-right"></i><span>' + escHtml(t("quick_capture.submit")) + '</span>' +
      '</button>' +
    '</div>';
  if (window.lucide) window.lucide.createIcons({ nodes: [box] });

  const input     = box.querySelector(".quick-capture-input");
  const resaltado = box.querySelector(".qc-resaltado");
  const valores   = box.querySelector(".qc-valores");
  const pista     = box.querySelector(".qc-pista");
  const triggers  = { frec: box.querySelector(".qc-frec-trigger"), veces: box.querySelector(".qc-veces-trigger") };
  const submitBtn = box.querySelector(".quick-capture-submit");

  /** Lo que se va a guardar: lo elegido a mano o, si no, lo escrito. */
  function valoresFinales(parsed) {
    return {
      frec:  elegido.frec  != null ? elegido.frec  : parsed.everyNDays,
      veces: elegido.veces != null ? elegido.veces : parsed.veces,
    };
  }

  function capital(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function render() {
    const raw = input.value;
    const parsed = parseHabito(raw);
    const v = valoresFinales(parsed);

    let html = "", pos = 0;
    parsed.rangos.forEach(function (r) {
      html += escHtml(raw.slice(pos, r.inicio)) +
        '<span class="qc-tok qc-tok--' + r.tipo + '">' + escHtml(raw.slice(r.inicio, r.fin)) + "</span>";
      pos = r.fin;
    });
    resaltado.innerHTML = html + escHtml(raw.slice(pos));
    resaltado.scrollLeft = input.scrollLeft;

    triggers.frec.classList.toggle("active", v.frec != null);
    triggers.veces.classList.toggle("active", v.veces != null && v.veces > 1);
    const pildoras = [];
    if (v.frec != null) pildoras.push('<button type="button" class="qc-valor" data-abre="frec"><i data-lucide="repeat"></i>' + escHtml(etiquetaFrecuencia(v.frec)) + '</button>');
    if (v.veces != null && v.veces > 1) pildoras.push('<button type="button" class="qc-valor" data-abre="veces"><i data-lucide="hash"></i>' + escHtml(etiquetaVeces(v.veces)) + '</button>');
    valores.innerHTML = pildoras.join("");
    valores.hidden = pildoras.length === 0;
    if (window.lucide) window.lucide.createIcons({ nodes: [valores] });

    const nombre = parsed.name;
    pista.innerHTML = raw.trim() && parsed.rangos.length && nombre
      ? t("quick_capture.saved_as").replace("{t}", "<b>«" + escHtml(capital(nombre)) + "»</b>") + " " + t("habitcap.also")
      : t("habitcap.hint_empty");
    submitBtn.disabled = !nombre;
  }

  function cerrarPop() {
    if (!popEl) return;
    popEl.remove();
    popEl = null;
    triggers[popDe].setAttribute("aria-expanded", "false");
    popDe = null;
  }

  function abrirPop(que) {
    cerrarPop();
    const trigger = triggers[que];
    trigger.setAttribute("aria-expanded", "true");
    const actual = valoresFinales(parseHabito(input.value))[que];
    const opciones = que === "frec" ? FRECUENCIAS : VECES;
    const etiqueta = que === "frec" ? etiquetaFrecuencia : etiquetaVeces;
    const pop = document.createElement("div");
    pop.className = "field-popover field-popover--narrow field-popover--fixed";
    pop.innerHTML = '<div class="field-popover-list">' +
      opciones.map(function (d) {
        const on = actual != null ? actual === d : (que === "veces" && d === 1);
        return '<button type="button" class="field-popover-row' + (on ? " active" : "") + '" data-valor="' + d + '">' +
          '<span class="field-popover-row-label">' + escHtml(etiqueta(d)) + '</span>' +
          (on ? '<i data-lucide="check"></i>' : "") +
        '</button>';
      }).join("") +
    '</div>';
    document.body.appendChild(pop);
    // Encima del botón: la hoja está pegada abajo y debajo no cabe.
    const r = trigger.getBoundingClientRect();
    pop.style.position = "fixed";
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - pop.offsetWidth - 8)) + "px";
    pop.style.bottom = (window.innerHeight - r.top + 6) + "px";
    pop.style.top = "auto";
    pop.style.maxHeight = Math.max(160, r.top - 16) + "px";
    pop.style.overflowY = "auto";
    if (window.lucide) window.lucide.createIcons({ nodes: [pop] });
    pop.querySelectorAll("[data-valor]").forEach(function (b) {
      b.addEventListener("click", function () {
        elegido[que] = parseInt(b.dataset.valor, 10);
        cerrarPop();
        render();
        input.focus();
      });
    });
    popEl = pop;
    popDe = que;
  }

  Object.keys(triggers).forEach(function (que) {
    triggers[que].addEventListener("click", function () { if (popDe === que) cerrarPop(); else abrirPop(que); });
  });
  valores.addEventListener("click", function (e) {
    const b = e.target.closest("[data-abre]");
    if (b) triggers[b.dataset.abre].click();
  });
  input.addEventListener("input", render);
  input.addEventListener("scroll", function () { resaltado.scrollLeft = input.scrollLeft; });

  function close() {
    document.removeEventListener("mousedown", onDocDown, true);
    cerrarPop();
    closeModal(overlay);
    if (typeof deps.onClose === "function") deps.onClose();
  }

  function submit() {
    const parsed = parseHabito(input.value);
    if (!parsed.name) { input.focus(); return; }
    const v = valoresFinales(parsed);
    deps.onCreate({ name: capital(parsed.name), everyNDays: v.frec || 1, veces: v.veces || 1 });
    close();
  }

  overlay._cancel = close;
  submitBtn.addEventListener("click", submit);
  input.addEventListener("keydown", function (e) {
    e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); submit(); }
    else if (e.key === "Escape") { e.preventDefault(); if (popEl) cerrarPop(); else close(); }
  });
  function onDocDown(e) {
    if (popEl && !triggers[popDe].contains(e.target) && !popEl.contains(e.target)) cerrarPop();
  }
  document.addEventListener("mousedown", onDocDown, true);

  render();
  setTimeout(function () { input.focus(); }, 40);
}
