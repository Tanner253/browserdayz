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
    // the square: the cart the shop's goods came on, benches at the club's wall, barrels
    put('ore_cart', -1968.6, -329.4, 0.5), put('painted_wooden_bench', -1984.4, -345.2, PI), put('painted_wooden_bench', -1981.6, -345.1, PI + 0.06), put('Barrel_01', -1966.2, -343.4, 0.2), put('barrel_03', -1965.5, -342.7, 0),
    put('firewood_stack', -1996.4, -365.4, Q + 0.1), put('firewood_stack', -1953.6, -350.4, Q - 0.2), put('log_pile', -2006.6, -343, 0.2), put('timber_stack', -1933.4, -338.6, Q + 0.4),
    put('covered_car', -1951.6, -346.6, 0.5), put('tractor_wreck', -1916, -338.4, -0.5), put('scrap_pile', -1931.4, -322.6, 0.8), put('old_tyre', -1934.6, -324, 0.3), put('Barrel_01', -1918.6, -333.4, 0),
    ...fence('fence_grey', [[-2006, -368], [-1998.6, -368.4]], []), ...fence('fence_grey', [[-1951, -319], [-1938, -317.6], [-1936.6, -322]], [2, 5]),
    ...fence('fence_grey', [[-1914, -356], [-1912, -368], [-1920, -370]], [4]),
    // the corral by the stable, the river side of it broken
    ...fence('fence_grey', [[-1983, -417.4], [-1986.4, -421], [-1986, -431], [-1975, -432.4], [-1964.6, -431.4], [-1964, -420.6], [-1967.6, -417.2]], [3, 9, 14]),
    put('firewood_stack', -1981.6, -409.8, Q), put('ore_cart', -1960.4, -411.4, 0.2),
    put('pirozhok_wreck', -1922.6, -434, 1.2), put('firewood_stack', -1905.6, -441, 0.1), put('Barrel_01', -1904.4, -433.6, 0),
  ],
  Avtobaza: [
    // the truck stop: the pump under its roof, what never drove off, the tyres
    put('fuel_station', -2003.4, -216, 0), put('zil_wreck', -2010.4, -226, 0.24), put('covered_car', -1999.6, -224.4, 1.2), put('uaz_469', -1997.2, -207.6, Q + 0.2),
    put('old_tyre', -2004, -229.4, 0.2), put('old_tyre', -2004.9, -230, 1.2), put('Barrel_01', -1995, -228.6, 0.2), put('Barrel_01', -1994.2, -229.2, 0), put('metal_jerrycan_green', -2004.2, -210.8, 0.6),
    put('concrete_road_barrier', -2012.6, -205.4, Q), put('concrete_road_barrier', -2012.8, -207.4, Q + 0.05), put('lamp_pole', -2011, -213, Q),
    ...fence('fence_grey', [[-1957.4, -266], [-1955, -279], [-1967, -284.6]], [3, 8]), put('firewood_stack', -1959.4, -277.6, 0.3), put('log_pile', -1976.6, -271, 0.2),
  ],
  Estakada: [],
  Rudnik: [
    put('timber_stack', -2079, -537.4, 0.1), put('timber_stack', -2074.6, -537, 0.06), put('log_pile', -2083.6, -543, 0.2), put('ore_cart', -2068.6, -546, 1.4), put('rope_coil_hemp', -2055.6, -577.4, 0.4),
    put('Barrel_01', -2069.8, -558.6, 0), put('Barrel_01', -2070.6, -558, 0.4), put('scrap_pile', -2047.6, -583.4, 0.2), put('zil_wreck', -2032.6, -562.6, 0.9), put('crate_big', -2047.4, -546.2, 0.2), put('crate_big', -2046.6, -547.6, 0.7),
    put('firewood_stack', -2016.6, -574, 0.25), put('tractor_wreck', -2000.4, -551, 0.4), put('lamp_pole', -2053, -541, 0),
  ],
  Podnozhye: [put('ore_cart', -1974, -506.6, 0.02, {}), put('timber_stack', -1961, -512.4, Q), put('firewood_stack', -1981.6, -501.4, 0.1), put('Barrel_01', -1999.6, -506.4, 0), put('barrel_03', -1945.4, -502, 0.3)],
};

/** a town's things out of doors, in its own frame (its rot is none) */
export const rudnikThings = (t: Town): TownThing[] => (isRudnik(t) ? (THINGS[t.name] ?? []).map((q) => ({ ...q, x: q.x - t.x, z: q.z - t.z })) : []);
