// Small sums for making ground without the game: steady random numbers, noise, ridges, and rain that wears it down
// (from Red Canyon's tools/lib.mjs). Used by scripts/far-range.mjs.
export const rng = (seed) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
/** smooth noise, about -1 to 1 */
export function noise(x, y, s = 0) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j,
    g = (a, b) => {
      const h = (hash(i + a, j + b, s) / 4294967296) * 6.2831853;
      return Math.cos(h) * (u - a) + Math.sin(h) * (v - b);
    },
    f = (t) => t * t * t * (t * (t * 6 - 15) + 10),
    U = f(u),
    V = f(v),
    a = g(0, 0),
    b = g(1, 0),
    c = g(0, 1),
    d = g(1, 1);
  return 1.5 * (a + (b - a) * U + (c - a) * V + (a - b - c + d) * U * V);
}
export const fbm = (x, y, o = 5, s = 0, gain = 0.5) => {
  let a = 1,
    f = 1,
    t = 0,
    n = 0;
  for (let i = 0; i < o; i++) {
    t += a * noise(x * f, y * f, s + i * 17);
    n += a;
    a *= gain;
    f *= 2.03;
  }
  return t / n;
};
/** sharp crests, 0 to 1 */
export const ridge = (x, y, o = 5, s = 0) => {
  let a = 0.5,
    f = 1,
    t = 0,
    w = 1;
  for (let i = 0; i < o; i++) {
    let v = 1 - Math.abs(noise(x * f, y * f, s + i * 31));
    v *= v * w;
    w = Math.min(1, Math.max(0, v * 2));
    t += v * a;
    a *= 0.5;
    f *= 2.07;
  }
  return t;
};
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** rain: many drops, each carrying soil downhill. `hard` (0..1 a cell) says how much a place resists */
export function erode(H, n, drops, seed, hard, o = {}) {
  const { inertia = 0.05, cap = 4, min = 0.01, wear = 0.3, drop = 0.3, dry = 0.012, g = 4, life = 60 } = o,
    R = rng(seed);
  for (let q = 0; q < drops; q++) {
    let x = 1 + R() * (n - 3),
      y = 1 + R() * (n - 3),
      dx = 0,
      dy = 0,
      v = 1,
      w = 1,
      s = 0;
    for (let k = 0; k < life; k++) {
      const i = x | 0,
        j = y | 0,
        u = x - i,
        t = y - j,
        p = j * n + i,
        a = H[p],
        b = H[p + 1],
        c = H[p + n],
        d = H[p + n + 1],
        gx = (b - a) * (1 - t) + (d - c) * t,
        gy = (c - a) * (1 - u) + (d - b) * u,
        h = a * (1 - u) * (1 - t) + b * u * (1 - t) + c * (1 - u) * t + d * u * t;
      dx = dx * inertia - gx * (1 - inertia);
      dy = dy * inertia - gy * (1 - inertia);
      const l = Math.hypot(dx, dy);
      if (l < 1e-6) break;
      dx /= l;
      dy /= l;
      x += dx;
      y += dy;
      if (x < 1 || y < 1 || x > n - 3 || y > n - 3) break;
      const i2 = x | 0,
        j2 = y | 0,
        u2 = x - i2,
        t2 = y - j2,
        p2 = j2 * n + i2,
        h2 =
          H[p2] * (1 - u2) * (1 - t2) + H[p2 + 1] * u2 * (1 - t2) + H[p2 + n] * (1 - u2) * t2 + H[p2 + n + 1] * u2 * t2,
        dh = h2 - h,
        C = Math.max(-dh, min) * v * w * cap;
      const add = (m) => {
        H[p] += m * (1 - u) * (1 - t);
        H[p + 1] += m * u * (1 - t);
        H[p + n] += m * (1 - u) * t;
        H[p + n + 1] += m * u * t;
      };
      if (s > C || dh > 0) {
        const m = dh > 0 ? Math.min(dh, s) : (s - C) * drop;
        s -= m;
        add(m);
      } else {
        const m = Math.min((C - s) * wear, -dh) * (1 - hard[p]);
        s += m;
        add(-m);
      }
      v = Math.sqrt(Math.max(0, v * v - dh * g));
      w *= 1 - dry;
    }
  }
}
