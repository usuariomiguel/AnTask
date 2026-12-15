// Al abrir una nota nueva, su tarjeta sale ya en la rejilla (antes solo
// aparecía al cerrarla), se actualiza al escribir y, si se cierra vacía,
// desaparece sin guardarse.
import { test, expect } from "@playwright/test";

for (const movil of [true]) test(`la nota nueva sale en la rejilla al abrirla (${movil ? "móvil" : "PC"})`, async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-notas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", "full");
    localStorage.setItem("antrack_swipe_hinted", "1");
    const ahora = new Date().toISOString();
    localStorage.setItem("antrack-notas", JSON.stringify([{ id: "n1", title: "Vieja", body: "", listId: null, pinned: false, archived: false, createdAt: ahora, updatedAt: ahora }]));
  });
  await page.goto("/");
  if (movil) await page.locator(".mobile-bottom-btn", { hasText: "Notas" }).click();
  else await page.locator(".project-item-notas").click();
  await expect(page.locator(".nota-tarjeta")).toHaveCount(1);

  await page.locator(movil ? "#mobile-fab" : "#capture-bar").click();
  await expect(page.locator(".nota-editor .nota-ed-titulo")).toBeVisible();
  // Sale ya, la primera, sin haber escrito nada (y sin guardarse aún).
  await expect(page.locator(".nota-tarjeta")).toHaveCount(2);
  await expect(page.locator(".nota-tarjeta").first()).toContainText("Sin título");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("antrack-notas")).length)).toBe(1);

  // Al escribir, la tarjeta se pone al día.
  await page.locator(".nota-editor .nota-ed-titulo").fill("Ideas regalo");
  await expect(page.locator(".nota-tarjeta").first()).toContainText("Ideas regalo");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("antrack-notas")).length)).toBe(2);

  // Otra nueva que se cierra vacía: desaparece y no se guarda.
  await page.locator('.nota-editor [data-acc="cerrar"]').click();
  await page.locator(movil ? "#mobile-fab" : "#capture-bar").click();
  await expect(page.locator(".nota-tarjeta")).toHaveCount(3);
  await page.locator('.nota-editor [data-acc="cerrar"]').click();
  await expect(page.locator(".nota-tarjeta")).toHaveCount(2);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("antrack-notas")).length)).toBe(2);
  expect(errores).toEqual([]);
});

// PC: la nota nueva se abre en su propia ventana. Su tarjeta sale en la
// rejilla de la principal en cuanto se escribe algo; una nueva que se
// cierra vacía no se guarda y su ventana se cierra.
test("PC: la nota nueva se abre en su ventana y sale en la rejilla al escribir", async ({ page }) => {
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
    localStorage.setItem("antrack-notas", JSON.stringify([{ id: "n1", title: "Vieja", body: "", listId: null, pinned: false, archived: false, createdAt: ahora, updatedAt: ahora }]));
  });
  await page.goto("/");
  await page.locator(".project-item-notas").click();
  await expect(page.locator(".nota-tarjeta")).toHaveCount(1);

  const [v] = await Promise.all([page.waitForEvent("popup"), page.locator("#capture-bar").click()]);
  v.on("pageerror", (e) => errores.push("ventana: " + e.message));
  await v.locator("#nota-ventana .nota-ed-titulo").fill("Ideas regalo");
  await expect(page.locator(".nota-tarjeta")).toHaveCount(2);
  await expect(page.locator(".nota-tarjeta").first()).toContainText("Ideas regalo");
  await expect(v).toHaveTitle(/Ideas regalo/);

  // Otra nueva que se cierra vacía: ni se guarda ni sale.
  const [v2] = await Promise.all([page.waitForEvent("popup"), page.locator("#capture-bar").click()]);
  await v2.waitForSelector("#nota-ventana .nota-ed-titulo");
  await Promise.all([v2.waitForEvent("close"), v2.locator('#nota-ventana [data-acc="cerrar"]').click()]);
  await expect(page.locator(".nota-tarjeta")).toHaveCount(2);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("antrack-notas")).length)).toBe(2);
  expect(errores).toEqual([]);
});
