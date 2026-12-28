// PRIOZERNY, the city on the lake's east shore (2026-12-28; the owner, pinned to the bare hills there: "we cold add a
// city here", "and more buildings here"; and for all towns: "this grid cell formation can get boring quickly", "lot of
// building reuse here would be nice to work in some new building layouts"): what stands where. Two nine-storey blocks on
// the hill, one of them half down; brick five-storey blocks round their courtyards; a House of Culture on its square;
// a school, a clinic, a market, a bus station, a works with its chimney, garages, a boat station with jetties, and
// wooden houses down a lane to the south. The ground and the streets: src/sim/priozerny-ground.ts. The plans of what
// is the city's own: src/world/priozerny/. What lies about: src/sim/priozerny-things.ts.
//
// Told in the world's own places and heights (it is laid to the land as it lies), and given out in the town's frame.

import type { TownSpot } from './towns';
import type { WalkRun } from './walkways';
import { CITY_EDGE, LAKE, PRIOZERNY, off, type P2, type Plot } from './priozerny-ground';
import type { CityType } from './priozerny-sizes';
import type { BuildingType } from '../world/worldgen/layout';

const PI = Math.PI, Q = PI / 2;

/** what stands where: its kind, its middle, its turn (its front looks toward (sin, cos)), its floor's height; `arms` as a town's (guns always kept there) */
export interface CityPlace { type: BuildingType; x: number; z: number; rot: number; floor: number; arms?: number; /** its foundation goes down so far (else 2.6) */ under?: number }

/** a building stood by another: so far to its right and before it, in that one's frame, at its height and turn */
const by = (a: CityPlace, type: CityType, right: number, before: number): CityPlace => {
  const c = Math.cos(a.rot), s = Math.sin(a.rot);
  return { type, x: a.x + right * c + before * s, z: a.z - right * s + before * c, rot: a.rot, floor: a.floor };
};

// ---- the upper town
const CULTURE: CityPlace = { type: 'culture_front', x: -1085, z: -242, rot: 0, floor: 21.3, under: 3 };
const RUIN: CityPlace = { type: 'tower_core', x: -1097, z: -288, rot: 0.06, floor: 27.85, under: 4 };
const SCHOOL: CityPlace = { type: 'school', x: -967, z: -168, rot: -Q - 0.05, floor: 10.75 };

export const CITY: CityPlace[] = [
  CULTURE, by(CULTURE, 'culture_hall', 0, -13),
  { type: 'post_office', x: -1056, z: -216.5, rot: -Q, floor: 20.8 },
  { type: 'militia', x: -1057, z: -191, rot: -Q, floor: 20.35, arms: 3 },
  { type: 'tower_block', x: -1067, z: -287.5, rot: -0.04, floor: 27.85, under: 4 },
  RUIN, by(RUIN, 'tower_fallen', -10.5, 0),
  // (the long block on the embankment, its entrances to the yard; the short one across the yard's south; the one over the cliff)
  { type: 'brick_block', x: -1112.5, z: -171, rot: Q + 0.06, floor: 19.9, under: 4 },
  { type: 'brick_corner', x: -1105, z: -143.5, rot: 0.22, floor: 18.6, under: 6 },
  { type: 'brick_block', x: -1062, z: -161, rot: -Q + 0.05, floor: 19.3, under: 4 },
  { type: 'boat_station', x: -1130, z: -222, rot: -Q + 0.2, floor: 19.75, under: 3 },
  // ---- along the main road
  { type: 'market_hall', x: -1061, z: -100, rot: 0.03, floor: 10.8, under: 3 },
  { type: 'bus_station', x: -1025.5, z: -98, rot: 0.02, floor: 6.95, under: 3 },
  { type: 'city_clinic', x: -977, z: -101, rot: 0.05, floor: 7.2, under: 3 },
  // ---- the lower town
  { type: 'brick_block', x: -1031.5, z: -170, rot: Q + 0.1, floor: 10.75, under: 3 },
  { type: 'brick_corner', x: -1022.5, z: -133.5, rot: 0.04, floor: 9.75, under: 3 },
  { type: 'brick_shop', x: -964, z: -206, rot: PI - 0.08, floor: 11, under: 3 },
  SCHOOL, by(SCHOOL, 'school_gym', 8, -12.5),
  { type: 'plant_hall', x: -958, z: -250, rot: 0.04, floor: 11.35, under: 3 },
  { type: 'boiler_house', x: -927, z: -231, rot: -Q + 0.35, floor: 11.1, under: 3 },
  { type: 'garage_row', x: -1003.5, z: -236.5, rot: 1.0, floor: 10.75, under: 3 },
  // ---- south of the main road: the wooden houses along Rybatskaya, no two of a kind side by side, each to the lane
  { type: 'izba_two', x: -1070, z: -56, rot: Q - 0.1, floor: 11.3 },
  { type: 'house_brick', x: -1041.5, z: -53, rot: -Q - 0.12, floor: 8.1 },
  { type: 'izba', x: -1071, z: -36, rot: 0.35, floor: 12 },
  { type: 'izba', x: -1038.5, z: -30, rot: -Q + 0.05, floor: 7.9 },
  { type: 'cabin', x: -1088, z: -33, rot: 0.1, floor: 13.4 },
  { type: 'house_two', x: -1036.5, z: -8, rot: -Q - 0.1, floor: 7.3 },
  { type: 'izba_two', x: -1065, z: -6, rot: Q + 0.12, floor: 9.7 },
  { type: 'house_small', x: -1086, z: -7.5, rot: PI - 0.35, floor: 12 },
  { type: 'izba', x: -1063, z: 17, rot: Q + 0.3, floor: 9.7 },
  { type: 'house_brick', x: -1027, z: 18, rot: -Q + 0.32, floor: 8.9 },
  { type: 'store', x: -1054, z: 39, rot: Q - 0.6, floor: 11.4 },
  { type: 'izba_two', x: -1012, z: 41, rot: -Q + 0.75, floor: 11.4 },
  { type: 'flats', x: -1029, z: 72, rot: Q - 0.75, floor: 13.4 },
  { type: 'house_two', x: -992, z: 58, rot: -Q + 0.7, floor: 14.4 },
  { type: 'flats', x: -1013, z: 94, rot: Q - 0.35, floor: 17.6 },
  { type: 'izba', x: -978, z: 83, rot: -Q + 0.1, floor: 16 },
  { type: 'izba_two', x: -975, z: 104, rot: -Q - 0.2, floor: 15.7 },
  { type: 'barn', x: -1003, z: 119, rot: Q + 0.3, floor: 18 },
];

