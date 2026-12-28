// The plank house on piles, close by (2026-12-27, the owner: "this building is too low quality"): the sheets of corrugated
// iron nailed round its two rooms, no two the same iron; the lapped boards over them; its corner posts, casings and old
// sashes; the joists under its floor, a roof of sheets out over the walls on rafter ends; a rail to its stair, braces to
// its deck. All measured from its model (src/world/shanty-lay.ts): metres over the model's own foot, `LIFT` over the floor.
import * as THREE from 'three';
import type { MatKey } from '../buildings';
import { openSashes } from './openings';
import { at, type HouseJob, type HousePart } from './parts';
import { dice, seedOf, Shape } from './shape';
import { lapWall, type Face } from './walls';

const LIFT = 0.3, DOWN = at(0, -LIFT, 0);
type Side = Face['side'];
/** a hole in a wall: from and to along it (x or z), foot and top; `d` a doorway */
type Hole = [number, number, number, number, 'd'?];
/** the walls outside: which side, how far out, from and to, its holes as wide as their casings */
const IRON: [Side, number, number, number, Hole[]][] = [
  ['left', -2.8, -7.56, -4.35, [[-6.9, -4.96, 1.43, 2.83]]], ['right', 4.675, -7.56, -4.35, []],
  ['back', -7.56, -2.8, 4.675, [[-1.79, -0.61, 1.62, 2.57], [1.94, 3.12, 1.62, 2.57]]], ['front', -4.35, -2.8, 4.675, [[2.45, 3.86, 0, 2.75], [-1.79, -0.61, 1.62, 2.57]]],
  ['left', -2.8, 1.85, 5.05, []], ['right', 4.68, 1.85, 5.05, [[2.46, 4.4, 1.43, 2.83]]],
  ['back', 1.85, -2.8, 4.68, [[-1.97, -0.57, 0, 2.75], [2.48, 3.68, 1.62, 2.57]]], ['front', 5.05, -2.8, 4.68, [[0.85, 4.27, 0, 3.07], [-1.25, -0.05, 1.62, 2.57]]],
];
const BOARDS: [Side, number, number, number, Hole[]][] = [
  ['right', 4.775, -7.62, 5.12, [[-6.64, -5.26, 4.37, 5.38], [-3.93, -2.58, 4.34, 5.39], [2.69, 4.16, 3.35, 5.52, 'd']]],
  ['left', -2.85, -7.62, -4.29, [[-6.66, -5.19, 3.35, 5.52, 'd']]], ['left', -2.855, -2.29, 5.12, [[-1.45, 1.07, 4.34, 5.66], [2.78, 4.13, 4.37, 5.38]]],
  ['back', -7.625, -2.85, 4.775, [[-1.34, 0.01, 4.37, 5.38], [1.96, 3.34, 4.37, 5.38]]], ['front', 5.125, -2.85, 4.775, [[-1.44, -0.09, 4.37, 5.38], [1.86, 3.24, 4.37, 5.38]]],
];
const TURN: Record<Side, number> = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };

function face([side, off, a, b, holes]: (typeof IRON)[number]): Face {
  const long = side === 'front' || side === 'back', m = (a + b) / 2, turn = side === 'back' || side === 'right' ? -1 : 1;
  return {
    side, L: b - a, gable: false, against: false,
    S: DOWN.clone().multiply(new THREE.Matrix4().makeRotationY(TURN[side]).setPosition(long ? m : off, 0, long ? off : m)),
    cuts: holes.map(([p, q, y0, y1, d]) => ({ x0: Math.min((p - m) * turn, (q - m) * turn), x1: Math.max((p - m) * turn, (q - m) * turn), y0, y1, kind: d ? 'door' : 'window', storey: 0 })),
  };
}

