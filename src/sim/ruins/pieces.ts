// the pieces themselves, part by part: the Alcazar, the curtain, the gate, the houses, the spur, the north wall, the stubs
// (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import { keepParts } from '../ruins-keep';
import { along, arc, clamp01, frame, hash, rect, type Beam, type Body, type Flight, type Floor, type Heap, type Lump, type Opening, type Paint, type Part, type Piece, type Slab, type V2, type V3, type Wall } from './shapes';
import { wallTop } from './walls';

// ------------------------------------------------------------------ the pieces, part by part

const wall = (pts: V2[], thick: number, foot: number, top: Wall['top'], o: Partial<Wall> = {}): Wall => ({ t: 'wall', pts, thick, foot, top, ...o });

const opening = (w: Wall, x: number, z: number, wide: number, y0: number, y1: number, arch = false): Wall => {
  (w.openings ??= []).push({ s: along(w.pts, !!w.closed, x, z), w: wide, y0, y1, ...(arch ? { arch } : {}) });
  return w;
};

/** a part of a wall fallen, said by where it is: from the point of it nearest one spot to the point nearest another, down to a height, with shoulders so long */
const fallen = (w: Wall, a: V2, b: V2, y: number, shoulder: number): Wall => {
  const s0 = along(w.pts, !!w.closed, a[0], a[1]), s1 = along(w.pts, !!w.closed, b[0], b[1]);
  (w.gaps ??= []).push([Math.min(s0, s1), Math.max(s0, s1), y, shoulder]);
  return w;
};

/** openings to shoot through along the top of a wall: one every so often, from so high */
const crenels = (w: Wall, from: number, to: number, every: number, sill: number, wide = 0.85) => {
  for (let s = from + every / 2; s < to - wide; s += every) (w.openings ??= []).push({ s, w: wide, y0: sill, y1: 99 });
  return w;
};

const floor = (pts: V2[], y: number, paint: Paint, o: Partial<Floor> = {}): Floor => ({ t: 'floor', pts, y, paint, ...o });

const flight = (foot: V3, head: V3, w: number, paint: Paint, base?: number): Flight => ({ t: 'flight', foot, head, w, paint, ...(paint === 'timber' ? { body: 'feet' as Body } : { base: base ?? Math.min(foot[1], head[1]) - 0.6 }) });

const beam = (a: V3, b: V3, w = 0.16, h = 0.18): Beam => ({ t: 'beam', a, b, w, h, paint: 'timber', near: true, body: 'none' });

const post = (x: number, z: number, y0: number, y1: number): Beam => ({ t: 'beam', a: [x, y0, z], b: [x, y1, z], w: 0.16, h: 0.16, paint: 'timber', near: true, body: 'all' });

const heap = (x: number, z: number, y: number, rx: number, rz: number, h: number, seed: number, yaw = 0): Heap => ({ t: 'heap', x, z, y, rx, rz, h, seed, yaw, paint: 'earth' });

/** fallen blocks strewn round a spot: so many, within so far, on the ground at `y` */
const strewn = (x: number, z: number, y: number, n: number, r: number, seed: number): Lump[] =>
  Array.from({ length: n }, (_, k) => {
    const a = hash(k, 1, seed) * Math.PI * 2, d = (0.25 + 0.75 * hash(k, 2, seed)) * r, big = 0.16 + hash(k, 3, seed) * 0.3;
    return { t: 'lump', x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, y: y + big * 0.45, rx: big * (0.8 + hash(k, 4, seed) * 0.9), ry: big * 0.6, rz: big * (0.7 + hash(k, 5, seed) * 0.6), yaw: hash(k, 6, seed) * 3, seed: seed + k, paint: 'stone', near: true, body: big > 0.3 ? 'all' : 'none' } as Lump;
  });

/** a tread level with the ground outside a way in, for a round foot to roll up: it stops feet and nothing else and is not seen */
const apron = (a: V2, b: V2, out: V2, y: number, drop = 0.2, len = 0.9): Slab => ({
  t: 'slab', hidden: true, body: 'feet', thick: 0.06,
  p: [[a[0], y, a[1]], [b[0], y, b[1]], [b[0] + out[0] * len, y - drop, b[1] + out[1] * len], [a[0] + out[0] * len, y - drop, a[1] + out[1] * len]],
});

/** the level a doorway's own floor is at over the ground outside it: a sill, a hand's breadth */
export const SILL = 0.14;

/** the makings of a piece, for a piece made in a file of its own (src/sim/ruins-keep.ts) */
export const build = { wall, opening, fallen, crenels, floor, flight, beam, post, heap, strewn, apron, rect, SILL };

export const ALCAZAR = {
  /** the two walls that leave its west front: the south one over the moat, in the palace's own measure, and how it is turned from the front */
  south: { z: 51.5, turn: 0.21405 },
  /** the floors of its courts, over the town's top: the upper court, the middle and east courts, the lower ward (which is the ground itself) */
  upper: -1.5,
  middle: -4,
  lower: -8,
  /** what the ground under its floors must be dug to: nothing of it may stand higher */
  dug: -9.2,
  /** the top of the keep's wall: sixteen metres and more over the ditch at its foot */
  keep: 14.6,
  /** its corners, along the middle lines of its outer walls: the north end of the front, the south end, the two towers of the point, the two corners of the lower ward */
  A: [0, 0] as V2, B: [0, 51.5] as V2, C: [71.4, 36.3] as V2, D: [74.9, 23.6] as V2, N2: [38.8, -4.5] as V2, N1: [21, -22.4] as V2,
  /** the great arch: where it is along the front, how wide, where it springs and how high its crown is */
  arch: { z0: 19, z1: 23.5, crown: 6.85 },
  /** the way in from the arch: level through the gate, then down to the upper court */
  ramp: { level: 3.3, foot: 12 },
  /** the walks: along the top of the west wall and over the arch, and along the south wall */
  walk: { west: 9, south: SILL },
  /** where the west wall is breached: from where to where along the front, and how high the sill of the gap is left */
  breach: [35.6, 40.6, 3.6] as [number, number, number],
};

/** how high the way down from the arch is at a point along it */
export const rampY = (x: number) => (x <= ALCAZAR.ramp.level ? SILL : SILL + ((ALCAZAR.upper - SILL) * Math.min(1, (x - ALCAZAR.ramp.level) / (ALCAZAR.ramp.foot - ALCAZAR.ramp.level))));

/**
 * A tower's floors and the stairs between them: boards with a well where each stair comes up, a stair of timber
 * to each from the one below, set against the walls turn about. `x0..z1` is the room inside its walls; the stairs
 * run along z, the first up the wall at x0, the next up the wall at x1.
 */
function towerFloors(x0: number, z0: number, x1: number, z1: number, levels: number[], name: string, left: (V2[] | undefined)[] = []): Part[] {
  const out: Part[] = [floor(rect(x0, z0, x1, z1), levels[0], 'paving', { name: `${name} floor` })];
  for (let k = 1; k < levels.length; k++) {
    const lo = levels[k - 1], hi = levels[k], west = k % 2 === 1, up = k % 2 === 1 ? -1 : 1;
    const x = west ? x0 + 0.52 : x1 - 0.52, run = Math.min(z1 - z0 - 1, (hi - lo) / 0.82), clear = (z1 - z0 - run) / 2, zf = up < 0 ? z1 - clear : z0 + clear, zh = zf + up * run;
    // (the well: over the stair from where a head would meet the boards, to where the stair lands)
    const need = zf + up * run * clamp01(1 - 2.1 / (hi - lo)) - up * 0.3, well = west ? rect(x0, Math.min(need, zh), x0 + 1.05, Math.max(need, zh)) : rect(x1 - 1.05, Math.min(need, zh), x1, Math.max(need, zh));
    out.push(floor(left[k] ?? rect(x0, z0, x1, z1), hi, 'timber', { holes: [well], under: 0.1, near: true, name: `${name} floor ${k}` }));
    out.push({ ...flight([x, lo, zf], [x, hi, zh], 0.9, 'timber'), near: true, name: `${name} stair ${k}` });
  }
  return out;
}

