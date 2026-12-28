// RUDNOGORSK, the mining town at the canyon's east mouth (the owner's F9 note there: "would be nice to have more
// buildings here on all the flat ground you can see in the image"; and of its plan: "why no buildings on the high ground
// there on both sides?"). So it stands on BOTH rims and between them. On the south rim the town: a road wound up from the
// truck stop to a small square, and along the rim from it the one street, its houses close on either side with their
// porches to it. Below the rim's edge two benches cut the length of the bank and held by dry stone, houses on them, down
// to the river floor. On the north rim the mine, Rudnik: the headframe, the yard, the miners' barracks, and the ore works
// stepping down the cliff to the river; the adit in its foot. From rim to rim the ore railway's trestle.
//
// Everything here is where it stands IN THE WORLD, heights too (a town at `level` 0: its frame's height is 0, so a floor's
// `up` is the floor's own height over the sea), read off the ground as it lies: nothing is levelled but the footings, the
// benches and the ways (laid by src/world/worldgen/rudnik-ground.ts). The town is laid after every other (LATER_TOWNS) and
// stocked apart, so nothing before it is renumbered. Pure numbers, the same for the game and the server.

import type { BuildingType } from '../world/worldgen/layout';
import type { Town, TownGround, TownSpot } from './towns';

const PI = Math.PI, Q = PI / 2;
type P2 = [number, number];
type P3 = [number, number, number];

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
 * the bank of fill below it (`fill`) stand, metres up to the metre. One on a bench has none of its own.
 */
interface Stand { type: BuildingType; x: number; z: number; rot: number; y: number; under?: number; inner?: number; cut?: number; fill?: number; bench?: true }

