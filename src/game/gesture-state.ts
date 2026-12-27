// The wheel of gestures and calls, and what the body was last told to do by it: held, danced, or said.

import * as THREE from 'three';
import type { Hold } from './avatar';

export class GestureState {
  // --- the wheel (hold T, see src/sim/emotes.ts)
  wheelOn = false;
  wheelAt = new THREE.Vector2();
  wheelSince = 0;
  /** what a tap of T on its own repeats, and when we last called anything out */
  lastCall = 'hey';
  calledAt = -1e9;
  /** what the body is keeping up (a dance, hands up), and until when the arms are busy with a call */
  hold: Hold | null = null;
  /** with `hold` 'dance': which of the emote pack's movements is danced (null: the body's own dance) */
  danced: string | null = null;
  armsUntil = 0;
}
