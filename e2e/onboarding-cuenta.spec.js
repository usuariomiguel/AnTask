// @ts-check
import { test, expect } from "@playwright/test";

/**
 * El tutorial de bienvenida acaba con un paso opcional para iniciar
 * sesión (ver STEPS en src/js/ui/onboarding.js). Como semilla-bienvenida,
 * no marca `antrack-onboarded` para que el tutorial salga.
 */

async function perfilNuevo(page) {
  await page.goto("/?app");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("antrack_consent", "essential");
  });
  await page.goto("/?app");
  await page.waitForSelector(".onb-skip", { state: "visible", timeout: 15_000 });
}

for (const [nombre, viewport] of [["PC", { width: 1280, height: 800 }], ["móvil", { width: 390, height: 844 }]]) {
  test.describe(nombre, () => {
    test.use({ viewport });

    test("«Saltar» lleva al paso de la cuenta, y «Ahora no» cierra sin iniciar sesión", async ({ page }) => {
      await perfilNuevo(page);
      await page.locator(".onb-skip").click();
      await expect(page.locator(".onb-title")).toHaveText("Guarda tus tareas");
      await expect(page.locator("[data-login='google']")).toBeVisible();
      await expect(page.locator("[data-login='password']")).toBeVisible();

      await page.locator(".onb-next").click();
      await expect(page.locator(".modal-box-onb")).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem("antrack-onboarded"))).toBe("1");
    });

    test("«Email y contraseña» cierra el tutorial y abre el formulario", async ({ page }) => {
      await perfilNuevo(page);
      await page.locator(".onb-skip").click();
      await page.locator("[data-login='password']").click();
      await expect(page.locator(".modal-input[type='password']")).toBeVisible({ timeout: 15_000 });
      await expect(page.locator(".onb-title")).toHaveCount(0);
    });
  });
}
