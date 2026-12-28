# Guns, hands, effects and bodies (2026-12-27)

Replaced:
- The petals of the muzzle flash (pictures) by a shape worked out in the shader (`src/game/muzzle.ts`).
- Round puffs and dots of dust, chips and blood by `src/game/strikes.ts` (what each surface throws) and the new shading of a bit in `src/game/effects.ts`.
- Bullet holes and blood drawn with a canvas brush by `src/game/marks.ts` (a depth, its colour and its slopes).
- The lift of a pack's paint by numbers, in the hands, by `src/game/gun-look.ts`.

Deleted 2026-12-27: `public/assets/fx/muzzle_front.webp`, `muzzle_side.webp` and what made them in `scripts/fx.mjs`.

To be looked at (not certain: a gun in somebody else's hands goes through it too):
- The branches of `liftPack` in `src/game/rig.ts` for an arm (`/arm/i`): it is only used for guns on the ground and in others' hands.

Round of 2026-12-27, second:
- The far copies of the infected as `giveFar` left them (two thirds of their triangles painted across the gaps of the picture) by `scripts/far-paint.mjs`.
- `src/game/effects.ts` whole by `src/game/effects/` (smoke, stains, the bits' shading) and `src/game/tracers.ts`; the old path gives out the same names.
- 2026-12-27 (third round): the flannel's three-view figure (`assets-src/incoming/higgsfield/survivors/wear_flannel.glb`) is used by nothing now, the two-view one is; `bridge`, `rag` and `flap` in `scripts/wear.mjs` are options no piece asks for any more.
- 2026-12-27 (fourth round, movement): `stretch` of `src/game/avatar/gait.ts` by `src/game/avatar/feet.ts` (the feet held to the ground, the steps stretched, the soles laid flat). `plant` of `scripts/mocap-pose.mjs` still lays the walks' feet in the file; what it leaves is done in the game now.
- 2026-12-27 (fifth round, animations). Replaced: a tool's old stroke by the captured heave (`src/game/tool-swing.ts`, `heaveAt`); the raise of food and drink to the mouth by `src/game/held-mouth.ts`; others' reloads by `src/game/avatar/loading.ts`; putting a gun away by `src/game/avatar/stow.ts`; dying with a gun by `src/game/avatar/dying.ts`.
- Dead now: `HOLD_GONE` (`src/game/avatar.ts`) and `mouthAt` (`src/game/held-mocap.ts`), used by nothing. The `feed` of `WORK_ON.mosin` (`src/game/weapons.ts`): that rifle takes a magazine, and only guns with a `tube` read it (its `bolt` is read). The `strike` clip is now only what is played until the captured blows have come.
- `?mocaphands` still switches on the captured blow, jab and drink in first person (turned down by the owner, 2026-10-25). Of `hands.json` the game itself needs only the throw's one hand, which has a file of its own (`src/game/avatar/throw-hand.json`): the switch, `hands.json` and what reads them can go when the owner has no more use for the comparison.
- To be split when next worked on: `src/game/weapons.ts` (over 5,800 lines) and `src/game/avatar/update.ts` (over 900).

Round of 2026-12-28 (guns and tools in first person):
- Sights stood in the air over the 9A-91 and on the bare cover of the AK: on a real rail now (`top_rail`, off the RPK download the drum came from; `FIT.*.rail`).
- The post and notch made of six blocks (`PLAIN_SIGHTS`, `IRON_AT` and the look for a rail's top in `src/game/weapons.ts`): gone, by the MP7's own folding sights (`src/game/flip-sights.ts`, `scripts/flip-sights.mjs`).
- The packs' own holds of fifteen guns by holds worked out on each gun's surface (`src/game/fp-hold.ts`, `src/dev/fp-close.ts`).
- Loading the Mosin 91/30 one round at a time by its clip (`src/game/clip-load.ts`; its `m.round` is dead), the shotgun's empty hand by a shell in it (`src/game/shell-load.ts`).
- Probably dead: `this.sleeves` (the sniper pack's sleeves painted on other packs: every gun is held in the one pair of arms now), `AIMED_SHOULDERS.sniper`, a blade's `strokes` where `blows` is set (`MELEE_STYLE`), and the old strokes of the rods.
- Each pack's own shot, played whole on every gun that pack is lent to: a share of it, and the climb over it (`src/game/gun-kick.ts`).
- The open palms the AK, 9A-91, AR-15 and MPA30 were rested on (their pack's hands): held as the rest are (`own` in `src/game/hands-on.ts`).
- The pitchfork pack's cuts, played for a thrust: `forkAt` (`src/game/tool-swing.ts`); a spade swung at the ground as an axe is: `DIG`, `digAt`.
- The flame by three kinds of gun (`FLAME` in weapons.ts): `FLAMES`, by the gun (`src/game/muzzle.ts`).
- The captured hand after a grenade is thrown (`src/game/avatar/throw-hand.json`, `THROWN_OUT`): gone, by `afterThrow`. What is left of the hand capture (`src/game/held-mocap.ts`, `src/game/avatar/hands.json`, 'slash' in weapons.ts) is behind `?mocaphands` alone.
- The Barrett on the .50's own right hand, and its fore-end held through its carrying handle: holds of its own (`barrett` in `src/game/fp-hold.ts`).
- "Fingerless" gloves that were the tactical pair in another colour: that pair with its fingertips cut off (`scripts/fingerless.mjs`).
- One picture for every gun of a kind (`plateIcon`): each gun's own, with what is on it (`src/ui/own-picture.ts`, `drawOwn`).
