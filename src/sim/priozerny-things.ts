// What lies about PRIOZERNY, what grows in it and how its ground is worn (src/sim/priozerny.ts stands its buildings).
// Told in the world's own places, given out in the town's frame. What is a model is here as a thing; what the city
// makes for itself (its fences, its playgrounds, its washing) is told here and made by src/world/priozerny/yard.ts.

import type { TownGround } from './towns';
import type { TownThing } from './zavod';
import { CITY, PAVED, RETAIN } from './priozerny';
import { LAKE, PRIOZERNY, STEPS, STREETS, STREET_LINES, off, streetAt, type P2 } from './priozerny-ground';
import { CITY_SIZE, isCity } from './priozerny-sizes';

const X = PRIOZERNY.x, Z = PRIOZERNY.z, PI = Math.PI, Q = PI / 2;
/** half a building's front and half its depth (a village house's, near enough: its own plan has the rest) */
const half = (type: string): [number, number] => (isCity(type) ? [CITY_SIZE[type][0] / 2, CITY_SIZE[type][1] / 2] : type === 'barn' ? [6.5, 4.5] : type === 'flats' ? [7, 5] : type === 'shed' ? [2, 1.6] : [4.5, 4]);
/** a spot by a building: so far to its right and out from its middle toward its front, as it stands */
const by = (n: number, right: number, out: number): P2 => { const b = CITY[n], c = Math.cos(b.rot), s = Math.sin(b.rot); return [b.x + right * c + out * s, b.z - right * s + out * c]; };
/** the building at a place, by its number in the list */
const at = (x: number, z: number) => CITY.reduce((q, b, i) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(CITY[q].x - x, CITY[q].z - z) ? i : q), 0);
const die = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

/** `kind`: a picket fence and its paint, a fence of boards, or the works' cast panels; `gates`: how far along it, and how wide */
export interface Fence { line: P2[]; kind: 'blue' | 'green' | 'pale' | 'boards' | 'cast'; gates?: [number, number][]; /** it ends on a post of its own, at a neighbour's fence */ post?: boolean }

// ------------------------------------------------------------------------------------------------ the wooden houses' yards

/** a house's yard: which house, how far its fence is from the walls to the left, right, before and behind, what it is of, and what is kept there */
interface Yard { n: number; l: number; r: number; f: number; b: number; kind: Fence['kind']; back?: Fence['kind']; gate?: number; bed?: [number, number, number, number]; crop?: string; wood?: [number, number]; /** its fence where neighbours' serve it on the other sides: its front, and what else is its own */ own?: [P2[], P2[]] }
const YARDS: Yard[] = [
  { n: at(-1070, -56), l: 5, r: 4, f: 3.4, b: 7, kind: 'blue', back: 'boards', bed: [-1.5, -8.6, 7, 4], crop: 'cabbage', wood: [6.2, -1] },
  { n: at(-1041.5, -53), l: 3.5, r: 6, f: 3.8, b: 6.2, kind: 'green', bed: [6.6, 0.5, 3.4, 6], crop: 'pumpkin', wood: [-7.4, -1.5] },
  // (one fence between two yards: the cabin's boards to its left and the boards of the house behind it are its own as well.
  // All four of its corners went through one or the other. The owner, 2026-12-28: "fences clip into eachother")
  { n: at(-1071, -36), l: 3, r: 4.5, f: 3.6, b: 3.4, own: [[[-1077.65, -26.85], [-1059.9, -31.9]], [[-1059.9, -31.9], [-1065.04, -45.84]]], kind: 'pale', wood: [6.4, 0.6], bed: [2, 5.8, 6, 2] },
  { n: at(-1038.5, -30), l: 5, r: 5, f: 3.6, b: 5.7, kind: 'blue', bed: [-7, 0, 3.4, 7], crop: 'cabbage', wood: [6.2, 0] },
  { n: at(-1088, -33), l: 4, r: 5, f: 3.2, b: 5.4, kind: 'boards', wood: [6, -1] },
  { n: at(-1036.5, -8), l: 5.4, r: 4, f: 3.8, b: 5.8, kind: 'green', bed: [-7.2, -1, 3.6, 7], crop: 'pumpkin' },
  { n: at(-1065, -6), l: 4, r: 5.5, f: 4, b: 4.5, kind: 'pale', bed: [7.4, 0, 3.6, 6], crop: 'cabbage', wood: [-6.2, -0.5] },
  { n: at(-1086, -7.5), l: 3, r: 3.4, f: 1.3, b: 5, kind: 'green', bed: [0, -7, 8, 3.2], crop: 'pumpkin' },
  { n: at(-1063, 17), l: 4.4, r: 4, f: 3.4, b: 5, kind: 'boards', bed: [-1, -7, 7, 3.4], crop: 'cabbage', wood: [6, 0.4] },
  { n: at(-1027, 18), l: 4, r: 4.5, f: 3.6, b: 4, kind: 'blue', wood: [7.4, -0.6] },
  { n: at(-1012, 41), l: 3, r: 3.4, f: 3, b: 2.6, kind: 'pale', wood: [6.4, -0.6] },
  { n: at(-992, 58), l: 3, r: 3.4, f: 3, b: 2.6, kind: 'green' },
  { n: at(-978, 83), l: 4, r: 5, f: 4, b: 5.7, kind: 'boards', bed: [-7, 0, 3, 6], crop: 'cabbage', wood: [6.2, 0] },
  { n: at(-975, 104), l: 4, r: 2.6, f: 3.0, b: 6.4, kind: 'blue', bed: [-1, -7.2, 5, 3.2], crop: 'pumpkin' },
];
const corners = (y: Yard): P2[] => { const [w, d] = half(CITY[y.n].type); return [by(y.n, -w - y.l, d + y.f), by(y.n, w + y.r, d + y.f), by(y.n, w + y.r, -d - y.b), by(y.n, -w - y.l, -d - y.b)]; };

