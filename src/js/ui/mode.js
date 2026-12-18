// ═══════════════════════════════════════════════════════════════
// Diseño de móvil o de escritorio (atributo `data-mode` en <html>)
//
// Ya no hay modo simple ni interruptor (dic-2026): lo decide la pantalla.
// `data-mode="simple"` significa «diseño de móvil» (tira del calendario,
// pestañas, hojas, barra de abajo); "full" es el de escritorio. Las
// listas, la prioridad, el aviso y la nota se ven igual en los dos.
// ═══════════════════════════════════════════════════════════════

/** Pone `data-mode` según el ancho de la pantalla al arrancar. */
export function initializeMode() {
  const movil = window.matchMedia("(max-width: 768px)").matches;
  document.documentElement.dataset.mode = movil ? "simple" : "full";
}

/** @returns {boolean} true si la app arrancó con el diseño de móvil. */
export function isSimpleMode() {
  return document.documentElement.dataset.mode !== "full";
}

/**
 * true solo con el diseño de móvil Y la pantalla aún estrecha (la ventana
 * puede haber cambiado de ancho desde el arranque). Lo que decida la
 * interfaz debe usar esto y no `isSimpleMode()` a secas.
 */
export function isSimpleMobile() {
  return isSimpleMode() && window.matchMedia("(max-width: 768px)").matches;
}