const STANDS: Record<string, Stand[]> = {
  Rudnogorsk: [
    // the street's south side, its doors to the north: the club, back from the square; the shop; a house of two floors; past the burnt one an izba
    { type: 'club_mine', x: -1990, z: -332.4, rot: PI + 0.04, y: 12.55 },
    { type: 'merchant_mine', x: -1955.6, z: -334, rot: PI - 0.05, y: 12.2 },
    { type: 'house_two', x: -1942.4, z: -334.8, rot: PI + 0.06, y: 12.8 },
    { type: 'izba', x: -1918.6, z: -343.4, rot: PI + 0.24, y: 15.1 },
    { type: 'barn', x: -1927, z: -323.6, rot: 0.45, y: 14.2 },
    // its north side: the bath house, a house, the office with the post, then the way down the bank; the canteen, and houses out to the end
    { type: 'house_banya', x: -2002.4, z: -361.6, rot: 0.3, y: 14.0, under: 2.4 },
    { type: 'house_plank', x: -1991.4, z: -357, rot: 0.04, y: 12.8 },
    { type: 'office_mine', x: -1979.6, z: -355.8, rot: -0.02, y: 12.35 },
    { type: 'tavern_road', x: -1959.4, z: -354.4, rot: -0.04, y: 12.25 },
    { type: 'house_stone', x: -1945, z: -357.2, rot: 0.08, y: 12.95 },
    { type: 'izba_two', x: -1931, z: -359.4, rot: -0.1, y: 14.12, under: 2.2 },
    { type: 'house_small', x: -1917.4, z: -363.6, rot: -0.22, y: 16.1 },
    { type: 'shed', x: -1986.4, z: -368.6, rot: 0.5, y: 12.6 },
    // the upper bench: in at the top floor from the ledge behind, out at the bottom one a storey lower toward the river
    { type: 'house_bank_cart', x: -1993.4, z: -385, rot: 0.03, y: 6.3, bench: true },
    { type: 'house_bank', x: -1981, z: -385.2, rot: -0.03, y: 6.3, bench: true },
    { type: 'house_bank_cart', x: -1961.4, z: -385.3, rot: -0.02, y: 6.3, bench: true },
    { type: 'house_bank', x: -1949.2, z: -385, rot: 0.04, y: 6.3, bench: true },
    { type: 'house_stone', x: -1914, z: -385.4, rot: PI + 0.05, y: 7.7, bench: true },
    // the lower bench
    { type: 'house_bank', x: -1990.6, z: -400.4, rot: 0.03, y: -1.1, bench: true },
    { type: 'house_bank_cart', x: -1971.4, z: -400.2, rot: 0.02, y: -1.1, bench: true },
    { type: 'house_bank', x: -1958.6, z: -400.5, rot: -0.04, y: -1.1, bench: true },
    { type: 'izba', x: -1946.2, z: -400.6, rot: PI + 0.05, y: -1.1, bench: true },
    { type: 'house_bank_cart', x: -1925, z: -400.4, rot: -0.03, y: -1.1, bench: true },
    { type: 'smokehouse', x: -1911.6, z: -399.8, rot: PI - 0.1, y: -1.1, bench: true },
    // on the river's floor by the post: the stable and its corral at the bank's foot, two houses under the east cliff
    { type: 'barn_stable', x: -1972, z: -415.4, rot: PI, y: -2.4 },
    { type: 'house_plank', x: -1911, z: -427, rot: -Q - 0.08, y: -2.4 },
    { type: 'izba_two', x: -1911.4, z: -449.6, rot: -Q + 0.12, y: -2.4 },
  ],
  Avtobaza: [
    { type: 'works_garage', x: -1991.4, z: -216.6, rot: -Q, y: 14.45, under: 2 },
    // (a farmstead on the hill between the road and the town, its corral before it)
    { type: 'izba', x: -1964.6, z: -272, rot: -0.7, y: 18.3 },
    { type: 'shed', x: -1973.6, z: -277.6, rot: 0.5, y: 18.3 },
  ],
  Estakada: [{ type: 'shed', x: -2076, z: -398, rot: 0.3, y: 14.95 }],
  Rudnik: [
    { type: 'works_winding', x: -2036, z: -576.4, rot: 0, y: 14.4, cut: 1.3 },
    { type: 'works_lamproom', x: -2079.4, z: -539.6, rot: Q, y: 14.45 },
    { type: 'smithy', x: -2078.6, z: -557, rot: Q - 0.08, y: 14.45 },
    { type: 'powder_store', x: -2083, z: -580, rot: Q, y: 14.9 },
    { type: 'izba_two', x: -2014.6, z: -580, rot: 0.25, y: 15.1 },
    // (the ore's way down the cliff: the crusher at its edge, the washing plant and the mill each on its bench, the bins at the foot; each cut into the bank of the one above)
    { type: 'works_crusher', x: -2009, z: -548.5, rot: 0, y: 12.9, under: 6 },
    { type: 'works_wash', x: -2009, z: -536, rot: 0, y: 9.0, under: 6, inner: 3.1, cut: 7 },
    { type: 'works_mill', x: -2009, z: -524, rot: 0, y: 3.6, under: 7, inner: 3.1, cut: 7 },
    { type: 'works_bins', x: -2009, z: -512, rot: 0, y: -2.3, under: 1.4, inner: 1.8, cut: 5 },
    { type: 'barracks_mine', x: -1980, z: -547, rot: 0, y: 13.3, under: 1.8 },
    { type: 'cabin', x: -2023.6, z: -496.6, rot: 0.34, y: -2.4, under: 1.6 },
  ],
  Podnozhye: [
    { type: 'winch_house', x: -1955, z: -547.6, rot: 0, y: 14.85, under: 1.8 },
    { type: 'izba', x: -1987, z: -499, rot: 0.14, y: -2.4 },
    { type: 'house_stone', x: -1934, z: -499, rot: -0.12, y: -2.4 },
  ],
};

/** a town's buildings in its own frame, their floors at their heights */
export const rudnikBuildings = (t: Town): TownSpot[] => (STANDS[t.name] ?? []).map((s) => ({ type: s.type, x: s.x - t.x, z: s.z - t.z, rot: s.rot, up: s.y, under: s.under ?? (s.bench ? 3.6 : 1.4) }));

