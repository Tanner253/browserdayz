# Guns, hands, effects and bodies (2026-12-27)

Replaced:
- The petals of the muzzle flash (pictures) by a shape worked out in the shader (`src/game/muzzle.ts`).
- Round puffs and dots of dust, chips and blood by `src/game/strikes.ts` (what each surface throws) and the new shading of a bit in `src/game/effects.ts`.
- Bullet holes and blood drawn with a canvas brush by `src/game/marks.ts` (a depth, its colour and its slopes).
- The lift of a pack's paint by numbers, in the hands, by `src/game/gun-look.ts`.

Dead now, to be deleted:
- `public/assets/fx/muzzle_front.webp`, `public/assets/fx/muzzle_side.webp`, if there (nothing asks for them).
- The branches of `liftPack` in `src/game/rig.ts` for an arm (`/arm/i`): it is only used for guns on the ground and in others' hands.

Round of 2026-12-27, second:
- The far copies of the infected as `giveFar` left them (two thirds of their triangles painted across the gaps of the picture) by `scripts/far-paint.mjs`.
- `src/game/effects.ts` whole by `src/game/effects/` (smoke, stains, the bits' shading) and `src/game/tracers.ts`; the old path gives out the same names.