// ------------------------------------------------------------------------------------------------ what the city makes for itself

export const FENCES: Fence[] = [
  ...YARDS.flatMap((y): Fence[] => {
    if (y.own) { const [[a, b]] = y.own; return [{ line: y.own[0], kind: y.kind, gates: [[Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.42, 1.3]] }, { line: y.own[1], kind: y.kind, post: true }]; }
    const [a, b, c, d] = corners(y), wide = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // (the front with its gate, off the middle; the rest in one run, a way out left at the back corner)
    return [{ line: [a, b], kind: y.kind, gates: [[wide * (y.gate ?? 0.42), 1.3]] }, { line: [b, c, d, a], kind: y.back ?? (y.kind === 'boards' ? 'boards' : 'pale'), gates: [[Math.hypot(b[0] - c[0], b[1] - c[1]) + wide - 2.6, 1.6]] }];
  }),
  // the works' wall of cast panels, its gates where the street comes in, a breach at the back by the hill
  { kind: 'cast', line: [[-989.5, -246], [-985.5, -239.5], [-976.5, -233.6], [-957, -231.4], [-941, -224.6]], gates: [[29, 7.5]] },
  { kind: 'cast', line: [[-923.5, -243], [-922.5, -262.5], [-950, -264.5], [-985.5, -263.5], [-989.5, -246]], gates: [[46, 5]] },
  // the school's front
  { kind: 'green', line: [[-993.4, -187], [-994.6, -150.5]], gates: [[16.5, 4], [32, 2]] },
];
/** iron rails: along the top of the cliff behind the upper houses */
export const RAILS: P2[][] = [[[-1052.6, -198.5], [-1053.2, -183], [-1052.8, -160], [-1052.4, -140]], [[-1052.6, -205.6], [-1051.8, -224]]];
/** playgrounds: their middle and turn */
export const PLAY: [number, number, number][] = [[-1096.5, -164, 0.15], [-1014.6, -171, 1.7]];
/** washing lines, from post to post */
export const LINES: [P2, P2][] = [[[-1101.5, -187.5], [-1093.5, -187.2]], [[-1021.5, -146.5], [-1012.5, -147.4]], [[-1082, -298.4], [-1082.4, -290.4]], [[-1020, 82], [-1024.8, 87]], [[-1045, -10], [-1045.4, -3.6]]];
/** frames carpets were beaten on */
export const RUGS: [number, number, number][] = [[-1091.6, -178.5, Q], [-1010.6, -154.5, Q + 0.1], [-1051.6, -282, 0.2]];
/** the board of honour on the square, a lamp's mast down across a pavement */
export const BOARDS: ['honour' | 'fallen', number, number, number][] = [['honour', -1108.2, -228.5, Q], ['fallen', -1088.7, -131.5, 0.5], ['fallen', -1009.6, -183, 1.1], ['fallen', -1061.5, -127, 2.4]];

