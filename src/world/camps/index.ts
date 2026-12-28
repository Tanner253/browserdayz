// The camps of tents as they are seen, over what the map lays by itself (src/sim/camps.ts): the army camp's trenches
// faced with boards and floored with duckboards, its gate and its knife-rests, the mast, the mat its helicopters came
// down on, the tents that no longer stand and the soot about the burnt one. Drawn while somebody is near enough.

import * as THREE from 'three';
import type { Atmosphere } from '../atmosphere';
import { ARMY, FALLEN } from '../../sim/camps';
import { onLine, walk } from '../worldgen/valley';
import { layLying, type Lying } from '../valley/lying';
import { Timber, type V3 } from '../valley/timber';
import { landingMat, soot } from './mat';

type Ground = (x: number, z: number) => number;
type P = readonly [number, number];
/** how far off it is still drawn */
const SEEN = 420;
const rand = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** duckboards along a line: two runners and short boards across, some gone, some askew */
function duckboards(t: Timber, g: Ground, line: readonly P[], up: number, seed: number) {
  const pts = walk(line as [number, number][], 0.36);
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L, at = (s: number, w: number, h: number): V3 => {
      const x = ax + ux * s - uz * w, z = az + uz * s + ux * w;
      return [x, g(ax + ux * s, az + uz * s) + up + h, z];
    };
    if (k % 7 === 0 && k + 7 < pts.length) for (const w of [-0.24, 0.24]) {
      const [cx, cz] = pts[k + 7], q: V3 = [cx - uz * w, g(cx, cz) + up, cz + ux * w];
      t.board(at(0, w, 0), q, 0.07, 0.05, 'dark');
    }
    if (rand(k, seed) < 0.13) continue;
    const skew = (rand(k, seed + 1) - 0.5) * 0.14, tip = (rand(k, seed + 2) - 0.5) * 0.03;
    t.board(at(0.1 - skew, -0.34, 0.045 + tip), at(0.1 + skew, 0.34, 0.045 - tip), 0.13, 0.024, 'grey');
  }
}

/** the trenches' sides held up: posts driven in and boards behind them, a stretch at a time, on the side the spoil is */
function revetment(t: Timber, g: Ground, line: readonly P[], out: number, seed: number) {
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz * out, nz = -ux * out;
    // (one bay of four boarded; the others have slumped)
    if (rand(k, seed) < 0.3 || L < 6) continue;
    const from = 1.4 + rand(k, seed + 1), to = L - 1.6 - rand(k, seed + 2), off = 1.02;
    const p = (s: number, h: number, back = 0): V3 => { const x = ax + ux * s + nx * (off + back + h * 0.2), z = az + uz * s + nz * (off + back + h * 0.2); return [x, g(ax + ux * s, az + uz * s) + h, z]; };
    for (let row = 0; row < 6; row++) {
      if (rand(row + k * 7, seed + 3) < 0.12) continue;
      const cut = from + (to - from) * (0.35 + 0.3 * rand(row, k + seed)), h = 0.1 + row * 0.19;
      for (const [a, b] of [[from - 0.2 * rand(row, 4), cut], [cut + 0.02, to + 0.2 * rand(row, 5)]]) t.board(p(a, h, 0.06), p(b, h + 0.02 * (rand(row, 6) - 0.5), 0.06), 0.18, 0.028, row % 3 ? 'grey' : 'dark', { up: [nx, 0.2, nz] });
    }
    for (let s = from + 0.1; s < to + 0.2; s += 1.35) t.pole(p(s, -0.4), p(s, 1.22 + 0.16 * rand(s, 8)), 0.05, 0.042, 'bark', { sides: 6 });
  }
}

