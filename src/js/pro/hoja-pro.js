// ═══════════════════════════════════════════════════════════════
// La hoja «AnTrack Pro» y la fila de Ajustes › Cuenta
// ═══════════════════════════════════════════════════════════════
// Sale al tocar algo con candado (abrirHojaPro("acentos"), etc.) y desde
// Ajustes. Enseña lo que trae Pro, con lo que se ha tocado resaltado, y el
// botón de comprar: sin sesión, primero hay que iniciarla, porque Pro va
// con la cuenta (ver docs/PRO.md). Al volver del pago, el aviso de Lemon
// Squeezy marca la cuenta y la hoja abierta pasa sola a «Ya tienes Pro».

import { t } from "../i18n/index.js";
import { escHtml } from "../utils/html.js";
import { createModalBase, closeModal, modalHead } from "../ui/modal.js";
import { proPublicado, tienePro, cuentaPro, urlCompra, onCambioPro } from "./pro.js";

/** Lo que trae Pro, en el orden de la hoja. */
const FILAS = [
  { id: "acentos",    icono: "palette" },
  { id: "actividad",  icono: "history" },
  { id: "plantillas", icono: "copy" },
  { id: "voz",        icono: "mic" },
];

/**
 * Abre la hoja de Pro.
 * @param {string} [motivo]  la función que se ha tocado, para resaltarla
 */
export function abrirHojaPro(motivo) {
  const { overlay, box } = createModalBase();
  box.className = "modal-box modal-box-v1 modal-box-pro";

  function pintar() {
    const pro = tienePro();
    const { uid } = cuentaPro();
    const url = urlCompra();

    const filas = FILAS.map(function (f) {
      const resaltada = !pro && f.id === motivo;
      return '<li class="pro-fila' + (resaltada ? " pro-fila--motivo" : "") + '" data-funcion="' + f.id + '">' +
        '<span class="pro-fila-ico"><i data-lucide="' + f.icono + '"></i></span>' +
        '<span class="pro-fila-texto">' +
          '<span class="pro-fila-nombre">' + escHtml(t("pro.feat." + f.id)) + '</span>' +
          '<span class="pro-fila-desc">' + escHtml(t("pro.feat." + f.id + "_desc")) + '</span>' +
        '</span>' +
      '</li>';
    }).join("");

    // Pie: con Pro, solo cerrar; sin sesión, iniciarla; con sesión, pagar
    // (o «muy pronto» si aún no hay enlace de pago configurado).
    let pie;
    let nota = "";
    if (pro) {
      pie = '<button type="button" class="modal-btn modal-btn-confirm" data-pro="cerrar">' + escHtml(t("modal.close")) + '</button>';
    } else if (!uid) {
      pie = '<button type="button" class="modal-btn modal-btn-cancel" data-pro="cerrar">' + escHtml(t("pro.later")) + '</button>' +
            '<button type="button" class="modal-btn modal-btn-confirm" data-pro="sesion">' + escHtml(t("pro.signin")) + '</button>';
      nota = t("pro.signin_note");
    } else if (url) {
      pie = '<button type="button" class="modal-btn modal-btn-cancel" data-pro="cerrar">' + escHtml(t("pro.later")) + '</button>' +
            '<button type="button" class="modal-btn modal-btn-confirm" data-pro="comprar">' + escHtml(t("pro.buy")) + '</button>';
      nota = t("pro.buy_note");
    } else {
      pie = '<button type="button" class="modal-btn modal-btn-confirm" data-pro="cerrar">' + escHtml(t("modal.close")) + '</button>';
      nota = t("pro.soon");
    }

    box.innerHTML =
      modalHead(escHtml(t("pro.title")), "sparkles") +
      '<div class="modal-body">' +
        '<p class="pro-precio">' + escHtml(pro ? t("pro.sub_active") : t("pro.sub")) + '</p>' +
        '<ul class="pro-lista">' + filas + '</ul>' +
        (nota ? '<p class="pro-nota">' + escHtml(nota) + '</p>' : "") +
      '</div>' +
      '<div class="modal-foot">' + pie + '</div>';
    if (window.lucide) window.lucide.createIcons({ nodes: [box] });

    box.querySelector(".modal-head-close").addEventListener("click", cerrar);
    box.querySelectorAll("[data-pro]").forEach(function (b) {
      b.addEventListener("click", function () {
        const accion = b.getAttribute("data-pro");
        if (accion === "cerrar") cerrar();
        else if (accion === "sesion") {
          cerrar();
          _abrirCuenta();
        } else if (accion === "comprar") {
          const destino = urlCompra();
          if (destino) window.open(destino, "_blank", "noopener");
        }
      });
    });
    const principal = box.querySelector(".modal-btn-confirm");
    if (principal) setTimeout(function () { principal.focus(); }, 50);
  }

  const dejarDeOir = onCambioPro(pintar);
  function cerrar() {
    dejarDeOir();
    closeModal(overlay);
  }
  overlay._cancel = cerrar;
  pintar();
}

/** Ajustes › Cuenta, donde están los botones de iniciar sesión. */
function _abrirCuenta() {
  if (typeof window.openSettingsModal !== "function") return;
  window.openSettingsModal();
  const pestana = document.getElementById("settings-nav-cuenta");
  if (pestana) pestana.click();
}

/**
 * La fila «AnTrack Pro» de Ajustes › Cuenta: solo con Pro publicado. Se
 * repinta sola al cambiar la sesión o el estado de Pro.
 */
export function iniciarFilaAjustesPro() {
  const fila = document.getElementById("settings-pro-row");
  if (!fila) return;
  const desc = document.getElementById("settings-pro-desc");
  const textoBoton = document.getElementById("settings-pro-btn-text");
  const boton = document.getElementById("settings-pro-btn");

  function pintar() {
    fila.hidden = !proPublicado();
    if (fila.hidden) return;
    const pro = tienePro();
    if (desc) desc.textContent = t(pro ? "pro.settings_desc_active" : "pro.settings_desc");
    if (textoBoton) textoBoton.textContent = t(pro ? "pro.settings_btn_active" : "pro.settings_btn");
  }

  if (boton) boton.addEventListener("click", function () { abrirHojaPro(); });
  onCambioPro(pintar);
  pintar();
}

/** El candado pequeño que acompaña a lo de Pro (HTML de un icono). */
export function candadoPro() {
  return '<span class="pro-candado" title="' + escHtml(t("pro.locked")) + '" aria-label="' + escHtml(t("pro.locked")) + '">' +
    '<i data-lucide="lock"></i></span>';
}
