// Notas en PC: el panel derecho es siempre el mismo elemento. Al abrir una
// nota tras otra, los oyentes de la anterior se sumaban y borrar pedía
// confirmar tantas veces como notas se hubieran abierto.
import { test, expect } from "@playwright/test";

test("borrar una nota tras abrir varias pide confirmar una sola vez", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-notas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", "full");
    const ahora = new Date().toISOString();
    const N = (id, title) => ({ id, title, body: "Texto de " + title, listId: null, pinned: false, archived: false, createdAt: ahora, updatedAt: ahora });
    localStorage.setItem("antrack-notas", JSON.stringify([N("n1", "Uno"), N("n2", "Dos"), N("n3", "Tres"), N("n4", "Cuatro")]));
  });
  await page.goto("/");
  await page.locator(".project-item-notas").click();
  await page.waitForSelector(".nota-tarjeta");

  // Abrir las cuatro notas, una tras otra, y volver a la primera.
  for (const id of ["n1", "n2", "n3", "n4", "n1"]) {
    await page.locator(`.nota-tarjeta[data-nota-id="${id}"]`).click();
    await page.waitForTimeout(250);
  }
  await page.locator('.nota-panel [data-acc="borrar"]').click();
  await page.waitForTimeout(400);
  await expect(page.locator(".modal-btn-danger")).toHaveCount(1);
  await page.locator(".modal-btn-danger").click();
  await page.waitForTimeout(400);
  await expect(page.locator(".modal-btn-danger")).toHaveCount(0);
  await expect(page.locator('.nota-tarjeta[data-nota-id="n1"]')).toHaveCount(0);
  await expect(page.locator(".nota-tarjeta")).toHaveCount(3);
  expect(errores).toEqual([]);
});