/** a wooden knife-rest: a beam on two pairs of crossed legs, wire wound from leg to leg */
function knifeRest(t: Timber, g: Ground, x: number, z: number, rot: number) {
  const c = Math.cos(rot), s = Math.sin(rot), at = (r: number, h: number, f: number): V3 => { const px = x + r * c + f * s, pz = z - r * s + f * c; return [px, g(x, z) + h, pz]; };
  t.pole(at(-1.5, 0.62, 0), at(1.5, 0.6, 0.03), 0.05, 0.045, 'bark', { sides: 6, solid: 'wood' });
  for (const r of [-1.2, 1.2]) for (const q of [-1, 1]) t.pole(at(r, -0.06, 0.55 * q), at(r + 0.05, 1.16, -0.48 * q), 0.042, 0.036, 'bark', { sides: 6 });
  const ends = (r: number): V3[] => [at(r, 0.12, 0.42), at(r, 1.08, 0.42), at(r, 1.08, -0.42), at(r, 0.12, -0.42)];
  for (let k = 0; k < 4; k++) for (let w = 0; w < 3; w++) {
    const a = ends(-1.2)[k], b = ends(1.2)[(k + (w === 1 ? 1 : 0)) % 4], sag = 0.05 + 0.05 * w, m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2];
    t.pole(a, m, 0.006, 0.006, 'iron', { sides: 3 }), t.pole(m, b, 0.006, 0.006, 'iron', { sides: 3 });
  }
}

/** a wire or a rope from a to b, hanging a little */
function rope(t: Timber, a: V3, b: V3, sag: number, r = 0.007) {
  const at = (u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
  for (let k = 0; k < 6; k++) t.pole(at(k / 6), at((k + 1) / 6), r, r, 'rope', { sides: 3, bow: 0 });
}

function gateAndMast(t: Timber, g: Ground) {
  const [ax, az] = ARMY.gate.a, [bx, bz] = ARMY.gate.b, ya = g(ax, az), yb = g(bx, bz);
  // (the pole swung up and never let down again)
  t.pole([ax, ya - 0.5, az], [ax, ya + 1.15, az], 0.085, 0.08, 'dark', { sides: 8, solid: 'wood' });
  t.pole([bx, yb - 0.5, bz], [bx + 0.05, yb + 1.02, bz], 0.08, 0.075, 'dark', { sides: 8, solid: 'wood' });
  const ux = (bx - ax) / Math.hypot(bx - ax, bz - az), uz = (bz - az) / Math.hypot(bx - ax, bz - az), arm = (s: number): V3 => [ax + ux * s * 0.55, ya + 1.05 + s * 0.83, az + 0.12 + uz * s * 0.55];
  t.pole(arm(-1.05), arm(5.6), 0.065, 0.04, 'grey', { sides: 8 });
  t.board([arm(-1.05)[0] - 0.16, arm(-1.05)[1], arm(-1.05)[2]], [arm(-1.05)[0] + 0.16, arm(-1.05)[1] + 0.02, arm(-1.05)[2]], 0.3, 0.34, 'iron');
  // the mast behind the command tent: a steel pole in three lengths, stayed, a cross of rods at its head
  const [mx, mz] = ARMY.mast, y = g(mx, mz), top = 9.4;
  t.pole([mx, y - 0.4, mz], [mx, y + 3.3, mz], 0.045, 0.045, 'dark', { sides: 8, solid: 'metal' }), t.pole([mx, y + 3.2, mz], [mx, y + 6.5, mz], 0.036, 0.036, 'dark', { sides: 8 }), t.pole([mx, y + 6.4, mz], [mx, y + top, mz], 0.027, 0.02, 'dark', { sides: 6 });
  for (const [dx, dz] of [[0.9, 0.2], [-0.9, -0.2], [0.2, -0.9], [-0.2, 0.9]]) t.pole([mx, y + top - 0.35, mz], [mx + dx, y + top - 0.25, mz + dz], 0.009, 0.006, 'dark', { sides: 4 });
  for (let k = 0; k < 3; k++) {
    const a = 0.5 + k * 2.094, r = k === 1 ? 2.9 : 3.4, px = mx + Math.sin(a) * r, pz = mz + Math.cos(a) * r;
    rope(t, [mx, y + 6.4, mz], [px, g(px, pz) + 0.12, pz], 0.12);
    t.pole([px, g(px, pz) - 0.3, pz], [px + Math.sin(a) * 0.08, g(px, pz) + 0.2, pz + Math.cos(a) * 0.08], 0.02, 0.018, 'iron', { sides: 5 });
  }
  // and the sock by the mat, hanging: no wind has been asked for in years
  const [sx, sz] = ARMY.sock, sy = g(sx, sz), H = 4.9;
  t.pole([sx, sy - 0.5, sz], [sx + 0.1, sy + H, sz], 0.055, 0.04, 'bark', { sides: 7, solid: 'wood' });
  const rings = 7, sides = 9, pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings, r = 0.23 * (1 - 0.45 * u) * (1 + 0.12 * Math.sin(i * 2.1)), cx = sx + 0.42 + 0.35 * Math.sin(u * 1.3), cy = sy + H - 0.2 - 1.75 * u, cz = sz + 0.05 * Math.sin(u * 5);
    for (let k = 0; k <= sides; k++) { const a = (k / sides) * Math.PI * 2; pos.push(cx + Math.cos(a) * r, cy + 0.25 * Math.cos(a) * r, cz + Math.sin(a) * r * (0.55 + 0.3 * Math.sin(i + k))); }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) { const a = i * (sides + 1) + k, b = a + sides + 1; index.push(a, b, a + 1, a + 1, b, b + 1, a, a + 1, b, a + 1, b + 1, b); }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), cloth.setIndex(index), cloth.computeVertexNormals();
  t.shape('cloth', cloth);
  t.pole([sx + 0.08, sy + H - 0.1, sz], [sx + 0.62, sy + H - 0.14, sz], 0.014, 0.012, 'iron', { sides: 5 });
}

