// THE CAMPS OF TENTS (2026-12-28; the owner's note in the game, over the army's camp: "we should update all the towns
// and make them more dynamic, this grid cell formation can get boring quickly"). The army's camp stood as four tents two
// and two either side of a lane. Now it lies as its ground does: a track in off the west road past a gate, round a trodden
// loop with the fire in it, tents turned to it each its own way under the rise, a trench along the wood it was dug in
// against, a shorter one by the gate, a mat for helicopters up the slope; and what came of it: one tent burnt, one down,
// one half down. The four tents and the tower keep their numbers and their order (they are the first map's: see LAYOUT in
// src/world/worldgen/generate.ts), so do the twelve things about them (src/world/buildings.ts); all else is laid last.
// Pure numbers in the world's own measure, the same for the game and the server. The other camps' layouts are with
// their places: src/sim/outposts.ts, src/sim/desert.ts.

import { DOLINA_THINGS, DOLINA_YARDS } from './dolina';
import type { Town } from './towns';
import type { TownThing } from './zavod';

type P = [number, number];
const Q = Math.PI / 2;
/** the camp's middle and the way its first layout looked (generate.ts: its site's frame) */
const AT = { x: -240, z: 5, rot: -Q };

/** its buildings, in the order they always had: what, where, which way its door looks */
const TENTS: ['tent' | 'tower', number, number, number][] = [
  ['tent', -224, -9.5, -1.27], ['tent', -224.5, 9, -1.83], ['tent', -238.5, 29.5, -2.94], ['tent', -262.5, -9, 1.27], ['tower', -269, -20, 0.93],
];
/** and the things about them, likewise: a turn only where the thing had one of its own */
const ABOUT: [string, number, number, number?][] = [
  ['stone_fire_pit', -243, 3], ['weapons_case', -228.9, -12.6], ['wooden_military_crate', -240.2, 9.6], ['old_military_crate@0', -229.6, -3.8], ['Barrel_01', -258.4, 9.6], ['barrel_03', -257.1, 10.8], ['crate_big', -242, 8.2],
  ['concrete_road_barrier', -238.9, -30.4, 0.1], ['concrete_road_barrier', -240.6, -30, 0.28], ['concrete_road_barrier', -234.4, -24.3, -0.14], ['old_tyre', -254.6, -1.6], ['dry_branches_medium_01', -244.9, 5.4],
];
/** both as the site's own frame has them: how far to its right, how far forward, turned how much */
const inSite = (x: number, z: number): P => [z - AT.z, AT.x - x];
export const ARMY_LAYOUT = TENTS.map(([type, x, z, rot]) => [type, ...inSite(x, z), rot - AT.rot] as ['tent' | 'tower', number, number, number]);
export const ARMY_ABOUT = ABOUT.map(([kind, x, z, rot]) => [kind, ...inSite(x, z), ...(rot === undefined ? [] : [rot - AT.rot])] as [string, number, number, number?]);

