// Explore before scripting: node engine/probe.mjs <project> <persona|-> <probe-file.mjs>
// The probe file exports default async ({ page, shot, f, APP }) => { ... }. Screenshots land in
// projects/<project>/build/explore/. Use it to learn labels, dialogs and states WITHOUT confirming
// anything that mutates data.
const [name, persona, file] = process.argv.slice(2);
process.env.WV_PROJECT = name;
const { launch, storageFor, APP, VIEW, BUILD, project } = await import('./lib.mjs');
const { mkdirSync } = await import('node:fs');
const { resolve } = await import('node:path');
const { pathToFileURL } = await import('node:url');
mkdirSync(`${BUILD}/explore`, { recursive: true });
if (project.setup) await project.setup();
const browser = await launch();
const state = persona && persona !== '-' ? await storageFor(browser, persona) : undefined;
const ctx = await browser.newContext({ viewport: VIEW, storageState: state, locale: project.locale ?? 'en-US', timezoneId: project.timezone ?? 'America/New_York' });
const page = await ctx.newPage();
let n = 0;
const shot = async (label, fullPage = false) => { await page.waitForTimeout(400); const p = `${BUILD}/explore/probe-${String(++n).padStart(2, '0')}-${label}.png`; await page.screenshot({ path: p, fullPage }); console.log('shot', p); };
const f = (s) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s*\\*)?$`);
try { await (await import(pathToFileURL(resolve(file)).href + `?${Date.now()}`)).default({ page, shot, f, APP }); }
catch (e) { console.error('ERR', e.message); await shot('error'); }
await browser.close();
