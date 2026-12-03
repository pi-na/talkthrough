# TIPS: descubrimientos y trampas

Lo que costó aprender haciendo series reales. Cada punto dice qué pasó y qué hacer. Sumá los tuyos al final de la sección que corresponda, **sin datos ni reglas de negocio de ningún cliente**: este repo es público.

## Transcripción de la meet

- **Un `--language` equivocado produce una traducción.** Si la meet está en inglés y le pedís `es`, Whisper devuelve el texto traducido, y mal: los términos del dominio quedan irreconocibles. Antes de transcribir todo, confirmá el idioma: preguntá o probá con un minuto.
- **Alucinaciones en los silencios.** Whisper inventa frases en los tramos sin voz ("Subtítulos realizados por la comunidad de Amara.org", la misma frase repetida cada 30 s antes de que arranque la meet). Ignorá lo que cae en silencios largos.
- **A veces solo quedó grabada la voz de quien compartía la pantalla**, sin las preguntas del resto. Las respuestas sin pregunta se entienden por el contexto: no inventes la pregunta.
- **Lo que se dijo en la meet no es la verdad.** Quien presenta se equivoca o describe una versión vieja. Cada regla del guion se verifica contra la spec actual.
- Las meets incluyen cosas que **no pueden salir** en un video: contraseñas dichas en voz alta, las caras de la grilla, pestañas del browser. Por eso se graba todo de nuevo en vez de cortar la meet.

## Ver qué hay en un video largo sin mirarlo entero

```bash
# capturas en cada cambio de escena (umbral 0.08 sirve para capturas de pantalla)
ffmpeg -i in.mp4 -vf "select='gt(scene,0.08)',scale=480:-1" -vsync vfr frames/f_%04d.jpg
# hoja de contacto: 1 cuadro cada 7 s, 6×4
ffmpeg -i out.mp4 -vf "fps=1/7,scale=360:-1,tile=6x4" -frames:v 1 sheet.jpg
# un cuadro puntual (p. ej. el final, para ver dónde terminó la pantalla)
ffmpeg -ss 90 -i out.mp4 -frames:v 1 -vf scale=720:-1 last.jpg
```

Ojo: `showinfo` (para los timestamps de escena) escribe en el nivel `info`; con `-v error` no sale nada.

## Sincronía y armado

- **Narración primero, acción dentro del tiempo del párrafo.** Eso es lo que evita tener que editar. Cada paso dura `max(audio + gap, acción)`. El motor imprime `narr` y `action` por paso: si `action` supera mucho a `narr`, va a quedar un silencio largo. Alargá el texto o acelerá la acción (`delay` del tipeo, `sleep`).
- La placa de título necesita **`cardHold`** (3,5 s). Si el primer paso navega enseguida, la placa dura una fracción de segundo y parece un glitch.
- **Los primeros cuadros salen achicados dentro de un marco gris** si la página no navegó todavía: es un artefacto del new-headless con `recordVideo`. El motor hace `goto('about:blank')` antes de `setContent` de la placa. No lo saques.
- `loudnorm=I=-16:TP=-1.5:LRA=11` en la pista de narración la deja pareja entre capítulos.
- x264 con `-tune stillimage -crf 18` deja nítido el texto de la UI, en unos 5 MB por minuto. `-preset medium` alcanza; `slow` tarda mucho más cuando se graba en paralelo.
- Si un `.mp4` da `moov atom not found`, todavía se está escribiendo: esperá al `DONE`.

## Chrome headless

- **La grabación no tiene cursor.** El motor inyecta uno (SVG) que sigue los `mousemove` y dibuja una onda en cada click. Para que se vea, los clicks pasan por `h.click`, que **mueve** el mouse con easing antes de clickear. Un `locator.click()` directo "teletransporta" el cursor.
- **Los diálogos modales tapan el cursor** porque están en el top layer. Por eso el cursor es un `popover="manual"` y se vuelve a abrir (`hidePopover` + `showPopover`) cuando hay un diálogo abierto, para quedar encima. Los resaltados hacen lo mismo.
- **El headless shell no tiene visor de PDF**: un `<iframe>` con un blob PDF sale en blanco. Usá `chromium.launch({ channel: 'chromium' })` (el Chromium completo en new-headless), que sí lo tiene. Es lo que hace `launch()`.
- **En macOS, el formato de `<input type=date>` sale de la región del sistema**, no de `--lang` ni del `locale` de Playwright. Con la región en `es_AR`/`en_AR`, las fechas salen `dd/mm/yyyy`. Playwright no deja pasar `-AppleLocale en_US` como argumento (lo toma como URL), así que hay que fijarla por dominio:
  ```bash
  defaults write chrome-headless-shell AppleLocale en_US
  for d in com.google.chrome.for.testing com.google.chrome.for.testing.helper com.google.chrome.for.testing.helper.renderer; do defaults write $d AppleLocale en_US; done
  ```
  Hace falta **también en los helpers**, porque el renderer es el que formatea la fecha. Solo afecta al Chrome de pruebas y se deshace con `defaults delete <dominio> AppleLocale`. Avisale al usuario que quedó puesto.
