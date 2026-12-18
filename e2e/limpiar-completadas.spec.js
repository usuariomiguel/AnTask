// Ajustes → Datos → «Limpiar tareas completadas»: el botón existía sin
// código detrás. Borra las hechas de todas las listas, menos las que se
// repiten (marcadas solo esperan su siguiente vuelta).
import { test, expect } from "@playwright/test";

async function sembrar(page) {
  await page.goto("/?app");
  await page.evaluate(() => {
    localStorage.clear();
    const set = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    set("antrack_consent", "essential"); set("antrack-onboarded", "1"); set("antrack_lang", "es");
    set("antrack-novedades", "2026-12-habitos"); set("antrack_swipe_hinted", "1");
    const d = new Date();
    const hoy = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const T = (id, done, e) => ({ id, text: "Tarea " + id, done, dueDate: hoy, createdAt: d.toISOString(), ...e });
    set("anso-projects", [
      { id: "__inbox__", name: "Inbox", tasks: [T("a", true), T("b", false), T("r", true, { recurDays: 7, log: { [hoy]: 1 } })] },
      { id: "p2", name: "Trabajo", tasks: [T("c", true), T("d", false)] },
    ]);
  });
  await page.goto("/?app");
  await page.waitForSelector(".today-item");
}
const ids = (page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem("anso-projects")).flatMap((p) => p.tasks.map((t) => t.id)).sort().join(""));

async function limpiarDesdeAjustes(page, abrir) {
  await abrir();
  const boton = page.locator("#settings-clear-completed-btn");
  if (!(await boton.isVisible())) await page.locator("#settings-nav-datos").click();
  await boton.click();
  // Cancelar no borra nada
  await page.locator(".modal-btn-cancel").click();
  await expect(page.locator(".modal-btn-danger")).toHaveCount(0);
  expect(await ids(page)).toBe("abcdr");
  await boton.click();
  await expect(page.locator(".modal-desc")).toContainText("2 tareas completadas");
  await page.locator(".modal-btn-danger").click();
  await expect(boton).toContainText("Hecho");
  expect(await ids(page)).toBe("bdr");
  await expect(page.locator(".modal-btn-danger")).toHaveCount(0);
  await boton.click();
  await expect(boton).toContainText("Nada que limpiar");
  await page.reload();
  await page.waitForSelector(".today-item");
  expect(await ids(page)).toBe("bdr");
  await expect(page.locator(".today-item")).toHaveCount(3);
}

test("PC: limpia las completadas desde Ajustes", async ({ page }) => {
  await sembrar(page);
  await limpiarDesdeAjustes(page, () => page.evaluate(() => window.openSettingsModal()));
});

test("PC: el menú del Inbox conserva las que se repiten", async ({ page }) => {
  await sembrar(page);
  await page.locator(".project-item-inbox").click({ button: "right" });
  await page.getByText("Limpiar completadas (1)").click();
  await page.locator(".modal-btn-danger").click();
  await expect.poll(() => ids(page)).toBe("bcdr");
});

test("PC: el menú de la fila borra una tarea ya completada", async ({ page }) => {
  await sembrar(page);
  await page.locator(".project-item-inbox").click();
  await page.locator(".task-item", { hasText: "Tarea a" }).click({ button: "right" });
  await page.locator(".ctx-menu").getByText("Eliminar").click();
  await expect.poll(() => ids(page)).toBe("bcdr");
});

test.describe("móvil", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("limpia las completadas desde Ajustes", async ({ page }) => {
    await sembrar(page);
    await limpiarDesdeAjustes(page, () => page.locator("#bnav-settings-btn").tap());
  });
});
