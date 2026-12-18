// Borrar la cuenta desde Ajustes › Cuenta (lo exige la App Store).
//
// En las pruebas no se puede entrar en Firebase, así que se pone un
// AnsoSync falso: lo que se prueba aquí es la interfaz (cuándo sale la
// fila, la palabra de confirmación, los errores dentro de la ventana y la
// limpieza de la copia local). El orden de los pasos contra Firebase está
// probado en src/js/cuenta/__tests__/borrar.test.js.
import { test, expect } from "@playwright/test";

const UID = "uidDePrueba0123456789abcdefgh";

async function cargar(page, { movil = false } = {}) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack-onboarded", "1");
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack_lang", "es");
  });
  await page.goto("/");
  // En el móvil la barra lateral es un cajón oculto: se espera a la de abajo.
  await page.waitForSelector(movil ? "#bnav-settings-btn" : ".project-item-inbox", { state: "visible", timeout: 15_000 });
}

/**
 * Simula una sesión abierta. `respuestas` es lo que contesta deleteAccount
 * en cada llamada: un código de error o "ok".
 */
async function conSesion(page, { proveedor = "password", respuestas = ["ok"] } = {}) {
  await page.evaluate(({ uid, proveedor, respuestas }) => {
    // La copia de la cuenta en este dispositivo, y la de otra cuenta al lado.
    // Se siembra ya cargada la app: antes de cargar, esas claves le harían
    // creer que este dispositivo sincroniza y traería Firebase de verdad.
    localStorage.setItem("anso-projects-" + uid, "[]");
    localStorage.setItem("antrack-habits-" + uid, "[]");
    localStorage.setItem("antrack-lastseen-" + uid, "2026-12-14");
    localStorage.setItem("anso-projects-otraCuenta", "[]");
    const user = { uid, email: "prueba@ejemplo.com", displayName: null, providerData: [{ providerId: proveedor }] };
    window.__llamadas = [];
    window.__salidas = 0;
    window.AnsoSync = {
      getUser: () => user,
      signOut: () => { window.__salidas++; return Promise.resolve(); },
      deleteAccount: (opts) => {
        window.__llamadas.push(opts);
        const r = respuestas[Math.min(window.__llamadas.length - 1, respuestas.length - 1)];
        if (r === "ok") return Promise.resolve(uid);
        // «código|causa»: un error nuestro con el de Firebase dentro.
        const [code, causa] = r.split("|");
        return Promise.reject(Object.assign(new Error(code), { code }, causa ? { causa: { code: causa } } : {}));
      },
    };
    window._updateProfileMenu(user);
    window.openSettingsModal();
  }, { uid: UID, proveedor, respuestas });
  await expect(page.locator("#settings-overlay")).toBeVisible();
}

const claves = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /-uidDePrueba|otraCuenta/.test(k)).sort());

