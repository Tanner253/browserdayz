// The wall, floor and roof pictures by themselves: `node scripts/textures.mjs [<id> ...]` (add --force to make
// them again). Each id is one of TEXTURES in assets.config.mjs, which `npm run assets` fetches with everything
// else; this fetches only the ones named (or, with none named, only those the manifest does not have yet) from
// Poly Haven, makes them the size the game uses, and writes them into the manifest and the credits where the
// whole run would. Nothing else is fetched or rebuilt.

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { TEXTURES } from './assets.config.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SRC = path.join(ROOT, 'assets-src'), OUT = path.join(ROOT, 'public', 'assets');
const FORCE = process.argv.includes('--force');
const UA = { headers: { 'User-Agent': 'dayz-web-slice-asset-pipeline/0.1' } };
const API = 'https://api.polyhaven.com';
const exists = (p) => fs.access(p).then(() => true, () => false);

async function get(url, as) {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, UA);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return as === 'json' ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
    }
  }
}

/**
 * A picture whose broad light and dark patches are taken down by `by` (0 none, 1 all of it), its grain left as it was: across
 * a street a wall of it is one wall, and not a camouflage (2026-12-27).
 */
async function even(picture, by, mid = 0) {
  const { data, info } = await picture.removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width: w, height: h } = info;
  // (blurred over its edges, as it is laid: three copies either way, the middle one kept)
  const wide = await sharp(data, { raw: info }).extend({ top: h >> 2, bottom: h >> 2, left: w >> 2, right: w >> 2, extendWith: 'repeat' }).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const blurred = (r) => sharp(wide.data, { raw: wide.info }).blur(r).extract({ left: w >> 2, top: h >> 2, width: w, height: h }).raw().toBuffer();
  const soft = await blurred(w / 28), less = mid ? await blurred(w / 130) : soft, mean = [0, 0, 0];
  for (let i = 0; i < soft.length; i++) mean[i % 3] += soft[i] / (soft.length / 3);
  // (`mid`: the same for what is a hand across, which at thirty metres is a wall's noise)
  for (let i = 0; i < data.length; i++) data[i] = Math.max(0, Math.min(255, Math.round(data[i] * ((mean[i % 3] + 6) / (soft[i] + 6)) ** by * (mid ? ((soft[i] + 6) / (less[i] + 6)) ** mid : 1))));
  return sharp(data, { raw: info });
}

/**
 * A mark in a picture laid over with another piece of the same picture, its edges melted in: one hole in a wall came round
 * every metre and a half of it. `at` is the mark's box and `from` the other piece's corner, in parts of the picture.
 */
async function mend(picture, marks) {
  const { data, info } = await picture.removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width: w, height: h } = info, was = Buffer.from(data);
  for (const { at: [x0, y0, x1, y1], from: [fx, fy] } of marks) {
    const X0 = Math.round(x0 * w), Y0 = Math.round(y0 * h), W = Math.round((x1 - x0) * w), H = Math.round((y1 - y0) * h), FX = Math.round(fx * w), FY = Math.round(fy * h), soft = w * 0.008;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = Math.min(1, Math.min(i, j, W - 1 - i, H - 1 - j) / soft), to = (((Y0 + j) % h) * w + ((X0 + i) % w)) * 3, of = (((FY + j) % h) * w + ((FX + i) % w)) * 3;
      for (let c = 0; c < 3; c++) data[to + c] = Math.round(was[to + c] * (1 - k) + was[of + c] * k);
    }
  }
  return sharp(data, { raw: info });
}

const manifestFile = path.join(OUT, 'manifest.json');
const manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8'));
const named = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const id of named) if (!TEXTURES[id]) throw new Error(`${id} is not in TEXTURES (scripts/assets.config.mjs)`);
const ids = named.length ? named : Object.keys(TEXTURES).filter((id) => !manifest.textures[id]);
if (!ids.length) console.log('every picture in TEXTURES is in the manifest already');

const credits = [];
let fetched = 0;
for (const id of ids) {
  const cfg = TEXTURES[id];
  const files = await get(`${API}/files/${id}`, 'json');
  const maps = { diff: files.Diffuse, nor: files.nor_gl, arm: files.arm };
  const out = {};
  for (const [slot, entry] of Object.entries(maps)) {
    if (!entry) throw new Error(`${id} has no ${slot}`);
    const f = entry[cfg.res].jpg;
    const raw = path.join(SRC, 'tex', id, path.basename(f.url));
    if (!(await exists(raw)) || (await fs.stat(raw)).size !== f.size) {
      await fs.mkdir(path.dirname(raw), { recursive: true });
      await fs.writeFile(raw, await get(f.url));
      fetched += f.size;
    }
    const dest = path.join(OUT, 'tex', `${id}_${slot}.webp`);
    if (FORCE || !(await exists(dest))) {
      const sized = sharp(await fs.readFile(raw)).resize(cfg.tex, cfg.tex, { fit: 'inside' }), made = cfg.mend ? await mend(sized, cfg.mend) : sized;
      await (slot === 'diff' && cfg.even ? await even(made, cfg.even, cfg.mid) : made).webp({ quality: slot === 'diff' ? 86 : 92, effort: 5 }).toFile(dest);
    }
    out[slot] = `assets/tex/${id}_${slot}.webp`;
  }
  manifest.textures[id] = out;
  const info = await get(`${API}/info/${id}`, 'json');
  credits.push({ id, name: info.name, authors: Object.keys(info.authors || {}).join(', ') });
  console.log(`tex   ${id}`);
}
if (ids.length) {
  await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 1));
  // the credits: a row each in the table of what is public domain, among the other pictures, in the order of their names
  const file = path.join(ROOT, 'CREDITS.md');
  const lines = (await fs.readFile(file, 'utf8')).split('\n');
  const row = (c) => `| texture | [${c.name}](https://polyhaven.com/a/${c.id}) | ${c.authors} |`;
  const has = (c) => lines.some((l) => l.includes(`(https://polyhaven.com/a/${c.id})`));
  const first = lines.findIndex((l) => l.startsWith('| texture |'));
  let last = first;
  while (last + 1 < lines.length && lines[last + 1].startsWith('| texture |')) last++;
  const rows = [...lines.slice(first, last + 1), ...credits.filter((c) => !has(c)).map(row)].sort((a, b) => a.localeCompare(b));
  lines.splice(first, last - first + 1, ...rows);
  await fs.writeFile(file, lines.join('\n'));
  console.log(`${ids.length} pictures; ${(fetched / 1048576).toFixed(1)} MB fetched`);
}
