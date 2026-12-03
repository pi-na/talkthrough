# CLAUDE.md: AI-narrated walkthrough videos

This repo turns a messy explanation of a system into a **series of short videos, one per process**. The usual source is the recording of a meeting where someone demoed the app, with interruptions and stumbles. Each video is recorded again on the real app, with an **AI voice (OpenAI TTS)**, subtitles, and a **timed script** that a person can read with their own voice.

Read **[TIPS.md](TIPS.md)** before you start: it has the discoveries and pitfalls. The reference project is `projects/example/`.

Language: talk to the user in their language. Write code in English. Write **the narration in the language of the video's audience**.

## How it works (the core idea)

**The narration is generated first and sets the pace.** A chapter is a list of `{ say, do }` steps. The engine:

1. Voices every `say` with OpenAI TTS (`gpt-4o-mini-tts`, cached by hash in `build/tts/`), so it knows how long each paragraph lasts before the browser opens.
2. Opens a headless Chrome that records video and shows a title card. For each step it runs `do` (clicks, typing, highlights) **while the clock advances by the length of that step's audio**, and writes the second each step started to `build/<id>/timeline.json`.
3. Assembles with ffmpeg. Each audio clip goes at the exact second its step started (`adelay` + `amix` + `loudnorm`), over H.264 video. It also writes the `.srt` and the silent version.

Voice and picture are in sync **by construction**, with no hand editing. Changing a sentence means re-recording that chapter.

**The cursor**: headless Chrome draws no mouse, so the engine injects one (SVG) that follows the real `mousemove` events and ripples on every click. `h.click` glides the mouse to the element with easing, and only then clicks. The cursor is a top-layer `popover` that is re-shown whenever a modal dialog is open, so the modal can't cover it.

## Layout

```
engine/lib.mjs       engine: TTS, fake cursor, highlights, record(), assemble()
engine/run.mjs       node engine/run.mjs <project> [chapter ...]    (no ids = all)
engine/script.mjs    node engine/script.mjs <project>               → SCRIPT.md in outDir
engine/probe.mjs     node engine/probe.mjs <project> <persona|-> <probe.mjs>   (explore without recording)
projects/<p>/project.mjs     app, URL, personas, login, voice, output folder, chapter order
projects/<p>/chapters/*.mjs  one file per video
projects/<p>/NOTES.md        project-specific notes (data each chapter uses, how to run the app)
projects/<p>/build/          (ignored) tts, raw videos, timelines, storage states, screenshots
```

**Real projects do not go in this repo**: `projects/*` is git-ignored except `example`. Each project lives in its own private repo, cloned into `projects/<name>`. This repo is public: nothing about a client, their business or their data goes here, and that includes the examples in TIPS.md.