- El viewport define el tamaño del video. Una app chica en 1440×900 queda perdida en el medio: bajá el viewport (p. ej. 960×600, como en `example`). Para una app de escritorio densa, 1440×900 va bien.
- El video arranca al crear la página: los tiempos del timeline se miden desde ahí.

## Selectores que fallaron (y cómo quedaron)

- `getByText('X').first()` puede elegir un elemento **oculto** (una opción de un menú cerrado), y el `waitFor` visible vence a los 15 s. Usá `.filter({ visible: true }).first()` o acotalo (`getByRole('table').getByText(...)`).
- `getByRole('main').getByRole('button', …)` no encontró botones que estaban a la vista: la página no tenía `<main>` donde se suponía. `getByText('Send now', { exact: true }).filter({ visible: true })` funcionó.
- Un ancestro por XPath (`xpath=ancestor::div[2]`) puede resolver a dos elementos y fallar en modo estricto. Agregá `.first()`.
- **`.or()` puede clickear el elemento equivocado**: `getByRole('tab', { name: 'X' }).or(getByRole('link', { name: 'X' }))` fue al link del menú lateral, no a la pestaña, y la narración quedó hablando de otra pantalla. Acotá al contenedor.
- Los selects custom (un botón `role=combobox` + un `<select>` oculto) se abren clickeando el botón y la opción se elige con `getByRole('option', { name })`. Los toggles pueden ser `role=switch` o `role=checkbox`: probá los dos con un `.or()` **acotado**.
- En los inputs de fecha, hacé `fill('2027-01-15')` (ISO) después de un `h.click` en el campo. Tipear dígito a dígito depende del formato regional.

## Datos y estado

- **Un capítulo que muta datos no es idempotente.** Regrabar "devolver el registro X" falla si X ya está devuelto. Antes de regrabar, mirá el estado y elegí otro registro. Anotá en `NOTES.md` qué usa y qué cambia cada capítulo.
- Grabar en paralelo es seguro si los capítulos tocan **registros distintos**. Si uno cambia algo que otro muestra, calculá en qué segundo pasa cada cosa, o grabalos en orden.
- Los números derivados que calcula un job programado salen en cero si no lo corriste. Pasa a menudo que el servidor de tests de la app desactiva el secreto del cron a propósito: armá un launcher propio que levante el mismo build con un secreto local.
- Usá el modo de mail de captura de la app: enviar, reenviar y los follow-ups corren de verdad y nunca salen.

## TTS (OpenAI)

- `gpt-4o-mini-tts` con `instructions` de tono ("calm, friendly product walkthrough… like a colleague showing the tool, no salesy tone") y la voz `cedar` funcionó muy bien. Cuesta centavos por serie.
- El cache por hash de (modelo, voz, instrucciones, texto) hace que regrabar sea gratis. Cambiar las instrucciones o la voz invalida todo el cache, y está bien: es lo que querés.
- Las siglas se escriben como se dicen ("A C H"). Los montos y las fechas largas van en palabras ("sixty thousand dollars").
- Los errores 429/5xx se reintentan con backoff (ya está en `tts()`).

## Tiempo y forma de trabajo

- **Preguntá el tiempo disponible al arrancar.** Una vez se planearon 11 capítulos y una exploración exhaustiva, y a mitad de camino el usuario dio 35 minutos. Se recortó a 8 capítulos con acciones simples y se grabaron en dos tandas paralelas de 4: entró.
- Lo que más tiempo ahorra es escribir un capítulo **y lanzarlo enseguida en background** mientras escribís el siguiente. Los fallos aparecen en el primer minuto.
- Mandale al usuario actualizaciones cortas durante el trabajo.
- 8 Chrome headless + el server + ffmpeg en un Mac de 16 GB andan (quedó 34 % de memoria libre).
