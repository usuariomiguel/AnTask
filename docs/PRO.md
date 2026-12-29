# AnTrack Pro (pago único)

Plan acordado el 15-dic-2026. Programado el 29-dic-2026 y publicado **apagado**: mientras no se encienda, la app sigue entera gratis.

## Qué es

- **Precio:** 5 € una sola vez, para siempre.
- **Cuenta:** va ligado a la cuenta, así que para comprar hay que iniciar sesión. Vale en todos los dispositivos, en la web y en el iPhone.
- **Gratis:** tareas, notas, hábitos, Hoy, Inbox y la sincronización.
- **Pro:**
  - **Colores de acento:** gratis solo el oliva. Pro desbloquea arcilla, marea, miel, terracota y vino. Sin Pro se ve el oliva, pero el color elegido se queda guardado y vuelve al tener Pro.
  - **Vista Actividad:** el historial y el calendario de lo hecho. Más adelante, estadísticas.
  - **Plantillas de lista:** gratis se siguen pudiendo crear listas vacías.
  - **Voz:** el botón de micrófono para dictar tareas. Confirmado el 29-dic. **Todavía no existe en la app**: cuando se haga, nace dentro de Pro.
  - **Estilos nuevos futuros,** como el «Relicario» (`docs/disenos/relicario/`).

## Qué hay hecho

| Qué | Dónde |
|---|---|
| Quién tiene Pro y qué se bloquea; el interruptor | `src/js/pro/pro.js` |
| La hoja «AnTrack Pro · 5 €» y la fila de Ajustes › Cuenta | `src/js/pro/hoja-pro.js`, `src/css/pro.css` |
| Candados: colores, Actividad y plantillas | `ui/theme.js`, `sections-and-profile.js`, `script.js`, `ui/project-templates.js` |
| Escuchar `pro/{uid}` al iniciar sesión | `src/js/firebase-sync.js` (`_oirPro`) |
| El aviso de pago de Lemon Squeezy → `pro/{uid}` | `api/pro-lemon.js`, `api/_lemon.js`, `api/_firestore.js` |
| Pruebas | `src/js/pro/__tests__/`, `api/__tests__/`, `e2e/pro.spec.js` |

**Cómo funciona una compra:**
1. Sin sesión, la hoja de Pro pide iniciarla.
2. Con sesión, «Conseguir Pro · 5 €» abre el pago de Lemon Squeezy en otra pestaña, con el uid de la cuenta (`checkout[custom][uid]`) y el email ya puesto.
3. Lemon Squeezy avisa a `/api/pro-lemon`. La función comprueba la firma y escribe `pro/{uid}` con `activo: true`. Si luego se devuelve el dinero, lo pone a `false`.
4. La app escucha ese documento: al volver de la pestaña del pago, Pro ya está activo, sin recargar.

**El interruptor:**
- `VITE_PRO=1` en el build lo enciende. Sin ella no se bloquea nada y la app no lee `pro/{uid}`, así que no da errores aunque falten las reglas.
- **En la app de iPhone sigue apagado siempre**, hasta que esté la compra integrada de Apple. Dentro de una app de la App Store no se puede vender con un pago de fuera (norma 3.1.1).
- **Para probarlo en tu ordenador** (`npm run dev`): en la consola del navegador, `localStorage.setItem("antrack-pro-prueba", "1")` y recarga. Solo funciona en desarrollo.

## Lo que te toca, en orden

### 1. Lemon Squeezy
1. Abre la cuenta y crea la tienda. Revisan la tienda antes de dejarla cobrar, y puede tardar unos días; mientras, todo se prueba en su **modo de pruebas** (Test mode).
2. Crea el producto «AnTrack Pro»: **pago único** (no suscripción), 5 €.
3. **El enlace de pago:** en el producto, «Share» → copia el enlace (`https://TU-TIENDA.lemonsqueezy.com/buy/…`).
4. **El webhook:** Settings › Webhooks › «+».
   - **URL:** `https://TU-DOMINIO/api/pro-lemon`, con el dominio donde está la app en Vercel.
   - **Eventos:** `order_created` y `order_refunded`.
   - **Signing secret:** invéntate una cadena larga y guárdala, que va a Vercel en el paso 3.
5. Opcional: el **ID de la variante** del producto, para que el webhook ignore cualquier otro producto de la tienda.

### 2. Firebase
1. **La clave del servidor:** Configuración del proyecto › Cuentas de servicio › «Generar nueva clave privada». Descarga un JSON. Es secreto: no lo subas al repo.
2. **Las reglas de Firestore** (Firestore › Reglas): añade este bloque dentro de `match /databases/{database}/documents { … }`, junto a lo que ya tengas de `users`:

   ```
   match /pro/{uid} {
     allow read: if request.auth != null && request.auth.uid == uid;
     allow write: if false;
   }
   ```

   Así cada cuenta solo puede leer su propio Pro y nadie puede dárselo desde la app. El servidor sí puede escribirlo, porque con la clave de servicio las reglas no se aplican.

### 3. Vercel (Settings › Environment Variables)

| Variable | Valor | Entornos |
|---|---|---|
| `LEMON_WEBHOOK_SECRET` | el signing secret del paso 1.4 | Production y Preview |
| `FIREBASE_SERVICE_ACCOUNT` | el JSON entero del paso 2.1, pegado tal cual | Production y Preview |
| `LEMON_VARIANT_ID` | el ID de la variante (opcional) | Production y Preview |
| `VITE_PRO_CHECKOUT_URL` | el enlace de pago del paso 1.3 | Production y Preview |
| `VITE_PRO` | `1` | **solo Preview** al principio |

Con `VITE_PRO=1` solo en Preview, las versiones de prueba de Vercel cobran (en modo de pruebas) y la de verdad sigue gratis. Así se prueba todo de punta a punta sin que lo vea nadie.

### 4. Probar en modo de pruebas
En una versión de Preview:
1. Inicia sesión.
2. Toca un color con candado › «Conseguir Pro».
3. Paga con la tarjeta de pruebas de Lemon Squeezy (`4242 4242 4242 4242`).
4. Al volver, los colores, la Actividad y las plantillas tienen que estar abiertos.

Si no se abren:
- en Lemon Squeezy › Webhooks está la respuesta de cada aviso;
- en Vercel › Logs, el error de `/api/pro-lemon`.

### 5. Encenderlo
Cuando Lemon Squeezy apruebe la tienda:
1. Pon el producto en modo real y cambia el enlace de pago si es otro.
2. Añade `VITE_PRO=1` también en **Production** y vuelve a desplegar.

### 6. Hacienda
Cobrar de forma habitual en España suele exigir el alta de autónomo. Consúltalo con un gestor antes del paso 5.

## iPhone

La primera versión de la App Store sale **gratis y sin Pro** (decidido el 29-dic). La compra integrada de Apple llega en una actualización, con el mismo Pro de la cuenta. Para ella hace falta:
- la cuenta de Apple Developer;
- el acuerdo de apps de pago en App Store Connect, con banco e impuestos;
- un producto «no consumible» de 5 €.

Apple se queda un 15 %. Quien compre en la web lo tendrá también en el iPhone al iniciar sesión.
