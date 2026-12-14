# Guía: de la maqueta a la app

La maqueta «La hormiga» (esta carpeta) enseña cómo debería verse y comportarse AnTrack. Esta guía explica cómo llevarla a la app (`src/`) por fases, sin romper la sincronización ni lo que ya funciona. Cada fase se puede subir sola.

---

## 0. Qué hay en esta carpeta

| Archivo | Para qué |
|---|---|
| `resumen.html` | Todas las pantallas de un vistazo, en claro y oscuro. Empieza por aquí. |
| `index.html` | PC (1440 × 900) y tableta (≤ 1100 px). |
| `movil.html` | Móvil (390 × 844). Se navega con clics desde `movil.html#hoy`. |
| `progreso.html` | La senda de progreso, con todos sus casos. |
| `LEEME.md` | Qué es cada pantalla y por qué se decidió así, por fechas. |
| `*.png` | Capturas de cada pantalla, con su `-oscuro`. |

Cada pantalla se abre con su `#hash` (`movil.html#detalle`, `index.html#ajustes-calendarios`). Además:
- `?oscuro` pasa la pantalla a modo oscuro;
- `?acento=marea` cambia el acento (sirven `arcilla`, `terracota`, `miel`, `marea` y `vino`);
- se pueden juntar: `index.html?acento=vino&oscuro#hoy`.

**La maqueta no es código para copiar.** Está hecha con JavaScript de usar y tirar, datos inventados y estilos con nombres propios (`--hoja`, `--t1`, `--o500`…). Lo que se lleva a la app son:
- **los valores:** colores, medidas, radios y tiempos de animación;
- **las estructuras:** qué va dentro de qué y en qué orden;
- **el comportamiento:** qué pasa al pulsar.

Las clases no se copian. La excepción son las ilustraciones, que sí se pueden portar casi tal cual (§ 4.3).

---

## 1. Reglas para todo el trabajo

1. **Una fase (o un punto de fase), una versión.** Cada cambio que se vea es un *minor*; cada arreglo, un *patch*. El número se sube dentro del mismo commit (`npm version X.Y.Z --no-git-tag-version`), el mensaje acaba con «Versión X.Y.Z.» y se pone el tag anotado `vX.Y.Z`.
2. **PC, tableta y móvil a la vez.** También claro y oscuro, los 6 acentos y «Reducir movimiento». En la maqueta todo existe en los dos temas; en la app no debe salir nada solo en uno.
3. **Los datos nuevos ya no se pierden en versiones viejas (desde la v2.75.0).** Hasta la v2.74, `sanitizeTasks` (`src/js/state/sanitize.js`) reconstruía cada tarea campo a campo: un campo que no conocía se perdía al cargar, y la siguiente sincronización lo borraba en todos los dispositivos. Desde la v2.75.0, tareas, subtareas, enlaces, listas, hábitos, notas y actividad **conservan los campos que no conocen** (`src/js/utils/conservar.js`). Por eso, todo dato nuevo (§ 7):
   - **una sola vez:** antes de escribir el primer campo nuevo, espera a que todos tus dispositivos tengan la v2.75.0 o posterior (la PWA se actualiza al abrirla). Una v2.74 o anterior se lo seguiría comiendo;
   - **después, en la misma versión:** el campo va en su lista de conocidos de `sanitize.js` (para validarlo) y la interfaz ya lo puede escribir;
   - **la app de la App Store** sale directamente con esto, así que no le afecta.
4. **Reutilizar antes que inventar.** Antes de crear un componente, busca cómo resuelve la app un caso parecido. Las convenciones de `src/css/style.css` están en `.claude/skills/antask-v1/SKILL.md`: orden de la cascada, alias de tokens y bloques con ámbito.
5. **Medir, no mirar.** Compara cada pantalla con su captura (§ 10).
6. **Lo delicado, solo con decisión previa:** `firebase-sync.js`, las claves de `localStorage`, el parser, las notificaciones, la PWA y el i18n. Casi todas las fases de datos los tocan, así que se deciden antes de empezar cada una.

---

## 2. Decisiones que tomar antes de empezar

Bloquean trabajo. Conviene cerrarlas primero.

