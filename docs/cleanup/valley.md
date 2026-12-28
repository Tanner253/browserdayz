# Cleanup: the empty valley, and the camps and villages off the grid (lane/valley, 2026-12-28)

What this lane replaced, and what is dead since.

## The empty valley
- Nothing of the old valley was taken away: its ground is shaped by `src/world/worldgen/valley.ts` after everything else.
- `mine_portal` is NOT used at the valley's mine (its doors are shut, part of the model). It is still used elsewhere: keep it.
- `namaqualand_boulder_01` is a torn scan (holes and smears seen near): the valley no longer uses it. If nothing else does, it can go.

## The camps of tents
- The army camp's old layout (four tents two and two, `tents` in `generate.ts`; its twelve things in `buildings.ts`) is gone: both read `src/sim/camps.ts` now.
- Kolodets, Kemping, Brod and Lager have no `yards` any more (a rectangle of bare ground each): trodden lines instead. `yards: []` stays, the type asks for it.

## Zelenaya Dolina
- The straight frames of its two side streets are gone: `frames` in `generate.ts` gives a point of a bent street (`bend` in `VILLAGE_STREETS`, `layout.ts`). Its yards, orchards and gardens are `src/sim/dolina.ts`.
- `src/dev/walls-views.ts` names its houses by id: they still stand, elsewhere and turned.

## The desert's hamlets, Lipki, Ozerki
- Peski, Karavan, Bereg and Mys: their straight lanes and rectangular yards in `src/sim/desert.ts` are gone, each has a plan of its own. Karavan has a wall (`KARAVAN_WALL`) and a well (`KARAVAN_WELL`).
- Lipki's `FRONT_X` (one distance for every house) and Ozerki's `house()` (one row along the lane) are gone.
- `scripts/stash-guard.ts` was not run over any of these: it needs the live list of stashes.
