// The ground PRIOZERNY stands on, and its streets (2026-12-28). The owner, on the empty shore: "we cold add a city here",
// "and more buildings here"; and of every town: "this grid cell formation can get boring quickly". So nothing here is
// ruled: the land fell in two steps to the lake with a cliff between them, and the city is laid as such cities are, an
// upper town on the shore's shelf, a lower one under the cliff, the hill for its towers, streets that climb round the
// slope to join them, and wooden houses along a lane over the low hills south of the main road.
//
// Pure numbers in the WORLD's own frame, the same for the game and the server: heights are the world's. The land as it
// was is kept wherever nothing is built: a level is eased into it, a street cut into it, a house's plot levelled.

import type { Town } from './towns';

export type P2 = [number, number];
/** a point of a street: where, and how high its asphalt is */
export type P3 = [number, number, number];

/** Its frame is the world's own moved to its middle (no turn). The ground is not levelled as a town's pad is: see `cityGround`. */
export const PRIOZERNY: Town = { name: 'Priozerny', x: -1040, z: -90, pad: [118, 228], rot: 0, asIs: true };
/** the lake's level as the world works it out (src/world/worldgen/west-water.ts lakeLevel): the town's heights are told over it */
export const LAKE = 18.334;

/** what is the city's: its loot step, and where nothing of the wild grows (never the watchtower on the hill to its south-west, nor Ozerki) */
export const CITY_EDGE: P2[] = [
  [-1150, -262], [-1140, -205], [-1144, -148], [-1126, -132], [-1118, -92], [-1112, -50], [-1112, -16], [-1096, 8], [-1072, 40], [-1058, 74], [-1036, 104], [-1020, 134],
  [-966, 134], [-958, 96], [-966, 58], [-1002, 34], [-1024, 4], [-1026, -66], [-1000, -74], [-930, -72], [-922, -120], [-918, -200], [-912, -262], [-940, -276], [-1000, -272], [-1030, -300], [-1050, -306], [-1122, -306],
];

/** ground laid to a plane inside a line: `y` at `at`, rising so much to the metre east and south; eased into the land over `ease` metres round it */
export interface Level { poly: P2[]; at: P2; y: number; east?: number; south?: number; ease: number }
export const LEVELS: Level[] = [
  // the lower town, under the cliff: falling a little to the main road
  { poly: [[-1040, -138], [-1036, -186], [-1026, -208], [-1014, -226], [-1002, -246], [-990, -262], [-938, -264], [-926, -246], [-930, -180], [-930, -140]], at: [-1000, -190], y: 10.4, south: -0.012, ease: 7 },
  { poly: [[-1040, -126], [-1036, -88], [-1010, -88], [-950, -86], [-934, -112], [-934, -140], [-1000, -138]], at: [-1000, -88], y: 6.0, south: -0.062, ease: 8 },
  // the upper town: the shelf along the lake, falling south to where the main road's hill begins
  { poly: [[-1130, -198], [-1129, -152], [-1112, -138], [-1090, -134], [-1056, -138], [-1054, -198]], at: [-1090, -198], y: 20.2, south: -0.036, ease: 5 },
  // the square, and the embankment under it
  { poly: [[-1112, -238], [-1112, -196], [-1054, -196], [-1053, -238]], at: [-1086, -216], y: 20.4, ease: 6 },
  { poly: [[-1146, -250], [-1133, -204], [-1136, -154], [-1122, -146], [-1123, -204], [-1126, -236]], at: [-1130, -200], y: 19.35, ease: 3 },
  // the yards on the low side of the wooden houses' lane, held up out of the hollow behind them
  { poly: [[-1049, -62], [-1032, -62], [-1029, -24], [-1029, 4], [-1046, 4]], at: [-1040, -30], y: 7.5, south: -0.014, ease: 9 },
  // the hill cut to a terrace for the towers
  { poly: [[-1122, -302], [-1122, -269], [-1050, -269], [-1050, -302]], at: [-1086, -270], y: 27.5, ease: 9 },
];