function alcazar(): Part[] {
  const A = ALCAZAR, out: Part[] = [], U = A.upper, M = A.middle, L = A.lower;
  const S = frame(0, A.south.z, A.south.turn);
  const add = (...p: Part[]) => void out.push(...p);

  // ---- the keep at the north end of the front: the tallest thing there is, its foot in the ditch
  {
    const w = wall(rect(-0.6, -3.6, 6.6, 3.6), 1.8, -15, A.keep, { closed: true, ruin: { seed: 11, bite: 0.9, floor: A.keep - 0.7 }, batter: 0.4, name: 'keep' });
    opening(w, 3, 3.6, 1.1, SILL, 2.2);
    opening(w, 3, 3.6, 1.0, 7.1, 9.2);
    for (const [x, z] of [[-0.6, 0], [3, -3.6], [6.6, 0]] as V2[]) for (const y of [4.7, 8.2, 11.6]) opening(w, x, z, 0.5, y, y + 1.3);
    for (const [x, z] of [[-0.6, 1.8], [-0.6, -1.8], [1.2, -3.6], [4.8, -3.6], [6.6, -1.8], [6.6, 1.8], [1.2, 3.6], [4.8, 3.6]] as V2[]) opening(w, x, z, 0.9, A.keep - 0.6, 99);
    // (its corner toward the town has gone from the top, and lies before it)
    fallen(w, [2.2, 3.6], [-0.6, 1], A.keep - 3, 2.6);
    add(w, ...towerFloors(0.3, -2.7, 5.7, 2.7, [SILL, 3.6, 7.1, 10.6, 13.1], 'keep', [undefined, undefined, undefined, undefined, [[0.3, -2.7], [5.7, -2.7], [5.7, 2.7], [2.6, 2.7], [0.3, 0.4]]]));
    add(heap(-3.4, 5.6, 0, 3.4, 3, 1.5, 281, 0.6), ...strewn(-4.5, 4.5, 0, 12, 5, 283), ...strewn(9.5, -6.5, L, 8, 4, 285));
  }
  // ---- the block beside it: a hall on the ground, a roof to fight from, the way through to the keep
  {
    const west = wall([[0.85, 4.5], [0.85, 17.3]], 1.7, -15, 10, { ruin: { seed: 23, bite: 1.5, floor: 8.1 }, name: 'block west wall' });
    crenels(west, 0.5, 12.5, 3, 8.1);
    fallen(west, [0.85, 9.6], [0.85, 12.2], 7.35, 1.6);
    for (const z of [8, 13]) opening(west, 0.85, z, 0.5, 1.2, 2.5);
    const south = wall([[0, 18.15], [9.5, 18.15]], 1.7, -15, A.walk.west, { cap: 'paving', name: 'block south wall' });
    opening(south, 4.3, 18.15, 1.2, SILL, 2.3);
    // (its inner face is the keep's east face carried on: it stood 0.3 m off it, and the sky showed through the slot
    // between them the whole height of the wall, the owner, 2026-10-24: "the gap in between walls is over here")
    const east = wall([[8.5, 4.5], [8.5, 17.3]], 2, -15, 8.9, { ruin: { seed: 29, bite: 1.5, floor: 7.3 }, name: 'block east wall' });
    opening(east, 8.5, 16.3, 0.8, 1.1, 2.3);
    opening(east, 8.5, 10.6, 0.5, 4.7, 6);
    crenels(east, 1, 12, 3.6, 7.9);
    add(west, south, east);
    add(floor(rect(1.7, 4.5, 7.5, 17.3), SILL, 'paving', { name: 'hall floor' }));
    add(floor(rect(1.7, 4.5, 7.5, 17.3), 7.1, 'timber', { holes: [rect(6.55, 13, 7.5, 15.8)], under: 0.12, name: 'block roof' }));
    add(flight([7.05, SILL, 5.4], [7.05, 3.6, 9.7], 0.9, 'timber'), floor(rect(6.5, 9.7, 7.5, 11.5), 3.6, 'timber', { under: 0.1, near: true }), flight([7.05, 3.6, 11.5], [7.05, 7.1, 15.8], 0.9, 'timber'));
    add(post(6.6, 9.8, SILL, 3.5), post(6.6, 11.4, SILL, 3.5), beam([6.6, 3.42, 9.8], [6.6, 3.42, 11.4]));
    for (const z of [7.2, 10.4, 13.6]) add(beam([1.7, 6.9, z], [7.8, 6.9, z], 0.2, 0.24));
    // the steps from the roof up to the walk over the arch
    add(flight([3.6, 7.1, 14.2], [3.6, A.walk.west, 17.3], 1.2, 'stone', 7.1));
  }
  // ---- the great arch, the pier it leans on, and the wall on to the south tower
  {
    const span: Opening = { s: (A.arch.z1 - A.arch.z0) / 2 + 0.1, w: A.arch.z1 - A.arch.z0, y0: -2, y1: A.arch.crown, arch: true };
    const a = wall([[2.3, A.arch.z0 - 0.1], [2.3, A.arch.z1 + 0.1]], 1.4, -1, A.walk.west, { cap: 'paving', name: 'the great arch' });
    a.openings = [span];
    // (the outer ring still springs and still meets: what it carried is down to a course or two over its crown, and less than that over one haunch)
    const outer = wall([[0.8, A.arch.z0 - 0.1], [0.8, A.arch.z1 + 0.1]], 1.6, -1, 9.75, { ruin: { seed: 33, bite: 1.3, floor: A.arch.crown + 0.5 }, gaps: [[span.s + 0.8, span.s + 1.7, A.arch.crown - 0.2, 0.7], [span.s - 0.6, span.s + 0.5, A.arch.crown + 0.35, 0.8]], name: 'outer ring of the arch' });
    outer.openings = [span];
    add(a, outer, ...strewn(-2.4, 21.6, 0, 9, 3.4, 293));
    add(wall([[0, 25.75], [3.2, 25.75]], 4.5, -15, A.walk.west, { cap: 'paving', name: 'pier' }), wall([[3.2, 25.75], [6, 25.75]], 4.5, -15, 10.6, { ruin: { seed: 31, bite: 1.6, floor: 8.4 }, name: 'pier stump' }));
    const B0 = A.breach[0], B1 = A.breach[1], BY = A.breach[2], SH = 3.2;
    add(wall([[1, 28], [1, 47.5]], 2, -6, A.walk.west, { cap: 'paving', ruin: { seed: 35, bite: 0, floor: BY - 0.3 }, gaps: [[B0 - 28, B1 - 28, BY, SH]], batter: 0.25, name: 'west wall' }));
    const parapet = wall([[0.25, 17.3], [0.25, 47.5]], 0.5, A.walk.west - 0.1, 10.4, { ruin: { seed: 37, bite: 1.2, floor: A.walk.west }, gaps: [[B0 - SH - 17.3, B1 + SH - 17.3, -99], [A.arch.z0 - 0.4 - 17.3, A.arch.z1 + 0.4 - 17.3, -99]], name: 'west parapet' });
    crenels(parapet, 0, 30.2, 2.6, A.walk.west + 0.9);
    add(parapet, { t: 'rail', a: [1.92, A.walk.west, 28.1], b: [1.92, A.walk.west, B0 - SH - 0.2], paint: 'timber', near: true }, { t: 'rail', a: [1.92, A.walk.west, B1 + SH + 0.2], b: [1.92, A.walk.west, 47.3], paint: 'timber', near: true });
    // (what fell of it lies both sides: outside it is the way up to the gap, inside the way down onto the terrace)
    const bm = (B0 + B1) / 2;
    add(heap(-0.6, bm, 0, 6.8, 5.6, BY - 0.1, 295), heap(2.3, bm, SILL, 2.9, 6.6, BY - SILL - 0.15, 297), ...strewn(-4, bm + 1, 0, 14, 6, 299), ...strewn(4.6, bm - 0.5, SILL, 8, 3, 301));
  }
  // ---- the way in: level through the gate, then a ramp down into the upper court between two low walls
  {
    const z0 = A.arch.z0, z1 = A.arch.z1, R = A.ramp;
    add({ t: 'slab', p: [[-1.2, SILL, z0], [-1.2, SILL, z1], [R.level, SILL, z1], [R.level, SILL, z0]], thick: 0.5, paint: 'paving', name: 'gate sill' });
    add({ t: 'slab', p: [[R.level, SILL, z0], [R.level, SILL, z1], [R.foot, U, z1], [R.foot, U, z0]], thick: 0.6, paint: 'paving', name: 'gate ramp' });
    add(apron([-1.2, z0], [-1.2, z1], [-1, 0], SILL));
    const north = wall([[9.5, z0 - 0.35], [52.4, z0 - 0.35]], 0.7, -13.5, [[0, rampY(9.5) + 1], [R.foot - 9.5, U + 1], [43, U + 1]], { ruin: { seed: 41, bite: 0.75, floor: -99 }, name: 'court wall' });
    opening(north, 24.6, z0 - 0.35, 1.2, U, 99);
    const south = wall([[6, z1 + 0.35], [R.foot, z1 + 0.35]], 0.7, -6, [[0, rampY(6) + 1], [R.foot - 6, U + 1]], { ruin: { seed: 43, bite: 0.7, floor: -99, ends: [0, 2.5] }, name: 'ramp wall' });
    add(north, south);
  }
  // ---- the terrace behind the west wall: level with the town, a parapet over the court, a stair down
  {
    add(floor(rect(2, 28, 6.5, 47.5), SILL, 'paving', { name: 'terrace' }));
    const edge = wall([[6.25, 28], [6.25, 47.5]], 0.5, -13.5, 1.05, { ruin: { seed: 47, bite: 0.8, floor: SILL + 0.05 }, name: 'terrace wall' });
    opening(edge, 6.25, 36.4, 1.2, SILL, 99);
    add(edge, wall([[7.15, 35.8], [7.15, 37]], 1.3, -6, SILL, { cap: 'paving' }), flight([7.15, U, 44.4], [7.15, SILL, 37], 1.2, 'stone', U - 0.8));
  }
  // ---- the south tower, at the corner where the wall over the moat begins
  {
    const w = wall(rect(-0.6, 48.4, 6.6, 55.6), 1.8, -15, 10.5, { closed: true, ruin: { seed: 53, bite: 0.9, floor: 9.9 }, name: 'south tower' });
    opening(w, 4.2, 48.4, 1.1, SILL, 2.2);
    opening(w, 6.6, 50.1, 1.0, SILL, 2.2);
    opening(w, 1.1, 48.4, 1.1, 9.1, 99);
    for (const [x, z] of [[-0.6, 52], [3, 55.6]] as V2[]) opening(w, x, z, 0.5, 5.6, 6.9);
    for (const [x, z] of [[-0.6, 50.2], [-0.6, 53.8], [1.2, 55.6], [4.8, 55.6], [6.6, 53.5]] as V2[]) opening(w, x, z, 0.9, 10, 99);
    fallen(w, [2.8, 55.6], [-0.6, 52.2], 5.4, 2.4);
    add(w, ...towerFloors(0.3, 49.3, 5.7, 54.7, [SILL, 4.6, 9.1], 'south tower', [undefined, undefined, [[0.3, 49.3], [5.7, 49.3], [5.7, 54.7], [3.4, 54.7], [0.3, 51.6]]]));
    add(heap(-2.6, 57.4, -2.6, 4.4, 3.6, 2.2, 303, 0.5), ...strewn(-3.5, 58.5, -3.2, 12, 4.5, 305));
  }
  // ---- the wall over the moat, with its walk, to the two towers of the point
  {
    const end = S(71.3, 0);
    add(wall([S(7.6, 0), end], 2, -13.5, A.walk.south, { cap: 'paving', name: 'south wall' }));
    const p = wall([S(7.6, 0.75), S(71.3, 0.75)], 0.5, 0, 1.75, { ruin: { seed: 59, bite: 1.3, floor: SILL + 0.15 }, name: 'south parapet' });
    crenels(p, 2, 62, 2.8, SILL + 0.95);
    add(p, flight([S(22.4, -1.6)[0], U, S(22.4, -1.6)[1]], [S(15, -1.6)[0], A.walk.south, S(15, -1.6)[1]], 1.1, 'stone', U - 0.8));
    // the towers of the point: each a prow of five sides, a platform level with the walks
    const prow = (c: V2, ax: V2, seed: number, name: string, ways: V2[]) => {
      const px: V2 = [-ax[1], ax[0]], at = (f: number, s: number): V2 => [c[0] + ax[0] * f + px[0] * s, c[1] + ax[1] * f + px[1] * s];
      const w = wall([at(-2.6, 3.2), at(3, 3.2), at(6.6, 0), at(3, -3.2), at(-2.6, -3.2)], 1.3, -14.5, 1.7, { closed: true, ruin: { seed, bite: 1.1, floor: SILL + 0.45 }, name });
      for (const [x, z] of ways) opening(w, x, z, 1.5, SILL, 99);
      if (seed === 61) fallen(w, at(4.6, 1.78), at(4.6, -1.78), SILL + 0.1, 1.2);
      else fallen(w, at(1.2, -3.2), at(3.9, -2.4), SILL + 0.1, 1);
      for (const f of [0.4, 4.8]) for (const s of [1, -1]) {
        const q = f > 3 ? at(f, s * 3.2 * (1 - (f - 3) / 3.6)) : at(f, s * 3.2);
        opening(w, q[0], q[1], 0.8, SILL + 0.95, 99);
      }
      add(w, floor([at(-2.3, 2.9), at(2.8, 2.9), at(5.9, 0), at(2.8, -2.9), at(-2.3, -2.9)], SILL, 'paving', { name: `${name} platform` }));
    };
    const mid: V2 = [(A.C[0] + A.D[0]) / 2 - 0.4, (A.C[1] + A.D[1]) / 2];
    prow([A.C[0] + 0.6, A.C[1] + 0.3], [0.898, 0.439], 61, 'south prow', [end, [A.C[0] - 0.3, A.C[1] - 3.4]]);
    prow([A.D[0], A.D[1]], [0.954, -0.301], 67, 'north prow', [[A.D[0] - 1.6, A.D[1] + 3.6]]);
    // the short wall between them, its walk, and the small door under it that gives on the river side
    const a: V2 = [A.C[0] - 0.2, A.C[1] - 2.9], b: V2 = [A.D[0] - 1.3, A.D[1] + 3.3], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d: V2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], o: V2 = [-d[1], d[0]];
    const tip = wall([a, b], 1.7, -14.5, A.walk.south, { cap: 'paving', name: 'east wall' });
    opening(tip, mid[0], mid[1], 1.3, M, M + 2.15);
    // (its parapet stops short of each prow: the way from a prow onto the walk is past its end)
    add(tip, wall([[a[0] + d[0] * 1.8 + o[0] * 0.6, a[1] + d[1] * 1.8 + o[1] * 0.6], [b[0] - d[0] * 1.8 + o[0] * 0.6, b[1] - d[1] * 1.8 + o[1] * 0.6]], 0.5, 0, 1.6, { ruin: { seed: 71, bite: 1.2, floor: SILL + 0.3 }, name: 'east parapet' }));
    const sx = mid[0] + o[0] * 0.85, sz = mid[1] + o[1] * 0.85;
    // (its steps go down the bank outside as far as the moat's floor: where the ground is higher than was thought, the foot of them is under it)
    add(flight([sx + o[0] * 7.3, M - 3.9, sz + o[1] * 7.3], [sx + o[0] * 0.9, M, sz + o[1] * 0.9], 1.7, 'stone', -14.5));
    add(wall([[sx - o[0] * 0.2, sz - o[1] * 0.2], [sx + o[0] * 0.9, sz + o[1] * 0.9]], 1.7, -14.5, M, { cap: 'paving', name: 'postern step' }));
  }
  // ---- the church along the south wall: its long walls, the round end, the gable, a gallery, what is left of a roof
  {
    const south = wall([S(20.6, -3.6), S(47, -3.6)], 1.2, U - 3.5, U + 8.5, { ruin: { seed: 73, bite: 4.4, floor: U + 3.9 }, name: 'church south wall' });
    opening(south, ...S(40, -3.6), 1.1, U, U + 2.2);
    for (const x of [26, 33]) opening(south, ...S(x, -3.6), 0.8, U + 4, U + 6.2, true);
    const apse = wall(arc(47, -8.5, 4.9, 90, -90, 12, S), 1.2, M - 4, U + 7.1, { ruin: { seed: 79, bite: 1.5, floor: U + 5.1 }, name: 'apse' });
    for (const a of [45, 0, -45]) opening(apse, ...S(47 + 4.9 * Math.cos((a * Math.PI) / 180), -8.5 + 4.9 * Math.sin((a * Math.PI) / 180)), 0.55, U + 1.4, U + 3.2);
    const north = wall([S(47, -13.4), S(20.6, -13.4)], 1.2, U - 3.5, U + 7.5, { ruin: { seed: 83, bite: 5, floor: U + 2.1 }, gaps: [[12.2, 15.4, U + 0.9]], name: 'church north wall' });
    opening(north, ...S(36, -13.4), 1.8, U, U + 2.6, true);
    opening(north, ...S(28, -13.4), 0.8, U + 4, U + 6.2, true);
    const gable = wall([S(20.6, -14), S(20.6, -3)], 1.2, U - 3.5, [[0, U + 7.5], [5.5, U + 11.1], [11, U + 7.5]], { ruin: { seed: 89, bite: 2.2, floor: U + 4.7 }, name: 'church gable' });
    opening(gable, ...S(20.6, -8.5), 2.2, U, U + 3.1, true);
    gable.gaps = [[6.6, 7.6, U + 4.9, 1.4]];
    add(south, apse, north, gable, floor([S(20, -14), S(47, -14), ...arc(47, -8.5, 5.5, -90, 90, 10, S).slice(1, -1), S(47, -3), S(20, -3)], U + 0.04, 'paving', { name: 'church floor', body: 'none' }));
    const porch = wall([S(20, -12.6), S(15.4, -12.6), S(15.4, -4.4), S(20, -4.4)], 0.8, U - 3.5, U + 2.3, { ruin: { seed: 97, bite: 2, floor: U + 0.35 }, name: 'porch' });
    opening(porch, ...S(15.4, -8.5), 2, U, 99);
    add(porch);
    // the stumps of its piers, and the altar
    [[27, -11, -1.4], [33.5, -11, 0.6], [40, -11, -3], [27, -6, 2.4], [33.5, -6, -2.2], [40, -6, -0.6]].forEach(([x, z, top], k) => add(wall([S(x - 0.45, z), S(x + 0.45, z)], 0.9, U - 1, U + 4.5 + top, { ruin: { seed: 101 + k, bite: 0.5, floor: U + 0.5 }, name: 'pier' })));
    add(wall([S(44.2, -9.7), S(44.2, -7.3)], 1.1, U - 1, U + 1, { cap: 'stone', name: 'altar' }));
    // the gallery over the west door, on posts, and the stair up to it
    const gy = U + 3.3;
    add(floor([S(21.2, -12.8), S(25.6, -12.8), S(25.6, -4.2), S(21.2, -4.2)], gy, 'timber', { under: 0.12, name: 'gallery' }));
    for (const z of [-10.6, -6.4]) add(post(...S(25.4, z), U, gy - 0.12));
    add(beam([S(25.4, -12.8)[0], gy - 0.21, S(25.4, -12.8)[1]], [S(25.4, -4.2)[0], gy - 0.21, S(25.4, -4.2)[1]], 0.2, 0.2), { t: 'rail', a: [S(25.6, -11.6)[0], gy, S(25.6, -11.6)[1]], b: [S(25.6, -4.3)[0], gy, S(25.6, -4.3)[1]], paint: 'timber', near: true });
    add(flight([S(29.6, -12.2)[0], U, S(29.6, -12.2)[1]], [S(25.6, -12.2)[0], gy, S(25.6, -12.2)[1]], 0.9, 'timber'));
    // two beams of the roof still across it, each lying on what is left of the walls
    for (const x of [24, 31, 43]) {
      const yn = wallTop(north, along(north.pts, false, ...S(x, -13.4))), ys = wallTop(south, along(south.pts, false, ...S(x, -3.6)));
      add({ ...beam([S(x, -13.6)[0], yn + 0.12, S(x, -13.6)[1]], [S(x, -3.4)[0], ys + 0.12, S(x, -3.4)[1]], 0.26, 0.3), near: false });
    }
    add(heap(...S(38, -15.4), U, 3.2, 2.2, 1.5, 211, A.south.turn), ...strewn(...S(34, -9), U, 9, 4, 223), ...strewn(...S(38, -16.5), U, 7, 3, 227));
  }
  // ---- the courts: the upper by the church, the middle and the east a step under it, each with its floor
  {
    const edge = (x: number) => A.south.z - Math.tan(A.south.turn) * x - 0.5;
    const c2 = rect(29.6, 20.2, 37.4, 25), c1 = rect(10.1, 5.1, 14.9, 13.9), c3 = arc(62, 27, 2.85, 0, 330, 11);
    add(floor([[5, 18.6], [52.4, 18.6], [52.4, edge(52.4)], [5, edge(5)]], U, 'sand', { holes: [c2], name: 'upper court' }));
    add(floor([[6.5, 2.2], [47.4, 2.2], [A.D[0], A.D[1]], [A.C[0], A.C[1]], [52.4, edge(52.4) + 0.5], [52.4, 18.6], [6.5, 18.6]], M, 'sand', { holes: [c1, c3], name: 'middle court' }));
    // the wall the upper court ends in on the east, and the broad steps down through it
    const east = wall([[52.4, 19], [52.4, edge(52.4) + 0.4]], 0.7, -13.5, U + 1, { ruin: { seed: 103, bite: 0.8, floor: U + 0.1 }, name: 'east court wall' });
    opening(east, 52.4, 22.5, 3, U, 99);
    add(east, flight([56.75, M, 22.5], [52.75, U, 22.5], 3, 'stone', M - 0.8));
    // the steps from the upper court to the middle, down the north face of the wall between them
    add(wall([[24, 17.7], [25.2, 17.7]], 1.2, M - 0.8, U, { cap: 'paving' }), flight([29.2, M, 17.7], [25.2, U, 17.7], 1.2, 'stone', M - 0.8));
    // the wall over the lower ward, the stone stair down its face, and a stair of timber further on
    const over = wall([[7.5, 2.6], [47.8, 2.6]], 0.8, -15, M + 1, { ruin: { seed: 107, bite: 0.7, floor: M + 0.1 }, name: 'ward wall' });
    opening(over, 29.3, 2.6, 1.2, M, 99);
    opening(over, 37.6, 2.6, 1.2, M, 99);
    add(over, wall([[28.7, 1.6], [29.9, 1.6]], 1.2, -15, M, { cap: 'paving' }), flight([36.3, L, 1.6], [29.9, M, 1.6], 1.2, 'stone', -15));
    add(floor(rect(37, 1, 38.2, 2.2), M, 'timber', { under: 0.1 }), flight([42.3, L, 1.6], [38.2, M, 1.6], 0.9, 'timber'), post(37.1, 1.1, L - 1, M - 0.1), post(38.1, 1.1, L - 1, M - 0.1));
  }
  // ---- the cisterns: two long ones and a round one, each with a kerb and a way out
  {
    const kerb = (pts: V2[], top: number, foot: number, seed: number, name: string) => wall(pts, 0.5, foot, top + 0.25, { closed: true, ruin: { seed, bite: 0.3, floor: top + 0.05 }, name });
    const k1 = kerb(rect(10.25, 5.25, 14.75, 13.75), M, -11.5, 109, 'long cistern');
    opening(k1, 14.75, 6.75, 1.2, M, 99);
    add(k1, floor(rect(10.5, 5.5, 14.5, 13.5), M - 3.5, 'sand'), wall([[14, 6.15], [14, 7.35]], 1, M - 4, M, { cap: 'paving' }), flight([14, M - 3.5, 12.95], [14, M, 7.35], 0.95, 'stone', M - 4));
    const k2 = kerb(rect(29.75, 20.35, 37.25, 24.85), U, U - 4, 113, 'court cistern');
    opening(k2, 37.25, 23.9, 1.2, U, 99);
    add(k2, floor(rect(30, 20.6, 37, 24.6), U - 3.5, 'sand'), flight([33.1, U - 3.5, 23.9], [37, U, 23.9], 0.95, 'timber'), heap(30.8, 21.4, U - 3.5, 1.1, 1, 0.9, 229));
    const k3 = kerb(arc(62, 27, 2.65, 0, 330, 11), M, -11.5, 127, 'round cistern');
    opening(k3, 64.65, 27, 1.2, M, 99);
    add(k3, floor(arc(62, 27, 2.45, 0, 330, 11), M - 3.5, 'sand'), flight([61, M - 3.5, 27], [64.4, M, 27], 0.95, 'timber'), heap(62.7, 25.3, M - 3.5, 1, 0.9, 0.8, 233));
  }
  // ---- the outer walls of the north side: round the lower ward, breached, and on to the north tower of the point
  {
    const ward = wall([[2.5, -4.5], A.N1, A.N2], 1.8, -15.5, [[0, L + 7.5], [25.7, L + 7], [25.8, L + 5.5], [51, L + 5.5]], { ruin: { seed: 131, bite: 3.2, floor: L + 1.3 }, gaps: [[35.2, 40.2, L + 0.3]], name: 'ward walls' });
    const breach = 25.74 + 12, t = breach - 25.74, bx = A.N1[0] + ((A.N2[0] - A.N1[0]) * t) / 25.24, bz = A.N1[1] + ((A.N2[1] - A.N1[1]) * t) / 25.24;
    add(ward, heap(bx, bz, L - 0.5, 4.6, 3.4, 1.15, 239, -0.78), ...strewn(bx + 2, bz + 3, L, 10, 4.5, 241), ...strewn(bx - 2.5, bz - 3.5, L - 0.5, 8, 4, 251));
    add(wall([A.N2, [A.D[0] - 2.4, A.D[1] - 1.9]], 1.8, -14.5, M + 5.5, { ruin: { seed: 137, bite: 3.6, floor: M + 1.4 }, name: 'north-east wall' }));
  }
  // ---- what is left of rooms: in the middle court along the ward wall, in the east court, and stubs in the upper
  {
    const room = (pts: V2[], y: number, seed: number, doors: V2[], closed = true) => {
      const w = wall(pts, 0.6, y - 1.5, y + 2.5, { closed, ruin: { seed, bite: 2.1, floor: y + 0.45 }, name: 'room' });
      for (const [x, z] of doors) opening(w, x, z, 1.05, y, 99);
      add(w);
    };
    room(rect(16.2, 3.6, 21.6, 9), M, 139, [[18.9, 9], [21.6, 6.2]]);
    room(rect(31.2, 3.6, 36.6, 9.2), M, 149, [[33.8, 9.2], [36.6, 6]]);
    room([[36.6, 9.2], [42.2, 9.2], [42.2, 3.6], [36.6, 3.6]], M, 151, [[39.4, 9.2], [37.6, 3.6]], false);
    room([[44.5, 6], [44.5, 12.5], [50.5, 12.5]], M, 157, [[44.5, 9.5]], false);
    room(rect(56.2, 30.4, 61.4, 35.6), M, 163, [[58.8, 30.4], [56.2, 33]]);
    room([[61.4, 30.4], [66.4, 30.4], [66.4, 34.6]], M, 167, [[64, 30.4]], false);
    room([[40, 26.5], [40, 20.2], [45.5, 20.2]], U, 173, [[40, 23.6]], false);
    room([[12, 27.5], [18.5, 27.5], [18.5, 32]], U, 179, [[15.5, 27.5]], false);
    add(...strewn(20, 12, M, 8, 5, 257), ...strewn(47, 23, U, 7, 4, 263), ...strewn(60, 21, M, 8, 5, 269), ...strewn(26, 30, U, 6, 4, 271));
  }
  return out;
}