test.describe("Borrar la cuenta", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("sin sesión no sale la fila", async ({ page }) => {
    await cargar(page);
    await page.evaluate(() => window.openSettingsModal());
    await expect(page.locator("#settings-overlay")).toBeVisible();
    await expect(page.locator("#settings-delete-account-row")).toBeHidden();
  });

  test("con contraseña: palabra, contraseña mala, y luego borra y olvida la copia local", async ({ page }) => {
    const errores = []; page.on("pageerror", (e) => errores.push(e.message));
    await cargar(page);
    await conSesion(page, { respuestas: ["auth/invalid-credential", "ok"] });

    await expect(page.locator("#settings-delete-account-row")).toBeVisible();
    await page.click("#settings-delete-account-btn");
    const ventana = page.locator(".modal-box-v1:has(#borrar-palabra)");
    await expect(ventana).toBeVisible();
    await expect(ventana).toContainText("prueba@ejemplo.com");
    const borrar = ventana.locator(".modal-btn-danger");

    // No deja borrar hasta escribir la palabra (da igual mayúsculas o no).
    await expect(borrar).toBeDisabled();
    // El diálogo pone el foco solo al abrirse: escribir antes mandaba el texto al otro campo.
    await expect(ventana.locator("#borrar-clave")).toBeFocused();
    await ventana.locator("#borrar-palabra").fill("borra");
    await expect(borrar).toBeDisabled();
    await ventana.locator("#borrar-palabra").fill("borrar");
    await expect(borrar).toBeEnabled();

    // Contraseña mala: el error sale dentro y la ventana sigue abierta.
    await ventana.locator("#borrar-clave").fill("mala");
    await borrar.click();
    await expect(ventana.locator('[role="alert"]')).toContainText("La contraseña no es correcta");
    await expect(ventana).toBeVisible();
    await expect(borrar).toBeEnabled();
    expect(await claves(page)).toHaveLength(4);

    // Buena: se cierra, avisa y olvida solo la copia de esa cuenta.
    await ventana.locator("#borrar-clave").fill("buena");
    await borrar.click();
    await expect(ventana).toBeHidden();
    await expect(page.locator(".modal-box-v1").filter({ hasText: "Tu cuenta se ha borrado" })).toBeVisible();
    expect(await page.evaluate(() => window.__llamadas.map((o) => o.clave))).toEqual(["mala", "buena"]);
    expect(await claves(page)).toEqual(["anso-projects-otraCuenta"]);
    expect(errores).toEqual([]);
  });

  test("a medias: no deja reintentar, cierra la sesión y olvida la copia local", async ({ page }) => {
    await cargar(page);
    await conSesion(page, { respuestas: ["antrack/a-medias"] });
    await page.click("#settings-delete-account-btn");
    const ventana = page.locator(".modal-box-v1:has(#borrar-palabra)");
    // El diálogo pone el foco solo al abrirse: escribir antes mandaba el texto al otro campo.
    await expect(ventana.locator("#borrar-clave")).toBeFocused();
    await ventana.locator("#borrar-palabra").fill("BORRAR");
    await ventana.locator(".modal-btn-danger").click();

    await expect(ventana.locator('[role="alert"]')).toContainText("Tus datos de la nube se han borrado, pero la cuenta no");
    const boton = ventana.locator(".modal-foot .modal-btn:visible");
    await expect(boton).toHaveCount(1);
    await expect(boton).toHaveText("Entendido");
    expect(await page.evaluate(() => window.__salidas)).toBe(1);
    expect(await claves(page)).toEqual(["anso-projects-otraCuenta"]);
    await boton.click();
    await expect(ventana).toBeHidden();
  });

  test("las reglas no dejan borrar: dice que no se ha borrado nada, con el código", async ({ page }) => {
    await cargar(page);
    await conSesion(page, { respuestas: ["antrack/datos-sin-confirmar|permission-denied"] });
    await page.click("#settings-delete-account-btn");
    const ventana = page.locator(".modal-box-v1:has(#borrar-palabra)");
    // El diálogo pone el foco solo al abrirse: escribir antes mandaba el texto al otro campo.
    await expect(ventana.locator("#borrar-clave")).toBeFocused();
    await ventana.locator("#borrar-palabra").fill("BORRAR");
    await ventana.locator("#borrar-clave").fill("buena");
    await ventana.locator(".modal-btn-danger").click();
    const aviso = ventana.locator('[role="alert"]');
    await expect(aviso).toContainText("no se ha borrado nada");
    await expect(aviso).toContainText("Código: permission-denied");
    await expect(ventana.locator(".modal-foot .modal-btn:visible")).toHaveText("Entendido");
  });

  test("cuenta de Google: sin campo de contraseña, y el aviso de volver a entrar", async ({ page }) => {
    await cargar(page);
    await conSesion(page, { proveedor: "google.com", respuestas: ["antrack/requiere-login-reciente"] });
    await page.click("#settings-delete-account-btn");
    const ventana = page.locator(".modal-box-v1:has(#borrar-palabra)");
    await expect(ventana.locator("#borrar-clave")).toHaveCount(0);
    await expect(ventana).toContainText("volver a entrar con Google");
    // El diálogo pone el foco solo al abrirse: escribir antes mandaba el texto al otro campo.
    await expect(ventana.locator("#borrar-palabra")).toBeFocused();
    await ventana.locator("#borrar-palabra").fill("BORRAR");
    await ventana.locator(".modal-btn-danger").click();
    await expect(ventana.locator('[role="alert"]')).toContainText("borra la cuenta en los 5 minutos siguientes");
    // No se ha tocado nada: la copia local sigue.
    expect(await claves(page)).toHaveLength(4);
  });
});

test.describe("Borrar la cuenta en el móvil", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("la fila y la ventana caben y funcionan", async ({ page }) => {
    await cargar(page, { movil: true });
    await conSesion(page);
    const fila = page.locator("#settings-delete-account-row");
    await fila.scrollIntoViewIfNeeded();
    await expect(fila).toBeVisible();
    await page.locator("#settings-delete-account-btn").tap();
    const ventana = page.locator(".modal-box-v1:has(#borrar-palabra)");
    await expect(ventana).toBeVisible();
    const caja = await ventana.boundingBox();
    expect(caja.x).toBeGreaterThanOrEqual(0);
    expect(caja.x + caja.width).toBeLessThanOrEqual(390);
    // El diálogo pone el foco solo al abrirse: escribir antes mandaba el texto al otro campo.
    await expect(ventana.locator("#borrar-clave")).toBeFocused();
    await ventana.locator("#borrar-palabra").fill("BORRAR");
    await ventana.locator("#borrar-clave").fill("buena");
    await ventana.locator(".modal-btn-danger").tap();
    await expect(ventana).toBeHidden();
    expect(await claves(page)).toEqual(["anso-projects-otraCuenta"]);
  });
});
