# Cleanup: Kamenka built again (2026-12-28)

- [ ] the old Kamenka's rows of plots in `src/world/worldgen/generate.ts` (about line 1329, `['townhouse', 11.2, -62, 0, 0]` and on) | `src/sim/kamenka.ts`, put in their place by `rebuildKamenka` | lane/kamenka | they are still made and then replaced, so that every dice after them falls as it did: only to be cut together with a WORLD_REV raise; `test/west.test.ts` says whether the rest of the east moved
- [ ] `src/trailer/shots2,3,5,6,7,17.ts`: shots that look for `townhouse`, `hut`, `police` in Kamenka | the films are out; the shots find nothing there now | lane/kamenka | `grep -n "townhouse\|'police'" src/trailer`
- [ ] `src/dev/poster.ts` line 370 finds the first police station of the map (the village's, as before) | nothing | lane/kamenka | look at the poster
- [ ] `src/world/kamenka/{marks,mesher,rooms}.ts` are twins of the city's `src/world/priozerny/{marks,mesher,...}.ts` | one set of three, shared by the towns, once all three towns are in | lane/kamenka | the type-check, and one picture of each town
- [ ] the painted cloth of `src/world/kamenka/marks.ts` (sheet, shirt, trousers, towel) | `src/world/kamenka/cloth.ts` and `public/assets/tex/washing_diff.webp` | lane/kamenka | already taken out: `grep -n "'sheet" src/world/kamenka/marks.ts` finds nothing
- [ ] `painted_wooden_bench` out of doors in `src/sim/priozerny-things.ts` and `src/sim/town-parts.ts` | `street_bench` (its back to -z, 1.8 m long; a painted one's front looks the same way) | not done: other towns' files | `grep -n painted_wooden_bench src/sim`
