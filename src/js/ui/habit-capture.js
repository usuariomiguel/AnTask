// ═══════════════════════════════════════════════════════════════
// Captura rápida de hábitos (dic-2026, maqueta habitos-semana.html)
//
// La misma hoja que la captura de tareas (hormiga encima, campo con lo
// reconocido resaltado, píldoras, pista y pie con botones), pero con los
// atajos de un hábito: cada cuánto se hace. Reutiliza las clases de la
// captura de tareas para heredar su aspecto.
// ═══════════════════════════════════════════════════════════════

import { createModalBase, closeModal } from "./modal.js";
import { escHtml } from "../utils/html.js";
import { t } from "../i18n/index.js";
import { parseHabito } from "../habits/parse.js";

const PRESETS = [1, 2, 3, 7];

/** «Cada día», «Cada 3 días», «Cada semana». */
export function etiquetaFrecuencia(n) {
  if (!n || n <= 1) return t("hoy.habit_freq_daily");
  if (n === 7) return t("hsem.weekly");
  return t("hoy.habit_freq_everyn").replace("{n}", String(n));
}

/**
 * @param {{onCreate: (datos: {name: string, everyNDays: number}) => void, onClose?: () => void}} deps
 */
export function showHabitCapture(deps) {
  const { overlay, box } = createModalBase();
  overlay.classList.add("modal-overlay--top");
  box.className = "modal-box modal-box-quick modal-box-quick--habito";

  let frecOverride = null;   // número de días elegido a mano | null
  let popEl = null;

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
      '<button type="button" class="qc-herr qc-frec-trigger" aria-expanded="false" aria-haspopup="listbox">' +
        '<i data-lucide="repeat"></i><span class="qc-oculto">' + escHtml(t("hoy.habit_freq_header")) + '</span>' +
      '</button>' +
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
  const trigger   = box.querySelector(".qc-frec-trigger");
  const submitBtn = box.querySelector(".quick-capture-submit");

  function frecuencia(parsed) {
    return frecOverride != null ? frecOverride : parsed.everyNDays;
  }

  function render() {
    const raw = input.value;
    const parsed = parseHabito(raw);
    const n = frecuencia(parsed);

    let html = "", pos = 0;
    parsed.rangos.forEach(function (r) {
      html += escHtml(raw.slice(pos, r.inicio)) +
        '<span class="qc-tok qc-tok--repetir">' + escHtml(raw.slice(r.inicio, r.fin)) + "</span>";
      pos = r.fin;
    });
    resaltado.innerHTML = html + escHtml(raw.slice(pos));
    resaltado.scrollLeft = input.scrollLeft;

    trigger.classList.toggle("active", n != null);
    valores.innerHTML = n != null
      ? '<button type="button" class="qc-valor" data-abre="frec"><i data-lucide="repeat"></i>' + escHtml(etiquetaFrecuencia(n)) + '</button>'
      : "";
    valores.hidden = n == null;
    if (window.lucide) window.lucide.createIcons({ nodes: [valores] });

    const nombre = parsed.name;
    pista.innerHTML = raw.trim() && parsed.rangos.length && nombre
      ? t("quick_capture.saved_as").replace("{t}", "<b>«" + escHtml(capital(nombre)) + "»</b>") + " " + t("habitcap.also")
      : t("habitcap.hint_empty");
    submitBtn.disabled = !nombre;
  }

  function capital(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function cerrarPop() {
    if (!popEl) return;
    popEl.remove();
    popEl = null;
    trigger.setAttribute("aria-expanded", "false");
  }

  function abrirPop() {
    cerrarPop();
    trigger.setAttribute("aria-expanded", "true");
    const activo = frecuencia(parseHabito(input.value));
    const pop = document.createElement("div");
    pop.className = "field-popover field-popover--narrow field-popover--fixed";
    pop.innerHTML = '<div class="field-popover-list">' +
      PRESETS.map(function (d) {
        const on = (activo || 1) === d && activo != null;
        return '<button type="button" class="field-popover-row' + (on ? " active" : "") + '" data-frec="' + d + '">' +
          '<span class="field-popover-row-label">' + escHtml(etiquetaFrecuencia(d)) + '</span>' +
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
    if (window.lucide) window.lucide.createIcons({ nodes: [pop] });
    pop.querySelectorAll("[data-frec]").forEach(function (b) {
      b.addEventListener("click", function () {
        frecOverride = parseInt(b.dataset.frec, 10);
        cerrarPop();
        render();
        input.focus();
      });
    });
    popEl = pop;
  }

  trigger.addEventListener("click", function () { if (popEl) cerrarPop(); else abrirPop(); });
  valores.addEventListener("click", function (e) { if (e.target.closest("[data-abre]")) trigger.click(); });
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
    deps.onCreate({ name: capital(parsed.name), everyNDays: frecuencia(parsed) || 1 });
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
    if (popEl && !trigger.contains(e.target) && !popEl.contains(e.target)) cerrarPop();
  }
  document.addEventListener("mousedown", onDocDown, true);

  render();
  setTimeout(function () { input.focus(); }, 40);
}
