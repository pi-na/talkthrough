// Narration-driven screen recorder (see CLAUDE.md).
// Each chapter is a list of steps { say, do?, at?, gap? }. The narration of every step is
// generated with OpenAI TTS FIRST; then a headless browser runs the step's actions while the
// clock advances by the narration's length. Voice and picture are in sync by construction,
// with no editing: the timeline written during the recording places each audio clip.
//
// The project is chosen with WV_PROJECT=<name> (a folder in projects/); its project.mjs gives
// the app, the personas, the login, the voice and the output folder.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = dirname(HERE);
const NAME = process.env.WV_PROJECT;
if (!NAME) throw new Error('set WV_PROJECT=<folder in projects/>');
export const PROJECT_DIR = join(REPO, 'projects', NAME);
export const project = (await import(pathToFileURL(join(PROJECT_DIR, 'project.mjs')).href)).default;

// Playwright comes from this repo's node_modules, or from the app's own copy when the project sets
// appDir (same version its e2e use, browsers already installed).
const require = createRequire(join(project.appDir ?? REPO, 'package.json'));
const loadPlaywright = () => { try { return require('@playwright/test'); } catch { return require('playwright'); } };
export const { chromium } = loadPlaywright();
export const appRequire = require;

/** Full Chrome for Testing in new-headless mode (has the PDF viewer; the headless shell does not). */
export const launch = () => chromium.launch({ channel: 'chromium', headless: true, args: ['--lang=en-US', '--force-color-profile=srgb', '--hide-scrollbars'] });

export const BUILD = join(PROJECT_DIR, 'build');
export const ROOT = process.env.WV_OUT ?? project.outDir;
export const APP = process.env.APP_URL ?? project.appUrl;
export const VIEW = project.viewport ?? { width: 1440, height: 900 };
export const PERSONAS = project.personas ?? {};

export const VOICE = process.env.TTS_VOICE ?? project.voice ?? 'cedar';
export const TTS_MODEL = project.ttsModel ?? 'gpt-4o-mini-tts';
export const TTS_INSTRUCTIONS = project.ttsInstructions ??
  'Warm, clear and unhurried product walkthrough narrator, like a colleague showing the tool. Natural American English.';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Signs a persona in once (outside the recording) and returns its storage state file. */
export async function storageFor(browser, persona) {
  mkdirSync(BUILD, { recursive: true });
  const file = join(BUILD, `state-${persona}.json`);
  const ctx = await browser.newContext({ viewport: VIEW });
  const page = await ctx.newPage();
  await project.login(page, persona, { APP });
  await ctx.storageState({ path: file });
  await ctx.close();
  return file;
}

// ---------- TTS -----------------------------------------------------------------

function key() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  if (project.openaiKeyFile) return readFileSync(project.openaiKeyFile, 'utf8').trim();
  throw new Error('set OPENAI_API_KEY (or openaiKeyFile in project.mjs)');
}

export function duration(file) {
  return parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
}