> **Cerradas el 1-dic-2026.** Las respuestas:
>
> 1. **Papel.** El PC pasa a lo que enseña la maqueta y se deja el «escritorio en cajas».
> 2. **Sin modo simple.** Todo el mundo arranca en completo. Se retiran `mode.js` y el interruptor de Ajustes; quien esté en simple pasa a completo.
> 3. **Sin grupos de listas.** Las listas van siempre sueltas. El campo del grupo **no se borra de los datos** (§ 7: una versión vieja lo perdería al sincronizar); solo se deja de usar en la vista.
> 4. **Un estilo de fila y «Filas compactas».** Quien hoy tiene «compacto» pasa con compactas encendido; los demás, al estilo único.
> 5. **Se quita Terracota.** Quedan 5 acentos: Oliva, Arcilla, Miel (`#8a6a3c`), Marea y Vino. Quien la tenga elegida pasa a Arcilla.
> 6. **La hormiga, toda encendida.** Los cuatro interruptores vienen activos. Con «reducir movimiento» del sistema la tarea se marca sin la animación.
> 7. **Racha: un día cuenta si tiene al menos una tarea hecha.**
> 8. **Inglés con el tono de la hormiga** (haul/carry, frases cortas). Se propone todo y se revisa. Las tres pendientes: «What are we hauling today?», «All hauled.» y «Not a trace of…».
> 9. **Push, después y aparte.** El rediseño sale sin push: los avisos nuevos solo llegan con la app abierta.
>
> El texto de abajo se deja como estaba, para que se vea qué se preguntaba.

1. **PC: cajas o papel.** Hoy la app en PC usa el «escritorio en cajas» (`src/css/escritorio-cajas.css`): contenedores con borde de 2 px y huecos de 6 px. La barra lateral y el detalle son oscuros en los dos temas. La maqueta propone papel: barra lateral de kraft en claro y la hoja con textura, sin bordes. Hay tres opciones:
   - quedarse con las cajas y ponerles la textura y la hormiga;
   - pasar al papel;
   - mezclarlas.

   El resto de la guía vale para cualquiera.
2. **Modo simple.** Los usuarios nuevos arrancan en «simple» (`src/js/ui/mode.js`), que oculta listas, filtros y el detalle avanzado. La maqueta solo enseña el modo completo. Hay que decidir qué se ve en simple. Propuesta: Hoy con la senda, la captura y el detalle básico; sin Notas ni Agenda hasta pasar a completo.
3. **Grupos de listas.** La app agrupa listas en secciones («Nuevo grupo»); la maqueta las enseña sueltas. Falta decidir cómo se ven los grupos en la barra lateral de PC y en el panel ☰ del móvil.
4. **Estilos de fila.** La app tiene cuatro (limpio, líneas, tarjetas, compacto); la maqueta solo uno, con «Filas compactas» en Ajustes. ¿Se quedan los cuatro?
5. **Acentos.** El texto claro sobre Terracota en modo claro no llega a 4,5:1, y Miel solo llega con `#8a6a3c` en vez de `#a98656`. Ver «los 6 acentos» en el LEEME.
6. **La hormiga se puede apagar** (Ajustes › La hormiga). Hay que fijar los valores por defecto de cada interruptor.
7. **«Días seguidos» en Actividad.** Hay que definir qué cuenta: ¿un día con alguna tarea hecha?, ¿con todo hecho? La maqueta tiene tareas todos los días y aun así dice 12.
8. **Textos en inglés** de todo lo nuevo, en `src/js/i18n/en.js`. Pendientes desde el principio: «¿Qué cargamos hoy?», «Todo cargado.» y «Ni rastro de…».
9. **Push o no push** (§ 7.7). Decide si los avisos nuevos llegan con la app cerrada.

---

## 3. Mapa: cada pantalla y dónde vive hoy

