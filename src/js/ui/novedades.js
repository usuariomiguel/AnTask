// ═══════════════════════════════════════════════════════════════
// Novedades — tarjeta flotante que cuenta lo nuevo, una sola vez.
//
// Sale al abrir la app a quien YA la usaba (quien entra por primera vez
// ve el tour de bienvenida, y para él todo es nuevo). Se apunta como vista
// en este dispositivo al cerrarla.
//
// Para la próxima tanda de novedades: cambiar NOVEDADES_ID (y los textos
// novedades.* en i18n). El id viejo ya visto no la tapa.
// ═══════════════════════════════════════════════════════════════

import { NOVEDADES_KEY } from "../state/keys.js";

/** Tanda de novedades actual. */
export const NOVEDADES_ID = "2026-12-papel";

/** ¿Ya se vio esta tanda en este dispositivo? */
export function novedadesVistas() {
  try { return localStorage.getItem(NOVEDADES_KEY) === NOVEDADES_ID; } catch (_) { return true; }
}

/** La apunta como vista sin enseñarla (usuarios nuevos). */
export function marcarNovedadesVistas() {
  try { localStorage.setItem(NOVEDADES_KEY, NOVEDADES_ID); } catch (_) { /* sin storage: se verá otra vez */ }
}

/**
 * Enseña la tarjeta.
 * @param {{t: (k: string) => string, escHtml: (s: string) => string, onVerNotas: () => void}} ctx
 */
export function mostrarNovedades(ctx) {
  if (novedadesVistas() || document.getElementById("novedades")) return;
  // No en navegadores automatizados (las pruebas de navegador): la tarjeta
  // flota encima y tapa los clics. A una persona nunca le afecta.
  if (navigator.webdriver) return;
  const t = ctx.t, esc = ctx.escHtml;
  const items = [
    ["calendar-check", "novedades.fecha"],
    ["notebook-pen", "novedades.notas"],
    ["calendar-days", "novedades.calendario"],
    ["palette", "novedades.aspecto"],
  ];
  const hormiga = document.querySelector(".capture-bar-hormiga");
  const el = document.createElement("section");
  el.id = "novedades";
  el.className = "novedades";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-labelledby", "novedades-tit");
  el.innerHTML =
    '<button type="button" class="novedades-cerrar" aria-label="' + esc(t("modal.close")) + '"><i data-lucide="x"></i></button>' +
    '<div class="novedades-cab">' +
      (hormiga ? hormiga.outerHTML.replace("capture-bar-hormiga", "novedades-hormiga") : "") +
      '<div><p class="novedades-eyebrow">' + esc(t("novedades.eyebrow")) + "</p>" +
      '<h2 class="novedades-tit" id="novedades-tit">' + esc(t("novedades.title")) + "</h2></div>" +
    "</div>" +
    '<ul class="novedades-lista">' + items.map(function (it) {
      const [tit, txt] = t(it[1]).split("|");
      return '<li><span class="novedades-ico"><i data-lucide="' + it[0] + '"></i></span>' +
        "<span><b>" + esc(tit) + "</b> " + esc(txt || "") + "</span></li>";
    }).join("") + "</ul>" +
    '<div class="novedades-pie">' +
      '<button type="button" class="novedades-btn novedades-btn--sec" data-nov="ok">' + esc(t("novedades.ok")) + "</button>" +
      '<button type="button" class="novedades-btn" data-nov="notas"><i data-lucide="arrow-right"></i>' + esc(t("novedades.see_notes")) + "</button>" +
    "</div>";
  document.body.appendChild(el);
  if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  requestAnimationFrame(function () { el.classList.add("novedades--visible"); });

  function cerrar() {
    marcarNovedadesVistas();
    document.removeEventListener("keydown", tecla);
    el.classList.remove("novedades--visible");
    setTimeout(function () { el.remove(); }, 300);
  }
  function tecla(e) {
    if (e.key !== "Escape") return;
    // Si hay otra ventana a la vista, Esc es para ella.
    const otra = Array.prototype.some.call(document.querySelectorAll(".modal-overlay"), function (o) {
      return !o.hidden && o.getClientRects().length > 0 && getComputedStyle(o).display !== "none";
    });
    if (!otra) cerrar();
  }
  document.addEventListener("keydown", tecla);
  el.addEventListener("click", function (e) {
    if (e.target.closest(".novedades-cerrar")) { cerrar(); return; }
    const b = e.target.closest("[data-nov]");
    if (!b) return;
    cerrar();
    if (b.dataset.nov === "notas") ctx.onVerNotas();
  });
}