/** A street: its line (smoothed when it is laid), how wide its asphalt is, whether it has pavements and kerbs, and whether its ends join another street (a mouth) or only stop */
export interface Street { name: string; line: P3[]; w: number; walk: boolean; /** gravel, not asphalt */ earth?: boolean; /** no lamps along it */ dark?: boolean }
export const STREETS: Street[] = [
  // up from the main road, round the hill's shoulder to the square
  { name: 'ulitsa Lenina', w: 6, walk: true, line: [[-1093, -80.5, 10.6], [-1096, -92, 11.6], [-1097, -108, 13.6], [-1091, -128, 16.1], [-1084, -148, 18.2], [-1082, -172, 19.3], [-1084, -196, 20.2]] },
  // on past the square, over the embankment, up to the towers
  { name: 'ulitsa Stroiteley', w: 5, walk: true, line: [[-1084, -196, 20.2], [-1097, -197, 20.3], [-1110, -200, 20.6], [-1117, -210, 21.3], [-1119, -228, 23.1], [-1118, -248, 25.2], [-1112, -264, 26.9], [-1098, -271.5, 27.5], [-1074, -273, 27.5], [-1056, -272, 27.5]] },
  // down from the upper town to the lower round the cliff's south end
  { name: 'Podgornaya', w: 5, walk: true, line: [[-1090, -127, 16.0], [-1074, -123.5, 14.9], [-1056, -121, 12.8], [-1038, -119, 10.4], [-1020, -118, 8.6], [-1006, -117, 7.8]] },
  // the lower town's own: north from the main road to the works
  { name: 'Zavodskaya', w: 6, walk: true, line: [[-1003, -77, 3.65], [-1003.7, -82, 4.0], [-1005, -92, 5.3], [-1006, -105, 6.7], [-1006, -117, 7.8], [-1004, -142, 9.5], [-1000, -168, 10.1], [-996, -194, 10.4], [-986, -214, 10.7], [-970, -227, 10.9]] },
  // round by the school and back to the main road
  { name: 'Shkolnaya', w: 5, walk: true, line: [[-1005, -128, 8.6], [-986, -127, 8.6], [-966, -132, 9.1], [-948, -142, 9.8], [-938, -160, 10.1], [-935, -184, 10.4], [-941, -208, 10.6], [-954, -222, 10.8], [-970, -227, 10.9]] },
  { name: 'Shkolny pereulok', w: 4.5, walk: false, line: [[-950, -140.5, 9.7], [-944, -122, 8.9], [-943, -100, 8.4], [-944, -76.5, 8.1]] },
  // south of the main road: the wooden houses' lane over the low hills, and the one off it to the watchtower
  { name: 'Rybatskaya', w: 4.4, walk: false, line: [[-1058, -76, 8.0], [-1057, -60, 9.3], [-1053, -40, 9.5], [-1051, -18, 8.7], [-1048, 6, 8.4], [-1041, 28, 9.4], [-1028, 48, 11.8], [-1010, 64, 15.0], [-997, 80, 17.2], [-990, 102, 16.9], [-980, 122, 15.6]] },
  { name: 'Polevoy pereulok', w: 3.6, walk: false, earth: true, dark: true, line: [[-1052, -28, 9.2], [-1068, -22, 10.6], [-1086, -21, 12.2], [-1100, -10, 12.4], [-1112, 4, 11.8]] },
];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** how far a point is outside a line round (0 inside it) */
export function off(poly: P2[], x: number, z: number): number {
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    best = Math.min(best, Math.hypot(x - ax - ex * u, z - az - ez * u));
  }
  return inside ? 0 : best;
}

/** a street's line made round, a point about every `step` metres (Catmull-Rom through what is given) */
export function streetLine(line: P3[], step = 3.5): P3[] {
  const out: P3[] = [], n = line.length;
  for (let i = 0; i + 1 < n; i++) {
    const p0 = line[Math.max(0, i - 1)], p1 = line[i], p2 = line[i + 1], p3 = line[Math.min(n - 1, i + 2)], m = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < m; k++) {
      const t = k / m, f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])]);
    }
  }
  out.push(line[n - 1]);
  return out;
}
export const STREET_LINES = STREETS.map((s) => streetLine(s.line));

/** the nearest street's edge to a spot: how far outside it (under 0: on it), its height there, and which */
export function streetAt(x: number, z: number, within = 14): { d: number; y: number; k: number } | null {
  let best: { d: number; y: number; k: number } | null = null;
  STREETS.forEach((s, k) => {
    const L = STREET_LINES[k];
    for (let i = 0; i + 1 < L.length; i++) {
      const [ax, az, ay] = L[i], [bx, bz, by] = L[i + 1];
      if (Math.min(ax, bx) - x > within + 6 || x - Math.max(ax, bx) > within + 6 || Math.min(az, bz) - z > within + 6 || z - Math.max(az, bz) > within + 6) continue;
      const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(x - ax - ex * u, z - az - ez * u) - s.w / 2;
      if (d < within && (!best || d < best.d)) best = { d, y: ay + (by - ay) * u, k };
    }
  });
  return best;
}

/** a flight of steps out of doors, with the ground cut to its slope under it: from the foot (x, z, y) to the head, how wide */
export interface Steps { foot: P3; head: P3; w: number; /** it stands on its own walls against a bank's: no ground is cut to it */ stands?: boolean; /** what its head comes out on, level with it (x0, z0, x1, z1) */ landing?: [number, number, number, number][] }
export const STEPS: Steps[] = [
  // down the cliff between the two towns: the short way, in sight of half the city
  { foot: [-1026.5, -202, 10.75], head: [-1048.5, -202, 20.35], w: 4 },
  // from the square down to the boat station
  { foot: [-1127.5, -203.5, 19.4], head: [-1122.6, -203.5, 21.0], w: 3 },
  // from the House of Culture's yard up to the towers
  { foot: [-1058.3, -249.5, 20.9], head: [-1058.3, -265.8, 27.62], w: 4 },
  // up from the main road to the market's terrace
  { foot: [-1060, -85.4, 8.15], head: [-1060, -89, 10.5], w: 5 },
  // from the market down to the bus station: out through the terrace's wall, then along it to the station's forecourt
  // (it came straight down at the station's end wall. The owner, 2026-12-28: "stairs go straight into building")
  { foot: [-1040.35, -88.8, 6.2], head: [-1040.35, -95.4, 10.4], w: 2, stands: true, landing: [[-1046.3, -98.05, -1042, -93.95], [-1042, -98.05, -1039.05, -95.35]] },
];