| Maqueta (`#hash`) | En la app hoy | Qué trae de nuevo | Fase |
|---|---|---|---|
| Hoy (`#hoy`, `#fin`) | `renderTasks()` en `script.js` | Senda hasta el hormiguero, la hormiga al completar, «Todo cargado.» | 1 |
| Hábitos (`#habitos`, `#habito`) | `renderHabitsView()`, `habits/render-history.js` | Rachas como filas de hormigas; el mes y 6 meses | 1 |
| Bienvenida (`#bienvenida-1…4`) | `ui/onboarding.js` (modal de 3 pasos) | 4 pasos a pantalla completa | 1 |
| Estados vacíos (`#vacios`, `#inbox`, `#buscar-vacio`) | Repartidos | Ilustraciones de la hormiga | 1 |
| Barra lateral y barra de abajo | `renderSidebar()`, nav móvil (`#bnav-*`) | PC: Vistas + Listas con anillo y raíl plegable. Móvil: Hoy · Inbox · Notas · tú; ☰ = listas | 2 |
| Inbox (`#inbox-listas`, `#inbox-hechas`) | `renderTasks()`, rama Inbox | Chips de listas (móvil), agrupado por lista, pestaña Hechas | 2 |
| Una lista (`#lista`) | Vista de proyecto | Anillo grande, por fechas, Hechas | 2 |
| Detalle (`#detalle`) | `openTaskDetail()`, `ui/sheet.js` | Tercera columna en PC, nota pautada; la hora | 2 + 3 |
| Buscar (`#buscar`) | `ui/search.js` | Pantalla completa (móvil), filtros, grupos | 2 |
| Ajustes (`#ajustes…`) | Ajustes actuales, `ui/theme.js` | Secciones, vista previa del acento con la senda | 2 |
| Captura (`#captura`) | `ui/quick-capture.js`, `utils/nl-parse.js`, `utils/nl-chips.js` (los chips ya existen) | El aspecto de la hoja; entender la **hora** y la **#lista** | 1 + 3 |
| Avisos (`#avisos`) | `notifications.js` | Resumen de la mañana, rachas, acciones en el aviso | 3 |
| Notas (`#notas`, `#nota`, `#nota-nueva`, `#notas-archivadas`) | — (se retiraron) | Todo | 3 + 4 |
| Agenda: Día, Semana y Mes (`#agenda`, `#agenda-semana`, `#mes`) | La tira de días y el calendario actuales | Por horas, «Sin hora», eventos | 3 + 4 |
| Calendario del Inbox (`#inbox-calendario`, móvil) | — | Tira de la semana que se despliega al mes | 4 |
| Calendarios (`#calendarios`, `#ajustes-calendarios`) | — | Google y .ics | 3 + 4 |
| Actividad (`#actividad`, `#semana`, `#actividad-meses`, `#actividad-anio`) | `renderActivityView()`, `activity/*` | El hormiguero, cada cámara, meses y año | 4 (el año necesita la 3) |
| Lista nueva (`#lista-nueva`) | Crear lista actual | Hoja con nombre y color | 2 |

---

## 4. Fase 0 · Cimientos (nada visible)

### 4.1 Tokens

La maqueta usa nombres propios. Equivalencias:

| Maqueta | Uso | En la app |
|---|---|---|
| `--kraft` | Mesa y barra lateral | `--surface-desk` / `--capa-desk` |
| `--hoja`, `--hoja-2` | La hoja y la pestaña de detrás | `--surface-canvas` / `--capa-canvas` |
| `--card` | Tarjetas | `--surface-card` |
| `--t1`, `--t2`, `--t3` | Texto | `--text-primary`, `--text-secondary`, `--text-tertiary` |
| `--o300` … `--o800` | Acento | `--c-primary-300` … `--c-primary-800` |
| `--sobre-acento` | Texto sobre el acento | `--accent-on` |
| `--venc` | Vencidas | `--c-overdue` |
| `--borde` | Bordes | `--border-default` |
| `--f-disp`, `--f-sans`, `--f-mono` | Fuentes | `--font-display`, `--font-sans`, `--font-mono` |
| `--punto`, `--punto-kraft` | Líneas de puntos y anillos vacíos | **Nuevo** |
| `--nd-*` | Hormiguero y senda (tierra, túneles, cámaras, montículo, puerta) | **Nuevo**, en un bloque propio |
| `--cal-google`, `--cal-icloud` | Eventos de otros calendarios | **Nuevo** |
| `--l-trabajo`, `--l-casa`… | Color de cada lista | **No es un token:** cada lista ya tiene `project.color` |

