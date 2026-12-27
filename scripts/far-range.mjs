// THE COUNTRY BEYOND THE MAP, as a strip of the sky (2026-12-27): worn red tables north and south of the desert, wooded
// hills, a range with snow on it in the north-east, and nothing in the west, where the sea is. The game draws the world to
// 800 m and closes it in haze (the owner's own wish), so ground out here would never be seen: the range stands in the sky
// instead, five to ten kilometres off, and costs a frame nothing. Made by scripts/sky.mjs, which knows the sun.
//   the strip  8192 x 256, all the way round, from LOW to LOW + TALL degrees over the horizon (under it there is the game's own ground or sea)
//   r, g, b    the square root of the light that comes from the rock itself, what the air takes already off it
//   a          how much of the air's own colour lies over it (0: sky; never under 0.4 where there is ground, so that the
//              page can tell the edge of a mountain from thin air)
import { clamp, erode, fbm, mix, noise, ridge, smooth } from './lib/ground.mjs';
export const LOW = -0.2, TALL = 7.2, FW = 8192, FH = 256;
/** by bearing from the north, clockwise: how high the skyline stands, in degrees; how red its rock; how much snow */
const LINE = [
  [0, 2.1, 0.7, 0], [18, 3.0, 0.3, 0.3], [34, 4.5, 0, 1], [50, 5.2, 0, 1], [64, 4.1, 0, 1], [82, 2.7, 0, 0.5], [98, 2.0, 0, 0], [116, 2.7, 0, 0], [134, 3.5, 0, 0.2],
  [152, 2.3, 0.1, 0], [172, 1.7, 0.5, 0], [190, 2.6, 0.9, 0], [207, 1.9, 1, 0], [222, 1.2, 1, 0], [236, 0.35, 1, 0], [246, 0, 1, 0], [302, 0, 1, 0], [314, 0.5, 1, 0], [327, 1.5, 1, 0], [343, 2.5, 1, 0], [360, 2.1, 0.7, 0],
];
const line = (b) => { for (let i = 0; i < LINE.length - 1; i++) if (b <= LINE[i + 1][0]) { const [p, q] = [LINE[i], LINE[i + 1]], t = smooth(p[0], q[0], b); return [1, 2, 3].map((k) => mix(p[k], q[k], t)); } return LINE[0].slice(1); };
const n = 2560, R = 14000, cell = (2 * R) / n, N = n * n, D = Math.PI / 180;
/**
 * @param sun the way to the sun (x east, y up, z south)
 * @param light what level ground of albedo 1 gives back: by the sun, by the sky
 */
