// the ground each piece is built for and its floors, and the town as it stood: where each piece was, and the land round them
// (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import type { Place } from '../bunker';
import { KEEP_FOOT } from '../ruins-keep';
import { hash, inside, outside, rect, rough, ruinAt, smooth, through, toSegment, type Piece, type V2 } from './shapes';
import { ALCAZAR, CURTAIN_GROUND, GATE, HONEYCOMB, NORTH, SPUR_GROUND, ruinParts } from './pieces';

// ------------------------------------------------------------------ the ground each piece is built for

/**
 * What a piece asks of the ground: 2, it MUST be no higher than this (a floor of the piece lies over it); 1, the
 * piece is built for this, give or take a hand (a doorway opens at it, a stair lands on it); 0, the piece does not
 * mind, and this is only what was assumed (its footings go four metres under it).
 */
export type Hold = 0 | 1 | 2;

/** what the ground is at a spot, for whoever paints it: the town's trodden top; a court of the palace; ground dug away under a floor (never seen); a bank's or a ditch's side; a moat's floor; a shelf under a wall; the open plain; a worn way; the river's flats; its dry bed */
export type GroundKind = 'top' | 'court' | 'dug' | 'scarp' | 'moat' | 'berm' | 'plain' | 'path' | 'flats' | 'river';

export interface Ground { y: number; hold: Hold; kind: GroundKind }

/** the outline a piece is the middle of: how far its ground is its own */
const FOOT: Record<Piece, V2[]> = {
  alcazar: [[-3, -6], [22, -26], [41, -7], [78, 22], [80, 40], [-3, 58]],
  curtain: [[-3, -4], [93, -11], [93, 2], [67, 7], [43, 15], [31, 15], [12, 7], [-3, 3]],
  keep: KEEP_FOOT,
  gate: [[-22, -9], [16, -9], [16, 11], [10, 25], [2, 25], [-22, 11]],
  honeycomb: rect(-1, -1, HONEYCOMB.w + 1, HONEYCOMB.d + 1),
  spur: [[-1, -3], [70, -3], [70, -4], [79, -4], [79, 4], [70, 4], [70, 6], [24, 6], [-1, 3]],
  north: rect(-1, -2, NORTH.len + 1, 6),
  stubA: rect(-4, -1.5, 4, 1.5),
  stubB: rect(-7, -4, 6, 1.5),
  stump: rect(-3.4, -3.4, 3.4, 3.4),
};

export const ruinFoot = (piece: Piece): V2[] => FOOT[piece];

/**
 * The palace's outer walls, each with the height of the ground at its foot outside, how low that ground has got
 * by so many metres out, and what it is: the front stands on the level of its own gate; the ward's west wall in a
 * ditch that climbs to that level; the rest over the moat and the river's flats. The last is no outer wall: it is
 * the foot of the wall between the middle court and the lower ward, which the ground inside is as low as.
 */
const ALCAZAR_SIDES: [V2, V2, number, number, number, 'top' | 'ditch' | 'moat' | 'ward'][] = [
  [[0, -4.5], [0, 56.5], 0, 0, 1, 'top'],
  [[2.5, -4.5], ALCAZAR.N1, ALCAZAR.lower + 1, 0, 20, 'ditch'],
  [ALCAZAR.N1, ALCAZAR.N2, ALCAZAR.lower - 0.5, -14, 13, 'moat'],
  [ALCAZAR.N2, ALCAZAR.D, ALCAZAR.middle - 1, -12.5, 17, 'moat'],
  [ALCAZAR.D, ALCAZAR.C, ALCAZAR.middle - 1.3, -9.5, 10, 'moat'],
  [ALCAZAR.C, [50, 40.87], ALCAZAR.middle - 1.3, -8, 7, 'moat'],
  [[44, 42.15], [-1.5, 51.8], ALCAZAR.upper - 1, -8, 13, 'moat'],
  [[7.5, 2.2], [47.4, 2.2], ALCAZAR.lower, 0, 1, 'ward'],
];

const ALCAZAR_WALLS: V2[] = [[0, -4.5], [2.5, -4.5], ALCAZAR.N1, ALCAZAR.N2, ALCAZAR.D, ALCAZAR.C, [0, 51.5]];

