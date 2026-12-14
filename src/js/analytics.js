// @ts-check
// Vercel Analytics: sin cookies, anónima. Va por defecto salvo que el
// usuario la desactive en Ajustes › Datos (ver consent.js).

import { inject } from "@vercel/analytics";
import { analyticsAllowed } from "./consent.js";
import { esNativo } from "./nativo.js";

let _loaded = false;

/** Inyecta Vercel Analytics (una sola vez). */
export function initAnalytics() {
  // En la app nativa no hay servidor de Vercel al que enviar (la app no
  // vive en su dominio). Fuera también simplifica la etiqueta de
  // privacidad de la App Store.
  if (_loaded || esNativo()) return;
  _loaded = true;
  // Filtro en cada envío: si se desactiva con el script ya cargado, lo que
  // quede por salir se descarta aquí.
  inject({ beforeSend: (evento) => (analyticsAllowed() ? evento : null) });
}

/** Retira el script. Si se vuelve a activar, initAnalytics lo pone de nuevo. */
export function stopAnalytics() {
  document.querySelectorAll('script[data-sdkn^="@vercel/analytics"]').forEach(function (s) { s.remove(); });
  _loaded = false;
}
