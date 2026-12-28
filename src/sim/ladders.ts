// The ladders that are part of the map and of nobody's base: up the wall of a building to its roof (RoofLadder), and up the
// two tall chimneys. The owner, on a
// note pinned to Priozerny's chimney (2026-12-28): "make this ladder usable and climable so you can snipe form the top". Where
// a chimney's ladder runs and how high its gallery is are said here once: the page draws them (src/world/stack-gallery.ts) and
// hangs a body on them (src/game/building/ladders.ts), the server knows by them that whoever is up there stands on something.

import { STACK } from './priozerny';
import { PRIOZERNY } from './priozerny-ground';

/**
 * A ladder's line in the world: where it stands, the way out from its rungs to whoever climbs it, its foot and top; how far
 * out from that line its rungs are (`proud`), and how far in, against the way out, the line has come by its top (`lean`: a
 * chimney is narrower the higher one gets, and its ladder keeps to it).
 */
export interface Rungs { x: number; z: number; nx: number; nz: number; y0: number; y1: number; proud?: number; lean?: number }

/** how far in from its foot a ladder's line is at a height */
export const leant = (l: Rungs, y: number) => (l.lean ? l.lean * Math.max(0, Math.min(1, (y - l.y0) / (l.y1 - l.y0))) : 0);

/** A ladder up the outside of a building to its roof: which wall, where along it (the building's own measure), how far out from the wall its foot stands (more where something runs along the wall's own foot) */
export interface RoofLadder { side: 'front' | 'back' | 'left' | 'right'; at: number; out?: number }
/** how far from the wall one is at its top: near enough that a step forward off it is a step onto the roof */
const ROOF_OUT = 0.2;

/** where one of them runs, on a building so placed, its roof so high (in the world) */
export function roofLadder(p: { x: number; z: number; rot: number }, half: readonly [number, number], l: RoofLadder, roof: number, ground: (x: number, z: number) => number): Rungs {
  const c = Math.cos(p.rot), s = Math.sin(p.rot), end = l.side === 'left' || l.side === 'right', way = l.side === 'front' || l.side === 'right' ? 1 : -1, out = l.out ?? ROOF_OUT;
  const lx = end ? way * (half[0] + out) : l.at, lz = end ? l.at : way * (half[1] + out), x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c;
  return { x, z, nx: way * (end ? c : s), nz: way * (end ? -s : c), y0: ground(x, z), y1: roof, lean: out - ROOF_OUT };
}

export interface TallStack {
  /** its middle, the ground there, the way its ladder faces (its +z toward (sin, cos)) */
  x: number; y: number; z: number; rot: number;
  /** its square foot: half as wide, how high over the ground */
  foot: number; footH: number;
  /** its brick over the foot and under the lip, and the lip: how far each reaches from the middle; how high the lip is over the ground */
  r0: number; r1: number; lip: number; h: number;
  /** the gallery round its head: how far out it reaches, how high its boards are in the world */
  r: number; deck: number;
  /** how far from the middle the ladder is where it comes up through the gallery: the notch in the boards begins there */
  notch: number;
  ladder: Rungs;
}

/** how far past the lip the gallery goes: a body lies along its rail with the whole of the mouth behind it */
const WALK = 1.12;
/** which side of the works' chimney its ladder is on: the open one, away from the tanks */
const WORKS_LADDER = 0;

/** a chimney's ladder and gallery: up the outside of the foot, then in with the brick */
function climbable(s: Omit<TallStack, 'r' | 'deck' | 'notch' | 'ladder'>, ground: (x: number, z: number) => number): TallStack {
  const deck = s.y + s.h + 0.12, notch = s.lip + 0.13, clear = s.foot + 0.06, nx = Math.sin(s.rot), nz = Math.cos(s.rot);
  // (clear of the foot's edge at the foot's top, `notch` from the middle at the boards; carried on down to the ground)
  const slope = (clear - notch) / (deck - s.y - s.footH), at = clear + slope * s.footH, x = s.x + nx * at, z = s.z + nz * at, y0 = ground(x, z);
  return { ...s, r: s.lip + WALK, deck, notch, ladder: { x, z, nx, nz, y0, y1: deck, proud: 0.05, lean: slope * (deck - y0) } };
}

/** what of a world says where its chimneys are */
export interface Stacked { solids: readonly { kind: string; x: number; y: number; z: number; r: number; h: number }[]; towns?: readonly { town: { name: string } }[] }

/** the map's tall chimneys: the Chemical Works', and Priozerny's where that city stands */
export function tallStacks(world: Stacked, ground: (x: number, z: number) => number): TallStack[] {
  const out: TallStack[] = [];
  for (const s of world.solids) if (s.kind === 'stack') out.push(climbable({ x: s.x, y: s.y, z: s.z, rot: WORKS_LADDER, foot: s.r * 1.45, footH: 3.2, r0: s.r, r1: s.r * 0.62, lip: s.r * 0.7, h: s.h + 0.25 }, ground));
  if (world.towns?.some((t) => t.town.name === PRIOZERNY.name)) {
    const [x, z, h, r] = STACK;
    out.push(climbable({ x, y: ground(x, z), z, rot: 0.2, foot: r * 1.45, footH: 4.65, r0: r * 1.05, r1: r * 0.63, lip: r * 0.63 + 0.3, h: h + 0.04 }, ground));
  }
  return out;
}

/** what a body at a place has under it on one of them: the gallery's boards, or, on the ladder, wherever it has got to. Null: it is on neither */
export function onStack(stacks: readonly TallStack[], x: number, y: number, z: number): number | null {
  for (const s of stacks) {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
    if (d > s.foot + 2 || y < s.y - 1) continue;
    if (y > s.deck - 0.6) { if (d < s.r + 0.4 && y < s.deck + 3) return s.deck; continue; }
    const l = s.ladder, out = (x - l.x) * l.nx + (z - l.z) * l.nz + leant(l, y);
    if (out > -0.2 && out < 1.1 && Math.abs((x - l.x) * l.nz - (z - l.z) * l.nx) < 0.7) return y;
  }
  return null;
}
