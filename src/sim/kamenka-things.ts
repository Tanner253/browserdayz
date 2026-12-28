// What stands about KAMENKA's streets and yards (2026-12-28): trees, wrecks, barricades, woodpiles, bins, benches, lamps. In the
// town's own measure (src/sim/kamenka-ground.ts); numbers only, the same for the game and the server.

export interface KamThing { kind: string; u: number; v: number; turn: number; /** its height over the town's old floor, where it does not stand on the ground */ y?: number; up?: number; far?: number }
/** [kind, u, v, how big] */
export const KAM_TREES: [string, number, number, number][] = [];
/**
 * What of the old town's street is told by how many of its kind come before it on the map: three drums, a fire's ring and
 * two containers. As many of each are laid at the same step of the making of the map (DRESSING in src/world/buildings.ts), in
 * the same order, where the new town has a place for them.
 */
export const KAM_COUNTED: [string, number, number, number?][] = [
  ['Barrel_01', 24.2, -57.4], ['Barrel_01', 15, 41.5], ['container_shell@0', 27, 80, 0.15], ['container_shell@1', 24, -74, Math.PI / 2], ['stone_fire_pit', -51.5, -7.5], ['Barrel_01', -23.4, 44.5],
];
export function kamThings(): KamThing[] {
  return [];
}
