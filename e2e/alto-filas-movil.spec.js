// En móvil, las tareas con píldora de fecha («3 oct», «Ayer →», «Mover a
// hoy») medían 4px más que las demás: la píldora era más alta que el hueco
// de la fila. Todas tienen que medir lo mismo, en Hoy y en listas.
import { test, expect } from "@playwright/test";
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
for (const modo of ["simple", "full"]) test(`alto ${modo}`, async ({ page }) => {
  await page.goto("/");
  await page.evaluate((modo) => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential"); localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack_lang", "es"); localStorage.setItem("antrack-mode", modo); localStorage.setItem("mis-tareas-theme", "light"); localStorage.setItem("antrack_swipe_hinted", "1");
    const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const T = (id, text, due, extra) => Object.assign({ id, text, comment: "", done: false, priority: null, dueDate: due, recurDays: null, reminderAt: null, timeLogged: 0, log: {}, subtasks: [] }, extra || {});
    localStorage.setItem("anso-projects", JSON.stringify([{ id: "__inbox__", name: "Inbox", createdAt: "2026-01-01T00:00:00.000Z", sectionId: null, archived: false, icon: "", color: "", tasks: [
      T("a", "Sin fecha", null), T("b", "Con fecha futura", d(3)), T("c", "Vencida", d(-1)), T("d", "De hoy", d(0)), T("e", "Con repetir", null, { recurDays: 2 }) ] }]));
  }, modo);
  await page.goto("/");
  await page.waitForSelector(".today-item, .task-item", { timeout: 15000 });
  await page.waitForTimeout(600);
  // Solo las filas de una línea (sin línea de lista/bandera/repetir debajo).
  // Una fila tiene segunda línea si algo visible de su línea de metadatos
  // queda por debajo del título.
  const unaLinea = (sel, meta) => page.evaluate(([sel, meta]) => [...document.querySelectorAll(sel)].filter((el) => {
    const tit = el.querySelector(".today-text, .task-text");
    const debajo = [...el.querySelectorAll(meta + " > *")].some((h) => { const r = h.getBoundingClientRect(); return r.height > 0 && r.top >= tit.getBoundingClientRect().bottom - 2; });
    return !debajo;
  }).map((el) => el.textContent.trim().slice(0, 16) + "=" + Math.round(el.getBoundingClientRect().height)), [sel, meta]);
  const hoy = await unaLinea(".today-item", ".today-meta");
  await page.locator("#bnav-inbox-btn").tap();
  await page.waitForTimeout(600);
  const lista = await unaLinea(".task-item", ".task-chips");
  const alturas = (xs) => new Set(xs.map((x) => x.split("=").pop()));
  expect(alturas(hoy).size).toBe(1);
  expect(alturas(lista).size).toBe(1);
});
