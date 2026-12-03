// Example project: a short walkthrough of Playwright's public TodoMVC demo. No login, no setup.
// Run it with: OPENAI_API_KEY=... node engine/run.mjs example
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

export default {
  title: 'TodoMVC example',
  appUrl: 'https://demo.playwright.dev/todomvc',
  outDir: join(HERE, 'out'),
  viewport: { width: 960, height: 600 },     // small app → small viewport, so it fills the frame
  locale: 'en-US',
  timezone: 'America/New_York',
  voice: 'cedar',
  ttsInstructions: 'Calm, friendly product walkthrough, like a colleague showing the tool. Natural American English, no salesy tone.',
  personas: {},                 // name → whatever login() needs; empty when the app has no login
  chapters: ['01-todos'],
  // async setup() {}           // once per run, before recording (seed data, reset passwords…)
  // async login(page, persona, { APP }) {}   // signs a persona in, off camera
};