/** how many flutes a picture of iron has, and how many metres it covers: a sheet's flutes stand where its picture's do */
const flute = (key: MatKey, tile: number) => tile / (key === 'roof_iron' ? 20 : 16);
/** a stretch of a fluted sheet between two lines, `up` along its flutes */
function fluted(s: Shape, a: number, b: number, lo: number, hi: number, pitch: number, tile: number, put: (u: number, v: number, out: number, slope: number) => { p: [number, number, number]; n: [number, number, number] }, tall: number, holes: [number, number, number, number][] = []) {
  const step = pitch / 4, cols = [a, b, ...holes.flatMap((h) => [h[0], h[1]])];
  for (let k = Math.ceil(a / step); k * step < b; k++) cols.push(k * step);
  const list = cols.filter((x) => x >= a - 1e-6 && x <= b + 1e-6).sort((p, q) => p - q);
  const wave = (x: number) => tall * (0.5 - 0.5 * Math.cos((x / pitch) * 2 * Math.PI)), slope = (x: number) => ((tall * Math.PI) / pitch) * Math.sin((x / pitch) * 2 * Math.PI);
  for (let i = 0; i + 1 < list.length; i++) {
    const p = list[i], q = list[i + 1], mid = (p + q) / 2;
    if (q - p < 1e-4) continue;
    let y = lo;
    for (const [, , c, d] of [...holes.filter((h) => h[0] < mid && h[1] > mid).sort((g, h) => g[2] - h[2]), [0, 0, hi, hi]]) {
      const top = Math.min(c, hi);
      if (top - y > 0.01) s.skin([y, top].map((v) => [p, q].map((u) => ({ ...put(u, v, wave(u), slope(u)), uv: [u / tile, v / tile] as [number, number] }))));
      y = Math.max(y, d);
    }
  }
}

/** sheets of iron stood round a room, two high, each lapped over the last: old, older, and what was left of a painted roof */
function sheets(f: Face, name: string, v: number, tile: (k: MatKey) => number): HousePart[] {
  const d = dice(seedOf(`${name}${v}`)), all: { key: MatKey; a: number; b: number; lo: number; hi: number; out: number; lean: number }[] = [];
  const pick = (): MatKey => {
    const r = d();
    return r < 0.52 ? 'roof_iron' : r < 0.8 ? 'roof_iron_clean' : r < 0.92 ? 'roof_iron_green' : 'roof_iron_red';
  };
  for (const [row, y0, y1] of [[0, 0.6, 1.98], [1, 1.88, 3.19]] as const) {
    let x = -f.L / 2 - 0.01 - d() * 0.4, k = 0;
    while (x < f.L / 2) {
      const w = 0.84 + d() * 0.1;
      all.push({ key: pick(), a: Math.max(x, -f.L / 2 - 0.01), b: Math.min(x + w + 0.05, f.L / 2 + 0.01), lo: row ? y0 - d() * 0.09 : y0 - d() * 0.07, hi: y1, out: 0.004 + (k++ % 2) * 0.017 + row * 0.018, lean: d() < 0.1 ? 0.035 : d() * 0.008 });
      x += w;
    }
  }
  const holes = f.cuts.map((c): [number, number, number, number] => [c.x0, c.x1, c.y0, c.y1]);
  return [...new Set(all.map((q) => q.key))].map((key) => ({
    paint: key, shape: `shanty iron|${name}|${v}`, at: f.S, far: 80,
    make: () => {
      const s = new Shape(), t = tile(key);
      for (const q of all) {
        if (q.key !== key || q.b - q.a < 0.05) continue;
        // (its foot, or a corner of it, sprung off the wall)
        const out = (y: number) => q.out + q.lean * ((q.hi - y) / (q.hi - q.lo));
        fluted(s, q.a, q.b, q.lo, q.hi, flute(key, t), t, (u, y, o, sl) => {
          const l = Math.hypot(sl, 1);
          return { p: [u, y, out(y) + o], n: [-sl / l, 0, 1 / l] };
        }, 0.016, holes);
        if (!holes.some((h) => h[2] < q.lo && h[3] > q.lo && h[0] < q.b && h[1] > q.a)) s.quad([q.a, q.lo, 0], [q.b, q.lo, 0], [q.b, q.lo, out(q.lo) + 0.008], [q.a, q.lo, out(q.lo) + 0.008], [q.a / t, 0], [q.b / t, 0], [q.b / t, 0.01], [q.a / t, 0.01]);
      }
      return s.made();
    },
  }));
}

