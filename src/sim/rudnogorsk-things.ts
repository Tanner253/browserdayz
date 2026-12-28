// WHAT STANDS OUT OF DOORS IN RUDNOGORSK AND ITS MINE (src/sim/rudnogorsk.ts): the models set about its buildings, in
// the world as the buildings are. What is built in timber and iron there, the trestle, the headframe, the stairs, is
// src/sim/rudnik-works.ts. Nothing here on the watchtower's ground, whose own crate and barrel keep their numbers.

import { isRudnik } from './rudnogorsk';
import type { Town } from './towns';
import type { TownThing } from './zavod';

const PI = Math.PI, Q = PI / 2;
type P = [number, number];
const put = (kind: string, x: number, z: number, rot = 0, more: Partial<TownThing> = {}): TownThing => ({ kind, x, z, rot, ...more });
/** a run of fence panels from corner to corner, every 2 m, some gone (`gone`, by number), no two quite in line */
function fence(kind: string, pts: P[], gone: number[] = []): TownThing[] {
  const out: TownThing[] = [];
  let n0 = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2)), dx = (bx - ax) / len, dz = (bz - az) / len, step = len / n;
    for (let i = 0; i < n; i++, n0++) if (!gone.includes(n0)) out.push(put(kind, ax + dx * (i + 0.5) * step, az + dz * (i + 0.5) * step, Math.atan2(-dz, dx) + ((n0 * 5) % 3 - 1) * 0.04));
  }
  return out;
}

