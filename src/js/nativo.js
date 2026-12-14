// @ts-check
// ═══════════════════════════════════════════════════════════════
// ¿Estamos dentro de la app nativa (Capacitor) o en el navegador?
//
// La misma web va empaquetada en la app de iPhone. Casi todo funciona
// igual, salvo lo que depende del navegador:
//  - el service worker de la PWA sobra (la app ya trae sus archivos) y
//    podría servir una versión vieja guardada en caché;
//  - el login de Google no se deja hacer dentro de una vista web (Google
//    lo bloquea): va por el plugin nativo;
//  - el «enlace por email» abriría el navegador, no la app;
//  - la analítica de Vercel no tiene servidor al que enviar desde la app.
//
// `Capacitor.isNativePlatform()` es falso en el navegador, también en la
// PWA instalada, así que la web no cambia en nada.
// ═══════════════════════════════════════════════════════════════

import { Capacitor } from "@capacitor/core";

/** @returns {boolean} */
export function esNativo() {
  try {
    return Capacitor.isNativePlatform();
  } catch (_) {
    return false;
  }
}

/** "ios", "android" o "web". @returns {string} */
export function plataforma() {
  try {
    return Capacitor.getPlatform();
  } catch (_) {
    return "web";
  }
}
