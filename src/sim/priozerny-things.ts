// What lies about PRIOZERNY, what grows in it and how its ground is worn (src/sim/priozerny.ts stands its buildings).
// Told in the world's own places, given out in the town's frame.

import type { TownGround } from './towns';
import type { TownThing } from './zavod';
import { PRIOZERNY, STREETS, STREET_LINES } from './priozerny-ground';

const X = PRIOZERNY.x, Z = PRIOZERNY.z;

export const cityThings = (): TownThing[] => [];
export const CITY_TREES: [string, number, number, number][] = [];
export const CITY_GROUND: TownGround = {
  yards: [],
  lanes: STREETS.map((s, k) => ({ line: STREET_LINES[k].map(([x, z]): [number, number] => [x - X, z - Z]), w: s.w + (s.walk ? 4.4 : 0), dark: s.dark })),
};
