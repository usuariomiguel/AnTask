// Abrir, cambiar o cerrar el panel de detalle solo mueve la marca de la
// fila: antes se rehacía la lista entera y con muchas tareas iba lento.
import { test, expect } from "@playwright/test";

async function carga(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?app");
  await page.evaluate(() => {
    localStorage.clear();
    const set = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    set("antrack_consent", "essential"); set("antrack-onboarded", "1"); set("antrack_lang", "es");
    set("antrack-novedades", "2026-12-habitos");
    const d = new Date();
    const hoy = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const T = (id, text) => ({ id, text, done: false, dueDate: hoy, createdAt: d.toISOString() });
    set("anso-projects", [
      { id: "__inbox__", name: "Inbox", tasks: [] },
      { id: "p1", name: "Trabajo", tasks: [T("a", "Primera"), T("b", "Segunda"), T("c", "Tercera")] },
    ]);
  });
  await page.goto("/?app");
  await page.waitForSelector(".today-item");
}

for (const vista of ["Hoy", "lista"]) {
  test("la marca cambia de fila sin rehacer la lista (" + vista + ")", async ({ page }) => {
    const errores = [];
    page.on("pageerror", (e) => errores.push(e.message));
    await carga(page);
    const sel = vista === "Hoy" ? ".today-item" : ".task-item";
    if (vista === "lista") await page.click("li[data-project-id='p1']");
    const fila = (texto) => page.locator(sel, { hasText: texto });
    await expect(fila("Segunda")).toBeVisible();
    await page.evaluate((s) => document.querySelectorAll(s).forEach((f) => { f.__original = true; }), sel);

    await fila("Primera").click({ position: { x: 250, y: 20 } });
    await expect(page.locator("#task-detail-title")).toHaveValue("Primera");
    await expect(fila("Primera")).toHaveClass(/detail-open/);

    await fila("Segunda").click({ position: { x: 250, y: 20 } });
    await expect(page.locator("#task-detail-title")).toHaveValue("Segunda");
    await expect(page.locator(".detail-open")).toHaveCount(1);
    await expect(fila("Segunda")).toHaveClass(/detail-open/);

    await page.click("#task-detail-close");
    await expect(page.locator(".detail-open")).toHaveCount(0);
    await expect(page.locator("#task-detail-wrap")).not.toHaveClass(/task-detail-wrap--open/);
    expect(await page.evaluate((s) => [...document.querySelectorAll(s)].every((f) => f.__original), sel)).toBe(true);
    expect(errores).toEqual([]);
  });
}
