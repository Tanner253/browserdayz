// RUDNOGORSK, the mining town at the canyon's east mouth (the owner's F9 note there: "would be nice to have more
// buildings here on all the flat ground you can see in the image"; and of its plan: "why no buildings on the high ground
// there on both sides?"). So it stands on BOTH rims and between them. On the south rim the town: its street wound up
// from the truck stop on the main road, the club, the shop, houses as they came to be built, and more of them stepping
// down the bank to the river floor, their backs in the hill. On the north rim the mine, Rudnik: the shaft, the yard, the
// miners' barracks, and the ore works coming down the cliff to the bins by the river. From rim to rim, over the road and
// the river, the ore railway's trestle; below it a bridge of planks.
//
// Everything here is where it stands IN THE WORLD, heights too (a town at `level` 0: its pad's height is 0, so a floor's
// `up` is the floor's own height over the sea), read off the ground as it lies: nothing is levelled but the footings
// (`footings`, `CUTTINGS`; laid by src/world/worldgen/rudnik-ground.ts). The town is laid after every other (LATER_TOWNS)
// and stocked apart, so nothing before it is renumbered.
// Pure numbers, the same for the game and the server.

import type { BuildingType } from '../world/worldgen/layout';
import type { Town, TownGround, TownSpot } from './towns';

const PI = Math.PI, Q = PI / 2;

const at = (name: string, x: number, z: number, hx: number, hz: number, part?: string): Town => ({ name, x, z, pad: [hx, hz], rot: 0, asIs: true, level: 0, ...(part ? { part } : {}) });
/** the town on the south rim and the bank under it */
export const RUDNOGORSK = at('Rudnogorsk', -1958, -352, 54, 56);
/** the mine on the north rim */
export const RUDNIK = at('Rudnik', -2035, -556, 58, 34);
// (parts of the two, for the ground each covers: the truck stop on the main road; the trestle's south end, well off the
// watchtower's crate, which keeps its number; the foot of the works along the river)
const AVTOBAZA = at('Avtobaza', -1990, -248, 32, 48, 'Rudnogorsk'), ESTAKADA = at('Estakada', -2060, -397, 20, 14, 'Rudnogorsk'), PODNOZHYE = at('Podnozhye', -1950, -522, 62, 40, 'Rudnik');
export const RUDNIK_TOWNS: Town[] = [RUDNOGORSK, RUDNIK, AVTOBAZA, ESTAKADA, PODNOZHYE];
/** their loot steps: the houses the second, as a town's; the mine the third, as the post beside it */
export const RUDNIK_TIERS: Record<string, 2 | 3> = { Rudnogorsk: 2, Avtobaza: 2, Estakada: 3, Rudnik: 3, Podnozhye: 3 };
export const isRudnik = (t: Town) => RUDNIK_TOWNS.some((r) => r.name === t.name);

/**
 * One building: its middle in the world, its turn, its floor's height; how deep its foundation goes; and its footing:
 * how far past its walls the ground is level (`inner`), and how steep the bank cut into the hill over it (`cut`) and
 * the bank of fill below it (`fill`) stand, metres up to the metre.
 */
interface Stand { type: BuildingType; x: number; z: number; rot: number; y: number; under?: number; inner?: number; cut?: number; fill?: number }

