// The ruined town as it is drawn from far off: what stops a body, and no more than that, but broken as the town is
// (2026-12-27; it was plain blocks painted one brown, and read as cardboard against the sand). A wall's top goes up and
// down along it, sand is banked up its foot and dark has run down from its head, and its stone is laid by the same
// pictures the near walls have, at the same size, once the eye is near enough to tell (see Ruins.dress).
import * as THREE from 'three';
import { hash, ruinAt, type Paint, type Place, type V3 } from '../sim/ruins';
import { BRIGHT, LAYER, PAINTS, TILE, type Solid } from './ruins-shape';

type V2 = [number, number];

export class RuinsFar {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  /** the wash of each point without its picture's own colour (three), and which picture (one); and the colour its picture comes to */
  private tint: number[] = [];
  private mean: number[] = [];

  get triangles() {
    return this.pos.length / 9;
  }

  private tri(a: V3, b: V3, c: V3, paint: Paint, uv: V2[], wash: number[]) {
    const P = PAINTS[paint], t = TILE[paint];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    [a, b, c].forEach((q, i) => {
      this.pos.push(q[0], q[1], q[2]);
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.uv.push(uv[i][0] / t, uv[i][1] / t);
      // (paler and yellower where the sand lies, darker and greyer where the rain has run)
      const k = wash[i], warm = k > 1 ? 1 : 0.97 + 0.03 * k;
      const c3 = [P.tint[0] * k, P.tint[1] * k * (k > 1 ? 0.97 : 1), P.tint[2] * k * (k > 1 ? 0.86 : 1) * warm];
      this.tint.push(c3[0] / BRIGHT, c3[1] / BRIGHT, c3[2] / BRIGHT, LAYER[paint]);
      this.mean.push(P.mean[0] * c3[0], P.mean[1] * c3[1], P.mean[2] * c3[2]);
    });
  }
  private quad(a: V3, b: V3, c: V3, d: V3, paint: Paint, uv: V2[], wash: number[]) {
    this.tri(a, b, c, paint, [uv[0], uv[1], uv[2]], [wash[0], wash[1], wash[2]]);
    this.tri(a, c, d, paint, [uv[0], uv[2], uv[3]], [wash[0], wash[2], wash[3]]);
  }

