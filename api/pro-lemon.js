// POST /api/pro-lemon: el aviso (webhook) de Lemon Squeezy al cobrar o
// devolver AnTrack Pro. Comprueba la firma y marca la cuenta en
// pro/{uid} de Firestore, que la app escucha (src/js/pro/pro.js).
//
// Variables de entorno en Vercel (ver docs/PRO.md):
//   LEMON_WEBHOOK_SECRET      el secreto del webhook en Lemon Squeezy
//   LEMON_VARIANT_ID          opcional: solo vale ese producto
//   FIREBASE_SERVICE_ACCOUNT  el JSON de la clave de la cuenta de servicio
//
// Respuestas: 401 con la firma mal (Lemon no reintenta); 500 si falla
// Firestore (Lemon reintenta, así que no se pierde la compra); 200 en lo
// demás, también con avisos que no tocan nada.

import { firmaValida, leerAviso } from "./_lemon.js";
import { escribirPro } from "./_firestore.js";

/** @param {Request} request */
export async function POST(request) {
  const secreto = process.env.LEMON_WEBHOOK_SECRET;
  const clave = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!secreto || !clave) {
    console.error("pro-lemon: faltan LEMON_WEBHOOK_SECRET o FIREBASE_SERVICE_ACCOUNT");
    return new Response("Sin configurar", { status: 500 });
  }

  const cuerpo = await request.text();
  if (!firmaValida(cuerpo, request.headers.get("x-signature"), secreto)) {
    return new Response("Firma no válida", { status: 401 });
  }

  let aviso;
  try { aviso = JSON.parse(cuerpo); } catch (e) { return new Response("JSON no válido", { status: 400 }); }

  const cambio = leerAviso(aviso, { variante: process.env.LEMON_VARIANT_ID });
  if (!cambio) return new Response("Nada que hacer", { status: 200 });

  try {
    await escribirPro(cambio, clave);
  } catch (e) {
    console.error("pro-lemon: no se pudo escribir pro/" + cambio.uid, e);
    return new Response("Error al guardar", { status: 500 });
  }
  return new Response("OK", { status: 200 });
}