export class Camps {
  readonly group = new THREE.Group();
  /** the army's camp, and what lies at each of the small ones: drawn while the eye is near that one */
  private parts: { group: THREE.Group; at: P[] }[] = [];
  constructor(scene: THREE.Scene, atmo: Atmosphere, ground: Ground, ready: (o: THREE.Object3D) => Promise<unknown>) {
    this.group.name = 'camps';
    const boards = new Timber([0, 0, 0], 0, 11), works = new Timber([0, 0, 0], 0, 23);
    ARMY.trenches.forEach((T, k) => { duckboards(boards, ground, T.line, 0.03, 40 + k), revetment(boards, ground, T.line, T.out, 60 + k); });
    ARMY.boards.forEach((l, k) => duckboards(boards, ground, l, 0.02, 50 + k));
    for (const [x, z, rot] of ARMY.rests) knifeRest(works, ground, x, z, rot);
    gateAndMast(works, ground);
    for (const [name, list] of Object.entries(FALLEN)) {
      const group = new THREE.Group(), lying: Lying[] = list.map(([kind, x, z, rot, up]) => ({ kind, x, z, rot, up, span: 3.2, solid: 'cloth', exact: true }));
      group.name = name;
      for (const [kind, x, z] of list) if (kind === 'tent_burnt') group.add(soot(atmo, ground, x, z, name === ARMY.name ? 9.5 : 7));
      this.parts.push({ group, at: name === ARMY.name ? [[-240, -30], [-240, 45]] : [[list[0][1], list[0][2]], [list[0][1], list[0][2] + 1]] });
      this.group.add(group);
      void layLying(lying, ground, ready).then((g) => group.add(g));
    }
    this.parts[0].group.add(boards.build(atmo, 'camp boards'), works.build(atmo, 'camp works'), landingMat(atmo, ground));
    scene.add(this.group);
  }
  update(eye: THREE.Vector3) {
    for (const p of this.parts) p.group.visible = onLine(p.at, eye.x, eye.z).d < SEEN;
  }
}
