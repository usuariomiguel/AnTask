# La app de iPhone (Capacitor)

La misma web de AnTrack, empaquetada como app nativa de iOS con [Capacitor](https://capacitorjs.com/). Este documento dice qué hay hecho, qué te toca a ti y qué viene después.

## Estado (14-dic-2026)

**Hecho:**
- **Capacitor 8 y el proyecto de iOS** (`ios/`), con Swift Package Manager, sin CocoaPods.
- **Login de Google nativo**, preparado. Falta el archivo de Firebase (paso 1).
- **En la app:**
  - no se registra el service worker;
  - no hay analítica de Vercel;
  - no sale «Enlace por email».
- **Un flujo de GitHub Actions** que compila la app en un Mac de GitHub, sin firmar.

**Falta:** la cuenta de Apple Developer (a 29-dic, todavía sin pedir), «Iniciar sesión con Apple», iconos y pantalla de arranque, notificaciones, firma y TestFlight. El archivo de Firebase para iOS ya está (v2.76.1).

## El identificador

`com.antasks.antrack` (en `capacitor.config.json`). Se puede cambiar hasta que crees la ficha en App Store Connect; después, ya no.

El **nombre** de la app en la tienda («AnTrack») también tiene que estar libre allí: se comprueba al crear la ficha.

## Qué es cada cosa

| Archivo | Para qué |
|---|---|
| `capacitor.config.json` | Identificador, nombre y configuración de Capacitor y del plugin de login. Solo entra el SDK de Google, no el de Facebook. |
| `ios/` | El proyecto de Xcode. Se versiona entero, salvo `ios/App/App/public`, que es una copia de `dist/` y se rehace en cada sincronización. |
| `src/js/nativo.js` | `esNativo()`: lo que cambia dentro de la app respecto a la web. |
| `scripts/ios-google.mjs` | Configura el login de Google a partir de `GoogleService-Info.plist`. Se ejecuta solo tras cada `cap sync`. |
| `.github/workflows/ios.yml` | Compila para el simulador en un Mac de GitHub. |

## Lo que te toca ahora

### 1. Registrar la app de iOS en Firebase

Es gratis y no necesita cuenta de Apple.

1. Ve a la consola de Firebase, al proyecto **antask-7a86f**, y abre ⚙ **Configuración del proyecto** › **Tus apps** › **Añadir app** › **iOS**.
2. Rellena **ID del paquete:** `com.antasks.antrack`. El **apodo** puede ser «AnTrack iOS». Deja vacío el ID de App Store.
3. Descarga **`GoogleService-Info.plist`** y ponlo en `ios/App/App/`.
4. Los pasos del asistente de «añadir el SDK» y «código de inicialización» sáltatelos: ya están hechos.
5. Ejecuta `npm run ios:sync`. El script lo añade al proyecto de Xcode y registra el esquema de URL de Google.
6. Súbelo con lo demás. No es secreto: lleva lo mismo que la configuración web que ya está en el código.

### 2. Comprobar que compila

GitHub › **Actions** › **iOS** › **Run workflow**. También corre solo cuando cambia algo de `ios/` o de las dependencias.

### 3. La cuenta de Apple Developer

Cuesta 99 $ al año. Hace falta para «Iniciar sesión con Apple», TestFlight y publicar. Puede tardar uno o dos días en activarse.

## El día a día

- **Después de cambiar la web:** `npm run ios:sync`, que compila la web y la copia al proyecto de iOS.
- **Con un Mac:** `npx cap open ios` abre Xcode, y desde ahí se prueba en el simulador o en un iPhone.
- **En Windows** no se puede compilar para iOS: usa el flujo de GitHub Actions.

## En qué se diferencia de la web

| Qué | Por qué |
|---|---|
| Sin service worker | La app ya trae sus archivos, y una caché vieja seguiría sirviendo versiones antiguas tras actualizar desde la tienda. |
| Login de Google por el SDK nativo | Google no deja iniciar sesión dentro de una vista web. El plugin entrega las credenciales y con ellas se entra en el Firebase web, que es el que usa la sincronización. |
| Sin «Enlace por email» | El enlace del correo abriría el navegador, no la app. Correo y contraseña sí funcionan. |
| Sin analítica de Vercel | No hay servidor al que enviar desde la app, y simplifica la etiqueta de privacidad. |
| Borrar la cuenta con Google | Confirma con el SDK nativo, no con la ventana de Google. |

## Decidido el 29-dic-2026

- **La primera versión sale gratis y sin Pro.** En la app nativa Pro está siempre apagado (`proPublicado()` en `src/js/pro/pro.js`), aunque en la web se encienda. La compra integrada de Apple llega en una actualización (ver `docs/PRO.md`).
- **El login de Google se queda en el iPhone.** «Iniciar sesión con Apple» va como un botón más, no en lugar del de Google: quien entra con Google en la web sigue entrando igual en la app, con sus mismos datos.
  - Ojo: entrar con Apple crea otra cuenta distinta, como pasa hoy con Google y con el correo. Si Apple comparte el mismo email que una cuenta de Google, Firebase avisa de que ese email ya existe y conviene ofrecer entrar con Google y enlazar las dos.

## Lo que viene, en orden

1. **Iniciar sesión con Apple** (necesita la cuenta). Apple lo exige porque la app deja entrar con Google, y va junto al botón de Google, sin quitarlo. Incluye:
   - el Services ID y la clave en Apple;
   - activar el proveedor Apple en Firebase;
   - el botón en la app;
   - revocar el token de Apple al borrar la cuenta, que Apple también lo exige.
2. **Iconos y pantalla de arranque**, generados desde el logo con `@capacitor/assets`.
3. **Notificaciones locales**, con `@capacitor/local-notifications`: avisos con la app cerrada, sin servidor.
4. **Firma y TestFlight** desde GitHub Actions, con una clave de la API de App Store Connect guardada como secreto.
5. **La ficha de la App Store:**
   - capturas;
   - la etiqueta de privacidad (correo, contenido para sincronizar);
   - una cuenta de prueba para el revisor.
