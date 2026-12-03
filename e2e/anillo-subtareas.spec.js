// Anillo de subtareas en la casilla: 10 puntos, encendidos según la parte
// hecha, con cualquier número de subtareas. Al marcar una, se encienden.
import { test, expect } from "@playwright/test";

const subs = (n, hechas) => Array.from({ length: n }, (_, i) => ({ id: `s${n}-${i}`, text: `sub ${i}`, done: i < hechas }));

test("anillo de 10 puntos con cualquier número de subtareas", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.goto("/");
  await page.evaluate((proyectos) => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-notas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("anso-projects", JSON.stringify(proyectos));
    localStorage.setItem("anso-active-project", "__inbox__");
  }, [{ id: "__inbox__", name: "Inbox", tasks: [
    { id: "a", text: "Ocho subtareas", done: false, subtasks: subs(8, 0) },
    { id: "b", text: "Nueve subtareas", done: false, subtasks: subs(9, 3) },
  ] }]);
  await page.goto("/");
  const ocho = page.locator(".task-item", { hasText: "Ocho subtareas" });
  const nueve = page.locator(".task-item", { hasText: "Nueve subtareas" });
  await expect(ocho).toBeVisible({ timeout: 15000 });

  await expect(ocho.locator(".task-subring circle")).toHaveCount(10);
  await expect(ocho.locator(".task-toggle-wrap")).toHaveClass(/con-subtareas/);
  await expect(ocho.locator(".task-subring-lleno")).toHaveCount(0);

  // 3 de 9 → 3 puntos (antes, con más de 8, no había anillo).
  await expect(nueve.locator(".task-subring circle")).toHaveCount(10);
  await expect(nueve.locator(".task-subring-lleno")).toHaveCount(3);

  // Marcar una subtarea desde el detalle: el arco de acento aparece.
  await ocho.locator(".task-text").click();
  const sub = page.locator(".task-detail-wrap").getByRole("checkbox").nth(1);
  await sub.check();
  await expect(ocho.locator(".task-toggle-wrap")).toHaveAttribute("data-subtareas", "1/8/1");
  await expect(ocho.locator(".task-subring-lleno")).toHaveCount(1);
  expect(errores).toEqual([]);
});