- **Colores de lista.** La maqueta usa cinco fijos; en la app los pone cada lista. Todo lo que pinta por lista (paradas de la senda, semillas, anillos, chips, puntos del calendario) recibe el color de su lista como parámetro.
- **Colores de lista en oscuro.** La maqueta los aclara en modo oscuro. Con un color libre por lista hace falta aclararlo al vuelo, por ejemplo con `color-mix(in srgb, <color> 70%, white)`. Comprueba el contraste con el fondo oscuro.
- **Bloque propio.** Los tokens nuevos van en un bloque «La hormiga» de `style.css`, con su versión oscura. Ojo con los alias de migración del final del `:root` (ver la skill).

### 4.2 La hormiga, como módulo

- Crea `src/js/ui/hormiga.js` con `hormiga({ x, y, w, cls })`. Sale de `hormiga()` en la maqueta, que usa las piezas del logo (`src/img/logo-hormiga.svg`) separadas en patas, antenas y cuerpo.
- Clases: `anda` (camina) y `duerme`. Las animaciones de patas y antenas van en CSS.
- Con `prefers-reduced-motion`, la hormiga aparece pero no se mueve (está en la maqueta).

### 4.3 Las ilustraciones, como funciones

Son funciones puras que devuelven SVG, y se pueden llevar casi tal cual a `src/js/ui/ilustraciones/`:

| Función (en `index.html` y `movil.html`) | Qué dibuja |
|---|---|
| `pgnCrear(el, {tareas, movil}, hormigaSVG)` | La senda de progreso con sus paradas, la pila de semillas y el hormiguero. Devuelve `pintar`, `completar` y `colocar`. |
| `nido()` y `nd_*` (`nd_monticulo`, `nd_camara`, `nd_mata`, `nd_planta`, `nd_piedra`, `nd_nube`) | El hormiguero de Actividad. |
| `camaraSVG(datos, W, H)` | Una cámara de cerca (`#semana`). |
| `llevarse(fila)` | La animación de completar (Web Animations, 3,2 s). |
| `anilloSub`, `anilloLista` | Los anillos de puntos. |

Hay que darles **datos reales** en vez de los inventados: `pgTareas()`, `semanaDatos()` y `SEMANAS` son de la maqueta. Ponles pruebas de unidad con 0, 1, 6, 14 y 23 tareas: la senda cambia de tamaño con más de 10 y la pila de semillas crece.

### 4.4 Textura de papel

La maqueta la genera al cargar (`texturas()`). En la app conviene un recurso fijo: una imagen en `public/` o un *data URI* en el CSS.

### 4.5 Interruptores

- Una clave en `src/js/state/keys.js` (por ejemplo `antrack-hormiga`) para los cuatro interruptores de Ajustes › La hormiga: se lleva la tarea, la senda en Hoy, las hormigas en las rachas y las ilustraciones.
- Con ellos, cada pieza puede subir apagada y encenderse cuando esté lista.
- No hace falta sincronizarla (es una preferencia del dispositivo, como el estilo de fila), salvo que decidas lo contrario.

### 4.6 Datos de prueba

Añade a `e2e/` un ayudante que siembre lo mismo que la maqueta, para poder comparar pantalla con pantalla:
- **Hoy:** 6 tareas, 2 hechas y 2 vencidas.
- **Inbox:** 17 pendientes repartidas así: Sin lista 2, Trabajo 4, Casa 2, Personal 1, Lecturas 3, Viajes 3 y Salud 2.
- **Hechas:** 18.

---

## 5. Fase 1 · La hormiga en lo que ya existe (sin datos nuevos)

Todo usa datos que la app ya guarda. Es la fase de menos riesgo y la que más se nota.

1. **Completar: la hormiga se lleva la tarea** (`llevarse()`, `#hoy`, `#deshacer`).
   - Orden: primero se tacha a mano, luego llega la hormiga, la carga y se la lleva; la tarea reaparece en hechas.
   - Va donde la app marca `done`.
   - **Cuidado:**
     - la fila no se mueve hasta que acaba;
     - si completas varias seguidas, van en cola;
     - con «Reducir movimiento», solo se tacha;
     - el aviso «Llevada… · Deshacer» lo deja como estaba;
     - en tareas que se repiten, la hormiga se la lleva y la siguiente aparece.
2. **La senda de progreso en Hoy** (`pgnCrear`, `progreso.html`).
   - Sustituye al anillo del porcentaje.
   - Las paradas son las tareas de hoy: hechas (del color de su lista), vencidas (en rojo, delante de la hormiga) y pendientes.
   - Con más de 10, las paradas se hacen pequeñas. Con el día completo, sale la bandera y la hormiga espera en la puerta.
   - En el móvil, el contador va al subtítulo («2/6 hechas · 2 vencidas»).
