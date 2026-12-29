// the mound let go into nothing at its sides and foot; then the site's own sizes. node scripts/brand/grave.mjs
import sharp from 'sharp';
const D = 'progress/brand/v7/', N = 1400;
const { data } = await sharp(D + 'grave.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const nz = (x, y) => Math.sin(x * 0.021 + 3 * Math.sin(y * 0.013)) * 0.5 + Math.sin(x * 0.053 + y * 0.037) * 0.3 + Math.sin(x * 0.11 - y * 0.09) * 0.2;
const fade = (x, y) => {
  // (only the earth: what stands on it is higher)
  const v = y / N, u = Math.abs(x / N - 0.5) * 2; if (v < 0.72) return 1;
  const r = Math.hypot(u / 0.98, Math.max(0, v - 0.76) / 0.215) + nz(x, y) * 0.035;
  const t = Math.min(1, Math.max(0, (1 - r) / 0.34)); return t * t * (3 - 2 * t);
};
const nrm = await sharp(D + 'normal.png').removeAlpha().raw().toBuffer();
const out = Buffer.from(data), rel = Buffer.alloc(N * N * 3);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; out[i * 4 + 3] = Math.round(data[i * 4 + 3] * fade(x, y)); for (let c = 0; c < 3; c++) rel[i * 3 + c] = data[i * 4 + 3] > 8 ? nrm[i * 3 + c] : c === 2 ? 255 : 128; }
const cut = sharp(out, { raw: { width: N, height: N, channels: 4 } });
await cut.clone().png().toFile(D + 'grave-cut.png');
await cut.clone().resize(1000).webp({ quality: 84, alphaQuality: 90 }).toFile('public/brand/grave.webp');
await sharp(rel, { raw: { width: N, height: N, channels: 3 } }).resize(700).webp({ quality: 80 }).toFile('public/brand/grave-relief.webp');
await sharp(D + 'board.png').trim({ threshold: 1 }).resize({ width: 1000 }).webp({ quality: 86, alphaQuality: 92 }).toFile('public/brand/board.webp');
for (const f of ['grave', 'grave-relief', 'board']) { const m = await sharp(`public/brand/${f}.webp`).metadata(); console.log(f, m.width, m.height); }
