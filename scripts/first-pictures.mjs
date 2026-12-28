// The small copies of the walls', roofs', barks' and ground's pictures that a start comes with: 512 a side for colour,
// 256 for relief and roughness, about a fifteenth of the bytes. The files themselves were 55 of the 134 MB in front of
// the menu (2026-12-27, the owner: "the initial load in time is still taking forever"); they are sent for behind the
// menu and take the small ones' place there (src/core/full-later.ts, src/world/ground-pictures.ts).
//
// Each copy is named by the version of the file it was made from, as the lean copies are (scripts/lean.mjs): a picture
// changed and not run through this again is loaded whole from the first, never with an old copy.
//
//   node scripts/first-pictures.mjs [--force]      after a picture of the manifest's `textures` is brought in or changed
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve('public/assets'), OUT = path.join(ROOT, 'first'), force = process.argv.includes('--force');
const COLOUR = 512, OTHER = 256;
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

/** every picture that has a small copy, and how long its longest side is */
const list = new Map();
for (const t of Object.values(manifest.textures)) list.set(t.diff, COLOUR).set(t.nor, OTHER).set(t.arm, OTHER);
// (the birch's bark, which is no set of the manifest's. Not the leaves: what is cut out of a picture is cut otherwise from a small one)
list.set('assets/trees/birch_color.webp', COLOUR);
for (const s of ['normal', 'roughness', 'ao']) list.set(`assets/trees/birch_${s}.webp`, OTHER);

const kept = new Set();
let made = 0, from = 0, to = 0;
for (const [rel, most] of list) {
  const file = path.resolve('public', rel), bytes = fs.readFileSync(file);
  const v = createHash('sha1').update(bytes).digest('hex').slice(0, 10);
  const out = path.join(OUT, `${rel.slice('assets/'.length).replace(/\.\w+$/, '')}.${v}.webp`);
  kept.add(out);
  if (force || !fs.existsSync(out)) {
    const small = await sharp(bytes).resize({ width: most, height: most, fit: 'inside', withoutEnlargement: true }).webp({ quality: most === COLOUR ? 80 : 86, effort: 6 }).toBuffer();
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, small);
    made++;
  }
  from += bytes.length;
  to += fs.statSync(out).size;
}
// (and the copies of files that have changed since)
let gone = 0;
const walk = (dir) => {
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    const at = path.join(dir, f.name);
    if (f.isDirectory()) walk(at);
    else if (!kept.has(at)) (fs.rmSync(at), gone++);
  }
};
walk(OUT);
console.log(`${list.size} pictures, ${(from / 1e6).toFixed(1)} MB: small copies of ${(to / 1e6).toFixed(1)} MB (${made} made, ${gone} old ones taken away)`);
