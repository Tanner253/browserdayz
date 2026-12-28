// A base the new map has put something through is moved whole to open ground near by. The owner, 2026-12-28: "make sure
// player bases are not ruined or deleted. if a current playerbase is where a new object or building will go in the after
// update then we need to copy/paste their base to a open area nearby so they still have their base and all their items".
// Done once, as what was kept from the map before is read back (keep.ts), before anything of it is laid out: a base is
// a place and a turn with its pieces measured from it (src/sim/build/bases.ts), so the whole of it, its locks, its
// claim and what is in its boxes, goes by changing the place. Whoever slept in it, and whatever lay in it, goes with
// it. A base nothing new stands in stays to the centimetre where it was; one there is no room for anywhere is left
// standing and said loudly; none is ever dropped. Its owners are told where it went when they next come in.

import { LIMITS, type KeptBase, heard } from '../src/sim/build/bases';
import { noBuilding, wetAt } from '../src/sim/build/land';
import { CELL, FOUND, FREE, PIECES } from '../src/sim/build/pieces';
import { angleOf, cornersOf, toWorld, type Base } from '../src/sim/build/snap';
import type { Waters } from '../src/sim/water';
import { BUILDING_FOOTPRINT, type BuildingType } from '../src/world/worldgen';
import { roundClear } from './walls';

export interface Ground {
  groundAt: (x: number, z: number) => number;
  water?: Waters;
  places: { x: number; z: number; radius: number; name?: string }[];
  buildings: { type: BuildingType; x: number; z: number; rot: number }[];
  spawns: { x: number; z: number }[];
  /** the trunks and the rocks within so far of a place */
  solids: (x: number, z: number, within: number) => { x: number; z: number; r: number }[];
  /** whether this release changed the map within so far of a place (server/changed-cells.json); none known: anywhere may be */
  changed?: (x: number, z: number, within: number) => boolean;
}
/** where a base went: by how much, and the ground it stood on */
export interface Move { id: number; owner: string; members: string[]; dx: number; dy: number; dz: number; at: number; pieces: [number, number, number][] }

/** how far from where it stood a place is looked for, and how finely, metres */
const FAR = 1500, STEP = 6;
/** what lies within so far of a piece is in the base, and goes with it */
const IN = 2.6;

/** every piece's place in the world, were the base moved by so much */
const placed = (b: Base, dx = 0, dy = 0, dz = 0) => [...b.pieces.values()].map((p) => {
  const [x, y, z] = toWorld(b, p.x, p.y, p.z);
  return { p, x: x + dx, y: y + dy, z: z + dz };
});
/** the ground under what stands on it: each foundation at its corners and its middle, each high wall at its ends, against its foot */
function footing(b: Base, g: Ground, dx: number, dz: number) {
  const out: { free: boolean; foot: number; ground: number }[] = [];
  for (const p of b.pieces.values()) {
    const K = PIECES[p.k];
    if (!K.ground && K.role !== 'free') continue;
    const half = (K.long ?? CELL) / 2;
    const pts: [number, number][] = K.ground ? [...cornersOf(K.shape!, p.x, p.z, p.r), [p.x, p.z]] : [-1, 0, 1].map((e) => [p.x + e * half * Math.cos(angleOf(p.r)), p.z - e * half * Math.sin(angleOf(p.r))]);
    for (const [lx, lz] of pts) {
      const [x, , z] = toWorld(b, lx, 0, lz);
      out.push({ free: !K.ground, foot: p.y, ground: g.groundAt(x + dx, z + dz) });
    }
  }
  return out;
}
/** how high the base's frame may stand there, or null: its ground is not level enough for it. @param slack more than laying it by hand allows (for one already standing) */
function stand(b: Base, g: Ground, dx: number, dz: number, slack = 0): { least: number; most: number } | null {
  let least = -Infinity, most = Infinity;
  for (const f of footing(b, g, dx, dz)) {
    least = Math.max(least, f.ground - f.foot - (f.free ? FREE.rise : FOUND.rise) - slack);
    most = Math.min(most, f.ground - f.foot + (f.free ? FREE.skirt - 0.1 : FOUND.skirt + FOUND.deep) + slack);
  }
  return least <= most ? { least, most } : null;
}
/** what stands on the ground is kept so clear of a trunk or a rock, as it is when laid by hand (Bases.check); null: it stands on none */
const roomFor = ({ k }: { k: string }) => {
  const K = PIECES[k];
  return K.ground || K.role === 'free' || K.role === 'steps' ? Math.max(K.ground && K.shape === 'sq' ? 2.1 : 1.5, (K.long ?? 0) / 2) : null;
};
/** a solid of the map's at a piece: across its cell at three heights, and over it */
function solidAt(x: number, y: number, z: number, wide: number, clear: typeof roundClear) {
  if (!clear([x, y + 0.4, z], [x, y + 7, z]) || !clear([x, y + 7, z], [x, y + 0.4, z])) return true;
  for (const up of [0.6, 1.6, 2.6]) for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI, u = Math.cos(a) * wide, v = Math.sin(a) * wide;
    if (!clear([x - u, y + up, z - v], [x + u, y + up, z + v]) || !clear([x + u, y + up, z + v], [x - u, y + up, z - v])) return true;
  }
  return false;
}
const inFootprint = (g: Ground, x: number, z: number, by: number) => g.buildings.some((b) => {
  const f = BUILDING_FOOTPRINT[b.type];
  if (!f || Math.abs(b.x - x) > 60 || Math.abs(b.z - z) > 60) return false;
  const dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot);
  return Math.abs(dx * c - dz * s) < f[0] / 2 + by && Math.abs(dx * s + dz * c) < f[1] / 2 + by;
});

