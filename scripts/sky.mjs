// The sky, in two small files (2026-12-27: it was three Radiance files, 1.4 MB waited for at the start and 20 MB after
// it):   node scripts/sky.mjs
//   base    256 x 128, half floats: the photographed sky smoothed, the sun's disc taken out of it, the earth below. What
//           everything is lit by, and what the detail is laid over.
//   detail  4096 x 1024, from straight up to 5 degrees under the horizon: how much brighter or darker each point is than
//           the base there, r, kept as r / (1 + r). (Kept as plain brightness a picture of 8 bits showed its steps across the whole sky.)
//   range   8192 x 256, the country beyond the map standing over the horizon (scripts/far-range.mjs)
// The photograph is the one the game has always had (Poly Haven's kloofendal_48d_partly_cloudy_puresky, CC0), its sun
// brought down from 48 to EL degrees by bending the elevations, the horizon staying put: the light of an afternoon, and
// shadows one and a half times as long as what throws them. (Clouds drawn by the card over a clear photograph were tried
// first and swirled like marble; at 19 degrees, the demo's own, a wood is dark all day.)
import fs from 'node:fs';
import sharp from 'sharp';
import { farRange, FH, FW, LOW, TALL } from './far-range.mjs';
const EL = +(process.argv[2] ?? 30), SRC = 'assets-src/sky/kloofendal_48d_partly_cloudy_puresky.hdr', OUT = 'public/assets/sky';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** a Radiance file's light, three floats a point */
function radiance(file) {
  const buf = fs.readFileSync(file);
  let p = 0;
  const line = () => { let e = p; while (buf[e] !== 10) e++; const s = buf.toString('latin1', p, e); p = e + 1; return s; };
  for (let l; (l = line()) !== ''; );
  const [, hs, , ws] = line().split(' '), w = +ws, h = +hs, px = new Float32Array(w * h * 3), row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    p += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w; ) {
      let k = buf[p++];
      if (k > 128) { k -= 128; const v = buf[p++]; while (k--) row[c * w + x++] = v; } else while (k--) row[c * w + x++] = buf[p++];
    }
    for (let x = 0; x < w; x++) {
      const e = row[3 * w + x], s = e ? 2 ** (e - 136) : 0, o = (y * w + x) * 3;
      px[o] = row[x] * s; px[o + 1] = row[w + x] * s; px[o + 2] = row[2 * w + x] * s;
    }
  }
  // (where its sun is: the middle of what is over half as bright as the brightest)
  let best = 0, sx = 0, sy = 0, sw = 0;
  for (let i = 1; i < (w * h * 3) / 2; i += 3) best = Math.max(best, px[i]);
  for (let y = 0; y < h / 2; y++) for (let x = 0; x < w; x++) { const v = px[(y * w + x) * 3 + 1]; if (v > best * 0.5) { sx += (x + 0.5) * v; sy += (y + 0.5) * v; sw += v; } }
  return { w, h, px, u: sx / sw / w, el: 90 - (sy / sw / h) * 180, best };
}
const { w, h, px, u: from, el: elev, best } = radiance(SRC);
// (u = 0.5 + atan2(z, x) / 2 pi, three's own reading of such a picture)
const was = fs.existsSync(`assets-src/sky/bearing.json`) ? JSON.parse(fs.readFileSync(`assets-src/sky/bearing.json`, 'utf8')) : { u: radiance('public/assets/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr').u };
fs.writeFileSync(`assets-src/sky/bearing.json`, JSON.stringify(was));
const want = was.u, shift = (from - want) * w, D = Math.PI / 180;
console.log(`the photograph's sun at ${elev.toFixed(1)} degrees, peak ${best.toFixed(0)}; ours at ${EL}, u ${want.toFixed(4)}`);
const tilt = (e) => (e <= 0 ? e : e < EL ? (e / EL) * elev : elev + ((e - EL) / (90 - EL)) * (90 - elev));
const read = (u, e, out) => {
  const X = (((u * w + shift) % w) + w) % w, Y = clamp(((90 - tilt(e)) / 180) * h, 0, h - 1.01), i = X | 0, j = Y | 0, a = X - i, b = Y - j, i2 = (i + 1) % w;
  for (let c = 0; c < 3; c++) out[c] = mix(mix(px[(j * w + i) * 3 + c], px[(j * w + i2) * 3 + c], a), mix(px[((j + 1) * w + i) * 3 + c], px[((j + 1) * w + i2) * 3 + c], a), b);
  // (the camera's blue leans to violet: where it is blue, a little of the green back that such air has; the clouds are left)
  const blue = clamp(1.15 * (1 - out[0] / Math.max(out[2], 1e-6)), 0, 1);
  out[1] *= 1 + 0.2 * blue; out[0] *= 1 + 0.1 * blue;
};
const dir = (u, e) => { const b = (u - 0.5) * 2 * Math.PI; return [Math.cos(e * D) * Math.cos(b), Math.sin(e * D), Math.cos(e * D) * Math.sin(b)]; }, sun = dir(want, EL);
const ang = (d) => Math.acos(clamp(d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2], -1, 1)) / D;
// the base: means of blocks, the hole about the sun filled from a ring round it
const EW = 256, EH = 128, env = new Float32Array(EW * EH * 3), t = [0, 0, 0], ring = [0, 0, 0];
for (let k = 0; k < 720; k++) { const a = k * 0.5 * D; read(want + (Math.cos(a) * 3.4) / (360 * Math.cos(EL * D)), EL + Math.sin(a) * 3.4, t); for (let c = 0; c < 3; c++) ring[c] += t[c] / 720; }
for (let y = 0; y < EH / 2; y++) for (let x = 0; x < EW; x++) {
  const s = [0, 0, 0];
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const u = (x + (i + 0.5) / 8) / EW, e = 90 - ((y + (j + 0.5) / 8) / EH) * 180;
    read(u, e, t);
    const q = smooth(3.4, 1.4, ang(dir(u, e)));
    for (let c = 0; c < 3; c++) s[c] += mix(t[c], Math.min(t[c], ring[c]), q) / 64;
  }
  for (let c = 0; c < 3; c++) env[(y * EW + x) * 3 + c] = s[c];
}
// (what falls on level ground of it, and the mean of the low sky: the haze's colour)
let E = 0, avg = 0, aw = 0, hn = 0;
const horizon = [0, 0, 0];
for (let y = 0; y < EH / 2; y++) {
  const e = (90 - ((y + 0.5) / EH) * 180) * D, sa = Math.cos(e) * (Math.PI / EH) * ((2 * Math.PI) / EW);
  for (let x = 0; x < EW; x++) {
    const o = (y * EW + x) * 3, l = env[o] * 0.2126 + env[o + 1] * 0.7152 + env[o + 2] * 0.0722;
    E += l * Math.sin(e) * sa; avg += l * sa; aw += sa;
    if (e > 0.01 && e < 0.09) { hn++; for (let c = 0; c < 3; c++) horizon[c] += env[o + c]; }
  }
}
avg /= aw;
const earth = [0.2, 0.15, 0.1], el1 = earth[0] * 0.2126 + earth[1] * 0.7152 + earth[2] * 0.0722;
for (let y = EH / 2; y < EH; y++) for (let x = 0; x < EW; x++) for (let c = 0; c < 3; c++) env[(y * EW + x) * 3 + c] = mix(env[((EH / 2 - 1) * EW + x) * 3 + c], (earth[c] / el1) * avg * 0.35, smooth(EH / 2 - 1, EH / 2 + 3, y));
const f = new Float32Array(1), u32 = new Uint32Array(f.buffer), half = (v) => { f[0] = v; const b = u32[0], e = ((b >> 23) & 255) - 112; return e <= 0 ? 0 : e > 30 ? 0x7bff : (e << 10) | ((b >> 13) & 1023); };
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/afternoon.bin`, Buffer.from(Uint16Array.from(env, half).buffer));
/** the base read between its points, never below the horizon's own row: exactly what the page does (src/world/sky.ts) */
const smoothSky = (u, v, c) => {
  const X = u * EW - 0.5, Y = clamp(v * EH - 0.5, 0, EH / 2 - 1), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, q = (n) => ((n % EW) + EW) % EW, j2 = Math.min(EH / 2 - 1, j + 1), g = (m, n) => env[(n * EW + q(m)) * 3 + c];
  return Math.max(1e-4, mix(mix(g(i, j), g(i + 1, j), a), mix(g(i, j2), g(i + 1, j2), a), b));
};
const kept = (r) => Math.round((255 * r) / (1 + r));
const SW = 4096, SH = 1024, o = Buffer.alloc(SW * SH * 3);
for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
  const s = [0, 0, 0], u = (x + 0.5) / SW, e = 90 - ((y + 0.5) / SH) * 95;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { read((x + (i + 0.5) / 2) / SW, 90 - ((y + (j + 0.5) / 2) / SH) * 95, t); for (let c = 0; c < 3; c++) s[c] += t[c] / 4; }
  // (the disc itself is drawn, not photographed: src/world/sky.ts)
  const q = smooth(2.2, 1.2, ang(dir(u, e)));
  for (let c = 0; c < 3; c++) o[(y * SW + x) * 3 + c] = kept(mix(s[c], Math.min(s[c], ring[c]), q) / smoothSky(u, (((y + 0.5) / SH) * 95) / 180, c));
}
await sharp(o, { raw: { width: SW, height: SH, channels: 3 } }).webp({ quality: 88, smartSubsample: true }).toFile(`${OUT}/afternoon.webp`);
// (level ground's light: the sun's as Atmosphere.init gives it, over the gain the sky is drawn with)
const lit = [1, 0.93, 0.8], far = farRange(sun, { sun: lit.map((v) => (v * 2.48) / Math.PI / 0.88), sky: [0.42, 0.52, 0.66] });
await sharp(far, { raw: { width: FW, height: FH, channels: 4 } }).webp({ quality: 82, alphaQuality: 90, smartSubsample: true }).toFile(`${OUT}/range.webp`);
const m = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8'));
const r = (a) => a.map((v) => +v.toFixed(5));
m.hdri.afternoon = { base: 'assets/sky/afternoon.bin', detail: 'assets/sky/afternoon.webp', range: 'assets/sky/range.webp', rangeFrom: LOW, rangeTall: TALL, sun: r(sun), horizon: r(horizon.map((v) => v / hn)), level: +(E / Math.PI).toFixed(5) };
fs.writeFileSync('public/assets/manifest.json', JSON.stringify(m, null, 1));
console.log(m.hdri.afternoon, 'KB', ['afternoon.bin', 'afternoon.webp', 'range.webp'].map((x) => Math.round(fs.statSync(`${OUT}/${x}`).size / 1024)));
