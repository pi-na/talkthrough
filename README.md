# talkthrough 🎙️🖱️

[![Demo: a 33-second walkthrough recorded and narrated by talkthrough](docs/demo.gif)](docs/demo.mp4)

<sub>▶️ This whole video, voice included, came out of [`projects/example`](projects/example/chapters/01-todos.mjs) with one command, no editing. The GIF has no sound: [download the mp4 with voice](https://github.com/pi-na/talkthrough/raw/main/docs/demo.mp4).</sub>

**Narration-first screen recordings.** Write a walkthrough as a list of `{ say, do }` steps; talkthrough voices each line with OpenAI TTS, then drives your app with Playwright *while that line plays*. Voice and picture are in sync by construction: no timeline editing, ever.

- 🖱️ A visible cursor that glides to each button and ripples on click (headless Chrome draws none, so it's injected and kept above modal dialogs).
- 🔦 Spotlight highlights that dim everything else.
- 🎬 Out comes an H.264 `.mp4` with voice, `.srt` subtitles, a silent version and a timed script (to record your own voice over it).

```js
// projects/<name>/chapters/01-todos.mjs
export default {
  id: '01-todos', file: '01 - Managing your to-dos',
  card: { kicker: 'Example', title: 'Managing your to-dos', sub: 'Add, complete and filter' },
  steps: [
    { say: 'To add a task, type it in the box at the top and press Enter.',
      do: async (h) => { await h.type(h.page.getByPlaceholder('What needs to be done?'), 'Book the offsite'); await h.page.keyboard.press('Enter'); } },
  ],
};
```

## Try it

Requires Node 22+, `ffmpeg`/`ffprobe` and an OpenAI API key.

```bash
npm install && npx playwright install chromium
OPENAI_API_KEY=sk-... node engine/run.mjs example      # → projects/example/out/
node engine/script.mjs example                          # timed script (SCRIPT.md)
```

## How it works

1. **Voice first.** Every `say` becomes an audio clip (cached by hash), so each step knows its length before the browser opens.
2. **Record to the clock.** Each step's `do` runs while its clip's duration elapses; a step lasts `max(voice + gap, action)`. The start second of every step goes to `timeline.json`.
3. **Assemble.** ffmpeg drops each clip at its step's second (`adelay` + `amix`, `loudnorm`) over the recording.

Change a sentence → re-record that chapter (a couple of minutes, TTS is cached).

## Docs

- [CLAUDE.md](CLAUDE.md): the full process, written so a coding agent can run a whole series.
- [TIPS.md](TIPS.md): pitfalls and discoveries.

Your own projects go in `projects/<name>/` and are git-ignored; keep each one in its own private repo.
