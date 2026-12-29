// ═══════════════════════════════════════════════════════════════
// MENÚ DE PERFIL
// ═══════════════════════════════════════════════════════════════

import { t } from "./i18n/index.js";
import { loadSync } from "./sync-loader.js";
import { modalBorrarCuenta } from "./ui/modal.js";
import { olvidarCuentaLocal } from "./cuenta/borrar.js";
import { appleDisponible } from "./cuenta/apple.js";
import { bloqueado, onCambioPro } from "./pro/pro.js";
import { abrirHojaPro, iniciarFilaAjustesPro } from "./pro/hoja-pro.js";

(function initProfileMenu() {
  // Aliases de globales expuestos por otros módulos
  var AnsoNotif                  = window.AnsoNotif                  || null;
  var modalAlert                 = window.modalAlert                 || null;
  var THEME_KEY                  = window.THEME_KEY                  || "mis-tareas-theme";

  var profileBtn      = document.getElementById("profile-btn");
  var profileDropdown = document.getElementById("profile-dropdown");
  var pfExportBtn     = document.getElementById("pf-export-btn");
  var pfImportInput   = document.getElementById("pf-import-input");
  var pfSigninBtn     = document.getElementById("pf-signin-btn");

  if (!profileBtn || !profileDropdown) return;

  // La visibilidad del botón sync la gestiona _updateSyncUI() en script.js
  // cuando Firebase dispara onAuthStateChanged (carga diferida).

  // El menú se coloca con position:fixed sobre el botón en vez de absolute
  // dentro de la sidebar: la sidebar recorta lo que sobresale (overflow:
  // hidden) y su sombra, más ancha que los 8px de margen que hay a cada
  // lado, se veía cortada en seco por los dos bordes. Fijo, ya no depende
  // de ese recorte.
  function colocarPerfil() {
    var wrap = document.getElementById("profile-wrap");
    if (!wrap || profileDropdown.hidden) return;
    // Rects en píxeles escalados por el zoom de 1.1 de las pantallas
    // grandes; los estilos van en píxeles de CSS: se divide.
    var zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    var r = wrap.getBoundingClientRect();
    profileDropdown.style.position = "fixed";
    profileDropdown.style.left   = (r.left / zoom) + "px";
    profileDropdown.style.right  = "auto";
    profileDropdown.style.width  = (r.width / zoom) + "px";
    profileDropdown.style.bottom = ((window.innerHeight - r.top) / zoom + 6) + "px";
  }
  window.addEventListener("resize", colocarPerfil);

  profileBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    var open = !profileDropdown.hidden;
    profileDropdown.hidden = open;
    profileBtn.setAttribute("aria-expanded", String(!open));
    colocarPerfil();
  });

  document.addEventListener("click", function(e) {
    if (!profileDropdown.hidden) {
      var wrap = document.getElementById("profile-wrap");
      if (wrap && !wrap.contains(e.target)) {
        profileDropdown.hidden = true;
        profileBtn.setAttribute("aria-expanded", "false");
      }
    }
  });

  if (pfExportBtn) {
    pfExportBtn.addEventListener("click", function() {
      profileDropdown.hidden = true;
      var btn = document.getElementById("export-btn");
      if (btn) btn.click();
    });
  }

  if (pfImportInput) {
    pfImportInput.addEventListener("change", function() {
      var file = pfImportInput.files && pfImportInput.files[0];
      if (!file) return;
      profileDropdown.hidden = true;
      try {
        var dt = new DataTransfer();
        dt.items.add(file);
        var realInput = document.getElementById("import-file");
        if (realInput) {
          realInput.files = dt.files;
          realInput.dispatchEvent(new Event("change"));
        }
      } catch (_) {}
      pfImportInput.value = "";
    });
  }

  // ─── Modal de Ajustes ──────────────────────────────────────────
  var settingsOverlay  = document.getElementById("settings-overlay");
  var settingsCloseBtn = document.getElementById("settings-close-btn");
  var pfSettingsBtn    = document.getElementById("pf-settings-btn");

  function syncThemeSeg() {
    var seg = document.getElementById("settings-theme-seg");
    if (!seg) return;
    // Marca la preferencia (Automático/Claro/Oscuro), no el tema a la vista.
    var cur = window.getThemePref ? window.getThemePref() : (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    seg.querySelectorAll(".settings-seg-opt").forEach(function(btn) {
      btn.classList.toggle("active", btn.dataset.themeValue === cur);
      btn.setAttribute("aria-checked", String(btn.dataset.themeValue === cur));
    });
    _moverPastillaSeg(seg, true);
  }

  // Pastilla que se desliza a la opción elegida de un segmentado de Ajustes,
  // como el indicador de la nav. Mientras existe, la opción activa no pinta
  // su propio fondo. Si el segmentado está oculto (otra pestaña de Ajustes)
  // no hay medidas: se recoloca sin animar al volver a verse.
  function _moverPastillaSeg(seg, conTransicion) {
    var activo = seg.querySelector(".settings-seg-opt.active");
    if (!activo || !activo.offsetWidth) return;
    var pastilla = seg.querySelector(".settings-seg-pastilla");
    if (!pastilla) {
      pastilla = document.createElement("span");
      pastilla.className = "settings-seg-pastilla";
      pastilla.setAttribute("aria-hidden", "true");
      seg.appendChild(pastilla);
      seg.classList.add("settings-seg--con-pastilla");
      conTransicion = false;
    }
    pastilla.classList.toggle("sin-transicion", !conTransicion);
    pastilla.style.width = activo.offsetWidth + "px";
    pastilla.style.height = activo.offsetHeight + "px";
    pastilla.style.transform = "translate(" + activo.offsetLeft + "px, " + activo.offsetTop + "px)";
  }
  function _recolocarPastillasSeg() {
    document.querySelectorAll("#settings-overlay .settings-seg").forEach(function(seg) {
      _moverPastillaSeg(seg, false);
    });
  }

  function openSettingsModal() {
    if (!settingsOverlay) return;
    syncThemeSeg();
    syncAccentDots();
    // En móvil no hay pestañas de navegación (todo va en una sola pantalla
    // con tarjetas, al estilo del handoff): las secciones se muestran todas
    // a la vez en vez de una por pestaña activa.
    if (window.matchMedia("(max-width: 768px)").matches) {
      settingsPanels.forEach(function(p) { p.hidden = false; });
    }
    settingsOverlay.hidden = false;
    // Con el modal ya visible, para que la fila elegida tenga medidas.
    _moverIndicadorAjustes(false);
    _recolocarPastillasSeg();
    requestAnimationFrame(function() { settingsOverlay.classList.add("modal-visible"); });
  }
  function closeSettingsModal() {
    if (!settingsOverlay || settingsOverlay.hidden) return;
    settingsOverlay.classList.remove("modal-visible");
    // `transitionend` no llega si no hay transición (o el navegador la
    // salta) y el overlay se quedaba con `hidden=false` para siempre,
    // bloqueando toda la interfaz por debajo. Plazo de respaldo, igual
    // que closeModal() en ui/modal.js.
    var hidden = false;
    function hide() {
      if (hidden) return;
      hidden = true;
      settingsOverlay.hidden = true;
    }
    settingsOverlay.addEventListener("transitionend", hide, { once: true });
    setTimeout(hide, 350);
  }
  window.openSettingsModal = openSettingsModal;
  window.closeSettingsModal = closeSettingsModal;

  if (pfSettingsBtn) {
    pfSettingsBtn.addEventListener("click", function() {
      profileDropdown.hidden = true;
      profileBtn.setAttribute("aria-expanded", "false");
      openSettingsModal();
    });
  }
  if (settingsCloseBtn) settingsCloseBtn.addEventListener("click", closeSettingsModal);
  if (settingsOverlay) {
    settingsOverlay.addEventListener("mousedown", function(e) {
      if (e.target === settingsOverlay) closeSettingsModal();
    });
  }
  document.addEventListener("keydown", function(e) {
    if (e.key === "Escape" && settingsOverlay && !settingsOverlay.hidden) closeSettingsModal();
  });

  // ─── Navegación entre secciones del modal de Ajustes ──────────
  var settingsNavBtns = document.querySelectorAll(".settings-nav-item");
  var settingsPanels  = document.querySelectorAll(".settings-section-panel");
  // Como en la barra lateral: un indicador que viaja hasta la sección
  // elegida, y el contenido nuevo entra con un fundido corto en vez de
  // aparecer de golpe. Solo en el PC (en el móvil no hay menú: las
  // secciones van todas seguidas).
  var settingsNav = document.querySelector(".settings-nav");
  var settingsIndicador = null;
  function _sinMovimiento() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function _moverIndicadorAjustes(conTransicion) {
    if (!settingsNav || window.matchMedia("(max-width: 768px)").matches) return;
    var activo = settingsNav.querySelector(".settings-nav-item.active");
    if (!activo || !activo.offsetHeight) return;
    if (!settingsIndicador) {
      settingsIndicador = document.createElement("span");
      settingsIndicador.className = "settings-nav-indicador";
      settingsIndicador.setAttribute("aria-hidden", "true");
      settingsNav.appendChild(settingsIndicador);
      settingsNav.classList.add("settings-nav--con-indicador");
      conTransicion = false;
    }
    settingsIndicador.classList.toggle("sin-transicion", !conTransicion);
    settingsIndicador.style.left = activo.offsetLeft + "px";
    settingsIndicador.style.width = activo.offsetWidth + "px";
    settingsIndicador.style.height = activo.offsetHeight + "px";
    settingsIndicador.style.transform = "translateY(" + activo.offsetTop + "px)";
  }

  settingsNavBtns.forEach(function(btn) {
    btn.addEventListener("click", function() {
      var target = btn.dataset.settingsPanel;
      if (btn.classList.contains("active")) return;
      settingsNavBtns.forEach(function(b) { b.classList.toggle("active", b === btn); });
      settingsPanels.forEach(function(p) { p.hidden = (p.dataset.settingsPanel !== target); });
      _moverIndicadorAjustes(true);
      _recolocarPastillasSeg();
      var nuevo =Array.prototype.find.call(settingsPanels, function(p) { return p.dataset.settingsPanel === target; });
      if (nuevo && nuevo.animate && !_sinMovimiento()) {
        nuevo.animate([
          { opacity: 0, transform: "translateY(6px)" },
          { opacity: 1, transform: "translateY(0)" },
        ], { duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
      }
    });
  });

  var shortcutsItem = document.getElementById("shortcuts-btn");
  if (shortcutsItem) {
    shortcutsItem.addEventListener("click", function() {
      profileDropdown.hidden = true;
      profileBtn.setAttribute("aria-expanded", "false");
    });
  }

  var settingsShortcutsLink = document.getElementById("settings-shortcuts-link");
  if (settingsShortcutsLink) {
    settingsShortcutsLink.addEventListener("click", function() {
      if (typeof window.showShortcutsHelp === "function") window.showShortcutsHelp();
    });
  }

  var settingsEditProfileBtn = document.getElementById("settings-edit-profile-btn");
  if (settingsEditProfileBtn) {
    settingsEditProfileBtn.addEventListener("click", function() {
      if (typeof window.showProfileModal === "function") window.showProfileModal();
    });
  }

  window.syncThemeSeg = syncThemeSeg;

  // ─── Tema (segmentado real: Automático/Claro/Oscuro) ──────────
  var themeSeg = document.getElementById("settings-theme-seg");
  if (themeSeg) {
    themeSeg.querySelectorAll(".settings-seg-opt").forEach(function(btn) {
      btn.addEventListener("click", function() {
        var next = btn.dataset.themeValue;
        if (window.getThemePref && window.getThemePref() === next) return;
        // La pastilla sale ya hacia la opción pulsada: el tema llega un
        // poco después (el View Transition difiere su callback) y, sin
        // esto, el segmentado se quedaba quieto ese rato.
        themeSeg.querySelectorAll(".settings-seg-opt").forEach(function(b) {
          b.classList.toggle("active", b === btn);
        });
        _moverPastillaSeg(themeSeg, true);
        if (window.toggleThemeWithTransition) {
          // El callback del View Transition es asíncrono: syncThemeSeg()
          // debe correr cuando el tema YA está aplicado, no justo después
          // de disparar el cambio (si no, resincroniza con el valor viejo
          // y el segmentado queda marcando la opción contraria).
          window.toggleThemeWithTransition(btn, syncThemeSeg, next);
        } else {
          if (next === "auto") localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, next);
          syncThemeSeg();
        }
      });
    });
    syncThemeSeg();
  }


  // ─── Botón claro/oscuro de la barra de tareas (escritorio) ────
  var toolbarThemeBtn = document.getElementById("theme-toggle-btn");
  if (toolbarThemeBtn) {
    toolbarThemeBtn.addEventListener("click", function() {
      if (window.toggleThemeWithTransition) {
        window.toggleThemeWithTransition(toolbarThemeBtn, syncThemeSeg);
      } else {
        var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        localStorage.setItem(THEME_KEY, next);
        syncThemeSeg();
      }
    });
  }

  // "settings-digest-toggle" (resumen diario) queda deshabilitado a
  // propósito (v2, ver el atributo `disabled` en index.html).

  // ─── Color de acento (real: se aplica y persiste) ─────────────
  var accentRow = document.getElementById("settings-accent-row");
  // Los que no son el oliva son de Pro (pro/pro.js): sin él llevan candado
  // y abren la hoja de Pro en vez de aplicarse.
  function syncAccentDots() {
    if (!accentRow) return;
    var current = document.documentElement.dataset.accent || "oliva";
    var sinPro = bloqueado("acentos");
    accentRow.querySelectorAll(".settings-accent-dot").forEach(function(b) {
      var on = b.dataset.accent === current;
      var conCandado = sinPro && b.dataset.accent !== "oliva";
      b.classList.toggle("active", on);
      b.classList.toggle("settings-accent-dot--pro", conCandado);
      b.innerHTML = on ? '<i data-lucide="check"></i>' : conCandado ? '<i data-lucide="lock"></i>' : "";
    });
    if (window.lucide) lucide.createIcons({ nodes: [accentRow] });
  }
  if (accentRow) {
    accentRow.querySelectorAll(".settings-accent-dot").forEach(function(btn) {
      btn.addEventListener("click", function() {
        if (btn.dataset.accent !== "oliva" && bloqueado("acentos")) {
          abrirHojaPro("acentos");
          return;
        }
        if (typeof window.setAccent === "function") window.setAccent(btn.dataset.accent);
        syncAccentDots();
      });
    });
    syncAccentDots();
    onCambioPro(syncAccentDots);
  }

  // ─── AnTrack Pro (Ajustes › Cuenta) ───────────────────────────
  iniciarFilaAjustesPro();

  // ─── Cuenta / sincronización con Google (y con Apple) ────────
  function doSignIn() { return _entrar("signIn"); }
  // «Iniciar sesión con Apple», junto a Google: ver cuenta/apple.js.
  function doSignInApple() { return _entrar("signInWithApple"); }
  /** @param {"signIn"|"signInWithApple"} metodo */
  function _entrar(metodo) {
    // El desplegable puede no existir (la pantalla «Perfil» de móvil llama
    // aquí directamente, sin pasar por él).
    if (profileDropdown) profileDropdown.hidden = true;
    // Quien no sincroniza todavía no ha descargado Firebase: este clic
    // es justo el momento de traerlo. `loadSync` recuerda la promesa,
    // así que pulsar dos veces no descarga dos veces.
    loadSync().then(function () {
      if (!window.AnsoSync) {
        if (window.modalAlert) modalAlert("La sincronización no está disponible ahora mismo. Inténtalo de nuevo en un momento.", "info");
        return;
      }
      return AnsoSync[metodo]().catch(function(e) {
        if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return;
        var conApple = metodo === "signInWithApple";
        // Con Apple, el email puede ser el de una cuenta que ya existe (de
        // Google o con contraseña): Firebase no deja crear la segunda.
        var msg = conApple && e.code === "auth/account-exists-with-different-credential"
          ? t("auth.apple_email_exists")
          : conApple && e.code === "auth/operation-not-allowed"
          ? t("auth.apple_not_enabled")
          : e.code === "auth/popup-blocked"
          ? "El navegador ha bloqueado la ventana emergente. Permite popups para este sitio e inténtalo de nuevo."
          : e.code === "auth/unauthorized-domain"
          ? "Este dominio no está autorizado en Firebase. Añádelo en Firebase Console → Authentication → Dominios autorizados."
          : e.code === "auth/user-cancelled"
          ? (conApple ? "Apple" : "Google") + " no ha completado el inicio de sesión. Si la app está instalada, ciérrala y ábrela de nuevo antes de reintentar."
          : "Error al iniciar sesión: " + (e.message || e.code);
        console.error("AnsoSync signIn error:", e);
        if (window.modalAlert) modalAlert(msg, "error");
        // El login ha fallado: repinta el menú de perfil con el usuario REAL
        // (probablemente null). Sin esto, si algo lo había dejado en un
        // estado "conectado" que no corresponde, se quedaba así hasta el
        // siguiente onAuthStateChanged — que con un login fallido puede no
        // llegar nunca, dejando una sincronización fantasma en pantalla.
        if (typeof window._updateProfileMenu === "function") {
          window._updateProfileMenu(window.AnsoSync?.getUser?.() ?? null);
        }
      });
    }).catch(function (e) {
      console.error("AnsoSync: no se pudo cargar el módulo de sincronización:", e);
      if (window.modalAlert) modalAlert("No se ha podido cargar la sincronización. Comprueba tu conexión e inténtalo de nuevo.", "error");
    });
  }
  function doSignOut() {
    if (profileDropdown) profileDropdown.hidden = true;
    if (window.AnsoSync) AnsoSync.signOut();
  }

  // Alternativa a Google pensada para la PWA instalada en iOS: Google
  // bloquea el login dentro de un WebView embebido (la app añadida a la
  // pantalla de inicio vuelve del redirect sin loguearse, aunque en
  // Safari sí funcione) — un enlace de email no pasa por esa pantalla.
  function doSignInEmail() {
    loadSync().then(function () {
      if (!window.AnsoSync) {
        if (window.modalAlert) modalAlert("La sincronización no está disponible ahora mismo. Inténtalo de nuevo en un momento.", "info");
        return;
      }
      return window.modalPrompt("¿Cuál es tu email?", "", "tu@email.com").then(function (email) {
        if (!email) return;
        return AnsoSync.signInWithEmailLinkTo(email).then(function () {
          modalAlert("Te hemos enviado un enlace a " + email + ". Ábrelo desde este mismo dispositivo para completar el inicio de sesión.", "info");
        });
      });
    }).catch(function (e) {
      console.error("AnsoSync signInWithEmailLinkTo error:", e);
      var msg = e.code === "auth/invalid-email"
        ? "Ese email no es válido."
        : e.code === "auth/operation-not-allowed"
        ? "El inicio de sesión por email no está activado en Firebase. Actívalo en Firebase Console → Authentication → Métodos de acceso → Enlace de email."
        : e.code === "auth/unauthorized-continue-uri" || e.code === "auth/unauthorized-domain"
        ? "Este dominio no está autorizado en Firebase. Añádelo en Firebase Console → Authentication → Dominios autorizados."
        : "No se ha podido enviar el enlace: " + (e.message || e.code);
      if (window.modalAlert) modalAlert(msg, "error");
    });
  }

  // Tercera alternativa a Google, pensada para lo mismo: email+contraseña
  // no pasa por ningún dominio externo, así que tampoco lo bloquea la
  // política de Google contra WebViews embebidos — y a diferencia del
  // enlace por email, no depende de abrir un correo en el mismo contexto.
  // Firebase (desde hace unas versiones) no distingue "no existe la
  // cuenta" de "contraseña incorrecta" en el código de error por
  // seguridad, así que ante cualquiera de los dos se ofrece crear cuenta;
  // si en realidad ya existía, el create falla con "email-already-in-use"
  // y ese mensaje aclara lo que ha pasado.
  function doSignInPassword() {
    loadSync().then(function () {
      if (!window.AnsoSync) {
        if (window.modalAlert) modalAlert("La sincronización no está disponible ahora mismo. Inténtalo de nuevo en un momento.", "info");
        return;
      }
      return window.modalEmailPassword("signin").then(function (cred) {
        if (!cred) return;
        return AnsoSync.signInWithPassword(cred.email, cred.password).catch(function (err) {
          var sinCuenta = err.code === "auth/user-not-found" || err.code === "auth/invalid-credential" || err.code === "auth/wrong-password";
          if (!sinCuenta) throw err;
          return window.modalConfirm(
            "No hay ninguna cuenta con ese email y esa contraseña. ¿Quieres crear una cuenta nueva?",
            "Crear cuenta"
          ).then(function (yes) {
            if (!yes) return;
            return AnsoSync.signUpWithPassword(cred.email, cred.password);
          });
        });
      });
    }).catch(function (e) {
      console.error("AnsoSync password auth error:", e);
      var msg = e.code === "auth/invalid-email"
        ? "Ese email no es válido."
        : e.code === "auth/weak-password"
        ? "La contraseña debe tener al menos 6 caracteres."
        : e.code === "auth/email-already-in-use"
        ? "Ya existe una cuenta con ese email — comprueba la contraseña."
        : e.code === "auth/operation-not-allowed"
        ? "El login con contraseña no está activado en Firebase. Actívalo en Firebase Console → Authentication → Métodos de acceso → Correo electrónico/contraseña."
        : e.code === "auth/too-many-requests"
        ? "Demasiados intentos. Espera un poco antes de volver a intentarlo."
        : "Error al iniciar sesión: " + (e.message || e.code);
      if (window.modalAlert) modalAlert(msg, "error");
    });
  }

  // ─── Borrar la cuenta ───────────────────────────────────────
  // Lo exige la App Store a toda app que deje crear cuenta (y es el derecho
  // de supresión del RGPD). El orden de los pasos está en cuenta/borrar.js;
  // aquí solo la ventana y qué decir en cada caso.
  function doDeleteAccount() {
    var user = window.AnsoSync && window.AnsoSync.getUser ? window.AnsoSync.getUser() : null;
    if (!user || !window.AnsoSync.deleteAccount) return;
    var uid = user.uid;
    // Contraseña o enlace por email salen igual («password»): por eso el
    // campo admite quedarse en blanco.
    var conClave = (user.providerData || []).some(function (p) { return p.providerId === "password"; });

    function mensaje(e) {
      var c = e && e.code;
      if (c === "auth/invalid-credential" || c === "auth/wrong-password" || c === "auth/invalid-login-credentials") return { mensaje: t("account.delete_err_password") };
      if (c === "auth/too-many-requests") return { mensaje: t("account.delete_err_many") };
      if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request" || c === "auth/user-cancelled") return { mensaje: t("account.delete_err_popup_closed") };
      if (c === "auth/popup-blocked") return { mensaje: t("account.delete_err_popup_blocked") };
      if (c === "auth/user-mismatch") return { mensaje: t("account.delete_err_mismatch") };
      if (c === "antrack/requiere-login-reciente") return { mensaje: t(conClave ? "account.delete_err_recent_password" : "account.delete_err_recent") };
      if (c === "antrack/sin-conexion" || c === "auth/network-request-failed") return { mensaje: t("account.delete_err_offline") };
      // En los casos raros va también el código de error de verdad (el de
      // Firebase, no el nuestro): sin él no hay forma de saber qué ha fallado.
      var causa = (e && e.causa) || e;
      var codigo = " (" + t("account.delete_err_code") + " " + ((causa && (causa.code || causa.message)) || "?") + ")";
      if (c === "antrack/a-medias") return { mensaje: t("account.delete_err_partial") + codigo, fin: true };
      // El servidor ha dicho que no (reglas de Firestore): el lote entero se
      // rechaza, así que seguro que no se ha borrado nada. Si en cambio no
      // ha contestado a tiempo («antrack/plazo»), el borrado puede seguir en cola.
      if (c === "antrack/datos-sin-confirmar" && causa && causa.code && causa.code !== "antrack/plazo") return { mensaje: t("account.delete_err_denied") + codigo, fin: true };
      if (c === "antrack/datos-sin-confirmar") return { mensaje: t("account.delete_err_unconfirmed") + codigo, fin: true };
      return { mensaje: t("account.delete_err_other") + codigo };
    }

    modalBorrarCuenta({
      email: user.email || user.displayName || "",
      conClave: conClave,
      // La copia de seguridad de siempre (Ajustes › Datos › Exportar).
      alExportar: function () {
        var exportar = document.getElementById("pf-export-btn");
        if (exportar) exportar.click();
      },
      alBorrar: function (clave) {
        return window.AnsoSync.deleteAccount({ clave: clave }).then(function () {
          olvidarCuentaLocal(localStorage, uid);
          return { ok: true };
        }, function (e) {
          console.warn("AnsoSync deleteAccount:", e && e.code, e && e.causa);
          var r = mensaje(e);
          // A medias: la sincronización ya está parada. Se cierra la sesión
          // y se olvida la copia local, o al volver a entrar se subiría
          // otra vez lo que se quería borrar.
          if (r.fin) {
            olvidarCuentaLocal(localStorage, uid);
            window.AnsoSync.signOut();
          }
          return Object.assign({ ok: false }, r);
        });
      },
    }).then(function (borrada) {
      if (borrada && modalAlert) modalAlert(t("account.delete_done"), "info");
    });
  }
  var settingsDeleteAccountBtn = document.getElementById("settings-delete-account-btn");
  if (settingsDeleteAccountBtn) settingsDeleteAccountBtn.addEventListener("click", doDeleteAccount);

  /* Expuestas para la pantalla «Perfil» de móvil. No se duplican allí:
     doSignIn carga el módulo de sincronización bajo demanda y distingue
     popup cerrado, popup bloqueado y dominio no autorizado. */
  window.antrackSignIn  = doSignIn;
  window.antrackSignInApple = doSignInApple;
  window.antrackSignOut = doSignOut;
  window.antrackSignInPassword = doSignInPassword;
  [pfSigninBtn, document.getElementById("settings-signin-btn")].forEach(function(btn) {
    if (btn) btn.addEventListener("click", doSignIn);
  });
  var settingsSigninAppleBtn = document.getElementById("settings-signin-apple-btn");
  if (settingsSigninAppleBtn && appleDisponible()) settingsSigninAppleBtn.addEventListener("click", doSignInApple);
  var settingsSigninEmailBtn = document.getElementById("settings-signin-email-btn");
  if (settingsSigninEmailBtn) settingsSigninEmailBtn.addEventListener("click", doSignInEmail);
  var settingsSigninPasswordBtn = document.getElementById("settings-signin-password-btn");
  if (settingsSigninPasswordBtn) settingsSigninPasswordBtn.addEventListener("click", doSignInPassword);
  [
    document.getElementById("pf-signout-btn"),
    document.getElementById("settings-signout-btn"),
    document.getElementById("settings-signout-about-btn"),
  ].forEach(function(btn) {
    if (btn) btn.addEventListener("click", doSignOut);
  });

  // ─── Notificaciones ──────────────────────────────────────────
  var pfNotifBtn       = document.getElementById("pf-notif-btn");
  var pfNotifLabel     = document.getElementById("pf-notif-label");
  var pfNotifPill      = document.getElementById("pf-notif-pill");
  var pfNotifOptions   = document.getElementById("pf-notif-options");
  var pfNotifTimesList = document.getElementById("pf-notif-times-list");
  var pfNotifNewTime   = document.getElementById("pf-notif-new-time");
  var pfNotifAddBtn    = document.getElementById("pf-notif-add");
  var pfNotifTest      = document.getElementById("pf-notif-test");
  var pfNotifSimpleInput = document.getElementById("pf-notif-simple-input");

  function renderNotifTimes() {
    if (!pfNotifTimesList || !window.AnsoNotif) return;
    var times = AnsoNotif.getTimes();
    pfNotifTimesList.innerHTML = "";
    times.forEach(function(timeStr) {
      var chip = document.createElement("span");
      chip.className = "profile-notif-time-chip";
      chip.innerHTML = '<span class="profile-notif-time-text">' + timeStr + '</span>' +
        '<button type="button" class="profile-notif-time-del" aria-label="' + t("notif.remove_time") + '">' +
        '<i data-lucide="x"></i></button>';
      var delBtn = chip.querySelector(".profile-notif-time-del");
      delBtn.addEventListener("click", function(e) {
        e.stopPropagation();
        if (AnsoNotif.getTimes().length <= 1) {
          if (window.modalAlert) modalAlert(t("notif.error_min_time"), "info");
          return;
        }
        AnsoNotif.removeTime(timeStr);
        renderNotifTimes();
      });
      pfNotifTimesList.appendChild(chip);
    });
    if (window.lucide) lucide.createIcons({ nodes: [pfNotifTimesList] });
  }

  function refreshNotifUI() {
    if (!window.AnsoNotif || !pfNotifBtn) return;
    if (!AnsoNotif.isSupported()) {
      pfNotifBtn.disabled = true;
      pfNotifLabel.textContent = t("notif.unsupported");
      if (pfNotifPill) pfNotifPill.hidden = true;
      if (pfNotifOptions) pfNotifOptions.hidden = true;
      return;
    }
    var enabled = AnsoNotif.isEnabled();
    var perm    = AnsoNotif.permission();

    pfNotifBtn.classList.toggle("on", enabled);
    pfNotifBtn.setAttribute("aria-pressed", String(enabled));

    if (enabled) {
      pfNotifLabel.textContent = t("notif.enabled");
      if (pfNotifPill) { pfNotifPill.textContent = "ON"; pfNotifPill.classList.add("on"); }
      if (pfNotifOptions) pfNotifOptions.hidden = false;
      renderNotifTimes();
      // Modo simple: refleja la primera hora configurada (si venía de
      // modo completo con varias, se ve solo esa hasta que se cambie).
      if (pfNotifSimpleInput) pfNotifSimpleInput.value = AnsoNotif.getTimes()[0] || "09:00";
    } else {
      pfNotifLabel.textContent = perm === "denied" ? t("notif.blocked") : t("notif.enable");
      if (pfNotifPill) { pfNotifPill.textContent = "OFF"; pfNotifPill.classList.remove("on"); }
      if (pfNotifOptions) pfNotifOptions.hidden = true;
    }
  }

  if (pfNotifBtn && window.AnsoNotif) {
    refreshNotifUI();
    // Se pueden activar también desde el aviso al poner un recordatorio.
    document.addEventListener("antrack:notif-changed", refreshNotifUI);
    pfNotifBtn.addEventListener("click", function() {
      if (!AnsoNotif.isSupported()) return;
      if (AnsoNotif.isEnabled()) {
        AnsoNotif.disable();
        refreshNotifUI();
      } else {
        if (AnsoNotif.permission() === "denied") {
          if (window.modalAlert) modalAlert(t("notif.error_blocked"), "error");
          return;
        }
        AnsoNotif.requestEnable().then(function(ok) {
          refreshNotifUI();
          if (!ok && AnsoNotif.permission() === "denied") {
            if (window.modalAlert) modalAlert(t("notif.error_denied"), "error");
          }
        });
      }
    });
  }

  if (pfNotifAddBtn && pfNotifNewTime && window.AnsoNotif) {
    pfNotifAddBtn.addEventListener("click", function() {
      var v = pfNotifNewTime.value;
      if (!v) return;
      var ok = AnsoNotif.addTime(v);
      if (!ok) {
        // ya existe — silencioso, solo refrescar
      }
      renderNotifTimes();
    });
  }

  // Modo simple: un único horario — cambiarlo sustituye TODAS las horas
  // configuradas por esta una (si el usuario tenía varias de cuando usó
  // el modo completo, se pierden al tocar aquí; es justo lo que "un
  // único horario" implica).
  if (pfNotifSimpleInput && window.AnsoNotif) {
    pfNotifSimpleInput.addEventListener("change", function() {
      var v = pfNotifSimpleInput.value;
      if (!v) return;
      AnsoNotif.setTimes([v]);
    });
  }

  if (pfNotifTest && window.AnsoNotif) {
    pfNotifTest.addEventListener("click", function() {
      if (!AnsoNotif.fireTest()) {
        if (window.modalAlert) modalAlert(t("notif.error_not_enabled"), "info");
      }
    });
  }

  // Inicializar el módulo de notificaciones
  if (window.AnsoNotif) AnsoNotif.init();
})();