/** the best stretch of the town's wall: sixty-six metres, two towers proud of it, a prow under them, and what is left of it going on east */
export const CURTAIN = { len: 66.2, walk: 4, breach: [44.2, 48.6, 1.3] as [number, number, number], on: 96.9, turn: -7.97, t1: [14.15, 20.65] as V2, t2: [50.9, 56.5] as V2, prow: [32, 42] as V2, postern: 37, stair: [23, 29.4] as V2 };

/** the ground it is built for, across it: level inside, a fall of earth against its foot, a berm, the scarp, the moat, and the far lip */
export const CURTAIN_GROUND: [number, number][] = [[0.9, 0], [7, -3.5], [13.5, -4.4], [24, -10.4], [46, -10.4], [61, -8.8]];

function curtain(): Part[] {
  const C = CURTAIN, out: Part[] = [], W = C.walk;
  const add = (...p: Part[]) => void out.push(...p);
  const main = wall([[0, 0], [C.len, 0]], 1.8, -8.5, W, { cap: 'paving', ruin: { seed: 307, bite: 0, floor: 0.6, ends: [7, 0] }, gaps: [[C.breach[0], C.breach[1], C.breach[2], 2.6]], batter: 0.3, name: 'curtain' });
  for (const x of [17.4, 53.7, C.postern]) opening(main, x, 0, x === C.postern ? 1.2 : 1.1, SILL, 2.2);
  add(main);
  // its parapet, in the three lengths the towers leave of it
  for (const [a, b, seed] of [[7, C.t1[0] - 0.75, 311], [C.t1[1] + 0.75, C.t2[0] - 0.7, 313], [C.t2[1] + 0.7, C.len, 317]]) {
    const p = wall([[a, 0.65], [b, 0.65]], 0.5, W - 0.1, W + 1.6, { ruin: { seed, bite: 1.3, floor: W + 0.2 }, gaps: [[C.breach[0] - 2.7 - a, C.breach[1] + 2.7 - a, -99]], name: 'curtain parapet' });
    add(crenels(p, 0.6, b - a, 2.7, W + 0.95));
  }
  // the two towers: three walls outside the curtain, a room on the ground, a platform level with the walk
  const tower = (x0: number, x1: number, z1: number, seed: number, name: string, whole: boolean, gone: [V2, V2, number, number]) => {
    const t = wall([[x0, 0.9], [x0, z1], [x1, z1], [x1, 0.9]], 1.5, -9.5, W + 1.6, { ruin: { seed, bite: 1.1, floor: W + 0.5 }, batter: 0.35, name });
    fallen(t, ...gone);
    for (const [x, z] of [[x0, (z1 + 0.9) / 2 + 0.6], [(x0 + x1) / 2 - 1.2, z1], [(x0 + x1) / 2 + 1.2, z1], [x1, (z1 + 0.9) / 2 + 0.6]] as V2[]) opening(t, x, z, 0.85, W + 0.95, 99);
    for (const x of [(x0 + x1) / 2]) opening(t, x, z1, 0.5, 1.2, 2.5);
    const a = x0 + 0.75, b = x1 - 0.75, d = z1 - 0.75;
    add(t, floor(rect(a, 0.9, b, d), SILL, 'paving', { name: `${name} floor` }), apron([(x0 + x1) / 2 - 0.6, -0.9], [(x0 + x1) / 2 + 0.6, -0.9], [0, -1], SILL));
    if (whole) {
      // a platform of boards level with the walk, and one stair to it along the outer wall: its foot a pace clear of the corner, so that it is come onto from behind
      const xf = a + 0.75, run = Math.min(b - xf - 0.15, (W - SILL) / 0.95), xh = xf + run;
      // (its hole from a third of the way up: from half way, a climber's head met the boards' edge and nobody got up it,
      // 2026-10-23: "lots of visual glitches and bugs")
      add(floor(rect(a, 0.9, b, d), W, 'timber', { holes: [rect(xf + run * 0.3, d - 1.05, xh, d)], under: 0.12, name: `${name} platform` }));
      add(flight([xf, SILL, d - 0.52], [xh, W, d - 0.52], 0.9, 'timber'));
    } else {
      // no platform is left in it: a stair along its outer wall to a landing in the corner, and a second from that up
      // onto the walk itself
      const half = SILL + (W - SILL) / 2;
      add(flight([b - 0.75, SILL, d - 0.52], [a + 0.95, half, d - 0.52], 0.9, 'timber'), floor(rect(a, d - 2, a + 0.95, d), half, 'timber', { under: 0.1, name: `${name} landing` }));
      add(flight([a + 0.475, half, d - 2], [a + 0.475, W, 0.9], 0.9, 'timber'), post(a + 0.87, d - 1.92, SILL, half - 0.1), post(a + 0.87, d - 0.08, SILL, half - 0.1));
    }
  };
  tower(C.t1[0], C.t1[1], 5.75, 331, 'west tower', true, [[C.t1[0], 3.2], [C.t1[0] + 2.4, 5.75], W + 0.2, 1.6]);
  tower(C.t2[0], C.t2[1], 5.7, 337, 'east tower', false, [[C.t2[1] - 1.6, 5.7], [C.t2[1], 1.4], W + 0.15, 1.8]);
  add(heap(C.t1[0] - 1.6, 6.6, -3.3, 3.2, 2.8, 1.5, 341), ...strewn(C.t1[0] - 2, 7.5, -3.6, 8, 3.5, 343), heap(C.t2[1] + 1.8, 5.4, -3.2, 3.4, 2.8, 1.6, 345), ...strewn(C.t2[1] + 2.5, 6.5, -3.5, 8, 3.5, 351));
  // the breach: the wall down to a step over the town's ground, its fall a slope up from the berm outside and a scatter inside
  {
    const bm = (C.breach[0] + C.breach[1]) / 2;
    add(heap(bm, 1.2, -1.6, 5.6, 7.8, C.breach[2] + 1.5, 355), heap(bm, -1.9, 0, 3.6, 2.6, C.breach[2] - 0.15, 357), ...strewn(bm + 1, 6, -3.2, 14, 5, 361), ...strewn(bm - 1, -4, 0, 9, 3.5, 363));
  }
  // the stair of stone up the town side of it
  add(flight([C.stair[0], 0, -1.5], [C.stair[1], W, -1.5], 1.2, 'stone', -3.5));
  // the prow: five sides out over the berm, level with the town on top, reached by the small door in the curtain,
  // and fallen in on its east side, where the fall is the way down to the moat
  {
    const pts: V2[] = [[C.prow[0], 0.9], [C.prow[0], 9], [(C.prow[0] + C.prow[1]) / 2, 14], [C.prow[1], 9], [C.prow[1], 0.9]];
    const p = wall(pts, 1, -9.5, 1.3, { ruin: { seed: 347, bite: 1, floor: SILL + 0.25 }, gaps: [[25, 29.5, SILL - 0.3]], name: 'prow' });
    add(p, floor([[C.prow[0] + 0.3, 0.9], [C.prow[0] + 0.3, 8.8], [(C.prow[0] + C.prow[1]) / 2, 13.4], [C.prow[1] - 0.3, 8.8], [C.prow[1] - 0.3, 0.9]], SILL, 'sand', { name: 'prow platform' }));
    add(heap(C.prow[1] + 0.6, 6.2, -3.9, 6.8, 4.6, 4.15, 349), ...strewn(C.prow[1] + 4, 6.5, -3.6, 12, 4.5, 353));
  }
  // where the curtain is broken off at its west end, and what is left of it on toward the palace, as far as the
  // palace's south tower, into whose west face it runs (it stopped 4.6 m short and fell away to nothing over its last
  // three: the owner, 2026-10-24, "a huge gap between the walls")
  add(heap(1.5, 0.2, -0.4, 4.4, 3.2, 1.5, 359), ...strewn(-1.5, -1.5, 0, 9, 4, 367), ...strewn(8, -2.5, 0, 6, 3, 373));
  add(wall([[C.len, 0], [C.on, C.turn]], 1.6, -7.5, 2.4, { ruin: { seed: 379, bite: 2.5, floor: 0.2 }, gaps: [[9, 12.5, 0.1]], name: 'low wall' }));
  return out;
}

