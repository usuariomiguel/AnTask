// Cabecera de Hoy en el móvil (v2.44.4, maqueta «hormiga»): bajo el día de
// la semana, «N/M hechas · N vencidas»; sin el anillo ni el bloque de la
// derecha, que dicen lo mismo. En escritorio sigue el anillo con la cuenta.
import { test, expect } from "@playwright/test";

const dia = (desplazamiento) => {
  const d = new Date(Date.now() + desplazamiento * 86400000);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};

async function carga(page, ancho, tareas) {
  await page.setViewportSize({ width: ancho, height: ancho === 390 ? 780 : 900 });
  await page.goto("/");
  await page.evaluate(({ tareas }) => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", "full");
    localStorage.setItem("anso-projects", JSON.stringify([{
      id: "__inbox__", name: "Inbox", createdAt: "2026-01-01T00:00:00.000Z",
      sectionId: null, archived: false, icon: "", color: "", tasks: tareas,
    }]));
  }, { tareas });
  await page.goto("/");
  if (ancho === 390) await page.click("#bnav-today-btn");
  else await page.click(".project-item-today");
  await page.waitForSelector(".today-item", { timeout: 15000 });
  await page.waitForTimeout(500);
}

const T = (id, text, dueDate, done) => ({
  id, text, comment: "", done: !!done, priority: null, dueDate,
  recurDays: null, reminderAt: null, timeLogged: 0, log: {}, subtasks: [],
});

const PARA_HOY = [T("a", "Una", dia(0)), T("b", "Dos", dia(0), true)];

test("en móvil la cuenta va bajo el día, sin anillo", async ({ page }) => {
  await carga(page, 390, PARA_HOY);
  await expect(page.locator(".hoy-fecha-resumen")).toBeVisible();
  await expect(page.locator(".hoy-fecha-resumen")).toContainText("1/2");
  await expect(page.locator(".hoy-header-extra")).toBeHidden();
});

test("las vencidas van en la misma línea", async ({ page }) => {
  await carga(page, 390, PARA_HOY.concat([T("c", "Vieja", dia(-1))]));
  await expect(page.locator(".hoy-fecha-resumen .subtitle-vencidas")).toBeVisible();
  await expect(page.locator(".hoy-fecha-resumen .subtitle-vencidas")).toContainText("1");
});

test("en escritorio la cuenta sigue en la cabecera", async ({ page }) => {
  await carga(page, 1280, PARA_HOY);

  await expect(page.locator(".hoy-stats-done")).toBeVisible();
  await expect(page.locator(".hoy-stats-done")).toContainText("1");
  await expect(page.locator(".hoy-header-extra")).toContainText("hechas", { useInnerText: true });
  await expect(page.locator(".hoy-ring")).toBeVisible();
});