export function farRange(sun, light) {
  const H = new Float32Array(N), RED = new Float32Array(N), SNOW = new Float32Array(N);
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) {
    const x = (i + 0.5) * cell - R, z = (j + 0.5) * cell - R, r = Math.hypot(x, z), [deg, red, snow] = line(((Math.atan2(x, -z) / D) + 360) % 360);
    RED[o] = red; SNOW[o] = snow;
    const land = smooth(0.05, 0.5, deg);
    let h = mix(-90, -14, land) + (noise(x / 900, z / 900, 311) * 12 + noise(x / 260, z / 260, 312) * 3) * land;
    const wx = x + noise(x / 1300, z / 1300, 301) * 420 + noise(x / 340, z / 340, 303) * 90, wz = z + noise(x / 1300, z / 1300, 302) * 420 + noise(x / 340, z / 340, 304) * 90, e = Math.tan(deg * D);
    // two walls, one behind the other, each a chain of peaks with valleys running out of it
    for (const [r0, wide, f, wave, seed] of [[5200, 1700, 0.74, 1700, 331], [8800, 2600, 1.0, 2700, 341]]) {
      const out = 1 - Math.abs(r - r0 - noise(x / 2600, z / 2600, seed + 5) * 1100) / wide;
      if (out <= 0 || deg < 0.05) continue;
      const k = smooth(0, 0.75, out), spine = clamp(ridge(wx / wave, wz / wave, 7, seed) * 1.18 - 0.16), peaks = 0.16 * out + 1.3 * spine ** 1.65;
      // (red country is cut in tables: tops flat and at the same few heights wherever they stand, for they are what is left
      // of one plain; steep sides, and a skirt of what fell from them)
      const lump = clamp(0.5 + fbm(wx / (wave * 0.62), wz / (wave * 0.62), 5, seed + 9) * 1.6), high = e * f * r;
      let table = 0;
      for (const [top, from] of [[58, 0.42], [128, 0.53], [215, 0.62], [300, 0.7]]) {
        // (where the skyline is to be low, the higher ones are fewer and then none)
        const at = from + 0.34 * smooth(0.75, 1.6, top / Math.max(high, 1)) + (1 - k) * 0.5, last = table;
        table = Math.max(table, last + (top - last) * (0.34 * smooth(at - 0.13, at, lump) + 0.66 * smooth(at, at + 0.022, lump)));
      }
      h = Math.max(h, mix(-8 + (14 + high) * k * peaks, -10 + table, red));
    }
    H[o] = h / cell;
  }
  const hard = Float32Array.from(RED, (v) => v * 0.55);
  erode(H, n, 700000, 4711, hard, { life: 70, cap: 3.4, wear: 0.3, drop: 0.22 });
  erode(H, n, 300000, 815, hard, { life: 34, cap: 5, wear: 0.42, drop: 0.18 });
  for (let o = 0; o < N; o++) H[o] *= cell;
  // loose rock slides until it can hold: no needles
  for (let pass = 0; pass < 14; pass++) for (let j = 1; j < n - 1; j++) for (let i = 1, o = j * n + 1; i < n - 1; i++, o++) {
    let to = 0, d = cell * mix(1.15, 2.6, RED[o]);
    const hold = d;
    for (const k of [-1, 1, -n, n]) if (H[o] - H[o + k] > d) { d = H[o] - H[o + k]; to = k; }
    if (to) { const m = (d - hold) * 0.42; H[o] -= m; H[o + to] += m; }
  }
  const at = (F, x, z) => { const u = clamp((x + R) / cell - 0.5, 0, n - 1.001), v = clamp((z + R) / cell - 0.5, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * n + i; return (F[o] * (1 - a) + F[o + 1] * a) * (1 - b) + (F[o + n] * (1 - a) + F[o + n + 1] * a) * b; };
  // what each point of it gives back
  const L = [new Float32Array(N), new Float32Array(N), new Float32Array(N)], sl = Math.hypot(sun[0], sun[2]), sx = sun[0] / sl, sz = sun[2] / sl, tan = sun[1] / sl;
  for (let j = 1; j < n - 1; j++) for (let i = 1, o = j * n + 1; i < n - 1; i++, o++) {
    const x = (i + 0.5) * cell - R, z = (j + 0.5) * cell - R, r = Math.hypot(x, z);
    if (r < 700 || H[o] < -60) continue;
    const gx = (H[o + 1] - H[o - 1]) / (2 * cell), gz = (H[o + n] - H[o - n]) / (2 * cell), q = 1 / Math.hypot(gx, 1, gz), slope = Math.hypot(gx, gz);
    let sunlit = clamp((-gx * sun[0] + sun[1] - gz * sun[2]) * q) / sun[1];
    if (sunlit > 0) for (let s = 20, lit = 1; s < 2200; s *= 1.22) { lit = Math.min(lit, 0.5 + (H[o] + 2 + tan * s - at(H, x + sx * s, z + sz * s)) / (0.02 * s + 8)); if (lit <= 0) { sunlit = 0; break; } if (s * 1.22 >= 2200) sunlit *= lit; }
    const hollow = (H[Math.max(0, o - 5)] + H[Math.min(N - 1, o + 5)] + H[Math.max(0, o - 5 * n)] + H[Math.min(N - 1, o + 5 * n)]) / 4 - H[o], open = clamp(0.85 - hollow / 90, 0.35, 1), v = 0.5 + 0.5 * noise(x / 130, z / 130, 77);
    // wood on what is gentle and low, grass between, rock where it is steep; red beds in bands; snow on the high shoulders
    const rocky = smooth(0.5, 0.85, slope + v * 0.16), high = smooth(230, 430, H[o] + v * 90);
    const band = 0.86 + 0.14 * Math.sin(H[o] * 0.16 + noise(x / 700, z / 700, 5) * 5) + 0.1 * noise(H[o] / 7, 3.3, 9);
    const wood = [0.05, 0.068, 0.036], grass = [0.17, 0.16, 0.08], rock = [0.21, 0.2, 0.185], red = [0.43 * band, 0.235 * band, 0.135 * band], sand = [0.5, 0.37, 0.24], snow = [0.8, 0.82, 0.86];
    const wooded = smooth(0.35, 0.6, fbm(x / 520, z / 520, 4, 88) + 0.5) * (1 - high), white = SNOW[o] * smooth(250, 420, H[o] + v * 110) * (1 - smooth(0.7, 1.15, slope));
    for (let c = 0; c < 3; c++) {
      let a = mix(mix(grass[c], wood[c], wooded), rock[c], rocky);
      a = mix(a, mix(sand[c], red[c], smooth(0.1, 0.35, slope)), RED[o]);
      a = mix(a, snow[c], white);
      L[c][o] = a * (light.sun[c] * sunlit + light.sky[c] * open);
    }
  }
  // looked at from the middle of the map, each bearing walked outward: what stands higher than all before it is seen
  const out = Buffer.alloc(FW * FH * 4), S = 2, sums = new Float32Array(FH * 5), P = FH * S;
  for (let col = 0; col < FW; col++) {
    sums.fill(0);
    for (let s = 0; s < S; s++) {
      // (u as the sky's own: 0.5 + atan2(z, x) / 2 pi)
      const b = ((col + (s + 0.5) / S) / FW - 0.5) * 2 * Math.PI, c = Math.cos(b), d = Math.sin(b);
      let row = 0;
      for (let r = 1100; r < R - 60 && row < P; r += Math.max(5, r * 0.0012)) {
        const x = c * r, z = d * r, y = at(H, x, z) - (r * r) / 14.6e6;
        if (y < -60) continue;
        const e = (Math.atan2(y, r) / D - LOW) / TALL, to = Math.min(P, Math.ceil(e * P));
        if (to <= row) continue;
        // (the air: half of what is there is lost in 4.4 km, and more of it low down)
        const T = Math.min(0.58, Math.exp(-r / 6400) * mix(0.5, 1, smooth(-20, 260, y)));
        const l = L.map((F) => at(F, x, z) * T);
        for (; row < to; row++) { const k = (row / S | 0) * 5; sums[k] += l[0]; sums[k + 1] += l[1]; sums[k + 2] += l[2]; sums[k + 3] += 1 - T; sums[k + 4]++; }
      }
    }
    for (let y = 0; y < FH; y++) {
      const k = y * 5, m = sums[k + 4], o = ((FH - 1 - y) * FW + col) * 4;
      if (!m) continue;
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(255 * Math.sqrt(clamp(sums[k + c] / m)));
      // (by fours, which a packed picture keeps in half the room)
      out[o + 3] = Math.min(255, Math.round((255 * sums[k + 3]) / (S * S) / 4) * 4);
    }
  }
  return out;
}