const LOWER_WARD: V2[] = [[2.5, -4.5], ALCAZAR.N1, ALCAZAR.N2, [47.4, 2.2], [7.5, 2.2], [7.5, -4.5]];

/**
 * Where the ground under the palace's floors is dug right out. Its edge is three metres inside the outer face of
 * every wall: the ground of the map is a net of two metres, and a cut made nearer a wall than that shows as a
 * trench along the outside of it. Between this edge and the walls the ground is at the height of the ground
 * outside, which every floor over that strip is higher than.
 */
const UNDER_FLOORS: V2[] = [[3, 5.2], [47.8, 5.2], [71.5, 26.3], [69.1, 32.8], [68.5, 34.9], [3, 48.8]];

/** how far a cut in the ground is kept from the face that hides it: the longest way between two points of the map's net, and a little */
export const CUT_IN = 3;

/** The ground a piece is built for at a spot of its own measure, as a height over the town's top, and how much the piece minds. */
export function ruinGround(piece: Piece, x: number, z: number): Ground {
  if (piece === 'alcazar') {
    if (inside(x, z, LOWER_WARD)) return { y: ALCAZAR.lower, hold: 1, kind: 'court' };
    if (inside(x, z, UNDER_FLOORS)) return { y: ALCAZAR.dug, hold: 2, kind: 'dug' };
    // everywhere else each wall says how high the ground is at its foot, and the nearest says most. Outside the
    // walls it falls away from that as the wall's side of the place does; inside them it stays at it.
    const within = inside(x, z, ALCAZAR_WALLS);
    let sum = 0, weight = 0, near = Infinity;
    for (const [a, b, foot, far, run, how] of ALCAZAR_SIDES) {
      if (how === 'ward' && !within) continue;
      const [d, t] = toSegment(x, z, a, b), k = 1 / (d + 0.5) ** 4;
      // (the ditch is shallow where it begins, under the keep, and at its full depth a dozen metres on)
      const at = how === 'ditch' ? -3 + (foot + 3) * smooth(0, 0.45, t) : foot;
      const y = within || how === 'top' ? at : how === 'ditch' ? at * (1 - smooth(3, run, d)) : far + (foot - far) * (1 - smooth(0.5, run, d));
      sum += y * k;
      weight += k;
      near = Math.min(near, d);
    }
    const y = sum / weight;
    return { y, hold: within ? 2 : near < 6 ? 1 : 0, kind: within ? 'dug' : y > -0.5 ? 'top' : 'scarp' };
  }
  if (piece === 'curtain') {
    const y = through(CURTAIN_GROUND, z);
    return { y, hold: z < 14 && x > -6 && x < 98 ? 1 : 0, kind: z < 1 ? 'top' : z < 7 ? 'scarp' : z < 13.5 ? 'berm' : z < 24 ? 'scarp' : z < 46 ? 'moat' : 'plain' };
  }
  if (piece === 'gate') {
    const G = GATE, O = G.out;
    // (dug out under the sunk passage and on under the platforms that overlook it, as far as hides the cut: see CUT_IN)
    const sunk = (x > -15 - CUT_IN + 0.2 && x < 10 + CUT_IN - 0.9 && z > 3 - CUT_IN + 0.2 && z < 9) || (x > -15 - CUT_IN + 0.2 && x < -11 + CUT_IN - 0.2 && z > G.sill && z <= 3);
    if (sunk) return { y: -12.5, hold: 2, kind: 'dug' };
    const y = through([[-5, 0], [12, -11.2], [21, -11.2], [G.causeway.z1, -8]], z);
    return { y, hold: x > O.x0 - 4 && x < O.x1 + 4 && z < 14 ? 1 : 0, kind: z < -5 ? 'top' : z < 12 ? 'scarp' : z < 21 ? 'moat' : z < G.causeway.z1 ? 'scarp' : 'plain' };
  }
  if (piece === 'spur') {
    const y = through(SPUR_GROUND, x);
    return { y, hold: Math.abs(z) < 9 ? 1 : 0, kind: x < 1 ? 'top' : x < 19.5 ? 'scarp' : 'flats' };
  }
  if (piece === 'north') {
    // (no moat on this side: a bank down to a shelf, the shelf, and a second bank down to the river's flats)
    const y = through([[2.5, 0], [11, -4.4], [33, -5.4], [45, -8.7]], z);
    return { y, hold: z < 7 ? 1 : 0, kind: z < 2.5 ? 'top' : z < 11 ? 'scarp' : z < 33 ? 'berm' : z < 45 ? 'scarp' : 'flats' };
  }
  if (piece === 'keep') {
    // (the land under it, as it is, from the keep's own level: it is set as high as the land reaches, so this is never above its floors)
    const k = keepStood();
    return { y: land(k.x + x, k.z + z).y - k.y, hold: 0, kind: 'top' };
  }
  return { y: 0, hold: piece === 'honeycomb' ? 1 : 0, kind: 'top' };
}

