// ZONA's mark since 2026-12-28: the word cut from painted steel, rusted, and shot through where the O's middle is.
// The owner, 2026-12-27: "our logo and our banner art and everything will change ... like we are actually triple A";
// "look at the rust and dayz logo's for inspiration". The rust is a photograph's (Poly Haven rusty_metal_02, CC0, in
// assets-src/brand); the letters, the hole and the flaked paint are drawn here.
//   node scripts/brand/plate.mjs        writes public/brand: the word, the O alone, the icons, and the loading screen's two pictures
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const RUST = path.join(ROOT, 'assets-src/brand/rusty_metal_02.jpg');
const OUT = path.join(ROOT, 'public/brand');

const rnd = (s) => () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296);

/** the letters, 120 high; the diagonals of Z, N and A all lean alike, the corners of the O are cut as a plate's are */
export const L = {
  z: { w: 78, d: 'M0 0H78V32L36 91H78V120H0V88L42 29H0Z' },
  o: { w: 82, d: 'M10 0H72L82 10V110L72 120H10L0 110V10Z' },
  n: { w: 82, d: 'M0 0H30L53 58V0H82V120H52L29 62V120H0Z' },
  a: { w: 90, d: 'M23 0H67L90 120H59.6L56.6 101H33.4L30.4 120H0ZM45 31L37.6 77H52.4Z' },
};
const GAP = 7, KERN = { a: -9 };
/** the hole in the O: its middle in the letter, its size, and how far the paint flew off round it */
export const SHOT = { x: 41, y: 59, r: 15, chip: 27 };

export function letters(word = 'zona') {
  let x = 0, hole = null;
  const out = [];
  [...word].forEach((k, i) => {
    if (i) x += GAP + (KERN[k] ?? 0);
    out.push(`<path transform="translate(${x})" d="${L[k].d}"/>`);
    if (k === 'o') hole = [x + SHOT.x, SHOT.y];
    x += L[k].w;
  });
  return { w: x, body: out.join(''), hole };
}

/** a ragged closed line round a point: `k` corners, its reach r give or take `rough` */
function ragged(cx, cy, r, k, rough, seed) {
  const R = rnd(seed), p = [];
  for (let i = 0; i < k; i++) {
    const a = ((i + 0.7 * (R() - 0.5)) / k) * Math.PI * 2, q = r * (1 + rough * (R() * 2 - 1));
    p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]);
  }
  return 'M' + p.map((q) => q.map((v) => v.toFixed(2)).join(' ')).join('L') + 'Z';
}
/** where the paint flew off round a hole: scales, as enamel breaks, larger one way than the other */
function flakes(cx, cy, r, reach, seed) {
  const R = rnd(seed), out = [], n = 13, lean = R() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.8 * (R() - 0.5)) / n) * 6.283, far = reach * (0.86 + 0.2 * Math.cos(a - lean) + 0.26 * (R() - 0.5)), q = far * (0.3 + 0.14 * R());
    out.push(ragged(cx + Math.cos(a) * (far - q), cy + Math.sin(a) * (far - q), q, 13, 0.1, seed * 31 + i));
  }
  out.push(ragged(cx, cy, r * 1.3, 20, 0.05, seed));
  return out.join('');
}
/** the hole and the flaked paint as shapes, for the flat mark and for the loading screen's last shot */
export const shotShapes = (cx, cy, seed = 4) => ({ hole: ragged(cx, cy, SHOT.r, 26, 0.05, seed), chip: flakes(cx, cy, SHOT.r, SHOT.chip, seed + 3) });

async function grey(svg, W, H, blur = 0) {
  let s = sharp(Buffer.from(svg), { density: 300, limitInputPixels: false }).resize(W, H, { fit: 'fill' }).greyscale();
  if (blur > 0.3) s = s.blur(blur);
  return Float32Array.from(await s.raw().toBuffer(), (v) => v / 255);
}
let photo = null;

/**
 * The word (or one letter) `width` across, `pad` units of nothing round it. `shot` puts the hole in. Lit, it is a
 * finished picture; not, its paint and its relief (0 to 1) for whoever lights it.
 */