/** the town's beach, south of the embankment: its sunshades, and the cabins to change in (each: where, its turn) */
export const SHADES: P2[] = [[-1149.5, -141.5], [-1155.5, -138.4], [-1161.4, -139.6], [-1167, -135.4]];
export const CABINS: [number, number, number][] = [[-1146.6, -136.2, 0.4], [-1159.6, -128.4, -0.5]];

/**
 * The rowing boats: three on the water by the jetties, one drawn up on the sand and heeled over. `keel`: the height of its
 * lowest point (an empty boat draws a hand and a half: its floor is 20 cm over its keel, so the lake is never seen in
 * it); `tied`: where on a jetty its painter is made fast. Its bow is the model's own -x.
 */
export interface Boat { x: number; z: number; rot: number; keel: number; heel: number; tied?: P2 }
export const BOATS: Boat[] = [
  { x: -1161.4, z: -202.0, rot: 1.344, keel: LAKE - 0.15, heel: 0.02, tied: [-1163.1, -199.2] },
  { x: -1146.2, z: -174.7, rot: 0.18, keel: LAKE - 0.14, heel: -0.03, tied: [-1149.2, -175.3] },
  { x: -1152.5, z: -213.3, rot: -2.98, keel: LAKE - 0.16, heel: 0.015, tied: [-1149.6, -212.6] },
  { x: -1160.5, z: -134.4, rot: 1.823, keel: 18.52, heel: 0.3 },
];

// ------------------------------------------------------------------------------------------------ things

/** a bench against a wall or facing something: it looks toward +z of its turn */
const look = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
/** a kiosk's counter is on its +x side */
const kiosk = (x: number, z: number, tx: number, tz: number): TownThing => ({ kind: 'trade_kiosk', x, z, rot: look(x, z, tx, tz) - Q });

