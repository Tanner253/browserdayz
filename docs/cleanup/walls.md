# Buildings (lane/walls, 2026-12-27)

- [x] (deleted 2026-12-27) Model `old_barrack` (`public/assets/models/old_barrack.glb`, its entry in `scripts/assets.config.mjs` and in the manifest) | the hut is built as every other house is (`hutPlan`, `src/world/blueprints/army.ts`) | ebc6721e | `grep -rn old_barrack src` finds a comment and no more
- [ ] Models of the roller shutters (`rollershutter_*`), if any copy is left in `public/assets/models` | `rollerDoor` in `src/world/house/openings.ts` | ebc6721e | `grep -rn shutter src/world`
- [x] (deleted 2026-12-27) Pictures nothing draws: `concrete_floor_painted`, `plaster_brick_01`, `beige_wall_001`, `painted_brick`, `hangar_concrete_floor`, `anti_slip_concrete` (`public/assets/tex`, `scripts/assets.config.mjs`) | never used, or no longer | 2001ff24 | grep each name in `src`, `server`, `tools`
- [ ] `src/core/first-files.json` still names the pictures the menu's houses had | make it again with `scripts/first-files.mjs` before a release | 2001ff24 | see `docs/cleanup/loading.md`
- [x] `src/world/shell-skin.ts` (the brick block's picture with brick laid over it) | `src/world/shell-lay.ts` | 1565d7e2 | gone
- [ ] `public/assets/models/house_interior.glb`'s own picture is seen on its stair and balcony alone now: 512 a side is enough | `src/world/shell-lay.ts` | 1565d7e2 | its entry in `scripts/assets.config.mjs`
- [ ] nothing left to delete: the slab mattresses (`mattress` paint in `buildings.ts` and `blueprints/types.ts`, `mattress` made in `src/sim/bunker.ts`, `ticking`/`tickPaint` in `src/world/bunker.ts`) went with the change | replaced by `src/world/beds.ts` and the models `bedding_ward`, `bedding_bare`, `bed_wood`, `bed_cot` | the beds, 2026-12-27 | `grep -rn "mattress" src` finds comments only
