// @ts-check
// ═══════════════════════════════════════════════════════════════
// Iniciar sesión con Apple
//
// La App Store pide (norma 4.8) que una app que deja entrar con Google
// ofrezca también una opción como «Iniciar sesión con Apple». Se AÑADE:
// Google sigue igual, y quien ya entra con Google no pierde nada.
//
// Cada forma de entrar es una cuenta distinta en Firebase (como ya pasa
// con Google y con el correo), así que quien entra con Apple ve sus
// propias tareas, no las de su cuenta de Google.
//
// Dónde sale el botón:
//  - en la app de iPhone, siempre (es donde lo exige Apple);
//  - en la web, solo con VITE_LOGIN_APPLE=1, cuando Apple esté configurado
//    también para la web (Services ID en Firebase). Así quien creó la
//    cuenta con Apple en el iPhone puede entrar también desde el PC.
// ═══════════════════════════════════════════════════════════════

import { esNativo, plataforma } from "../nativo.js";

/**
 * ¿Se ofrece «Continuar con Apple» aquí?
 * @param {{nativo?: boolean, plataforma?: string, web?: string}} [donde] - Para las pruebas
 * @returns {boolean}
 */
export function appleDisponible(donde) {
  // Vite rellena import.meta.env al compilar; el tipo no lo sabe.
  const env = /** @type {any} */ (import.meta).env;
  const d = donde || {
    nativo: esNativo(),
    plataforma: plataforma(),
    web: env && env.VITE_LOGIN_APPLE,
  };
  if (d.nativo) return d.plataforma === "ios";
  return d.web === "1";
}

/** El logo de Apple, que pide Apple en el botón (con clase «lucide» para
 *  que tome el tamaño de los demás iconos del botón). */
const LOGO_APPLE = "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701";
export function iconoApple() {
  return '<svg class="lucide icono-apple" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" stroke="none" d="' + LOGO_APPLE + '"/></svg>';
}

/**
 * ¿El error es que se ha cerrado la hoja de Apple sin entrar? El plugin
 * nativo no le pone código: solo trae el mensaje del sistema
 * («…AuthorizationError error 1001»).
 * @param {any} e
 * @returns {boolean}
 */
export function esCancelacionApple(e) {
  if (!e) return false;
  const texto = String(e.message || e.errorMessage || e);
  return /AuthorizationError error 1001\b/.test(texto) || /\bcancel(l)?ed\b/i.test(texto);
}

/**
 * Retira el permiso de Apple con el código que da la hoja nativa al volver
 * a entrar. El SDK web de Firebase solo sabe hacerlo con un token de acceso
 * (lo que da la ventana de Apple en la web); el código nativo va al mismo
 * servicio de Firebase con su tipo, como hace el SDK de iOS.
 *
 * @param {typeof fetch} pedir
 * @param {string} apiKey
 * @param {string} idToken - El de la sesión de Firebase, para que sepa de quién es
 * @param {string} codigo
 * @returns {Promise<void>}
 */
export async function revocarCodigoApple(pedir, apiKey, idToken, codigo) {
  const r = await pedir(
    "https://identitytoolkit.googleapis.com/v2/accounts:revokeToken?key=" + encodeURIComponent(apiKey),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // 3 = código de autorización (TokenType.CODE).
      body: JSON.stringify({ providerId: "apple.com", tokenType: 3, token: codigo, idToken: idToken }),
    }
  );
  if (!r.ok) throw Object.assign(new Error("revokeToken " + r.status), { code: "antrack/revocar-apple" });
}
