// The half of the tower that came down (2026-12-28; "the half-fallen tower must read from the air: torn slabs, rebar, a
// rubble slope one can climb"): a hill of broken concrete against the stump, down to the west as it fell and spilt over
// the street before it. It is a way in: up the south tongue of it to the third floor, up the west one to the same, and
// by its ridge to the stump's top. Its slope is one skin, which stops a body, with everything that lies on it laid by dice.

import * as THREE from 'three';
import { physics } from '../../core/physics';
import { CITY } from '../../sim/priozerny';
import { type Laid, type Stock, die, frame, solid, solidSlab, spot } from './mesher';
import type { Height } from './streets';

/** the stump's half width and half depth, and from one of its floors to the next */
const W = 5.25, D = 7.5, F = 2.9, CELL = 0.7;

/** how high the heap stands over the stump's floor, in the stump's own frame */
export function heap(x: number, z: number): number {
  const out = Math.max(0, -W - x), before = Math.max(0, z - D), past = (v: number, a: number, b: number) => Math.max(0, a - v, v - b);
  // (their edges waver and their feet fan out: with straight ones the south tongue was a swept ramp)
  const bx = 0.5 * Math.sin(z * 0.9 + 0.6) + 0.3 * Math.sin(z * 2.1), bz = 0.55 * Math.sin(x * 0.8) + 0.3 * Math.sin(x * 1.9 + 2);
  // the west tongue to the third floor's torn wall, the ridge to the stump's top, the south tongue over the street
  // (each level with its floor for the last pace: a lip there stopped a body one time in four)
  const west = 2 * F - 0.03 - 0.46 * Math.max(0, out - 0.9) - 0.9 * past(z + bz, 1.0 - 0.08 * out, 6.4 + 0.08 * out) - (x > -W ? 9 : 0);
  const ridge = 3 * F + 0.02 - 0.54 * Math.max(0, out - 0.9) - 1.15 * past(z, -5.6, -1.7) - (x > -W ? 9 : 0);
  const south = 2 * F - 0.03 - 0.56 * Math.max(0, before - 0.9) - 0.95 * past(x + bx, -4.7 - 0.12 * before, -1.7 + 0.12 * before) - (z < D ? 9 : 0);
  // (the two ways up it are trodden smoother than the rest: walked with a body, the south one stopped it half way)
  const off = Math.min(past(z, 3.0, 4.4) + (x > -W ? 9 : 0), past(x, -3.9, -2.5) + (z < D ? 9 : 0)), near = Math.min(1, (out + before) / 1.4) * (0.35 + 0.65 * Math.min(1, off / 1.5));
  const e = Math.max(west, ridge, south);
  return e + near * (0.32 * Math.sin(x * 0.9 + z * 0.55) * Math.sin(z * 0.8 - x * 0.3) + 0.26 * (die(Math.round(x / CELL), Math.round(z / CELL), 9) - 0.5));
}

/** a bar of the iron that was in it, bent as it was pulled */
function bar(iron: Laid, m: THREE.Matrix4, from: [number, number, number], k: number, long: number) {
  let p = spot(m, ...from), dir = new THREE.Vector3(die(k, 1) - 0.5, 0.35 + die(k, 2) * 0.6, die(k, 3) - 0.5).normalize();
  for (let i = 0; i < 4; i++) { const q = p.clone().addScaledVector(dir, long / 4); iron.pipe(p, q, 0.011, 4); p = q; dir.add(new THREE.Vector3((die(k, i, 4) - 0.5) * 0.9, -0.28 * i, (die(k, i, 5) - 0.5) * 0.9)).normalize(); }
}