/**
 * The south gate. The way in comes over the moat on a causeway, through an outer gate, turns left along a passage
 * sunk between a wall and the platform that overlooks it, turns right and climbs through an inner gate onto the
 * town's top. Its own measure: x east, z south, from the middle of it.
 */
export const GATE = {
  /** the causeway: from where to where across, how far it runs out, how high its top is */
  causeway: { x0: 3, x1: 9, z0: 10, z1: 27, y: -8 },
  /** the passage: the landing inside the outer gate, the corridor west, the landing at the turn, and the ramp north to the town's top */
  floor: { low: -8, turn: -3.8, top: SILL },
  out: { x0: -21, x1: 15, z0: -7, z1: 10 },
  /** where the inner ramp leaves the level of the town and starts down */
  sill: -5.6,
};

function gate(): Part[] {
  const G = GATE, F = G.floor, out: Part[] = [];
  const add = (...p: Part[]) => void out.push(...p);
  const slab = (x0: number, z0: number, x1: number, z1: number, ya: number, yb: number, alongX: boolean, name: string): Slab => ({ t: 'slab', thick: 0.6, paint: 'paving', name, p: alongX ? [[x0, ya, z0], [x0, ya, z1], [x1, yb, z1], [x1, yb, z0]] : [[x0, ya, z0], [x0, yb, z1], [x1, yb, z1], [x1, ya, z0]] });
  // ---- what is walked on: causeway, landing, corridor (rising west), landing, ramp (rising north)
  add(wall([[6, G.causeway.z0], [6, G.causeway.z1]], 6, -15, G.causeway.y, { cap: 'paving', name: 'causeway' }));
  for (const x of [3.25, 8.75]) add(wall([[x, 10], [x, G.causeway.z1]], 0.5, G.causeway.y - 0.1, G.causeway.y + 0.75, { ruin: { seed: 401 + x, bite: 0.6, floor: G.causeway.y + 0.1 }, name: 'causeway kerb' }));
  add(slab(3, 3, 10, 10.2, F.low, F.low, true, 'outer landing'), slab(-11, 3, 3, 7.5, F.turn, F.low, true, 'corridor'), slab(-15, 3, -11, 7.5, F.turn, F.turn, true, 'turn'), slab(-15, GATE.sill, -11, 3, F.top, F.turn, false, 'inner ramp'));
  add(slab(-15, -8.2, -11, GATE.sill, F.top, F.top, true, 'inner sill'), apron([-15, -8.2], [-11, -8.2], [0, -1], F.top));
  // ---- the platforms that look down on it, level with the town
  add(floor([[-11, -7], [15, -7], [15, 10], [10, 10], [10, 3], [-11, 3]], SILL, 'sand', { name: 'gate platform' }), floor(rect(-21, -7, -15, 10), SILL, 'sand', { name: 'west platform' }));
  // ---- the walls: the outside, deep-footed, and the faces of the platforms over the passage (each rises a parapet's height over its platform)
  const P = { ruin: (seed: number) => ({ seed, bite: 1.1, floor: SILL + 0.1 }) };
  const south = wall([[-21, 9], [15, 9]], 2, -15.5, [[0, 1.2], [5.9, 1.2], [6, -2], [23.9, -2], [24, 2.6], [29.9, 2.6], [30, 1.2], [36, 1.2]], { ruin: { seed: 409, bite: 1.4, floor: -3.4 }, name: 'gate south wall' });
  south.openings = [{ s: 27, w: 3.2, y0: F.low, y1: F.low + 4.3, arch: true }];
  south.gaps = [[26.2, 27.9, F.low + 4.65, 1.3], [8.5, 11.5, -3.2, 1.6]];
  add(south, wall([[14.5, -7], [14.5, 8]], 1, -15.5, 1.2, { ruin: P.ruin(419), name: 'gate east wall' }), wall([[-20.5, -7], [-20.5, 8]], 1, -15.5, 1.2, { ruin: P.ruin(421), name: 'gate west wall' }));
  add(crenels(wall([[-11, 2.5], [10.5, 2.5]], 1, -9, 1.15, { ruin: P.ruin(431), name: 'platform wall over the corridor' }), 1, 13, 3.2, SILL + 0.6));
  add(wall([[10.5, 3], [10.5, 8]], 1, -9, 1.15, { ruin: P.ruin(433), name: 'platform wall over the landing' }));
  add(wall([[-10.5, 2], [-10.5, -7]], 1, -9, 1.15, { ruin: P.ruin(439), name: 'platform wall over the ramp' }), wall([[-15.5, 8], [-15.5, -7]], 1, -9, 1.15, { ruin: P.ruin(443), name: 'west platform wall' }));
  // the inner gate: two jambs and what is left of the arch between them
  const inner = wall([[-16, -4.2], [-10, -4.2]], 1.4, -6, 4.2, { ruin: { seed: 449, bite: 2.4, floor: 1.4 }, name: 'inner gate' });
  inner.openings = [{ s: 3, w: 3, y0: -6, y1: rampYGate(-4.2) + 3.6, arch: true }];
  inner.gaps = [[2.3, 3.9, rampYGate(-4.2) + 2.9, 0.9]];
  add(inner, ...strewn(-13, 1, F.turn + 0.5, 7, 2.2, 457), ...strewn(6.5, 6, F.low, 8, 3, 461), heap(-2, 6.6, -6.4, 2.4, 1.2, 1.1, 463));
  return out;
}

