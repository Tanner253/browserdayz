// Lipki, the woodcutters' hamlet in the birch woods (2026-10-16, reworked): where its houses and what lies about them
// stand. Pure numbers, the same for the game and the server; in Lipki's own frame (x east, z south of its middle).
// The owner, of the first pass: "i am underhwlemed and not impressed witht he layouts. we want dyanmic gampelaty".
// It was five log houses far apart round an empty green. Now: one muddy lane winding in from the north, the houses
// along both sides of it, each in a picket-fenced front garden with a gate on the lane (the fences make alleys, the
// gardens cover, the lane a shooting alley); wood stacked behind each house; at the lane's end the sawmill's yard, its
// log stacks laid end to end as the walls of a maze; the chapel on a knoll over the lane; three high seats at
// the wood's edge watching the ways in.

import type { Town, TownGround, TownSpot } from './towns';
import type { TownThing } from './zavod';

const PI = Math.PI, Q = PI / 2;

export const LIPKI: Town = { name: 'Lipki', x: -1180, z: 350, pad: [60, 100], rot: 0 };

/** where the lane swings to, one side and the other (south, east): eased between them */
const BENDS: [number, number][] = [[-104, 2], [-84, 6], [-50, -9], [0, 10], [34, -5], [58, -8]];
/**
 * The lane's middle so far south, and which way it runs there (0 due south). It was all but straight, with a house
 * every eleven metres down both sides; since 2026-12-28 it winds, and the houses turn with it and keep no one line
 * (the owner, of the towns: "make them more dynamic, this grid cell formation can get boring quickly").
 */
function lane(z: number) {
  const k = Math.max(0, Math.min(BENDS.length - 2, BENDS.findIndex(([at]) => at >= z) - 1)), [z0, x0] = BENDS[k], [z1, x1] = BENDS[k + 1], u = Math.max(0, Math.min(1, (z - z0) / (z1 - z0)));
  return { x: x0 + (x1 - x0) * (1 - Math.cos(PI * u)) / 2, turn: Math.atan(((x1 - x0) * PI * Math.sin(PI * u)) / (2 * (z1 - z0))) };
}

/** a house along the lane: which side (-1 west, +1 east), how far south, what kind; how far its front stands from the lane's middle, how much it is turned out of square to it */
const HOUSES: { side: -1 | 1; z: number; type: 'izba' | 'izba_two'; front: number; turn: number }[] = [
  { side: -1, z: -62, type: 'izba', front: 11.5, turn: 0.07 }, { side: 1, z: -70, type: 'izba_two', front: 9.5, turn: -0.05 },
  { side: -1, z: -45, type: 'izba_two', front: 13.5, turn: -0.1 }, { side: 1, z: -28, type: 'izba', front: 12, turn: 0.08 },
  { side: -1, z: -23, type: 'izba', front: 9, turn: 0.05 }, { side: 1, z: -11, type: 'izba', front: 14, turn: -0.1 },
  { side: -1, z: -1, type: 'izba', front: 12.5, turn: 0.1 }, { side: 1, z: 12, type: 'izba_two', front: 10, turn: 0.06 },
];
/** the kinds' size (along their front, and deep) and where their front door's middle is (along the front, from its middle) */
const KIND = { izba: { w: 8, d: 6.5, door: -1.9 }, izba_two: { w: 9, d: 8, door: -1.1 } };
/** how far the lane's fences stand from its middle */
const FENCE_X = 4.5;
/** the knoll the chapel stands on: its middle, how far its foot reaches, how high its top, how wide its level top */
export const KNOLL = { x: -38, z: 30, r: 24, h: 3.5, top: 7 };

/**
 * A house and its garden are planned as if the lane ran straight past them, x across it and z down it, and set down
 * where it does run: where the house's middle is, which way it faces (its front to the lane), the z of its door, and
 * what sets a thing of its garden (`lay`) or by the house itself (`by`: across it, back from its middle) in the town's frame.
 */
function house(h: (typeof HOUSES)[number]) {
  const k = KIND[h.type], L = lane(h.z), c = Math.cos(L.turn), s = Math.sin(L.turn);
  const at = (x: number, z: number): [number, number] => [L.x + x * c + (z - h.z) * s, h.z - x * s + (z - h.z) * c];
  const lay = (t: TownThing): TownThing => { const [x, z] = at(t.x, t.z); return { ...t, x, z, rot: t.rot + L.turn }; };
  // (the west side faces east, a quarter turn; the east side west)
  const [x, z] = at(h.side * (h.front + k.d / 2), h.z), rot = (h.side < 0 ? Q : -Q) + L.turn + h.turn, rc = Math.cos(rot), rs = Math.sin(rot);
  const by = (kind: string, across: number, back: number): TownThing => ({ kind, x: x + across * rc - back * rs, z: z - across * rs - back * rc, rot: rot - Q });
  return { x, z, rot, door: h.z + h.side * k.door, k, at, lay, by };
}

