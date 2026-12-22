// Calendario de Hoy en móvil: título bien escrito, hoy distinguible del día
// elegido, puntos por estado (vencido / hecho), etiquetas para el lector de
// pantalla y botón «Hoy» al navegar fuera del periodo actual.
import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

// Reloj fijo en un miércoles a mitad de mes: los tests miran días de
// alrededor (anteayer, mañana) en la vista de SEMANA, que empieza en lunes.
// Con la fecha real, un lunes o martes «anteayer» caía en la semana
// anterior y no estaba en pantalla.
const BASE = new Date("2026-09-16T12:00:00");
test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(BASE); });

async function carga(page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-notas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", "full");
    const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const T = (id, text, due, done) => ({ id, text, comment: "", done: !!done, priority: null, dueDate: due, recurDays: null, reminderAt: null, timeLogged: 0, log: {}, subtasks: [] });
    localStorage.setItem("anso-projects", JSON.stringify([{ id: "__inbox__", name: "Inbox", createdAt: "2026-01-01T00:00:00.000Z", sectionId: null, archived: false, icon: "", color: "", tasks: [
      T("a", "Hoy una", d(0)), T("b", "Hoy dos", d(0)),
      T("c", "Atrasada", d(-1)),
      T("e", "Hecha ayer", d(-2), true),
      T("f", "Mañana", d(1)),
    ] }]));
  });
  await page.goto("/");
  await page.waitForSelector("#hoy-cal-strip .hoy-cal-day", { timeout: 15000 });
  await page.waitForTimeout(500);
}
const iso = (n) => { const x = new Date(BASE); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

test("el título lleva una sola mayúscula y hoy se distingue del día elegido", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await carga(page);
  // «Septiembre de 2026», no «Septiembre De 2026»
  const titulo = await page.locator(".hoy-cal-title").textContent();
  expect(titulo).not.toMatch(/\sDe\s/);
  expect(titulo).toMatch(/^[A-ZÁÉÍÓÚ]/);

  const hoyCelda = page.locator(`[data-cal-day="${iso(0)}"]`);
  await expect(hoyCelda).toHaveAttribute("aria-current", "date");
  // Al elegir otro día, hoy mantiene su anillo y el elegido se rellena
  await page.locator(`[data-cal-day="${iso(1)}"]`).click();
  await page.waitForTimeout(400);
  await expect(hoyCelda).toHaveClass(/hoy-cal-day--today/);
  await expect(page.locator(`[data-cal-day="${iso(1)}"]`)).toHaveAttribute("aria-pressed", "true");
  // Hoy lleva un filete (sombra interior) en su pieza; el elegido, relleno.
  expect(await page.evaluate((s) => getComputedStyle(document.querySelector(s)).boxShadow,
    `[data-cal-day="${iso(0)}"]`)).toContain("inset");
  const fondo = (s) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).backgroundColor, s);
  expect(await fondo(`[data-cal-day="${iso(1)}"]`)).not.toBe(await fondo(`[data-cal-day="${iso(0)}"]`));
  expect(errores).toEqual([]);
});

test("los puntos distinguen vencido y hecho, y el día se anuncia entero", async ({ page }) => {
  await carga(page);
  // Ayer: una pendiente vencida → punto rojo
  expect(await page.locator(`[data-cal-day="${iso(-1)}"] .hoy-cal-dot--vencido`).count()).toBe(1);
  // Anteayer: todo hecho → punto tenue
  expect(await page.locator(`[data-cal-day="${iso(-2)}"] .hoy-cal-dot--hecho`).count()).toBe(1);
  // Hoy: dos pendientes → dos puntos normales
  expect(await page.locator(`[data-cal-day="${iso(0)}"] .hoy-cal-dot:not(.hoy-cal-dot--off)`).count()).toBe(2);
  // Etiqueta completa para el lector de pantalla
  const etiqueta = await page.locator(`[data-cal-day="${iso(0)}"]`).getAttribute("aria-label");
  expect(etiqueta).toContain("Hoy");
  expect(etiqueta).toMatch(/pendientes|pendiente/);
});

// Deslizar la tira con el dedo (dic-2026: sin la fila del mes, no hay flechas a la vista).
async function deslizar(page, haciaIzquierda) {
  await page.evaluate((izq) => {
    const el = document.querySelector(".hoy-cal-grid"), r = el.getBoundingClientRect(), y = r.top + r.height / 2;
    const toque = (tipo, x) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent(tipo, { touches: tipo === "touchend" ? [] : [t], changedTouches: [t], bubbles: true })); };
    toque("touchstart", izq ? r.right - 40 : r.left + 40);
    toque("touchend", izq ? r.left + 60 : r.right - 60);
  }, haciaIzquierda);
}

test("el botón «Hoy» aparece al navegar y devuelve al periodo actual", async ({ page }) => {
  await carga(page);
  expect(await page.locator("[data-cal-today]").count()).toBe(0);
  // En la semana de hoy la fila del mes no se ve; fuera de ella, sí.
  await expect(page.locator(".hoy-cal-head")).toBeHidden();
  await deslizar(page, true);
  await expect(page.locator(".hoy-cal-head")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator("[data-cal-today]")).toBeVisible();
  await page.locator("[data-cal-today]").click();
  await page.waitForTimeout(300);
  expect(await page.locator("[data-cal-today]").count()).toBe(0);
  await expect(page.locator(`[data-cal-day="${iso(0)}"]`)).toBeVisible();
  await expect(page.locator(".hoy-cal-head")).toBeHidden();
  // Y deslizar al otro lado vuelve a la semana anterior.
  await deslizar(page, false);
  await expect(page.locator(`[data-cal-day="${iso(-7)}"]`)).toBeVisible();
});

