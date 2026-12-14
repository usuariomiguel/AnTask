import { describe, it, expect } from "vitest";
import { camposDesconocidos, conDesconocidos, EXTRA_MAX_CLAVES, EXTRA_MAX_BYTES } from "../conservar.js";

const CONOCIDAS = new Set(["id", "text"]);

describe("camposDesconocidos", () => {
  it("copia lo que no se conoce y deja fuera lo conocido", () => {
    expect(camposDesconocidos({ id: "a", text: "t", hora: "10:00", duracion: 30 }, CONOCIDAS))
      .toEqual({ hora: "10:00", duracion: 30 });
  });

  it("deja fuera los campos retirados", () => {
    expect(camposDesconocidos({ id: "a", labels: ["x"], hora: "9" }, CONOCIDAS, new Set(["labels"])))
      .toEqual({ hora: "9" });
  });

  it("nunca copia __proto__, constructor ni prototype, ni toca el prototipo", () => {
    const entrada = JSON.parse('{"__proto__": {"contaminado": true}, "constructor": 1, "prototype": 2, "ok": 3}');
    const extra = camposDesconocidos(entrada, CONOCIDAS);
    expect(extra).toEqual({ ok: 3 });
    expect(Object.getPrototypeOf(extra)).toBe(Object.prototype);
    expect(/** @type {any} */ ({}).contaminado).toBeUndefined();
  });

  it("no copia lo que empieza por «_» (reservado para lo que vive solo en memoria)", () => {
    expect(camposDesconocidos({ _abierta: true, hora: "9" }, CONOCIDAS)).toEqual({ hora: "9" });
  });

  it("solo lo que cabe en JSON", () => {
    const extra = camposDesconocidos({ f: () => 1, u: undefined, b: 10n, s: Symbol("x"), n: null, arr: [1, { a: 2 }] }, CONOCIDAS);
    expect(extra).toEqual({ n: null, arr: [1, { a: 2 }] });
  });

  it("copia de verdad: no comparte nada con la entrada", () => {
    const entrada = { detalle: { lista: [1, 2] } };
    const extra = camposDesconocidos(entrada, CONOCIDAS);
    /** @type {any} */ (extra.detalle).lista.push(3);
    expect(entrada.detalle.lista).toEqual([1, 2]);
  });

  it("descarta un campo demasiado grande, no el resto", () => {
    const extra = camposDesconocidos({ enorme: "x".repeat(EXTRA_MAX_BYTES + 1), hora: "9" }, CONOCIDAS);
    expect(extra).toEqual({ hora: "9" });
  });

  it("como mucho EXTRA_MAX_CLAVES campos", () => {
    const entrada = {};
    for (let i = 0; i < EXTRA_MAX_CLAVES + 10; i++) entrada["c" + i] = i;
    expect(Object.keys(camposDesconocidos(entrada, CONOCIDAS))).toHaveLength(EXTRA_MAX_CLAVES);
  });

  it("con algo que no es un objeto, nada", () => {
    expect(camposDesconocidos(null, CONOCIDAS)).toEqual({});
    expect(camposDesconocidos("texto", CONOCIDAS)).toEqual({});
    expect(camposDesconocidos([1, 2], CONOCIDAS)).toEqual({});
  });
});

describe("conDesconocidos", () => {
  it("lo conocido manda: un desconocido nunca pisa lo limpio", () => {
    const r = conDesconocidos({ id: "sucio", text: 42, hora: "9" }, { id: "limpio", text: "" }, CONOCIDAS);
    expect(r).toEqual({ hora: "9", id: "limpio", text: "" });
  });
});
