// ═══════════════════════════════════════════════════════════════
// ANTRACK PRO: quién lo tiene y qué se bloquea sin él
// ═══════════════════════════════════════════════════════════════
// El plan está en docs/PRO.md: 5 € una sola vez, ligado a la cuenta. De
// pago: los colores de acento, la vista Actividad, las plantillas de lista
// y, cuando exista, dictar por voz.
//
// Publicado o no: con VITE_PRO=1 en el build (Vercel › Environment
// Variables). Sin ella no se bloquea nada y la app sigue entera gratis. En
// la app de iPhone sigue apagado aunque esté la variable: allí solo se
// puede vender con la compra integrada de Apple (norma 3.1.1 de la App
// Store), y todavía no está.
//
// Quién tiene Pro: el documento pro/{uid} de Firestore, que solo escribe el
// servidor (api/pro-lemon.js) y la app solo puede leer. Lo escucha
// firebase-sync.js y lo pasa aquí con setEstadoPro(). Se guarda una copia
// en localStorage para no bloquear a quien ya ha pagado mientras carga
// Firebase o sin conexión.

import { esNativo } from "../nativo.js";

/** Lo que va en Pro. «voz» todavía no existe en la app. */
export const FUNCIONES_PRO = ["acentos", "actividad", "plantillas", "voz"];

/** Copia local del estado: { uid, esPro }. */
export const PRO_KEY = "antrack-pro";

/** Solo en desarrollo: «1» publica Pro sin tocar el build (para las pruebas). */
export const PRO_PRUEBA_KEY = "antrack-pro-prueba";

/** @type {{ uid: string|null, email: string|null, esPro: boolean }} */
let _estado = _leerCache();

/** @type {Array<() => void>} */
const _oyentes = [];

function _leerCache() {
  try {
    const c = JSON.parse(localStorage.getItem(PRO_KEY) || "null");
    if (c && typeof c.uid === "string" && c.uid) {
      return { uid: c.uid, email: null, esPro: c.esPro === true };
    }
  } catch (e) { /* storage bloqueado o JSON roto: como sin Pro */ }
  return { uid: null, email: null, esPro: false };
}

/**
 * ¿Se cobra ya por Pro? Apagado, nada se bloquea.
 * @returns {boolean}
 */
export function proPublicado() {
  if (esNativo()) return false;
  if (import.meta.env.VITE_PRO === "1") return true;
  if (import.meta.env.DEV) {
    try { return localStorage.getItem(PRO_PRUEBA_KEY) === "1"; } catch (e) { /* sin storage */ }
  }
  return false;
}

/** ¿Esta cuenta tiene Pro? (Con Pro sin publicar da igual: no se mira.) */
export function tienePro() {
  return _estado.esPro;
}

/**
 * ¿Hay que enseñar el candado en esta función?
 * @param {string} funcion  una de FUNCIONES_PRO
 */
export function bloqueado(funcion) {
  if (FUNCIONES_PRO.indexOf(funcion) === -1) return false;
  return proPublicado() && !_estado.esPro;
}

/** La cuenta con la que se compraría: { uid, email }, o nulls sin sesión. */
export function cuentaPro() {
  return { uid: _estado.uid, email: _estado.email };
}

/**
 * Lo llama firebase-sync.js al cambiar la sesión y al llegar pro/{uid}.
 * Sin uid (sesión cerrada) se borra la copia local.
 *
 * @param {string|null} uid
 * @param {string|null} email
 * @param {boolean} [esPro]  sin él, se mantiene lo que hubiera para ese
 *                           mismo uid (al iniciar sesión, mientras llega
 *                           el documento)
 */
export function setEstadoPro(uid, email, esPro) {
  const antes = _estado;
  const mismo = !!uid && uid === antes.uid;
  const pro = !!uid && (esPro === undefined ? mismo && antes.esPro : esPro === true);
  _estado = { uid: uid || null, email: email || null, esPro: pro };
  try {
    if (_estado.uid) localStorage.setItem(PRO_KEY, JSON.stringify({ uid: _estado.uid, esPro: _estado.esPro }));
    else localStorage.removeItem(PRO_KEY);
  } catch (e) { /* sin storage: solo dura esta sesión */ }
  if (antes.uid !== _estado.uid || antes.esPro !== _estado.esPro || antes.email !== _estado.email) {
    _oyentes.slice().forEach(function (fn) {
      try { fn(); } catch (e) { console.warn("Pro: error en un oyente", e); }
    });
  }
}

/**
 * Avisa cuando cambia la sesión o el estado de Pro.
 * @param {() => void} fn
 * @returns {() => void} para dejar de oír
 */
export function onCambioPro(fn) {
  _oyentes.push(fn);
  return function () {
    const i = _oyentes.indexOf(fn);
    if (i !== -1) _oyentes.splice(i, 1);
  };
}

/**
 * El enlace de pago de Lemon Squeezy (VITE_PRO_CHECKOUT_URL) con el uid
 * de la cuenta, que el aviso de la compra devuelve en meta.custom_data, y
 * el email ya puesto. Null sin sesión o sin enlace configurado.
 * @returns {string|null}
 */
export function urlCompra() {
  const base = import.meta.env.VITE_PRO_CHECKOUT_URL;
  if (!base || !_estado.uid) return null;
  let url;
  try { url = new URL(base); } catch (e) { return null; }
  url.searchParams.set("checkout[custom][uid]", _estado.uid);
  if (_estado.email) url.searchParams.set("checkout[email]", _estado.email);
  return url.toString();
}