/** how high the gate's inner ramp is at a point along it (z, in the gate's own measure) */
export function rampYGate(z: number): number {
  const F = GATE.floor;
  return z <= GATE.sill ? F.top : F.top + ((F.turn - F.top) * Math.min(1, (z - GATE.sill) / (3 - GATE.sill)));
}

/** the dug-out houses: a block of small rooms between two lanes, their walls knee to shoulder high */
export const HONEYCOMB = { w: 37, d: 32, lane: 2, seed: 503 };

/** the rooms of the houses, each [x0, z0, x1, z1] between the middle lines of its walls, with the lines of wall each block of them is cut by */
export function houses(): { rooms: [number, number, number, number][]; blocks: { x0: number; x1: number; z0: number; z1: number; cx: number[]; cz: number[]; seed: number }[] } {
  const H = HONEYCOMB, rooms: [number, number, number, number][] = [], blocks: ReturnType<typeof houses>['blocks'] = [];
  // four blocks, with a lane along the middle and a lane across it
  const xs = [[0, (H.w - H.lane) / 2], [(H.w + H.lane) / 2, H.w]], zs = [[0, (H.d - H.lane) / 2], [(H.d + H.lane) / 2, H.d]];
  let n = 0;
  for (const [x0, x1] of xs) for (const [z0, z1] of zs) {
    const seed = H.seed + n++ * 31;
    const cut = (a: number, b: number, s: number) => {
      const at = [a];
      while (b - at[at.length - 1] > 6.2) at.push(at[at.length - 1] + 3.3 + hash(at.length, s, seed) * 1.6);
      at.push(b);
      return at;
    };
    const cx = cut(x0, x1, 1), cz = cut(z0, z1, 2);
    blocks.push({ x0, x1, z0, z1, cx, cz, seed });
    for (let i = 0; i + 1 < cx.length; i++) for (let j = 0; j + 1 < cz.length; j++) rooms.push([cx[i], cz[j], cx[i + 1], cz[j + 1]]);
  }
  return { rooms, blocks };
}

