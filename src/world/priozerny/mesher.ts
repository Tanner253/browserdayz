// Shapes laid into one piece for each stuff: PRIOZERNY's pavements, walls, steps, columns and rubble are thousands of
// small solids and a dozen things to draw. A box is said by its half sizes and its frame, in the world's own measure; its
// picture is laid by the metre, so that a brick is a brick on a kerb and on a quay.

import * as THREE from 'three';
import { physics, type Surface } from '../../core/physics';
import type { MatKey } from '../buildings';

const V = new THREE.Vector3(), N = new THREE.Vector3();
type V3 = THREE.Vector3Like;

export class Laid {
  pos: number[] = []; norm: number[] = []; uv: number[] = []; idx: number[] = [];
  constructor(readonly tile: number) {}
  /** a flat piece of four corners, anticlockwise as it is looked at, its picture along its first side */
  quad(a: V3, b: V3, c: V3, d: V3, u0 = 0, v0 = 0) {
    const n = this.pos.length / 3, ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = d.x - a.x, wy = d.y - a.y, wz = d.z - a.z;
    N.set(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx).normalize();
    const U = Math.hypot(ux, uy, uz) / this.tile, W = Math.hypot(wx, wy, wz) / this.tile;
    for (const p of [a, b, c, d]) this.pos.push(p.x, p.y, p.z), this.norm.push(N.x, N.y, N.z);
    this.uv.push(u0, v0, u0 + U, v0, u0 + U, v0 + W, u0, v0 + W);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** a box: half sizes, and where it stands (`but`: faces left out, by '+x' '-x' '+y' '-y' '+z' '-z') */
  box(hx: number, hy: number, hz: number, m: THREE.Matrix4, but = '') {
    const e = m.elements, s = Math.abs(e[12] * 0.37 + e[14] * 0.71 + e[13]) % 1;
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x * hx, y * hy, z * hz).applyMatrix4(m);
    if (!but.includes('+z')) this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), s, s);
    if (!but.includes('-z')) this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), s, 0);
    if (!but.includes('+x')) this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), 0, s);
    if (!but.includes('-x')) this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), 0, s);
    if (!but.includes('+y')) this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), s, 0);
    if (!but.includes('-y')) this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), s, 0);
    return this;
  }
  /** a box told by its sides in a frame: as a plan's fittings are */
  slab(m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, but = '') {
    return this.box((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, m.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), but);
  }
  /** another geometry, moved where it stands (a pillar, a bowl); `per`: how many metres one whole of its own picture is, each way */
  take(g: THREE.BufferGeometry, m: THREE.Matrix4, per: [number, number] = [1, 1]) {
    const n = this.pos.length / 3, P = g.getAttribute('position'), Q = g.getAttribute('normal'), U = g.getAttribute('uv'), R = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(m); this.pos.push(V.x, V.y, V.z);
      V.fromBufferAttribute(Q, i).applyMatrix3(R).normalize(); this.norm.push(V.x, V.y, V.z);
      this.uv.push(U ? (U.getX(i) * per[0]) / this.tile : 0, U ? (U.getY(i) * per[1]) / this.tile : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(n + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(n + i);
    g.dispose();
    return this;
  }
  /** a pipe from one spot to another */
  pipe(a: V3, b: V3, r: number, sides = 7) {
    const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), L = d.length();
    if (L < 1e-3) return this;
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V.set(0, 1, 0), d.normalize())).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    return this.take(new THREE.CylinderGeometry(r, r, L, sides, 1, true), m, [2 * Math.PI * r, L]);
  }
  made(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

/** what lies flat on the ground, its own paints: src/world/priozerny/city.ts */
export type GroundKey = 'pavement' | 'yard' | 'slabs' | 'cast_ground' | 'rubble' | 'velvet';
/** the parts of the city: each drawn while the eye is about, so that the lane to the south costs nothing on the square */
export const ZONES = ['upper', 'lower', 'south', 'far'] as const;
export type Zone = (typeof ZONES)[number];
export const zoneOf = (x: number, z: number): Zone => (z > -74 ? 'south' : x < -1050 ? 'upper' : 'lower');

/** the city's stuffs: one piece for each stuff in each part of it. `big`: for what makes the outline, seen as far as the houses are */
export class Stock {
  readonly laid = new Map<string, { zone: Zone; key: MatKey | GroundKey; l: Laid }>();
  constructor(private tile: (key: MatKey | GroundKey) => number) {}
  of(key: MatKey | GroundKey, zone: Zone): Laid {
    const k = `${zone}|${key}`;
    if (!this.laid.has(k)) this.laid.set(k, { zone, key, l: new Laid(this.tile(key)) });
    return this.laid.get(k)!.l;
  }
  at(key: MatKey | GroundKey, x: number, z: number) { return this.of(key, zoneOf(x, z)); }
  big(key: MatKey) { return this.of(key, 'far'); }
}

/** a frame at (x, y, z) turned about the upright (its +z toward (sin, cos)), then pitched about its own x and rolled about its own z */
export const frame = (x: number, y: number, z: number, rot = 0, pitch = 0, tilt = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, rot, tilt, 'YXZ')).setPosition(x, y, z);
/** a spot in a frame, in the world */
export const spot = (m: THREE.Matrix4, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m);

/** what stops a body and a shot in the place of a box */
export function solid(hx: number, hy: number, hz: number, m: THREE.Matrix4, surface: Surface = 'concrete') {
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(p, q, s);
  physics.addStaticQuat(physics.R.ColliderDesc.cuboid(hx, hy, hz), surface, p, q);
}
/** the same, told by its sides in a frame */
export const solidSlab = (m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, surface: Surface = 'concrete') =>
  solid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, m.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), surface);

/** dice of its own for a spot, 0 to 1 */
export const die = (a: number, b: number, c = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