function things(): TownThing[] {
  const out: TownThing[] = [], put = (kind: string, x: number, z: number, rot = 0, more: Partial<TownThing> = {}) => { out.push({ kind, x, z, rot, ...more }); };
  const junk = (x: number, z: number, n: number) => { const K = ['trashbag', 'cardboard_box_01', 'trashbag', 'old_tyre', 'wooden_crate_01', 'metal_trash_can', 'trashbag']; for (let k = 0; k < n; k++) put(K[Math.floor(die(x + k, z) * K.length)], x + Math.sin(k * 2.4 + x) * (0.35 + 0.55 * Math.sqrt(k)), z + Math.cos(k * 2.4 + x) * (0.35 + 0.55 * Math.sqrt(k)), die(k, x) * 6.28); };
  for (const b of BOATS) put('rowing_boat', b.x, b.z, b.rot, { y: b.keel, lean: [b.heel, 0, b.keel] });
  // ---- the square: benches round the fountain, lamps, two kiosks, the last stand of whoever held it
  for (let k = 0; k < 8; k++) { if (k === 5) continue; const a = (k + 0.5) * (PI / 4), x = -1084 + Math.sin(a) * 7.4, z = -218 + Math.cos(a) * 7.4; put('street_bench', x, z, look(x, z, -1084, -218) + (k === 2 ? 0.5 : 0)); if (k % 2) put('metal_trash_can', x + Math.cos(a) * 1.9, z - Math.sin(a) * 1.9, a); }
  for (const [x, z] of [[-1098.5, -230], [-1069.5, -230], [-1098.5, -205.5], [-1069.5, -205.5]]) put('street_lamp_01', x, z, 0);
  out.push(kiosk(-1076, -203.4, -1077, -218), kiosk(-1067, -223.2, -1084, -220));
  put('sandbag_wall', -1088.5, -227.6, 0); put('sandbag_wall', -1091, -226.6, 0.9); put('fire_drum', -1089.6, -225.2, 0); put('wooden_military_crate', -1087.4, -226.3, 0.4);
  for (const [x, z, r] of [[-1099.5, -202, 0.12], [-1097.4, -202.3, -0.1], [-1093, -201.8, 0.2]]) put('concrete_road_barrier', x, z, r);
  put('zil_wreck', -1101.5, -221.5, 1.9); put('covered_body', -1080.2, -209.5, 0.7); put('covered_body', -1078.4, -210.1, 0.9);
  junk(-1064.6, -206.6, 5); junk(-1073, -201.9, 3);
  // the militia: its car, sandbags at the door; the post's boxes
  { const n = at(-1057, -191), [a, b] = by(n, -2.6, 6.2), [c, d] = by(n, 3.0, 6.2); put('police_car', -1070.5, -197.4, 1.5); put('sandbag_wall', a, b, CITY[n].rot + 0.1); put('sandbag_wall', c, d, CITY[n].rot - 0.2); }
  { const n = at(-1056, -216.5), [x, z] = by(n, 6.4, 6.2); put('utility_box_01', ...by(n, -8.2, 5.4), CITY[n].rot); put('street_bench', x, z, CITY[n].rot); }
  // ---- the barricade at the foot of ulitsa Lenina, a way through left by the wall; what was driven into it
  for (const [x, z, r] of [[-1098.6, -101.6, 0.1], [-1096.8, -102.4, -0.25], [-1094.4, -101.4, 0.3]]) put('concrete_road_barrier', x, z, r);
  put('container_shell@0', -1101.6, -103.3, 0.4); put('sandbag_wall', -1096, -105.4, 0.05); put('fire_drum', -1094.2, -106.8, 0); put('covered_car', -1096.8, -97.2, 0.35); put('old_tyre', -1093.6, -99.2, 0.4); put('old_tyre', -1099.6, -98.8, 1.4);
  // ---- the yards of the upper houses: benches by every stair, cars nobody came back for, bins
  for (const [bx, bz, stairs] of [[-1112.5, -171, [-12, 0, 12]], [-1105, -143.5, [-6, 6]], [-1062, -161, [-12, 0, 12]], [-1031.5, -170, [-12, 0, 12]], [-1022.5, -133.5, [-6, 6]], [-964, -206, [0]], [-1067, -287.5, [0]]] as [number, number, number[]][]) {
    const n = at(bx, bz), d = half(CITY[n].type)[1];
    for (const s of stairs) for (const o of [-2.4, 2.4]) if (die(bx + s, o) < 0.6) put('street_bench', ...by(n, s + o, d + 1.5), CITY[n].rot + (o < 0 ? Q : -Q) + (die(o, bz) - 0.5) * 0.4);
  }
  put('covered_car', -1089.8, -153.4, 0.05); put('pirozhok_wreck', -1090, -146.6, Q + 0.05); put('covered_car', -1078, -166.5, 3.1); put('container_shell@1', -1101.6, -194.6, Q + 0.1);
  put('metal_trash_can', -1090.4, -186, Q); put('metal_trash_can', -1090.4, -188.2, Q); junk(-1092.4, -190.4, 6); put('junk_heap', -1075.6, -141.6, 0.6);
  // ---- the towers' terrace, and under it behind the House of Culture
  put('covered_car', -1078.5, -277.6, Q + 0.05); put('old_bed_frame', -1059.2, -277.4, 0.8); put('junk_heap', -1051.8, -291, 0.1); junk(-1053.4, -286.4, 5); put('metal_trash_can', -1053.6, -279.6, 0.2);
  put('container_shell@0', -1064, -262.6, Q); put('crate_big', -1070.6, -259.6, 0.2); put('crate_big', -1070.4, -258.4, 0.1); put('Barrel_01', -1069.4, -260.6, 0); junk(-1103, -254.5, 5); put('zil_wreck', -1056, -243.4, 0.2);
  // ---- the market: what was sold along its front, on the terrace over the road
  [-1071.4, -1067.4, -1052.8, -1049.6].forEach((x, i) => {
    put('WoodenTable_01', x, -91.7, (die(x, 3) - 0.5) * 0.2);
    if (i !== 2) ['pumpkin', 'cabbage', 'cardboard_box_01'].forEach((k, q) => put(i % 2 ? k : ['cabbage', 'pumpkin', 'cabbage'][q], x + (q - 1) * 0.55, -91.7, q * 2, { up: 0.55 }));
    put('wooden_crate_01', x + 1.5, -91.8, i * 0.7);
  });
  junk(-1075.7, -96, 4); junk(-1075.4, -108.6, 5);
  // ---- the bus station: benches, bags dropped by whoever was waiting, a van across its way in
  // (what is under its canopy stands on the stands' floor, a foot over the ground: it was put on the ground under that. The
  // owner, 2026-12-28: "clipping through ground suitcases". None before a door, and the kiosk out on the forecourt)
  {
    const b = at(-1025.5, -98), floor = { y: CITY[b].floor - 0.045 };
    out.push(kiosk(-1024, -86.4, -1024, -70)); put('pirozhok_wreck', -1034, -86.6, 0.25);
    for (const o of [-7.4, -2.8, 3.7]) put('hospital_bench', ...by(b, o, 5.3), CITY[b].rot, floor);
    for (const [o, d, r] of [[-5.9, 6.5, -6], [-1.2, 5.6, 1.8], [2.2, 6.7, 4], [5.4, 5.5, 6.6]]) put('vintage_suitcase', ...by(b, o, d), r, floor);
    put('metal_trash_can', ...by(b, 7.4, 4.95), CITY[b].rot, floor);
  }
  // ---- the clinic: the tent that was put up when its beds were full, and who was laid out behind it
  put('tent_military', -954.6, -99.5, Q); put('covered_car', -969, -88.4, 0.2); for (let k = 0; k < 7; k++) put('covered_body', -951.6 - (k % 4) * 1.5, -109.6 - (k >> 2) * 2.2, Q + (die(k, 1) - 0.5) * 0.2); put('sandbag_wall', -971.6, -91.6, 0); put('sandbag_wall', -982.6, -91.8, 0.1); put('barrel_03', -948.8, -96, 0);
  // ---- the lower yards and the works
  put('covered_car', -1008, -191, 0.02); put('covered_car', -1008.2, -161.5, 3.2); put('metal_trash_can', -1008.4, -200.4, Q); put('metal_trash_can', -1008.4, -198, Q); junk(-1010.6, -201.6, 6); put('pirozhok_wreck', -999.4, -135.5, 1.2); put('junk_heap', -1036.4, -150.4, 0.2);
  put('zil_wreck', -977.4, -195.5, 0.35); put('covered_car', -945.4, -196, 0.15); put('covered_car', -985.4, -183.4, 0.1); put('tractor_wreck', -995, -226.5, 0.6); put('junk_heap', -994.6, -232.2, 1.0);
  put('cargo_container', -982.2, -239.3, 0.99); put('container_shell@1', -944.4, -230, 0.2); put('container_shell@0', -944.2, -230.1, 0.24, { up: 2.2 }); put('scrap_wall', -932, -238, 0.4); put('scrap_wall', -929.4, -243.4, 1.5); put('zil_wreck', -953.5, -235.4, 0.1);
  for (const [x, z] of [[-975.5, -238.6], [-974.7, -238.2], [-975, -237.5]]) put('Barrel_01', x, z, x); put('timber_stack', -932.5, -256.4, 0.1); put('junk_heap', -984.4, -254, 0.2); junk(-936.6, -255, 6);
  // ---- the embankment and the boat station
  for (const [x, z] of [[-1132.6, -160], [-1130.4, -181], [-1128.6, -199.5]]) put('street_lamp_01', x, z, 0);
  for (const [x, z] of [[-1132.6, -166], [-1131, -172.5], [-1129.2, -190]]) put('street_bench', x, z, -Q + 0.14);
  put('covered_body', -1131.4, -186, 1.1); put('sandbag_wall', -1131.4, -207.4, 0.2);
  for (const [k, x, z, r] of [['Barrel_01', -1136.2, -232.6, 0], ['barrel_03', -1136.8, -231.6, 0], ['wooden_crate_01', -1134.4, -211.4, 0.4], ['crate_big', -1133, -210.6, 0.1], ['old_tyre', -1137.8, -224.4, 0.3], ['rope_coil_hemp', -1136.2, -212.6, 0], ['junk_heap', -1139.4, -244.4, 0.4], ['timber_stack', -1142.6, -239.4, 0.4]] as const) put(k, x, z, r);
  // ---- the wooden houses' yards
  for (const y of YARDS) {
    const rot = CITY[y.n].rot;
    if (y.wood) { put('firewood_stack', ...by(y.n, ...y.wood), rot); put('tree_stump_01', ...by(y.n, y.wood[0] * 1.02, y.wood[1] - 3.1), 0.6); }
    if (y.bed && y.crop) for (let i = 0; i < Math.floor(y.bed[2] / 1.3); i++) for (let j = 0; j < Math.floor(y.bed[3] / 1.3); j++) if (die(i + y.n, j) < 0.72) put(y.crop, ...by(y.n, y.bed[0] - y.bed[2] / 2 + 0.8 + i * 1.3, y.bed[1] - y.bed[3] / 2 + 0.8 + j * 1.3), i + j * 2);
    put(['Barrel_01', 'metal_trash_can', 'wooden_crate_01', 'old_tyre'][y.n % 4], ...by(y.n, -half(CITY[y.n].type)[0] - 1.9, 2.4), y.n);
    // (by two of the doors a bag and a drum lie where the rest of it would)
    if (y.n % 2) put('street_bench', ...by(y.n, y.n === 29 || y.n === 37 ? 2.05 : 2.8, half(CITY[y.n].type)[1] + 0.6), rot);
  }
  for (const [x, z, r] of [[-1022.4, 67.4, Q - 0.75], [-1006.7, 91.4, Q - 0.35]]) put('street_bench', x, z, r);
  put('covered_car', -1054.4, -46, 0.05); put('tractor_wreck', -1000.6, 108, 0.5); put('covered_car', -1001.6, 73, -0.55 + PI); put('Barrel_01', -1047, 33.5, 0); put('wooden_crate_01', -1046.4, 34.8, 0.4); put('covered_car', -1056.2, 27.6, 0.35);
  return out;
}

