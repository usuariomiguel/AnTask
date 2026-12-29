import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// pro.js lee la copia local al cargarse: cada prueba lo importa de nuevo.
async function cargar() {
  vi.resetModules();
  return import("../pro.js");
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Pro sin publicar", () => {
  it("no bloquea nada, tenga o no Pro la cuenta", async () => {
    const pro = await cargar();
    expect(pro.proPublicado()).toBe(false);
    expect(pro.bloqueado("acentos")).toBe(false);
    expect(pro.bloqueado("actividad")).toBe(false);
  });
});

describe("Pro publicado", () => {
  it("con VITE_PRO=1, bloquea lo de Pro a quien no lo tiene", async () => {
    vi.stubEnv("VITE_PRO", "1");
    const pro = await cargar();
    expect(pro.proPublicado()).toBe(true);
    for (const f of pro.FUNCIONES_PRO) expect(pro.bloqueado(f)).toBe(true);
    expect(pro.bloqueado("tareas")).toBe(false);
  });

  it("en desarrollo, también con la clave de prueba", async () => {
    localStorage.setItem("antrack-pro-prueba", "1");
    const pro = await cargar();
    expect(pro.proPublicado()).toBe(true);
  });

  it("desbloquea al llegar Pro para la cuenta, y avisa", async () => {
    vi.stubEnv("VITE_PRO", "1");
    const pro = await cargar();
    const aviso = vi.fn();
    pro.onCambioPro(aviso);
    pro.setEstadoPro("u1", "a@b.c", true);
    expect(pro.tienePro()).toBe(true);
    expect(pro.bloqueado("plantillas")).toBe(false);
    expect(aviso).toHaveBeenCalledTimes(1);
    // El mismo estado otra vez no vuelve a avisar.
    pro.setEstadoPro("u1", "a@b.c", true);
    expect(aviso).toHaveBeenCalledTimes(1);
  });
});

describe("La copia local", () => {
  it("guarda el estado de la cuenta y lo recupera al volver a cargar", async () => {
    let pro = await cargar();
    pro.setEstadoPro("u1", "a@b.c", true);
    expect(JSON.parse(localStorage.getItem("antrack-pro"))).toEqual({ uid: "u1", esPro: true });
    pro = await cargar();
    expect(pro.tienePro()).toBe(true);
    expect(pro.cuentaPro().uid).toBe("u1");
  });

  it("al iniciar sesión con la misma cuenta mantiene Pro hasta que llega el documento", async () => {
    let pro = await cargar();
    pro.setEstadoPro("u1", null, true);
    pro = await cargar();
    pro.setEstadoPro("u1", "a@b.c");
    expect(pro.tienePro()).toBe(true);
  });

  it("con otra cuenta no hereda el Pro de la anterior", async () => {
    let pro = await cargar();
    pro.setEstadoPro("u1", null, true);
    pro = await cargar();
    pro.setEstadoPro("u2", "otra@b.c");
    expect(pro.tienePro()).toBe(false);
  });

  it("al cerrar sesión se borra", async () => {
    const pro = await cargar();
    pro.setEstadoPro("u1", "a@b.c", true);
    pro.setEstadoPro(null, null, false);
    expect(pro.tienePro()).toBe(false);
    expect(localStorage.getItem("antrack-pro")).toBeNull();
  });

  it("una copia rota cuenta como sin Pro", async () => {
    localStorage.setItem("antrack-pro", "{roto");
    const pro = await cargar();
    expect(pro.tienePro()).toBe(false);
  });
});

describe("El enlace de pago", () => {
  it("sin enlace configurado o sin sesión no hay enlace", async () => {
    const pro = await cargar();
    pro.setEstadoPro("u1", "a@b.c", false);
    expect(pro.urlCompra()).toBeNull();
    vi.stubEnv("VITE_PRO_CHECKOUT_URL", "https://antrack.lemonsqueezy.com/buy/abc");
    pro.setEstadoPro(null, null, false);
    expect(pro.urlCompra()).toBeNull();
  });

  it("lleva el uid y el email de la cuenta", async () => {
    vi.stubEnv("VITE_PRO_CHECKOUT_URL", "https://antrack.lemonsqueezy.com/buy/abc");
    const pro = await cargar();
    pro.setEstadoPro("u1", "a@b.c", false);
    const url = new URL(pro.urlCompra());
    expect(url.origin + url.pathname).toBe("https://antrack.lemonsqueezy.com/buy/abc");
    expect(url.searchParams.get("checkout[custom][uid]")).toBe("u1");
    expect(url.searchParams.get("checkout[email]")).toBe("a@b.c");
  });
});