/**
 * What lies at the foot of a wall at a spot beside it: the highest floor of the piece there that is under a
 * height, or the ground the piece is built for (null: neither, the ground is dug away there under a floor).
 */
/** the highest floor of a piece over a spot, of those no higher than `under` */
export function ruinFloor(piece: Piece, x: number, z: number, under: number): number | null {
  let best: number | null = null;
  for (const p of ruinParts(piece)) {
    if (p.t !== 'floor' || p.hidden || p.under || p.y > under) continue;
    if (inside(x, z, p.pts) && !(p.holes ?? []).some((h) => inside(x, z, h)) && (best === null || p.y > best)) best = p.y;
  }
  return best;
}

export function ruinBase(piece: Piece, x: number, z: number, under: number): number | null {
  const best = ruinFloor(piece, x, z, under);
  if (best !== null) return best;
  const g = ruinGround(piece, x, z);
  return g.kind === 'dug' ? null : g.y;
}

// ------------------------------------------------------------------ the town as it stood: where each piece was

/** the edge of the town's top, as it was measured: clockwise from the west tip (x east, z south, from the survey's own beginning) */
export const OUTLINE: V2[] = [[-195, 56], [-180, 32], [-151, -1], [-121, -34], [-91, -68], [-68, -88], [-31, -89], [8, -89], [47, -85], [71, -78], [93, -64], [113, -52], [158, -37], [161, -28], [137, -10], [104, 11], [81, 29], [59, 48], [30, 66], [-1, 86], [-13, 93], [-34, 104], [-79, 108], [-121, 105], [-191, 80]];

/** the levels of the land round it, over the town's top: the plain to the west and south, a moat's floor, the river's flats to the north, and how far under them its dry bed lies */
export const LAND = { plain: -8, moat: -11, flats: -17.3, bed: 1.7 };

/** the paths on the top: from the palace's arch west to a fork, one arm to the north corner, one to the south gate */
export const PATHS: V2[][] = [[[78, -11], [20, -8], [-40, -5]], [[-40, -5], [-56, -50], [-69, -84]], [[-40, -5], [-34, 50], [-28, 90]]];

/** the track that comes to the gate over the fields, from the foot of its causeway */
export const TRACK: V2[] = [[-9, 127], [-16, 150], [-44, 196], [-96, 250]];

/** the middle of the river's dry bed, north of the town: it passes the end of the spur, which was built out to reach it */
export const RIVER: V2[] = [[-300, -150], [-170, -174], [-80, -182], [-20, -152], [40, -131], [100, -125], [170, -111], [270, -92]];

/**
 * The land round the edge of the top, side by side: for each side of the outline (in its order), what a line
 * run straight out from the middle of it does. [how high the rampart's bank stands over the edge; how far out the
 * foot of the scarp is; the level there; how wide that floor is; how far on the far side climbs or falls; the
 * level it comes to; the level twenty metres beyond; and sixty beyond that.] Measured at intake from the survey
 * of the real town (a line every thirty metres or so round it) and rounded to rules: on the west and the south a
 * ditch with a far bank; on the south-west and south-east a broad flat floor that rises slowly to the fields; on
 * the north no moat at all, but a shelf and then the river's flats; and the scarp never asked steeper than a net
 * of two metres can carry without a stretched face (about thirty-four degrees).
 */
