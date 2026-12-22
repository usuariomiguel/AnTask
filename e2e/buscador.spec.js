// Buscador (Ctrl+K), como #buscar de la maqueta: filtros con su cuenta
// que se recorren con Tab, resultados por grupos (las hechas al final) y
// Enter abre lo marcado, también una lista.
import { test, expect } from "@playwright/test";

async function carga(page, ancho) {
  await page.setViewportSize({ width: ancho, height: 900 });
  await page.goto("/?app");
  await page.evaluate(() => {
    localStorage.clear();
    const set = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    set("antrack_consent", "essential"); set("antrack-onboarded", "1"); set("antrack_lang", "es");
    set("antrack-novedades", "2026-12-habitos"); set("antrack_swipe_hinted", "1");
    const ahora = new Date().toISOString();
    const T = (id, text, e) => ({ id, text, done: false, createdAt: ahora, ...e });
    set("anso-projects", [
      { id: "__inbox__", name: "Inbox", tasks: [T("i", "Llamar al taller")] },
      { id: "p1", name: "Trabajo", tasks: [T("a", "Enviar la factura de noviembre"), T("d", "Factura de octubre", { done: true })] },
      { id: "p2", name: "Facturas y papeles", tasks: [T("c", "Seguro")] },
    ]);
    set("antrack-notas", [{ id: "n1", title: "Gestoría", body: "mandar la factura rectificativa", listId: null, pinned: false, archived: false, createdAt: ahora, updatedAt: ahora }]);
  });
  await page.goto("/?app");
  await page.waitForSelector(".today-item, .task-item, .empty-state, #task-list");
}

const grupos = (page) => page.locator(".search-group").allInnerTexts();
const cuenta = (page, f) => page.locator('.search-filtro[data-filtro="' + f + '"] .search-filtro-n');

test("PC: filtros con su cuenta, grupos, Tab y Enter en una lista", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await carga(page, 1400);
  await page.keyboard.press("Control+k");
  const campo = page.locator(".search-input");
  await expect(campo).toBeFocused();
  // Sin escribir: las pendientes, sin cuentas
  expect(await grupos(page)).toEqual(["Tareas"]);
  await expect(cuenta(page, "todo")).toHaveText("");

  await campo.fill("factura");
  expect(await grupos(page)).toEqual(["Tareas", "Notas", "Listas", "Hechas"]);
  await expect(cuenta(page, "todo")).toHaveText("4");
  await expect(cuenta(page, "tareas")).toHaveText("2");
  await expect(cuenta(page, "notas")).toHaveText("1");
  await expect(cuenta(page, "listas")).toHaveText("1");
  await expect(page.locator(".search-result-item--sel")).toContainText("Enviar la factura");
  await expect(page.locator(".search-result-item--sel .search-result-list")).toHaveText("Trabajo");

  // Tab pasa a Tareas (pendientes y hechas); Mayús+Tab vuelve
  await campo.press("Tab");
  await expect(page.locator(".search-filtro--on")).toHaveAttribute("data-filtro", "tareas");
  expect(await grupos(page)).toEqual(["Tareas", "Hechas"]);
  await campo.press("Shift+Tab");
  await expect(page.locator(".search-filtro--on")).toHaveAttribute("data-filtro", "todo");

  // Listas con el ratón, y Enter la abre
  await page.locator('.search-filtro[data-filtro="listas"]').click();
  await expect(campo).toBeFocused();
  await expect(page.locator(".search-result-item")).toHaveCount(1);
  await campo.press("Enter");
  await expect(page.locator(".modal-box-search")).toHaveCount(0);
  await expect(page.locator(".project-title")).toHaveText("Facturas y papeles");
  expect(errores).toEqual([]);
});

test("PC: Enter en una tarea la abre en su lista", async ({ page }) => {
  await carga(page, 1400);
  await page.keyboard.press("Control+k");
  await page.locator(".search-input").fill("noviembre");
  await page.locator(".search-input").press("Enter");
  await expect(page.locator(".project-title")).toHaveText("Trabajo");
  await expect(page.locator('[data-task-id="a"]')).toBeVisible();
});

test("sin resultados lo dice", async ({ page }) => {
  await carga(page, 1400);
  await page.keyboard.press("Control+k");
  await page.locator(".search-input").fill("zzzz");
  await expect(page.locator(".search-hint")).toContainText("zzzz");
  await expect(cuenta(page, "todo")).toHaveText("0");
});
