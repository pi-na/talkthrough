# CLAUDE.md: videos de walkthrough narrados con IA

Este repo convierte la explicación desordenada de un sistema en una **serie de videos cortos, uno por proceso**. Lo típico es partir de la grabación de una meet donde alguien mostró la app, con interrupciones y trabas. Cada video se graba de nuevo sobre la app real, con **voz de IA (OpenAI TTS)**, subtítulos y un **guion** con tiempos para que una persona lo lea con su voz si quiere.

Antes de arrancar, leé **[TIPS.md](TIPS.md)**: tiene los descubrimientos y las trampas. El proyecto de referencia es `projects/example/`.

Idioma: la conversación con el usuario, en su idioma; el código, en inglés; **la narración, en el idioma del público del video**.

## Cómo funciona (la idea central)

**La narración se genera primero y manda el ritmo.** Cada capítulo es una lista de pasos `{ say, do }`. El motor:

1. Genera el audio de cada `say` con OpenAI TTS (`gpt-4o-mini-tts`, cacheado por hash en `build/tts/`). Así sabe cuánto dura cada párrafo antes de abrir el browser.
2. Abre un Chrome headless que graba video y muestra una placa de título. Por cada paso corre `do` (clicks, tipeo, resaltados) **mientras el reloj avanza lo que dura su audio**, y anota en qué segundo empezó el paso (`build/<id>/timeline.json`).
3. Ensambla con ffmpeg. Pone cada clip de audio en el segundo exacto en que empezó su paso (`adelay` + `amix` + `loudnorm`), con video H.264. Escribe también el `.srt` y la versión sin voz.

Voz e imagen quedan sincronizadas **por construcción**, sin editar a mano. Cambiar un texto = regrabar ese capítulo.

**El cursor**: Chrome headless no dibuja mouse, así que el motor inyecta uno (SVG) que sigue los `mousemove` reales y dibuja una onda en cada click. `h.click` mueve el mouse con easing hasta el elemento y recién ahí clickea. El cursor es un `popover` del top layer y se vuelve a abrir cuando hay un diálogo modal, para que el modal no lo tape.

## Estructura

```
engine/lib.mjs       motor: TTS, cursor falso, resaltados, record(), assemble()
engine/run.mjs       node engine/run.mjs <proyecto> [capítulo ...]   (sin ids = todos)
engine/script.mjs    node engine/script.mjs <proyecto>               → GUION.md en outDir
engine/probe.mjs     node engine/probe.mjs <proyecto> <persona|-> <probe.mjs>   (explorar sin grabar)
projects/<p>/project.mjs     app, URL, personas, login, voz, carpeta de salida, orden de capítulos
projects/<p>/chapters/*.mjs  un archivo por video
projects/<p>/NOTES.md        lo específico del proyecto (datos que usa cada capítulo, cómo levantar la app)
projects/<p>/build/          (ignorado) tts, videos crudos, timelines, storage states, capturas
```

**Los proyectos reales no van en este repo**: `projects/*` está en `.gitignore`, salvo `example`. Cada proyecto vive en su propio repo privado, clonado en `projects/<nombre>`. Este repo es público: nada de un cliente, de su negocio ni de sus datos entra acá. Eso incluye los ejemplos de TIPS.md.

Salida (en el `outDir` del proyecto): `NN - Título.mp4` (con voz), `NN - Título.srt`, `sin-voz/NN - Título_sin-voz.mp4` y `GUION.md`.

## El proceso, de punta a punta

La primera serie real (8 capítulos) tomó unas 2 h de exploración y armado, y ~35 min de escritura y grabación. **Preguntá el tiempo disponible al arrancar**: con poco tiempo, hacé menos capítulos y acciones más simples, y grabá en paralelo desde temprano.

### 1. Entender qué se explicó (fuente: la meet)

- `ffprobe` para la duración real.
- **Transcribir** con Whisper u otra herramienta, con `--language` = **el idioma hablado**. Si le pasás otro, Whisper **traduce**, y mal. Si no sabés el idioma, transcribí un chunk primero.
- Pasar la transcripción a líneas `[mm:ss] texto` para leerla con tiempos.
- **Qué se ve en cada momento**: capturas por cambio de escena y una hoja de contacto (los comandos están en TIPS.md). Sirve para ubicar cada proceso y para detectar lo que **no puede salir**: caras, contraseñas dichas o tipeadas, datos reales, pestañas del browser.

### 2. Armar los capítulos

- Un capítulo = un proceso con principio y fin, de 1 a 3 minutos. Agrupá lo que en la meet quedó desparramado y ordenalo según cómo lo vive el usuario: entrar → listar → cargar → errores → tareas de admin → corregir → etc.
- **El guion describe el sistema de HOY, no lo que se dijo en la meet**: verificá cada regla contra la spec o la documentación del proyecto. Quien presenta se equivoca o describe versiones viejas.
- Cada video se graba con el rol que hace ese proceso (usuario, admin…).

### 3. Preparar el entorno de grabación (nunca datos reales, nunca prod)

