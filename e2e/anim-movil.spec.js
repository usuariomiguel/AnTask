// Animaciones propias del móvil: el conmutador Tareas/Hábitos de Hoy
// desliza su resaltado y hace entrar el contenido por ese lado. (El
// detalle de tarea ya no se abre en móvil: lo sustituye la hoja de tarea.)
import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function carga(page, modo) {
  await page.goto("/");
  await page.evaluate((modo) => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", modo);
    localStorage.setItem("antrack_swipe_hinted", "1");
    const hoy = new Date().toISOString().slice(0, 10);
    const T = (id, text) => ({ id, text, comment: "", done: false, priority: null, dueDate: hoy, recurDays: null, reminderAt: null, timeLogged: 0, log: {}, subtasks: [] });
    localStorage.setItem("anso-projects", JSON.stringify([{ id: "__inbox__", name: "Inbox", createdAt: "2026-01-01T00:00:00.000Z", sectionId: null, archived: false, icon: "", color: "", tasks: [T("a", "Revisar contrato"), T("b", "Pedir facturas")] }]));
    localStorage.setItem("antrack-habits", JSON.stringify([{ id: "h1", name: "Leer 20 minutos", schedule: "daily", everyNDays: null, createdAt: new Date(Date.now() - 5 * 864e5).toISOString(), archived: false, log: {} }]));
  }, modo);
  await page.goto("/");
  await page.waitForSelector(".today-item", { timeout: 15000 });
  await page.waitForTimeout(600);
}

// Posición horizontal de un elemento fotograma a fotograma durante `ms`.
const recorrido = (page, sel, ms) => page.evaluate(([sel, ms]) => new Promise((res) => {
  const xs = [];
  const t0 = performance.now();
  (function paso() {
    const el = document.querySelector(sel);
    if (el) xs.push(Math.round(el.getBoundingClientRect().left));
    if (performance.now() - t0 < ms) requestAnimationFrame(paso); else res(xs);
  })();
}), [sel, ms]);

// Las pestañas del móvil son subrayadas (v2.60.0): sin resaltado que se
// desliza. Cambiar de pestaña marca la nueva y enseña los hábitos.
test("las pestañas de Hoy cambian a Hábitos", async ({ page }) => {
  await carga(page, "simple");
  await expect(page.locator(".hoy-tabs-indicador")).toBeHidden();
  await page.locator("[data-hoy-tab='habits']").tap();
  await expect(page.locator("[data-hoy-tab='habits']")).toHaveClass(/hoy-tab--active/);
  // La semana a la vista (v2.84.0): una fila de casillas por hábito.
  await expect(page.locator(".hsem-habito", { hasText: "Leer 20 minutos" })).toBeVisible();
});
