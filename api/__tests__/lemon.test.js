import { describe, it, expect, afterEach, vi } from "vitest";
import { createHmac, generateKeyPairSync, createVerify } from "node:crypto";
import { firmaValida, leerAviso } from "../_lemon.js";
import { escribirPro } from "../_firestore.js";
import { POST } from "../pro-lemon.js";

const SECRETO = "secreto-de-prueba";
const firmar = (cuerpo, secreto = SECRETO) => createHmac("sha256", secreto).update(cuerpo).digest("hex");

function pedido(over = {}) {
  return {
    meta: { event_name: "order_created", custom_data: { uid: "abcDEF123" }, ...over.meta },
    data: {
      id: "77",
      attributes: { status: "paid", refunded: false, test_mode: false, first_order_item: { variant_id: 555 }, ...over.attributes },
    },
  };
}

describe("firmaValida", () => {
  const cuerpo = JSON.stringify(pedido());

  it("acepta la firma de Lemon Squeezy", () => {
    expect(firmaValida(cuerpo, firmar(cuerpo), SECRETO)).toBe(true);
  });

  it("rechaza otra firma, otro secreto, un cuerpo cambiado o sin firma", () => {
    expect(firmaValida(cuerpo, "00" + firmar(cuerpo).slice(2), SECRETO)).toBe(false);
    expect(firmaValida(cuerpo, firmar(cuerpo, "otro"), SECRETO)).toBe(false);
    expect(firmaValida(cuerpo + " ", firmar(cuerpo), SECRETO)).toBe(false);
    expect(firmaValida(cuerpo, null, SECRETO)).toBe(false);
    expect(firmaValida(cuerpo, "corta", SECRETO)).toBe(false);
  });
});

describe("leerAviso", () => {
  it("un pedido pagado da Pro a la cuenta del uid", () => {
    expect(leerAviso(pedido())).toEqual({ uid: "abcDEF123", activo: true, pedido: "77", prueba: false });
  });

  it("una devolución lo quita", () => {
    const aviso = pedido({ meta: { event_name: "order_refunded" }, attributes: { status: "refunded", refunded: true } });
    expect(leerAviso(aviso)).toMatchObject({ uid: "abcDEF123", activo: false });
  });

  it("marca los pedidos del modo de pruebas", () => {
    expect(leerAviso(pedido({ attributes: { test_mode: true } })).prueba).toBe(true);
  });

  it("ignora otros eventos, pedidos sin pagar y compras sin uid", () => {
    expect(leerAviso(pedido({ meta: { event_name: "subscription_created" } }))).toBeNull();
    expect(leerAviso(pedido({ attributes: { status: "pending" } }))).toBeNull();
    expect(leerAviso(pedido({ meta: { custom_data: {} } }))).toBeNull();
    expect(leerAviso({})).toBeNull();
  });

  it("no deja colar otra ruta de Firestore en el uid", () => {
    expect(leerAviso(pedido({ meta: { custom_data: { uid: "../users/x" } } }))).toBeNull();
  });

  it("con LEMON_VARIANT_ID, solo vale ese producto", () => {
    expect(leerAviso(pedido(), { variante: "555" })).not.toBeNull();
    expect(leerAviso(pedido(), { variante: "999" })).toBeNull();
  });
});

describe("escribirPro", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pide un token firmado con la clave y escribe pro/{uid}", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const clave = JSON.stringify({
      project_id: "antask-prueba",
      client_email: "pro@antask-prueba.iam.gserviceaccount.com",
      private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    });
    const llamadas = [];
    vi.stubGlobal("fetch", vi.fn(async (url, init) => {
      llamadas.push({ url: String(url), init });
      if (String(url).startsWith("https://oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "tok" }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }));

    await escribirPro({ uid: "abcDEF123", activo: true, pedido: "77", prueba: false }, clave);

    // El JWT va firmado con la clave privada de la cuenta de servicio.
    const jwt = new URLSearchParams(String(llamadas[0].init.body)).get("assertion");
    const [cab, carga, firma] = jwt.split(".");
    const ok = createVerify("RSA-SHA256").update(cab + "." + carga)
      .verify(publicKey, Buffer.from(firma.replace(/-/g, "+").replace(/_/g, "/"), "base64"));
    expect(ok).toBe(true);
    expect(JSON.parse(Buffer.from(carga, "base64").toString()).iss).toBe("pro@antask-prueba.iam.gserviceaccount.com");

    expect(llamadas[1].url).toBe("https://firestore.googleapis.com/v1/projects/antask-prueba/databases/(default)/documents/pro/abcDEF123");
    expect(llamadas[1].init.method).toBe("PATCH");
    expect(llamadas[1].init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(llamadas[1].init.body).fields.activo).toEqual({ booleanValue: true });
  });
});

describe("POST /api/pro-lemon", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  const peticion = (cuerpo, firma) => new Request("https://antrack.app/api/pro-lemon", {
    method: "POST", body: cuerpo, headers: firma ? { "X-Signature": firma } : {},
  });

  it("sin configurar responde 500", async () => {
    vi.stubEnv("LEMON_WEBHOOK_SECRET", "");
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "");
    const r = await POST(peticion("{}", "x"));
    expect(r.status).toBe(500);
  });

  it("con la firma mal responde 401 sin tocar Firestore", async () => {
    vi.stubEnv("LEMON_WEBHOOK_SECRET", SECRETO);
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "{}");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const r = await POST(peticion(JSON.stringify(pedido()), "mala"));
    expect(r.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("un aviso que no toca nada responde 200 sin tocar Firestore", async () => {
    vi.stubEnv("LEMON_WEBHOOK_SECRET", SECRETO);
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "{}");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const cuerpo = JSON.stringify(pedido({ meta: { event_name: "subscription_created" } }));
    const r = await POST(peticion(cuerpo, firmar(cuerpo)));
    expect(r.status).toBe(200);
    expect(fetch).not.toHaveBeenCalled();
  });
});
