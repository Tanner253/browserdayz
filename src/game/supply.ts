// Supply drops: the crates standing, the ones in the air, the ones called for on a radio, and when the next is due.

import type * as THREE from 'three';
import type { ItemInstance } from '../sim/items';
import type { Stash } from './loot';
import type { Airdrops } from './airdrop';

export class Supply {
  /**
   * Supply drops standing in the world (see src/sim/drops.ts): the crate, when it is due to
   * be cleared away (performance clock, ms), and its column of smoke.
   */
  drops = new Map<string, { stash: Stash; until: number; at: THREE.Vector3; smoke: { owed: number }; quiet?: boolean; wreck?: { obj: THREE.Object3D; solid: unknown[] } }>();
  /** playing alone: game time the next one is due (-1 until the clock is first read) */
  nextDrop = -1;
  /** the helicopters in the air with a supply drop, and the crates coming down (src/game/airdrop.ts) */
  airdrops!: Airdrops;
  /** the radio a call has been made on and not yet answered */
  radio: ItemInstance | null = null;
  /** drops called down and not yet landed: where, when they land, and the smoke that marks the place meanwhile */
  calls: { at: THREE.Vector3; until: number; smoke: { owed: number } }[] = [];
}
