// What the sky's two makers share (scripts/sky.mjs, sky-grey.mjs): a photograph's light read, and how it is kept.
import fs from 'node:fs';

/** a Radiance file's light, three floats a point */
export function radiance(file) {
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

/** a number as sixteen bits keep it */
const f = new Float32Array(1), u32 = new Uint32Array(f.buffer);
export const half = (v) => { f[0] = v; const b = u32[0], e = ((b >> 23) & 255) - 112; return e <= 0 ? 0 : e > 30 ? 0x7bff : (e << 10) | ((b >> 13) & 1023); };
/** how much brighter than the base a point is, r, as a byte of r / (1 + r) */
export const kept = (r) => Math.round((255 * r) / (1 + r));
