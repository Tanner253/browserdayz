// KAMENKA'S GROUND (2026-12-28): the town laid out as a mountain town is. The owner, of the old one: "lot of building reuse
// here would be nice to work in some new building layouts here and make the city more dynamic fun and higher quality".
//
// Its measure is the street's own: `u` metres east of the town's middle, `v` metres down the street away from the valley
// (the generator's "right" and "forward"). Heights are over the town's old level floor.
//
// Two streets on two levels. The LOWER is the road through the town, bent now, on the old floor, with the hospital's
// gate on it. The UPPER leaves it at the north end, climbs in cobbles round to the square five and a half metres up,
// and comes down again at the south end. Between the two the houses of the upper street stand with their feet in the
// yards of the lower: their backs are two storeys taller than their fronts.

export type P2 = [number, number];
/** a point of a street and how high it is there */
export type P3 = [number, number, number];

/** the town's frame in the world: the same middle and street as TOWN in src/world/worldgen/places.ts */
export const KAM = { x: 625, z: 365, rot: Math.atan2(0.349, 0.937) };
const C = Math.cos(KAM.rot), S = Math.sin(KAM.rot);
export const kamToWorld = (u: number, v: number): P2 => [KAM.x + u * C + v * S, KAM.z - u * S + v * C];
export const kamToTown = (x: number, z: number): P2 => [(x - KAM.x) * C - (z - KAM.z) * S, (x - KAM.x) * S + (z - KAM.z) * C];

/** a line through the points, a point every metre and a half (Catmull and Rom's, as the roads are) */
export function fineLine(p: P3[], step = 1.5): P3[] {
  const out: P3[] = [], at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)) as P3);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

/** the road's asphalt, half as wide, and how far out its houses stand */
export const LOWER_HALF = 3.25;
/** the cobbles, half as wide, and the pavement beside them: a house's front stands at the end of it */
export const UPPER_HALF = 2.8, UPPER_WALK = 1.4;
/** (both of its ends where the old street's were: the pass on the one, the loop's road on the other) */
export const LOWER = fineLine([[0, -80, 0], [0.8, -66, 0], [4, -48, 0], [5, -30, 0], [2.6, -12, 0], [0, -0.7, 0], [-3.4, 16, 0], [-5.9, 34, 0], [-4.8, 52, 0], [-1.6, 70, 0], [0, 81, 0], [0, 92, 0]]);
/** how high the square is over the road */
export const SQUARE_Y = 5.6;
export const UPPER = fineLine([[-0.5, -67, 0], [-8, -62.5, 0.3], [-18, -54, 1.5], [-26, -42, 3.1], [-31.6, -29, 4.7], [-34, -17, SQUARE_Y], [-34, -8, SQUARE_Y], [-34, 6, SQUARE_Y], [-34, 20, SQUARE_Y], [-33.6, 29, 5.35], [-31.4, 41, 4.1], [-27, 53, 2.6], [-19, 64, 1.1], [-8.5, 72, 0.2], [-1.8, 76, 0]]);