/** ground cut to a height with no bank round it, right up to a wall that holds the land behind (RETAIN in priozerny.ts stands it): laid after the plots and the streets */
export const CUTS: { poly: P2[]; y: number }[] = [
  // the House of Culture's yard, sunk between the street to the towers and their terrace; the square's own edge under that street
  { poly: [[-1112.4, -236], [-1111.4, -249.5], [-1107.4, -260.4], [-1102.4, -267], [-1050.2, -267], [-1050.2, -236]], y: 20.85 },
  { poly: [[-1112.7, -213], [-1112.4, -236], [-1100, -236], [-1100, -213]], y: 20.4 },
  { poly: [[-1055, -236], [-1050.2, -236], [-1050.2, -227.4], [-1055, -227.4]], y: 20.5 },
  // where the boat station stands, under the street
  { poly: [[-1134, -212], [-1134, -230], [-1127.5, -234.5], [-1125.2, -231], [-1123.6, -220], [-1122.8, -211]], y: 19.42 },
  // the market's yard, cut back into the hill
  { poly: [[-1078.6, -89], [-1078.6, -112.4], [-1046, -112.4], [-1046, -89]], y: 10.48 },
  // the bus station's, under it
  { poly: [[-1043.9, -89], [-1043.9, -110], [-1036, -110], [-1036, -89]], y: 6.62 },
];

/** where a building's plot is level: its middle, its turn, half its size, and the height of the ground about it */
export interface Plot { x: number; z: number; rot: number; hw: number; hd: number; y: number }

/**
 * The ground at a spot, from what the land had there: the levels, then each building's plot, then the streets (the last
 * word: a wheel goes along them), then the flights of steps' slopes.
 */
export function cityGround(x: number, z: number, was: number, plots: Plot[]): number {
  let y = was;
  for (const l of LEVELS) {
    const d = off(l.poly, x, z);
    if (d >= l.ease) continue;
    y = lerp(y, l.y + (l.east ?? 0) * (x - l.at[0]) + (l.south ?? 0) * (z - l.at[1]), 1 - smooth(0, l.ease, d));
  }
  for (const p of plots) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue;
    const c = Math.cos(p.rot), s = Math.sin(p.rot), e = Math.max(Math.abs(dx * c - dz * s) - p.hw, Math.abs(dx * s + dz * c) - p.hd);
    if (e < 6) y = lerp(y, p.y, 1 - smooth(1.8, 6, e));
  }
  const st = streetAt(x, z, 8);
  if (st) {
    const s = STREETS[st.k], walk = s.walk ? 2.4 : 0.8;
    // (its pavements lie a kerb over it: src/world/priozerny/streets.ts lays them; the ground under both is the street's)
    y = lerp(y, st.y - 0.03, 1 - smooth(walk, walk + 4.5, st.d));
  }
  // (and a plot's own ground the last word again, right up to its walls: a street's bank does not come in at a back wall)
  for (const p of plots) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue;
    const c = Math.cos(p.rot), s = Math.sin(p.rot), e = Math.max(Math.abs(dx * c - dz * s) - p.hw, Math.abs(dx * s + dz * c) - p.hd);
    if (e < 2.4 && y > p.y) y = lerp(y, p.y, 1 - smooth(0.9, 2.4, e));
  }
  for (const c of CUTS) if (off(c.poly, x, z) <= 0) y = c.y;
  for (const f of STEPS) {
    if (f.stands) continue;
    const ex = f.head[0] - f.foot[0], ez = f.head[1] - f.foot[1], L = Math.hypot(ex, ez), ux = ex / L, uz = ez / L, a = (x - f.foot[0]) * ux + (z - f.foot[1]) * uz, b = Math.abs(-(x - f.foot[0]) * uz + (z - f.foot[1]) * ux);
    if (a < -2 || a > L + 2 || b > f.w / 2 + 6) continue;
    const under = f.foot[2] + (f.head[2] - f.foot[2]) * Math.min(1, Math.max(0, a / L)) - 0.35;
    // (nor up to it from far below: a flight over a hollow stands on its own walls)
    if (y > under) y = lerp(y, under, 1 - smooth(f.w / 2 + 0.6, f.w / 2 + 3.4, b));
    else if (under - y < 0.8 && b < f.w / 2 + 2) y = lerp(y, under, 1 - smooth(f.w / 2, f.w / 2 + 2, b));
  }
  return y;
}
