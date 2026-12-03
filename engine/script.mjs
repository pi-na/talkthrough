// node engine/script.mjs <project>  →  <outDir>/GUION.md: every chapter's narration with the second it
// starts in the recorded video, to read aloud over the silent version.
const [name] = process.argv.slice(2);
process.env.WV_PROJECT = name;
const { BUILD, ROOT, PROJECT_DIR, project, fmt } = await import('./lib.mjs');
const { readFileSync, writeFileSync, existsSync } = await import('node:fs');
const { join } = await import('node:path');
const { pathToFileURL } = await import('node:url');
let md = `# Guion · ${project.title ?? name}\n\n` +
  `Cada capítulo tiene su video con voz de IA (\`NN - ….mp4\`) y una versión **sin voz** en \`sin-voz/\`. ` +
  `Para grabarlo con tu voz: abrí el video sin voz, leé cada párrafo cuando el reloj llega a su minuto y grabá el audio de corrido. ` +
  `La acción en pantalla dura lo mismo que la voz de IA, así que con leer a un ritmo parecido alcanza.\n`;
for (const id of project.chapters) {
  const ch = (await import(pathToFileURL(join(PROJECT_DIR, 'chapters', `${id}.mjs`)).href)).default;
  const tl = join(BUILD, id, 'timeline.json');
  const t = existsSync(tl) ? JSON.parse(readFileSync(tl, 'utf8')) : null;
  md += `\n---\n\n## ${ch.file}\n\n*${ch.card.sub}*${t ? ` · duración ${fmt(t.total)}` : ''}\n\n| Minuto | Texto |\n|---|---|\n`;
  ch.steps.forEach((s, i) => { if (s.say) md += `| ${t ? fmt(t.timeline[i].start) : '—'} | ${s.say.replace(/\|/g, '\\|')} |\n`; });
}
writeFileSync(join(ROOT, 'GUION.md'), md);
console.log(join(ROOT, 'GUION.md'));