/** a level place made in the ground: its middle, half size and turn; its height, and how much that rises by the metre east and south; its banks (see Stand) */
export interface Footing { x: number; z: number; hx: number; hz: number; rot: number; y: number; dx?: number; dz?: number; inner: number; cut: number; fill: number }
/** a way worn or cut into the ground: its points (x, height, z), how wide, its banks */
export interface Cutting { line: P3[]; w: number; cut: number; fill: number }
/** waste rock tipped off the end of a track: the line it was tipped from (x, height, z), how wide its top, how steep it lies */
export interface Heap { line: P3[]; top: number; lie: number; /** how far out its foot is, for its paint */ foot?: number }
/**
 * A bench along the bank, held by a wall of dry stone: its height, and its edge from its one end round to the other,
 * its back left open to the next. The wall stands on that edge (src/world/rudnik/terraces.ts) and the ground is raised
 * behind it only: it is a net of two metres, and a net's step has to lie wholly behind the wall that hides it.
 */
export interface Bench { y: number; edge: P2[] }

/** the ways that are shaped into the ground. The heights are the ground's own, evened out */
export const CUTTINGS: Cutting[] = [
  // the road into the town: from the truck stop's yard up over the hill's shoulder and down through its cut to the square
  { line: [[-1996, 15.0, -230.5], [-1986, 16.2, -242], [-1984, 17.0, -256], [-1985, 17.4, -270], [-1983, 17.1, -284], [-1978, 15.6, -300], [-1973.6, 13.7, -316], [-1972, 12.2, -331], [-1972, 12.0, -345]], w: 5, cut: 1.0, fill: 0.7 },
  // the street, along the rim
  { line: [[-2008, 13.9, -354.5], [-1998, 13.0, -349], [-1986, 12.2, -345.4], [-1972, 12.0, -344.4], [-1956, 12.0, -344], [-1941, 12.6, -345.4], [-1928, 13.7, -349.4], [-1913, 15.7, -353.5]], w: 6, cut: 0.9, fill: 0.7 },
  // the ways from the street down over the rim's edge to the ledge
  { line: [[-1970.6, 12.0, -358], [-1970.6, 11.7, -370], [-1970.8, 9.4, -377]], w: 2.4, cut: 0.9, fill: 0.6 },
  { line: [[-1950.6, 12.4, -362], [-1947, 12.2, -369], [-1945.4, 9.4, -377]], w: 2, cut: 0.9, fill: 0.6 },
  // the ore line's bed across the yard: off the trestle, round, by the headframe and into the crusher house
  { line: [[-2066, 14.1, -497], [-2066, 14.1, -531], [-2064.6, 14.1, -540], [-2060, 14.1, -547], [-2052, 14.0, -550.4], [-2040, 13.6, -551], [-2028, 13.1, -551], [-2016, 12.75, -551]], w: 4, cut: 1.2, fill: 1.0 },
  // the tailings' track along the back of the yard to the heaps
  { line: [[-2016, 13.1, -554.5], [-2003, 13.7, -557.5], [-1985, 14.4, -557.5], [-1968, 15.4, -556], [-1950, 16.6, -556], [-1936, 17.8, -555], [-1928, 17.6, -547]], w: 3, cut: 0.9, fill: 0.9 },
  // the incline's notch in the cliff's edge
  { line: [[-1955, 14.3, -545], [-1955, 14.2, -541.5], [-1955, 10.6, -534.5]], w: 3.6, cut: 2.5, fill: 1.2 },
  // the path up the corner of the north bank, from the river strip to the yard
  { line: [[-2042, -1.6, -498.5], [-2049, 2.4, -505], [-2047, 5.6, -513.5], [-2052, 8.6, -520], [-2049, 11.4, -527.5], [-2054, 13.8, -535]], w: 2.8, cut: 1.4, fill: 1.1 },
];
/** what fire left of two houses: the middle, the turn, how wide and deep, the ground's height. One on the street, one on the upper bench */
export const RUINS: { x: number; z: number; rot: number; w: number; d: number; y: number; bench?: true }[] = [
  { x: -1930.4, z: -337.6, rot: PI + 0.16, w: 9, d: 6.4, y: 13.75 },
  { x: -1927.6, z: -385.2, rot: 0.06, w: 8, d: 5.6, y: 7.4, bench: true },
];
/** the truck stop's yard, level with the road all along it; the headframe's, about the shaft; and the cut to the adit's door in the cliff's foot */
const YARDS: Footing[] = [
  ...RUINS.filter((r) => !r.bench).map((r): Footing => ({ x: r.x, z: r.z, hx: r.w / 2, hz: r.d / 2, rot: r.rot, y: r.y, inner: 1, cut: 1, fill: 0.8 })),
  { x: -2002, z: -217.5, hx: 13, hz: 11.5, rot: 0, y: 14.28, dz: -0.08, inner: 0.5, cut: 0.9, fill: 0.55 },
  { x: -2036, z: -545, hx: 5, hz: 5, rot: 0, y: 13.4, inner: 0.6, cut: 1, fill: 0.8 },
  { x: -2036, z: -504.6, hx: 2.6, hz: 5.6, rot: 0, y: -2.52, inner: 0.2, cut: 7, fill: 0.8 },
];
/** the benches down the south bank, the lowest first: each keeps its own height up to the wall of the one over it */
// (the ledge's back is carried a sample of the net past the bank's own rise to it: the bench under it digs that far in, and left a ditch there)
export const BENCHES: Bench[] = [
  { y: -1.4, edge: [[-2003, -392], [-2003.8, -401], [-2001, -405.4], [-1990, -406.8], [-1978, -406.2], [-1966, -407], [-1952, -406.2], [-1938, -407.2], [-1924, -406.4], [-1912, -406.8], [-1905, -404.6], [-1902.6, -399], [-1902.6, -392]] },
  { y: 2.1, edge: [[-2001.4, -388], [-2002, -393], [-2000, -395.2], [-1988, -395.8], [-1975, -395], [-1962, -395.8], [-1948, -395], [-1936, -395.7], [-1922, -395.1], [-1909, -395.8], [-1904, -394], [-1903, -388]] },
  { y: 6.0, edge: [[-2002, -377.6], [-2002.6, -386], [-2001, -391], [-1990, -392.4], [-1977, -391.7], [-1965, -392.5], [-1950, -391.7], [-1935, -392.3], [-1935, -377.6]] },
  { y: 7.4, edge: [[-1936.8, -377.6], [-1936.8, -390.4], [-1935, -392], [-1922, -391.2], [-1909, -392.2], [-1903.6, -390], [-1902.4, -384], [-1902.4, -377.6]] },
  { y: 9.3, edge: [[-2002, -375], [-2002.4, -378.6], [-2000, -380.3], [-1988, -380.7], [-1976, -380.1], [-1962, -380.8], [-1948, -380.2], [-1935, -380.7], [-1935, -375]] },
  { y: 10.9, edge: [[-1936.8, -375], [-1936.8, -379.4], [-1934, -380.7], [-1921, -380.1], [-1908, -380.9], [-1902.6, -379], [-1902, -375]] },
];
export const HEAPS: Heap[] = [
  { line: [[-1932, 18.4, -560], [-1925, 17, -543], [-1921, 16.2, -533]], top: 5, lie: 0.72, foot: 24 },
  // (the spoil tip behind the mine, seen from both rims and from the road: thirty years of what was not ore)
  { line: [[-1960, 30.5, -596], [-1953, 32.5, -600]], top: 3, lie: 0.66, foot: 25 },
  { line: [[-1907, 14.4, -543], [-1900, 13.2, -533]], top: 4, lie: 0.74, foot: 22 },
  // (the bank of earth between the powder store and the yard)
  { line: [[-2074.6, 16.6, -586], [-2074.2, 16.6, -575]], top: 0.7, lie: 0.85, foot: 3 },
];