/** a stick of timber from one place to another, `w` broad and `h` deep, its grain along it */
function stick(s: Shape, a: [number, number, number], b: [number, number, number], w: number, h: number, tile: number, shift = 0) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), z = B.clone().sub(A), l = z.length();
  z.normalize();
  const x = Math.abs(z.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), c = (sx: number, sy: number, end: number) => (end ? B : A).clone().addScaledVector(x, (sx * w) / 2).addScaledVector(y, (sy * h) / 2).toArray() as [number, number, number];
  const ring: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  let u = shift;
  for (let i = 0; i < 4; i++) {
    const p = ring[i], q = ring[(i + 1) % 4], wide = (i % 2 ? h : w) / tile;
    s.quad(c(...p, 0), c(...q, 0), c(...q, 1), c(...p, 1), [u, 0], [u + wide, 0], [u + wide, l / tile], [u, l / tile]);
    u += wide;
  }
  s.quad(c(-1, 1, 0), c(1, 1, 0), c(1, -1, 0), c(-1, -1, 0), [0, 0], [w / tile, 0], [w / tile, h / tile], [0, h / tile]);
  s.quad(c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1), [0, 0], [w / tile, 0], [w / tile, h / tile], [0, h / tile]);
}

/** the sheets of its roof, x and z from and to: not over the stair's well, nor over its three lights */
const ROOF: [number, number, number, number][] = [
  [-3.32, 5.22, -7.97, -4.4], [2.56, 5.22, -4.4, -2.26], [-3.32, -2.82, -4.4, -2.26], [-3.32, 5.22, -2.26, -1.0], [-3.32, -0.42, -1.0, 1.52], [4.08, 5.22, -1.0, 1.52], [-3.32, 5.22, 1.52, 5.47],
];
const RIDGE = 0.95, roofAt = (x: number) => 6.665 - Math.abs(x - RIDGE) * 0.041;

