// What lies about the player: when the open pockets look again at the ground, and the bodies, crates and boxes within
// reach that are opened with them.

import type { StoredItem } from '../net/protocol';

export class About {
  /** times at which the open inventory should look again at what lies on the ground (see drop) */
  vicinityDue: number[] = [];
  vicinityT = 0;
  vicinitySig = '';
  peekT = 0;
  /**
   * What lies within reach that holds things, opened with the pockets (see Game.openLying): waiting on the server's
   * word, this player's to go through, or somebody else's; and what of each was last told to the server.
   */
  lying = new Map<string, 'wait' | 'mine' | 'busy'>();
  lyingSent = new Map<string, StoredItem[]>();
  /** when each crate near was last asked what is in it (peekNear) */
  peekedAt = new Map<string, number>();
}
