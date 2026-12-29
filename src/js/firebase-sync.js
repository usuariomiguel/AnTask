/**
 * AnsoSync — módulo de sincronización Firebase (API modular v9+).
 *
 * Tree-shakeable: solo se incluye en el bundle final lo que importa.
 *
 * Para activar la sincronización entre dispositivos:
 *
 *  1. Ve a https://console.firebase.google.com y crea un proyecto.
 *  2. En el proyecto, añade una app web (icono </>) y copia la config.
 *  3. Activa Authentication → métodos de inicio de sesión → Google, y
 *     también "Enlace de email (sin contraseña)" y "Correo electrónico/
 *     contraseña" — alternativas a Google para la PWA instalada en iOS,
 *     donde Google bloquea el login dentro de un WebView embebido (ver
 *     signInWithEmailLinkTo() y signInWithPassword()/signUpWithPassword()
 *     más abajo).
 *  4. Activa Firestore Database → crear base de datos → modo producción.
 *  5. En Firestore → Reglas, sustituye el contenido por estas. Son tres
 *     documentos por usuario (data, notas y meta) y CADA UNO necesita su
 *     bloque: uno sin regla queda denegado entero (leer, guardar y borrar).
 *     Las notas estuvieron así sin sincronizar hasta el 14-dic-2026, y el
 *     borrado de cuenta (deleteAccount) borra los tres en un solo lote, así
 *     que con uno solo denegado no borra ninguno.
 *
 *       rules_version = '2';
 *       service cloud.firestore {
 *         match /databases/{database}/documents {
 *           match /users/{uid}/workspace/data {
 *             allow read: if request.auth != null && request.auth.uid == uid;
 *             allow write: if request.auth != null && request.auth.uid == uid
 *                          && request.resource.data.projects is list
 *                          && request.resource.data.projects.size() <= 200;
 *             allow delete: if request.auth != null && request.auth.uid == uid;
 *           }
 *           match /users/{uid}/workspace/notas {
 *             allow read: if request.auth != null && request.auth.uid == uid;
 *             allow write: if request.auth != null && request.auth.uid == uid
 *                          && request.resource.data.notas is list;
 *             allow delete: if request.auth != null && request.auth.uid == uid;
 *           }
 *           match /users/{uid}/workspace/meta {
 *             allow read: if request.auth != null && request.auth.uid == uid;
 *             allow write: if request.auth != null && request.auth.uid == uid
 *                          && request.resource.data.keys().hasOnly(["lastSeen", "email"])
 *                          && request.resource.data.lastSeen == request.time;
 *             allow delete: if request.auth != null && request.auth.uid == uid;
 *           }
 *         }
 *       }
 *
 *     Los «allow delete» van aparte porque las reglas de write miran los
 *     datos que llegan (request.resource), y un borrado no trae datos: esa
 *     comprobación lo rechazaría con permission-denied.
 *
 *  6. Rellena los valores de firebaseConfig a continuación con los de tu app.
 */

import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  EmailAuthProvider,
  signInWithCredential,
  OAuthProvider,
  revokeAccessToken,
  updateProfile,
} from "firebase/auth";
import { modalAlert, modalPrompt } from "./ui/modal.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { markSyncEnabled, clearSyncEnabled } from "./sync-loader.js";
import { borrarCuenta, conPlazo, PLAZO_RECIENTE_MS, PLAZO_BORRADO_MS } from "./cuenta/borrar.js";
import { esNativo } from "./nativo.js";
import { esCancelacionApple, revocarCodigoApple } from "./cuenta/apple.js";
import { proPublicado, setEstadoPro } from "./pro/pro.js";

// El login con Google vuelve a la app a través de la página /__/auth/handler
// del `authDomain`. Si ese dominio es otro (antask-7a86f.firebaseapp.com), el
// navegador no deja a la app leer el resultado —bloqueo de almacenamiento
// entre dominios, activo en Chrome, Safari y Firefox desde 2023— y el login
// por redirección (el de la app instalada) volvía sin sesión: se entraba en
// Google pero la app no se enteraba. Por eso el `authDomain` es el propio
// dominio de la app, y Vercel reenvía /__/auth/* a Firebase (vercel.json).
//
// En local y en las vistas previas de Vercel (*.vercel.app) se mantiene el de
// Firebase: allí no está la redirección autorizada en el cliente OAuth de
// Google, y el login en pestaña (ventana emergente) funciona igual.
const AUTH_DOMAIN_FIREBASE = "antask-7a86f.firebaseapp.com";
function _authDomain() {
  const host = window.location.hostname;
  if (!host || host === "localhost" || host === "127.0.0.1" ||
      /\.local$/.test(host) || /\.vercel\.app$/.test(host)) {
    return AUTH_DOMAIN_FIREBASE;
  }
  return window.location.host;
}