export async function tts(text) {
  const dir = join(BUILD, 'tts');
  mkdirSync(dir, { recursive: true });
  const h = createHash('sha1').update(`${TTS_MODEL}|${VOICE}|${TTS_INSTRUCTIONS}|${text}`).digest('hex').slice(0, 16);
  const file = join(dir, `${h}.mp3`);
  if (!existsSync(file)) {
    for (let attempt = 1; ; attempt++) {
      const res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: TTS_MODEL, voice: VOICE, input: text, instructions: TTS_INSTRUCTIONS, response_format: 'mp3' }),
      });
      if (res.ok) {
        writeFileSync(`${file}.tmp`, Buffer.from(await res.arrayBuffer()));
        renameSync(`${file}.tmp`, file);
        break;
      }
      if (attempt >= 3) throw new Error(`TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
      await sleep(2000 * attempt);
    }
  }
  return { file, dur: duration(file) };
}

// ---------- fake cursor + annotations --------------------------------------------

const CURSOR_SCRIPT = `(() => {
  if (window.__curInstalled) return; window.__curInstalled = true;
  const install = () => {
    const c = document.createElement('div');
    c.id = '__cur';
    try { c.popover = 'manual'; } catch {}
    c.style.cssText = 'position:fixed;inset:auto;left:0;top:0;margin:0;padding:0;border:0;background:transparent;width:26px;height:26px;overflow:visible;z-index:2147483647;pointer-events:none;';
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L14.6 22.6 L11.2 15.3 L18 15.3 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    let pos = { x: -60, y: -60 };
    try { const s = sessionStorage.getItem('__curpos'); if (s) pos = JSON.parse(s); } catch {}
    const place = (x, y) => { c.style.transform = 'translate(' + (x - 3) + 'px,' + (y - 2) + 'px)'; pos = { x, y }; };
    const lift = () => { try { if (c.matches(':popover-open')) c.hidePopover(); c.showPopover(); } catch {} };
    lift(); place(pos.x, pos.y);
    document.addEventListener('mousemove', (e) => { place(e.clientX, e.clientY); if (document.querySelector('dialog[open], [role=dialog], [popover]:popover-open:not(#__cur)')) lift(); }, true);
    window.addEventListener('pagehide', () => { try { sessionStorage.setItem('__curpos', JSON.stringify(pos)); } catch {} });
    document.addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.style.cssText = 'position:fixed;left:' + (e.clientX - 18) + 'px;top:' + (e.clientY - 18) + 'px;width:36px;height:36px;border-radius:50%;background:rgba(245,158,11,.45);z-index:2147483646;pointer-events:none;transform:scale(.3);transition:transform .35s ease-out,opacity .45s ease-out;';
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.4)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 600);
      lift();
    }, true);
  };
  if (document.documentElement) install(); else document.addEventListener('DOMContentLoaded', install);
})();`;

export function helpers(page) {
  const h = {
    page,
    pos: { x: 720, y: 450 },
    sleep,
    async moveTo(x, y, ms = 650) {
      const from = { ...h.pos };
      const n = Math.max(8, Math.round(ms / 16));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
        await sleep(14);
      }
      h.pos = { x, y };
    },
    async box(loc) {
      await loc.waitFor({ state: 'visible', timeout: 15000 });
      await loc.scrollIntoViewIfNeeded();
      const b = await loc.boundingBox();
      if (!b) throw new Error('no bounding box');
      return b;
    },
    async move(loc, ms) {
      const b = await h.box(loc);
      await h.moveTo(b.x + Math.min(b.width / 2, 60), b.y + b.height / 2, ms);
    },
    async click(loc, { pause = 180 } = {}) {
      await h.move(loc);
      await sleep(pause);
      await loc.click();
      await sleep(250);
    },
    async type(loc, text, { delay = 45 } = {}) {
      await h.click(loc);
      await loc.pressSequentially(text, { delay });
      await sleep(200);
    },
    async select(loc, label) {
      await h.move(loc);
      await sleep(200);
      await loc.selectOption({ label });
      await sleep(300);
    },
    async scroll(dy, ms = 900) {
      const n = Math.max(6, Math.round(ms / 30));
      for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dy / n); await sleep(30); }
      await sleep(250);
    },
    async highlight(loc, ms = 2200, pad = 6) {
      // one locator, or several: the box is their union (e.g. a row of cards)
      const locs = Array.isArray(loc) ? loc : [loc];
      const boxes = [];
      for (const l of locs) boxes.push(await h.box(l));
      const x1 = Math.min(...boxes.map((b) => b.x)), y1 = Math.min(...boxes.map((b) => b.y));
      const x2 = Math.max(...boxes.map((b) => b.x + b.width)), y2 = Math.max(...boxes.map((b) => b.y + b.height));
      const b = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
      await page.evaluate(({ b, ms, pad }) => {
        const d = document.createElement('div');
        try { d.popover = 'manual'; } catch {}
        d.style.cssText = 'position:fixed;inset:auto;margin:0;padding:0;background:transparent;left:' + (b.x - pad) + 'px;top:' + (b.y - pad) + 'px;width:' + (b.width + 2 * pad) + 'px;height:' + (b.height + 2 * pad) + 'px;border:3px solid #f59e0b;border-radius:10px;box-shadow:0 0 0 4000px rgba(15,23,42,.18);z-index:2147483640;pointer-events:none;opacity:0;transition:opacity .3s;';
        document.documentElement.appendChild(d);
        try { d.showPopover(); const c = document.getElementById('__cur'); if (c) { c.hidePopover(); c.showPopover(); } } catch {}
        requestAnimationFrame(() => (d.style.opacity = '1'));
        setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 400); }, ms);
      }, { b, ms, pad });
    },
    async goto(path) {
      await page.goto(`${APP}${path}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    },
  };
  return h;
}