3. **Rachas como filas de hormigas** (`#habitos`, `#habito`). Salen del `log` de cada hábito.
4. **Estados vacíos:** Inbox vacío, búsqueda sin resultados, sin conexión, día terminado (la hamaca) y hábito nuevo (`#vacios`).
5. **Detalles** (`#vacios`, «Pequeños momentos»):
   - la hormiga asomada sobre la captura y el +;
   - el indicador de carga con la hormiga;
   - títulos de sección con línea de puntos;
   - pestañas de carpeta.
6. **Bienvenida en 4 pasos** (`#bienvenida-1…4`).
   - Sustituye al modal de `ui/onboarding.js`.
   - Sigue usando `ONBOARDED_KEY`.
   - El paso 2 encaja con la siembra de ejemplo (`state/seed.js`): lo que apunta la persona sustituye a la muestra.

---

## 6. Fase 2 · Estructura y navegación

Sin datos nuevos, pero mueve mucho la interfaz. Detrás de un interruptor si se quiere probar sin que lo vea todo el mundo.

1. **Navegación del móvil.**
   - Barra de abajo: Hoy · Inbox · Notas · tú. Hasta que haya Notas: Hoy · Inbox · Buscar · tú.
   - Buscar se abre con la lupa de la cabecera.
   - ☰ es solo el panel de listas: «Todas las tareas», las listas, «Nueva lista» y Actividad.
   - El avatar abre Ajustes.
2. **Barra lateral de PC.**
   - Vistas (Hoy, Hábitos, Inbox, Notas, Actividad) y Listas con su anillo.
   - Se pliega en raíl de iconos (en tableta, siempre a ≤ 1100 px). La app ya anima el plegado con `--shell-collapse`.
3. **Inbox.**
   - Agrupado por lista, con «Sin lista» primero, y las fichas de listas en el móvil.
   - Pestaña **Hechas**: agrupa por el día en que se hizo cada tarea. Ese dato ya existe: el registro de Actividad guarda cada completado con su hora y el id de la tarea (`ref`).
4. **Vista de una lista:** anillo grande, Vencidas · Esta semana · Más adelante, y sus Hechas.
5. **Detalle.**
   - Hoja en el móvil y tercera columna en PC; en tableta, flota encima.
   - Importante y el aviso suelto (`reminderAt`) ya existen. La hora (y con ella «Aviso: 30 min antes») llega con la fase 3: hasta entonces, esa fila se esconde.
   - Al pulsar otra tarea, el detalle cambia sin cerrarse.
6. **Búsqueda:** a pantalla completa en el móvil y en ventana con Ctrl+K en PC, con filtros y grupos (`ui/search.js`).
7. **Ajustes por secciones.**
   - PC: menú a la izquierda con Cuenta, Apariencia, Avisos, Calendarios, Atajos, Datos y copia y Acerca de.
   - Móvil: lista y subpantallas.
   - Apariencia lleva la vista previa del acento con la senda. Calendarios espera a la fase 3.
8. **Lista nueva** (`#lista-nueva`): nombre, color y la pista de «#nombre» (esta última, con la fase 3).

---

## 7. Fase 3 · Datos nuevos (con cuidado)

**Receta para cualquier campo nuevo:**
1. Documéntalo en `src/js/state/types.js`.
2. Añádelo a la lista de campos conocidos de su tipo en `sanitize.js` (`CAMPOS_TAREA`, `CAMPOS_HABITO`…) y valídalo allí, con pruebas en `state/__tests__/`. Si se te olvida, no se pierde: se conserva, pero sin validar.
3. La primera vez, comprueba que todos tus dispositivos tienen la v2.75.0 o posterior (regla 3 de § 1). A partir de ahí, la misma versión puede validar el campo y escribirlo.
4. No reutilices el nombre de un campo retirado (`RETIRADOS_TAREA`, `RETIRADOS_LISTA`): se tiran al cargar.
5. Inclúyelo en exportar e importar.
6. **Tamaño:** todo el espacio de trabajo va en un único documento de Firestore, con tope de 1 MB. Calcula lo que ocupa lo nuevo.