// ── Solapa de Hábitos: el mismo calendario, con lo hecho de cada día ──
async function cargaHabitos(page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-notas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", "simple");
    localStorage.setItem("antrack_swipe_hinted", "1");
    const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const H = (id, name, log) => ({ id, name, schedule: "daily", everyNDays: null, createdAt: new Date(Date.now() - 10 * 864e5).toISOString(), archived: false, log });
    localStorage.setItem("antrack-habits", JSON.stringify([
      H("h1", "Leer", { [d(-1)]: 1, [d(-2)]: 1 }),
      H("h2", "Correr", { [d(-2)]: 1 }),
    ]));
  });
  await page.goto("/");
  await page.waitForSelector("#hoy-cal-strip .hoy-cal-day", { timeout: 15000 });
  await page.locator("[data-hoy-tab='habits']").click();
  await page.waitForTimeout(500);
}

test("en Hábitos el calendario marca la parte hecha de cada día", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await cargaHabitos(page);
  await expect(page.locator("#hoy-cal-strip")).toBeVisible();
  // Anteayer, los dos: día completo. Ayer, uno de dos: la barrita bajo el
  // número (v2.86.0), con uno de sus dos tramos relleno.
  await expect(page.locator(`[data-cal-day="${iso(-2)}"]`)).toHaveClass(/hoy-cal-day--completo/);
  const barra = page.locator(`[data-cal-day="${iso(-1)}"] .hoy-cal-hab`);
  await expect(barra.locator(".hoy-cal-hab-seg")).toHaveCount(2);
  await expect(barra.locator(".hoy-cal-hab-seg--on")).toHaveCount(1);
  expect(await page.locator(`[data-cal-day="${iso(-1)}"]`).getAttribute("aria-label")).toContain("1 de 2 hábitos");
  // Los días por venir no llevan anillo.
  expect(await page.locator(`[data-cal-day="${iso(1)}"] .hoy-cal-hab`).count()).toBe(0);
  expect(errores).toEqual([]);
});

// Desde v2.84.0 la solapa enseña la semana entera: cada día de cada hábito
// es una casilla, y un día pasado se marca tocando la suya.
test("en Hábitos, la casilla de un día pasado deja apuntar lo que se hizo", async ({ page }) => {
  await cargaHabitos(page);
  await page.locator(`[data-cal-day="${iso(-1)}"]`).click();
  await page.waitForTimeout(400);
  const correr = page.locator(".hsem-habito", { hasText: "Correr" });
  await expect(correr).toBeVisible();
  await correr.locator(`[data-dia="${iso(-1)}"]`).click();
  await page.waitForTimeout(400);
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem("antrack-habits"))[1].log);
  expect(Object.keys(log)).toContain(iso(-1));
  await expect(page.locator(`[data-cal-day="${iso(-1)}"]`)).toHaveClass(/hoy-cal-day--completo/);

  await expect(page.locator(".hsem-habito", { hasText: "Correr" }).locator(`[data-dia="${iso(-1)}"]`)).toHaveClass(/hsem-c--hecho/);

  // Un día que aún no ha llegado no tiene casilla que tocar.
  expect(await page.locator(`.hsem-habito [data-dia="${iso(1)}"]`).count()).toBe(0);

  // Tocar hoy deja de elegir día; la semana sigue con su «Añadir».
  await page.locator(`[data-cal-day="${iso(0)}"]`).click();
  await page.waitForTimeout(400);
  await expect(page.locator(`[data-cal-day="${iso(0)}"]`)).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".hsem-anadir")).toBeVisible();
});

test("con más de 4 hábitos la barrita pasa a ser continua", async ({ page }) => {
  await page.goto("/");
  await page.evaluate((ayer) => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-onboarded", "1"); localStorage.setItem("antrack-novedades", "2026-12-notas");
    localStorage.setItem("antrack_lang", "es");
    localStorage.setItem("antrack-mode", "simple");
    const hs = Array.from({ length: 9 }, (_, i) => ({ id: "h" + i, name: "Hábito " + i, schedule: "daily", everyNDays: null, createdAt: new Date(Date.now() - 10 * 864e5).toISOString(), archived: false, log: i < 3 ? { [ayer]: 1 } : {} }));
    localStorage.setItem("antrack-habits", JSON.stringify(hs));
  }, iso(-1));
  await page.goto("/");
  await page.waitForSelector("#hoy-cal-strip .hoy-cal-day", { timeout: 15000 });
  await page.locator("[data-hoy-tab='habits']").click();
  await page.waitForTimeout(400);
  const dia = page.locator(`[data-cal-day="${iso(-1)}"]`);
  // 3 de 9 → una sola barra al 33 %.
  await expect(dia.locator(".hoy-cal-hab")).toHaveAttribute("data-tocan", "9");
  await expect(dia.locator(".hoy-cal-hab-seg--continua")).toHaveAttribute("style", "--p:33%");
});
