# TIPS: discoveries and pitfalls

Lessons from real series. Each item says what happened and what to do. Add yours at the end of the right section, **without data or business rules from any client**: this repo is public.

## Transcribing the meeting

- **A wrong `--language` gives you a translation.** If the meeting is in English and you ask for `es`, Whisper returns a translation, and a bad one: domain terms become unrecognizable. Confirm the language before transcribing everything: ask, or try one minute.
- **Hallucinations in silences.** Whisper invents sentences over stretches with no speech ("Subtitles by the Amara.org community", the same sentence repeated every 30 s before the meeting starts). Ignore whatever falls inside long silences.
- **Sometimes only the screen-sharer's voice was recorded**, without anyone else's questions. Answers without their question make sense from context: don't invent the question.
- **What was said in the meeting is not the truth.** Presenters make mistakes or describe an old version. Check every rule in the script against the current spec.
- Meetings contain things that **must not appear** in a video: passwords said out loud, the participants' faces, browser tabs. That's why everything is re-recorded instead of cutting the meeting.

## Seeing what's in a long video without watching it all

```bash
# a frame at every scene change (threshold 0.08 works for screen recordings)
ffmpeg -i in.mp4 -vf "select='gt(scene,0.08)',scale=480:-1" -vsync vfr frames/f_%04d.jpg
# contact sheet: one frame every 7 s, 6×4
ffmpeg -i out.mp4 -vf "fps=1/7,scale=360:-1,tile=6x4" -frames:v 1 sheet.jpg
# a single frame (e.g. the end, to see where the screen ended up)
ffmpeg -ss 90 -i out.mp4 -frames:v 1 -vf scale=720:-1 last.jpg
```

Note: `showinfo` (for scene timestamps) logs at the `info` level; with `-v error` it prints nothing.

## Sync and assembly

- **Narration first, actions inside the paragraph's time.** That's what makes editing unnecessary. Each step lasts `max(audio + gap, action)`. The engine prints `narr` and `action` per step: if `action` is much longer than `narr`, there will be a long silence. Lengthen the text or speed up the action (typing `delay`, `sleep`).
- The title card needs **`cardHold`** (3.5 s). If the first step navigates right away, the card lasts a fraction of a second and looks like a glitch.
- **The first frames come out scaled down inside a grey frame** if the page hasn't navigated yet: an artifact of new-headless with `recordVideo`. The engine does `goto('about:blank')` before the title card's `setContent`. Don't remove it.
- `loudnorm=I=-16:TP=-1.5:LRA=11` on the narration track keeps loudness even across chapters.
- x264 with `-tune stillimage -crf 18` keeps UI text sharp at about 5 MB per minute. `-preset medium` is enough; `slow` takes much longer when recording in parallel.
- **Recording runs in real time: keep the machine awake.** A 10-minute chapter recorded while the Mac idled into sleep had a 9-minute hole between two steps (the timeline faithfully recorded the late start). The engine now aborts when a wait oversleeps by more than 2 s. Hold `caffeinate -i` or a no-sleep lease for long recordings.
- If an `.mp4` says `moov atom not found`, it's still being written: wait for `DONE`.

## Headless Chrome

- **The recording has no cursor.** The engine injects one (SVG) that follows `mousemove` and ripples on every click. To show it moving, clicks go through `h.click`, which **glides** the mouse with easing before clicking. A direct `locator.click()` teleports the cursor.
- **Modal dialogs cover the cursor**, because they live in the top layer. So the cursor is a `popover="manual"` that is re-shown (`hidePopover` + `showPopover`) while a dialog is open, to stay on top. Highlights do the same.
- **The headless shell has no PDF viewer**: an `<iframe>` with a PDF blob renders blank. Use `chromium.launch({ channel: 'chromium' })` (full Chromium in new-headless mode), which has one. `launch()` already does this.
- **On macOS, the `<input type=date>` format follows the system region**, not `--lang` or Playwright's `locale`. With a non-US region (e.g. `en_GB`, `es_ES`), dates show as `dd/mm/yyyy`. Playwright won't accept `-AppleLocale en_US` as an argument (it treats it as a URL), so set it per app domain:
  ```bash
  defaults write chrome-headless-shell AppleLocale en_US
  for d in com.google.chrome.for.testing com.google.chrome.for.testing.helper com.google.chrome.for.testing.helper.renderer; do defaults write $d AppleLocale en_US; done
  ```
  The helpers need it **too**, because the renderer is what formats the date. It only affects the test Chrome, and `defaults delete <domain> AppleLocale` undoes it. Tell the user it's set.
- The viewport sets the video size. A small app in 1440×900 looks lost in the middle: lower the viewport (e.g. 960×600, as in `example`). For a dense desktop app, 1440×900 works well.
- The video starts when the page is created: timeline times are measured from there.

## Selectors that failed (and what replaced them)

- `getByText('X').first()` can pick a **hidden** element (an option of a closed menu), and then the visible `waitFor` times out at 15 s. Use `.filter({ visible: true }).first()`, or scope it (`getByRole('table').getByText(...)`).
- `getByRole('main').getByRole('button', …)` missed buttons that were on screen: the page had no `<main>` where expected. `getByText('Send now', { exact: true }).filter({ visible: true })` worked.
- An XPath ancestor (`xpath=ancestor::div[2]`) can resolve to two elements and fail strict mode. Add `.first()`.
- **`.or()` can click the wrong element**: `getByRole('tab', { name: 'X' }).or(getByRole('link', { name: 'X' }))` hit the sidebar link instead of the tab, and the narration ended up describing another screen. Scope to the container.
- Custom selects (a `role=combobox` button plus a hidden `<select>`) open by clicking the button, and the option is picked with `getByRole('option', { name })`. Toggles can be `role=switch` or `role=checkbox`: try both with a **scoped** `.or()`.
- For date inputs, `h.click` the field and then `fill('2027-01-15')` (ISO). Typing digit by digit depends on the regional format.

## Data and state

- **A chapter that mutates data is not idempotent.** Re-recording "send record X back" fails if X was already sent back. Before re-recording, check the state and pick another record. Write down in `NOTES.md` what each chapter uses and changes.
- Recording in parallel is safe when chapters touch **different records**. If one changes something another shows, work out when each happens, or record them in order.
- Derived numbers computed by a scheduled job show zero unless you run the job. App test servers often disable the cron secret on purpose: write your own launcher that starts the same build with a local secret.
- Use the app's email capture mode: sends, re-sends and follow-ups really run, and nothing leaves.

## TTS (OpenAI)

- `gpt-4o-mini-tts` with tone `instructions` ("calm, friendly product walkthrough… like a colleague showing the tool, no salesy tone") and the `cedar` voice worked very well. It costs cents per series.
- The cache, keyed by a hash of (model, voice, instructions, text), makes re-recording free. Changing the instructions or the voice invalidates the whole cache, which is what you want.
- Write acronyms as they're spoken ("A C H"), and long amounts or dates in words ("sixty thousand dollars").
- 429/5xx errors are retried with backoff (already in `tts()`).

## Time and ways of working

- **Ask how much time is available up front.** Once, 11 chapters and an exhaustive exploration were planned, and halfway through the user said there were 35 minutes left. It was cut to 8 chapters with simple actions, recorded in two parallel batches of 4, and it fit.
- The biggest time saver: write a chapter and **launch it right away in the background** while you write the next one. Failures show up in the first minute.
- Send the user short updates while you work.
- 8 headless Chromes + the server + ffmpeg on a 16 GB Mac work fine (34 % of memory stayed free).