const RIM: number[][] = [
  [1.2, 15, -9.1, 11, 6, -7.2, -7.4, -8], [1.7, 15, -9, 9, 6, -7.4, -7.6, -9.3], [1.7, 16, -9.9, 10, 6, -8, -8.3, -9.6], [1.4, 17, -12.5, 10, 8, -8.6, -8.9, -10.2], [1, 16, -15.1, 10, 9, -10.6, -10.9, -15.1],
  [0, 17, -16.9, 30, 6, -17.2, -17.3, -17.3], [0, 16, -17.3, 30, 6, -17.3, -17.3, -17.3], [0, 9, -13.4, 18, 9, -17.6, -17.6, -17.3], [0, 8, -14.2, 24, 8, -17.5, -17.4, -17.3], [0, 9, -13.6, 14, 8, -16.8, -17, -17.3],
  [0, 13, -15, 26, 6, -15.4, -16, -17.3], [0, 14, -14.8, 26, 6, -15, -15.8, -17], [0, 13, -14, 24, 6, -13.8, -13.7, -15], [0, 13, -12.1, 7, 6, -9.2, -9.5, -10], [0, 15, -10.3, 22, 14, -8.6, -8.5, -8.8],
  [0, 15, -10.3, 22, 14, -8.7, -8.6, -8.9], [0.4, 16, -10.4, 22, 14, -8.8, -8.8, -9], [0.5, 16, -10.5, 22, 14, -8.8, -8.8, -9], [0.5, 17, -11, 10, 6, -8.9, -9, -9.3], [0.8, 17, -11.2, 9, 8, -8, -8.1, -8.5],
  [0.6, 17, -10.9, 9, 7, -7.9, -8.1, -8.5], [1.2, 17, -11.3, 16, 10, -9.1, -9.4, -9.6], [1.4, 17, -10.8, 26, 12, -9.6, -9.8, -10], [1.5, 17, -10.9, 28, 12, -9.5, -9.6, -10.3], [1.8, 16, -9.5, 14, 8, -6.9, -6.7, -7.5],
];

/** the steepest the land is asked to be where it is seen, rise over run */
export const GENTLE = 0.67;

/**
 * Where a piece stood in the real town, in the town's measure, and how high its own level is over the town's
 * (the palace stands on the low ground at the point, three metres under the top; the houses on the fall toward
 * it; the north wall and the spur where the top has tilted down to the river; a remnant of the bank's wall on
 * the bank's crest).
 */
export interface Stood { piece: Piece; x: number; z: number; yaw: number; y: number }

/** Where each piece stood in the real town. */
let laid: Stood[] | null = null;

export function ruinsLayout(): Stood[] {
  if (laid) return laid;
  const out: Stood[] = [
    { piece: 'alcazar', x: 80, z: -31, yaw: Math.atan2(0.408, 0.913), y: -3 },
    { piece: 'curtain', x: 20, z: 72, yaw: Math.atan2(0.483, 0.876), y: 0 },
    { piece: 'gate', x: -15, z: 100, yaw: 0, y: 0 },
    { piece: 'honeycomb', x: 48.2, z: 15.4, yaw: Math.atan2(0.483, 0.876), y: -2.2 },
    { piece: 'spur', x: -70, z: -90, yaw: Math.atan2(75, 7), y: -5.6 },
    { piece: 'north', x: 62, z: -82, yaw: Math.PI - 0.0461, y: -8.6 },
  ];
  // what is left of the wall along the west and south banks: a remnant on each long side of the outline, set back from its edge
  const kinds: Piece[] = ['stubB', 'stubA', 'stump', 'stubA', 'stubB', 'stubA'];
  // (Each four metres in from the edge, but on the stretch of the south bank where the ground falls into a hollow
  // twelve metres deep that runs thirty-five metres in: its tower stump stood over it in the air (2026-10-24: "there is a
  // floating map piece on the south end of the ruins"). That one stands thirty-six metres in, where the ground is as
  // meant. Where along the edge, and how far in.)
  const SET: Record<number, [number, number]> = { 2: [0.3, 36] };
  [0, 1, 2, 3, 4, 21, 22, 23, 24].forEach((e, k) => {
    const a = OUTLINE[e], b = OUTLINE[(e + 1) % OUTLINE.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d: V2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const [t, inset] = SET[e] ?? [0.3 + 0.4 * hash(e, 1, 9), 4];
    // (the outline runs clockwise, so its inside is on the right of somebody walking it)
    const x = a[0] + (b[0] - a[0]) * t - d[1] * inset, z = a[1] + (b[1] - a[1]) * t + d[0] * inset;
    out.push({ piece: kinds[k % kinds.length], x, z, yaw: Math.atan2(-d[1], d[0]), y: Math.round(land(x, z).y * 10) / 10 - 0.2 });
  });
  // (and the keep in the flat middle, built since: last, as its places for things are laid last)
  out.push(keepStood());
  return (laid = out);
}

/**
 * Where the keep stands (src/sim/ruins-keep.ts): in the flat middle of the town's top, where the land falls 0.2 m end
 * to end and every piece is fifty metres off, square to the town; as high as the land under it reaches (to a tenth).
 */
let keepAt: Stood | null = null;

function keepStood(): Stood {
  if (keepAt) return keepAt;
  const x = -65, z = 40;
  let top = -Infinity;
  for (let dx = -24; dx <= 23; dx += 1) for (let dz = -21; dz <= 18; dz += 1) if (inside(dx, dz, KEEP_FOOT)) top = Math.max(top, land(x + dx, z + dz).y);
  return (keepAt = { piece: 'keep', x, z, yaw: 0, y: Math.ceil(top * 10) / 10 });
}

/** Where each piece stands in the world, for a town set down at a place as it really stood. */
export function ruinsPlan(site: Place): { piece: Piece; place: Place }[] {
  return ruinsLayout().map(({ piece, x, z, yaw, y }) => {
    const [wx, wy, wz] = ruinAt(site, x, z, y);
    return { piece, place: { x: wx, y: wy, z: wz, rot: site.rot + yaw } };
  });
}

/** how far a spot is from a line of points */
function toLine(x: number, z: number, pts: V2[]): number {
  let d = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, toSegment(x, z, pts[i], pts[i + 1])[0]);
  return d;
}

