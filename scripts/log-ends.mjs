// The sawn ends of a log house's logs: `node scripts/log-ends.mjs`. Three real ones cut out of the scan the log pile came
// with (-Arthur-, CC-BY-4.0, credited there), weathered grey, their rims dark, split from the heart as a log dries; and in
// the fourth quarter the moss a wall is packed with, from Poly Haven's stump (CC0). Written where every wall's picture is.
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
const sharp = createRequire(import.meta.url)('sharp');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SRC = path.join(ROOT, 'assets-src'), OUT = path.join(ROOT, 'public', 'assets'), SIZE = 512, CELL = SIZE / 2, REACH = 0.47 * CELL;
const PILE = path.join(SRC, 'models/log_pile/textures/troncos_baseColor.png'), STUMP = path.join(SRC, 'models/tree_stump_01/textures/tree_stump_01_diff_1k.jpg');
// each end in the scan: its middle and its two half widths, in parts of the picture
const ENDS = [[0.1645, 0.1510, 0.0193, 0.0212], [0.2110, 0.8737, 0.0347, 0.0310], [0.4015, 0.7947, 0.0245, 0.0234]];
// (the moss: its middle, and how much of the picture)
const MOSS = [0.482, 0.272, 0.165, 0.105];

let seed = 7;
const d = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const read = async (f) => { const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
const take = (p, u, v) => {
  const x = Math.max(0, Math.min(p.w - 1.001, u * p.w)), y = Math.max(0, Math.min(p.h - 1.001, v * p.h)), i = x | 0, j = y | 0, a = x - i, b = y - j;
  return [0, 1, 2].map((c) => { const at = (I, J) => p.data[(J * p.w + I) * 3 + c]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; });
};
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const pile = await read(PILE), stump = await read(STUMP);
const colour = Buffer.alloc(SIZE * SIZE * 3), high = new Float32Array(SIZE * SIZE), open = new Float32Array(SIZE * SIZE).fill(1);
for (let cell = 0; cell < 4; cell++) {
  const X = (cell % 2) * CELL, Y = (cell >> 1) * CELL, end = ENDS[cell];
  // (the splits: one long one from the heart, others shorter and not all from it, straight as the grain is, their edges splintered)
  const heart = [(d() - 0.5) * 0.16, (d() - 0.5) * 0.16];
  const splits = Array.from({ length: 5 + ((d() * 3) | 0) }, (_, i) => ({ a: i * 2.4 + d() * 1.1, of: i ? d() * 0.3 : 0, to: i ? 0.45 + d() * 0.5 : 1.05, wide: i ? 0.005 + d() * 0.010 : 0.026, bend: (d() - 0.5) * 0.22 }));
  for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
    const x = (i + 0.5 - CELL / 2) / REACH, y = (j + 0.5 - CELL / 2) / REACH, k = (Y + j) * SIZE + X + i, r = Math.hypot(x, y);
    let c, h = 0, o = 1;
    if (end) {
      const s = r > 0.97 ? 0.97 / r : 1;
      c = take(pile, end[0] + x * s * end[2] * 0.95, end[1] + y * s * end[3] * 0.95);
      const grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, a = Math.atan2(y - heart[1], x - heart[0]), R = Math.hypot(x - heart[0], y - heart[1]);
      // the year's rings, a little out of round, faint as they are on old wood
      const ring = Math.sin((R * (1 + 0.035 * Math.sin(a * 3 + cell) + 0.02 * Math.sin(a * 7)) * 62) + 2 * Math.sin(R * 9 + cell));
      const rim = smooth(0.80, 0.99, r);
      let split = 0;
      for (const q of splits) {
        if (R > q.to || R < q.of) continue;
        let da = a - q.a - q.bend * R - (0.004 * Math.sin(R * 41 + q.a) + 0.003 * Math.sin(R * 97 + q.a * 3) + 0.003 * Math.sin(R * 211)) / (R + 0.15); da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) > 1.2) continue;
        const w = q.wide * (0.25 + 1.0 * R) * (1 - smooth(q.to * 0.6, q.to, R)) * smooth(q.of - 0.01, q.of + 0.15, R);
        split = Math.max(split, 1 - smooth(w * 0.45, w + 0.008, Math.abs(Math.sin(da) * R)));
      }
      // (weather takes the yellow first)
      c = c.map((v, n) => (v * 0.36 + grey * 0.64 * [1.05, 0.985, 0.90][n]) * (1.12 + 0.055 * ring) * (1 - 0.58 * rim) * (1 - 0.80 * split));
      h = grey / 255 * 1.1 + 0.05 * ring - 0.9 * split - 0.5 * rim * rim; o = 1 - 0.65 * split - 0.25 * rim;
    } else {
      c = take(stump, MOSS[0] + (x * 0.5) * MOSS[2], MOSS[1] + (y * 0.5) * MOSS[3]);
      const grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      c = c.map((v, n) => (v * 0.45 + grey * 0.55 * [1.16, 1.0, 0.74][n]) * 1.05);
      h = grey / 255 * 2.2; o = 0.8;
    }
    for (let n = 0; n < 3; n++) colour[k * 3 + n] = Math.max(0, Math.min(255, Math.round(c[n])));
    high[k] = h; open[k] = o;
  }
}
const bump = Buffer.alloc(SIZE * SIZE * 3), dull = Buffer.alloc(SIZE * SIZE * 3), H = (i, j) => high[Math.max(0, Math.min(SIZE - 1, j)) * SIZE + Math.max(0, Math.min(SIZE - 1, i))];
for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
  const k = j * SIZE + i, dx = (H(i - 1, j) - H(i + 1, j)) * 3.2, dy = (H(i, j + 1) - H(i, j - 1)) * 3.2, l = Math.hypot(dx, dy, 1);
  bump.set([dx / l, dy / l, 1 / l].map((v) => Math.round(v * 127.5 + 127.5)), k * 3);
  dull.set([Math.round(open[k] * 255), 235, 0], k * 3);
}
const raw = { raw: { width: SIZE, height: SIZE, channels: 3 } }, out = {};
for (const [slot, data] of Object.entries({ diff: colour, nor: bump, arm: dull })) {
  out[slot] = `assets/tex/log_ends_${slot}.webp`;
  await sharp(data, raw).webp({ quality: slot === 'diff' ? 88 : 92, effort: 5 }).toFile(path.join(OUT, 'tex', `log_ends_${slot}.webp`));
}
const file = path.join(OUT, 'manifest.json'), manifest = JSON.parse(await fs.readFile(file, 'utf8'));
manifest.textures.log_ends = out;
await fs.writeFile(file, JSON.stringify(manifest, null, 1));
console.log('log_ends written');
