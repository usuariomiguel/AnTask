// Filas planas («Limpio», el único estilo desde dic-2026) en el móvil. Al
// deslizar una fila, el contenido que se mueve tapa las acciones que
// descubre (fondo opaco).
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
    const masDias = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const T = (id, text, due) => ({ id, text, comment: "", done: false, priority: null, dueDate: due || hoy, recurDays: null, reminderAt: null, timeLogged: 0, log: {}, subtasks: [] });
    localStorage.setItem("anso-projects", JSON.stringify([{ id: "__inbox__", name: "Inbox", createdAt: "2026-01-01T00:00:00.000Z", sectionId: null, archived: false, icon: "", color: "", tasks: [T("a", "Llamar al proveedor"), T("b", "Pedir facturas", masDias(3))] }]));
  }, modo);
  await page.goto("/");
  await page.waitForSelector(".today-item", { timeout: 15000 });
  await page.waitForTimeout(600);
}
const estiloAplicado = (page) => page.evaluate(() => document.getElementById("task-list").dataset.rowStyle);
// Fondo de lo que se mueve con la fila a medio deslizar (la clase la pone
// initSwipeGesture al fijar el gesto en horizontal).
const fondoDeslizando = (page) => page.evaluate(() => {
  const fila = document.querySelector(".today-item");
  fila.classList.add("task-swipe-activo");
  return getComputedStyle(fila.querySelector(".task-swipe-content")).backgroundColor;
});

test("las filas van planas en móvil", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await carga(page, "full");
  expect(await estiloAplicado(page)).toBe("limpio");
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".today-item")).backgroundColor)).toBe("rgba(0, 0, 0, 0)");

  // Y al deslizar, lo que se mueve no deja ver las acciones de debajo: su
  // fondo tiene que ser OPACO. Con el translúcido del lienzo se sumaba al
  // del contenedor y en oscuro se veía la caja de cada fila.
  const fondo = await fondoDeslizando(page);
  expect(fondo).not.toBe("rgba(0, 0, 0, 0)");
  expect(fondo).not.toMatch(/^rgba\(/);   // rgba = lleva alfa; tiene que ser rgb()
  expect(errores).toEqual([]);
});

test("en oscuro las filas de «Limpio» no enseñan su caja", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await carga(page, "full");
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await page.waitForTimeout(300);
  const fondo = await fondoDeslizando(page);
  expect(fondo).not.toMatch(/^rgba\(/);   // en oscuro era translúcido y se veía la caja
});

test("en «Limpio» el móvil se ve como el PC: sin cápsula, botones planos y fechas en texto", async ({ page }) => {
  await carga(page, "full");
  await page.locator("#bnav-inbox-btn").tap();   // la cápsula de filtros vive en la vista de lista
  await page.waitForTimeout(600);
  const fondo = (sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? getComputedStyle(el).backgroundColor : "(no existe)"; }, sel);
  // Las pestañas van sin fondo, dentro de la caja de la lista (v2.60.0).
  expect(await fondo("#filter-segments")).toBe("rgba(0, 0, 0, 0)");
  // Buscar y tema son piezas con relieve, como las flechas del calendario
  // (v2.63.0): fondo de papel y sombra, sin borde.
  const sombra = (sel) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).boxShadow, sel);
  for (const b of ["#mobile-search-btn", "#theme-toggle-btn"]) {
    expect(await fondo(b)).not.toBe("rgba(0, 0, 0, 0)");
    expect(await sombra(b)).toContain("inset");
  }
  // Fecha futura en texto; la vencida conserva su color, que ES el dato.
  expect(await fondo(".task-item:last-of-type .due-badge")).toBe("rgba(0, 0, 0, 0)");
});

test("en «Limpio», Hoy también va plano: conmutador y campo de añadir", async ({ page }) => {
  await carga(page, "full");
  const fondo = (sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? getComputedStyle(el).backgroundColor : "(no existe)"; }, sel);
  // Pestañas y calendario sin fondo propio (v2.44.9 y v2.60.0).
  expect(await fondo(".hoy-tabs")).toBe("rgba(0, 0, 0, 0)");
  expect(await fondo(".hoy-cal-strip")).toBe("rgba(0, 0, 0, 0)");
  // Tareas | Hábitos (dic-2026): pastillas sobre el kraft; la sin elegir es
  // una pieza de papel con relieve, como los botones redondos.
  expect(await fondo(".hoy-tab:not(.hoy-tab--active)")).not.toBe("rgba(0, 0, 0, 0)");
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".hoy-tab:not(.hoy-tab--active)")).boxShadow)).toContain("inset");
  expect(await fondo(".hoy-quickadd")).toBe("rgba(0, 0, 0, 0)");
});

test("al deslizar, la fila recorta lo que se mueve y al soltar vuelve a su sitio", async ({ page, context }) => {
  for (const estilo of ["limpio"]) {
    await carga(page, "full");
    const fila = page.locator(".today-item").first();
    const box = await fila.boundingBox();
    const y = box.y + box.height / 2;
    const cdp = await context.newCDPSession(page);
    const toque = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    // A la izquierda (eliminar) sin llegar al umbral de 80px.
    await toque("touchStart", box.x + 300);
    for (let i = 1; i <= 6; i++) await toque("touchMove", box.x + 300 - i * 10);
    await page.waitForTimeout(50);
    const durante = await fila.evaluate((el) => ({
      clase: el.classList.contains("task-swipe-activo"),
      recorte: getComputedStyle(el).overflow,
      fondo: getComputedStyle(el.querySelector(".task-swipe-content")).backgroundColor,
    }));
    expect(durante.clase, estilo).toBe(true);
    expect(durante.recorte, estilo).toBe("hidden");
    expect(durante.fondo, estilo).not.toMatch(/^rgba\(/);
    await toque("touchEnd", 0);
    await page.waitForTimeout(500);
    const despues = await fila.evaluate((el) => ({
      clase: el.classList.contains("task-swipe-activo"),
      fondo: getComputedStyle(el.querySelector(".task-swipe-content")).backgroundColor,
    }));
    expect(despues.clase, estilo).toBe(false);
    expect(despues.fondo, estilo).toBe("rgba(0, 0, 0, 0)");
    await cdp.detach();
  }
  expect(await page.locator(".today-item").count()).toBe(1); // no se borró nada (la otra vence en 3 días)
});