/** the ground's: the track in and its loop, the trenches (which side their spoil is thrown to), the mat */
export const ARMY = {
  name: 'ArmyCampLines',
  track: [[-227, -59], [-229, -50], [-233, -42], [-236.5, -33], [-237.5, -26], [-236, -16]] as P[],
  loop: [[-236, -16], [-231, -6], [-230.5, 6], [-235, 16], [-243, 19.5], [-251, 14], [-253.5, 4], [-250, -6], [-243, -13], [-236, -16]] as P[],
  trenches: [
    { line: [[-213.5, -17], [-210.5, -9], [-214, -1], [-210.5, 8], [-214.5, 16], [-211.5, 24], [-215.5, 33], [-222, 40]] as P[], out: 1 },
    { line: [[-248, -31.5], [-254, -33.5], [-260.5, -31.5], [-266.5, -34]] as P[], out: -1 },
  ],
  /** how deep a trench is, half its floor, half its mouth */
  deep: 1.45, floor: 0.6, half: 2.3,
  mat: { x: -251, z: 47, y: 3.1, r: 8.6, out: 6, rot: 0.32 },
  /** the way up to it, in boards; and the boards from the command tent's door */
  boards: [[[-243.6, 20.6], [-245.6, 27], [-247.2, 33], [-248.6, 38.4]], [[-228.6, -8], [-231.6, -7]]] as P[][],
  /** trodden bare: x, z, how far */
  worn: [[-243, 3, 6.5], [-229.5, -8, 4], [-230, 7.6, 4], [-239.5, 23.6, 4.5], [-257.2, -7.4, 4], [-258, 8, 4], [-234.6, 21.6, 3.5], [-243.4, -27.4, 3]] as [number, number, number][],
  /** the tents that no longer stand: what, where, turned how, let into the ground how much */
  fallen: [['tent_burnt', -252, -21, 0.35, -0.06], ['tent_flat', -262, 26, 0.6, -0.08], ['tent_down', -222.6, 26.4, -1.75, -0.08]] as [string, number, number, number, number][],
  /** the gate's pole; the wooden knife-rests strung with wire; the command tent's mast; the mat's wind sock */
  gate: { a: [-240.3, -26.6] as P, b: [-234.9, -26.4] as P },
  rests: [[-232.4, -28.6, 0.16], [-229, -27.5, -0.3], [-241.6, -36.4, 1.15]] as [number, number, number][],
  mast: [-218, -4.4] as P, sock: [-239.8, 45.6] as P,
};

/** the bags along a trench's outer lip: on its spoil, two to a stretch, some gone */
function parapet({ line, out }: (typeof ARMY.trenches)[number], gone: number[]): [number, number, number][] {
  const list: [number, number, number][] = [];
  for (let k = 0, n = 0; k + 1 < line.length; k++) for (const t of [0.32, 0.7]) {
    if (gone.includes(n++)) continue;
    const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, off = 2.75 * out;
    list.push([ax + (bx - ax) * t + uz * off, az + (bz - az) * t - ux * off, Math.atan2(-uz, ux) + 0.09 * Math.sin(n * 7.3)]);
  }
  return list;
}

const put = (kind: string, x: number, z: number, rot: number, up?: number): TownThing => ({ kind, x: x - AT.x, z: z - AT.z, rot, ...(up ? { up } : {}) });
const bags = (list: [number, number, number][]) => list.map(([x, z, rot]) => put('sandbag_wall', x, z, rot));
const ARMY_THINGS: TownThing[] = [
  ...bags(parapet(ARMY.trenches[0], [2, 5, 6, 11, 13])), ...bags(parapet(ARMY.trenches[1], [3])),
  // (the gun's nest by the gate, open to the camp; the fuel's bay)
  ...bags([[-243.4, -29.3, 0.03], [-245.4, -27.5, Q + 0.05], [-241.4, -27.2, Q - 0.08], [-261.2, 8.4, Q], [-258.6, 12.6, 0.06], [-258.8, 5.1, -0.05]]),
  put('Barrel_01', -259.5, 8.3, 0.4), put('Barrel_01', -258.8, 7.4, 1.9), put('Barrel_01', -259.6, 9.4, 2.7), put('metal_jerrycan_green', -256.8, 8.9, 0.7), put('metal_jerrycan_green', -256.6, 9.5, 1.3), put('metal_jerrycan_green', -257.6, 7.2, 2.6),
  // (the stores: cases stacked in the open where the lorry was unloaded)
  put('old_military_crate', -239, 11.2, 0.3), put('old_military_crate', -239, 11.2, 0.36, 0.3), put('old_military_crate', -239, 11.2, 0.2, 0.6), put('old_military_crate', -241.4, 11.5, 1.8), put('wooden_military_crate', -239.6, 12.8, -0.4), put('crate_big', -243.2, 9.1, 0.5),
  put('zil_wreck', -258.4, 0.7, 0.24), put('uaz_469', -228.2, -18.4, 0.5),
  // (about the fire; the cook's table)
  put('dead_tree_trunk', -243.3, 0.7, 0.15), put('dead_tree_trunk', -245.6, 2.8, 1.45), put('painted_wooden_stool', -241.1, 4.2, 0.7), put('WoodenTable_01', -234.4, 22.6, 0.25), put('painted_wooden_stool', -233, 23.4, 1.2), put('fire_drum', -232.4, 20.9, 0.6),
  put('portable_generator', -218.9, -15.4, 0.5), put('fire_drum', -247, -23.6, 1.1),
  // (thrown out of the tents that came down, and what is left in the burnt one)
  put('bed_cot', -256.6, 21.8, 0.7), put('field_bag', -257.2, 24.6, 1.4), put('sleeping_bag', -255.6, 26.6, 0.5), put('bed_cot', -229.4, 25.2, -0.5), put('field_bag', -228.2, 28.8, 2.2), put('wooden_military_crate', -229, 30.6, 0.9),
  put('bed_cot', -253.4, -20.2, 0.42), put('bed_cot', -250.7, -22.4, 0.2),
  // (at the mat's edge, landed and never fetched)
  put('crate_big', -242.6, 41.8, 0.4), put('crate_big', -243.9, 42.7, 0.9), put('weapons_case', -242.4, 43.4, 1.2),
];

