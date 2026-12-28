// TAKES A MODEL OR A PICTURE OUT OF THE GAME, WHOLE (2026-12-27): its files, their lighter copies and the copies a
// computer and a phone load, its entry in the manifest, its line in src/core/first-files.json (or every start asks for a
// file that is not there), its row in scripts/assets.config.mjs and in CREDITS.md where each is a line by itself.
//   node scripts/forget.mjs                 what lies in public/assets/models and tex that neither the manifest nor the code names
//   node scripts/forget.mjs <id ...>        what would go, and who still names it (nothing is touched)
//   node scripts/forget.mjs <id ...> --write
// It refuses an id that the game, the server, a test or a page still names. A name put together from pieces
// (`${gun}_fp`) it cannot see: look for those first. What is left to do by hand is said at the end.
// assets-src/ is never touched: a model can be brought in again from there.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './reads.mjs';

const at = (f) => path.join(ROOT, f), read = (f) => fs.readFileSync(at(f), 'utf8'), MANIFEST = 'public/assets/manifest.json', FIRST = 'src/core/first-files.json';
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--')), write = process.argv.includes('--write');
const manifest = JSON.parse(read(MANIFEST)), kept = execFileSync('git', ['ls-files', 'public/assets'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((f) => f && fs.existsSync(at(f)));
const kb = (list) => Math.round(list.reduce((s, f) => s + fs.statSync(at(f)).size, 0) / 1024);
/** a file and the copies made of it, each named after it and a version: lean/512-256k/models/<name>.<version>.glb */
const withCopies = (f) => {
  const { dir, name, ext } = path.posix.parse(f), sub = path.posix.basename(dir);
  return kept.filter((k) => k === f || (k.startsWith('public/assets/lean/') && path.posix.basename(path.posix.dirname(k)) === sub && k.endsWith(ext) && path.posix.basename(k).replace(/\.[0-9a-f]{10}\.\w+$/, '') === name));
};

if (!ids.length) {
  const text = [MANIFEST, 'public/assets/trees/trees.json'].map(read).join('');
  // (the bunker's posters and its painted marks are asked for by the code itself, and are in no manifest)
  const asked = (f) => spawnSync('git', ['grep', '-qF', '-e', path.posix.basename(f), '--', 'src', 'server', 'tools', 'index.html', `:!${FIRST}`], { cwd: ROOT }).status === 0;
  const loose = kept.filter((f) => /^public\/assets\/(models|tex)\/[^/]+$/.test(f) && !text.includes(f.slice('public/'.length)) && !asked(f)).flatMap(withCopies);
  console.log(loose.length ? `${loose.map((f) => `  ${f}`).join('\n')}\n${loose.length} files, ${kb(loose)} KB` : 'nothing lies there that neither the manifest nor the code knows');
  process.exit();
}

let refused = 0;
const gone = new Set(), hand = [];
for (const id of ids) {
  const model = manifest.models[id], tex = manifest.textures[id];
  const loose = !model && !tex && kept.filter((f) => new RegExp(`^public/assets/(models|tex|fx)/${id}\\.\\w+$`).test(f));
  if (!model && !tex && !loose.length) throw new Error(`${id}: no model, picture or loose file is called that`);
  // (a word in a comment is told too: it is a line to be put right)
  const look = spawnSync('git', ['grep', '-nwF', '-e', id, '--', 'src', 'server', 'api', 'arena', 'tools', 'test', 'index.html', `:!${FIRST}`, ':!src/core/model-light.ts'], { cwd: ROOT, encoding: 'utf8' }), named = look.stdout.split('\n').filter(Boolean);
  const inCode = named.filter((l) => !/^[^:]+:\d+:\s*(\/\/|\*|\/\*)/.test(l));
  const files = (model ? [model.url, model.hi, ...model.lods.map((l) => l.url)] : tex ? Object.values(tex) : loose.map((f) => f.slice('public/'.length))).filter(Boolean).flatMap((f) => withCopies(`public/${f}`));
  console.log(`${id}: ${files.length} files, ${kb(files)} KB${inCode.length ? `; STILL NAMED:\n  ${inCode.map((l) => l.slice(0, 160)).join('\n  ')}` : ''}`);
  if (inCode.length) { refused++; continue; }
  hand.push(...named.map((l) => `a comment names ${id}: ${l.slice(0, 140)}`));
  files.forEach((f) => gone.add(f));
  delete manifest.models[id];
  delete manifest.textures[id];
}
if (refused || !write) {
  console.log(refused ? 'nothing touched: take those uses out first' : `nothing touched: ${gone.size} files, ${kb([...gone])} KB, with --write`);
  process.exit(refused ? 1 : 0);
}
for (const f of gone) fs.rmSync(at(f));
fs.writeFileSync(at(MANIFEST), JSON.stringify(manifest, null, 1));
/** the lines of a file that say something of what is gone taken out, its line ends as they were */
const lines = (f, out) => fs.writeFileSync(at(f), read(f).split(/(?<=\n)/).filter((l) => !out(l)).join(''));
lines(FIRST, (l) => [...gone].some((g) => l.includes(`"${g.slice('public/'.length)}"`)));
JSON.parse(read(FIRST));
for (const id of ids) {
  const row = new RegExp(`^  ${id}: \\{.*\\},\\s*(//.*)?$`), config = read('scripts/assets.config.mjs');
  if (config.split(/\r?\n/).some((l) => row.test(l))) lines('scripts/assets.config.mjs', (l) => row.test(l.replace(/\r?\n$/, '')));
  else if (new RegExp(`^  ${id}: `, 'm').test(config)) hand.push(`${id}: its row in scripts/assets.config.mjs is several lines long, and its credit in CREDITS.md names it otherwise`);
  if (new RegExp(`polyhaven\\.com/a/${id}\\)`).test(read('CREDITS.md'))) lines('CREDITS.md', (l) => l.includes(`polyhaven.com/a/${id})`));
  else hand.push(`${id}: no line of CREDITS.md is found by its name`);
}
console.log(`${gone.size} files gone.${hand.length ? `\nBY HAND:\n  ${hand.join('\n  ')}` : ''}`);
