// Escribe pro/{uid} en Firestore desde el servidor, con la API REST y la
// clave de una cuenta de servicio (sin firebase-admin: una dependencia
// grande para un solo documento). Con el token de una cuenta de servicio
// las reglas de Firestore no se aplican; por eso las reglas pueden prohibir
// a la app escribir pro/{uid} y aquí sí se puede.
//
// FIREBASE_SERVICE_ACCOUNT: el JSON entero de la clave (Firebase › Ajustes
// del proyecto › Cuentas de servicio › Generar nueva clave privada), pegado
// tal cual en las variables de entorno de Vercel.

import { createSign } from "node:crypto";

function base64url(texto) {
  return Buffer.from(texto).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

/** Token de acceso de Google para la cuenta de servicio (dura una hora). */
async function tokenDeAcceso(cuenta) {
  const ahora = Math.floor(Date.now() / 1000);
  const cabecera = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const carga = base64url(JSON.stringify({
    iss: cuenta.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: ahora,
    exp: ahora + 3600,
  }));
  const firma = createSign("RSA-SHA256").update(cabecera + "." + carga).sign(cuenta.private_key, "base64")
    .replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: cabecera + "." + carga + "." + firma,
    }),
  });
  if (!res.ok) throw new Error("Token de Google: " + res.status + " " + (await res.text()));
  const datos = await res.json();
  return datos.access_token;
}

/**
 * Pone pro/{uid} = { activo, pedido, prueba, actualizado }. Sin email ni
 * nombre: lo de quién compró ya lo guarda Lemon Squeezy.
 *
 * @param {{ uid: string, activo: boolean, pedido: string, prueba: boolean }} cambio
 * @param {string} claveJson  FIREBASE_SERVICE_ACCOUNT
 */
export async function escribirPro(cambio, claveJson) {
  const cuenta = JSON.parse(claveJson);
  const token = await tokenDeAcceso(cuenta);
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(cuenta.project_id) +
    "/databases/(default)/documents/pro/" + encodeURIComponent(cambio.uid);
  const res = await fetch(url, {
    method: "PATCH",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        activo: { booleanValue: cambio.activo },
        pedido: { stringValue: cambio.pedido },
        prueba: { booleanValue: cambio.prueba },
        actualizado: { timestampValue: new Date().toISOString() },
      },
    }),
  });
  if (!res.ok) throw new Error("Firestore: " + res.status + " " + (await res.text()));
}