const firebaseConfig = {
  apiKey:            "AIzaSyCEZw4jJ_FAHnmZXI66wr3VlPbFQZDVlSE",
  authDomain:        _authDomain(),
  projectId:         "antask-7a86f",
  storageBucket:     "antask-7a86f.firebasestorage.app",
  messagingSenderId: "643446618554",
  appId:             "1:643446618554:web:03aa51901153a69921c583",
};

// No hace nada si la config no ha sido rellenada
if (firebaseConfig.apiKey === "YOUR_API_KEY") {
  window.AnsoSync = null;
} else {
  let app, auth, db;
  try {
    app  = initializeApp(firebaseConfig);
    // IndexedDB en vez de la persistencia por defecto (localStorage):
    // en la PWA instalada en iOS ("añadir a pantalla de inicio"), el
    // viaje de ida y vuelta a accounts.google.com de signInWithRedirect
    // pierde a veces el estado guardado en localStorage —Safari lo
    // aísla de forma más agresiva ahí que en una pestaña normal—, así
    // que getRedirectResult() volvía sin usuario y sin error: el login
    // se completaba en Google pero, al volver, la app no tenía ni idea
    // de que había pasado nada. IndexedDB sobrevive a ese viaje con más
    // fiabilidad. Es la mitigación que recomienda la propia documentación
    // de Firebase para este caso — no hay garantía absoluta (es una
    // limitación de la plataforma, no solo de esta app), pero es la
    // que mejor resultado da.
    auth = initializeAuth(app, {
      persistence: indexedDBLocalPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    // Persistencia offline con soporte multi-tab. Si falla (ej. modo
    // incógnito sin IndexedDB), Firestore sigue funcionando en memoria.
    db   = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (err) {
    console.warn("AnsoSync: error inicializando Firebase:", err);
    window.AnsoSync = null;
  }

  if (app && auth && db) {
    let _user           = null;
    let _unsubscribe    = null;
    let _onRemoteChange = null;
    let _onAuthChange   = null;
    let _onFirstConnect = null;
    // Notas: su propio documento (workspace/notas), su escucha y su guardado.
    let _onNotas        = null;
    let _unsubNotas     = null;
    let _saveNotasTimer = null;
    let _avisoTamanoNotas = false;
    let _syncPaused     = false;
    let _saveTimer      = null;
    // Aviso de «demasiado grande para sincronizar», una vez por sesión.
    let _avisoTamano    = false;
    // Mientras se borra la cuenta (y después, si se queda a medias), esta
    // sesión no escribe NADA en la nube: ni guardados, ni notas, ni el último
    // acceso. Si no, el dispositivo volvería a subir lo que se está borrando.
    // Se levanta al entrar con una cuenta.
    let _borrando       = false;

    // AnTrack Pro (pro/pro.js): el documento pro/{uid}, fuera de users/ para
    // que las reglas lo dejen leer a su dueño pero no escribirlo (solo lo
    // escribe el servidor al cobrar, api/pro-lemon.js). Solo se escucha con
    // Pro publicado: antes, ni se pide ni da error si las reglas aún no
    // existen.
    let _dejarDeOirPro  = null;
    function _oirPro(user) {
      if (_dejarDeOirPro) { _dejarDeOirPro(); _dejarDeOirPro = null; }
      if (!user) { setEstadoPro(null, null, false); return; }
      setEstadoPro(user.uid, user.email || null);
      if (!proPublicado()) return;
      _dejarDeOirPro = onSnapshot(doc(db, "pro", user.uid), function (snap) {
        const datos = snap.exists() ? snap.data() : null;
        setEstadoPro(user.uid, user.email || null, !!datos && datos.activo === true);
      }, function (err) {
        // Sin red o sin permiso: se queda la copia local de pro/pro.js.
        console.warn("AnsoSync: no se pudo leer el estado de Pro:", err && err.code);
      });
    }

    function docRef() {
      return doc(db, "users", _user.uid, "workspace", "data");
    }

    /** Las notas van aparte de las tareas: si llenaran el 1 MB de
     *  workspace/data, las tareas también dejarían de sincronizarse. */
    function notasRef() {
      return doc(db, "users", _user.uid, "workspace", "notas");
    }

    /**
     * Escucha las notas. La primera lectura va al servidor (como la de
     * las tareas) y se entrega con `primera = true`. Si falla del todo
     * (sin red ni caché) NO se entrega nada: entregar una lista vacía
     * haría que este dispositivo subiera solo las suyas y pisara las de
     * la nube. Hasta que llegue esa primera lectura, script.js no sube.
     */
    function startListeningNotas() {
      if (_unsubNotas) _unsubNotas();
      let primeraHecha = false;
      getDocFromServer(notasRef())
        .catch(function () { return getDoc(notasRef()); })
        .then(function (snap) {
          primeraHecha = true;
          const d = snap.exists() ? snap.data() : null;
          if (typeof _onNotas === "function") _onNotas(d && Array.isArray(d.notas) ? d.notas : [], true);
        })
        .catch(function (err) {
          console.warn("AnsoSync: no se pudieron leer las notas:", err);
        });
      _unsubNotas = onSnapshot(notasRef(), function (snap) {
        if (!primeraHecha || !snap.exists()) return;
        const d = snap.data();
        if (d && Array.isArray(d.notas) && typeof _onNotas === "function") _onNotas(d.notas, false);
      }, function (err) {
        console.warn("AnsoSync: error en el listener de notas:", err);
      });
    }

    function startListening() {
      if (_unsubscribe) _unsubscribe();

      // La primera lectura se pide siempre al servidor, no a la caché offline
      // de Firestore: si este dispositivo ya tuvo esta cuenta abierta antes
      // (u otra sesión dejó algo en IndexedDB), el primer onSnapshot podría
      // devolver esa copia vieja antes de que llegue la del servidor, y ese
      // dato viejo se trataría como "el estado de la nube" al conectar.
      // Solo si no hay red caemos a la caché con getDoc.
      let firstConnectDone = false;
      getDocFromServer(docRef())
        .catch(function () { return getDoc(docRef()); })
        .then(function (snap) {
          firstConnectDone = true;
          if (typeof _onFirstConnect === "function") {
            _onFirstConnect(snap.exists() ? snap.data() : null);
          }
        })
        .catch(function (err) {
          firstConnectDone = true;
          console.warn("AnsoSync: error obteniendo datos iniciales:", err);
          if (typeof _onFirstConnect === "function") _onFirstConnect(null);
        });

      _unsubscribe = onSnapshot(docRef(), function (snap) {
        // Ignoramos snapshots mientras la primera lectura (arriba) no se
        // haya resuelto todavía, para no procesar el mismo dato dos veces
        // por dos caminos distintos.
        if (_syncPaused || !firstConnectDone) return;

        if (!snap.exists()) return;
        const data = snap.data();
        // Se pasa el documento entero, no campo a campo: así un campo
        // nuevo no obliga a tocar también este punto (y `habits` puede
        // llegar como `undefined` desde un cliente antiguo, que es
        // información distinta de "lista vacía" — ver _syncApplyRemote).
        if (data && Array.isArray(data.projects) &&
            typeof _onRemoteChange === "function") {
          _onRemoteChange(data, data.updatedAt);
        }
      }, function (err) {
        console.warn("AnsoSync: error en listener:", err);
      });

      // Las notas, en paralelo y por su cuenta (ver startListeningNotas).
      startListeningNotas();
    }

    function stopListening() {
      if (_unsubscribe) { _unsubscribe(); _unsubscribe = null; }
      if (_unsubNotas) { _unsubNotas(); _unsubNotas = null; }
      if (_saveNotasTimer) { clearTimeout(_saveNotasTimer); _saveNotasTimer = null; }
    }

    /**
     * Último acceso: la «Fecha de acceso» de Firebase Authentication solo
     * cambia al INICIAR sesión, y quien ya la tiene abierta nunca vuelve a
     * hacerlo. Así que la app lo apunta ella misma, una vez al día como
     * mucho, al conectar y al volver a la app.
     *
     * Va en un documento aparte (workspace/meta), no en workspace/data: ese
     * lo escucha onSnapshot en todos los dispositivos, y escribir ahí haría
     * llegar el documento entero como «cambio remoto», con riesgo de pisar
     * una edición que aún no se ha guardado. Lleva el email para que en la
     * consola de Firestore se sepa de quién es sin cruzar UIDs.
     */
    function anotarAcceso() {
      if (!_user || _borrando) return;
      var hoy = new Date().toISOString().slice(0, 10);
      var clave = "antrack-lastseen-" + _user.uid;
      try { if (localStorage.getItem(clave) === hoy) return; } catch (e) { /* sin storage: se anota igual */ }
      setDoc(doc(db, "users", _user.uid, "workspace", "meta"), {
        lastSeen: serverTimestamp(),
        email:    _user.email || null,
      }, { merge: true }).then(function () {
        try { localStorage.setItem(clave, hoy); } catch (e) { /* ignorado */ }
      }).catch(function (err) {
        // Nunca molesta al usuario: es solo una estadística.
        console.warn("AnsoSync: no se pudo anotar el último acceso:", err);
      });
    }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") anotarAcceso();
    });

    // Con la app instalada (PWA standalone/en el móvil, sin barra del
    // navegador alrededor) `signInWithPopup` falla de forma intermitente:
    // el popup de Google no siempre puede avisar a la ventana que lo abrió
    // de que ha terminado (Cross-Origin-Opener-Policy entre ventanas de
    // distinto origen), y Firebase lo interpreta como que el usuario ha
    // cancelado el login (`auth/user-cancelled`) aunque haya completado el
    // proceso con normalidad. `signInWithRedirect` esquiva el problema del
    // todo: navega la propia ventana a Google y vuelve, sin segunda ventana.
    function _isStandalone() {
      return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
             window.navigator.standalone === true;
    }

    // App nativa (Capacitor): Google no deja iniciar sesión dentro de una
    // vista web, ni con ventana ni con redirección. Se hace con el SDK
    // nativo (plugin @capacitor-firebase/authentication), que solo devuelve
    // las credenciales (skipNativeAuth en capacitor.config.json); con ellas
    // se entra aquí, en el SDK web, que es el que usan Firestore y el resto
    // de la app. El plugin se carga solo en la app: la web no lo descarga.
    function _credencialGoogleNativa() {
      return import("@capacitor-firebase/authentication").then(function (m) {
        return m.FirebaseAuthentication.signInWithGoogle();
      }).then(function (r) {
        var c = r && r.credential;
        if (!c || !c.idToken) {
          // Sin credenciales es que se ha cerrado la hoja de Google.
          throw Object.assign(new Error("Sin credenciales de Google"), { code: "auth/popup-closed-by-user" });
        }
        return GoogleAuthProvider.credential(c.idToken, c.accessToken);
      });
    }

    // «Iniciar sesión con Apple» (ver cuenta/apple.js). En la app, con la
    // hoja nativa del sistema y el mismo truco que Google: el plugin solo
    // devuelve las credenciales y se entra aquí. Además del pase, trae el
    // código para retirar el permiso al borrar la cuenta, y el nombre, que
    // Apple da solo la primera vez y no llega solo al SDK web.
    function _apple() {
      var p = new OAuthProvider("apple.com");
      p.addScope("email");
      p.addScope("name");
      return p;
    }
    function _credencialAppleNativa() {
      return import("@capacitor-firebase/authentication").then(function (m) {
        return m.FirebaseAuthentication.signInWithApple();
      }).then(function (r) {
        var c = r && r.credential;
        if (!c || !c.idToken) {
          throw Object.assign(new Error("Sin credenciales de Apple"), { code: "auth/popup-closed-by-user" });
        }
        return {
          cred: _apple().credential({ idToken: c.idToken, rawNonce: c.nonce }),
          codigo: c.authorizationCode || "",
          nombre: (r.user && r.user.displayName) || "",
        };
      }, function (e) {
        if (esCancelacionApple(e)) {
          throw Object.assign(new Error("Hoja de Apple cerrada"), { code: "auth/popup-closed-by-user" });
        }
        throw e;
      });
    }

    window.AnsoSync = {
      isConfigured: true,

      /**
       * Inicializa auth y el listener en tiempo real.
       * @param {Function|null} onRemoteChange  llamado cuando otro dispositivo guarda
       * @param {Function|null} onAuthChange    llamado cuando el estado de auth cambia
       * @param {Function|null} onFirstConnect  llamado una vez al conectar; recibe los
       *                                         datos de la nube (o null si no hay)
       */
      init: function (onRemoteChange, onAuthChange, onFirstConnect, onNotas) {
        _onRemoteChange = onRemoteChange;
        _onAuthChange   = onAuthChange;
        _onFirstConnect = onFirstConnect;
        _onNotas        = onNotas || null;
        // ¿Veníamos de un signInWithRedirect? La marca la deja signIn()
        // justo antes de salir hacia Google, en sessionStorage (no
        // localStorage: solo debe importar el viaje de ida y vuelta
        // actual, no quedarse pegada para siempre). Se limpia aquí, se
        // haya completado el login o no.
        var vinoDeRedirect = false;
        try {
          vinoDeRedirect = sessionStorage.getItem("antrack-redirect-pending") === "1";
          sessionStorage.removeItem("antrack-redirect-pending");
        } catch (e) { /* sessionStorage bloqueado: sin aviso, no rompe nada */ }

        // ¿Es la vuelta de un enlace de email de inicio de sesión sin
        // contraseña? (ver signInWithEmailLinkTo() más abajo). Alternativa
        // a Google pensada para la PWA instalada en iOS: Google bloquea el
        // login dentro de un WebView embebido, pero este método no pasa
        // por la pantalla de consentimiento de Google en absoluto.
        if (isSignInWithEmailLink(auth, window.location.href)) {
          var savedEmail = null;
          try { savedEmail = localStorage.getItem("antrack-email-for-signin"); } catch (e) {}
          Promise.resolve(savedEmail || modalPrompt(
            "¿Con qué email pediste el enlace?", "", "tu@email.com"
          )).then(function (email) {
            if (!email) return;
            return signInWithEmailLink(auth, email, window.location.href).then(function () {
              try { localStorage.removeItem("antrack-email-for-signin"); } catch (e) {}
              // Limpia el enlace de la URL — si no, un refresco reintenta
              // el mismo oobCode ya consumido y falla.
              history.replaceState(null, "", window.location.pathname);
            });
          }).catch(function (err) {
            console.warn("AnsoSync: error completando el login por email:", err);
            var msg = err.code === "auth/invalid-action-code"
              ? "Este enlace ya no es válido — puede que ya lo hayas usado o haya caducado. Pide uno nuevo."
              : "Error al completar el inicio de sesión: " + (err.message || err.code);
            modalAlert(msg, "error");
          });
        }

        // Recoge el resultado si veníamos de un signInWithRedirect — sin
        // esto, un error del redirect (dominio no autorizado, etc.) se
        // perdía en silencio: onAuthStateChanged solo avisa de logins que
        // SÍ cuajan, nunca de por qué uno ha fallado. Antes solo se
        // registraba en consola: en la PWA instalada, quien vuelve de
        // Google tras un fallo no ve nada — "no me deja loguearme" sin
        // ninguna pista de por qué. Mismo mapeo de mensajes que el
        // catch de signIn() en sections-and-profile.js.
        getRedirectResult(auth).then(function (result) {
          // En iOS, la PWA instalada a veces pierde el estado del login
          // durante el viaje a Google y de vuelta (ver el comentario en
          // initializeAuth más arriba): ni error ni usuario, solo `null`,
          // aunque el login se completara en Google con normalidad. Sin
          // esta comprobación, quien vuelve de un redirect real se
          // queda mirando la app sin ningún indicio de qué ha pasado.
          if (!result && vinoDeRedirect) {
            modalAlert("No se ha podido completar el inicio de sesión al volver de Google. Inténtalo de nuevo; si persiste, prueba a iniciar sesión desde el navegador en vez de la app instalada, o con tu email.", "error");
          }
        }).catch(function (err) {
          console.warn("AnsoSync: error en el resultado del redirect de login:", err);
          var msg = err.code === "auth/unauthorized-domain"
            ? "Este dominio no está autorizado en Firebase. Añádelo en Firebase Console → Authentication → Dominios autorizados."
            : err.code === "auth/user-cancelled" || err.code === "auth/cancelled-popup-request"
            ? null // el usuario canceló a propósito, sin aviso
            : "Error al iniciar sesión: " + (err.message || err.code);
          if (msg) modalAlert(msg, "error");
        });
        onAuthStateChanged(auth, function (user) {
          _user = user;
          if (user) _borrando = false;
          // La marca decide si en el próximo arranque Firebase se carga
          // de entrada o se espera al botón. Se lleva aquí porque es el
          // único punto por el que pasan tanto el login como el logout.
          if (user) markSyncEnabled();
          else      clearSyncEnabled();
          if (user) { startListening(); anotarAcceso(); }
          else      stopListening();
          _oirPro(user);
          if (typeof _onAuthChange === "function") _onAuthChange(user);
        });
      },

      signIn: function () {
        if (esNativo()) {
          return _credencialGoogleNativa().then(function (cred) {
            return signInWithCredential(auth, cred);
          });
        }
        const provider = new GoogleAuthProvider();
        if (_isStandalone()) {
          // signInWithRedirect saca de la app entera y vuelve como una
          // carga de página nueva — main.js decide si carga Firebase de
          // entrada mirando hasSyncHistory(), que en un dispositivo recién
          // limpiado no tiene ninguna señal todavía (la marca normal solo
          // se pone DESPUÉS de un login que ya ha tenido éxito). Sin este
          // aviso previo, la vuelta del redirect aterrizaba en una carga
          // que nunca llegaba a cargar Firebase, así que nadie procesaba
          // el resultado: el login se completaba en Google pero la app no
          // se enteraba nunca. Se marca ANTES de salir; si el login se
          // cancela, onAuthStateChanged(null) la retira sola al volver.
          markSyncEnabled();
          // Marca aparte (sessionStorage, no localStorage) para detectar
          // el caso "resultado nulo silencioso" en init(): si getRedirectResult()
          // vuelve sin usuario y sin error pero esta marca sigue puesta, es que
          // el redirect se completó en Google y la app perdió el estado al volver.
          try { sessionStorage.setItem("antrack-redirect-pending", "1"); } catch (e) {}
          return signInWithRedirect(auth, provider);
        }
        return signInWithPopup(auth, provider);
      },

      /**
       * «Iniciar sesión con Apple», junto a Google (no en su lugar). En la
       * app, con la hoja nativa; en la web, igual que Google: ventana, o
       * redirección con la app instalada.
       */
      signInWithApple: function () {
        if (esNativo()) {
          return _credencialAppleNativa().then(function (a) {
            return signInWithCredential(auth, a.cred).then(function (res) {
              var u = res && res.user;
              if (!a.nombre || !u || u.displayName) return res;
              return updateProfile(u, { displayName: a.nombre }).then(function () {
                // El aviso de sesión ya salió sin nombre: se repite con él.
                if (typeof _onAuthChange === "function" && auth.currentUser === u) _onAuthChange(u);
                return res;
              }, function () { return res; });
            });
          });
        }
        if (_isStandalone()) {
          // Lo mismo que con Google en signIn(), por las mismas razones.
          markSyncEnabled();
          try { sessionStorage.setItem("antrack-redirect-pending", "1"); } catch (e) {}
          return signInWithRedirect(auth, _apple());
        }
        return signInWithPopup(auth, _apple());
      },

      /**
       * Alternativa a signIn() con Google: envía un enlace de un solo uso
       * al email indicado. Pensada para la PWA instalada en iOS, donde
       * Google bloquea el login dentro de un WebView embebido — este
       * método no pasa por la pantalla de consentimiento de Google.
       *
       * El enlace hay que abrirlo en el mismo dispositivo/app desde el
       * que se pidió para que complete el login ahí (ver el bloque
       * isSignInWithEmailLink() en init()); en otro contexto, se pide el
       * email otra vez y el login se completa allí en su lugar.
       * @param {string} email
       */
      signInWithEmailLinkTo: function (email) {
        var actionCodeSettings = {
          url: window.location.origin + window.location.pathname,
          handleCodeInApp: true,
        };
        return sendSignInLinkToEmail(auth, email, actionCodeSettings).then(function () {
          try { localStorage.setItem("antrack-email-for-signin", email); } catch (e) {}
        });
      },

      /**
       * Otra alternativa a Google, pensada para lo mismo (la PWA instalada
       * en iOS): email + contraseña no pasa por ningún dominio externo, así
       * que no lo bloquea la política de Google contra WebViews embebidos.
       * @param {string} email
       * @param {string} password
       */
      signInWithPassword: function (email, password) {
        return signInWithEmailAndPassword(auth, email, password);
      },

      /** @param {string} email @param {string} password */
      signUpWithPassword: function (email, password) {
        return createUserWithEmailAndPassword(auth, email, password);
      },

      signOut: function () {
        stopListening();
        _user = null;
        // En la app, cerrar también la sesión nativa de Google: si no, el
        // próximo inicio entraría solo con la misma cuenta, sin dejar elegir.
        if (esNativo()) {
          import("@capacitor-firebase/authentication").then(function (m) {
            return m.FirebaseAuthentication.signOut();
          }).catch(function () { /* sin sesión nativa: nada que cerrar */ });
        }
        return fbSignOut(auth);
      },

      getUser: function () { return _user; },

      /**
       * Borra la cuenta y todo lo suyo en la nube: los documentos data,
       * notas y meta de workspace, y después el usuario. El orden de los
       * pasos (y por qué) está en cuenta/borrar.js; aquí solo se le pasan
       * las piezas de Firebase.
       *
       * Devuelve el uid, para que quien llama olvide también la copia de la
       * cuenta que guarda este dispositivo. Si falla a mitad («antrack/a-medias»
       * o «antrack/datos-sin-confirmar»), la sincronización se queda parada:
       * hay que cerrar la sesión, no reanudarla.
       *
       * @param {{clave?: string}} [opts] - La contraseña, si la cuenta la tiene
       * @returns {Promise<string>}
       */
      deleteAccount: function (opts) {
        const user = auth.currentUser;
        if (!user) {
          return Promise.reject(Object.assign(new Error("antrack/sin-sesion"), { code: "antrack/sin-sesion" }));
        }
        const uid = user.uid;
        const conGoogle = user.providerData.some(function (p) { return p.providerId === "google.com"; });
        const conApple  = user.providerData.some(function (p) { return p.providerId === "apple.com"; });
        return borrarCuenta({
          clave: (opts && opts.clave) || "",
          esReciente: function () {
            return user.getIdTokenResult().then(function (r) {
              return Date.now() - Date.parse(r.authTime) < PLAZO_RECIENTE_MS;
            });
          },
          reautenticarConClave: function (clave) {
            return reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email || "", clave));
          },
          // En la app instalada la ventana de Google falla a menudo (ver
          // _isStandalone): allí se pide volver a entrar y borrar enseguida.
          // En la app nativa se vuelve a entrar con el SDK nativo (ver
          // _credencialGoogleNativa); en la web, con la ventana de Google.
          puedeVentanaGoogle: conGoogle && (esNativo() || !_isStandalone()),
          reautenticarConGoogle: function () {
            if (esNativo()) {
              return _credencialGoogleNativa().then(function (cred) {
                return reauthenticateWithCredential(user, cred);
              });
            }
            return reauthenticateWithPopup(user, new GoogleAuthProvider());
          },
          // Apple: se vuelve a entrar siempre, para sacar con qué retirarle
          // el permiso a la app (ver cuenta/borrar.js). En la app instalada
          // la ventana falla como la de Google: allí se sigue sin retirarlo.
          conApple: conApple && (esNativo() || !_isStandalone()),
          reautenticarConApple: function () {
            if (esNativo()) {
              return _credencialAppleNativa().then(function (a) {
                return reauthenticateWithCredential(user, a.cred).then(function () {
                  return { tipo: "codigo", token: a.codigo };
                });
              });
            }
            return reauthenticateWithPopup(user, _apple()).then(function (res) {
              var c = OAuthProvider.credentialFromResult(res);
              return { tipo: "acceso", token: (c && c.accessToken) || "" };
            });
          },
          revocarApple: function (permiso) {
            if (!permiso || !permiso.token) return Promise.resolve();
            if (permiso.tipo === "acceso") return revokeAccessToken(auth, permiso.token);
            return user.getIdToken().then(function (idToken) {
              return revocarCodigoApple(fetch, firebaseConfig.apiKey, idToken, permiso.token);
            });
          },
          comprobarConexion: function () { return getDocFromServer(docRef()); },
          pararSync: function () {
            _borrando = true;
            if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
            stopListening();
          },
          borrarDatos: function () {
            const lote = writeBatch(db);
            ["data", "notas", "meta"].forEach(function (d) {
              lote.delete(doc(db, "users", uid, "workspace", d));
            });
            return conPlazo(lote.commit(), PLAZO_BORRADO_MS);
          },
          borrarUsuario: function () { return deleteUser(user); },
        }).then(function () {
          // Ya no hay cuenta: que nada (guardados, copia local) la use más.
          _user = null;
          return uid;
        });
      },

      /**
       * Guarda las notas en su documento, con debounce de 2 s. Escribe la
       * lista entera (sin merge): script.js solo llama aquí con la lista
       * YA unida con la de la nube, y si dos dispositivos escriben a la
       * vez, el que reciba la escritura del otro la une y vuelve a subir.
       * @param {any[]} notas
       */
      scheduleSaveNotas: function (notas) {
        if (!_user || _borrando || !Array.isArray(notas)) return;
        if (_saveNotasTimer) clearTimeout(_saveNotasTimer);
        _saveNotasTimer = setTimeout(function () {
          _saveNotasTimer = null;
          setDoc(notasRef(), { notas: notas, updatedAt: serverTimestamp(), version: 1 })
            .catch(function (err) {
              console.warn("AnsoSync: error guardando las notas:", err);
              var grande = err && err.code === "invalid-argument" &&
                /maximum|size|bytes|large/i.test(err.message || "");
              if (grande && !_avisoTamanoNotas) {
                _avisoTamanoNotas = true;
                modalAlert("Tus notas ocupan más de lo que admite la sincronización (1 MB). Se siguen guardando en este dispositivo, pero no en la nube. Acorta o borra alguna nota muy larga para que vuelvan a sincronizarse.", "error");
              }
            });
        }, 2000);
      },

      /**
       * Guarda el workspace en la nube con un debounce de 2 s.
       * Pausa el listener para evitar el bucle escritura → snapshot.
       *
       * Recibe un objeto y no argumentos sueltos a propósito: hay siete
       * puntos de llamada, y con la firma posicional cada campo nuevo
       * obligaba a tocarlos todos.
       *
       * @param {{projects: any[], sections?: any[], habits?: any[], activity?: any[]}} workspace
       */
      scheduleSave: function (workspace) {
        if (!_user || _borrando) return;
        if (!workspace || !Array.isArray(workspace.projects)) return;
        if (_saveTimer) clearTimeout(_saveTimer);
        _saveTimer = setTimeout(function () {
          _syncPaused = true;
          // `habits` solo va si el llamante lo incluye. Omitirlo no es lo
          // mismo que mandar []: con merge, un campo ausente se queda como
          // esté en la nube, y un array vacío lo BORRA. Ver _workspace().
          var payload = {
            projects:        workspace.projects,
            sections:        workspace.sections || [],
            updatedAt:       serverTimestamp(),
            version:         3,
          };
          if (Array.isArray(workspace.habits)) payload.habits = workspace.habits;
          // El registro de actividad, igual: solo si viene. Se une por id
          // al llegar (ver unirActividad), no se pisa.
          if (Array.isArray(workspace.activity)) payload.activity = workspace.activity;
          setDoc(docRef(), payload, {
            // Sin `merge` este setDoc REEMPLAZA el documento entero, así que
            // un cliente que no conozca algún campo lo borra de la nube al
            // guardar — y con la PWA instalada es normal que un dispositivo
            // vaya por detrás varias versiones durante días. Con merge, los
            // campos que este cliente no envía se quedan como estaban.
            //
            // No cambia nada para `projects`/`sections`: siempre se envían,
            // y los arrays se reemplazan enteros con merge o sin él. Solo
            // protege lo que este cliente todavía no sabe escribir.
            merge: true,
          }).then(function () {
            setTimeout(function () { _syncPaused = false; }, 1500);
          }).catch(function (err) {
            _syncPaused = false;
            console.warn("AnsoSync: error guardando en la nube:", err);
            // Todo el espacio va en un solo documento y Firestore no admite
            // más de 1 MB por documento. Con notas de hasta 3.000 palabras es
            // posible llegar, y antes el fallo solo iba a la consola: la
            // nube dejaba de actualizarse sin que nadie lo supiera.
            var grande = err && err.code === "invalid-argument" &&
              /maximum|size|bytes|large/i.test(err.message || "");
            if (grande && !_avisoTamano) {
              _avisoTamano = true;
              modalAlert("Tus datos ocupan más de lo que admite la sincronización (1 MB). Se siguen guardando en este dispositivo, pero no en la nube. Acorta alguna nota muy larga para que vuelva a sincronizarse.", "error");
            }
          });
        }, 2000);
      },
    };

    // Auto-init: script.js registra los callbacks en window._ansoSyncCallbacks
    // antes de que este módulo cargue. Los recogemos aquí para que el botón
    // "Sincronizar con Google" aparezca sin necesidad de un reload.
    var cbs = window._ansoSyncCallbacks;
    if (cbs) {
      window.AnsoSync.init(cbs.onRemoteChange, cbs.onAuthChange, cbs.onFirstConnect, cbs.onNotas);
    }
  }
}
