# Loading (lane/loader, 2026-12-27)

- [ ] The Arena and the battle royale, put away and kept: `src/arena*`, `src/ui/arena*`, `src/ui/br/`, `src/game/br/`, `src/ui/door*`, their pages in `public/` | `ARCADE = false` in `src/core/arcade.ts` | f284a9e0 | NOT dead: the owner may bring them back ("we might bring them back in the future"); one word does it. Delete only on their word.
- [x] The second world drawn ahead, by the lamps' light (`warmOther`, `readyToLight`, `warming`, `aheadLow` in `src/core/renderer.ts`) | one list of lamps | 77bb5e50 | gone
- [ ] `src/core/first-files.json` goes stale when what the menu shows changes a good deal (nothing breaks: a file not listed is fetched when wanted) | made again by `scripts/first-files.mjs` | 5afc9b2c | the line idle in the first ten seconds of a start
- [x] The corner map's and the big map's land reckoned on the page (`draw` in `src/ui/minimap.ts`, `printed` in `src/ui/bigmap.ts`) | `src/ui/map-land.ts` and its worker; a phone still does it on the page, by the same code | 3581f1a1 | moved, nothing left behind
- [x] The menu's files sent for by the page itself | `src/core/ahead.worker.ts` | this branch | gone
- [ ] `Terrain.build` and the ground reckoned on the page (`groundWork` called by `Terrain.begin`) | `src/world/ground.worker.ts` | 35b8d8ae | NOT dead: the dev pages, a phone or browser with no worker for it, and the maps the page makes itself (`?ruins`, `?towns`)