  /** a thing that stops a body, as it is drawn from far off: a wall's block (its sides of stone, its top of what its heart is), a floor, a ramp's top, a heap */
  add(s: Solid, p: Place) {
    if (!s.far) return;
    const at = (x: number, y: number, z: number) => ruinAt(p, x, z, y), seed = Math.round((p.x * 7 + p.z * 13) * 3), paint = s.far;
    const flat = (q: V3): V2 => [q[0], q[2]];
    if (s.k === 'box') {
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw), corner = (x: number, y: number, z: number) => at(s.x + x * c + z * sn, s.y + y, s.z - x * sn + z * c);
      const stone = paint === 'stone', cap: Paint = stone ? 'core' : paint, long = s.hx * 2, tall = s.hy * 2;
      // (a wall long enough to be seen as one is broken along its top, a metre or two at a time, deeper where it is high)
      const n = stone && long > 1.5 && tall > 1.6 ? Math.max(2, Math.min(24, Math.round(long / 1.7))) : 1, k = Math.round((s.x + s.z * 3) * 11) + seed;
      const top = Array.from({ length: n + 1 }, (_, i) => (n === 1 ? s.hy : s.hy - Math.min(0.9, tall * 0.13) * hash(i, k, 5) ** 2.2 + 0.12 * hash(i, k, 9)));
      const foot = 0.94 + 0.3 * hash(k, 3, 1), head = (i: number) => 0.6 + 0.34 * hash(i, k, 2), mid = (i: number) => 0.84 + 0.24 * hash(i, k, 7), M = Math.min(1.1, tall * 0.35);
      const xs = Array.from({ length: n + 1 }, (_, i) => -s.hx + (long * i) / n);
      for (const side of [1, -1]) for (let i = 0; i < n; i++) {
        const [l, r] = side > 0 ? [i, i + 1] : [i + 1, i], z = side * s.hz, xa = xs[l], xb = xs[r], U = (x: number) => x + s.hx, V = (y: number) => y + s.y;
        const rows: [number, number, number, number][] = tall > 1.6 && n > 1
          ? [[-s.hy, -s.hy, foot * 1.1, foot * 1.1], [-s.hy + M, -s.hy + M, mid(l), mid(r)], [Math.min(top[l], top[r]) - M * 0.9, Math.min(top[l], top[r]) - M * 0.9, mid(l + 9), mid(r + 9)], [top[l], top[r], head(l), head(r)]]
          : [[-s.hy, -s.hy, foot, foot], [top[l], top[r], mid(l), mid(r)]];
        for (let j = 0; j + 1 < rows.length; j++) {
          const [ya, yb, wa, wb] = rows[j], [yc, yd, wc, wd] = rows[j + 1];
          this.quad(corner(xa, ya, z), corner(xb, yb, z), corner(xb, yd, z), corner(xa, yc, z), paint, [[U(xa), V(ya)], [U(xb), V(yb)], [U(xb), V(yd)], [U(xa), V(yc)]], [wa, wb, wd, wc]);
        }
      }
      for (const [x, y, side] of [[-s.hx, top[0], -1], [s.hx, top[n], 1]]) {
        const z = side * s.hz;
        this.quad(corner(x, -s.hy, z), corner(x, -s.hy, -z), corner(x, y, -z), corner(x, y, z), paint, [[0, -s.hy + s.y], [2 * s.hz, -s.hy + s.y], [2 * s.hz, y + s.y], [0, y + s.y]], [foot, foot, head(0), head(1)]);
      }
      for (let i = 0; i < n; i++) {
        const a = corner(xs[i], top[i], s.hz), b = corner(xs[i + 1], top[i + 1], s.hz), d = corner(xs[i + 1], top[i + 1], -s.hz), e = corner(xs[i], top[i], -s.hz);
        this.quad(a, b, d, e, cap, [flat(a), flat(b), flat(d), flat(e)], [mid(i), mid(i + 1), mid(i + 1), mid(i)]);
      }
      return;
    }
    const wash = (q: V3) => 0.86 + 0.24 * hash(Math.round(q[0]), Math.round(q[2]), 3);
    if (s.k === 'sheet') {
      for (let i = 0; i < s.index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => at(s.verts[s.index[i + k] * 3], s.verts[s.index[i + k] * 3 + 1], s.verts[s.index[i + k] * 3 + 2]));
        this.tri(a, b, c, paint, [flat(a), flat(b), flat(c)], [wash(a), wash(b), wash(c)]);
      }
      return;
    }
    // (a slab: the four corners of its top come first, in order round it; whichever way round, it is seen from above)
    const q = [0, 1, 2, 3].map((k) => at(s.pts[k * 3], s.pts[k * 3 + 1], s.pts[k * 3 + 2]));
    const up = (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) > 0, [a, b, c, d] = up ? q : [q[3], q[2], q[1], q[0]];
    this.quad(a, b, c, d, paint, [flat(a), flat(b), flat(c), flat(d)], [wash(a), wash(b), wash(c), wash(d)]);
  }

  /** its shape, painted with the colour each picture comes to; and what its points' colours are once the pictures are laid on it */
  made(): { shape: THREE.BufferGeometry; pictured: THREE.BufferAttribute } {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3, nor = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nor[i * 4 + k] = Math.round(this.nor[i * 3 + k] * 127);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.mean, 3));
    return { shape: g, pictured: new THREE.BufferAttribute(Uint8Array.from(this.tint, (v) => Math.round(Math.min(1, v) * 255)), 4, true) };
  }
}
