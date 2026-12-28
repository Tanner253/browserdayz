// What lies on the floors of rooms nobody has swept (src/world/house/litter.ts): one picture, 2048 a side, out of four
// made with Higgsfield (assets-src/incoming/higgsfield/litter). Its rows, from the top: fallen plaster along a wall's
// foot; earth and leaves along a wall's foot (both go round without a seam, 4 to 1); then sheets of paper and broken
// things, each piece cut out by itself. Where the pieces are is written beside it, for the game.
//   node scripts/litter.mjs
import fs from 'node:fs';
import sharp from 'sharp';

const SRC = 'assets-src/incoming/higgsfield/litter/', OUT = 'public/assets/tex/litter.webp', LIST = 'src/world/house/litter-pieces.ts';
const S = 2048, ROW = 512;
const raw = async (img, w, h) => (await img.resize(w, h, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const sheet = Buffer.alloc(S * S * 4);
const put = (x, y, r, g, b, a) => {
  const i = (y * S + x) * 4;
  sheet[i] = Math.min(255, Math.max(0, r)); sheet[i + 1] = Math.min(255, Math.max(0, g)); sheet[i + 2] = Math.min(255, Math.max(0, b)); sheet[i + 3] = Math.round(255 * Math.min(1, Math.max(0, a)));
};

/** A drift along a wall's foot, the wall at the row's upper edge. @param top, bottom which part of the picture's height is taken (0 to 1) @param white made on white (what is dark is there) and not on black */
async function drift(file, row, top, bottom, white, dust) {
  const m = await sharp(SRC + file).metadata(), OVER = 256, w = S + OVER;
  const d = await raw(sharp(SRC + file).extract({ left: 0, top: Math.round(m.height * top), width: m.width, height: Math.round(m.height * (bottom - top)) }), w, ROW);
  for (let y = 0; y < ROW; y++) for (let x = 0; x < S; x++) {
    // (the picture's foot is at the wall: turned over)
    const from = ROW - 1 - y, px = (q) => { const i = (from * w + q) * 3; return [d[i], d[i + 1], d[i + 2]]; };
    // (its two ends laid over one another, so that it goes round)
    const k = x < OVER ? smooth(0, OVER, x) : 1, p = px(x), q = k < 1 ? px(S + x) : p, c = p.map((v, i) => v * k + q[i] * (1 - k));
    let a = white ? smooth(0.03, 0.5, 1 - Math.min(...c) / 255) : smooth(0.05, 0.42, Math.max(...c) / 255);
    const solid = white ? c.map((v) => (a > 0.02 ? (v - 255 * (1 - a)) / a : 80)) : c.map((v) => (a > 0.02 ? v / Math.max(a, 0.35) : 120));
    // (and under it all a thin soil of dust, thickest in the corner by the wall)
    const thin = dust.a * (1 - smooth(0, 0.86, y / ROW)), all = a + thin * (1 - a);
    put(x, row + y, ...solid.map((v, i) => (all > 0 ? (v * a + dust.c[i] * thin * (1 - a)) / all : dust.c[i])), all);
  }
}

/** Pieces apart from one another on black: each cut out whole, and where it is told. */
async function pieces(file, x0, y0, side, lo, hi, least, metres) {
  const d = await raw(sharp(SRC + file), side, side), n = side * side, v = (i) => Math.max(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]) / 255;
  // the ground of the picture: dark, and a stretch of dark of some size (a line of print on a page is not)
  const ground = new Uint8Array(n), seen = new Uint8Array(n);
  const flood = (start, is, mark) => {
    const list = [start];
    mark[start] = 1;
    for (let q = 0; q < list.length; q++) {
      const i = list[q], x = i % side, y = (i / side) | 0;
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const j = b * side + a;
        if (a >= 0 && b >= 0 && a < side && b < side && !mark[j] && is(j)) (mark[j] = 1), list.push(j);
      }
    }
    return list;
  };
  for (let i = 0; i < n; i++) if (!seen[i] && v(i) < hi) { const g = flood(i, (j) => v(j) < hi, seen); if (g.length > 500) for (const j of g) ground[j] = 1; }
  const alpha = (i) => (ground[i] ? smooth(lo, hi, v(i)) : 1);
  // each by itself (their boxes cross where a lath lies aslant), side by side in rows, as big as they all go in
  const done = new Uint8Array(n), found = [];
  for (let i = 0; i < n; i++) if (!done[i] && alpha(i) > 0.3) {
    const g = flood(i, (j) => alpha(j) > 0.04, done);
    if (g.length < least) continue;
    let [l, t, r, u] = [side, side, 0, 0];
    for (const j of g) (l = Math.min(l, j % side)), (r = Math.max(r, j % side)), (t = Math.min(t, (j / side) | 0)), (u = Math.max(u, (j / side) | 0));
    const w = r - l + 1, h = u - t + 1, cut = Buffer.alloc(w * h * 4);
    for (const j of g) {
      const k = (((j / side) | 0) - t) * w + (j % side) - l, e = alpha(j);
      for (let c = 0; c < 3; c++) cut[k * 4 + c] = Math.min(255, d[j * 3 + c] / Math.max(e, 0.5));
      cut[k * 4 + 3] = Math.round(e * 255);
    }
    found.push({ w, h, cut });
  }
  found.sort((p, q) => q.h - p.h);
  const GAP = 8;
  let k = 1, at;
  for (; ; k -= 0.02) {
    let x = GAP, y = GAP, tall = 0;
    at = [];
    for (const f of found) {
      const w = Math.round(f.w * k), h = Math.round(f.h * k);
      if (x + w + GAP > side) (x = GAP), (y += tall + GAP), (tall = 0);
      at.push([x, y, w, h]);
      (x += w + GAP), (tall = Math.max(tall, h));
    }
    if (y + tall + GAP <= side) break;
  }
  for (const [q, f] of found.entries()) {
    const [x, y, w, h] = at[q], o = await sharp(f.cut, { raw: { width: f.w, height: f.h, channels: 4 } }).resize(w, h, { fit: 'fill' }).raw().toBuffer();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = (j * w + i) * 4; put(x0 + x + i, y0 + y + j, o[e], o[e + 1], o[e + 2], o[e + 3] / 255); }
  }
  return { metres: +(metres / side / k).toFixed(6), at: at.map(([x, y, w, h]) => [x0 + x - 1, y0 + y - 1, w + 2, h + 2]) };
}

await drift('plaster.png', 0, 0.4, 0.97, false, { c: [104, 98, 88], a: 0.5 });
await drift('dirt.png', ROW, 0.38, 0.9, true, { c: [58, 48, 37], a: 0.6 });
const papers = await pieces('papers.png', 0, 2 * ROW, 1024, 0.15, 0.24, 1500, 1.25), things = await pieces('rubbish.png', 1024, 2 * ROW, 1024, 0.05, 0.2, 150, 1.1);
await sharp(sheet, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 86, alphaQuality: 90 }).toFile(OUT);
fs.writeFileSync(LIST, `// Made by scripts/litter.mjs: where each piece lies in public/assets/tex/litter.webp (x, y, wide, high, points of 2048), and how many metres a point is.\nexport const PAPERS = ${JSON.stringify(papers)};\nexport const THINGS = ${JSON.stringify(things)};\n`);
console.log(papers.at.length, 'papers', things.at.length, 'things', (fs.statSync(OUT).size / 1024).toFixed(0), 'KB');
