// what a piece of the ruins is made of, where it stands, and the small sums every part of them uses
// (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import type { Place } from '../bunker';

export type V2 = [number, number];

export type V3 = [number, number, number];

/** the pieces: the palace-fort, the south-east wall, the gate, the houses, the wall to the river, the north footings, and three remnants of the bank's wall to stand wherever a wall is gone */
export type Piece = 'alcazar' | 'curtain' | 'gate' | 'honeycomb' | 'spur' | 'north' | 'stubA' | 'stubB' | 'stump' | 'keep';

export const PIECE_NAMES: Piece[] = ['alcazar', 'curtain', 'gate', 'honeycomb', 'spur', 'north', 'stubA', 'stubB', 'stump', 'keep'];

/** what a part is made of: rubble limestone in mortar; the rammed earth and stones of a wall's heart (seen where it is broken); fallen stone and earth; sand, blown in and trodden; what is walked on along a wall and through a gate; old timber */
export type Paint = 'stone' | 'core' | 'earth' | 'sand' | 'paving' | 'timber';

/** what a part stops: everything; a body and nothing else (a rail, a timber stair: a shot goes through); nothing */
export type Body = 'all' | 'feet' | 'none';

interface Common {
  paint?: Paint;
  body?: Body;
  /** small enough to be drawn only from near */
  near?: boolean;
  /** it stops what `body` says and is not seen */
  hidden?: boolean;
  /** which piece of the place it is: for whoever reads a plan of it */
  name?: string;
}

/** a way through a wall: where its middle is along the wall's line (metres from its first point), how wide, and from how high to how high (an arch: `y1` is its crown, and it springs half its width under that) */
export interface Opening { s: number; w: number; y0: number; y1: number; arch?: boolean }

/**
 * A wall along a line of points (its middle line), `thick` across, from `foot` up to `top`. A thick one is a
 * block or a platform. `top` is one height or a line of [metres along, height]. `ruin` breaks its top: up to
 * `bite` metres gone, in courses, never under `floor`; `ends` are the lengths over which it runs down to that
 * floor at its first and last point. `gaps` are breaches: [from, to, down to, and the length either side over
 * which it climbs back to its own height]. `batter`: how far its foot stands out from its face where it meets the
 * ground (a tower's, and a wall's over a moat).
 */
export interface Wall extends Common {
  t: 'wall';
  pts: V2[];
  closed?: boolean;
  thick: number;
  foot: number;
  top: number | [number, number][];
  ruin?: { seed: number; bite: number; floor: number; ends?: [number, number] };
  gaps?: [number, number, number, number?][];
  openings?: Opening[];
  batter?: number;
  /** what its top is made of (left out: the wall's heart, where it is broken; its own stone, where it is not) */
  cap?: Paint;
}

/** a level floor: its outline, the holes in it, its height. `under`: it is seen from below too (boards over a room), and is so thick */
export interface Floor extends Common { t: 'floor'; pts: V2[]; holes?: V2[][]; y: number; under?: number }

/** a slab lying at any slope: the four corners of its top, in order round it, and how thick it is under them */
export interface Slab extends Common { t: 'slab'; p: [V3, V3, V3, V3]; thick: number }

/**
 * A straight flight: the middle of its foot on the floor below, the middle of the far edge of its last tread
 * (which is level with the floor above), and its width. Of stone it is solid down to `base`; of timber it is
 * treads on two strings.
 */
export interface Flight extends Common { t: 'flight'; foot: V3; head: V3; w: number; base?: number }

/** fallen stone and earth in a heap: where its middle is on the ground, how far it reaches each way, how high, and the number it is shaped from */
export interface Heap extends Common { t: 'heap'; x: number; z: number; y: number; rx: number; rz: number; h: number; yaw?: number; seed: number }

/** a fallen block: where its middle is, half its size each way, how it is turned, and the number it is shaped from */
export interface Lump extends Common { t: 'lump'; x: number; y: number; z: number; rx: number; ry: number; rz: number; yaw: number; seed: number }

/** a timber from one point to another: so wide and so deep */
export interface Beam extends Common { t: 'beam'; a: V3; b: V3; w: number; h: number }

/** a rail from one point to another: posts and two bars. A body does not go through it; a shot does */
export interface Rail extends Common { t: 'rail'; a: V3; b: V3 }

export type Part = Wall | Floor | Slab | Flight | Heap | Lump | Beam | Rail;

// ------------------------------------------------------------------ where it is

/** A spot in a piece's own measure, as a place in the world. */
export function ruinAt(p: Place, x: number, z: number, y = 0): V3 {
  const c = Math.cos(p.rot), s = Math.sin(p.rot);
  return [p.x + x * c + z * s, p.y + y, p.z - x * s + z * c];
}

/** A place in the world, in a piece's own measure: [x, z, above the town's top]. */
export function ruinLocal(p: Place, wx: number, wy: number, wz: number): V3 {
  const dx = wx - p.x, dz = wz - p.z, c = Math.cos(p.rot), s = Math.sin(p.rot);
  return [dx * c - dz * s, dx * s + dz * c, wy - p.y];
}

/** a measure within a piece: where its own beginning is and how it is turned (as a `Place` is) */
export const frame = (ox: number, oz: number, yaw: number) => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return (x: number, z: number): V2 => [ox + x * c + z * s, oz - x * s + z * c];
};

// ------------------------------------------------------------------ small sums

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** a line through points [x, y], level beyond its ends */
export const through = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let k = 1; k < pts.length; k++) if (x <= pts[k][0]) return pts[k - 1][1] + ((pts[k][1] - pts[k - 1][1]) * (x - pts[k - 1][0])) / (pts[k][0] - pts[k - 1][0] || 1);
  return pts[pts.length - 1][1];
};

/** a number between 0 and 1 from three whole ones, the same every time */
export function hash(i: number, j: number, s: number): number {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** a slow unevenness, 0..1, the same wherever it is asked */
export function rough(x: number, z: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j, seed), b = hash(i + 1, j, seed), c = hash(i, j + 1, seed), d = hash(i + 1, j + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** how far a point is from a stretch of line, and how far along it the nearest point is (0..1) */
export function toSegment(x: number, z: number, a: V2, b: V2): [number, number] {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
  const t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / l2);
  return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t];
}

/** is a point inside an outline */
export function inside(x: number, z: number, poly: V2[]): boolean {
  let in_ = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) in_ = !in_;
  }
  return in_;
}

/** how far outside an outline a point is (less than nothing: that far inside it) */
export function outside(x: number, z: number, poly: V2[]): number {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, toSegment(x, z, poly[i], poly[(i + 1) % poly.length])[0]);
  return inside(x, z, poly) ? -d : d;
}

/** how far along a wall's line the nearest point of it to a spot is: where an opening is put, said by where it is */
export function along(pts: V2[], closed: boolean, x: number, z: number): number {
  let best = Infinity, at = 0, s = 0;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [d, t] = toSegment(x, z, a, b);
    if (d < best - 1e-9) {
      best = d;
      at = s + t * len;
    }
    s += len;
  }
  return at;
}

export const rect = (x0: number, z0: number, x1: number, z1: number): V2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** points round a part of a circle, degrees: 0 toward +x, 90 toward +z */
export const arc = (cx: number, cz: number, r: number, from: number, to: number, n: number, f: (x: number, z: number) => V2 = (x, z) => [x, z]): V2[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = ((from + ((to - from) * k) / n) * Math.PI) / 180;
    return f(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
  });
