import { describe, it, expect, vi } from "vitest";
import { appleDisponible, esCancelacionApple, revocarCodigoApple, iconoApple } from "../apple.js";

describe("appleDisponible", () => {
  it("en la app de iPhone, siempre", () => {
    expect(appleDisponible({ nativo: true, plataforma: "ios" })).toBe(true);
  });
  it("en otra app nativa, no", () => {
    expect(appleDisponible({ nativo: true, plataforma: "android", web: "1" })).toBe(false);
  });
  it("en la web, solo con VITE_LOGIN_APPLE=1", () => {
    expect(appleDisponible({ nativo: false, plataforma: "web" })).toBe(false);
    expect(appleDisponible({ nativo: false, plataforma: "web", web: "0" })).toBe(false);
    expect(appleDisponible({ nativo: false, plataforma: "web", web: "1" })).toBe(true);
  });
  it("sin decirle dónde, mira dónde corre (aquí, la web sin la variable)", () => {
    expect(appleDisponible()).toBe(false);
  });
});

describe("esCancelacionApple", () => {
  it("reconoce la hoja cerrada del sistema", () => {
    const e = new Error("The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1001.)");
    expect(esCancelacionApple(e)).toBe(true);
  });
  it("y los mensajes de «cancelado»", () => {
    expect(esCancelacionApple({ message: "The user canceled the sign-in flow." })).toBe(true);
  });
  it("no confunde otros errores", () => {
    expect(esCancelacionApple(new Error("AuthorizationError error 1000"))).toBe(false);
    expect(esCancelacionApple({ code: "auth/network-request-failed", message: "network" })).toBe(false);
    expect(esCancelacionApple(null)).toBe(false);
  });
});

describe("revocarCodigoApple", () => {
  it("pide a Firebase que retire el permiso con el código", async () => {
    const pedir = vi.fn(async () => ({ ok: true, status: 200 }));
    await revocarCodigoApple(pedir, "clave api", "id-token", "codigo-apple");
    const [url, opciones] = pedir.mock.calls[0];
    expect(url).toBe("https://identitytoolkit.googleapis.com/v2/accounts:revokeToken?key=clave%20api");
    expect(opciones.method).toBe("POST");
    expect(JSON.parse(opciones.body)).toEqual({ providerId: "apple.com", tokenType: 3, token: "codigo-apple", idToken: "id-token" });
  });
  it("si Firebase dice que no, falla", async () => {
    const pedir = vi.fn(async () => ({ ok: false, status: 400 }));
    await expect(revocarCodigoApple(pedir, "k", "t", "c")).rejects.toMatchObject({ code: "antrack/revocar-apple" });
  });
});

describe("iconoApple", () => {
  it("es un SVG relleno con el color del texto, sin trazo", () => {
    const d = document.createElement("div");
    d.innerHTML = iconoApple();
    const svg = d.querySelector("svg");
    expect(svg.classList.contains("lucide")).toBe(true);
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelector("path").getAttribute("fill")).toBe("currentColor");
  });
});
