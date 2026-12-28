// WHICH BED STANDS WHERE, and what lies on it (2026-12-27, the owner: "why dont we have custom bed models? ugly
// furniture"). Every bed was one iron frame with a plain slab laid across its springs. The plans go on saying
// `old_bed_frame`, and that is what stops a body and a round, on every bed alike: nothing the server knows has moved. What
// is drawn is told here. In wards, barracks and cells the iron frame, a made or a stripped mattress on it; at home a wooden
// one as often as not; in sheds, posts and under the ground a folding cot.
import type { World } from './worldgen';
import type { BuildingType } from './worldgen/layout';
import { BUILDING_FOOTPRINT } from './worldgen/layout';
import type { Instance } from './worldgen/types';

export const BED = 'old_bed_frame';
/** how high its springs are over its feet: the bedding lies on them */
const SPRINGS = 0.485;

const WARDS = new Set<BuildingType>(['hut', 'barracks', 'hospital', 'hospital_wing', 'hospital_lobby', 'clinic', 'police', 'police_hq', 'police_cells', 'cells', 'works_office', 'refectory', 'kam_police', 'kam_gate', 'kam_hall']);
const ROUGH = new Set<BuildingType>(['guardpost', 'blockhouse', 'garage', 'police_garage', 'shed', 'tent', 'tower', 'barn', 'boathouse', 'smithy', 'sawmill', 'smokehouse', 'works_hall', 'store', 'kam_works', 'kam_burnt']);

/** how the cloth lies: centimetres over 0.59 m, where things on a bed are kept; 5 across from its left, 14 along from its head (scripts/beds-fit.mjs --measure) */
const CLOTH: Record<string, number[]> = {
  bedding_ward: [1, -2, -3, -2, -2, 2, 5, 5, 5, 3, 2, 4, 3, 3, 2, 0, 1, 1, 2, 2, 1, 0, 0, 0, 1, 1, 0, -1, 0, 0, 1, -1, 0, -1, 0, 1, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 0, -1, 1, 0, 2, 0, 0, 0, 0, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 1],
  bedding_bare: [5, 6, 6, 5, 5, 5, 8, 8, 8, 6, 4, 5, 6, 5, 5, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 0, -1, -2, -1, 1, 0, 0, -1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 2, 4, 1, 4, 3, 4, 6, 2, 3, 3, 5, 5, 5, 6, 4, 4, 3, 5, 4, 4, 1, 1, 2, 4, 1],
  bed_wood: [3, 6, 6, 6, 4, 11, 13, 14, 15, 12, 11, 12, 11, 12, 10, 8, 7, 5, 4, 5, 1, 1, 0, 1, 1, -1, 0, -1, 0, -1, 1, 0, 0, 0, 1, 1, -1, 0, -1, 2, 1, -1, -2, -1, 1, 1, 0, -2, 0, 1, 0, -1, -2, 0, 0, 2, 1, -1, 1, 2, 1, 0, -2, 0, 1, -9, -8, -8, -8, -9],
  bed_cot: [0, 2, 3, 0, -2, -1, 1, 6, 4, 3, -2, -6, -8, -8, -6, -2, -6, -8, -9, -6, 2, -4, -5, -3, -2, 2, 2, -2, -1, -3, 3, -1, -2, -2, 1, 2, 0, -3, -2, -1, 4, 2, 1, -2, -1, 1, 1, 0, 4, 3, 3, 4, 4, 4, 2, -1, -2, -5, -9, -4, -6, -9, -9, -8, -4, 0, 0, -9, -4, -1],
};

interface Laid { x: number; y: number; z: number; rot: number; cloth: number[] }
let laid: Laid[] = [];

const roll = (it: Instance, n: number) => {
  const s = Math.sin(it.x * 12.9898 + it.z * 78.233 + n * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

/** the props with each bed as it is drawn: its frame (`bare`: stands and stops a body, and is not drawn) and what is on it or in its place */
export function dressBeds(world: World, props: Instance[]): { props: Instance[]; bare: Set<Instance> } {
  const bare = new Set<Instance>(), more: Instance[] = [];
  laid = [];
  for (const it of props) {
    if (it.kind !== BED) continue;
    const home = world.buildings.find((b) => {
      const [w, d] = BUILDING_FOOTPRINT[b.type], dx = it.x - b.x, dz = it.z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot);
      return Math.abs(dx * c - dz * s) < w / 2 + 0.5 && Math.abs(dx * s + dz * c) < d / 2 + 0.5 && it.y > b.floorY - 1;
    });
    const kind = home ? (WARDS.has(home.type) ? 'iron' : ROUGH.has(home.type) ? 'cot' : roll(it, 1) < 0.62 ? 'wood' : 'iron') : it.floor !== undefined ? (roll(it, 1) < 0.5 ? 'cot' : 'iron') : 'iron';
    const id = kind === 'wood' ? 'bed_wood' : kind === 'cot' ? 'bed_cot' : roll(it, 2) < 0.6 ? 'bedding_ward' : 'bedding_bare';
    if (kind !== 'iron') bare.add(it);
    // (no two pulled up alike: each a finger's breadth out of true)
    const lie: Instance = { ...it, kind: id, y: it.y + (kind === 'iron' ? SPRINGS * it.scale : 0), rot: it.rot + (kind === 'iron' ? (roll(it, 3) - 0.5) * 0.04 : 0) };
    more.push(lie);
    laid.push({ x: it.x, y: it.y, z: it.z, rot: it.rot, cloth: CLOTH[id] });
  }
  return { props: more.length ? [...props, ...more] : props, bare };
}

/** how much higher (or lower) than its place a thing kept on a bed lies, so that it is on the pillow and not in it; `half`: half its breadth */
export function onBedding(x: number, y: number, z: number, half: number): number {
  for (const b of laid) {
    const dx = x - b.x, dz = z - b.z;
    if (Math.abs(dx) > 1.1 || Math.abs(dz) > 1.1 || Math.abs(y - b.y - 0.593) > 0.03) continue;
    const c = Math.cos(b.rot), s = Math.sin(b.rot), u = dx * c - dz * s, v = dx * s + dz * c, r = Math.min(half, 0.3) * 0.6;
    if (Math.abs(u) > 0.46 || Math.abs(v) > 1) continue;
    const at = (p: number, q: number) => b.cloth[Math.max(0, Math.min(13, Math.round((q + 0.86) / 0.1323))) * 5 + Math.max(0, Math.min(4, Math.round((p + 0.24) / 0.12)))];
    const all = [at(u, v), at(u - r, v), at(u + r, v), at(u, v - r), at(u, v + r)];
    // (cloth gives under what lies on it: between the highest of it and the mean)
    return (Math.max(...all) + all.reduce((a, k) => a + k, 0) / 5) / 200;
  }
  return 0;
}