function honeycomb(): Part[] {
  const out: Part[] = [], { rooms, blocks } = houses();
  for (const { x0, x1, z0, z1, cx, cz, seed } of blocks) {
    // every line of wall, with ways through it: each room has a way to the next along its row, and the rows on a lane
    // have doors to it. No two lines are left as high as one another: here a footing, there a wall to the shoulder.
    const line = (pts: V2[], k: number) => {
      const top = 0.7 + 1.7 * hash(k, 11, seed) ** 1.6;
      return wall(pts, 0.7, -3.5, top, { ruin: { seed: seed + k * 3, bite: top - 0.2, floor: 0.2, ends: [hash(k, 12, seed) < 0.3 ? 2.5 : 0, hash(k, 13, seed) < 0.3 ? 2.5 : 0] }, name: 'house wall' });
    };
    cz.forEach((z, j) => {
      const w = line([[x0, z], [x1, z]], j);
      for (let i = 0; i + 1 < cx.length; i++) if (j === 0 || j === cz.length - 1 ? hash(i, j, seed) < 0.75 : hash(i, j, seed) < 0.45) opening(w, (cx[i] + cx[i + 1]) / 2 + (hash(i, j + 9, seed) - 0.5), z, 0.95, -4, 99);
      out.push(w);
    });
    cx.forEach((x, i) => {
      const w = line([[x, z0], [x, z1]], 50 + i);
      for (let j = 0; j + 1 < cz.length; j++) if (i === 0 || i === cx.length - 1 ? hash(i + 20, j, seed) < 0.6 : hash(i + 20, j, seed) < 0.7) opening(w, x, (cz[j] + cz[j + 1]) / 2 + (hash(i + 30, j, seed) - 0.5), 0.95, -4, 99);
      out.push(w);
    });
    out.push(...strewn((x0 + x1) / 2, (z0 + z1) / 2, 0, 9, 7, seed + 7));
  }
  // a room in ten is full of what fell into it, or of what was dug out of the next
  rooms.forEach(([x0, z0, x1, z1], k) => {
    if (hash(k, 21, HONEYCOMB.seed) < 0.12) out.push(heap((x0 + x1) / 2, (z0 + z1) / 2, 0, (x1 - x0) / 2 - 0.5, (z1 - z0) / 2 - 0.5, 0.7 + hash(k, 22, HONEYCOMB.seed) * 0.5, 520 + k));
  });
  return out;
}