export function lipkiBuildings(): TownSpot[] {
  return [
    ...HOUSES.map((h) => {
      const { x, z, rot } = house(h);
      return { type: h.type, x, z, rot };
    }),
    // (its door, in the gable end on its own left, to the east: the path up from the lane)
    { type: 'chapel', x: KNOLL.x, z: KNOLL.z, rot: PI },
    // (the shed's open front to the yard south of it)
    { type: 'sawmill', x: 10, z: 50, rot: 0 },
    { type: 'tower', x: -46, z: -88, rot: 0.6 },
    { type: 'tower', x: 42, z: -30, rot: -Q },
    { type: 'tower', x: 34, z: 96, rot: PI },
  ];
}

/** a run of 2 m fence panels from a to b, with gaps (metres along it, from a: [from, to]) where a gate is left open */
function fence(kind: string, a: [number, number], b: [number, number], gaps: [number, number][] = []): TownThing[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 2)), step = len / n;
  const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, rot = Math.atan2(-dz, dx), out: TownThing[] = [];
  for (let k = 0; k < n; k++) {
    const m = (k + 0.5) * step;
    if (gaps.some(([g0, g1]) => m > g0 && m < g1)) continue;
    out.push({ kind, x: a[0] + dx * m, z: a[1] + dz * m, rot });
  }
  return out;
}

export function lipkiThings(): TownThing[] {
  const out: TownThing[] = [];
  HOUSES.forEach((h, n) => {
    const { door, k, lay, by } = house(h), s = h.side, half = k.w / 2 + 1.0, garden: TownThing[] = [];
    const kind = n % 3 === 1 ? 'fence_white' : 'fence_grey';
    // the front garden: along the lane with its gate at the door, and down each side to the house's front
    garden.push(...fence(kind, [s * FENCE_X, h.z - half], [s * FENCE_X, h.z + half], [[door - (h.z - half) - 1.1, door - (h.z - half) + 1.1]]));
    for (const e of [-half, half]) garden.push(...fence(kind, [s * FENCE_X, h.z + e], [s * (h.front + 0.2), h.z + e]));
    // what grows in it, on the side of the path away from the door (drawn only from near: see `far` where it is set down)
    const away = door > h.z ? -1 : 1, gx = s * (FENCE_X + 2.2), gz = h.z + away * 2.6;
    if (n % 2 === 0) for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) garden.push({ kind: (r + c + n) % 2 ? 'cabbage' : 'pumpkin', x: gx + s * r * 1.6, z: gz + away * c * 1.1, rot: (r * 3 + c) * 1.7 });
    else garden.push({ kind: 'Barrel_01', x: gx, z: gz, rot: 0 }, { kind: 'wooden_crate_01', x: gx + s * 1.2, z: gz + away * 0.4, rot: 0.4 });
    out.push(...garden.map(lay));
    // split wood stacked along the back wall, an arm's length off it
    out.push(by('firewood_stack', n % 2 ? 1.2 : -1.2, k.d / 2 + 0.95));
  });
  // the sawmill's yard: stacks of logs laid end to end as the walls of a maze, the ways between them turning. (Never
  // one on another: the owner, of a stack laid on a stack, "stacked and dont look right": its top is round, the
  // one on it floated.) A run of stacks from one end to the other, along x (`along`) or along z.
  const run = (x0: number, z0: number, n: number, along: boolean) => {
    for (let k = 0; k < n; k++) out.push({ kind: 'timber_stack', x: x0 + (along ? k * 5 : 0), z: z0 + (along ? 0 : k * 5), rot: (along ? Q : 0) + ((k * 7) % 3 - 1) * 0.03 });
  };
  run(-13.5, 64, 2, true); run(6.5, 64.5, 2, true);
  run(-18, 72.5, 2, false); run(-1.5, 75.5, 2, true); run(21, 72, 2, false);
  run(-11.5, 86, 2, true); run(8.5, 85.5, 2, true); run(27, 84, 1, false);
  out.push(
    { kind: 'dead_tree_trunk', x: -24, z: 60, rot: 0.3 }, { kind: 'dead_tree_trunk', x: 29, z: 66, rot: 1.9 }, { kind: 'tree_stump_01', x: 15, z: 92, rot: 0.8 },
    { kind: 'Barrel_01', x: 19.4, z: 57.4, rot: 0 }, { kind: 'wooden_crate_01', x: -2.2, z: 57.0, rot: 0.2 },
  );
  return out;
}

/** the lane, the sawmill's yard trodden bare, the paths up the knoll; the gardens' beds dug */
export const LIPKI_GROUND: TownGround = {
  yards: [[-24, 54, 32, 94]],
  lanes: [
    { line: Array.from({ length: 28 }, (_, k): [number, number] => [lane(-104 + k * 6).x, -104 + k * 6]), w: 5 },
    { line: [[lane(24).x, 24], [-10, 30], [-22, 27], [-32, 30]], w: 2.4 },
  ],
  beds: HOUSES.filter((_, n) => n % 2 === 0).map((h) => {
    const { door, at } = house(h), away = door > h.z ? -1 : 1, [x, z] = at(h.side * (FENCE_X + 3.4), h.z + away * 3.3);
    return [x - 2.1, z - 1.8, x + 2.1, z + 1.8] as [number, number, number, number];
  }),
  mounds: [[KNOLL.x, KNOLL.z, KNOLL.r, KNOLL.h, KNOLL.top]],
};