export function shantyParts(seed: number, tile: (key: MatKey) => number): HousePart[] {
  const parts: HousePart[] = [], v = Math.abs(seed) % 3, roll = dice(seed ^ 0x2f6b), wood = tile('trim');
  const frame: MatKey = (['frame_blue', 'frame_green', 'frame_white'] as const)[Math.abs(seed >> 3) % 3];
  const put = (paint: MatKey, name: string, far: number, make: (s: Shape) => void, m = DOWN) => parts.push({ paint, shape: `shanty ${name}`, at: m, far, make: () => {
    const s = new Shape();
    make(s);
    return s.made();
  } });

  IRON.forEach((w, i) => parts.push(...sheets(face(w), `${i}`, v, tile)));
  const boards = BOARDS.map(face);
  const job = { ext: 'planks_ext', seed: v, H: 6.45, rise: 0, storeys: [3.27], roofType: 'flat', tile, part: (p: HousePart) => parts.push(p) } as unknown as HouseJob;
  for (const f of boards) lapWall(job, f);

  // its corners: a post up each room below, two boards up each corner above
  put('trim', 'corners', 300, (s) => {
    for (const [x, z] of [[-2.8, -7.56], [4.675, -7.56], [-2.8, -4.35], [4.675, -4.35], [-2.8, 1.85], [4.68, 1.85], [-2.8, 5.05], [4.68, 5.05]]) {
      const sx = Math.sign(x), sz = z === -7.56 || z === 1.85 ? -1 : 1;
      s.box(x - (sx > 0 ? 0.08 : 0.06), x + (sx > 0 ? 0.06 : 0.08), 0.3, 3.18, z - (sz > 0 ? 0.08 : 0.06), z + (sz > 0 ? 0.06 : 0.08), wood, { along: 'y', not: 'yY', shift: [x * 0.31, z * 0.17] });
    }
    for (const [x, z] of [[-2.85, -7.625], [4.775, -7.625], [-2.85, 5.125], [4.775, 5.125]]) {
      const sx = Math.sign(x), sz = Math.sign(z);
      s.box(Math.min(x + sx * 0.04, x - sx * 0.1), Math.max(x + sx * 0.04, x - sx * 0.1), 3.24, 6.42, Math.min(z + sz * 0.04, z - sz * 0.1), Math.max(z + sz * 0.04, z - sz * 0.1), wood, { along: 'y', not: 'Y', shift: [z * 0.13, 0.4] });
    }
    // (and the ends of the walls either side of the stair's well)
    for (const z of [-4.29, -2.29]) s.box(-2.89, -2.76, 3.27, 5.66, z - 0.05, z + 0.05, wood, { along: 'y' });
  });
  // the band between the two floors, on its joists' ends
  put('trim', 'band', 300, (s) => {
    s.box(4.76, 4.815, 3.14, 3.32, -7.68, 5.18, wood, { along: 'z' });
    s.box(-2.9, 4.815, 3.14, 3.32, -7.69, -7.635, wood, { along: 'x' });
    s.box(-2.9, 4.815, 3.14, 3.32, 5.135, 5.19, wood, { along: 'x' });
    for (const [a, b] of [[-7.68, -4.24], [-2.3, 5.18]]) s.box(-2.92, -2.865, 3.14, 3.32, a, b, wood, { along: 'z' });
  });

  // round its windows and doorways above: casings, a head with a drip board, a sill
  boards.forEach((f, i) => f.cuts.forEach((c, j) => {
    const w = c.x1 - c.x0, h = c.y1 - c.y0, door = c.kind === 'door', S = f.S.clone().multiply(at((c.x0 + c.x1) / 2, c.y0, 0)), t = tile(frame);
    put(frame, `casing|${w.toFixed(2)}x${h.toFixed(2)}|${door}`, 150, (s) => {
      for (const sx of [-1, 1]) s.box(sx > 0 ? w / 2 - 0.015 : -w / 2 - 0.11, sx > 0 ? w / 2 + 0.11 : -w / 2 + 0.015, door ? 0 : -0.02, h + 0.02, -0.115, 0.042, t, { along: 'y', not: 'yY', shift: [sx * 0.21, 0.1] });
      s.box(-w / 2 - 0.14, w / 2 + 0.14, h - 0.015, h + 0.13, -0.115, 0.046, t, { along: 'x', not: 'z' });
      s.box(-w / 2 - 0.17, w / 2 + 0.17, h + 0.13, h + 0.16, 0, 0.085, t, { along: 'x', not: 'z' });
      if (!door) {
        s.box(-w / 2 - 0.15, w / 2 + 0.15, -0.055, 0.0, -0.12, 0.09, t, { along: 'x' });
        s.box(-w / 2 - 0.1, w / 2 + 0.1, -0.163, -0.055, 0, 0.034, t, { along: 'x', not: 'z' });
      }
    }, S);
    if (door || i === 2 && j === 0) return;
    const m = (BOARDS[i][4][j][0] + BOARDS[i][4][j][1]) / 2, r = roll();
    // (one in five has boards nailed across it, the rest what is left of their sashes)
    if (r < 0.2) put('planks', `nailed|${w.toFixed(2)}|${Math.floor(r * 15)}`, 80, (s) => {
      for (const [k, y] of [0.16, 0.5, 0.83].entries()) stick(s, [-w / 2 - 0.09, y + (dice(k + 9)() - 0.5) * 0.16, 0.058], [w / 2 + 0.09, y + (dice(k + 31)() - 0.5) * 0.16, 0.058], 0.024, 0.17, tile('planks'), k * 0.3);
    }, S);
    else parts.push(...openSashes([[f.side, Math.abs(BOARDS[i][1]), m - w / 2 + 0.015, m + w / 2 - 0.015, c.y0 - LIFT, c.y1 - LIFT - 0.015]], tile(frame), seed + i * 7 + j, { paint: frame, set: 0.035 }));
  }));

  // its roof: sheets from the ridge out over the walls, the ends of the rafters under them, a board up each end
  const iron: MatKey = v === 1 ? 'roof_iron_clean' : 'roof_iron', T = tile(iron);
  put(iron, `roof|${v}`, 320, (s) => {
    const d = dice(77 + v);
    for (const [x0, x1, z0, z1] of ROOF) for (const [a, b] of [[x0, Math.min(x1, RIDGE)], [Math.max(x0, RIDGE), x1]]) {
      if (b - a < 0.05) continue;
      const sx = a >= RIDGE ? 1 : -1;
      for (let z = z0; z < z1 - 0.01; z += 0.9) {
        const e = Math.min(z + 0.9, z1), slip = d() < 0.12 ? 0.07 : (d() - 0.5) * 0.03, raise = d() * 0.007, end = sx > 0 ? b + (b > 5 ? slip : 0) : a - (a < -3 ? slip : 0), top = sx > 0 ? a : b;
        // (the flutes run down the fall: a sheet is laid across z, and the other way about on the far side of the ridge, to face up there too)
        fluted(s, sx > 0 ? z : -e, sx > 0 ? e : -z, 0, Math.abs(end - top), flute(iron, T), T, (u, w, o, sl) => {
          const x = top + sx * w, l = Math.hypot(sl, 1);
          return { p: [x, roofAt(x) + raise + o - 0.012, sx * u], n: [0, 1 / l, (-sx * sl) / l] };
        }, 0.022);
      }
    }
  });
  // (what is seen of them from under the eaves)
  put('roof_iron', 'eaves', 150, (s) => {
    const q = 1 / tile('roof_iron'), under = (x0: number, x1: number, z0: number, z1: number) => s.quad([x0, roofAt(x0) - 0.02, z0], [x1, roofAt(x1) - 0.02, z0], [x1, roofAt(x1) - 0.02, z1], [x0, roofAt(x0) - 0.02, z1], [z0 * q, x0 * q], [z0 * q, x1 * q], [z1 * q, x1 * q], [z1 * q, x0 * q]);
    under(4.7, 5.2, -7.95, 5.45);
    under(-3.3, -2.8, -7.95, 5.45);
    for (const [a, b] of [[-7.95, -7.6], [5.1, 5.45]]) (under(-2.8, RIDGE, a, b), under(RIDGE, 4.7, a, b));
  });
  put('trim', 'rafters', 150, (s) => {
    for (let k = 0; k <= 21; k++) {
      const z = -7.74 + k * 0.615;
      for (const [a, b] of [[4.7, 5.1], [-2.8, -3.2]]) stick(s, [a, roofAt(a) - 0.085, z], [b, roofAt(b) - 0.085, z], 0.055, 0.12, wood, k * 0.17);
    }
    for (const z of [-7.93, 5.43]) for (const [a, b] of [[-3.28, RIDGE], [RIDGE, 5.18]]) stick(s, [a, roofAt(a) - 0.08, z], [b, roofAt(b) - 0.08, z], 0.03, 0.16, wood, z * 0.1);
    for (const x of [-2.4, -0.7, 1.0, 2.7, 4.3]) for (const [a, b] of [[-7.6, -7.92], [5.1, 5.42]]) stick(s, [x, roofAt(x) - 0.1, a], [x, roofAt(x) - 0.1, b], 0.055, 0.12, wood, x * 0.1);
  });

  // under its floor: the joists over the way through and over its rooms, a post at each corner of the way through and its knees
  put('trim', 'joists', 80, (s) => {
    for (let x = -2.6; x < 4.6; x += 0.72) {
      s.box(x - 0.035, x + 0.035, 3.05, 3.2, x < 2.5 ? -2.2 : -4.27, 1.8, wood, { along: 'z', not: 'YzZ', shift: [x * 0.3, 0] });
      s.box(x - 0.035, x + 0.035, 3.13, 3.27, -7.53, -4.38, wood, { along: 'z', not: 'YzZ', shift: [x * 0.4, 0.3] });
      s.box(x - 0.035, x + 0.035, 3.13, 3.27, 1.88, 5.02, wood, { along: 'z', not: 'YzZ', shift: [x * 0.2, 0.6] });
      s.box(x - 0.035, x + 0.035, 6.3, 6.44, -7.56, -4.35, wood, { along: 'z', not: 'YzZ', shift: [x * 0.5, 0.2] });
      s.box(x - 0.035, x + 0.035, 6.3, 6.44, 1.84, 5.06, wood, { along: 'z', not: 'YzZ', shift: [x * 0.6, 0.7] });
    }
    // (what their ends are let into along the stair's well)
    s.box(-2.68, 2.52, 3.03, 3.2, -2.27, -2.19, wood, { along: 'x', not: 'Y' });
    for (const z of [-2.12, -0.88, 1.42]) s.box(-2.74, 4.66, 6.28, 6.44, z - 0.045, z + 0.045, wood, { along: 'x', not: 'YxX' });
  });
  put('trim', 'way through', 150, (s) => {
    for (const x of [4.68, -2.74]) {
      s.box(x - 0.06, x + 0.06, 2.96, 3.19, x < 0 ? -2.3 : -4.3, 1.82, wood, { along: 'z' });
      for (const [z, k] of [[-4.24, 1], [1.74, -1]]) {
        if (x < 0 && k > 0) continue;
        s.box(x - 0.07, x + 0.07, 0.28, 2.98, z - 0.07, z + 0.07, wood, { along: 'y', shift: [z * 0.2, 0] });
        stick(s, [x, 2.25, z + k * 0.05], [x, 3.0, z + k * 0.78], 0.09, 0.09, wood);
      }
    }
  });

  // its stair: legs under it on blocks, a rail up its open side
  const stairAt = (x: number) => 0.42 + (2.37 - x) * 0.563;
  put('trim', 'stair', 150, (s) => {
    for (const x of [0.35, -1.35]) {
      for (const z of [-2.39, -4.24]) s.box(x - 0.05, x + 0.05, 0.36, stairAt(x) - 0.02, z - 0.05, z + 0.05, wood, { along: 'y', shift: [x * 0.3, z] });
      stick(s, [x, 0.55, -4.24], [x, stairAt(x) - 0.25, -2.39], 0.035, 0.1, wood);
      stick(s, [x, stairAt(x) - 0.14, -4.28], [x, stairAt(x) - 0.14, -2.35], 0.07, 0.12, wood);
    }
    for (let k = 0; k < 5; k++) {
      const x = 2.2 - k * 1.2;
      s.box(x - 0.035, x + 0.035, stairAt(x) - 0.12, stairAt(x) + 1.0, -2.33, -2.26, wood, { along: 'y', shift: [k * 0.2, 0] });
    }
    stick(s, [2.34, stairAt(2.34) + 1.0, -2.295], [-2.74, stairAt(-2.74) + 1.0, -2.295], 0.1, 0.045, wood);
    stick(s, [2.3, stairAt(2.3) + 0.5, -2.265], [-2.7, stairAt(-2.7) + 0.5, -2.265], 0.028, 0.09, wood, 0.3);
  });
  put('concrete', 'blocks', 80, (s) => {
    const t = tile('concrete'), block = (x: number, z: number, r: number, top: number) => s.box(x - r, x + r, 0.16, top, z - r, z + r, t, { not: 'y', shift: [x * 0.2, z * 0.2] });
    for (const x of [0.35, -1.35]) for (const z of [-2.39, -4.24]) block(x, z, 0.13, 0.37);
    for (const [x, z] of [[-4.835, -2.445], [-4.835, -7.515], [-4.835, -5.015], [-2.815, -2.445]]) block(x, z, 0.17, 0.38);
    for (const [x, z] of [[4.68, -4.24], [4.68, 1.74], [-2.74, 1.74]]) block(x, z, 0.12, 0.35);
  });
  // its deck: a board on the rail, knees from the posts, joists under the boards; stays from the wall to the awning over the ramp
  put('trim', 'deck', 150, (s) => {
    stick(s, [-4.85, 4.24, -7.62], [-4.85, 4.24, -2.36], 0.12, 0.04, wood);
    for (const z of [-7.545, -2.4]) stick(s, [-4.78, 4.236, z], [-2.86, 4.236, z], 0.12, 0.04, wood, 0.3);
    for (const z of [-7.515, -5.015, -2.445]) stick(s, [-4.8, 2.5, z], [-4.0, 3.2, z], 0.08, 0.08, wood);
    for (const [z, k] of [[-7.45, 1], [-5.08, -1], [-4.95, 1], [-2.52, -1]]) stick(s, [-4.835, 2.05, z], [-4.835, 2.67, z + k * 0.62], 0.075, 0.075, wood, 0.5);
    for (let z = -7.1; z < -2.6; z += 0.66) s.box(-4.78, -2.88, 3.06, 3.2, z - 0.035, z + 0.035, wood, { along: 'x', not: 'YxX' });
  });
  put('steel', 'stays', 80, (s) => {
    for (const x of [0.8, 4.48]) stick(s, [x, 2.45, 5.1], [x, 3.24, 6.9], 0.035, 0.035, tile('steel'));
  });
  // cleats across its ramp
  put('trim', 'cleats', 80, (s) => {
    for (let k = 0; k < 8; k++) {
      const z = 7.62 - k * 0.36, y = 0.28 + ((7.9 - z) / 2.96) * 0.4;
      stick(s, [0.95, y + 0.012, z], [4.12, y + 0.012, z], 0.05, 0.03, wood, k * 0.2);
    }
  });
  // the stove's pipe, out through the wall and up past the roof
  put('steel', 'flue', 150, (s) => {
    const N = 8, r = 0.07, t = tile('steel'), pipe = (a: THREE.Vector3, b: THREE.Vector3, R: number) => {
      const z = b.clone().sub(a), l = z.length(), x = Math.abs(z.y) > 0.5 * l ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), y = z.normalize().clone().cross(x);
      const row = (o: THREE.Vector3, w: number) => Array.from({ length: N + 1 }, (_, k) => {
        const n = x.clone().multiplyScalar(Math.cos((k / N) * 2 * Math.PI)).addScaledVector(y, Math.sin((k / N) * 2 * Math.PI));
        return { p: o.clone().addScaledVector(n, R).toArray() as [number, number, number], n: n.toArray() as [number, number, number], uv: [((k / N) * 6.28 * R) / t, w / t] as [number, number] };
      });
      s.skin([row(a, 0), row(b, l)]);
    };
    pipe(new THREE.Vector3(3.9, 2.35, -7.5), new THREE.Vector3(3.9, 2.35, -7.8), r);
    pipe(new THREE.Vector3(3.9, 2.22, -7.8), new THREE.Vector3(3.9, 7.25, -7.8), r);
    pipe(new THREE.Vector3(3.9, 7.3, -7.8), new THREE.Vector3(3.9, 7.38, -7.8), 0.13);
    s.fan(Array.from({ length: N }, (_, k) => [3.9 + 0.13 * Math.cos((k / N) * -6.283), 7.38, -7.8 + 0.13 * Math.sin((k / N) * -6.283)] as [number, number, number]).reverse(), Array.from({ length: N }, () => [0.1, 0.1] as [number, number]));
    for (const y of [2.9, 4.6, 6.1]) s.box(3.8, 4.0, y, y + 0.03, -7.89, -7.62, t);
  });
  // a sheet nailed over a hole in its boards, here and there
  boards.forEach((f, i) => {
    const d = dice(v * 31 + i * 7 + 5), x = (d() - 0.5) * (f.L - 1.6), y = 3.5 + d() * 0.4, w = 0.9, h = 0.65 + d() * 0.3, key: MatKey = d() < 0.5 ? 'roof_iron' : 'roof_iron_clean';
    if (d() < 0.35 || f.cuts.some((c) => c.x0 - 0.16 < x + w / 2 && c.x1 + 0.16 > x - w / 2 && c.y0 - 0.2 < y + h)) return;
    const t = tile(key);
    put(key, `patch|${i}|${v}`, 80, (s) => fluted(s, x - w / 2, x + w / 2, y, y + h, flute(key, t), t, (u, q, o, sl) => {
      const l = Math.hypot(sl, 1);
      return { p: [u, q, 0.03 + o], n: [-sl / l, 0, 1 / l] };
    }, 0.016), f.S);
  });
  return parts;
}

/** what hangs on it: kind, x, y, z over the floor, turn (the middle of a side's outward look), scale, how far off it is seen */
export const SHANTY_HUNG: [string, number, number, number, number, number, number][] = [
  ['industrial_wall_lamp', 0.55, 2.35, 5.14, 0, 1, 90], ['industrial_wall_lamp', 2.2, 2.0, -4.25, 0, 1, 90], ['power_box_01', -1.75, 1.0, 5.27, 0, 0.9, 60],
];