/** the wall to the river: seventy-five metres out from the town, a way along its top, small towers on one side, a tower at its end */
export const SPUR = { len: 72, wide: 4.5, top: -8.4, plain: -11.7, stair: [3, 24] as V2, turrets: [26, 43, 60], breach: [34.3, 36.7] as V2, end: { x0: 72, x1: 78, half: 3 } };

/** the ground it is built for, along it: the town's top, the scarp, the moat it crosses, and the plain it runs out on */
export const SPUR_GROUND: [number, number][] = [[1, 0], [19.5, -11.7]];

function spur(): Part[] {
  const P = SPUR, out: Part[] = [], T = P.top;
  const add = (...p: Part[]) => void out.push(...p);
  // (under the steps the wall is kept well down: each length of it has one height, and the steps a slope)
  const line: [number, number][] = [[0, SILL], [P.stair[0], SILL], [P.stair[0] + 0.05, SILL - 0.9], [P.stair[1], T - 0.9], [P.stair[1] + 0.05, T], [P.len, T]];
  add(wall([[0, 0], [P.len, 0]], P.wide, -16, line, { cap: 'paving', gaps: [[P.breach[0], P.breach[1], P.plain + 2.2]], name: 'spur' }));
  add(flight([P.stair[1], T, 0], [P.stair[0], SILL, 0], P.wide - 1.1, 'stone', -16));
  for (const side of [-1, 1]) {
    const z = side * (P.wide / 2 - 0.25);
    const up = wall([[0, z], [P.stair[1], z]], 0.5, -16, [[0, SILL + 1], [P.stair[0], SILL + 1], [P.stair[1], T + 1]], { ruin: { seed: 601 + side, bite: 0.8, floor: -99 }, name: 'spur parapet' });
    const a = wall([[P.stair[1], z], [P.breach[0] - 1, z]], 0.5, T - 0.1, T + 1.1, { ruin: { seed: 607 + side, bite: 1, floor: T + 0.1, ends: [0, 3] }, name: 'spur parapet' });
    const b = wall([[P.breach[1] + 1, z], [P.len, z]], 0.5, T - 0.1, T + 1.1, { ruin: { seed: 613 + side, bite: 1, floor: T + 0.1, ends: [3, 0] }, name: 'spur parapet' });
    // (on the side the small towers stand, the parapet is open to each)
    if (side > 0) for (const w of [a, b]) for (const x of P.turrets) if (x > w.pts[0][0] && x < w.pts[1][0]) opening(w, x, z, 2.6, T, 99);
    add(up, a, b);
  }
  // the small towers on the east side: each a bay off the walk, walled on three sides
  for (const [k, x] of P.turrets.entries()) {
    add(wall([[x, P.wide / 2], [x, P.wide / 2 + 3]], 4, -16, T, { cap: 'paving', name: 'turret' }));
    add(crenels(wall([[x - 1.75, P.wide / 2 + 0.2], [x - 1.75, P.wide / 2 + 2.75], [x + 1.75, P.wide / 2 + 2.75], [x + 1.75, P.wide / 2 + 0.2]], 0.5, T - 0.1, T + 1.5, { ruin: { seed: 617 + k, bite: 1.1, floor: T + 0.3 }, name: 'turret wall' }), 2.2, 6.4, 1.4, T + 0.9, 0.7));
  }
  // where it is broken through: a way across its line on the plain, and up onto it either side
  const bm = (P.breach[0] + P.breach[1]) / 2;
  add(heap(bm, 0, P.plain, 5.4, 6.2, T - P.plain + 0.4, 631), ...strewn(bm, 3.5, P.plain, 10, 4, 641), ...strewn(bm, -3.5, P.plain, 8, 4, 643));
  // the tower at its end: a room on the plain with a door to the river, a platform level with the walk, a stair between
  {
    const E = P.end, w = wall(rect(E.x0 + 0.5, -E.half + 0.5, E.x1 - 0.5, E.half - 0.5), 1, P.plain - 3, T + 1.6, { closed: true, ruin: { seed: 647, bite: 1.1, floor: T + 0.4 }, name: 'end tower' });
    opening(w, E.x1 - 0.5, 0.9, 1.1, P.plain + SILL, P.plain + 2.3);
    fallen(w, [E.x1 - 2.2, -E.half + 0.5], [E.x1 - 0.5, -0.6], T + 0.2, 1.4);
    add(heap(E.x1 + 1.2, -E.half - 0.6, P.plain, 3, 2.6, 1.3, 651), ...strewn(E.x1 + 2, -E.half - 1.5, P.plain, 8, 3.5, 653));
    opening(w, E.x0 + 0.5, 0, 1.6, T, 99);
    for (const [x, z] of [[E.x1 - 0.5, -1], [E.x0 + 3, -E.half + 0.5], [E.x0 + 3, E.half - 0.5]] as V2[]) opening(w, x, z, 0.8, T + 0.95, 99);
    add(w, floor(rect(E.x0 + 1, -E.half + 1, E.x1 - 1, E.half - 1), P.plain + SILL, 'paving', { name: 'end tower floor' }));
    // (the hole over the stair's head: it was over its foot, and a climber's head met the boards a metre short of the top)
    add(floor(rect(E.x0 + 1, -E.half + 1, E.x1 - 1, E.half - 1), T, 'timber', { holes: [rect(E.x0 + 1, -E.half + 1, E.x0 + 3.6, -E.half + 2.05)], under: 0.12, name: 'end tower platform' }));
    add(flight([E.x1 - 1.55, P.plain + SILL, -E.half + 1.52], [E.x0 + 1.4, T, -E.half + 1.52], 0.9, 'timber'));
    add(apron([E.x1, 0.35], [E.x1, 1.45], [1, 0], P.plain + SILL));
  }
  return out;
}