Output (in the project's `outDir`): `NN - Title.mp4` (voiced), `NN - Title.srt`, `silent/NN - Title_silent.mp4` and `SCRIPT.md`.

## The process, end to end

The first real series (8 chapters) took about 2 h of exploration and setup, plus ~35 min of writing and recording. **Ask how much time is available up front**: with little time, make fewer chapters with simpler actions, and record in parallel from early on.

### 1. Understand what was explained (source: the meeting)

- Use `ffprobe` for the real duration.
- **Transcribe** with Whisper or similar, with `--language` set to **the spoken language**. With any other language Whisper **translates**, and badly. If unsure, transcribe one chunk first.
- Turn the transcript into `[mm:ss] text` lines so you can read it with timestamps.
- **What is on screen when**: take screenshots at scene changes and make a contact sheet (commands in TIPS.md). They help you locate each process and spot what **must not appear**: faces, passwords said or typed, real data, browser tabs.

### 2. Plan the chapters

- One chapter = one process with a beginning and an end, 1 to 3 minutes long. Group what was scattered across the meeting, and order by how users live it: sign in → list → create → errors → admin tasks → fix → etc.
- **The script describes TODAY's system, not what was said in the meeting**. Check every rule against the project's spec or documentation: presenters make mistakes or describe old versions.
- Record each video with the role that actually does that process (user, admin…).

### 3. Prepare the recording environment (never real data, never prod)

- Use a **production build** of the app: no dev overlays, and no on-demand compilation, which freezes the picture. Run it against a **local database with fictitious data**, with email in capture mode or disabled.
- Give test personas a known password (`project.setup()`). Sign in off camera and record already logged in, except for a welcome chapter that shows the login.
- If the app has numbers computed by a scheduled job, **run the job by hand** before recording, or the screens show zeros.
- Set the Playwright Chrome's region for the audience (date formats): see TIPS.md.

### 4. Explore before writing

- Screenshot every screen per persona and write **probes** (`engine/probe.mjs`) for every dialog: open it and read its texts and roles, **without confirming anything that mutates data**. That gives you the exact accessible names for selectors.
- Write down in `NOTES.md` which records each chapter uses and which it mutates (create, pay, cancel…). A chapter that mutates data **is not idempotent**: re-recording it needs a different record.

### 5. Write the chapters

Format (see `projects/example/chapters/01-todos.mjs`):

```js
export default {
  id: '03-new-item', file: '03 - Creating an item', persona: 'user',
  card: { kicker: 'Series · 3 of 8', title: 'Creating an item', sub: 'From the form to a saved item' },
  cardHold: 3.5,                       // seconds of title card before the first step
  steps: [
    { say: 'Narrated text…', do: async (h) => { await h.goto('/x'); await h.click(h.page.getByRole('button', { name: 'Save' })); } },
    { say: '…', at: 1.5, gap: 0.45 },  // at: delay the action within the paragraph; gap: silence after it
  ],
};
```

Helpers (`h`): `goto`, `click`, `type`, `move`, `moveTo`, `scroll`, `select`, `highlight(loc | [locs], ms)` (an orange box that dims everything else; with several locators, their union), `sleep`, `h.page` and `h.project`.

Narration rules:

- Paragraphs of 1 to 3 sentences, in the second person.
- Name buttons and screens exactly as they appear. Never say anything the screen contradicts.
- Spell out acronyms the TTS mispronounces ("A C H").
- Actions go **inside** their paragraph's time. If an action runs a bit longer than the voice, a short silence is fine. If it runs much longer, lengthen the text or split the step.

### 6. Record

- `node engine/run.mjs <project> <id>`. To record several chapters in parallel, launch separate processes (`(node engine/run.mjs p 02 > build/log-02.txt 2>&1 &)`), in batches of ~4 on a 16 GB machine.
- A failing step leaves `build/<id>/fail-step-<n>.png` and stops that chapter. Fix the selector and re-record **only that chapter**: TTS is cached.
- Before re-recording a chapter that mutates data, check the state and switch the target record if needed.

### 7. Review

- Make a contact sheet of each video (`ffmpeg … tile`, in TIPS.md) and look at its last frame. Does the screen show what the voice says? Are there loading screens, dialogs that didn't open, clicks that went somewhere else?
- The agent can't hear the audio: ask the user to check the voice.

### 8. Deliver and clean up

- `node engine/script.mjs <project>` writes `SCRIPT.md` with the start time of each paragraph, to read over the silent version.
- Stop the recording server and remove whatever you left in the app's checkout. Report which local data changed and which system settings you touched (e.g. `defaults write`).
- If the final voice will be a human or a voice clone, the silent video plus `SCRIPT.md` are enough. The engine accepts another TTS: swap `tts()` in `engine/lib.mjs`.

## New project

1. Create `projects/<new>/`, ideally its own private repo cloned there, by copying `projects/example/`. In `project.mjs`, set:
   - `appUrl`, `outDir`, `viewport`, `personas`, `setup()` and `login()`;
   - `appDir`, if you want to use the app's own Playwright instead of this repo's;
   - `openaiKeyFile`, if the key does not come from `OPENAI_API_KEY`.
2. Test the pipeline without the app with `00-smoke` and `WV_OUT=<temp folder>`.
3. Follow the process from step 1. Project-specific notes go in its `NOTES.md`. Anything useful for every project goes in TIPS.md, without client data.

## Security and privacy

- Never record against prod or with real customer data, even if the local app has it.
- The OpenAI key is read from `OPENAI_API_KEY` or from the `openaiKeyFile` file. It never goes into the repo or the output, and it is never printed.
- `build/` (storage states with session cookies, raw videos) is git-ignored. Final videos are not committed either.