const STANDS: Record<string, Stand[]> = {
  Rudnogorsk: [
    // (round the square where the street comes up over the rise: the club's long side to the west lane, the shop's tall front across from its door)
    { type: 'club_mine', x: -1988, z: -339, rot: PI + 0.07, y: 12.7 },
    { type: 'merchant_mine', x: -1959, z: -336, rot: -Q - 0.1, y: 12.15 },
    { type: 'house_plank', x: -1992, z: -360.4, rot: 0.1, y: 12.85 },
    { type: 'house_stone', x: -1957.6, z: -356, rot: PI - 0.22, y: 12.4 },
    { type: 'cabin', x: -1979, z: -368.6, rot: 0.24, y: 12.35, under: 1.8 },
    { type: 'shanty', x: -1938, z: -347, rot: -Q, y: 13.2 },
    { type: 'house_two', x: -1944.6, z: -325.6, rot: -Q - 0.2, y: 12.45 },
    { type: 'izba', x: -1920.4, z: -362.4, rot: -Q + 0.35, y: 15.5 },
    { type: 'barn', x: -1924.6, z: -330.6, rot: 0.45, y: 14.0 },
    { type: 'smokehouse', x: -2001.4, z: -350.6, rot: Q, y: 13.8 },
    { type: 'house_small', x: -2001.4, z: -326.4, rot: 0.06, y: 14.1 },
    { type: 'shed', x: -1965.6, z: -321.4, rot: -0.35, y: 12.4 },
    // the houses down the bank, each where the slope let it stand: in at its top floor from the hill, out at its bottom
    // one a storey lower. The upper ones first, as the lower are dug into the bank under them
    { type: 'house_bank', x: -1991.4, z: -382.8, rot: 0.15, y: 6.5, under: 3.6, inner: 1.8, cut: 3 },
    { type: 'house_bank_cart', x: -1961, z: -384.6, rot: -0.09, y: 5.3, under: 3.6, inner: 1.8, cut: 3 },
    { type: 'house_bank', x: -1932, z: -381.8, rot: -0.02, y: 7.7, under: 3.6, inner: 1.8, cut: 3 },
    { type: 'house_stone', x: -1905.6, z: -381.4, rot: PI + 0.08, y: 9.9, under: 4.2, inner: 2.2, cut: 2.6 },
    { type: 'house_bank_cart', x: -1976, z: -398.6, rot: 0.1, y: -1.6, under: 2.4, inner: 1.8, cut: 3 },
    { type: 'house_bank', x: -1948.4, z: -396.4, rot: 0.03, y: -0.7, under: 2.6, inner: 1.8, cut: 3 },
    { type: 'house_bank_cart', x: -1921.6, z: -397.6, rot: -0.16, y: -1.1, under: 2.6, inner: 1.8, cut: 3 },
    // on the river's floor by the post: the stable and its corral at the bank's foot, two houses under the east cliff
    { type: 'barn_stable', x: -1975, z: -413.4, rot: PI, y: -2.4 },
    { type: 'house_plank', x: -1911, z: -427, rot: -Q - 0.08, y: -2.4 },
    { type: 'izba_two', x: -1911.4, z: -449.6, rot: -Q + 0.12, y: -2.4 },
  ],
  Avtobaza: [
    { type: 'tavern_road', x: -1991, z: -216, rot: -Q, y: 14.45, under: 2 },
    { type: 'garage', x: -2000, z: -234, rot: 0, y: 15.2 },
    // (a farmstead on the hill between the road and the town, its corral before it)
    { type: 'izba', x: -1964.6, z: -272, rot: -0.7, y: 18.3 },
    { type: 'shed', x: -1973.6, z: -277.6, rot: 0.5, y: 18.3 },
  ],
  Estakada: [{ type: 'shed', x: -2075, z: -397.6, rot: 0.3, y: 14.95 }],
  Rudnik: [
    { type: 'works_winding', x: -2062, z: -585.6, rot: 0, y: 14.55 },
    { type: 'smithy', x: -2077.4, z: -553, rot: Q, y: 14.45 },
    { type: 'works_lamproom', x: -2041, z: -538.4, rot: PI, y: 14.1, under: 1.8 },
    { type: 'powder_store', x: -2082, z: -579.4, rot: Q, y: 14.9 },
    { type: 'izba_two', x: -2022, z: -578.4, rot: 0.25, y: 15.2 },
    // (the ore's way down: the crusher at the edge, the mill on its bench, the bins at the foot)
    { type: 'works_crusher', x: -2009, z: -536.5, rot: 0, y: 12.9, under: 7 },
    { type: 'works_mill', x: -2009, z: -524.5, rot: 0, y: 6.9, under: 6, inner: 2.2, cut: 6 },
    { type: 'works_bins', x: -2009, z: -512.2, rot: 0, y: -2.3, under: 1.4, inner: 1.6, cut: 4 },
    { type: 'barracks_mine', x: -1983, z: -547, rot: 0, y: 13.3, under: 1.8 },
    // (a cabin at the foot of the corner path)
    { type: 'cabin', x: -2031, z: -497, rot: 0.34, y: -2.25, under: 1.6 },
  ],
  Podnozhye: [
    { type: 'winch_house', x: -1955, z: -547.4, rot: 0, y: 14.85, under: 1.8 },
    { type: 'izba', x: -1989, z: -499.4, rot: 0.14, y: -2.4 },
    { type: 'house_plank', x: -1970, z: -498.6, rot: -0.05, y: -2.4 },
    { type: 'house_stone', x: -1936, z: -499, rot: -0.12, y: -2.4 },
  ],
};

