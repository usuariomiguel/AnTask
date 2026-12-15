// Notas: pegar varias líneas en una casilla crea una casilla por línea
// (sin viñetas, «[x]» hecha, sin líneas vacías) y respeta lo que ya había.
// En el texto de la nota, solo una lista se convierte. «Añadir casilla» va
// arriba y la nueva entra la primera.
import { test, expect } from "@playwright/test";

// Devuelve si la app se quedó el pegado (true) o lo dejó al navegador.
async function pegar(page, sel, texto) {
  return page.locator(sel).evaluate((el, texto) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", texto);
    return !el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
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
  // En PC la nota se abre en su propia ventana; en el móvil, en la hoja.
  let ed = page;
  if (movil) await page.locator('.nota-tarjeta[data-nota-id="n1"]').click();
  else {
    [ed] = await Promise.all([page.waitForEvent("popup"), page.locator('.nota-tarjeta[data-nota-id="n1"]').click()]);
    ed.on("pageerror", (e) => errores.push("ventana: " + e.message));
  }
  await ed.locator('.nota-editor [data-acc="anadir"]').click();
  const primera = '.nota-editor [data-texto="0"]';
  await ed.locator(primera).fill("Pan ");
  await pegar(ed, primera, "- leche\n\n• huevos\n1. tomates\n[x] arroz\r\n");

  const textos = ed.locator(".nota-editor .nota-ed-item-texto");
  await expect(textos).toHaveCount(4);
  expect(await textos.evaluateAll((els) => els.map((e) => e.value))).toEqual(["Pan leche", "huevos", "tomates", "arroz"]);
  await expect(ed.locator(".nota-editor .nota-casilla").nth(3)).toHaveAttribute("aria-pressed", "true");
  // Se guarda al momento.
  const cuerpo = await ed.evaluate(() => JSON.parse(localStorage.getItem("antrack-notas"))[0].body);
  expect(cuerpo).toContain("tomates");
  // Una sola línea se pega como siempre (sin trocear).
  expect(await pegar(ed, '.nota-editor [data-texto="1"]', "solo una")).toBe(false);
  await expect(textos).toHaveCount(4);

  // En el texto de la nota: una lista entra como casillas, arriba.
  expect(await pegar(ed, ".nota-editor .nota-ed-texto", "- [ ] sal\n- [x] aceite\n")).toBe(true);
  await expect(textos).toHaveCount(6);
  expect(await textos.evaluateAll((els) => els.slice(0, 3).map((e) => e.value))).toEqual(["sal", "aceite", "Pan leche"]);
  await expect(ed.locator(".nota-editor .nota-casilla").nth(1)).toHaveAttribute("aria-pressed", "true");
  // Un texto normal de varias líneas se pega como texto.
  expect(await pegar(ed, ".nota-editor .nota-ed-texto", "Hola,\nte paso la lista mañana.")).toBe(false);
  await expect(textos).toHaveCount(6);

  // «Añadir casilla» la pone la primera, como en las subtareas.
  await ed.locator('.nota-editor [data-acc="anadir"]').click();
  await ed.keyboard.type("Tomates");
  expect(await textos.first().inputValue()).toBe("Tomates");
  await expect(textos.first()).toBeFocused();
  expect(errores).toEqual([]);
});
