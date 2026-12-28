// The picture on a spruce's leaf cards, each half a metre a side: a spray as it grows, a stem and its side twigs, every
// one a single shoot four centimetres through its needles, with air between them. Put together out of one shoot of the
// photograph in the generator's library (EZ-Tree, MIT).
//   node scripts/pine-spray.mjs [seed]     writes scripts/trees/pine_color.png, which scripts/gen-trees.mjs uses
//
// That photograph was the picture itself, and its twigs, twice too thick for the card and close together, ran into each
// other a few metres off: a wood of it read as broad leaves (2026-12-28). Same cards, same cost.
import fs from 'node:fs';
import sharp from 'sharp';

const LEAF = 'node_modules/@dgreenheck/ez-tree/src/lib/assets/leaves/pine_color.png', OUT = 'scripts/trees/pine_color.png';
const S = 2048, DEG = Math.PI / 180;
let seed = +(process.argv[2] ?? 7);
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, about = (a, b) => a + (b - a) * rnd();

// the shoot, off the photograph (of its thousandths: its foot, its tip, half its width), stood upright
const FOOT = [505, 463], TIP = [655, 214], HALF = 47, m = await sharp(LEAF).metadata(), K = m.width / 1000;
const lean = Math.atan2(TIP[0] - FOOT[0], FOOT[1] - TIP[1]) / DEG, long = Math.hypot(TIP[0] - FOOT[0], TIP[1] - FOOT[1]) * K, wide = 2 * HALF * K;
const up = await sharp(LEAF).ensureAlpha().rotate(-lean, { background: '#00000000' }).png().toBuffer({ resolveWithObject: true });
const mid = [(FOOT[0] + TIP[0]) / 2 * K - m.width / 2, (FOOT[1] + TIP[1]) / 2 * K - m.height / 2], c = Math.cos(-lean * DEG), s = Math.sin(-lean * DEG);
const cx = up.info.width / 2 + mid[0] * c - mid[1] * s, cy = up.info.height / 2 + mid[0] * s + mid[1] * c;
const shoot = await sharp(up.data).extract({ left: Math.round(cx - wide / 2), top: Math.round(cy - long / 2), width: Math.round(wide), height: Math.round(long) })
  // (its foot fades out under the one it goes on from)
  .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(wide)}" height="${Math.round(long)}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`), blend: 'dest-in' }]).png().toBuffer();
if (process.argv[3]) fs.writeFileSync(process.argv[3], shoot);

const cache = new Map(), laid = [];
/** a shoot laid with its foot at (x, y), `h` long, turned by `deg`, so light (1: its own) */
async function lay(x, y, h, deg, light) {
  h = Math.round(h / 10) * 10; deg = Math.round(deg / 3) * 3; light = Math.round(light * 14) / 14;
  const key = `${h} ${deg} ${light}`;
  if (!cache.has(key)) {
    const small = await sharp(shoot).resize({ height: h }).modulate({ brightness: light, saturation: 0.88 }).png().toBuffer();
    const { data, info } = await sharp(small).rotate(deg, { background: '#00000000' }).png().toBuffer({ resolveWithObject: true });
    cache.set(key, { data, at: [info.width / 2 - Math.sin(deg * DEG) * h * 0.5, info.height / 2 + Math.cos(deg * DEG) * h * 0.5] });
  }
  const q = cache.get(key);
  laid.push({ input: q.data, left: Math.round(x - q.at[0]), top: Math.round(y - q.at[1]) });
}
/** a twig from (x, y), `len` long, setting off at `deg` and turning by `bend` on its way; and where it had come to, each step */
async function twig(x, y, len, deg, bend, h, light) {
  const step = h * 0.5, at = [];
  let d = 0;
  for (; d < len - h * 0.8; d += step) {
    const a = deg + (bend * d) / len;
    at.push([x, y, a, d / len]);
    await lay(x, y, h, a + about(-3, 3), light * (0.74 + 0.3 * (d / len)));
    x += Math.sin(a * DEG) * step; y -= Math.cos(a * DEG) * step;
  }
  await lay(x, y, h * about(0.8, 0.95), deg + bend, light * 1.1);
  return at;
}
const H = S * 0.172;
const spine = [], bend = about(-7, 7), L = S * 0.94;
for (let k = 0, x = S / 2, y = S - 6; k < 1; k += 0.02) { const a = -bend / 2 + bend * k; spine.push([x, y, a]); x += Math.sin(a * DEG) * L * 0.02; y -= Math.cos(a * DEG) * L * 0.02; }
const on = (k) => spine[Math.min(spine.length - 1, Math.floor(k * spine.length))];
for (let k = 0.1, side = rnd() < 0.5 ? 1 : -1; k < 0.86; k += about(0.044, 0.06), side = -side) {
  const [x, y, a] = on(k), len = S * (0.12 + 0.4 * Math.min(1, 0.5 + k * 1.6) * Math.pow(1 - k, 0.75)) * about(0.8, 1.06), light = about(0.74, 1);
  const steps = await twig(x, y, len, a + side * about(48, 62), -side * about(8, 22), H * about(0.86, 1), light);
  // (one or two shoots of its own, on the long ones)
  if (len > S * 0.24) for (const t of len > S * 0.36 ? [0.34, 0.6] : [0.45]) { const q = steps[Math.floor(t * steps.length)]; if (q) await twig(q[0], q[1], S * about(0.1, 0.15), q[2] + (rnd() < 0.5 ? 1 : -1) * about(36, 50), 0, H * 0.78, light * 0.96); }
}
await twig(...on(0.1).slice(0, 2), L * 0.9 - H * 0.2, on(0.1)[2], bend, H, 0.95);
const wood = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><polyline fill="none" stroke="#3d2b1c" stroke-width="16" stroke-linecap="round" points="${spine.slice(0, 40).map((p) => `${p[0].toFixed(0)},${p[1].toFixed(0)}`).join(' ')}"/></svg>`);
// (with room round it, so that nothing is refused for hanging over the card's edge)
const B = S >> 1, all = laid.map((q) => ({ ...q, left: q.left + B, top: q.top + B }));
let base = await sharp({ create: { width: 2 * S, height: 2 * S, channels: 4, background: '#00000000' } }).composite([{ input: wood, left: B, top: B }]).png().toBuffer();
for (let i = 0; i < all.length; i += 60) base = await sharp(base).composite(all.slice(i, i + 60)).png().toBuffer();
fs.mkdirSync('scripts/trees', { recursive: true });
await sharp(await sharp(base).extract({ left: B, top: B, width: S, height: S }).png().toBuffer()).resize(1024, 1024, { kernel: 'lanczos3' }).png().toFile(OUT);
const { data } = await sharp(OUT).raw().toBuffer({ resolveWithObject: true });
let n = 0; for (let i = 3; i < data.length; i += 4) if (data[i] > 90) n++;
console.log(`${OUT}: ${laid.length} shoots, ${((n / (data.length / 4)) * 100).toFixed(0)}% of the card`);
