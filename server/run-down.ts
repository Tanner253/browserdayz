// Where somebody killed at a run comes to lie (src/sim/run-down.ts): on ahead of where the round found them, if there is
// open floor for all of the way and the length of a body past it. Else null, and they fall where they stood: nobody
// goes through a wall, over an edge or down a stair for having been shot.

import { goesOn, RUN_DOWN } from '../src/sim/run-down';
import { F_CROUCH, F_GROUND, F_PRONE, F_SEAT, type Pose } from '../src/net/protocol';
import { straight } from './npc-walk';

export interface Lies { x: number; y: number; z: number; rot: number }

/** @param vx,vz how they were going, m/s */
export function runsDown(p: Pose, vx: number, vz: number): Lies | null {
  const speed = Math.hypot(vx, vz);
  if (speed < RUN_DOWN.from || !(p[5] & F_GROUND) || p[5] & (F_CROUCH | F_PRONE | F_SEAT)) return null;
  const x = vx / speed, z = vz / speed;
  if (-Math.sin(p[3]) * x - Math.cos(p[3]) * z < RUN_DOWN.ahead) return null;
  const on = goesOn(speed), from = { x: p[0], y: p[1], z: p[2] };
  const at = straight(from, { x: from.x + x * on, z: from.z + z * on });
  const past = at && straight(at, { x: at.x + x * 1.8, z: at.z + z * 1.8 });
  if (!at || !past || Math.abs(at.y - from.y) > 0.15 + on * 0.4 || Math.abs(past.y - at.y) > 0.7) return null;
  return { x: at.x, y: at.y, z: at.z, rot: Math.atan2(-x, -z) };
}
