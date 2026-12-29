# La app de iPhone (Capacitor)

La misma web de AnTrack, empaquetada como app nativa de iOS con [Capacitor](https://capacitorjs.com/). Este documento dice qué hay hecho, qué te toca a ti y qué viene después.

## Estado (29-dic-2026)

**Hecho:**
- **Capacitor 8 y el proyecto de iOS** (`ios/`), con Swift Package Manager, sin CocoaPods.
- **Login de Google nativo**, con el archivo de Firebase para iOS (v2.76.1).
- **«Iniciar sesión con Apple»**, junto a Google y sin quitarlo:
  - en Ajustes › Cuenta, en el menú de perfil del móvil y en el último paso del tutorial;
  - al borrar una cuenta de Apple se retira también el permiso, como pide Apple.
- **Icono y pantalla de arranque**, en claro y en oscuro (`npm run ios:iconos`).
- **Solo iPhone y en vertical:** el iPad queda fuera de esta primera versión.
- **La respuesta sobre cifrado** ya va en `Info.plist`, y App Store Connect no la pregunta en cada subida.
- **En la app:**
  - no se registra el service worker;
  - no hay analítica;
  - no sale «Enlace por email»;
  - Pro está apagado.
- **Dos flujos de GitHub Actions:**
  - uno compila la app en un Mac de GitHub sin firmar;
  - otro la firma y la sube a TestFlight. Este necesita la cuenta de Apple y todavía no se ha probado.
- **La ficha de la App Store**, con los textos en español e inglés, las capturas y las respuestas de privacidad, en [`docs/app-store/FICHA.md`](app-store/FICHA.md).

**Falta:** la cuenta de Apple Developer (a 29-dic, todavía sin pedir) y los pasos de abajo que dependen de ella. Las notificaciones con la app cerrada llegan en una actualización.

## El identificador

`com.antasks.antrack` (en `capacitor.config.json`). Se puede cambiar hasta que crees la ficha en App Store Connect; después, ya no.

El **nombre** de la app en la tienda («AnTrack») también tiene que estar libre allí: se comprueba al crear la ficha. Si está cogido, en la ficha hay una versión larga.

## Qué es cada cosa

| Archivo | Para qué |
|---|---|
| `capacitor.config.json` | Identificador, nombre y configuración de Capacitor y del plugin de login (Google y Apple). Solo entra el SDK de Google, no el de Facebook. |
| `ios/` | El proyecto de Xcode. Se versiona entero, salvo `ios/App/App/public`, que es una copia de `dist/` y se rehace en cada sincronización. |
| `ios/App/App/App.entitlements` | Pide la capacidad «Sign in with Apple». |
| `src/js/nativo.js` | `esNativo()`: lo que cambia dentro de la app respecto a la web. |
| `src/js/cuenta/apple.js` | Dónde sale el botón de Apple y cómo se retira su permiso al borrar la cuenta. |
| `scripts/ios-google.mjs` | Configura el login de Google a partir de `GoogleService-Info.plist`. Se ejecuta solo tras cada `cap sync`. |
| `scripts/ios-iconos.mjs` | Dibuja el icono y la pantalla de arranque desde `src/img/logo-hormiga.svg` (`npm run ios:iconos`). |
| `scripts/ios-capturas.mjs` | Hace las capturas de la ficha con datos de ejemplo (`npm run ios:capturas`, con `npm run dev` abierto). |
| `.github/workflows/ios.yml` | Compila para el simulador en un Mac de GitHub. |
| `.github/workflows/testflight.yml` | Firma y sube a TestFlight. Solo se lanza a mano. |

## Lo que te toca ahora

### 1. Pedir la cuenta de Apple Developer

En developer.apple.com › **Account**. Cuesta 99 $ al año y puede tardar uno o dos días en activarse. Hace falta para todo lo de abajo.

Cuando esté, apunta el **Team ID**: Account › **Membership details**. Son 10 letras y números.

### 2. Registrar la app en Apple

En developer.apple.com › **Certificates, Identifiers & Profiles** › **Identifiers** › **+** › **App IDs** › **App**:

1. **Description:** AnTrack.
2. **Bundle ID:** *Explicit*, `com.antasks.antrack`.
3. En **Capabilities**, marca **Sign In with Apple**.

### 3. Activar Apple en Firebase

1. **Una clave para Apple.** En Apple Developer › **Keys** › **+**:
   - nombre «AnTrack Apple», marca **Sign in with Apple** y en **Configure** elige el App ID del paso 2;
   - descarga el `.p8`, que solo se descarga una vez, y apunta el **Key ID**.
2. **El proveedor.** En la consola de Firebase, en el proyecto **antask-7a86f**: **Authentication** › **Método de acceso** › **Añadir proveedor** › **Apple** › **Habilitar**.
3. **Retirar el permiso al borrar.** En el apartado del flujo de código de OAuth pon:
   - el Team ID;
   - el Key ID;
   - el contenido del `.p8`.

   Sin esto, borrar una cuenta de Apple funciona igual, pero el permiso no se retira.
4. **El Services ID**, solo si algún día quieres el botón de Apple también en la web. Eso es:
   - un Services ID en Apple;
   - la variable `VITE_LOGIN_APPLE=1` en Vercel.

   Para el iPhone no hace falta.

### 4. Crear la app en App Store Connect

En appstoreconnect.apple.com › **Apps** › **+** › **Nueva app**:
- plataforma iOS;
- el nombre;
- idioma principal Español (España);
- el bundle ID del paso 2;
- un SKU cualquiera, como `antrack-ios`.

El resto de la ficha está en [`docs/app-store/FICHA.md`](app-store/FICHA.md).

### 5. La clave de la API y los secretos de GitHub

En App Store Connect › **Usuarios y acceso** › **Integraciones** › **App Store Connect API** › **Claves de equipo** › **+**, con el rol **Admin**: es el que deja a Xcode crear los certificados solo. Descarga el `.p8` (otra vez, solo se puede una vez).

En GitHub › el repositorio › **Settings** › **Secrets and variables** › **Actions** › **New repository secret**, crea estos cuatro:

| Secreto | Qué poner |
|---|---|
| `APPLE_TEAM_ID` | El Team ID del paso 1 |
| `ASC_KEY_ID` | El ID de la clave, en la fila de la clave |
| `ASC_ISSUER_ID` | El Issuer ID, encima de la lista de claves |
| `ASC_KEY_P8` | El contenido entero del `.p8`, abierto con el Bloc de notas |

Los `.p8` son secretos: no los subas al repositorio.

### 6. Subir a TestFlight

GitHub › **Actions** › **TestFlight** › **Run workflow**.

- **Versión:** la de `package.json`, salvo que escribas otra al lanzarlo.
- **Número de compilación:** el de la ejecución, que siempre sube.

Unos minutos después aparece en App Store Connect › **TestFlight**. Desde ahí la instalas en tu iPhone con la app TestFlight.

El flujo no se ha podido probar sin la cuenta. Si la primera vez falla, el error de `xcodebuild` dice qué falta. Lo más normal:
- el App ID sin «Sign In with Apple»;
- la app sin crear en App Store Connect;
- la clave sin rol Admin.

### 7. Mandar a revisión

Con la versión de TestFlight probada:
- en la ficha, elige esa compilación;
- rellena lo de [`FICHA.md`](app-store/FICHA.md), con la cuenta de prueba para el revisor;
- pulsa **Enviar para revisión**.

## El día a día

- **Después de cambiar la web:** `npm run ios:sync`, que compila la web y la copia al proyecto de iOS.
- **Si cambia el logo:** `npm run ios:iconos`.
- **Con un Mac:** `npx cap open ios` abre Xcode, y desde ahí se prueba en el simulador o en un iPhone.
- **En Windows** no se puede compilar para iOS: usa los flujos de GitHub Actions.

## En qué se diferencia de la web

| Qué | Por qué |
|---|---|
| Sin service worker | La app ya trae sus archivos, y una caché vieja seguiría sirviendo versiones antiguas tras actualizar desde la tienda. |
| Login de Google por el SDK nativo | Google no deja iniciar sesión dentro de una vista web. El plugin entrega las credenciales y con ellas se entra en el Firebase web, que es el que usa la sincronización. |
| «Continuar con Apple» | Apple lo exige (norma 4.8) en una app que deja entrar con Google. Va por la hoja nativa del sistema, con el mismo truco que Google. En la web no sale salvo con `VITE_LOGIN_APPLE=1`. |
| Sin «Enlace por email» | El enlace del correo abriría el navegador, no la app. Correo y contraseña sí funcionan. |
| Sin analítica | No hay servidor al que enviar desde la app, y simplifica la etiqueta de privacidad. |
| Sin Pro | Apple no deja cobrar dentro de la app por fuera de su sistema (norma 3.1.1). |
| Borrar la cuenta | Con Google o Apple confirma con el SDK nativo, no con una ventana. Con Apple, además, retira el permiso. |
| Solo iPhone, en vertical | La versión de móvil está pensada así. El iPad llegaría en otra versión, con sus capturas. |

## Decidido el 29-dic-2026

- **La primera versión sale gratis y sin Pro.** En la app nativa Pro está siempre apagado (`proPublicado()` en `src/js/pro/pro.js`), aunque en la web se encienda. La compra integrada de Apple llega en una actualización (ver `docs/PRO.md`).
- **El login de Google se queda en el iPhone.** «Iniciar sesión con Apple» va como un botón más, no en lugar del de Google: quien entra con Google en la web sigue entrando igual en la app, con sus mismos datos.
  - Ojo: entrar con Apple crea otra cuenta distinta, como pasa hoy con Google y con el correo.
  - Si el email de Apple es el mismo que el de una cuenta que ya existe, Firebase no deja crear la segunda. La app avisa de que entres con Google o con email y contraseña.

## Lo que viene, en orden

1. **Notificaciones locales**, con `@capacitor/local-notifications`: avisos con la app cerrada, sin servidor.
2. **Pro en el iPhone**, con la compra integrada de Apple (ver `docs/PRO.md`).
3. **iPad**, si hace falta: quitar la restricción a iPhone y hacer sus capturas.
