// Cabecera de Hoy en el móvil con saludo (dic-2026): «Buenas tardes, Ana»
// en lugar del número grande, que repetía el día de la tira. Tocar
// «Hoy, martes 22» despliega el mes. En el PC sigue la fecha grande.
import { test, expect } from "@playwright/test";

const BASE = new Date("2026-09-16T17:00:00");   // miércoles, por la tarde
test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(BASE); });

async function carga(page, ancho, nombre) {
  await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 900 });
  await page.goto("/");
  await page.evaluate((nombre) => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-habitos");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", "full");
    if (nombre) localStorage.setItem("antrack-profile", JSON.stringify({ name: nombre }));
  }, nombre);
  await page.goto("/");
  if (ancho === 390) await page.waitForSelector("#hoy-cal-strip .hoy-cal-day", { timeout: 15000 });
  else await page.waitForSelector(".project-item-today", { timeout: 15000 });
  await page.waitForTimeout(400);
}

test.describe("en el móvil", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("saluda con el nombre del perfil y sin el número grande", async ({ page }) => {
    await carga(page, 390, "Ana");
    await expect(page.locator(".hoy-fecha-saludo")).toHaveText("Buenas tardes, Ana");
    await expect(page.locator(".hoy-fecha-eyebrow")).toContainText("Hoy, miércoles 16");
    await expect(page.locator(".hoy-fecha-dia")).toBeHidden();
    await expect(page.locator(".hoy-cal-head")).toBeHidden();
  });

  test("sin nombre, solo el saludo", async ({ page }) => {
    await carga(page, 390, null);
    await expect(page.locator(".hoy-fecha-saludo")).toHaveText("Buenas tardes");
  });

  test("tocar la fecha despliega el mes con su fila", async ({ page }) => {
    await carga(page, 390, "Ana");
    await page.locator("#hoy-fecha").click();
    await expect(page.locator(".hoy-cal-grid--mes")).toBeVisible();
    await expect(page.locator(".hoy-cal-head")).toBeVisible();
    await page.locator("[data-cal-toggle]").click();
    await expect(page.locator(".hoy-cal-grid--semana")).toBeVisible();
  });

  test("deslizar la tira hacia abajo abre el mes y hacia arriba lo cierra", async ({ page }) => {
    await carga(page, 390, "Ana");
    const deslizar = (dy) => page.evaluate((dy) => {
      const el = document.querySelector(".hoy-cal-grid"), r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 20;
      const toque = (tipo, yy) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: yy });
        el.dispatchEvent(new TouchEvent(tipo, { touches: tipo === "touchend" ? [] : [t], changedTouches: [t], bubbles: true })); };
      toque("touchstart", dy > 0 ? y : y + 120); toque("touchend", dy > 0 ? y + dy : y + 120 + dy);
    }, dy);
    await deslizar(90);
    await expect(page.locator(".hoy-cal-grid--mes")).toBeVisible();
    await page.waitForTimeout(400);
    await deslizar(-90);
    await expect(page.locator(".hoy-cal-grid--semana")).toBeVisible();
  });
});

test("en el PC sigue la fecha grande, sin saludo", async ({ page }) => {
  await carga(page, 1280, "Ana");
  await page.click(".project-item-today");
  await expect(page.locator(".hoy-fecha-dia")).toBeVisible();
  await expect(page.locator(".hoy-fecha-saludo")).toBeHidden();
});
