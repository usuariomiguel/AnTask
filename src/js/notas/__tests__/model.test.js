import { describe, it, expect } from "vitest";
import { sanitizeNota, sanitizeNotas, unirNotas, purgarLapidas, notasVisibles, firmaNotas, NOTA_MAX_CUERPO, LAPIDA_DIAS } from "../model.js";

const n = (id, updatedAt, extra) => Object.assign({ id, title: "T" + id, body: "", createdAt: "2026-12-01T10:00:00.000Z", updatedAt }, extra);

describe("sanitizeNota", () => {
  it("descarta lo que no tiene id", () => {
    expect(sanitizeNota(null)).toBe(null);
    expect(sanitizeNota({ title: "x" })).toBe(null);
    expect(sanitizeNota({ id: "" })).toBe(null);
  });

  it("rellena y valida los campos conocidos", () => {
    const s = sanitizeNota({ id: "a", title: 5, body: "hola", pinned: "sí", listId: "" });
    expect(s.title).toBe("");
    expect(s.body).toBe("hola");
    expect(s.pinned).toBe(false);
    expect(s.archived).toBe(false);
    expect(s.listId).toBe(null);
    expect(typeof s.createdAt).toBe("string");
    expect(s.updatedAt).toBe(s.createdAt);
    expect("deleted" in s).toBe(false);
  });

  it("recorta el cuerpo al tope", () => {
    expect(sanitizeNota({ id: "a", body: "x".repeat(NOTA_MAX_CUERPO + 50) }).body.length).toBe(NOTA_MAX_CUERPO);
  });

  it("conserva los campos que no conoce (compatibilidad hacia delante)", () => {
    expect(sanitizeNota({ id: "a", futuro: { x: 1 } }).futuro).toEqual({ x: 1 });
  });

  it("mantiene la lápida", () => {
    expect(sanitizeNota({ id: "a", deleted: true }).deleted).toBe(true);
  });
});

describe("unirNotas", () => {
  it("gana la versión más reciente de cada nota", () => {
    const local = [n("a", "2026-12-02T10:00:00.000Z", { body: "local" })];
    const nube = [n("a", "2026-12-02T11:00:00.000Z", { body: "nube" })];
    expect(unirNotas(local, nube)[0].body).toBe("nube");
    expect(unirNotas(nube, local)[0].body).toBe("nube");
  });

  it("no tira nunca una nota que solo tiene un lado", () => {
    const r = unirNotas([n("a", "2026-12-02T10:00:00.000Z")], [n("b", "2026-12-02T10:00:00.000Z")]);
    expect(r.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("un borrado más reciente gana a la nota", () => {
    const r = unirNotas([n("a", "2026-12-02T10:00:00.000Z")], [n("a", "2026-12-02T12:00:00.000Z", { deleted: true })]);
    expect(notasVisibles(r)).toEqual([]);
  });

  it("una edición posterior al borrado la recupera", () => {
    const r = unirNotas([n("a", "2026-12-02T13:00:00.000Z", { body: "editada" })], [n("a", "2026-12-02T12:00:00.000Z", { deleted: true })]);
    expect(notasVisibles(r)[0].body).toBe("editada");
  });

  it("a igualdad de fecha, gana el borrado", () => {
    const r = unirNotas([n("a", "2026-12-02T10:00:00.000Z")], [n("a", "2026-12-02T10:00:00.000Z", { deleted: true })]);
    expect(r[0].deleted).toBe(true);
  });

  it("es idempotente (unir con lo mismo no cambia la firma)", () => {
    const a = [n("a", "2026-12-02T10:00:00.000Z"), n("b", "2026-12-02T11:00:00.000Z")];
    expect(firmaNotas(unirNotas(a, a))).toBe(firmaNotas(a));
  });
});

describe("sanitizeNotas", () => {
  it("con ids repetidos se queda con la más reciente", () => {
    const r = sanitizeNotas([n("a", "2026-12-02T10:00:00.000Z", { body: "vieja" }), n("a", "2026-12-02T11:00:00.000Z", { body: "nueva" })]);
    expect(r).toHaveLength(1);
    expect(r[0].body).toBe("nueva");
  });

  it("no acepta lo que no es una lista", () => {
    expect(sanitizeNotas({})).toEqual([]);
  });
});

describe("purgarLapidas", () => {
  it("olvida las lápidas viejas y conserva las recientes y las notas vivas", () => {
    const ahora = Date.parse("2026-12-02T00:00:00.000Z");
    const vieja = new Date(ahora - (LAPIDA_DIAS + 1) * 864e5).toISOString();
    const r = purgarLapidas([
      n("viva", vieja),
      n("lapida-vieja", vieja, { deleted: true }),
      n("lapida-nueva", "2026-12-01T00:00:00.000Z", { deleted: true }),
    ], ahora);
    expect(r.map((x) => x.id)).toEqual(["viva", "lapida-nueva"]);
  });
});