**Qué datos hacen falta:**
1. **Hora y duración de las tareas** (Agenda, detalle, captura).
   - Hoy solo hay `dueDate` (día) y `reminderAt` (aviso suelto).
   - Propuesta: `time` («HH:mm») y `duration` (minutos).
   - El aviso puede salir de la hora («30 min antes») en lugar de ser una fecha suelta.
   - En `nl-parse.js`: «a las 10» y «de 10 a 11:30».
2. **La lista desde la captura** (`#personal`): en `nl-parse.js`, buscando la lista por nombre sin tildes ni mayúsculas. Si no existe, la propuesta es ofrecer crearla.
3. **Notas.**
   - **Clave nueva, y no `antrack-notes`:** `script.js` la borra al arrancar (línea ~275, «las notas se retiraron»). Usa otra clave o quita esa línea en la misma versión.
   - **Modelo propuesto:** `{ id, title, body, listId|null, pinned, archived, createdAt, updatedAt }`, con las casillas como líneas `- [ ]` dentro de `body`.
   - **«Pasar a tarea»:** la casilla guarda el `taskId`, para tacharse sola cuando se complete la tarea (lo dice el aviso de la hormiga en `#nota`).
   - **Sincronización:** dentro del espacio de trabajo (vigila el tope de 1 MB) o en un documento aparte.
4. **Hábitos:** hora (para que salgan en la Agenda) y el aviso «si no está hecho a las 21:00».
5. **Actividad por año.**
   - El registro guarda hoy **90 días y como mucho 1500 eventos** (`activity/model.js`).
   - Meses y cámaras salen de ahí, pero el año no.
   - Propuesta: un resumen compacto por día (`{ "YYYY-MM-DD": n }`), unas 365 entradas y pocos KB, que se va llenando aparte de los eventos.
   - De paso, define «días seguidos» (§ 2.7).
6. **Calendarios externos** (Agenda, Semana, Mes, `#calendarios`):
   - **Google:** OAuth con permiso de solo lectura del calendario. Quien entra con Google puede concederlo al iniciar sesión; quien entra con correo y contraseña no tiene token de Google y tendrá que conectarlo aparte (son espacios distintos de Firebase).
   - **Enlace .ics (iCloud, Outlook):** los calendarios publicados no permiten leerse desde otra web (CORS), así que hace falta un intermediario. Puede ser una función de Vercel (ya hay `vercel.json`) que lo descargue. Además, un lector de ICS que entienda repeticiones (RRULE): mejor una librería.
   - **El calendario del teléfono:** imposible desde una PWA. Solo con una app nativa (por ejemplo, empaquetando con Capacitor).
   - **Los eventos:** son de solo lectura, van en caché local, no se sincronizan y no cuentan para el hormiguero (lo dice la maqueta).
7. **Avisos nuevos** (resumen de la mañana, rachas, hábito sin hacer).
   - `notifications.js` los programa con temporizadores mientras la app está abierta.
   - Para avisar con la app cerrada hace falta push desde un servidor: Firebase Cloud Messaging y una tarea programada.
   - Si no, los avisos nuevos solo llegan con la app abierta. Es la decisión § 2.9.

---

## 8. Fase 4 · Vistas nuevas

Cada una, cuando su dato esté listo.

1. **Notas** (`#notas`, `#nota`, `#nota-nueva`, `#notas-archivadas`, y `#nota` en PC). Necesita el dato de notas de § 7.3.
2. **Agenda**, en este orden: Día (`#agenda`), Semana (`#agenda-semana`) y Mes (`#mes`).
   - Necesita la hora de § 7.1; los eventos, § 7.6.
   - Arrastrar desde «Sin hora» a un hueco puede reutilizar el arrastre que ya hay (`e2e/arrastrar.spec.js`).
   - **Solapes:** en el móvil van en columnas y en la semana de PC, montados uno sobre otro.
3. **Calendario desplegable del Inbox** (móvil, `#inbox-calendario`): la tira de la semana se despliega al mes, y tocar un día filtra.
4. **Actividad**, en este orden: el hormiguero (`nido()`), la cámara de cada semana (`#semana`), meses y año. El año necesita § 7.5.
5. **Calendarios en Ajustes**, con § 7.6.

---

## 9. Receta para pasar una pantalla