- Un **build de producción** de la app, sin overlays de dev ni compilación on-demand, que congela la imagen. Contra una **base local con datos ficticios**, con el mail en modo captura o desactivado.
- Personas de prueba con contraseña conocida (`project.setup()`). El login se hace fuera de cámara y se graba ya logueado, salvo en un capítulo de bienvenida que muestre el login.
- Si la app tiene números que calcula un job programado, **corré el job a mano** antes de grabar. Si no, las pantallas salen en cero.
- Fijá la región del Chrome de Playwright según el público (formato de fechas): ver TIPS.md.

### 4. Explorar antes de escribir

- Sacá una captura de cada pantalla por persona y armá **probes** (`engine/probe.mjs`) de cada diálogo: abrirlo y leer sus textos y roles, **sin confirmar nada que mute datos**. Así salen los nombres accesibles exactos para los selectores.
- Anotá en `NOTES.md` qué registros usa cada capítulo y cuáles muta (crear, pagar, cancelar…). Un capítulo que muta **no es idempotente**: para regrabarlo hace falta otro registro.

### 5. Escribir los capítulos

Formato (ver `projects/example/chapters/01-todos.mjs`):

```js
export default {
  id: '03-new-item', file: '03 - Creating an item', persona: 'user',
  card: { kicker: 'Series · 3 of 8', title: 'Creating an item', sub: 'From the form to a saved item' },
  cardHold: 3.5,                       // segundos de placa antes del primer paso
  steps: [
    { say: 'Texto narrado…', do: async (h) => { await h.goto('/x'); await h.click(h.page.getByRole('button', { name: 'Save' })); } },
    { say: '…', at: 1.5, gap: 0.45 },  // at: retrasa la acción dentro del párrafo; gap: silencio después
  ],
};
```

Helpers (`h`): `goto`, `click`, `type`, `move`, `moveTo`, `scroll`, `select`, `highlight(loc | [locs], ms)` (recuadro naranja que oscurece el resto; con varios locators, la unión), `sleep`, `h.page` y `h.project`.

Reglas de narración:

- Párrafos de 1 a 3 frases, en segunda persona.
- Los botones y las pantallas se nombran como se ven. Nada que la pantalla contradiga.
- Las siglas que el TTS lee mal se escriben como se dicen ("A C H").
- Las acciones van **dentro** del tiempo del párrafo. Si una acción dura un poco más que la voz, queda silencio, y está bien. Si dura mucho más, alargá el texto o partí el paso.

### 6. Grabar

- `node engine/run.mjs <proyecto> <id>`. Para grabar varios capítulos en paralelo, lanzalos como procesos separados (`(node engine/run.mjs p 02 > build/log-02.txt 2>&1 &)`), en tandas de ~4 en una máquina de 16 GB.
- Un paso que falla deja `build/<id>/fail-step-<n>.png` y corta ese capítulo. Arreglá el selector y regrabá **solo ese**: el TTS está cacheado.
- Antes de regrabar un capítulo que muta datos, revisá el estado y cambiá el registro objetivo si hace falta.

### 7. Revisar

- Hoja de contacto de cada video (`ffmpeg … tile`, en TIPS.md) y el último cuadro: ¿la pantalla muestra lo que dice la voz? ¿Hay pantallas de carga, diálogos que no se abrieron, un click que fue a otro lado?
- El agente no escucha el audio: pedile al usuario que revise la voz.

### 8. Entregar y limpiar

- `node engine/script.mjs <proyecto>` → `GUION.md` con el minuto de cada párrafo, para leerlo sobre la versión sin voz.
- Apagá el servidor de grabación y borrá lo que dejaste en el checkout de la app. Reportá qué datos de la base local cambiaron y qué configuración del sistema tocaste (p. ej. `defaults write`).
- Si la voz final va a ser humana o un clon, alcanza con el video sin voz y `GUION.md`. El motor admite otro TTS: cambiá `tts()` en `engine/lib.mjs`.

## Proyecto nuevo

1. Creá `projects/<nuevo>/` (idealmente su propio repo privado clonado ahí) copiando `projects/example/`. Ajustá en `project.mjs`:
   - `appUrl`, `outDir`, `viewport`, `personas`, `setup()` y `login()`;
   - `appDir`, si querés usar el Playwright de la app en vez del de este repo;
   - `openaiKeyFile`, si la clave no viene en `OPENAI_API_KEY`.
2. Probá el pipeline sin la app con `00-smoke` y `WV_OUT=<carpeta temporal>`.
3. Seguí el proceso desde el paso 1. Lo específico del proyecto va a su `NOTES.md`; lo que sirva para cualquier proyecto, a TIPS.md, sin datos del cliente.

## Seguridad y privacidad

- Nunca grabes contra prod ni con datos reales de clientes, aunque la app local los tenga.
- La clave de OpenAI se lee de `OPENAI_API_KEY` o del archivo `openaiKeyFile`. Nunca va al repo ni a la salida, y nunca se imprime.
- `build/` (storage states con cookies de sesión, videos crudos) está en `.gitignore`. Los videos finales tampoco se commitean.
