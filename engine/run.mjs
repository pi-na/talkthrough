// node engine/run.mjs <project> [chapter-id ...]   (no ids = every chapter of project.mjs, in order)
// Records each chapter and assembles <outDir>/<file>.mp4, sin-voz/<file>_sin-voz.mp4 and <file>.srt.
const [name, ...ids] = process.argv.slice(2);
if (!name) { console.error('usage: node engine/run.mjs <project> [chapter-id ...]'); process.exit(2); }
process.env.WV_PROJECT = name;
const { record, assemble, ROOT, PROJECT_DIR, project } = await import('./lib.mjs');
const { pathToFileURL } = await import('node:url');
const { join } = await import('node:path');
if (project.setup) await project.setup();
for (const id of ids.length ? ids : project.chapters) {
  const chapter = (await import(pathToFileURL(join(PROJECT_DIR, 'chapters', `${id}.mjs`)).href + `?${Date.now()}`)).default;
  const rec = await record(chapter);
  const out = assemble({ chapter, ...rec }, ROOT);
  console.log('DONE', out.voiced, rec.total.toFixed(1) + 's');
}