export interface Near { /** how far off, over nought on the east of a line that runs south */ d: number; h: number; k: number }
export function nearest(line: P3[], u: number, v: number): Near {
  let best = 1e9, out: Near = { d: 1e9, h: 0, k: 0 };
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b, ha] = line[i], du = line[i + 1][0] - a, dv = line[i + 1][1] - b, t = Math.max(0, Math.min(1, ((u - a) * du + (v - b) * dv) / (du * du + dv * dv || 1)));
    const ou = u - a - du * t, ov = v - b - dv * t, d = Math.hypot(ou, ov);
    if (d < best) best = d, (out = { d: ou * dv - ov * du >= 0 ? d : -d, h: ha + (line[i + 1][2] - ha) * t, k: i + t });
  }
  return out;
}
export const onLower = (u: number, v: number) => nearest(LOWER, u, v);
export const onUpper = (u: number, v: number) => nearest(UPPER, u, v);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the greater of two, rounded over where they meet */
const over = (a: number, b: number, k: number) => { if (k < 0.01) return Math.max(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

/** the church's terrace over the square: u0, u1, v0, v1 and how high; its front is a wall with a stair up it */
export const TERRACE = { u0: -86, u1: -63.4, v0: -10, v1: 10, y: 8.3 };
/** the stretch of the upper street whose houses stand in the yards below, from and to */
export const SCARP = { from: -15.6, to: 28.6 };
/** the ground falls from the street to the yards between so far and so far from the street's middle, under the houses' fronts */
const FALL = [4.3, 5.1] as const;

/** what is shaped: nothing of the hospital's grounds, nothing past the ends of the streets */
export function shaped(u: number, v: number): number {
  const east = v > -37 && v < 33 ? 1 - step(20, 24, u) : 1 - step(30, 44, u);
  return east * step(-88, -78, v) * (1 - step(78, 88, v)) * step(-112, -98, u);
}

/** How high the ground is at a spot of the town, `was` what it was (both over the old floor). */
export function kamGround(u: number, v: number, was: number): number {
  const up = onUpper(u, v), low = onLower(u, v), along = Math.abs(low.d);
  // (beside the road the ground is the road's: beyond a yard's width from it, what it was)
  const flat = was * step(6, 15, along);
  let y: number;
  if (up.d <= 0) {
    // west of it: level with the street, a little up toward the hill, to where the hill is higher
    const far = Math.max(0, -up.d - 3.6);
    y = over(flat, up.h * (1 + 0.002 * far), Math.min(1.6, up.h * 0.5));
    if (up.h < 0.05) y = flat;
    y = lerp(y, up.h, 1 - step(3.4, 6.5, -up.d));
    // the church's terrace, cut into the hill behind it and built up before
    // (its front a wall between the two ends of the masonry, and past those a bank down to the square's level)
    const T = TERRACE, off = Math.max(T.u0 - u, T.v0 - v, v - T.v1, 0), front = Math.abs(v) < T.v1 + 2 ? 1 : step(0, 9, T.u1 - u);
    // (the fall from it to the square is under that masonry: the ground's own net is two metres wide)
    if (off < 10 && u < T.u1 - 1.5) y = lerp(y, T.y, (1 - step(1.2, 10, off)) * front);
  } else {
    // (behind the first three houses of the road the ground is level for a yard's width before the bank begins: it rose from their back walls, and a door there opened on it at the height of one's knee)
    const yard = low.d < 0 ? step(-53, -47, v) * (1 - step(-26, -19.8, v)) : 0, down = Math.max(0, along - lerp(5.2, 16.4, yard)), t = Math.max(0, up.d - 3.6) / (Math.max(0, up.d - 3.6) + down + 1e-6), bank = up.h * (1 - step(0, 1, t));
    const sheer = up.h * (1 - Math.max(0, Math.min(1, (up.d - FALL[0]) / (FALL[1] - FALL[0]))));
    // (from the bank to the drop under the masonry of the two lookouts: beside them it lay in heaps against the stone)
    y = lerp(bank, sheer, step(-19.8, -17, v) * (1 - step(29.4, 31.6, v))) + (low.d < 0 ? 0 : flat);
  }
  return y;
}

/** how high the upper street's paving is at a spot on or by it */
export const upperY = (u: number, v: number) => onUpper(u, v).h;

/**
 * What stands of masonry between the levels, each a solid block: its foot's line from a to b (its outer face on the right of
 * the way it runs), how deep it is behind that, its top and its foot. All in the town's measure.
 */
export interface Mass { name: string; u0: number; u1: number; v0: number; v1: number; top: number; foot: number; /** a wall by its edge: which sides, and where it is left open */ parapet?: { side: 'e' | 'n' | 's'; open?: [number, number] }[] }
/** the alley down from the square's street between the houses: its middle, and half as wide */
export const ALLEY = { v: 7.2, half: 1.65, from: -28.6, to: -18.9 };
export const MASSES: Mass[] = [
  // the head of the alley's stair, a landing between the houses
  { name: 'landing', u0: -31.2, u1: ALLEY.from, v0: ALLEY.v - ALLEY.half, v1: ALLEY.v + ALLEY.half, top: SQUARE_Y + 0.03, foot: -0.6 },
  // the front of the church's terrace, either side of its stair
  // the pavement of the houses that have their feet in the yards, over the bank under their fronts
  { name: 'walk', u0: -31.2, u1: -29.7, v0: -15.7, v1: ALLEY.v - ALLEY.half, top: SQUARE_Y + 0.12, foot: 2 },
  { name: 'walk', u0: -31.2, u1: -29.7, v0: ALLEY.v + ALLEY.half, v1: 28.65, top: SQUARE_Y + 0.12, foot: 2 },
  // and a place to look out from at each end of them, where the wall between the levels stands bare
  { name: 'north lookout', u0: -31.2, u1: -25.4, v0: -20.6, v1: -15.65, top: SQUARE_Y + 0.12, foot: -0.8, parapet: [{ side: 'e' }, { side: 'n' }] },
  { name: 'south lookout', u0: -30.6, u1: -25.4, v0: 28.65, v1: 32.2, top: 5.42, foot: -0.8, parapet: [{ side: 'e' }, { side: 's' }] },
  { name: 'terrace', u0: -66.6, u1: -62.6, v0: TERRACE.v0 - 3.4, v1: TERRACE.v1 + 3.4, top: TERRACE.y + 0.05, foot: SQUARE_Y - 0.8, parapet: [{ side: 'e', open: [-3.4, 3.4] }, { side: 'n' }, { side: 's' }] },
];
/** the flights of stone: from the foot to the head along u, across v0..v1 */
export interface Steps { u0: number; y0: number; u1: number; y1: number; v0: number; v1: number; rails: boolean }
export const STEPS: Steps[] = [
  { u0: ALLEY.to, y0: 0, u1: ALLEY.from, y1: SQUARE_Y + 0.03, v0: ALLEY.v - ALLEY.half + 0.02, v1: ALLEY.v + ALLEY.half - 0.02, rails: true },
  { u0: -57.6, y0: SQUARE_Y, u1: -62.6, y1: TERRACE.y + 0.05, v0: -3.4, v1: 3.4, rails: true },
];

/** what is paved that is no street, each with its stuff: the square, the yards behind the houses, the forecourts */
export const PAVED: { name: string; poly: P2[]; skin: 'setts' | 'cobbles' | 'flags' | 'asphalt'; y?: number }[] = [
  { name: 'square', skin: 'setts', poly: [[-36.6, -15], [-36.6, 16], [-59.5, 16], [-59.5, -15]] },
  { name: 'church', skin: 'flags', poly: [[-63, -8.5], [-63, 8.5], [-72, 8.5], [-72, -8.5]] },
  { name: 'yard', skin: 'cobbles', poly: [[-20.7, -15], [-13.2, -15.5], [-17.8, 6], [-19.6, 27], [-20.7, 28]] },
];