/** the ground under a floor: this much lower (a step up to every door, as the other towns' have) */
const STEP = 0.32;

/** the buildings' plots, for the ground to be levelled under them; `sizes` is the world's BUILDING_FOOTPRINT, given by the caller (that file imports the towns) */
export const cityPlots = (sizes: Record<BuildingType, [number, number]>): Plot[] => CITY.map((b) => ({ x: b.x, z: b.z, rot: b.rot, hw: sizes[b.type][0] / 2, hd: sizes[b.type][1] / 2, y: b.floor - STEP }));

/** in the town's frame, their floors told over the lake (the town's own height: `padY` in west.ts) */
export const cityBuildings = (): TownSpot[] => CITY.map((b) => ({ type: b.type, x: b.x - PRIOZERNY.x, z: b.z - PRIOZERNY.z, rot: b.rot, up: b.floor - LAKE, under: b.under ?? 2.6, ...(b.arms ? { arms: b.arms } : {}) }));

/** whether a spot is the city's (`more`: or so near it) */
export const inCity = (x: number, z: number, more = 0) => x > -1190 && x < -880 && z > -350 && z < 180 && off(CITY_EDGE, x, z) <= more;

/** the boat station's jetties, out over the lake: in the town's frame, their decks over the water */
const jetty = (a: [number, number], b: [number, number], more: Partial<WalkRun> = {}): WalkRun => ({ a: [a[0] - PRIOZERNY.x, a[1] - PRIOZERNY.z], b: [b[0] - PRIOZERNY.x, b[1] - PRIOZERNY.z], deck: 0.85, ...more });
export const CITY_WALKS: WalkRun[] = [
  jetty([-1135.5, -214], [-1160, -209], { gate: true, posts: true }), jetty([-1160, -209], [-1163, -196]), jetty([-1137, -178], [-1152, -176], { posts: true }),
];

/** what is paved that is not a street: the square, the yards before the public buildings, the embankment. `skin`: concrete slabs, old asphalt, or poured concrete */
export interface Paved { poly: P2[]; skin: 'slabs' | 'asphalt' | 'concrete' }
export const PAVED: Paved[] = [
  { skin: 'slabs', poly: [[-1109, -236.5], [-1063, -236.5], [-1062, -200.5], [-1106, -200.5], [-1111.5, -206], [-1112.5, -222]] },
  { skin: 'concrete', poly: [[-1147, -249], [-1135.5, -223], [-1133, -205], [-1136.5, -177], [-1141, -153], [-1131, -149.5], [-1126.5, -175], [-1124.5, -204], [-1130, -231], [-1140, -252]] },
  { skin: 'asphalt', poly: [[-1077, -90.5], [-1048, -90.5], [-1048, -83.5], [-1077, -83.5]] },
  { skin: 'asphalt', poly: [[-1040, -91], [-1010, -91], [-1010, -83], [-1040, -83]] },
  { skin: 'asphalt', poly: [[-990, -94], [-963, -93], [-963, -85.5], [-990, -85.5]] },
  { skin: 'asphalt', poly: [[-990, -186], [-974, -188], [-974.5, -149], [-993.5, -149]] },
  { skin: 'concrete', poly: [[-984, -240], [-974, -231], [-960, -231], [-934, -224], [-934, -240], [-938, -240.5], [-980, -240.5]] },
  { skin: 'concrete', poly: [[-1005, -228], [-992, -248], [-986, -244], [-988, -232], [-996, -222]] },
];
