// What an admin sees that nobody else does: the names, the loot, the animals and the infected far off, the
// view free of the body, somebody else's shoulder, the night's sight; and when each was last asked of the server.
// (Its drawing and its switches are Game's methods in game/hands.ts, its answers from the server in game/online.ts.)

import type * as THREE from 'three';
import type { EspRow, ZedSpot } from '../net/protocol';
import type { AdminPlayer } from '../ui/admin-ui';
import { ANIMALS, type AnimalRow } from '../sim/animals';

/** what this browser remembers under a name (nothing, where it may keep nothing) */
const kept = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export class AdminSight {
  /** the lists the panel last had: how much blood each player has is said beside their name in the far view */
  admPlayers = new Map<number, AdminPlayer>();
  mapAskT = 0;
  mapFeedT = 0;
  /**
   * The colour this admin has chosen for the word ADMIN before their name in the chat (null: the rainbow it is by
   * default). Kept by this browser, and said to the server whenever it says this player is an admin.
   */
  tint: string | null = (() => {
    try {
      const c = localStorage.getItem('zona.adminTint');
      return c && /^(off|#[0-9a-f]{6})$/i.test(c) ? c : null;
    } catch {
      return null;
    }
  })();
  /** an admin's night vision: it is day in this game alone, whatever the hour (the hour itself goes on as it does) */
  nightSight = false;
  /** the view has left the body: where it is, and which way it looks */
  freecam: { pos: THREE.Vector3; yaw: number; pitch: number } | null = null;
  /** how fast the free camera flies, metres a second (the wheel changes it) */
  freeSpeed = 14;
  /** whoever the free camera is kept with as they go: their number, and where they last were */
  watching: { id: number; last: THREE.Vector3 } | null = null;
  espAsked = 0;
  /** an admin wants everybody's name shown where they are (the panel's switch; remembered) */
  namesWanted = kept('zona.admin.names') === '1';
  namesOn = false;
  /** an admin wants every thing lying about shown where it is (the panel's switch; remembered): see `drawNames` */
  lootWanted = kept('zona.admin.loot') === '1';
  lootAsked = 0;
  /** what the server last said lies about the view (server/esp.ts) */
  espLoot: EspRow[] = [];
  /** an admin wants every animal on the map shown where it is (the panel's switch; remembered) */
  animalsWanted = kept('zona.admin.animals') === '1';
  /** and every one of the infected */
  infectedWanted = kept('zona.admin.infected') === '1';
  /**
   * How far off an admin has animals drawn, metres (the panel's Animal distance; remembered): ANIMALS.told for
   * everybody else, and nobody's past their draw distance (2026-10-24: "make it a setting in the admin panel so it is
   * controlled indepeneently like the render distance is"; "a animal render distance cannot be higher than the main
   * render distance obviously"). What the server was last asked for on this connection beside it (0: not yet).
   */
  animalsFar = Number(kept('zona.admin.animalsFar')) || ANIMALS.told;
  animalsAsked = 0;
  farAsked = 0;
  /** every animal and every one of the infected, as the server last said (server/esp.ts) */
  espAnimals: AnimalRow[] = [];
  espZeds: ZedSpot[] = [];
}