/** laid as a part of the camp (and of the village: src/sim/dolina.ts), the last of the map's towns: nothing before it is renumbered, and the maps name it once */
export const CAMPS: Town[] = [{ name: ARMY.name, x: AT.x, z: AT.z, pad: [2, 2], rot: 0, asIs: true, part: 'Army Camp' }, DOLINA_YARDS];
export const CAMP_THINGS: Record<string, TownThing[]> = { [ARMY.name]: ARMY_THINGS, [DOLINA_YARDS.name]: DOLINA_THINGS };

/** places for things out of doors: in the trenches, the burnt tent, about the ones that fell, the fuel's bay, the mat */
export const campPlaces = (): { x: number; z: number; usage: 'Military'[]; at: string; tier: 2 }[] =>
  ([[-252.6, -18.9], [-250.9, -20.6], [-257.4, 23.2], [-228.6, 26.9], [-212.1, -5.1], [-212.4, 12.2], [-213.4, 28.4], [-257.2, -32.5], [-243.4, -27.3], [-257.4, 8.2], [-244.6, 44]] as P[]).map(([x, z]) => ({ x, z, usage: ['Military'], at: `${ARMY.name.toLowerCase()}_0`, tier: 2 }));

/** a fallen tent anywhere: what, where, turned how, let into the ground how much */
export type Fallen = [string, number, number, number, number];
const fell = (t: { x: number; z: number; rot: number }, list: Fallen[]): Fallen[] => list.map(([kind, x, z, rot, up]) => [kind, t.x + x * Math.cos(t.rot) + z * Math.sin(t.rot), t.z - x * Math.sin(t.rot) + z * Math.cos(t.rot), rot + t.rot, up]);
/** the small camps' of the west, each in its place's own frame (src/sim/outposts.ts, src/sim/desert.ts): one tent or two that the wind or a fire had */
export const FALLEN: Record<string, Fallen[]> = {
  [ARMY.name]: ARMY.fallen,
  Kolodets: fell({ x: -3330, z: -575, rot: 0.1 }, [['tent_flat', -23, -5.4, 1.2, -0.08]]),
  Kemping: fell({ x: -3505, z: 285, rot: 0 }, [['tent_down', -7.6, 16.4, 2.7, -0.08], ['tent_flat', 6.8, -19.6, 0.5, -0.08]]),
  Brod: fell({ x: -2890, z: -362, rot: -0.15 }, [['tent_burnt', 16.4, 13.6, 0.45, -0.06]]),
  Lager: fell({ x: -3285, z: 392, rot: -0.1 }, [['tent_down', 14.6, -21.4, 0.3, -0.08]]),
};

/** where a body may stand up on what is laid here: for the server, rings of ground (x, z, metres) */
export const campPerches = (): [number, number, number][] => Object.values(FALLEN).flat().map(([, x, z]) => [x, z, 6]);
