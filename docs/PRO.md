# AnTrack Pro (pago único)

Plan acordado el 15-dic-2026. Todavía no hay nada programado.

## Qué es

- **Precio:** 5 € una sola vez, para siempre.
- **Cuenta:** va ligado a la cuenta, así que para comprar hay que iniciar sesión. Vale en todos los dispositivos, en la web y en el iPhone.
- **Gratis:** tareas, notas, hábitos, Hoy, Inbox y la sincronización.
- **Pro:**
  - **Colores de acento:** gratis solo el oliva. Pro desbloquea arcilla, marea, miel, terracota y vino.
  - **Vista Actividad:** el historial y el calendario de lo hecho. Más adelante, estadísticas.
  - **Plantillas de lista:** gratis se siguen pudiendo crear listas vacías.
  - **Estilos nuevos futuros,** como el «Relicario» (`docs/disenos/relicario/`).
  - **Voz:** el botón de micrófono para dictar tareas. Recomendado en Pro, porque el dictado del teclado ya es la alternativa gratis. Falta confirmarlo.

## Cómo se monta

1. **En la app:**
   - el aviso «AnTrack Pro · 5 € para siempre»;
   - un apartado en Ajustes;
   - candados en lo de pago;
   - un interruptor para publicarlo desactivado hasta que el cobro funcione.
2. **Cobro en la web con Lemon Squeezy.** Es el vendedor legal: cobra y declara el IVA de la UE.
   - La compra abre el pago de Lemon Squeezy con el identificador de la cuenta de Firebase.
   - Lemon Squeezy avisa a una función de Vercel (`api/`), que comprueba la firma del aviso.
   - Esa función marca la cuenta como Pro en Firestore con `firebase-admin`, en un documento que la app solo puede leer.
3. **iPhone:** la compra integrada de Apple, con el mismo Pro. Apple se queda un 15 %. Necesita la cuenta de Apple Developer (ver `docs/APP-IOS.md`).

## Lo que te toca

- **Lemon Squeezy:**
  - Abre la cuenta y crea la tienda.
  - Crea el producto «AnTrack Pro» de 5 € en pago único.
  - Revisan la tienda antes de dejarla cobrar, y puede tardar unos días. Mientras tanto se prueba en su modo de pruebas.
  - Hacen falta la clave de la API y el secreto del webhook, que se guardan en las variables de entorno de Vercel.
- **Firebase:**
  - Una clave de servicio para Vercel.
  - Un cambio en las reglas de Firestore, para que el documento de Pro solo lo pueda leer su dueño y nadie lo pueda escribir desde la app.
- **Hacienda:** cobrar de forma habitual en España suele exigir el alta de autónomo. Conviene consultarlo con un gestor.

## Siguiente paso

Programar la parte de la app y del servidor, y publicarla desactivada. Así todo sigue gratis hasta que Lemon Squeezy esté listo.
