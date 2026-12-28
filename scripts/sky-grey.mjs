// The sky of a grey day, in the two small files the afternoon's is in (scripts/sky.mjs says how they are read):
//   node scripts/sky-grey.mjs
// The photograph is Poly Haven's kloofendal_overcast_puresky (CC0), turned so that where its sun glows through is where ours
// stands, and that glow evened: it was taken on a day about to clear, and ours is for rain. Its light is
// brought to the afternoon's own level, so that how dark a day is is said in one place (src/world/weather.ts).
import fs from 'node:fs';
import sharp from 'sharp';
import { half, kept, radiance } from './sky-read.mjs';

const OUT = 'public/assets/sky', { w, h, px, u } = radiance('assets-src/sky/kloofendal_overcast_puresky.hdr');
{
  const turn = Math.round((u - JSON.parse(fs.readFileSync('assets-src/sky/bearing.json', 'utf8')).u) * w), line = new Float32Array(w * 3);
  let sum = 0;
  for (let i = 0; i < (w * h * 3) / 2; i += 3) sum += Math.log(1e-4 + px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722);
  const mid = Math.exp(sum / ((w * h) / 2));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + ((((x + turn) % w) + w) % w)) * 3, l = px[o] * 0.2126 + px[o + 1] * 0.7152 + px[o + 2] * 0.0722, k = l > mid ? (l / mid) ** -0.62 : (l / mid) ** 0.25;
      for (let c = 0; c < 3; c++) line[x * 3 + c] = px[o + c] * k;
    }
    px.set(line, y * w * 3);
  }
}
const EW = 256, EH = 128, SW = 4096, SH = 1024, env = new Float32Array(EW * EH * 3);
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const block = (u0, u1, v0, v1) => {
  const s = [0, 0, 0]; let n = 0;
  for (let y = Math.floor(v0 * h); y < Math.max(Math.floor(v0 * h) + 1, v1 * h); y++) for (let x = Math.floor(u0 * w); x < Math.max(Math.floor(u0 * w) + 1, u1 * w); x++) {
    const o = (Math.min(y, h - 1) * w + (x % w)) * 3;
    for (let c = 0; c < 3; c++) s[c] += px[o + c];
    n++;
  }
  return s.map((v) => v / n);
};
// (three times as smooth as its points: the clouds are the sheet's to say, and the lamp over the world is even on such a day)
for (let y = 0; y < EH / 2; y++) for (let x = 0; x < EW; x++) block((x - 1) / EW + 1, (x + 2) / EW + 1, Math.max(0, y - 1) / EH, Math.min(EH / 2, y + 2) / EH).forEach((v, c) => (env[(y * EW + x) * 3 + c] = v));
const level = (e) => { let E = 0; for (let y = 0; y < EH / 2; y++) { const a = (90 - ((y + 0.5) / EH) * 180) * (Math.PI / 180), sa = Math.cos(a) * Math.sin(a) * (Math.PI / EH) * ((2 * Math.PI) / EW); for (let x = 0; x < EW; x++) { const o = (y * EW + x) * 3; E += (e[o] * 0.2126 + e[o + 1] * 0.7152 + e[o + 2] * 0.0722) * sa; } } return E / Math.PI; };
const own = level(env), want = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8')).hdri.afternoon.level, k = want / own;
for (let i = 0; i < env.length; i++) env[i] *= k;
const low = [0, 1, 2].map((c) => { let s = 0; for (let x = 0; x < EW; x++) s += env[((EH / 2 - 1) * EW + x) * 3 + c]; return s / EW; });
for (let y = EH / 2; y < EH; y++) for (let x = 0; x < EW; x++) for (let c = 0; c < 3; c++) env[(y * EW + x) * 3 + c] = low[c] * mix(1, 0.3, clamp((y - EH / 2) / 4, 0, 1));
fs.writeFileSync(`${OUT}/grey.bin`, Buffer.from(Uint16Array.from(env, half).buffer));
const at = (u, v, c) => {
  const X = u * EW - 0.5, Y = clamp(v * EH - 0.5, 0, EH / 2 - 1), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, q = (n) => ((n % EW) + EW) % EW, j2 = Math.min(EH / 2 - 1, j + 1), g = (m, n) => env[(n * EW + q(m)) * 3 + c];
  return Math.max(1e-4, mix(mix(g(i, j), g(i + 1, j), a), mix(g(i, j2), g(i + 1, j2), a), b));
};
const o = Buffer.alloc(SW * SH * 3);
for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
  const s = block(x / SW, (x + 1) / SW, ((y / SH) * 95) / 180, (((y + 1) / SH) * 95) / 180);
  for (let c = 0; c < 3; c++) o[(y * SW + x) * 3 + c] = kept((s[c] * k) / at((x + 0.5) / SW, (((y + 0.5) / SH) * 95) / 180, c));
}
await sharp(o, { raw: { width: SW, height: SH, channels: 3 } }).webp({ quality: 90, smartSubsample: true }).toFile(`${OUT}/grey.webp`);
const m = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8'));
m.hdri.grey = { base: 'assets/sky/grey.bin', detail: 'assets/sky/grey.webp', horizon: low.map((v) => +v.toFixed(5)) };
// (beside it and then over it: the page being worked on may have it open)
fs.writeFileSync('public/assets/manifest.json.new', JSON.stringify(m, null, 1));
fs.renameSync('public/assets/manifest.json.new', 'public/assets/manifest.json');
console.log(m.hdri.grey, 'its own level', own.toFixed(3), 'ours', want, 'KB', ['grey.bin', 'grey.webp'].map((x) => Math.round(fs.statSync(`${OUT}/${x}`).size / 1024)));
const pic = Buffer.alloc(SW * SH * 3); for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) for (let c = 0; c < 3; c++) { const r = o[(y * SW + x) * 3 + c] / 255, v = (at((x + 0.5) / SW, (((y + 0.5) / SH) * 95) / 180, c) * r) / Math.max(1 - r, 0.02); pic[(y * SW + x) * 3 + c] = Math.round(255 * Math.pow(clamp(v * 1.2, 0, 1), 1 / 2.2)); }
await sharp(pic, { raw: { width: SW, height: SH, channels: 3 } }).resize(2048).toFile('progress/up/crop.png');