/** a town's buildings in its own frame, their floors at their heights */
export const rudnikBuildings = (t: Town): TownSpot[] => (STANDS[t.name] ?? []).map((s) => ({ type: s.type, x: s.x - t.x, z: s.z - t.z, rot: s.rot, up: s.y, under: s.under ?? 1.4 }));

/** a level place made in the ground: its middle, half size and turn; its height, and how much that rises by the metre east and south; its banks (see Stand) */
export interface Footing { x: number; z: number; hx: number; hz: number; rot: number; y: number; dx?: number; dz?: number; inner: number; cut: number; fill: number }
/** a way worn or cut into the ground: its points (x, height, z), how wide, its banks */
export interface Cutting { line: [number, number, number][]; w: number; cut: number; fill: number }
/** waste rock tipped off the end of a track: the line it was tipped from (x, height, z), how wide its top, how steep it lies */
export interface Heap { line: [number, number, number][]; top: number; lie: number }

/** the ways that are shaped into the ground. The heights are the ground's own, evened out: a cart climbs none steeper than one in nine */
export const CUTTINGS: Cutting[] = [
  // the street: from the truck stop's yard up over the hill's shoulder and down through its cut to the square, and on to the rim
  { line: [[-1996, 15.0, -230.5], [-1986, 16.2, -242], [-1984, 17.0, -256], [-1985, 17.4, -270], [-1983, 17.1, -284], [-1978, 15.6, -300], [-1973.6, 13.7, -316], [-1971, 12.1, -331], [-1973, 12.0, -346], [-1971, 12.0, -361]], w: 5, cut: 1.0, fill: 0.7 },
  // the ore line's bed across the yard, shaft to trestle and shaft to crusher
  { line: [[-2066, 14.1, -497], [-2066, 14.1, -532], [-2062, 14.15, -556], [-2062, 14.15, -575]], w: 4, cut: 1.2, fill: 1.2 },
  { line: [[-2062, 14.15, -566], [-2050, 14.05, -562], [-2036, 13.6, -554], [-2020, 13.0, -548.5], [-2009, 12.7, -545]], w: 4, cut: 1.2, fill: 0.9 },
  // the incline's notch in the cliff's edge
  { line: [[-1955, 14.3, -545], [-1955, 14.2, -541.5], [-1955, 10.6, -534.5]], w: 3.6, cut: 2.5, fill: 1.2 },
  // the path up the corner of the north bank, from the river strip to the yard
  { line: [[-2034, -2.2, -503], [-2043, 1.2, -508.5], [-2046, 4.8, -516], [-2041, 8.4, -523], [-2047, 11.4, -529], [-2052, 13.6, -535]], w: 2.8, cut: 1.4, fill: 1.1 },
];
/** the truck stop's yard, level with the road all along it, and the terrace the trestle's sidings lie on */
const YARDS: Footing[] = [{ x: -2002, z: -217.5, hx: 13, hz: 11.5, rot: 0, y: 14.28, dz: -0.08, inner: 0.5, cut: 0.9, fill: 0.55 },
  // (the stone house's terrace on the east bank, held up by its wall: src/sim/rudnik-works.ts)
  { x: -1906.2, z: -388, hx: 5, hz: 2.4, rot: 0, y: 9.6, inner: 0.2, cut: 1.2, fill: 3 },
];
export const HEAPS: Heap[] = [
  { line: [[-1930, 18, -556], [-1924, 16.6, -540], [-1921, 15.6, -532]], top: 3.4, lie: 0.74 },
  { line: [[-1906, 13.6, -540], [-1901, 12.4, -532]], top: 2.4, lie: 0.76 },
  // (the bank of earth between the powder store and the yard)
  { line: [[-2073.6, 16.6, -585.5], [-2073.2, 16.6, -574.5]], top: 0.7, lie: 0.85 },
];