/** what of the new map stands in a base as it is, or null */
export function through(b: Base, g: Ground, clear = roundClear): string | null {
  const all = placed(b);
  if (g.changed && !all.some((q) => g.changed!(q.x, q.z, 3))) return null;
  const wet = wetAt(g.water, g.groundAt), level = stand(b, g, 0, 0, 0.35);
  if (!level || b.oy < level.least || b.oy > level.most) return 'the ground';
  for (const { p, x, y, z } of all) {
    if (g.changed && !g.changed(x, z, 3)) continue;
    if (inFootprint(g, x, z, 2)) return 'a building';
    if (wet(x, z)) return 'water';
    // (nearer by more than a hair than it could be laid)
    const room = roomFor(p);
    if (room !== null && g.solids(x, z, room - 0.3).length) return 'a tree or a rock';
    if (solidAt(x, Math.max(y, g.groundAt(x, z)), z, 1.3, clear)) return 'a wall';
  }
  return null;
}

/** the nearest open ground the whole of a base can stand on as it stands now, laid as by hand; null: none within FAR */
export function openGround(b: Base, g: Ground, others: { x: number; z: number }[], clear = roundClear): { dx: number; dy: number; dz: number } | null {
  const all = placed(b), wet = wetAt(g.water, g.groundAt), why = (x: number, z: number) => noBuilding(x, z, g.places, g.buildings, g.spawns, wet);
  const feet = all.filter((q) => roomFor(q.p) !== null);
  const wide = Math.max(...all.map((q) => Math.hypot(q.x - b.ox, q.z - b.oz)));
  for (let r = STEP; r <= FAR; r += STEP) for (let k = 0, n = Math.max(8, Math.round((r * Math.PI * 2) / (STEP + r / 40))); k < n; k++) {
    const a = (k / n) * Math.PI * 2, dx = Math.cos(a) * r, dz = Math.sin(a) * r;
    if (why(b.ox + dx, b.oz + dz)) continue;
    if (others.some((o) => Math.hypot(o.x - b.ox - dx, o.z - b.oz - dz) < wide + LIMITS.apart + CELL)) continue;
    const level = stand(b, g, dx, dz);
    if (!level) continue;
    if (all.some((q) => why(q.x + dx, q.z + dz))) continue;
    if (feet.some((q) => g.solids(q.x + dx, q.z + dz, roomFor(q.p)! + 0.1).length)) continue;
    // (its lowest floor a hand over the highest ground under it, as a first foundation is laid; if it cannot, as low as it goes)
    const oy = Math.min(level.most, level.least + FOUND.rise + FOUND.lift);
    if (all.some((q) => solidAt(q.x + dx, Math.max(q.y - b.oy + oy, g.groundAt(q.x + dx, q.z + dz)), q.z + dz, 2.2, clear))) continue;
    return { dx, dy: oy - b.oy, dz };
  }
  return null;
}

/**
 * Every kept base looked at, and each the new map stands in moved. The list given is left as it is.
 * @returns the bases as they are to be read back, and each move made
 */
export function rehome(kept: KeptBase[], g: Ground, now: number, clear = roundClear) {
  const moves: Move[] = [], stuck: { id: number; by: string }[] = [], bases = kept.map((k) => ({ k, b: heard(k) }));
  const all = () => bases.flatMap(({ b }) => (b ? placed(b).map(({ x, z }) => ({ x, z, id: b.id })) : []));
  const out = bases.map((q): KeptBase => {
    const by = q.b && through(q.b, g, clear);
    if (!q.b || !by) return q.k;
    const b = q.b, to = openGround(b, g, all().filter((o) => o.id !== b.id), clear);
    if (!to) return stuck.push({ id: b.id, by }), q.k;
    moves.push({ id: b.id, owner: b.owner, members: b.claim?.members.map((m) => m.pid) ?? [], ...to, at: now, pieces: placed(b).map(({ x, y, z }) => [x, y, z]) });
    // (to the millimetre the save keeps: and the next base is set clear of where this one went)
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    Object.assign(b, { ox: r3(b.ox + to.dx), oy: r3(b.oy + to.dy), oz: r3(b.oz + to.dz) });
    return [q.k[0], b.ox, b.oy, b.oz, ...q.k.slice(4)] as unknown as KeptBase;
  });
  return { bases: out, moves, stuck, looked: bases.length };
}

/** a place that was in a base that moved, where it is now; null: it was in none */
export function carried(moves: Move[], x: number, y: number, z: number): [number, number, number] | null {
  for (const m of moves) if (m.pieces.some(([px, py, pz]) => Math.hypot(px - x, pz - z) < IN && y > py - 1.5 && y < py + 4)) return [x + m.dx, y + m.dy, z + m.dz];
  return null;
}

const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
/** what its owners are told */
export const toldOf = (m: { dx: number; dz: number }) =>
  `The map has changed where your base stood. The whole of it, with everything in it, was moved ${Math.round(Math.hypot(m.dx, m.dz))} m ${WAYS[(Math.round((Math.atan2(m.dz, m.dx) / (Math.PI * 2)) * 8) + 8) % 8]} to open ground.`;