/** every footing: the yards, then each building's own (`sizes`: how big each kind is, the world's own list, which imports this file) */
export const footings = (sizes: Record<BuildingType, [number, number]>): Footing[] => [
  ...YARDS,
  ...Object.values(STANDS).flat().filter((s) => !s.bench).map((s): Footing => {
    const [w, d] = sizes[s.type];
    return { x: s.x, z: s.z, hx: w / 2, hz: d / 2, rot: s.rot, y: s.y - 0.3, inner: s.inner ?? 1.3, cut: s.cut ?? 1.1, fill: s.fill ?? 0.8 };
  }),
];

const lane = (t: Town, line: P2[], w: number, dark = false) => ({ line: line.map(([x, z]): P2 => [x - t.x, z - t.z]), w, ...(dark ? { dark } : {}) });
const yard = (t: Town, x0: number, z0: number, x1: number, z1: number): [number, number, number, number] => [x0 - t.x, z0 - t.z, x1 - t.x, z1 - t.z];
const flat = (k: number) => CUTTINGS[k].line.map(([x, , z]): P2 => [x, z]);

const GROUND: Record<string, TownGround> = {
  Rudnogorsk: {
    // (the square, the canteen's and the shop's fronts; the corral)
    yards: [yard(RUDNOGORSK, -1982, -347, -1963, -329), yard(RUDNOGORSK, -1983, -434, -1961, -420)],
    lanes: [
      lane(RUDNOGORSK, flat(0).slice(5), 4.6), lane(RUDNOGORSK, flat(1), 5), lane(RUDNOGORSK, [[-1970.6, -345], ...flat(2)], 2.8, true), lane(RUDNOGORSK, [[-1951.4, -346], ...flat(3)], 2, true),
      lane(RUDNOGORSK, [[-1950, -344], [-1948.6, -330], [-1936, -326]], 2.6, true),
      // (along the foot of the lower bench, and down past the post's east side)
      lane(RUDNOGORSK, [[-2000, -409.4], [-1981, -409.6], [-1955, -409.8], [-1925, -409.6], [-1919, -420], [-1919, -455]], 2.8),
    ],
  },
  Avtobaza: { yards: [yard(AVTOBAZA, -2015, -229, -1988, -206)], lanes: [lane(AVTOBAZA, flat(0).slice(0, 7), 4.6), lane(AVTOBAZA, [[-1985, -268], [-1972, -270]], 2.4, true)] },
  Estakada: { yards: [yard(ESTAKADA, -2071, -411, -2059, -394)], lanes: [] },
  Rudnik: {
    yards: [yard(RUDNIK, -2073, -569, -2046, -535), yard(RUDNIK, -2044, -571, -2028, -538)],
    lanes: [lane(RUDNIK, flat(4), 5), lane(RUDNIK, [[-2028, -556], [-2010, -558], [-1996, -557]], 3.4), lane(RUDNIK, flat(7), 2.6, true), lane(RUDNIK, [[-2020, -558], [-2016, -573]], 2.4), lane(RUDNIK, [[-2036, -492], [-2036, -511]], 4)],
  },
  Podnozhye: {
    yards: [yard(PODNOZHYE, -1964, -512, -1946, -503), yard(PODNOZHYE, -2020, -508, -1998, -502)],
    lanes: [lane(PODNOZHYE, flat(5).slice(1), 3, true), lane(PODNOZHYE, [[-2003, -553], [-1992, -553.4], [-1972, -553], [-1958, -551]], 2.6), lane(PODNOZHYE, [[-2008, -505], [-1985, -506.5], [-1955, -506], [-1930, -505]], 4.4, true), lane(PODNOZHYE, [[-2036, -492], [-2004, -492.5], [-1980, -490], [-1962, -490], [-1930, -491.5]], 3.2)],
  },
};
export const rudnikGround = (t: Town): TownGround => GROUND[t.name] ?? { yards: [], lanes: [] };
