// Compatibilidad hacia delante con la app de verdad: una versión más nueva
// deja en los datos campos que esta no conoce (una hora en la tarea, un
// orden en la lista…). Esta versión los tiene que conservar al cargar, al
// usar la app y al volver a guardar; si no, al sincronizar los borraría de
// la nube para todos. La lógica está probada en state/__tests__ y
// utils/__tests__/conservar.test.js; aquí, que ningún camino de la
// interfaz se los coma.
import { test, expect } from "@playwright/test";

const DEL_FUTURO = [{
  id: "__inbox__", name: "Inbox", createdAt: "2026-12-01T10:00:00.000Z", sectionId: null, icon: "", color: "",
  orden: 7,
  tasks: [
    {
      id: "t-futura", text: "Preparar la presentación", comment: "", done: false, priority: null,
      dueDate: null, recurDays: null, reminderAt: null, timeLogged: 0, log: {},
      hora: "10:00", duracion: 90, aviso: { antes: 30 },
      subtasks: [{ id: "s1", text: "Diapositivas", done: false, color: "#c25e3a" }],
      links: [{ id: "l1", url: "https://ejemplo.com/a", title: "A", favicon: "https://ejemplo.com/f.ico" }],
    },
    {
      id: "t-otra", text: "Tarea para completar", comment: "", done: false, priority: null,
      dueDate: null, recurDays: null, reminderAt: null, timeLogged: 0, log: {}, subtasks: [], links: [],
      hora: "12:15",
    },
  ],
}];
const HABITO = [{ id: "h1", name: "Meditar", icon: "", color: "", schedule: "daily", everyNDays: null,
  createdAt: "2026-11-01T08:00:00.000Z", archived: false, log: {}, hora: "07:30" }];

/** Lo que hay guardado ahora, de las dos tareas, la lista y el hábito. */
function leer(page) {
  return page.evaluate(() => {
    const ps = JSON.parse(localStorage.getItem("anso-projects") || "[]");
    const inbox = ps.find((p) => p.id === "__inbox__") || {};
    const t = (id) => (inbox.tasks || []).find((x) => x.id === id) || {};
    const h = (JSON.parse(localStorage.getItem("antrack-habits") || "[]"))[0] || {};
    return { orden: inbox.orden, futura: t("t-futura"), otra: t("t-otra"), habito: h };
  });
}

test("los campos de una versión más nueva sobreviven a cargar, usar y guardar", async ({ page }) => {
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  await page.goto("/");
  await page.evaluate(({ ps, hs }) => {
    localStorage.clear();
    localStorage.setItem("antrack-onboarded", "1");
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("anso-projects", JSON.stringify(ps));
    localStorage.setItem("antrack-habits", JSON.stringify(hs));
  }, { ps: DEL_FUTURO, hs: HABITO });
  await page.goto("/");
  await page.waitForSelector(".project-item-inbox", { state: "visible", timeout: 15_000 });
  await page.click(".project-item-inbox");

  // Usar la app: completar una tarea y crear otra (las dos guardan).
  const otra = page.locator("#task-list .task-item").filter({ hasText: "Tarea para completar" });
  await otra.locator(".task-toggle").click();
  await expect(otra.locator(".task-toggle")).toBeChecked();
  await page.click("#capture-bar");
  await page.fill(".quick-capture-input", "Una tarea nueva");
  await page.press(".quick-capture-input", "Enter");
  await expect(page.locator(".quick-capture-input")).toHaveCount(0);
  await page.waitForTimeout(500);

  let d = await leer(page);
  expect(d.otra.done).toBe(true);
  expect(d.otra.hora).toBe("12:15");
  expect(d.orden).toBe(7);
  expect(d.futura.hora).toBe("10:00");
  expect(d.futura.duracion).toBe(90);
  expect(d.futura.aviso).toEqual({ antes: 30 });
  expect(d.futura.subtasks[0].color).toBe("#c25e3a");
  expect(d.futura.links[0].favicon).toBe("https://ejemplo.com/f.ico");
  expect(d.habito.hora).toBe("07:30");

  // Y tras recargar (cargar otra vez lo guardado), sigue todo.
  await page.reload();
  await page.waitForSelector(".project-item-inbox", { state: "visible", timeout: 15_000 });
  d = await leer(page);
  expect(d.futura.hora).toBe("10:00");
  expect(d.futura.links[0].favicon).toBe("https://ejemplo.com/f.ico");
  expect(d.orden).toBe(7);
  expect(d.habito.hora).toBe("07:30");
  expect(errores).toEqual([]);
});