/** every footing: the yards, then each building's own (`sizes`: how big each kind is, the world's own list, which imports this file) */
export const footings = (sizes: Record<BuildingType, [number, number]>): Footing[] => [
  ...YARDS,
  ...Object.values(STANDS).flat().map((s): Footing => {
    const [w, d] = sizes[s.type];
    return { x: s.x, z: s.z, hx: w / 2, hz: d / 2, rot: s.rot, y: s.y - 0.3, inner: s.inner ?? 1.3, cut: s.cut ?? 1.1, fill: s.fill ?? 0.8 };
  }),
];

const lane = (t: Town, line: [number, number][], w: number, dark = false) => ({ line: line.map(([x, z]): [number, number] => [x - t.x, z - t.z]), w, ...(dark ? { dark } : {}) });
const yard = (t: Town, x0: number, z0: number, x1: number, z1: number): [number, number, number, number] => [x0 - t.x, z0 - t.z, x1 - t.x, z1 - t.z];
const flat = (k: number) => CUTTINGS[k].line.map(([x, , z]): [number, number] => [x, z]);

const GROUND: Record<string, TownGround> = {
  Rudnogorsk: {
    yards: [yard(RUDNOGORSK, -1979, -346, -1966, -328), yard(RUDNOGORSK, -1986, -431, -1964, -418)],
    lanes: [
      lane(RUDNOGORSK, flat(0).slice(5), 5),
      // (the west lane past the club; the rim lane east, by the houses, round to the barn)
      lane(RUDNOGORSK, [[-1973, -347], [-1986, -350.4], [-1996, -353], [-2003, -362], [-2003, -371]], 3.4),
      lane(RUDNOGORSK, [[-1971, -361], [-1958, -364.6], [-1944, -363], [-1930, -357], [-1921, -345], [-1922, -338]], 3.4),
      // (the paths down the bank between the houses, trodden)
      lane(RUDNOGORSK, [[-1970, -364], [-1967, -376], [-1977, -386], [-1984, -394], [-1984, -407]], 1.8, true),
      lane(RUDNOGORSK, [[-1944, -363], [-1940, -376], [-1946, -386], [-1952, -394], [-1955, -407]], 1.8, true),
      lane(RUDNOGORSK, [[-1984, -408], [-1955, -408], [-1925, -407], [-1919, -420], [-1919, -455]], 2.6),
    ],
  },
  Avtobaza: { yards: [yard(AVTOBAZA, -2015, -229, -1988, -206)], lanes: [lane(AVTOBAZA, flat(0).slice(0, 7), 5), lane(AVTOBAZA, [[-1985, -268], [-1972, -270]], 2.4, true)] },
  Estakada: { yards: [yard(ESTAKADA, -2071, -411, -2059, -394)], lanes: [] },
  Rudnik: {
    yards: [yard(RUDNIK, -2074, -578, -2048, -545)],
    lanes: [lane(RUDNIK, flat(1), 4.4, true), lane(RUDNIK, flat(2), 4.4), lane(RUDNIK, [[-2052, -545], [-2030, -548], [-2004, -556], [-1996, -556]], 3), lane(RUDNIK, flat(4), 2, true), lane(RUDNIK, [[-2036, -556], [-2028, -569], [-2023, -572]], 2.4)],
  },
  Podnozhye: {
    yards: [yard(PODNOZHYE, -1962, -512, -1948, -503)],
    lanes: [lane(PODNOZHYE, [[-2003, -556], [-1992, -555], [-1972, -554], [-1958, -551]], 3), lane(PODNOZHYE, [[-2008, -505], [-1985, -506.5], [-1955, -506], [-1930, -505]], 4, true), lane(PODNOZHYE, [[-2030, -492], [-2004, -492.5], [-1980, -490], [-1962, -490], [-1930, -491.5]], 3)],
  },
};
export const rudnikGround = (t: Town): TownGround => GROUND[t.name] ?? { yards: [], lanes: [] };