export function rubble(st: Stock, H: Height) {
  const at = CITY.find((b) => b.type === 'tower_fallen');
  if (!at) return;
  const m = frame(at.x, at.floor, at.z, at.rot), skin = st.of('rubble', 'far'), cast = st.big('wall_concrete'), grey = st.big('concrete'), panel = st.big('plaster_grey'), brick = st.big('brick_bared'), iron = st.big('roof_iron');
  const land = (x: number, z: number) => { const p = spot(m, x, 0, z); return H(p.x, p.z) - at.floor; };
  // ---- the skin: quads along the stump's own walls, so that it meets them; drawn and solid where it is over the ground
  const verts: number[] = [], tris: number[] = [], inside = (x: number, z: number) => x > -W + 0.1 && x < W - 0.1 && z < D - 0.1 && z > -D + 0.1;
  for (let i = -26; i < 16; i++) for (let j = -40; j < 20; j++) {
    const x0 = -W + i * CELL, z0 = D + j * CELL, c: [number, number][] = [[x0, z0], [x0, z0 + CELL], [x0 + CELL, z0 + CELL], [x0 + CELL, z0]];
    if (inside(x0 + CELL / 2, z0 + CELL / 2)) continue;
    const h = c.map(([x, z]) => heap(x, z)), g = c.map(([x, z]) => land(x, z));
    if (h.every((v, k) => v < g[k] + 0.03)) continue;
    const p = c.map(([x, z], k) => spot(m, x, Math.max(h[k], g[k] - 0.12), z)), v = verts.length / 3;
    // (its two faces each their own, so that it is broken and not a dune)
    for (const [a, b, d] of (i + j) % 2 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) {
      const N = new THREE.Vector3().subVectors(p[b], p[a]).cross(new THREE.Vector3().subVectors(p[d], p[a])).normalize(), q = skin.pos.length / 3;
      // (its picture laid from the side it faces most: laid from over it, a steep flank was drawn out in stripes)
      for (const k of [a, b, d]) {
        const [u, w] = N.y > 0.62 ? [p[k].x, p[k].z] : Math.abs(N.x) > Math.abs(N.z) ? [p[k].z, p[k].y] : [p[k].x, p[k].y];
        skin.pos.push(p[k].x, p[k].y, p[k].z); skin.norm.push(N.x, N.y, N.z); skin.uv.push(u / skin.tile, w / skin.tile);
      }
      skin.idx.push(q, q + 1, q + 2);
    }
    for (const q of p) verts.push(q.x, q.y, q.z);
    tris.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  physics.addStatic(physics.R.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(tris), physics.R.TriMeshFlags.FIX_INTERNAL_EDGES), 'gravel', { x: 0, y: 0, z: 0 });
  // ---- what lies on it: lumps, slabs with their iron, whole panels of the wall with a window in them
  /** a spot on the heap by dice, and how it lies there; nothing big on the two ways up it */
  const lie = (k: number, way = false) => {
    for (let t = 0; t < 14; t++) {
      const x = -W - 15 + die(k, t, 11) * 21, z = -11 + die(k, t, 12) * 29;
      if (inside(x, z) || (x > -W - 0.4 && x < W && z < D + 0.4)) continue;
      const h = heap(x, z);
      if (h < land(x, z) + 0.1 || (way && ((z > 0.7 && z < 6.7) || (x > -5.3 && x < -1.0)))) continue;
      const e = 0.8;
      return { x, y: h, z, pitch: Math.atan2(heap(x, z - e) - heap(x, z + e), 2 * e), tilt: Math.atan2(heap(x + e, z) - heap(x - e, z), 2 * e) };
    }
    return null;
  };
  for (let k = 0; k < 330; k++) {
    const p = lie(k);
    if (!p) continue;
    const s = 0.09 + 0.3 * die(k, 21) ** 2.2, key = die(k, 22);
    (key < 0.5 ? grey : key < 0.78 ? cast : brick).box(s * (1 + die(k, 23)), s * (0.35 + 0.4 * die(k, 24)), s * (0.7 + die(k, 25) * 0.7), m.clone().multiply(frame(p.x, p.y + s * 0.1, p.z, die(k, 26) * 6.28, p.pitch + (die(k, 27) - 0.5) * 1.1, p.tilt + (die(k, 28) - 0.5) * 1.1)));
  }
  // (the two ways up: nothing on them to be climbed over, but broken small, not swept)
  for (let k = 0; k < 260; k++) {
    const south = k % 2 > 0, u = die(k, 41), v = (die(k, 42) - 0.5) * 6.5, x = south ? -3.2 + v * (0.7 + 0.5 * u) : -W - 0.6 - u * 13.5, z = south ? D + 0.6 + u * 11 : 3.7 + v, h = heap(x, z);
    if (h < land(x, z) + 0.04) continue;
    const s = 0.05 + 0.13 * die(k, 43) ** 2;
    (k % 5 < 2 ? grey : k % 5 < 4 ? cast : brick).box(s * (1 + die(k, 44)), s * (0.4 + 0.4 * die(k, 45)), s * (0.7 + die(k, 46) * 0.6), m.clone().multiply(frame(x, h + s * 0.15, z, die(k, 47) * 6.28, (die(k, 48) - 0.5) * 1.2, (die(k, 49) - 0.5) * 1.2)));
  }
  for (let k = 0; k < 44; k++) {
    const p = lie(k + 1000, true);
    if (!p) continue;
    const a = 0.5 + 0.9 * die(k, 31), b = 0.4 + 0.7 * die(k, 32), f = m.clone().multiply(frame(p.x, p.y + 0.06, p.z, die(k, 33) * 6.28)).multiply(frame(0, 0, 0, 0, p.pitch * 0.5 + (die(k, 34) - 0.5) * 0.9, p.tilt * 0.5 + (die(k, 35) - 0.5) * 0.9));
    (k % 3 ? cast : grey).box(a, 0.1, b, f); solid(a, 0.1, b, f);
    for (let q = 0; q < 3; q++) bar(iron, f, [a, 0, (q / 2 - 0.5) * b * 1.5], k * 7 + q, 0.7 + die(k, q, 36));
  }
  const window = (f: THREE.Matrix4) => { for (const [x0, x1, y0, y1] of [[-1.7, -0.8, -1.4, 1.4], [0.8, 1.7, -1.4, 1.4], [-0.8, 0.8, -1.4, -0.55], [-0.8, 0.8, 0.85, 1.4]] as const) panel.slab(f, x0, x1, y0, y1, -0.13, 0.13), solidSlab(f, x0, x1, y0, y1, -0.13, 0.13); for (const x of [-0.78, 0, 0.78]) st.big('trim_white').slab(f, x - 0.03, x + 0.03, -0.55, 0.85, -0.04, 0.04); };
  for (const [x, z, rot, pitch, tilt] of [[-9.6, 8.6, 0.5, -1.05, 0.12], [-14.2, -4.4, -1.3, -1.25, 0.1], [-11.5, -9.4, 2.7, -0.95, -0.14], [1.6, 11.8, 0.25, -0.75, 0.3], [-8.4, 12.6, -0.4, -1.4, -0.06]]) window(m.clone().multiply(frame(x, Math.max(heap(x, z), land(x, z)) + 0.55, z, rot, pitch, tilt)));
  // a flight of its stairs, thrown out whole; the floors of three rooms leaning on each other against the stump
  const stair = m.clone().multiply(frame(-6.2, land(-6.2, 13.4) + 0.5, 13.2, 1.9, 0.5, 0.25));
  for (let k = 0; k < 9; k++) cast.slab(stair, -0.6, 0.6, k * 0.16 - 0.72, k * 0.16 - 0.5, k * 0.28 - 1.3, k * 0.28 - 1.0);
  for (const [x, z, rot, pitch] of [[-7.4, -7.2, -1.5, -0.95], [-8.4, 7.3, -1.35, -0.72], [-11.2, -1.4, -1.6, -0.5]] as const) {
    const f = m.clone().multiply(frame(x, heap(x, z) + 0.35, z, rot, pitch, 0.08));
    cast.box(1.6, 0.11, 2.3, f); solid(1.6, 0.11, 2.3, f); st.big('floor_lino').slab(f, -1.5, 1.45, 0.11, 0.122, -2.2, 2.1);
    for (let q = 0; q < 7; q++) bar(iron, f, [-1.4 + q * 0.46, 0, 2.3], q + 400 + x, 1.1);
  }
}
