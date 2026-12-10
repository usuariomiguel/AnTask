// Notas: pegar varias líneas en una casilla crea una casilla por línea
// (sin viñetas, «[x]» hecha, sin líneas vacías) y respeta lo que ya había.
import { test, expect } from "@playwright/test";

async function pegar(page, sel, texto) {
  await page.locator(sel).evaluate((el, texto) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", texto);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, texto);
}

for (const movil of [false, true]) test(`pegar varias líneas en una casilla crea una por línea (${movil ? "móvil" : "PC"})`, async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  if (movil) await page.setViewportSize({ width: 390, height: 844 });
  else await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-notas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", "full");
    localStorage.setItem("antrack_swipe_hinted", "1");
    const ahora = new Date().toISOString();
    localStorage.setItem("antrack-notas", JSON.stringify([{ id: "n1", title: "Compra", body: "", listId: null, pinned: false, archived: false, createdAt: ahora, updatedAt: ahora }]));
  });
  await page.goto("/");
  if (!movil) await page.locator(".project-item-notas").click();
  else await page.locator(".mobile-bottom-btn", { hasText: "Notas" }).click();
  await page.locator('.nota-tarjeta[data-nota-id="n1"]').click();
  await page.locator('.nota-editor [data-acc="anadir"]').click();
  const primera = '.nota-editor [data-texto="0"]';
  await page.locator(primera).fill("Pan ");
  await pegar(page, primera, "- leche\n\n• huevos\n1. tomates\n[x] arroz\r\n");

  const textos = page.locator(".nota-editor .nota-ed-item-texto");
  await expect(textos).toHaveCount(4);
  expect(await textos.evaluateAll((els) => els.map((e) => e.value))).toEqual(["Pan leche", "huevos", "tomates", "arroz"]);
  await expect(page.locator(".nota-editor .nota-casilla").nth(3)).toHaveAttribute("aria-pressed", "true");
  // Se guarda al momento.
  const cuerpo = await page.evaluate(() => JSON.parse(localStorage.getItem("antrack-notas"))[0].body);
  expect(cuerpo).toContain("tomates");
  // Una sola línea se pega como siempre (sin trocear).
  await pegar(page, '.nota-editor [data-texto="1"]', "solo una");
  await expect(textos).toHaveCount(4);
  expect(errores).toEqual([]);
});
