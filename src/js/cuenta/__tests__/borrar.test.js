import { describe, it, expect, vi } from "vitest";
import { borrarCuenta, olvidarCuentaLocal, conPlazo } from "../borrar.js";

// Unos pasos falsos que apuntan en qué orden se llaman.
function pasos(cambios) {
  const orden = [];
  const ok = (nombre) => vi.fn(async () => { orden.push(nombre); });
  const p = Object.assign({
    clave: "",
    esReciente: vi.fn(async () => { orden.push("esReciente"); return true; }),
    reautenticarConClave: ok("clave"),
    puedeVentanaGoogle: false,
    reautenticarConGoogle: ok("google"),
    comprobarConexion: ok("conexion"),
    pararSync: vi.fn(() => { orden.push("pararSync"); }),
    borrarDatos: ok("datos"),
    borrarUsuario: ok("usuario"),
  }, cambios);
  return { p, orden };
}
const falla = (code) => vi.fn(async () => { throw Object.assign(new Error(code), { code }); });

describe("borrarCuenta", () => {
  it("con sesión reciente: conexión, parar, datos y cuenta, en ese orden", async () => {
    const { p, orden } = pasos();
    await borrarCuenta(p);
    expect(orden).toEqual(["esReciente", "conexion", "pararSync", "datos", "usuario"]);
  });

  it("con contraseña, vuelve a entrar con ella y no mira si la sesión es reciente", async () => {
    const { p, orden } = pasos({ clave: "secreta" });
    await borrarCuenta(p);
    expect(p.reautenticarConClave).toHaveBeenCalledWith("secreta");
    expect(orden[0]).toBe("clave");
    expect(p.esReciente).not.toHaveBeenCalled();
  });

  it("contraseña mala: el error de Firebase sale tal cual y no se toca nada", async () => {
    const { p } = pasos({ clave: "mala", reautenticarConClave: falla("auth/invalid-credential") });
    await expect(borrarCuenta(p)).rejects.toMatchObject({ code: "auth/invalid-credential" });
    expect(p.pararSync).not.toHaveBeenCalled();
    expect(p.borrarDatos).not.toHaveBeenCalled();
    expect(p.borrarUsuario).not.toHaveBeenCalled();
  });

  it("sesión vieja con Google en el navegador: abre otra ventana de Google", async () => {
    const { p, orden } = pasos({ esReciente: vi.fn(async () => false), puedeVentanaGoogle: true });
    await borrarCuenta(p);
    expect(orden[0]).toBe("google");
    expect(p.borrarUsuario).toHaveBeenCalled();
  });

  it("sesión vieja sin forma de volver a entrar aquí: para antes de borrar nada", async () => {
    const { p } = pasos({ esReciente: vi.fn(async () => false), puedeVentanaGoogle: false });
    await expect(borrarCuenta(p)).rejects.toMatchObject({ code: "antrack/requiere-login-reciente" });
    expect(p.reautenticarConGoogle).not.toHaveBeenCalled();
    expect(p.pararSync).not.toHaveBeenCalled();
    expect(p.borrarDatos).not.toHaveBeenCalled();
  });

  it("ventana de Google cerrada: no se toca nada", async () => {
    const { p } = pasos({ esReciente: vi.fn(async () => false), puedeVentanaGoogle: true, reautenticarConGoogle: falla("auth/popup-closed-by-user") });
    await expect(borrarCuenta(p)).rejects.toMatchObject({ code: "auth/popup-closed-by-user" });
    expect(p.borrarDatos).not.toHaveBeenCalled();
  });

  it("sin conexión: no para la sincronización ni borra", async () => {
    const { p } = pasos({ comprobarConexion: falla("unavailable") });
    await expect(borrarCuenta(p)).rejects.toMatchObject({ code: "antrack/sin-conexion" });
    expect(p.pararSync).not.toHaveBeenCalled();
    expect(p.borrarDatos).not.toHaveBeenCalled();
  });

  it("la sincronización se para antes de borrar los datos", async () => {
    const { p, orden } = pasos();
    await borrarCuenta(p);
    expect(orden.indexOf("pararSync")).toBeLessThan(orden.indexOf("datos"));
  });

  it("si el servidor no confirma el borrado de datos, no intenta borrar la cuenta", async () => {
    const { p } = pasos({ borrarDatos: falla("antrack/plazo") });
    const e = await borrarCuenta(p).catch((x) => x);
    expect(e.code).toBe("antrack/datos-sin-confirmar");
    expect(e.causa.code).toBe("antrack/plazo");
    expect(p.borrarUsuario).not.toHaveBeenCalled();
  });

  it("datos borrados pero la cuenta no: «a medias», con la causa", async () => {
    const { p } = pasos({ borrarUsuario: falla("auth/requires-recent-login") });
    const e = await borrarCuenta(p).catch((x) => x);
    expect(e.code).toBe("antrack/a-medias");
    expect(e.causa.code).toBe("auth/requires-recent-login");
    expect(p.borrarDatos).toHaveBeenCalled();
  });
});

describe("conPlazo", () => {
  it("deja pasar lo que llega a tiempo", async () => {
    await expect(conPlazo(Promise.resolve(7), 50)).resolves.toBe(7);
  });
  it("corta lo que no llega", async () => {
    await expect(conPlazo(new Promise(() => {}), 10)).rejects.toMatchObject({ code: "antrack/plazo" });
  });
});

describe("olvidarCuentaLocal", () => {
  function almacen(claves) {
    const m = new Map(Object.entries(claves));
    return {
      get length() { return m.size; },
      key: (i) => [...m.keys()][i] ?? null,
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      removeItem: (k) => { m.delete(k); },
      setItem: (k, v) => { m.set(k, v); },
      _m: m,
    };
  }
  const UID = "aB3dE5gH7jK9mN1pQ3sT5vX7zZ2";

  it("quita todas las claves de esa cuenta, también las del nombre antiguo", () => {
    const s = almacen({
      ["anso-projects-" + UID]: "[]", ["anso-sections-" + UID]: "[]", ["anso-meta-" + UID]: "{}",
      ["antrack-habits-" + UID]: "[]", ["antrack-activity-" + UID]: "[]",
      ["antrack-lastseen-" + UID]: "2026-12-14", ["antask-habits-" + UID]: "[]",
    });
    const quitadas = olvidarCuentaLocal(s, UID);
    expect(quitadas).toHaveLength(7);
    expect(s.length).toBe(0);
  });

  it("no toca el espacio sin cuenta ni otras cuentas", () => {
    const s = almacen({ "anso-projects": "[]", "antrack-notas": "[]", "anso-projects-otraCuenta123": "[]", ["anso-projects-" + UID]: "[]" });
    olvidarCuentaLocal(s, UID);
    expect([...s._m.keys()].sort()).toEqual(["anso-projects", "anso-projects-otraCuenta123", "antrack-notas"]);
  });

  it("sin uid no borra nada", () => {
    const s = almacen({ "anso-projects-": "[]" });
    expect(olvidarCuentaLocal(s, "")).toEqual([]);
    expect(s.length).toBe(1);
  });
});
