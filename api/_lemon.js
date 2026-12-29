// Lo que hay que entender de un aviso (webhook) de Lemon Squeezy: si la
// firma es buena y a qué cuenta le da (o le quita) Pro. Sin red ni
// Firestore, para poder probarlo (api/__tests__/lemon.test.js). El guion
// bajo del nombre hace que Vercel no lo publique como una ruta.

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Lemon Squeezy firma el cuerpo tal cual llega con HMAC-SHA256 y el
 * secreto del webhook, en hexadecimal, en la cabecera X-Signature.
 *
 * @param {string} cuerpo   el cuerpo sin tocar (antes de JSON.parse)
 * @param {string|null} firma  la cabecera X-Signature
 * @param {string} secreto
 */
export function firmaValida(cuerpo, firma, secreto) {
  if (!firma || !secreto || typeof cuerpo !== "string") return false;
  const esperada = Buffer.from(createHmac("sha256", secreto).update(cuerpo, "utf8").digest("hex"), "utf8");
  const recibida = Buffer.from(String(firma).trim().toLowerCase(), "utf8");
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

// Los uid de Firebase de Google y de correo son alfanuméricos; esto basta
// para que no se pueda colar otra ruta de Firestore.
const UID_VALIDO = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Qué cambia con este aviso. Null si no hay que hacer nada: otro evento,
 * sin uid (la compra no salió de la app) u otro producto.
 *
 * - order_created pagado  → { activo: true }
 * - order_refunded        → { activo: false }
 *
 * @param {any} aviso      el cuerpo ya parseado
 * @param {{ variante?: string }} [opts]  si se da, solo vale ese producto
 * @returns {{ uid: string, activo: boolean, pedido: string, prueba: boolean } | null}
 */
export function leerAviso(aviso, opts) {
  const evento = aviso && aviso.meta && aviso.meta.event_name;
  if (evento !== "order_created" && evento !== "order_refunded") return null;

  const uid = aviso.meta.custom_data && aviso.meta.custom_data.uid;
  if (typeof uid !== "string" || !UID_VALIDO.test(uid)) return null;

  const datos = aviso.data && aviso.data.attributes;
  if (!datos) return null;

  const variante = opts && opts.variante;
  if (variante) {
    const item = datos.first_order_item;
    if (!item || String(item.variant_id) !== String(variante)) return null;
  }

  const activo = evento === "order_created" && datos.status === "paid" && datos.refunded !== true;
  // Un pedido creado sin pagar todavía (p. ej. pendiente) no cambia nada.
  if (evento === "order_created" && !activo) return null;

  return {
    uid,
    activo,
    pedido: String(aviso.data.id || ""),
    prueba: datos.test_mode === true || aviso.meta.test_mode === true,
  };
}
