// @ts-check
// ═══════════════════════════════════════════════════════════════
// Borrar la cuenta
//
// Quien puede crear una cuenta tiene que poder borrarla desde la propia
// app: lo exige la App Store (norma 5.1.1(v)) y es el derecho de
// supresión del RGPD. Aquí va el ORDEN de los pasos, separado de Firebase
// para poder probarlo; firebase-sync.js le pasa las piezas de verdad.
//
// El orden es lo que importa, para que nunca quede nada a medias:
//
//  1. Un inicio de sesión reciente. Firebase no deja borrar una cuenta
//     con una sesión de hace más de unos minutos, y si eso se descubriera
//     DESPUÉS de borrar los datos, la cuenta se quedaría viva y vacía.
//     Por eso se resuelve antes de tocar nada: con la contraseña, con
//     otra ventana de Google o, si no se puede, parando aquí. Con Apple
//     se vuelve a entrar siempre (ver el paso 5).
//  2. Conexión de verdad con el servidor. Sin ella, Firestore guarda el
//     borrado en cola y lo aplica más tarde, cuando la app quizá ya ha
//     vuelto a subir los datos. Si no hay servidor, no se empieza.
//  3. Parar la sincronización: ni escuchas ni guardados pendientes, o este
//     dispositivo volvería a subir lo que se está borrando.
//  4. Borrar los datos de la nube.
//  5. Con Apple, retirarle el permiso a la app: Apple lo pide al borrar
//     una cuenta creada con «Iniciar sesión con Apple», y para eso hace
//     falta un código recién sacado, de ahí que en el paso 1 se vuelva a
//     entrar aunque la sesión sea reciente. Si falla, se sigue: lo que
//     importa es que la cuenta y los datos desaparezcan.
//  6. Borrar la cuenta.
//
// Los errores propios llevan un `code` que empieza por «antrack/», como
// los de Firebase, para que la interfaz explique cada caso.
// ═══════════════════════════════════════════════════════════════

/** Firebase pide que la sesión tenga menos de 5 minutos; se deja margen
 *  para lo que tardan los borrados. */
export const PLAZO_RECIENTE_MS = 4 * 60 * 1000;

/** Lo que tarda como mucho en confirmar el servidor el borrado de datos. */
export const PLAZO_BORRADO_MS = 30 * 1000;

/**
 * @param {string} code
 * @param {unknown} [causa]
 */
function errorCon(code, causa) {
  const e = /** @type {Error & {code: string, causa?: unknown}} */ (new Error(code));
  e.code = code;
  if (causa !== undefined) e.causa = causa;
  return e;
}

/**
 * La promesa, o un error «antrack/plazo» si tarda más de `ms`.
 * @template T
 * @param {Promise<T>} promesa
 * @param {number} ms
 * @returns {Promise<T>}
 */
export function conPlazo(promesa, ms) {
  return new Promise(function (resolve, reject) {
    const t = setTimeout(function () { reject(errorCon("antrack/plazo")); }, ms);
    promesa.then(
      function (v) { clearTimeout(t); resolve(v); },
      function (e) { clearTimeout(t); reject(e); }
    );
  });
}

/**
 * @typedef {object} PasosBorrado
 * @property {string}  [clave]                  - Contraseña escrita por el usuario, si la hay
 * @property {() => Promise<boolean>} esReciente - ¿La sesión es de hace menos de PLAZO_RECIENTE_MS?
 * @property {(clave: string) => Promise<unknown>} reautenticarConClave
 * @property {boolean} puedeVentanaGoogle        - Cuenta de Google y fuera de la app instalada
 * @property {() => Promise<unknown>} reautenticarConGoogle
 * @property {boolean} [conApple]                - Cuenta de Apple y desde donde se puede volver a entrar
 * @property {() => Promise<unknown>} [reautenticarConApple] - Vuelve a entrar con Apple; devuelve el permiso que hay que retirar
 * @property {(permiso: unknown) => Promise<unknown>} [revocarApple]
 * @property {() => Promise<unknown>} comprobarConexion - Lee del servidor; falla sin red
 * @property {() => void} pararSync
 * @property {() => Promise<unknown>} borrarDatos
 * @property {() => Promise<unknown>} borrarUsuario
 */

/**
 * Borra la cuenta siguiendo el orden de arriba.
 *
 * Errores:
 *  - los de Firebase al volver a entrar (contraseña mala, ventana
 *    cerrada…): no se ha borrado nada;
 *  - «antrack/requiere-login-reciente»: hace falta volver a entrar y no
 *    se puede desde aquí (Google en la app instalada, o enlace por email
 *    sin contraseña). No se ha borrado nada;
 *  - «antrack/sin-conexion»: no se ha borrado nada;
 *  - «antrack/datos-sin-confirmar»: el servidor no ha confirmado el
 *    borrado de los datos (puede quedar en cola). La cuenta sigue;
 *  - «antrack/a-medias»: los datos ya no están, pero la cuenta sí.
 *
 * En los dos últimos la sincronización ya está parada: quien llama debe
 * cerrar la sesión y olvidar la copia local, no reanudarla.
 *
 * @param {PasosBorrado} p
 * @returns {Promise<void>}
 */
export async function borrarCuenta(p) {
  // 1. Sesión reciente, antes de tocar nada.
  /** @type {unknown} */
  let permisoApple = null;
  if (p.clave) {
    await p.reautenticarConClave(p.clave);
  } else if (p.conApple && p.reautenticarConApple) {
    permisoApple = await p.reautenticarConApple();
  } else if (!(await p.esReciente())) {
    if (!p.puedeVentanaGoogle) throw errorCon("antrack/requiere-login-reciente");
    await p.reautenticarConGoogle();
  }

  // 2. Servidor al otro lado.
  try {
    await p.comprobarConexion();
  } catch (e) {
    throw errorCon("antrack/sin-conexion", e);
  }

  // 3. Que nada vuelva a subir lo que se borra.
  p.pararSync();

  // 4. Los datos de la nube.
  try {
    await p.borrarDatos();
  } catch (e) {
    throw errorCon("antrack/datos-sin-confirmar", e);
  }

  // 5. El permiso de Apple. Antes que la cuenta: sin cuenta no hay sesión
  // con la que pedirlo.
  if (permisoApple && p.revocarApple) {
    try {
      await p.revocarApple(permisoApple);
    } catch (e) {
      console.warn("borrarCuenta: no se ha podido retirar el permiso de Apple:", e);
    }
  }

  // 6. La cuenta.
  try {
    await p.borrarUsuario();
  } catch (e) {
    throw errorCon("antrack/a-medias", e);
  }
}

/**
 * Olvida la copia de la cuenta que guarda este dispositivo: todas las
 * claves que acaban en «-<uid>» (anso-projects-<uid>, antrack-habits-<uid>,
 * antrack-lastseen-<uid>…, incluidas las del nombre antiguo antask-*).
 * El uid de Firebase es una cadena aleatoria larga: no coincide por azar
 * con el final de otra clave.
 *
 * @param {Storage} storage
 * @param {string} uid
 * @returns {string[]} Las claves borradas
 */
export function olvidarCuentaLocal(storage, uid) {
  if (!uid) return [];
  const fin = "-" + uid;
  /** @type {string[]} */
  const quitar = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.endsWith(fin)) quitar.push(k);
  }
  quitar.forEach(function (k) { storage.removeItem(k); });
  return quitar;
}