1. **Ábrela en la maqueta:** claro y oscuro; PC, tableta (834 px) y móvil (390 px). Lee su sección en `LEEME.md`.
2. **Mide con las herramientas del navegador:** tamaños, radios, espacios, colores y duraciones de las animaciones. Traduce los colores con la tabla de § 4.1.
3. **Busca en la app** el componente más parecido y parte de él.
4. **Hazla detrás de su interruptor y con datos reales.** Los estados raros salen de los datos reales: 0 tareas, 30 tareas, títulos larguísimos, listas sin color.
5. **Compárala con su captura** (§ 10).
6. **Pruebas:**
   - un e2e por pantalla: abrirla, su interacción principal, claro y oscuro, y móvil;
   - pruebas de unidad para los modelos nuevos;
   - `e2e/a11y.spec.js` tiene que seguir pasando.
7. **Súbela con su versión.**

---

## 10. Comparar con la maqueta

- **Mismo tamaño que las capturas:** PC 1440 × 900, tableta 834 × 1112, móvil 390 × 844 a escala 2.
- **Antes de capturar:** espera a `document.fonts.ready` y luego 1,8 s.
- **Mismos datos:** con el ayudante de § 4.6.
- **Captura la app** en la misma pantalla y compárala con el PNG. Mejor con números (posiciones y tamaños con `getBoundingClientRect()`) que a ojo.
- **No se compara al píxel:**
  - las animaciones (antenas, la hormiga andando);
  - la textura de papel;
  - el suavizado del texto: varía un poco entre ordenadores, y solo cambian unos puntos dentro de las letras.

---

## 11. Lo que la maqueta no enseña

Se quedan como están en la app, con el estilo nuevo aplicado:
- iniciar sesión, crear cuenta y recuperar contraseña;
- conflictos de sincronización;
- importar desde otras apps;
- la papelera (solo se nombra en Ajustes);
- compartir;
- la página de inicio (`index.html` de la raíz), que tiene su propio sistema y queda fuera.

Tampoco enseña, a propósito:
- las flechas para cambiar de día, semana o mes;
- la barra de formato de las notas.

---

## 12. Lista de comprobación

**Antes de empezar**
- [ ] Cerradas las decisiones de § 2.

**Fase 0 · Cimientos**
- [ ] Tokens nuevos, en claro y oscuro.
- [ ] `ui/hormiga.js`.
- [ ] Ilustraciones portadas, con pruebas.
- [ ] Textura de papel.
- [ ] Interruptores de la hormiga.
- [ ] Ayudante de datos de prueba.

**Fase 1 · La hormiga en lo que ya existe**
- [ ] Completar con la hormiga y Deshacer.
- [ ] Senda en Hoy (PC, tableta y móvil).
- [ ] Rachas de hábitos con hormigas.
- [ ] Estados vacíos.
- [ ] Detalles (hormiga asomada, carga, puntos, pestañas).
- [ ] Bienvenida en 4 pasos.

**Fase 2 · Estructura y navegación**
- [ ] Navegación del móvil.
- [ ] Barra lateral y raíl de PC.
- [ ] Inbox por listas, con Hechas.
- [ ] Vista de lista.
- [ ] Detalle (hoja y tercera columna).
- [ ] Búsqueda.
- [ ] Ajustes por secciones.
- [ ] Lista nueva.

**Fase 3 · Datos nuevos** (cada uno, en dos versiones)
- [ ] Hora y duración.
- [ ] #lista en la captura.
- [ ] Notas.
- [ ] Hora de los hábitos.
- [ ] Resumen anual de Actividad.
- [ ] Calendarios externos.
- [ ] Avisos.

**Fase 4 · Vistas nuevas**
- [ ] Notas.
- [ ] Agenda: Día.
- [ ] Agenda: Semana.
- [ ] Agenda: Mes.
- [ ] Calendario del Inbox.
- [ ] Actividad: hormiguero.
- [ ] Actividad: cámara.
- [ ] Actividad: meses y año.
- [ ] Calendarios en Ajustes.

**Cierre**
- [ ] Inglés.
- [ ] Contraste de los 6 acentos.
- [ ] Teclado (los atajos de Ajustes › Atajos).
- [ ] «Reducir movimiento».
- [ ] Rendimiento: dibujar el hormiguero y la senda solo cuando cambian los datos, no en cada render.
