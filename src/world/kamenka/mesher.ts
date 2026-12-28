// Shapes laid into one piece for each stuff: KAMENKA's kerbs, walls between the levels, stairs and boards are thousands of
// small solids and a dozen things to draw. All is said in the town's own measure (src/sim/kamenka-ground.ts: u east, v down
// the street, heights over its old floor) and laid in the world's. (Of the kind of the city's, src/world/priozerny/mesher.ts.)

import * as THREE from 'three';
import { physics, type Surface } from '../../core/physics';
import { KAM } from '../../sim/kamenka-ground';
import { KAM_FLOOR } from '../worldgen/kamenka';
import type { MatKey } from '../buildings';

/** the paints that are this town's streets' and no house's */
export type StreetKey = 'cobbles' | 'setts' | 'flags' | 'stone' | 'kerb';
export type Stuff = MatKey | StreetKey;
export type V3 = [number, number, number];

/** the town's frame: a spot (u, height, v) of it in the world */
export const TOWN_AT = new THREE.Matrix4().makeRotationY(KAM.rot).setPosition(KAM.x, KAM_FLOOR, KAM.z);
const TURN = new THREE.Matrix3().setFromMatrix4(TOWN_AT);
/** a frame in the town: at (u, y, v), turned about the upright, pitched and rolled */
export const frame = (u: number, y: number, v: number, turn = 0, pitch = 0, roll = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, turn, roll, 'YXZ')).setPosition(u, y, v);
/** dice of its own for a spot, 0 to 1 */
export const die = (a: number, b: number, c = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };

const N = new THREE.Vector3(), P = new THREE.Vector3();
export class Laid {
  pos: number[] = []; norm: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  constructor(readonly tile: number) {}
  private point(u: number, y: number, v: number, n: THREE.Vector3, s: number, t: number, shade: number) {
    P.set(u, y, v).applyMatrix4(TOWN_AT);
    this.pos.push(P.x, P.y, P.z);
    this.norm.push(n.x, n.y, n.z);
    this.uv.push(s, t);
    this.col.push(shade, shade, shade);
  }
  /** a flat piece of four corners, anticlockwise as it is looked at, its picture along its first side */
  quad(a: V3, b: V3, c: V3, d: V3, s0 = 0, t0 = 0, shade = 1) {
    const n = this.pos.length / 3, U = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / this.tile, W = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / this.tile;
    N.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(P.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize().applyMatrix3(TURN);
    const m = N.clone();
    [[a, 0, 0], [b, U, 0], [c, U, W], [d, 0, W]].forEach(([p, s, t]) => { const q = p as V3; this.point(q[0], q[1], q[2], m, s0 + (s as number), t0 + (t as number), shade); });
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    return this;
  }
  /** what lies on the ground: rows of points across it, each [u, height, v], its picture by `at` (metres) */
  sheet(rows: V3[][], at: (i: number, j: number, p: V3) => [number, number], shade: (p: V3) => number = () => 1) {
    const n = this.pos.length / 3, W = rows[0].length, up = new THREE.Vector3();
    const p = (i: number, j: number) => rows[Math.max(0, Math.min(rows.length - 1, i))][Math.max(0, Math.min(W - 1, j))];
    for (let i = 0; i < rows.length; i++) for (let j = 0; j < W; j++) {
      const a = p(i - 1, j), b = p(i + 1, j), c = p(i, j - 1), d = p(i, j + 1);
      N.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(up.set(d[0] - c[0], d[1] - c[1], d[2] - c[2]));
      if (N.y < 0) N.negate();
      if (N.lengthSq() < 1e-9) N.set(0, 1, 0);
      N.normalize().applyMatrix3(TURN);
      const q = rows[i][j], [s, t] = at(i, j, q);
      this.point(q[0], q[1], q[2], N.clone(), s / this.tile, t / this.tile, shade(q));
    }
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < W; j++) {
      const a = n + i * W + j, b = a + 1, c = a + W, d = c + 1, A = rows[i][j], B = rows[i][j + 1], C = rows[i + 1][j];
      // (whichever way it is wound, it is seen from above)
      if ((B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]) > 0) this.idx.push(a, b, c, b, d, c); else this.idx.push(a, c, b, b, c, d);
    }
    return this;
  }
  /** a box told by its sides in a frame of the town (`but`: faces left out, by '+x' '-x' '+y' '-y' '+z' '-z') */
  slab(m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, but = '', shade = 1) {
    const q = new THREE.Vector3(), p = (x: number, y: number, z: number): V3 => { q.set(x, y, z).applyMatrix4(m); return [q.x, q.y, q.z]; }, e = m.elements;
    const s = die(e[12] + x0, e[14] + z0, y0), k = [y0 / this.tile, x0 / this.tile + s, z0 / this.tile + s];
    if (!but.includes('+z')) this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), k[1], k[0], shade);
    if (!but.includes('-z')) this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), k[1], k[0], shade);
    if (!but.includes('+x')) this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), k[2], k[0], shade);
    if (!but.includes('-x')) this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), k[2], k[0], shade);
    if (!but.includes('+y')) this.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), k[1], k[2], shade);
    if (!but.includes('-y')) this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), k[1], k[2], shade);
    return this;
  }
  /** a round bar from one spot of the town to another */
  pipe(a: V3, b: V3, r: number, sides = 6) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(), x = new THREE.Vector3(), y = new THREE.Vector3(), n = this.pos.length / 3;
    if (L < 1e-3) return this;
    d.normalize();
    x.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize();
    y.copy(d).cross(x);
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * Math.PI * 2, o = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)), w = o.clone().applyMatrix3(TURN);
      for (const e of [0, 1]) this.point(A.x + o.x * r + d.x * L * e, A.y + o.y * r + d.y * L * e, A.z + o.z * r + d.z * L * e, w, (k / sides) * 0.2, (L * e) / this.tile, 1);
      if (k < sides) { const q = n + k * 2; this.idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
    return this;
  }
  made(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

/** the town's stuffs, one piece for each: `far` what makes its outline and its ground, `near` what is only seen close to */
export class Stock {
  readonly laid = new Map<string, { key: Stuff; near: boolean; l: Laid }>();
  constructor(private tile: (key: Stuff) => number) {}
  private of(key: Stuff, near: boolean) {
    const k = `${key}|${near}`;
    if (!this.laid.has(k)) this.laid.set(k, { key, near, l: new Laid(this.tile(key)) });
    return this.laid.get(k)!.l;
  }
  far(key: Stuff) { return this.of(key, false); }
  near(key: Stuff) { return this.of(key, true); }
}

/** what stops a body and a shot in the place of a box told by its sides in a frame of the town */
export function solid(m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, surface: Surface = 'concrete') {
  if (!physics.world) return;
  const w = TOWN_AT.clone().multiply(m).multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  w.decompose(p, q, s);
  physics.addStaticQuat(physics.R.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), surface, p, q);
}
