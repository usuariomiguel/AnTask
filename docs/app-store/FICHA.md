# La ficha de la App Store

Los textos y respuestas para crear AnTrack en App Store Connect, listos para copiar. Cada campo lleva su límite de Apple.

## Datos de la app

| Campo | Valor |
|---|---|
| Plataforma | iOS (solo iPhone) |
| Bundle ID | `com.antasks.antrack` |
| SKU | `antrack-ios` (lo que quieras: solo lo ves tú) |
| Idioma principal | Español (España) |
| Categoría principal | Productividad |
| Categoría secundaria | Estilo de vida (opcional) |
| Precio | Gratis |
| Edad | 4+ (en el cuestionario, «No» a todo) |
| Cifrado | Ya respondido en `Info.plist` (`ITSAppUsesNonExemptEncryption` = NO): solo usa HTTPS |
| Derechos de contenido | No contiene contenido de terceros |

Las URL que pide (sustituye `TU-DOMINIO` por el de la web publicada, `antasks.com` si es ahí donde está):

- **Política de privacidad:** `https://TU-DOMINIO/privacidad` (y en inglés `https://TU-DOMINIO/en/privacy`)
- **Soporte:** `https://TU-DOMINIO/`. Tiene que llevar a algún sitio con un contacto: vale el correo de `PRIVACY.md`.

## Capturas

Las hace `npm run ios:capturas` con la app abierta (`npm run dev`) y salen en `docs/app-store/capturas/es` y `docs/app-store/capturas/en`. No se suben a git porque se rehacen en unos segundos.

Son de iPhone de 6,9" (1320 × 2868), el único tamaño obligatorio: App Store Connect saca de ahí los demás. Se suben en este orden:

1. Hoy
2. Una lista
3. La captura rápida, entendiendo «cada mes p1 #casa»
4. Notas
5. Hábitos, en oscuro

---

## Español

**Nombre** (30 máx.). Si «AnTrack» a secas está cogido, usa la versión larga:

```
AnTrack: tareas y hábitos
```

**Subtítulo** (30 máx.):

```
Tareas, hábitos y notas
```

**Texto promocional** (170 máx.; se puede cambiar sin mandar a revisión):

```
Apunta una tarea como la dirías: «llamar a mamá mañana», «pagar el alquiler cada mes». AnTrack entiende la fecha y la repetición, y te enseña solo lo de hoy.
```

**Descripción** (4000 máx.):

```
AnTrack es una lista de tareas tranquila: apuntas rápido, ves lo de hoy y sigues con tu día.

ESCRIBE COMO HABLAS
Escribe «revisar el informe mañana» o «regar las plantas cada 3 días» y AnTrack pone la fecha y la repetición por ti. Con «p1» la marcas como importante y con «#casa» va directa a esa lista.

HOY, SIN RUIDO
La vista Hoy junta lo que vence hoy y lo que se te pasó, con un saludo y la semana a la vista. Lo vencido se pasa a hoy de un toque.

LISTAS A TU MANERA
Inbox para lo que llega sin pensar, y tus propias listas con su color: trabajo, casa, un viaje. Subtareas, tareas que se repiten y prioridad.

HÁBITOS
Beber agua, leer, salir a caminar. Marca cada día, varias veces al día si hace falta, y mira tu semana y tu racha.

NOTAS
Lo que no es tarea, pero no quieres olvidar: ideas, la lista de la compra, la clave del wifi. Puedes unirlas a una lista.

TUS DATOS
- Funciona sin cuenta: todo se guarda en tu iPhone.
- Si quieres tenerlo también en el ordenador, inicia sesión con Apple, Google o tu email y se sincroniza solo.
- Exporta una copia cuando quieras y borra tu cuenta desde la propia app.
- Sin anuncios y sin rastreo.

Modo claro y oscuro, en español y en inglés.
```

**Palabras clave** (100 bytes máx., separadas por comas, sin espacios de más y sin repetir las del nombre):

```
lista,pendientes,to do,agenda,organizador,productividad,planificador,rutina,checklist,gtd,inbox
```

---

## English

**Name** (30 max.):

```
AnTrack: Tasks & Habits
```

**Subtitle** (30 max.):

```
Tasks, habits and notes
```

**Promotional text** (170 max.):

```
Jot a task the way you'd say it: "call mum tomorrow", "pay the rent every month". AnTrack gets the date and the repeat, and shows you just what's on today.
```

**Description** (4000 max.):

```
AnTrack is a calm to-do list: jot things down fast, see what's on today and get on with your day.

WRITE THE WAY YOU TALK
Type "review the report tomorrow" or "water the plants every 3 days" and AnTrack sets the date and the repeat for you. Add "p1" to mark it important and "#home" to send it straight to that list.

TODAY, WITHOUT THE NOISE
The Today view brings together what's due today and what slipped, with a greeting and your week at a glance. Move overdue tasks to today in one tap.

LISTS YOUR WAY
An Inbox for whatever comes up, and your own lists with their own colour: work, home, a trip. Subtasks, repeating tasks and priority.

HABITS
Drink water, read, go for a walk. Tick each day, several times a day if you need to, and see your week and your streak.

NOTES
What isn't a task, but you don't want to forget: ideas, the shopping list, the wifi password. You can attach them to a list.

YOUR DATA
- Works without an account: everything stays on your iPhone.
- Want it on your computer too? Sign in with Apple, Google or your email and it syncs on its own.
- Export a copy whenever you like, and delete your account from inside the app.
- No ads, no tracking.

Light and dark mode, in English and Spanish.
```

**Keywords** (100 bytes max.):

```
todo,to-do,list,planner,organizer,productivity,checklist,routine,gtd,inbox,daily,agenda,simple
```

---

## Privacidad (la «etiqueta» de App Store Connect)

En la app de iPhone no hay analítica (`src/js/analytics.js` no carga en la app nativa), y sin cuenta no sale nada del iPhone. Con cuenta, se guarda en Firebase lo justo para sincronizar.

**¿Recopilas datos?** Sí. Marca estos tres tipos, y en cada uno responde lo mismo:

| Tipo de dato | Para qué | ¿Vinculado a la persona? | ¿Rastreo? |
|---|---|---|---|
| Información de contacto › Correo electrónico | Funcionalidad de la app | Sí | No |
| Contenido del usuario › Otro contenido del usuario (tareas, notas, hábitos) | Funcionalidad de la app | Sí | No |
| Identificadores › ID de usuario (el de la cuenta de Firebase) | Funcionalidad de la app | Sí | No |

Si entras con Apple o Google y la app guarda tu nombre, añade también *Información de contacto › Nombre*, con las mismas respuestas.

Nada más: ni ubicación, ni datos de uso, ni diagnósticos, ni publicidad.

## Notas para el revisor

Apple prueba la app a mano y necesita poder entrar. Antes de mandarla, crea en la app una cuenta de prueba con **email y contraseña**, solo para esto, con unas tareas dentro. En «Información para la revisión de la app» pon ese email y esa contraseña, y este texto:

```
AnTrack works without an account: everything is stored on the device.
To test sync, open Settings (profile tab) › Account › "Email and password" and use the demo account above. Sign in with Apple and Google are also available there.
Account deletion: Settings › Account › Delete account.
The app has no in-app purchases in this version.
```
