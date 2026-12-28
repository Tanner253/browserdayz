# The mining town in the red canyon (Rudnogorsk and its mine Rudnik)

Nothing of the canyon's was taken away: the town is laid on ground that had none. What it put in the place of something:

- [x] the grass and cattails along the desert's river | replaced by wet sand, gravel and reeds of the river's own: `src/world/worldgen/river-banks.ts`, a second channel of the reeds' picture read in `src/world/grass.ts` | fad8e31f | the old rule still draws the swamp's and the lake's reeds; nothing is left over
- [x] `physics.dugOut` set outright by the bunker | the bunker's and the adit's side by side (`src/world/bunker.ts`, `src/main.ts`) | the walk's commit | `grep dugOut src`
- [ ] the server's walls (`scripts/solid-bake.mjs`) | must be baked again after the merge: they do not know the town | - | the server's log says `[walls]` with the new count
