# The server's bandits (lane/bandits, 2026-12-28)

Replaced, and already gone from the tree:
- `mate` on a bandit, a pair and no more: a party of up to three is its `Band` (`server/npc-self.ts`).
- `NPC.near`, `NPC.awake` and the setting `NPC_AWAKE`, by which only those near a player thought: all of them do now.
- One `home` a bandit kept about: places are gone to by plan (`server/npc-plans.ts`), over the map by `server/npc-roads.ts`. `home` is where a party is about when it has no plan (`wander`, `server/npc-about.ts`).
- `server/npcs.ts` was 1200 lines: now `npc-self`, `npc-legs`, `npc-fight`, `npc-about`, `npc-plans`, `npc-roads` beside it.

To look at before a release: nothing dead is known.