/** the town's top at a spot: a low dome, tilting down to the river in its north third, and falling east to the palace's gate */
function topLevel(x: number, z: number, d: number): number {
  const dome = 1.2 * smooth(0, 60, -d), north = -0.07 * Math.max(0, -z - 22) ** 1.15 * (1 + 0.25 * smooth(-60, 60, x)), east = -4.3 * smooth(40, 75, x) * (1 - 0.75 * smooth(5, 35, z));
  return dome + north + east;
}

const rimMade: { start: number[]; len: number[]; total: number } = { start: [], len: [], total: 0 };

/**
 * The land without the pieces: the top, the bank inside its edge, and outside it whatever that side of the town
 * has (see RIM), with the river's bed across the flats, a slow roll in the open ground, and the worn ways.
 */
function land(x: number, z: number): Ground {
  const O = OUTLINE, n = O.length;
  if (!rimMade.total) for (let e = 0; e < n; e++) {
    rimMade.start.push(rimMade.total);
    rimMade.len.push(Math.hypot(O[(e + 1) % n][0] - O[e][0], O[(e + 1) % n][1] - O[e][1]));
    rimMade.total += rimMade.len[e];
  }
  // the nearest point of the edge, and how far round the edge it is
  let near = Infinity, arc = 0, px = 0, pz = 0;
  for (let e = 0; e < n; e++) {
    const a = O[e], b = O[(e + 1) % n], [dist, t] = toSegment(x, z, a, b);
    if (dist < near) {
      near = dist;
      arc = rimMade.start[e] + t * rimMade.len[e];
      px = a[0] + (b[0] - a[0]) * t;
      pz = a[1] + (b[1] - a[1]) * t;
    }
  }
  const d = inside(x, z, O) ? -near : near;
  // that side's measures: between the middle of the side the point is nearest and the middle of the next (or the last)
  let e = 0;
  while (e + 1 < n && rimMade.start[e + 1] <= arc) e++;
  const half = arc - rimMade.start[e] < rimMade.len[e] / 2, e0 = half ? (e + n - 1) % n : e, e1 = half ? e : (e + 1) % n;
  const m0 = rimMade.start[e0] + rimMade.len[e0] / 2, m1 = rimMade.start[e1] + rimMade.len[e1] / 2;
  const span = (m1 - m0 + rimMade.total) % rimMade.total || 1, t = smooth(0, 1, ((arc - m0 + rimMade.total) % rimMade.total) / span);
  const R = RIM[e0].map((v, k) => v + (RIM[e1][k] - v) * t), [crest, , floor, wide, , lip, far, deep] = R;
  if (d <= 0) {
    // inside: the top, the bank near its edge, a slow unevenness away from the edge, and the paths worn into it
    const worn = Math.min(...PATHS.map((p) => toLine(x, z, p)));
    const y = topLevel(x, z, d) + crest * smooth(-9, -4.5, d) * (1 - 0.4 * smooth(-2.5, 0, d)) + (rough(x * 0.05, z * 0.05, 19) - 0.5) * 0.4 * smooth(10, 28, -d) - 0.14 * (1 - smooth(1.2, 2.6, worn));
    return { y, hold: 0, kind: worn < 2 ? 'path' : 'top' };
  }
  // outside: down the scarp to that side's floor, across it, up or down the far side, and on
  const edge = topLevel(px, pz, 0) + crest * 0.6, run = Math.max(R[1], (edge - floor) / GENTLE), on = Math.max(R[4], Math.abs(lip - floor) / (GENTLE * 0.9));
  const a1 = run + wide, a2 = a1 + on, bank = lip > floor + 1.5 ? 0.35 : 0;
  let y = through([[0, edge], [run, floor], [a1, floor], [a2, lip + bank], [a2 + 7, lip], [a2 + 20, far], [a2 + 80, deep]], d);
  let kind: GroundKind = d < run ? 'scarp' : d < a1 ? (floor < -15.5 ? 'flats' : 'moat') : d < a2 ? (lip < -15.5 ? 'flats' : 'scarp') : far < -15.5 ? 'flats' : 'plain';
  // (the road that follows the far lip of the ditch, and the track to the gate)
  if ((bank && Math.abs(d - a2 - 3.5) < 2.2) || toLine(x, z, TRACK) < 2.2) kind = 'path';
  // the open ground rolls a little: nothing in a desert is laid with a level
  y += (rough(x * 0.033, z * 0.033, 17) - 0.5) * 0.9 * smooth(a2 + 6, a2 + 40, d);
  // the river's dry bed, across the flats
  if (y < -14.5) {
    const r = toLine(x, z, RIVER), in_ = (1 - smooth(9, 19, r)) * smooth(-14.5, -16.5, y);
    y -= LAND.bed * in_;
    if (r < 12 && in_ > 0.5) kind = 'river';
  }
  return { y, hold: 0, kind };
}

