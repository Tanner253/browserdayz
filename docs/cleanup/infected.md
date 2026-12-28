# The infected's movements remade (`lane/infected`)

The owner, 2026-12-27: "they run to 'normal' and not like zombies would run, and their hitting animations are low quality and delayed it feels lioke sometimes".

- [x] the clips `zCharge`, `zRun`, `zSprint`, `zChargeF`, `zLunge`, `zGrab`, `zSlam`, `zStumble` of `moves-infected.glb` | replaced by seven runs, eight blows and seven walks of the same file (`scripts/mocap-infected.mjs`) | `lane/infected` | `test/infected.test.ts` holds the blows; `grep -rnw "zLunge\|zGrab\|zSlam" src`
- [x] `CLAW`, `SICK_GAIT`, `sickK`, `sickRun`, `zombieAct`, `sicken` of the avatar, and the sick half of `avatar/sick.ts` | replaced by `src/game/avatar/husk.ts` | `lane/infected` | `grep -rnw "SICK_GAIT\|zombieAct\|sickRun" src`
- [x] `reach`, `windup`, `lunge` of `INFECTED` | replaced by each blow's own in `src/sim/infected-blows.ts` | `lane/infected` | the type-check
- [ ] `sick.claw`, set to -1 by the menu's scenes and four of the films' (`menu-scenes.ts`, `trailer/kit26.ts`, `shots5.ts`, `shots6.ts`, `shots14.ts`) | `avatar.husk.drop()` says the same thing plainly | not done: the films are not re-shot | `grep -rn "\.claw = -1" src`
- [ ] `src/game/avatar/sick.ts` holds only `lean` and `plant` now, which are nobody's sickness | belongs in `avatar/make.ts` or a file of its own name | not done | `grep -n "sickMethods" -r src`
- [ ] bought and not used (`assets-src/incoming/higgsfield/zombies/anim/`): `Hit_in_Back_While_Running` and `Alert_Quick_Turn_Right` of this lane's 18; `Stumble_Walk`, `Elderly_Shaky_Walk`, `Female_Head_Down_Charge`, `Grip_and_Throw_Down`, `Punch_Forward_with_Both_Fists` from before | nothing; kept, as all of `assets-src` is | - | the `from:` names in `scripts/mocap-infected.mjs`
- [ ] `HOLD_GONE` of `src/game/avatar.ts` | nothing reads it since the guns lane's `update.ts` | not done: not this lane's | `grep -rn HOLD_GONE src`
