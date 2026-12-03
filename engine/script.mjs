// node engine/script.mjs <project>  →  <outDir>/SCRIPT.md: every chapter's narration with the second it
// starts in the recorded video, to read aloud over the silent version.
const [name] = process.argv.slice(2);
process.env.WV_PROJECT = name;
const { BUILD, ROOT, PROJECT_DIR, project, fmt } = await import('./lib.mjs');
const { readFileSync, writeFileSync, existsSync } = await import('node:fs');
const { join } = await import('node:path');
const { pathToFileURL } = await import('node:url');
let md = `# Script · ${project.title ?? name}\n\n` +
  `Every chapter has an AI-voiced video (\`NN - ….mp4\`) and a **silent** version in \`silent/\`. ` +
  `To record it with your own voice: play the silent video, read each paragraph when the clock reaches its time, and record the audio in one take. ` +
  `The on-screen action lasts as long as the AI voice, so reading at a similar pace is enough.\n`;
for (const id of project.chapters) {
  const ch = (await import(pathToFileURL(join(PROJECT_DIR, 'chapters', `${id}.mjs`)).href)).default;
  const tl = join(BUILD, id, 'timeline.json');
  const t = existsSync(tl) ? JSON.parse(readFileSync(tl, 'utf8')) : null;
  md += `\n---\n\n## ${ch.file}\n\n*${ch.card?.sub ?? ch.subtitle ?? "—"}*${t ? ` · duration ${fmt(t.total)}` : ''}\n\n| Time | Text |\n|---|---|\n`;
  ch.steps.forEach((s, i) => { if (s.say) md += `| ${t ? fmt(t.timeline[i].start) : '—'} | ${s.say.replace(/\|/g, '\\|')} |\n`; });
}
writeFileSync(join(ROOT, 'SCRIPT.md'), md);
console.log(join(ROOT, 'SCRIPT.md'));