/**
 * The ground of the whole town as it stood, in the town's measure: the land (see `land`) with each piece's own
 * ground where a piece stands. It is what the town is stood on to be looked at by itself, and it is the brief for
 * whoever shapes the real ground: the heights to give the map's net, how much each spot matters, and what kind of
 * ground it is. Nowhere that is seen is it steeper than GENTLE; what is steeper than that in the real place (the
 * foot of a wall, a fall of stone) is built, not asked of the ground.
 */
export function ruinsGround(x: number, z: number): Ground {
  const base = land(x, z);
  let { y, kind } = base;
  let hold: Hold = 0, most = 0, sum = 0, weight = 0;
  for (const st of ruinsLayout()) {
    const c = Math.cos(st.yaw), s = Math.sin(st.yaw), dx = x - st.x, dz = z - st.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
    // (the wall to the river runs down the bank at a slant: eased from its very foot, the bank stood over one of its
    // faces and buried its stepped top, "lots of visual glitches", 2026-10-23. Its own ground is held for a few paces
    // either side of it, a shelf it runs down, and eased out past that.)
    const off = outside(lx, lz, FOOT[st.piece]), [held, ease] = st.piece === 'spur' ? [5, 18] : [0, 14];
    if (off > ease) continue;
    // (the remnants of the bank's wall and the keep stand on the land as it is: none of the ground is theirs)
    const g = ruinGround(st.piece, lx, lz), w = g.hold === 2 ? 1e6 : (1 - smooth(held, ease, off)) * (st.piece.startsWith('stu') || st.piece === 'keep' ? 0 : 1);
    if (w <= 0) continue;
    sum += (g.y + st.y) * w;
    weight += w;
    if (w > most) {
      most = Math.min(1, w);
      if (most > 0.5 && !(base.kind === 'path' && g.kind === 'top')) kind = g.kind;
      hold = g.hold;
    }
  }
  if (weight > 0) y += (sum / weight - y) * most;
  return { y, hold, kind };
}
