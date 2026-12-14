// @ts-check
// ═══════════════════════════════════════════════════════════════
// Conservar los campos que esta versión no conoce
//
// Todo lo que se carga (localStorage, una copia de seguridad, la nube)
// pasa por su sanitize*. Antes, cada uno rehacía el objeto SOLO con los
// campos que esta versión conocía. Así, si una versión nueva añadía uno
// (la hora de una tarea, por ejemplo), un dispositivo con una versión
// vieja lo perdía al cargar y, al volver a guardar, lo borraba de la nube
// para todos. En la web dura poco, porque la PWA se actualiza al abrirla,
// pero con la app en una tienda habrá versiones viejas durante meses.
//
// Ahora cada sanitize valida y normaliza lo que conoce y copia aparte lo
// demás, con unos límites para que lo que llega de fuera no pueda hacer
// daño:
//  - nunca __proto__, constructor ni prototype (cambiarían el objeto);
//  - nada que empiece por «_»: queda para lo que la app pueda colgar en
//    memoria y no deba guardarse;
//  - solo valores que caben en JSON, y copiados: el resultado no comparte
//    nada con la entrada;
//  - como mucho EXTRA_MAX_CLAVES campos y EXTRA_MAX_BYTES por campo. Lo
//    que se pase se descarta: el tope de verdad es el 1 MB del documento
//    de Firestore, esto solo frena basura.
//
// Los campos RETIRADOS (los que la app usó y quitó a propósito) se siguen
// tirando: conservarlos resucitaría datos de hace muchas versiones. Si
// algún día se recupera uno de esos nombres, hay que sacarlo de su lista.
// ═══════════════════════════════════════════════════════════════

export const EXTRA_MAX_CLAVES = 40;
export const EXTRA_MAX_BYTES = 64 * 1024;
const PROHIBIDAS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Los campos de `entrada` que no están en `conocidas` ni en `retiradas`,
 * copiados.
 *
 * @param {unknown} entrada
 * @param {ReadonlySet<string>} conocidas
 * @param {ReadonlySet<string>} [retiradas]
 * @returns {Record<string, unknown>}
 */
export function camposDesconocidos(entrada, conocidas, retiradas) {
  /** @type {Record<string, unknown>} */
  const extra = {};
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) return extra;
  const obj = /** @type {Record<string, unknown>} */ (entrada);
  let n = 0;
  for (const k of Object.keys(obj)) {
    if (n >= EXTRA_MAX_CLAVES) break;
    if (conocidas.has(k) || (retiradas && retiradas.has(k))) continue;
    if (PROHIBIDAS.has(k) || k.charAt(0) === "_" || k.length > 64) continue;
    const v = obj[k];
    if (v === undefined || typeof v === "function" || typeof v === "symbol" || typeof v === "bigint") continue;
    let json;
    try { json = JSON.stringify(v); } catch (_) { continue; }
    if (json === undefined || json.length > EXTRA_MAX_BYTES) continue;
    extra[k] = JSON.parse(json);
    n++;
  }
  return extra;
}

/**
 * El objeto `limpio` con los campos desconocidos de `entrada` añadidos.
 * Lo conocido manda: un desconocido nunca lo pisa.
 *
 * @template T
 * @param {unknown} entrada
 * @param {T} limpio
 * @param {ReadonlySet<string>} conocidas
 * @param {ReadonlySet<string>} [retiradas]
 * @returns {T}
 */
export function conDesconocidos(entrada, limpio, conocidas, retiradas) {
  return /** @type {T} */ (Object.assign(camposDesconocidos(entrada, conocidas, retiradas), limpio));
}
