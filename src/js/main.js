// Entry point — orquesta la carga de todos los módulos.
//
// Orden de imports (importa para la inicialización):
//   1. fuentes self-hosted (Inter + JetBrains Mono variable)
//   2. setup-lucide    →  window.lucide  (debe ser el primero)
//   3. paste-utils     →  window.setupPasteHandler, window.setupImageResizer
//   4. notifications   →  window.AnsoNotif
//   5. script          →  orquestador principal
//   6. sections-and-profile  →  menú de perfil
//   7. firebase-sync   →  window.AnsoSync  (solo si ya se sincroniza;
//                          si no, al pulsar "Sincronizar con Google")
//
// El CSS NO se importa desde aquí — se carga vía <link> en index.html
// para evitar el FOUC (flash of unstyled content) en dev.

// Fuentes self-hosted (sin requests a Google Fonts).
// Inter = UI, JetBrains Mono = metadatos, Bricolage Grotesque = display
// (títulos y marca), tal como define el tema "tierra" del prototipo v1.
import "@fontsource-variable/figtree";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/jetbrains-mono/wght-italic.css";
import "@fontsource-variable/bricolage-grotesque/wght.css";

import { applyDomTranslations, getLang, setLang, t } from "./i18n/index.js";
import "./setup-lucide.js";
import { initOpenmoji } from "./utils/openmoji.js";
import "./paste-utils.js";
import "./notifications.js";
import "./script.js";
import "./sections-and-profile.js";

// Consent + analytics: se ejecuta después de que el DOM esté listo.
import { analyticsAllowed, setAnalytics } from "./consent.js";
import { initAnalytics, stopAnalytics } from "./analytics.js";
import { hasSyncHistory, loadSync } from "./sync-loader.js";
import { registerSW } from "virtual:pwa-register";
import { esNativo } from "./nativo.js";

// Expone t() globalmente para código legado que no puede usar imports.
window.t = t;

// Aplica traducciones antes de que el usuario vea el contenido.
applyDomTranslations();

// Sustituye emojis nativos por SVG de OpenMoji (coherentes en todos los OS).
initOpenmoji();

// Analítica anónima sin cookies: va por defecto (no hace falta banner).
if (analyticsAllowed()) initAnalytics();

// Interruptor de Ajustes › Datos para desactivarla (o volver a activarla).
const analyticsSwitch = document.getElementById("settings-analytics-btn");
function paintAnalyticsSwitch() {
  if (!analyticsSwitch) return;
  const on = analyticsAllowed();
  analyticsSwitch.classList.toggle("on", on);
  analyticsSwitch.setAttribute("aria-pressed", on ? "true" : "false");
}
paintAnalyticsSwitch();
analyticsSwitch?.addEventListener("click", function () {
  const on = !analyticsAllowed();
  setAnalytics(on);
  if (on) initAnalytics();
  else stopAnalytics();
  paintAnalyticsSwitch();
});

// Botón de cambio de idioma en el menú de perfil.
document.getElementById("pf-lang-btn")?.addEventListener("click", function () {
  setLang(getLang() === "es" ? "en" : "es");
});

// Firebase (~405 KB) solo se descarga si esta persona ya sincroniza.
// Quien no ha iniciado sesión nunca no paga ese peso: el módulo se
// carga bajo demanda desde el botón "Sincronizar con Google".
if (hasSyncHistory()) loadSync();

// Registro del service worker. `injectRegister: false` en vite.config.js
// apaga el script de registro desnudo que Vite inyecta por defecto — sin
// esto, un SW nuevo se activaba en segundo plano (skipWaiting + claim en
// src/sw.js) pero la pestaña ya abierta se quedaba con el HTML/CSS/JS
// viejo hasta un refresco manual: la causa de que cambios ya en
// producción tardaran en verse.
//
// En la app nativa (Capacitor) no: la app ya trae sus archivos, y un SW
// guardaría en caché una versión que luego seguiría sirviendo aunque se
// instale una actualización de la tienda.
const updateSW = esNativo() ? null : registerSW({
  onNeedRefresh() {
    // En dev el registerType es "prompt" a propósito (cada rebuild del
    // SW no debe forzar un reload); en build es "autoUpdate", así que
    // ahí sí recargamos en cuanto el SW nuevo está listo.
    if (import.meta.env.PROD && updateSW) updateSW(true);
  },
  onOfflineReady() {},
});
