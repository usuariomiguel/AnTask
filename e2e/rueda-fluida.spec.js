// Con la rueda, la lista deja de atender al ratón mientras se mueve (el
// resaltado de cada fila que pasaba bajo el cursor frenaba el scroll) y
// vuelve a atenderlo nada más parar.
import { test, expect } from "@playwright/test";

test("PC: sin resaltado al girar la rueda, y al parar se puede hacer clic", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto("/?app");
  await page.evaluate(() => {
    localStorage.clear();
    const set = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    set("antrack_consent", "essential"); set("antrack-onboarded", "1"); set("antrack_lang", "es");
    set("antrack-novedades", "2026-12-habitos");
    const d = new Date();
    const hoy = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    set("anso-projects", [{ id: "__inbox__", name: "Inbox", tasks: Array.from({ length: 50 }, (_, i) =>
      ({ id: "t" + i, text: "Tarea " + i, done: false, dueDate: hoy, createdAt: d.toISOString() })) }]);
  });
  await page.goto("/?app");
  await page.waitForSelector(".today-item");
  // Se anota si en algún momento hubo una fila resaltada con la rueda girando.
  await page.evaluate(() => {
    const s = document.querySelector(".task-list-scroll");
    window.__vistos = { girando: 0, resaltadas: 0 };
    s.addEventListener("scroll", () => {
      if (!s.classList.contains("rueda-girando")) return;
      window.__vistos.girando++;
      if (getComputedStyle(s.querySelector(".today-item")).pointerEvents !== "none") window.__vistos.resaltadas++;
    });
  });
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => document.querySelector(".task-list-scroll").scrollTop)).toBeGreaterThan(300);
  await expect(page.locator(".task-list-scroll")).not.toHaveClass(/rueda-girando/);
  const vistos = await page.evaluate(() => window.__vistos);
  expect(vistos.girando).toBeGreaterThan(0);
  expect(vistos.resaltadas).toBe(0);
  await page.mouse.click(700, 450);
  await expect(page.locator(".task-detail-panel")).toBeVisible();
});
