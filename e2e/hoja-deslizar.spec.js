// Móvil: la hoja de detalle de una tarea se cierra deslizándola hacia
// abajo (ver deslizarParaCerrar en ui/sheet.js). Un tirón corto y lento
// no la cierra: vuelve a su sitio.
import { test, expect } from "@playwright/test";
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const iso = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

/** Arrastra con el dedo desde el asa de la hoja `dy` px en `pasos` pasos de `ms`. */
async function arrastrar(page, dy, pasos, ms, sel = ".hoja-tarea") {
  await page.evaluate(async ([dy, pasos, ms, sel]) => {
    const hoja = document.querySelector(sel);
    const asa = hoja.querySelector(".modal-sheet-grip") || hoja;
    const r = asa.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const toque = (yy) => new Touch({ identifier: 1, target: asa, clientX: x, clientY: yy });
    const lanzar = (tipo, yy) => asa.dispatchEvent(new TouchEvent(tipo, {
      bubbles: true, cancelable: true,
      touches: tipo === "touchend" ? [] : [toque(yy)], changedTouches: [toque(yy)],
    }));
    lanzar("touchstart", y);
    for (let i = 1; i <= pasos; i++) {
      await new Promise((r) => setTimeout(r, ms));
      lanzar("touchmove", y + (dy * i) / pasos);
    }
    lanzar("touchend", y + dy);
  }, [dy, pasos, ms, sel]);
}

test("deslizar hacia abajo cierra la hoja de tarea; un tirón corto no", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.goto("/");
  await page.evaluate((hoy) => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack_swipe_hinted", "1");
    const T = (id, text) => ({ id, text, comment: "", done: false, priority: null, dueDate: hoy, recurDays: null, reminderAt: null, timeLogged: 0, log: {}, subtasks: [] });
    localStorage.setItem("anso-projects", JSON.stringify([{ id: "__inbox__", name: "Inbox", createdAt: "2026-01-01T00:00:00.000Z", sectionId: null, archived: false, icon: "", color: "", tasks: [T("a", "Revisar contrato")] }]));
  }, iso());
  await page.goto("/");
  await page.waitForSelector(".today-item", { timeout: 15000 });
  await page.waitForTimeout(700);

  await page.locator(".today-item").first().locator(".today-text").tap();
  const hoja = page.locator(".hoja-tarea");
  await expect(hoja).toBeVisible();
  await page.waitForTimeout(400);

  // Corto y lento: se queda abierta y vuelve a su sitio.
  await arrastrar(page, 50, 10, 40);
  await page.waitForTimeout(500);
  await expect(hoja).toBeVisible();
  expect(await hoja.evaluate((el) => el.style.transform)).toBe("");

  // Largo: se cierra.
  await arrastrar(page, 260, 12, 16);
  await expect(page.locator(".hoja-tarea")).toHaveCount(0, { timeout: 3000 });
  expect(errores).toEqual([]);
});

test("deslizar hacia abajo cierra la nota y guarda lo escrito", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-ventanas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack_swipe_hinted", "1");
    const ahora = new Date().toISOString();
    localStorage.setItem("antrack-notas", JSON.stringify([{ id: "n1", title: "Compra", body: "", listId: null, pinned: false, archived: false, createdAt: ahora, updatedAt: ahora }]));
  });
  await page.goto("/");
  await page.locator(".mobile-bottom-btn", { hasText: "Notas" }).tap();
  await page.locator('.nota-tarjeta[data-nota-id="n1"]').tap();
  const hoja = page.locator(".modal-sheet.nota-editor");
  await expect(hoja).toBeVisible();
  // La nota pone el foco en el texto al abrirse; antes de eso, lo escrito se iba allí.
  await expect(page.locator(".nota-editor .nota-ed-texto")).toBeFocused();
  await page.locator(".nota-editor .nota-ed-titulo").fill("Compra del finde");
  await page.waitForTimeout(400);

  await arrastrar(page, 50, 10, 40, ".modal-sheet.nota-editor");
  await page.waitForTimeout(500);
  await expect(hoja).toBeVisible();

  await arrastrar(page, 260, 12, 16, ".modal-sheet.nota-editor");
  await expect(page.locator(".modal-sheet.nota-editor")).toHaveCount(0, { timeout: 3000 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("antrack-notas"))[0].title)).toBe("Compra del finde");
  expect(errores).toEqual([]);
});
