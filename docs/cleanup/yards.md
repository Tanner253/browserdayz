# Yards: what was replaced (2026-12-28)

- `container_shell`, `crate_big`: the pack in `assets-src/containers_barrels` is used by nothing now (its credit is out of CREDITS.md). `containerLeaf` (a box painted as a door) is gone from `src/world/buildings.ts`.
- `campfire_ring`, `campfire_ring_cold`: ours now (`scripts/yard-two.mjs`). The old download in `assets-src/campfire` is still what the flames are made of (`scripts/flames.mjs`), so its credit stays.
- `bunker_terminal`, `bunker_machine`: ours too (`scripts/yard-two.mjs`). The pack in `assets-src/bunker_props` still gives the bunker's grate, ladder, light, pipes, rail and doors. The console's lighter-close copy (`models/hi/bunker_terminal.glb`) is gone.
- `works_boiler`, `works_lathe`: ours (`scripts/yard-two.mjs`), for the boiler house and the machine works of Priozerny. The boilers of plain boxes and rounds in `src/world/priozerny/boilers.ts` and the plan's brick are gone; five of the hall's six generating sets are lathes.