/** the north wall: footings a hundred and thirty metres long, and four small towers standing out from them */
export const NORTH = { len: 130, towers: [6, 22, 42, 62], tower: { w: 4, d: 5 } };

function north(): Part[] {
  const N = NORTH, out: Part[] = [];
  out.push(wall([[0, 0], [N.len, 0]], 2, -6, 1, { ruin: { seed: 701, bite: 1.3, floor: 0.15, ends: [4, 6] }, gaps: [[30, 33, 0.1], [76, 81, 0.05], [104, 107, 0.1]], name: 'north footings' }));
  N.towers.forEach((x, k) => {
    const w = wall([[x - 1.55, 1], [x - 1.55, N.tower.d - 0.45], [x + 1.55, N.tower.d - 0.45], [x + 1.55, 1]], 0.9, -9, 3.2, { ruin: { seed: 709 + k * 4, bite: 2.4, floor: 0.9 }, name: 'north tower' });
    out.push(w, ...strewn(x, N.tower.d + 1.5, -0.6, 6, 2.5, 733 + k));
  });
  // (each tower is come into over the footings, which are broken down before it)
  for (const x of N.towers) (out[0] as Wall).gaps!.push([x - 0.8, x + 0.8, 0.2]);
  out.push(...strewn(79, 1.5, 0, 9, 4, 751), ...strewn(31.5, -1, 0, 6, 3, 757));
  return out;
}

/** what is left of the wall on the banks: a short length, a longer one with a return, and the foot of a tower */
function stub(which: 'stubA' | 'stubB' | 'stump'): Part[] {
  if (which === 'stubA') return [wall([[-3.5, 0], [3.5, 0]], 2, -5, 2.2, { ruin: { seed: 801, bite: 2, floor: 0.3, ends: [2, 2.5] }, name: 'wall stub' }), ...strewn(1, 2, 0, 6, 3, 811)];
  if (which === 'stubB') return [wall([[-6.5, 0], [4, 0], [5.5, -3.5]], 2, -5, 2.6, { ruin: { seed: 821, bite: 2.3, floor: 0.3, ends: [3, 1.5] }, gaps: [[4.5, 6.5, 0.4]], name: 'wall stub' }), ...strewn(-1, 2.2, 0, 8, 4, 823)];
  const w = wall(rect(-2.4, -2.4, 2.4, 2.4), 1.4, -6, 2.4, { closed: true, ruin: { seed: 827, bite: 2, floor: 0.5 }, name: 'tower stump' });
  opening(w, 0, -2.4, 1.1, -7, 99);
  return [w, ...strewn(0, 4, 0, 7, 3, 829)];
}

const made = new Map<Piece, Part[]>();

/** Every part of a piece, in the piece's own measure. (Worked out once: it is the same every time.) */
export function ruinParts(piece: Piece): Part[] {
  let p = made.get(piece);
  if (!p) made.set(piece, (p = piece === 'alcazar' ? alcazar() : piece === 'curtain' ? curtain() : piece === 'gate' ? gate() : piece === 'honeycomb' ? honeycomb() : piece === 'spur' ? spur() : piece === 'north' ? north() : piece === 'keep' ? keepParts() : stub(piece)));
  return p;
}
