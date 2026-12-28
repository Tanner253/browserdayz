# What is in the way, and what to do about it

Taken 2026-12-27, ranked by the time each saves for an hour spent on it. How to do each is in the tools named in
`docs/ARCHITECTURE.md`. The things each path left behind are in `docs/cleanup/`.

## Done that day

| what | before | after |
|---|---|---|
| Making the map for a test and each server it starts | 25 s each | 0.1 s (`scripts/kept-world.mjs`) |
| Which tests to run after a change | remembered, or all 164 | `scripts/test-changed.mjs` |
| What a release needs | remembered | `scripts/ship-check.mjs` |
| `Game`'s own fields (declared one to a line) | 136 | 118; the rest, and more its other files had put on it, moved into `sight`, `down`, `gesture`, `faces`, `about`, `supply`, `drums` |
| `src/game/game.ts` | 2304 lines | 2180 |
| `src/sim/ruins.ts` | 1308 lines | 34, and five parts in `src/sim/ruins/`, the largest 565 |
| Finding the jeeps' places, at every start of a server and in every game | 5.4 s (8.1 on a busy PC) | 0.08 s, the same places |
| A house redrawn inside | a reset for everybody | what is kept in it is set clear of its new walls (`server/replan.ts`), and a boulder where there was none the same |
| What whoever starts here reads | 160 KB | 13 (`docs/HANDOFF.md`); what was, `docs/HISTORY.md` |

## Next, best first

1. **`server/world.ts` `buildWorldData`: still some 6 s at every start of a server**, on top of the map, nearly all of it
   `plan` in `src/world/buildings.ts`: a third is `planBuilding`, planning every building from nothing though most are of a
   kind already planned; then the basements, the bunker's walls cut clear of each other (`bunker-unclip.ts`) and the ways
   out. Keep each kind's plan and lay it at the next one's place. It pays in every test that starts a server and in every
   restart of the live one. To profile it: `node --cpu-prof --import tsx <script>` (through `npx tsx` only the launcher is seen).
2. **The slowest tests.** admin 500 s (679 under load), clothes 277, handover 199, bunker-door 160, probation 158,
   keep 125, death 123. Most of it is servers started and waited for. With the PC
   at its limit a server can take over a minute; the tests wait three before they say it did not start.
3. **Files over 800 lines: 40, holding 60,300 lines.** Every read of one is paid for. No other work was in these, and
   they part cleanly: `ui/admin-ui.ts` 1864, `ui/bigmap.ts` 1729, `game/infected.ts` 1442, `server/index.ts` 1438,
   `game/blast.ts` 1415, `sim/inventory.ts` 1259, `server/npcs.ts` 1223, `game/loot.ts` 1178,
   `sim/bunker.ts` 1147, `game/garage.ts` 1123, `game/building/index.ts` 1108, `server/admin.ts` 1060. When their lanes
   are in: `game/weapons.ts` 5757, `ui/inventory-ui.ts` 3294, `world/buildings.ts` 3095, `core/audio.ts` 2978,
   `world/worldgen/generate.ts` 2745, `ui/hud.ts` 2263, `game/menu-scenes.ts` 1742. (`api/_lib/payouts.ts` 1700 is money:
   leave it whole until somebody works on it.)
4. **`Game`'s fields, by who owns them.** Still loose: the frame rate's counters, the timers of what is
   told to the server (`sendT`, `meT`, `tagT`, `saveT`), the drop held down, the prompt's own (`poi`, `near`, `focus`). One feature at a time, `scripts/split/state.ts`.
5. **Eight tests need `.env.local-server`** (bait, build, camp, chat-translate, craft, creative, gather, party), so no
   other copy of the repo can run them. What they need of it (`CLAUDE.md` names `LOCAL_ADMIN` and a dead `SITE_URL`) can be
   said in the tests, as the others do.
6. **568 exports are used only in their own file**, 118 things only by tests or the dev pages (`scripts/dead.ts`). The
   word `export` alone; worth it only in a file somebody is in.

## A server's safety

`server/index.ts` started with no `SITE_URL` talks to the live site and calls its `/api/tick`, which pays. Every rule
about how to start one is there because of that. Better that it refuses to start without one unless it is on Render:
a few lines, and the owner's to say, as it touches the live server.

## Dead, and still there

Found by `scripts/dead.ts`; left because another lane was in the file, or because it is money (marked $).

- `world/`: atmosphere `shadowsReach`, rock-blend `rockBlend`, west-plan `westStarts`, west-towns `kalatShare`,
  `BunkerSite.sealedAt`, `Vegetation.barkMats`
- `game/`: `Avatar.setStay` (`avatar.ts`, `acts.ts`), `WeaponRig.layer`; `Building.keepLocal` and `restoreLocal` are
  written and were never joined up: a solo game does not keep what was built. Join them or delete them
- $ paid-before `PAID_BEFORE_AT`, custody `stripTags`, rewards `onTagPay` and `RewardsModal.openAtEntry`, store/account `onPerks`

## Said twice

Runs of seven lines and more, the same in two places: 445 lines in the game and its scripts, 3,759 in the tests, 8,480
in the films (each film copies the one before it: a shared stage would pay for itself in the next film).

- `game/botcheck-strip.ts` and `game/botcheck.ts`: 71 lines
- the tests' own `Player`, `Conn` and server starters: one `test/_server.ts` would hold them
- `scripts/fetch-assets.mjs` and `haven-models.mjs` 28; `sim/course.ts` and `sim/range.ts` 24; `film`, `stills` and
  `icons` 50 between them; `game/blast.ts` and `game/flames.ts` 16; `game/garage.ts` with itself 12

## Files in `public/` that nothing names (none deleted)

15 files, 1.8 MB of 1.15 GB: not worth an hour by themselves.

- `changelog/media/`: payout-rules-1022, holder-bonus, blood-on-the-glass, blood-low, first-payout, zona-edge,
  free-tags, nsb-paid, arena-door, rocks-fixed, rocks-black (`.jpg`)
- `assets/models/`: sniper50_lod1 132 KB, sawnoffs_lod1 80 KB, melee_crowbar_lod1 69 KB (`.glb`); `brand/icon-512.png` 57 KB
- in the manifest, and asked for by name nowhere: m9_fp, acog_sight, wood_stove_door, rock_face_02, tree_stump_02,
  root_cluster_01

## Times

Type check 9.9 s cold, 4 to 5 after (25 on a busy PC). `fingerprint.ts` 1 min 39. The build was not measured.
