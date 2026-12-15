// Notas en PC: cada nota se abre en su propia ventana (dic-2026). Volver a
// abrir una que ya está abierta la trae al frente en vez de abrir otra, y
// borrarla pide confirmar una vez, cierra su ventana y la quita de la
// rejilla de la principal.
import { test, expect } from "@playwright/test";

test("cada nota en su ventana; borrarla pide confirmar una vez y la cierra", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  context.on("page", (pg) => pg.on("pageerror", (e) => errores.push("ventana: " + e.message)));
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

  // Cuatro notas, cuatro ventanas; el panel de la principal no se abre.
  const ventanas = {};
  for (const id of ["n1", "n2", "n3", "n4"]) {
    const [v] = await Promise.all([page.waitForEvent("popup"), page.locator(`.nota-tarjeta[data-nota-id="${id}"]`).click()]);
    await v.waitForSelector("#nota-ventana .nota-ed-titulo");
    ventanas[id] = v;
  }
  await expect(page.locator(".task-detail-wrap--nota")).toHaveCount(0);
  await expect(ventanas.n2.locator("#nota-ventana .nota-ed-titulo")).toHaveValue("Dos");

  // Volver a abrir la primera no abre otra ventana.
  let otra = false;
  page.once("popup", () => { otra = true; });
  await page.locator('.nota-tarjeta[data-nota-id="n1"]').click();
  await page.waitForTimeout(500);
  expect(otra).toBe(false);

  // Borrar desde su ventana: un solo aviso, se cierra y sale de la rejilla.
  const v1 = ventanas.n1;
  await v1.locator('#nota-ventana [data-acc="borrar"]').click();
  await expect(v1.locator(".modal-btn-danger")).toHaveCount(1);
  await Promise.all([v1.waitForEvent("close"), v1.locator(".modal-btn-danger").click()]);
  await expect(page.locator('.nota-tarjeta[data-nota-id="n1"]')).toHaveCount(0);
  await expect(page.locator(".nota-tarjeta")).toHaveCount(3);
  expect(errores).toEqual([]);
});