export async function plate(word, width, { pad = 14, rust = 1, shot = true, seed = 4, tex = [0, 0], lit = true, light = [-0.55, -0.7, 0.62] } = {}) {
  const S = letters(word), vw = S.w + pad * 2, vh = 120 + pad * 2, W = width, H = Math.round((width * vh) / vw), k = W / vw, n = W * H;
  const [cx, cy] = S.hole && shot ? S.hole : [-999, -999];
  const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${vw} ${vh}"><rect x="${-pad}" y="${-pad}" width="${vw}" height="${vh}" fill="#000"/>${inner}</svg>`;
  const shape = wrap(`<g fill="#fff" fill-rule="evenodd">${S.body}</g>`), sh = shotShapes(cx, cy, seed), holeS = wrap(`<path d="${sh.hole}" fill="#fff"/>`), chipS = wrap(`<path d="${sh.chip}" fill="#fff"/>`);
  const m = await grey(shape, W, H, 0.35 * k), wide = await grey(shape, W, H, 5 * k), bev = await grey(shape, W, H, 0.9 * k);
  const hole = await grey(holeS, W, H, 0.25 * k), lip = await grey(holeS, W, H, 1.1 * k), chipd = await grey(chipS, W, H, 0.22 * k), chipw = await grey(chipS, W, H, 4 * k);
  photo ??= await sharp(RUST).resize(2048, 2048).removeAlpha().raw().toBuffer();
  const at = (x, y, c) => photo[((((y * 2048) / (300 * k) + tex[1]) & 2047) * 2048 + (((x * 2048) / (300 * k) + tex[0]) & 2047)) * 3 + c] / 255;
  // (how rusty the photograph is at a point: red far over blue)
  const ru = new Float32Array(n), near = new Float32Array(n), h = new Float32Array(n), out = Buffer.alloc(n * 4), relief = Buffer.alloc(n);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    ru[i] = Math.min(1, Math.max(0, (at(x, y, 0) - at(x, y, 2) - 0.1) * 2.1));
    near[i] = Math.max(Math.max(0, 1 - (wide[i] - 0.5) * 2.1) * 0.75, chipw[i] * 0.9);
    h[i] = bev[i] * 0.95 - lip[i] * 4.2 - chipw[i] * 3.4 - chipd[i] * 0.3 - ru[i] * 0.09;
  }
  const len = Math.hypot(...light), [lx, ly, lz] = light.map((v) => v / len), hz = Math.hypot(lx, ly, lz + 1);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    // paint: bone, a little uneven; rust where the photograph has it, more by the edges and the shot; bare steel where the paint flew off
    const g = (at(x, y, 0) + at(x, y, 1) + at(x, y, 2)) / 3, w = Math.min(1, Math.max(0, (ru[i] * (0.18 + 1.25 * near[i]) * rust - 0.17) * 2.6)), b = Math.min(1, chipd[i]), u = 0.8 + g * 0.26 - 0.1 * near[i];
    const paint = [0.93 * u, 0.905 * u, 0.85 * u], iron = [0.13 + g * 0.3, 0.065 + g * 0.13, 0.035 + g * 0.05], steel = [0.25 + ru[i] * 0.16, 0.235 + ru[i] * 0.04, 0.23 - ru[i] * 0.05];
    let lum = 1, sp = 0;
    if (lit) {
      const gx = (h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)]) * k * 0.5, gy = (h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]) * k * 0.5, q = 1 / Math.hypot(gx, gy, 1);
      lum = (0.3 + Math.max(0, (-gx * lx - gy * ly + lz) * q)) * (1.06 - 0.16 * (y / H));
      sp = Math.pow(Math.max(0, ((-gx * lx - gy * ly + lz + 1) * q) / hz), 40) * (0.1 + b * 0.35) * (1 - w * 0.8);
    }
    for (let c = 0; c < 3; c++) {
      const a = paint[c] + (iron[c] - paint[c]) * w;
      out[i * 4 + c] = Math.min(255, Math.max(0, ((a + (steel[c] - a) * b) * lum + sp) * 255));
    }
    out[i * 4 + 3] = Math.min(1, m[i]) * (1 - hole[i]) * 255;
    relief[i] = Math.min(255, Math.max(0, (bev[i] * 0.8 - ru[i] * 0.16 + 0.17) * 255));
  }
  return { W, H, k, vw, vh, pad, hole: S.hole, rgba: out, relief, png: () => sharp(out, { raw: { width: W, height: H, channels: 4 } }).png() };
}

/** the flat mark: one colour, for what is small or printed: the hole open, the steel round it a half tone */
export function flat(word = 'zona', fill = '#ece8df') {
  const S = letters(word), sh = shotShapes(...S.hole), id = 'h' + word;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S.w} 120"><mask id="${id}"><rect width="${S.w}" height="120" fill="#fff"/><path d="${sh.chip}" fill="#5a5a5a"/><path d="${sh.hole}" fill="#000"/></mask><g fill="${fill}" fill-rule="evenodd" mask="url(#${id})">${S.body}</g></svg>`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const write = async (name, img) => { await img.toFile(path.join(OUT, name)); console.log(name, fs.statSync(path.join(OUT, name)).size); };
  const word = await plate('zona', 1800);
  await write('zona.webp', sharp(await word.png().toBuffer()).resize(1200).webp({ quality: 86, alphaQuality: 92 }));
  // (for the loading screen: the paint and the relief by themselves, no hole yet: it is shot there)
  const bare = await plate('zona', 1280, { shot: false, lit: false });
  await write('sign.webp', bare.png().webp({ quality: 80, alphaQuality: 90 }));
  await write('sign-relief.webp', sharp(bare.relief, { raw: { width: bare.W, height: bare.H, channels: 1 } }).webp({ quality: 78 }));
  fs.writeFileSync(path.join(OUT, 'zona.svg'), flat('zona'));
  // the O alone, wherever a page has the mark beside a word: by itself, and on a dark round-cornered square (the tab's icon)
  const o = flat('o');
  for (const f of ['zona-mark-plain.svg', 'zona-mark-live.svg']) fs.writeFileSync(path.join(OUT, f), o.replace('viewBox="0 0 82 120"', 'viewBox="-24 -5 130 130"'));
  fs.writeFileSync(path.join(OUT, 'zona-mark.svg'), o.replace('viewBox="0 0 82 120"', 'viewBox="-34 -15 150 150"').replace('<mask', '<rect x="-34" y="-15" width="150" height="150" rx="26" fill="#0e1112"/><mask'));
  // the icons: the O on the dark, clean enough to be read at 32
  for (const [size, rust, pad] of [[512, 1, 10], [180, 0.8, 10], [32, 0, 2]]) {
    const o = await plate('o', Math.round(size * 2 * ((82 + pad * 2) / (120 + pad * 2))), { pad, rust, tex: [300, 900] }), inner = await sharp(await o.png().toBuffer()).resize({ height: Math.round(size * (size < 64 ? 1 : 0.9)) }).png().toBuffer();
    await write(`icon-${size}.png`, sharp({ create: { width: size, height: size, channels: 4, background: '#0e1112' } }).composite([{ input: inner, gravity: 'centre' }]).png());
  }
}