const THINGS: Record<string, TownThing[]> = {
  Rudnogorsk: [
    // THE SQUARE: the first cart on its plinth (src/world/rudnik/town-bits.ts), benches about it, its lamp
    put('ore_cart', -1972, -337.4, 0, { y: 13.32 }), put('painted_wooden_bench', -1975.6, -336.8, -Q), put('painted_wooden_bench', -1968.4, -337.8, Q), put('lamp_pole', -1965.6, -340.4, 0), put('Barrel_01', -1963.6, -330.4, 0.2), put('barrel_03', -1962.9, -331.2, 0),
    // (its edges: a wreck and what was tipped by it, drums by the shop, bins, boxes gone soft)
    put('covered_car', -1981.2, -334.4, 0.12), put('uaz_469', -1964.6, -326.6, 2.5), put('metal_trash_can', -1983.6, -346.8, 0.06), put('trashbag', -1982.2, -347.4, 0.4), put('trashbag', -1982.8, -346.2, 1.9), put('cardboard_box_01', -1984.8, -347.6, 0.7),
    put('barrel_03', -1964.2, -330.8, 0.8), put('Barrel_01', -1965.4, -329.4, 1.1), put('old_tyre', -1979.4, -331.2, 0.6), put('dead_tree_trunk_02', -1969.8, -326.4, 0.5), put('wooden_crate_01', -1964.8, -331.8, 0.5), put('painted_wooden_bench', -1964.6, -346.6, 0.08),
    put('trashbag', -1947.4, -351.4, 0.8), put('metal_trash_can', -1954.6, -340.4, 0.02), put('cardboard_box_01', -1956.8, -340.2, 0.9), put('wooden_crate_01', -1959.2, -340.0, 0.2), put('old_tyre', -1941.6, -340.6, 1.4), put('pirozhok_wreck', -1937.2, -347.6, 0.9), put('tree_stump_01', -1999.6, -352.2, 0.4),
    // THE STREET, end to end: its lamps down the south side; carts, stacks and what never drove off, each something to get behind
    put('lamp_pole', -2003.6, -345.6, 0), put('lamp_pole', -1983.2, -340.6, 0), put('lamp_pole', -1947.8, -340.4, 0), put('lamp_pole', -1931.6, -343.2, 0), put('lamp_pole', -1912.6, -348.4, 0),
    put('zil_wreck', -2003.4, -347.4, 1.2), put('pirozhok_wreck', -1965.4, -347.4, 1.72), put('firewood_stack', -1985.4, -349.8, Q + 0.05), put('ore_cart', -1949.2, -341.6, 0.5), put('Barrel_01', -1952.4, -348.9, 0.4), put('barrel_03', -1953.2, -348.7, 0), put('timber_stack', -1936.6, -342.4, 0.24),
    put('tractor_wreck', -1922.6, -347.2, 2.2), put('log_pile', -2008.6, -349.6, 1.2), put('firewood_stack', -1939.8, -352.9, 0.06), put('old_tyre', -1933.6, -353.6, 0.3), put('old_tyre', -1932.8, -353.2, 1.3), put('scrap_pile', -1918.6, -321, 0.8), put('Barrel_01', -1910.6, -340.2, 0),
    put('painted_wooden_bench', -1995.6, -340.4, 0.03), put('painted_wooden_bench', -1963.2, -349.9, PI),
    // yards behind and beside, their fences to the street and not a straight one among them
    ...fence('fence_grey', [[-1949.4, -329.6], [-1949, -321.4], [-1961.6, -320.8], [-1962.4, -327]], [2, 7]), ...fence('fence_grey', [[-1936.6, -339.6], [-1936, -329.4], [-1941.4, -326.6], [-1948.6, -327.6]], [3]),
    ...fence('fence_grey', [[-1939.6, -354.6], [-1937.6, -355], [-1937.4, -366.4], [-1946.6, -368]], [4, 8]), ...fence('fence_grey', [[-1924.6, -356], [-1923.2, -358.4], [-1923, -370.2], [-1911.6, -371.4], [-1910.8, -358.6]], [0, 6, 12]),
    ...fence('fence_grey', [[-1986.4, -360.6], [-1985.8, -365.4]]), ...fence('fence_grey', [[-1998.6, -366.6], [-1992.4, -369.8]], [1]), ...fence('fence_grey', [[-1913.6, -339], [-1910, -345.8]], [1]),
    put('firewood_stack', -1996.6, -362, 0.35), put('log_pile', -1943.4, -365.4, 0.1), put('firewood_stack', -1914.6, -368.8, 0.1),
    // the benches: what was carried down and never up again
    put('Barrel_01', -1987.3, -388.6, 0, { y: 6.02 }), put('firewood_stack', -1955.4, -388.8, 0.02, { y: 6.02 }), put('barrel_03', -1943.2, -388.2, 0, { y: 6.02 }), put('timber_stack', -1920.6, -387.9, Q + 0.04, { y: 7.42 }), put('ore_cart', -1984.4, -403.8, 0.3, { y: -1.38 }), put('firewood_stack', -1951.6, -402.6, Q, { y: -1.38 }), put('log_pile', -1932.4, -404.4, 0.03, { y: -1.38 }), put('Barrel_01', -1918.2, -401.6, 0, { y: -1.38 }),
    // the corral by the stable, the river side of it broken
    ...fence('fence_grey', [[-1983, -417.4], [-1986.4, -421], [-1986, -431], [-1975, -432.4], [-1964.6, -431.4], [-1964, -420.6], [-1967.6, -417.2]], [3, 9, 14]),
    put('ore_cart', -1960.4, -411.4, 0.2), put('pirozhok_wreck', -1922.6, -434, 1.2), put('firewood_stack', -1905.6, -441, 0.1), put('Barrel_01', -1904.4, -433.6, 0),
  ],
  Avtobaza: [
    // the truck stop: the pump under its roof, what never drove off, the tyres
    put('fuel_station', -2003.4, -216, 0), put('zil_wreck', -2010.4, -226, 0.24), put('covered_car', -1999.6, -224.4, 1.2), put('uaz_469', -1998.6, -207.6, Q + 0.2),
    put('old_tyre', -2004, -229.4, 0.2), put('old_tyre', -2004.9, -230, 1.2), put('Barrel_01', -1995.4, -228.2, 0.2), put('Barrel_01', -1994.6, -228.8, 0), put('metal_jerrycan_green', -2004.2, -210.8, 0.6),
    put('concrete_road_barrier', -2012.6, -205.4, Q), put('concrete_road_barrier', -2012.8, -207.4, Q + 0.05), put('lamp_pole', -2011, -213, Q), put('lamp_pole', -1981, -262, Q), put('lamp_pole', -1969.6, -315, Q),
    ...fence('fence_grey', [[-1957.4, -266], [-1955, -279], [-1967, -284.6]], [3, 8]), put('firewood_stack', -1959.4, -277.6, 0.3), put('log_pile', -1976.6, -271, 0.2),
  ],
  // (the trestle: a car left on it here and there, the only thing to get behind out there but for the sheets on its rails)
  Estakada: [],
  Rudnik: [
    put('timber_stack', -2072.4, -537.2, 0.1), put('timber_stack', -2084, -549.4, 1.5), put('log_pile', -2084, -546, 0.2), put('ore_cart', -2069.6, -546, 1.4), put('rope_coil_hemp', -2047.4, -573.4, 0.4),
    put('Barrel_01', -2070.6, -551.4, 0), put('Barrel_01', -2071.2, -550.6, 0.4), put('scrap_pile', -2047.6, -583.4, 0.2), put('zil_wreck', -2056.6, -562.6, 0.9), put('crate_big', -2049.4, -541.2, 0.2), put('crate_big', -2048.4, -542.4, 0.7),
    put('firewood_stack', -2019.6, -573.4, 0.25), put('tractor_wreck', -1998.4, -558.6, 0.4), put('lamp_pole', -2059.6, -565.6, 0), put('lamp_pole', -2024.6, -588, 0), put('lamp_pole', -1992, -560.4, 0),
    // cars on the ore line and on the trestle; two under the bins; what the adit was left with
    put('ore_cart', -2050.4, -550.95, 0.06, { y: 14.24 }), put('ore_cart', -2067.1, -455.6, Q, { y: 14.28 }), put('ore_cart', -2067.1, -434.4, Q, { y: 14.28 }), put('ore_cart', -2014.6, -506.6, 0.02, { y: -2.62 }), put('ore_cart', -2009.4, -506.6, -0.01, { y: -2.62 }),
    put('ore_cart', -2047.4, -525.5, 0.1, { y: -2.46 }), put('wooden_military_crate', -2051.2, -526.5, 0.12, { y: -2.5 }), put('Barrel_01', -2027.8, -533.8, 0.3, { y: -2.5 }), put('ore_cart', -2012.4, -551, 0, { y: 13.04 }),
  ],
  Podnozhye: [put('timber_stack', -1961, -512.4, Q), put('firewood_stack', -1981.6, -497.4, 0.1), put('Barrel_01', -1999.6, -505.4, 0), put('barrel_03', -1945.4, -502, 0.3)],
};

/** a town's things out of doors, in its own frame (its rot is none) */
export const rudnikThings = (t: Town): TownThing[] => (isRudnik(t) ? (THINGS[t.name] ?? []).map((q) => ({ ...q, x: q.x - t.x, z: q.z - t.z })) : []);
