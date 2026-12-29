// @ts-check
import { test, expect } from "@playwright/test";

// AnTrack Pro (src/js/pro/). Sin publicar, la app sigue entera gratis; con
// la clave de prueba de desarrollo (antrack-pro-prueba) se comporta como
// con VITE_PRO=1 en producción.

/** Carga limpia con el color marea guardado y, si se pide, Pro publicado. */
async function cargar(page, { publicado = false, conPro = false } = {}) {
  await page.goto("/");
  await page.evaluate(({ publicado, conPro }) => {
    localStorage.clear();
    localStorage.setItem("antrack-onboarded", "1");
    localStorage.setItem("antrack_consent", "essential");
    localStorage.setItem("antrack-accent", "marea");
    if (publicado) localStorage.setItem("antrack-pro-prueba", "1");
    if (conPro) localStorage.setItem("antrack-pro", JSON.stringify({ uid: "u1", esPro: true }));
  }, { publicado, conPro });
  await page.goto("/");
  await page.waitForSelector(".project-item-activity", { state: "visible", timeout: 15_000 });
}

const acento = (page) => page.evaluate(() => document.documentElement.dataset.accent || "oliva");

test("sin publicar, todo es gratis: color, Actividad y sin candados", async ({ page }) => {
  await cargar(page);
  expect(await acento(page)).toBe("marea");
  await expect(page.locator(".pro-candado")).toHaveCount(0);
  await page.click(".project-item-activity");
  await expect(page.locator("#task-list.task-list--actividad")).toHaveCount(1);
  await expect(page.locator(".modal-box-pro")).toHaveCount(0);
});

test("publicado y sin Pro: oliva, candados y la hoja de Pro", async ({ page }) => {
  await cargar(page, { publicado: true });
  // Se pinta el oliva, pero el color elegido sigue guardado.
  expect(await acento(page)).toBe("oliva");
  expect(await page.evaluate(() => localStorage.getItem("antrack-accent"))).toBe("marea");

  await page.click(".project-item-activity");
  await expect(page.locator(".modal-box-pro")).toBeVisible();
  await expect(page.locator(".pro-fila--motivo")).toHaveAttribute("data-funcion", "actividad");
  await expect(page.locator("#task-list.task-list--actividad")).toHaveCount(0);
});

test("publicado y con Pro: vuelve el color y se abre la Actividad", async ({ page }) => {
  await cargar(page, { publicado: true, conPro: true });
  expect(await acento(page)).toBe("marea");
  await expect(page.locator(".project-item-activity .pro-candado")).toHaveCount(0);
  await page.click(".project-item-activity");
  await expect(page.locator("#task-list.task-list--actividad")).toHaveCount(1);
});
