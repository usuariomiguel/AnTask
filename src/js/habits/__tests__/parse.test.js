import { describe, it, expect } from "vitest";
import { parseHabito } from "../parse.js";

describe("parseHabito", () => {
  it("sin frecuencia: el nombre tal cual", () => {
    expect(parseHabito("  Leer   20 minutos ")).toEqual({ name: "Leer 20 minutos", everyNDays: null, rangos: [] });
  });
  it("cada día y sinónimos", () => {
    for (const s of ["Leer cada día", "Leer cada dia", "Leer todos los días", "Leer a diario", "Read every day", "Read daily"]) {
      const r = parseHabito(s);
      expect(r.everyNDays).toBe(1);
      expect(r.name).toMatch(/^(Leer|Read)$/);
    }
  });
  it("cada N días, con número o con palabra", () => {
    expect(parseHabito("Regar cada 3 días").everyNDays).toBe(3);
    expect(parseHabito("Regar cada tres dias").everyNDays).toBe(3);
    expect(parseHabito("Water every 2 days").everyNDays).toBe(2);
    expect(parseHabito("Regar cada 3 días").name).toBe("Regar");
  });
  it("cada semana y un día sí y otro no", () => {
    expect(parseHabito("Limpiar el baño cada semana").everyNDays).toBe(7);
    expect(parseHabito("Correr un día sí y otro no").everyNDays).toBe(2);
    expect(parseHabito("Run every other day").everyNDays).toBe(2);
  });
  it("devuelve dónde está lo reconocido, para resaltarlo", () => {
    const s = "Regar cada 3 días ya";
    const r = parseHabito(s);
    expect(s.slice(r.rangos[0].inicio, r.rangos[0].fin)).toBe("cada 3 días");
    expect(r.name).toBe("Regar ya");
  });
});