// ------------------------------------------------------------------------------------------------ trees

/** how far a spot is from the nearest wall, street and flight of steps */
function room(x: number, z: number) {
  let d = 99;
  for (const b of CITY) { const [w, h] = half(b.type), dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot); d = Math.min(d, Math.max(Math.abs(dx * c - dz * s) - w, Math.abs(dx * s + dz * c) - h)); }
  const st = streetAt(x, z, 8);
  if (st) d = Math.min(d, st.d - (STREETS[st.k].walk ? 2.4 : 0.6));
  for (const f of STEPS) d = Math.min(d, off([f.foot, f.head].map(([a, b]): P2 => [a, b]), x, z) - f.w / 2);
  for (const r of RETAIN) d = Math.min(d, off([...r.line, ...r.line.slice(1, -1).reverse()], x, z) - r.walk);
  for (const p of PAVED) d = Math.min(d, off(p.poly, x, z));
  return d;
}

/** no crown through a wall or a window (an ash grew into the school's gym): so far from the houses as its branches reach */
const clear = (kind: string, x: number, z: number) => CITY.every((b) => {
  const [w, d] = half(b.type), dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot);
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - w), Math.max(0, Math.abs(dx * s + dz * c) - d)) > (/^(ash|oak)/.test(kind) ? 5.4 : kind.startsWith('birch') ? 3.1 : 1.6);
});
function trees(): [string, number, number, number][] {
  const out: [string, number, number, number][] = [], stand = (kind: string, x: number, z: number, size: number, need = 2.2) => { if (room(x, z) > need && !out.some((t) => Math.hypot(t[1] - x, t[2] - z) < 3.4)) out.push([kind, x, z, size]); };
  // rows along the streets that have pavements: birches up Lenina, ashes below, one gone here and there
  STREETS.forEach((s, k) => {
    if (!s.walk || k === 1) return;
    const L = STREET_LINES[k];
    for (let i = 1; i + 1 < L.length; i += 3) for (const o of [-1, 1]) {
      const dx = L[i + 1][0] - L[i - 1][0], dz = L[i + 1][1] - L[i - 1][1], q = Math.hypot(dx, dz), d = o * (s.w / 2 + 4.1), x = L[i][0] - (dz / q) * d, z = L[i][1] + (dx / q) * d, r = die(x, z);
      if (r > 0.24) stand(k === 0 || k === 2 ? 'birch_a' : r < 0.6 ? 'ash_a' : 'birch_b', x, z, 0.85 + 0.35 * r, 0.9);
    }
  });
  // in the yards, on the banks, behind the houses
  for (const [x0, z0, x1, z1, n, list] of [[-1106, -196, -1088, -150, 9, ['birch_a', 'ash_a', 'bush_a']], [-1024, -198, -1007, -142, 9, ['birch_a', 'oak_a', 'bush_b']], [-990, -148, -950, -132, 7, ['birch_b', 'ash_a', 'bush_a']], [-948, -196, -938, -150, 6, ['ash_a', 'birch_a', 'bush_b']], [-990, -126, -950, -112, 6, ['birch_a', 'bush_a', 'ash_a']], [-1050, -236, -1008, -206, 9, ['bush_a', 'birch_b', 'bush_b']], [-1118, -304, -1050, -297, 6, ['bush_b', 'birch_b', 'bush_a']], [-1128, -148, -1100, -110, 9, ['birch_a', 'bush_a', 'ash_a']], [-1052, -260, -1040, -210, 6, ['bush_a', 'birch_b']], [-1100, -62, -1032, 60, 26, ['birch_a', 'ash_a', 'bush_a', 'oak_a', 'bush_b']], [-1040, 40, -970, 130, 18, ['birch_a', 'bush_b', 'ash_a', 'birch_b']]] as [number, number, number, number, number, string[]][])
    for (let k = 0; k < n * 3 && k < 90; k++) { const x = x0 + (x1 - x0) * die(k, x0), z = z0 + (z1 - z0) * die(k + 0.5, z0); if (die(k, z1) < 0.42) stand(list[k % list.length], x, z, 0.8 + 0.4 * die(k, 9), list[k % list.length].startsWith('bush') ? 1.6 : 3.2); }
  return out.filter(([k, x, z]) => clear(k, x, z) && !YARDS.some((y) => y.bed && inBed(y, x, z)) && !THINGS.some((t) => Math.hypot(t.x - x, t.z - z) < 2.4) && !PLAY.some(([a, b]) => Math.hypot(a - x, b - z) < 8.5));
}
const inBed = (y: Yard, x: number, z: number) => { const b = CITY[y.n], dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot), [bx, bz, w, d] = y.bed!; return Math.abs(dx * c - dz * s - bx) < w / 2 + 1 && Math.abs(dx * s + dz * c - bz) < d / 2 + 1; };

const THINGS = things();
export const cityThings = (): TownThing[] => THINGS.map((t) => ({ ...t, x: t.x - X, z: t.z - Z }));
export const CITY_TREES: [string, number, number, number][] = trees().map(([k, x, z, s]) => [k, x - X, z - Z, s]);
/** the well where the wooden houses' two lanes meet, and which way its windlass is turned */
export const CITY_WELL = { x: -1059, z: -26, rot: 0.4 };
export const CITY_GROUND: TownGround = {
  yards: [],
  lanes: STREETS.map((s, k) => ({ line: STREET_LINES[k].map(([x, z]): [number, number] => [x - X, z - Z]), w: s.w + (s.walk ? 4.4 : 0), dark: s.dark })),
  // (dug in the houses' own frames: the squares they fill of the world's net)
  beds: YARDS.filter((y) => y.bed).map((y): [number, number, number, number] => { const [x, z] = by(y.n, y.bed![0], y.bed![1]), t = Math.abs(Math.sin(CITY[y.n].rot)) > 0.7, w = (t ? y.bed![3] : y.bed![2]) / 2, d = (t ? y.bed![2] : y.bed![3]) / 2; return [x - w - X, z - d - Z, x + w - X, z + d - Z]; }),
};
