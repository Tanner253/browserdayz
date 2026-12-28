# Props (`lane/props`, 2026-12-27)

The things that stood out: tools of a comic thickness, the guns as they came, the recyclers, the traders' outpost, the items on the ground.

- [x] the made (Higgsfield) `pickaxe`, `felling_axe`, `hand_saw`, `melee_crowbar`, `melee_shovel` | replaced under the same names by Poly Haven's scans (picke_dirty_01, wooden_axe_02, handsaw_wood, crowbar_01, rusted_spade_01) | this branch | config, credits, files and lean copies replaced
- [x] `sledgehammer_slim` | replaced by `sledgehammer_wood` (`scripts/sledge.mjs`: Poly Haven's sledgehammer_01's head on picke_dirty_01's shaft) | this branch | nothing names it
- [ ] their sources in `assets-src/incoming/higgsfield/{items,melee}` | not used by anything now | - | local only, never deleted from there
- [x] the plain-coloured `aks74u` and `db12`, and the code that darkened them as they loaded (`ink` in rig.ts, the db12's recolouring in weapons.ts) | painted at the source: `scripts/gun-paint.mjs` | this branch | the code is gone
- [ ] `assets-src/incoming/guns/{aks74u,db12}.glb`, `*_paint.png` and `_meta.json` in its root (50 MB) | a first try of the paint; the ones used are in `incoming/guns/<id>/` | - | local only
- [x] the `recycler` model (a drum on legs nobody could name), and the made-up noise of `audio.machine` | replaced by `scrap_shredder` with `scrap_shredder_shaft` (`scripts/shredder.mjs`, drawn by `src/game/shredder.ts`), and by recordings (`shredder`, `shred`) | this branch | files, manifest, credits, the start's list
- [x] the `trader_stall` model, its one box to walk into, and `STALL.model`/`scale` | replaced by the outposts (`src/game/outpost.ts`: `trade_kiosk`, `cargo_container`, `scrap_wall`, `sandbag_wall`, `fire_drum`, made ready by `scripts/yard.mjs`) | this branch | nothing names it
- [x] the cartoon `bone_pile` (3dsauce) and the 256-pixel `ammo_box_12` | replaced under the same names by ones made in Higgsfield (`incoming/higgsfield/items`) | this branch | their old sources in `assets-src/models/bone_pile_3dsauce` are local only
- [ ] `ground_stab_vest_flat.glb` in `incoming/higgsfield/survivors/gear` | without normals: `ground_stab_vest_lit.glb` is used (`scripts/normals.mjs`) | - | local only
