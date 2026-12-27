// What fishing takes and gives (2026-12-27, the owner: "we need fishing and a fishing rod etc."; the rules are
// src/sim/fishing.ts). A fish is written as what it is worth cooked, as meat is (src/sim/cooking.ts says what it is raw);
// neither is found lying about. The rod is where people who lived by water kept theirs: the hunters' cabins first, then
// sheds, barns and houses.

import type { ItemDef } from '../items';
import { HOMES, SHEDS } from './rules';

export const FISH_ITEMS: ItemDef[] = [
  {
    id: 'fishing_rod', name: 'Fishing Rod', model: 'fishing_rod', w: 1, h: 6, weight: 0.45, category: 'melee', slot: 'long',
    desc: 'A spinning rod with its reel and line. With worms in your pockets, cast it on a lake or the river, watch the float, and strike when it goes under.',
    melee: { damage: 6, range: 1.6, rate: 0.9 },
    loot: { pair: 'FishingRod', at: [6, 2, 2, 0, 0], restock: 600, usage: [...SHEDS, ...HOMES], on: { 3: { usage: SHEDS } }, favour: { Hunting: 5, Farm: 1.5 } },
    worth: 6, sells: 2,
  },
  {
    id: 'stick_rod', name: 'Improvised Fishing Rod', model: 'stick_rod', w: 1, h: 5, weight: 0.7, category: 'melee', slot: 'long',
    desc: 'A long branch with a line of rope yarn tied to it. It throws only a few metres, and loses a fish now and then.',
    melee: { damage: 8, range: 1.6, rate: 0.9 },
  },
  {
    id: 'worms', name: 'Worms', model: 'worms', w: 1, h: 1, weight: 0.01, category: 'misc', stack: 20, fresh: 3,
    desc: 'Earthworms, dug out of the ground with a shovel or a knife. Bait for a fishing rod: one for each fish.',
  },
  {
    id: 'fish_carp', name: 'Carp', model: 'fish_carp', w: 2, h: 1, weight: 1.2, category: 'food',
    desc: 'A carp out of fresh water, heavy in the hand. Cook it on a fire: raw, it does you harm, and may make you ill.',
    use: { verb: 'Eat', time: 3.5, energy: 38, water: 10, sound: 'eat' },
    worth: 3,
  },
  {
    id: 'fish_mackerel', name: 'Mackerel', model: 'fish_mackerel', w: 2, h: 1, weight: 0.5, category: 'food',
    desc: 'A mackerel, come up the river\'s mouth from the sea. Oily and good, cooked on a fire: raw, it may make you ill.',
    use: { verb: 'Eat', time: 3, energy: 34, water: 6, sound: 'eat' },
    worth: 3,
  },
];