// ---------- title / end cards ---------------------------------------------------

export function cardHtml({ kicker, title, sub }) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html{background:#0b1120}html,body{margin:0;min-height:100vh;height:100%;font-family:-apple-system,BlinkMacSystemFont,"Inter","Segoe UI",sans-serif;}
  body{display:flex;align-items:center;justify-content:center;background:radial-gradient(1200px 700px at 30% 20%,#1e3a5f 0%,#0f172a 60%,#0b1120 100%);color:#f8fafc}
  .w{max-width:1000px;padding:0 80px}
  .k{font-size:22px;letter-spacing:.18em;text-transform:uppercase;color:#f59e0b;font-weight:600;margin-bottom:22px}
  .t{font-size:64px;font-weight:700;line-height:1.08;letter-spacing:-.02em}
  .s{margin-top:26px;font-size:26px;line-height:1.45;color:#cbd5e1;font-weight:400}
  </style></head><body><div class="w"><div class="k">${kicker}</div><div class="t">${title}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div></body></html>`;
}

// ---------- the recorder --------------------------------------------------------

export async function record(chapter, { persona } = {}) {
  const outDir = join(BUILD, chapter.id);
  mkdirSync(outDir, { recursive: true });

  // 1. narration first: every step's duration is known before the browser starts
  const steps = [];
  for (const s of chapter.steps) steps.push({ ...s, audio: s.say ? await tts(s.say) : null });
  console.log(`[${chapter.id}] narration ready: ${steps.reduce((a, s) => a + (s.audio?.dur ?? 0), 0).toFixed(1)}s`);

  const browser = await launch();
  const who = persona ?? chapter.persona;
  const state = who ? await storageFor(browser, who) : undefined;

  if (chapter.prepare) await chapter.prepare({ browser, state });

  const ctx = await browser.newContext({
    viewport: VIEW, deviceScaleFactor: 1, storageState: state,
    recordVideo: { dir: outDir, size: VIEW },
    locale: project.locale ?? 'en-US', timezoneId: project.timezone ?? 'America/New_York', colorScheme: 'light',
  });
  await ctx.addInitScript(CURSOR_SCRIPT);
  const page = await ctx.newPage();
  const t0 = Date.now();
  const h = helpers(page);
  h.chapter = chapter;
  h.project = project;
  // A real navigation first: without it, new-headless records the first frames scaled down in a grey frame.
  await page.goto('about:blank');
  if (chapter.card) {                  // card: null = no title card (e.g. a deck whose cover is slide 1)
    await page.setContent(cardHtml(chapter.card));
    await sleep((chapter.cardHold ?? 3.5) * 1000);
  }

  const timeline = [];
  for (const [i, s] of steps.entries()) {
    const start = (Date.now() - t0) / 1000;
    const dur = s.audio?.dur ?? 0;
    const minEnd = start + dur + (s.gap ?? 0.45);
    const act = (async () => {
      if (s.at) await sleep(s.at * 1000);
      if (s.do) await s.do(h);
    })();
    try {
      await act;
    } catch (e) {
      await page.screenshot({ path: join(outDir, `fail-step-${i}.png`) }).catch(() => {});
      await ctx.close(); await browser.close();
      throw new Error(`[${chapter.id}] step ${i} ("${(s.say ?? '').slice(0, 50)}…") failed: ${e.message}`);
    }
    const now = (Date.now() - t0) / 1000;
    if (now < minEnd) await sleep((minEnd - now) * 1000);
    const overslept = (Date.now() - t0) / 1000 - Math.max(now, minEnd);
    if (overslept > 2) {               // a sleep that took far longer than asked: the machine slept or froze
      await ctx.close(); await browser.close();
      throw new Error(`[${chapter.id}] step ${i}: the clock jumped ${overslept.toFixed(0)}s (machine asleep?). Keep it awake (caffeinate / a no-sleep lease) and re-record.`);
    }
    timeline.push({ i, start, dur, say: s.say ?? '', audio: s.audio?.file ?? null, end: (Date.now() - t0) / 1000 });
    console.log(`[${chapter.id}] step ${i} @${start.toFixed(1)}s (${dur.toFixed(1)}s narr, ${(now - start).toFixed(1)}s action)`);
  }
  await sleep(600);
  const total = (Date.now() - t0) / 1000;
  const video = page.video();
  await ctx.close();
  const raw = await video.path();
  await browser.close();
  writeFileSync(join(outDir, 'timeline.json'), JSON.stringify({ total, timeline }, null, 2));
  return { raw, timeline, total, outDir };
}

// ---------- assembly ------------------------------------------------------------

function srtTime(t) {
  const ms = Math.round(t * 1000);
  const hh = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const mm = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const ss = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  return `${hh}:${mm}:${ss},${String(ms % 1000).padStart(3, '0')}`;
}

function cues(timeline) {
  // split each step's narration into sentences, timed by character share
  const out = [];
  for (const s of timeline) {
    if (!s.say) continue;
    const parts = s.say.match(/[^.!?]+[.!?]+["')]*\s*|[^.!?]+$/g).map((x) => x.trim()).filter(Boolean);
    const chars = parts.reduce((a, p) => a + p.length, 0);
    let t = s.start;
    for (const p of parts) {
      const d = (s.dur * p.length) / chars;
      out.push({ start: t, end: t + d, text: p });
      t += d;
    }
  }
  return out;
}

export function assemble({ chapter, raw, timeline, total }, finalDir) {
  mkdirSync(finalDir, { recursive: true });
  const outDir = join(BUILD, chapter.id);
  const name = chapter.file;
  const withAudio = timeline.filter((s) => s.audio);
  // narration track: every clip delayed to the moment its step started
  const inputs = withAudio.flatMap((s) => ['-i', s.audio]);
  const filters = withAudio.map((s, k) => `[${k}:a]aresample=48000,adelay=${Math.round(s.start * 1000)}:all=1[a${k}]`);
  const mix = `${withAudio.map((_, k) => `[a${k}]`).join('')}amix=inputs=${withAudio.length}:normalize=0:dropout_transition=0,apad,atrim=0:${total.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11[out]`;
  const narr = join(outDir, 'narration.m4a');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', [...filters, mix].join(';'), '-map', '[out]', '-c:a', 'aac', '-b:a', '160k', narr]);
  const silent = join(finalDir, 'silent', `${name}_silent.mp4`);
  mkdirSync(dirname(silent), { recursive: true });
  const vf = 'fps=30,format=yuv420p';
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-t', total.toFixed(3), '-vf', vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-tune', 'stillimage', '-an', '-movflags', '+faststart', silent]);
  const voiced = join(finalDir, `${name}.mp4`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', silent, '-i', narr, '-c:v', 'copy', '-c:a', 'copy', '-shortest', '-movflags', '+faststart', voiced]);
  const srt = cues(timeline).map((c, k) => `${k + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
  writeFileSync(join(finalDir, `${name}.srt`), srt);
  return { voiced, silent };
}

export function fmt(t) {
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}
