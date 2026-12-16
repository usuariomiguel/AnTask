// Hábitos con la semana a la vista (móvil, v2.84.0): casillas por día,
// captura rápida con «cada N días» y la nota de la semana.
import { test, expect } from "@playwright/test";

const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function carga(page) {
  await page.goto("/?app");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1");
    localStorage.setItem("antrack-novedades", "2026-12-ventanas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack_swipe_hinted", "1");
    localStorage.setItem("antrack-habits", JSON.stringify([
      { id: "h1", name: "Leer", schedule: "daily", everyNDays: null, createdAt: new Date(Date.now() - 20 * 864e5).toISOString(), archived: false, log: {} },
    ]));
  });
  await page.goto("/?app");
  await page.locator("[data-hoy-tab='habits']").tap();
  await page.waitForTimeout(400);
}
const habitos = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("antrack-habits")));

test("siete casillas; tocar la de hoy lo marca y volver a tocarla lo quita", async ({ page }) => {
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  await carga(page);
  const fila = page.locator(".hsem-habito", { hasText: "Leer" });
  await expect(fila.locator(".hsem-c")).toHaveCount(7);
  const hoy = fila.locator(`[data-dia="${iso(0)}"]`);
  await hoy.tap();
  await page.waitForTimeout(300);
  expect((await habitos(page))[0].log[iso(0)]).toBe(1);
  await expect(fila.locator(`[data-dia="${iso(0)}"]`)).toHaveClass(/hsem-c--hecho/);
  await fila.locator(`[data-dia="${iso(0)}"]`).tap();
  await page.waitForTimeout(300);
  expect((await habitos(page))[0].log[iso(0)]).toBeUndefined();
  expect(errores).toEqual([]);
});

test("«Añadir un hábito…» entiende «cada 3 días»", async ({ page }) => {
  await carga(page);
  await page.locator(".hsem-anadir").tap();
  const caja = page.locator(".modal-box-quick--habito");
  await expect(caja).toBeVisible();
  await caja.locator(".quick-capture-input").fill("regar las plantas cada 3 días");
  await expect(caja.locator(".qc-tok--repetir")).toHaveText("cada 3 días");
  await expect(caja.locator(".qc-valor")).toHaveText("Cada 3 días");
  await caja.locator(".quick-capture-submit").tap();
  await page.waitForTimeout(300);
  const h = (await habitos(page))[1];
  expect([h.name, h.schedule, h.everyNDays]).toEqual(["Regar las plantas", "everyN", 3]);
  await expect(page.locator(".hsem-habito", { hasText: "Regar las plantas" })).toContainText("Cada 3 días");
});

test("«¿Qué tal tu semana?» abre la nota de la semana, una sola", async ({ page }) => {
  await carga(page);
  await page.locator(".hsem-nota").tap();
  await expect(page.locator(".nota-editor")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.locator(".hsem-nota").tap();
  await page.waitForTimeout(400);
  const notas = await page.evaluate(() => JSON.parse(localStorage.getItem("antrack-notas") || "[]"));
  expect(notas).toHaveLength(1);
  expect(notas[0].title).toMatch(/^Semana \d+ · /);
});

// ── Varias veces al día (v2.85.0) ──
test("varias veces al día: cada toque suma una, mantener pulsado quita una", async ({ page }) => {
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  await carga(page);
  // «Veces al día» desde la hoja del hábito: + dos veces → 3.
  await page.locator(".hsem-nom", { hasText: "Leer" }).tap();
  await page.locator(".hoja-habito [data-veces='1']").tap();
  await page.locator(".hoja-habito [data-veces='1']").tap();
  await expect(page.locator(".hoja-habito .hab-paso-n")).toHaveText("3");
  expect((await habitos(page))[0].timesPerDay).toBe(3);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);

  const fila = page.locator(".hsem-habito", { hasText: "Leer" });
  await expect(fila).toContainText("3 al día");
  const casilla = () => fila.locator(`[data-dia="${iso(0)}"]`);
  await casilla().tap();
  await expect(casilla()).toHaveClass(/hsem-c--parcial/);
  await expect(casilla()).toHaveText("1");
  await casilla().tap();
  await casilla().tap();
  await expect(casilla()).toHaveClass(/hsem-c--hecho/);
  expect((await habitos(page))[0].log[iso(0)]).toBe(3);
  // Completo, otro toque no suma más.
  await casilla().tap();
  expect((await habitos(page))[0].log[iso(0)]).toBe(3);

  // Mantener pulsado (touch sostenido) quita una.
  const caja = await casilla().boundingBox();
  await page.evaluate(([x, y, sel]) => {
    const el = document.querySelector(sel);
    const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent("touchstart", { touches: [t], changedTouches: [t], bubbles: true }));
  }, [caja.x + 10, caja.y + 10, `.hsem-habito [data-dia="${iso(0)}"]`]);
  await page.waitForTimeout(700);
  expect((await habitos(page))[0].log[iso(0)]).toBe(2);
  await expect(casilla()).toHaveText("2");
  expect(errores).toEqual([]);
});

test("la captura entiende «x8» y lo guarda como 8 al día", async ({ page }) => {
  await carga(page);
  await page.locator(".hsem-anadir").tap();
  const caja = page.locator(".modal-box-quick--habito");
  await caja.locator(".quick-capture-input").fill("Beber agua x8");
  await expect(caja.locator(".qc-tok--veces")).toHaveText("x8");
  await expect(caja.locator(".qc-valor")).toHaveText("8 al día");
  await caja.locator(".quick-capture-submit").tap();
  await page.waitForTimeout(300);
  const h = (await habitos(page))[1];
  expect([h.name, h.timesPerDay, h.schedule]).toEqual(["Beber agua", 8, "daily"]);
});
