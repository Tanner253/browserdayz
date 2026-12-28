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
| `ui/hud.ts` 2289, `ui/admin-ui.ts` 1879, `game/menu-scenes.ts` 1742, `ui/bigmap.ts` 1740 | 7650 lines | 1344, 861, 683, 731, and parts by what they do in a folder of each one's name |
| `game/infected.ts` 1442, `game/blast.ts` 1415, `sim/inventory.ts` 1259, `game/loot.ts` 1178, `game/garage.ts` 1123, `game/building/index.ts` 1108 | 7525 lines | 997, 887, 809, 403, 935, 487, and their parts |
| Models, pictures and code nothing uses | 32 MB in 57 files, 130 lines | gone (`scripts/forget.mjs`, `scripts/dead.ts`) |
| Finding the jeeps' places, at every start of a server and in every game | 5.4 s (8.1 on a busy PC) | 0.08 s, the same places |
| A house redrawn inside | a reset for everybody | what is kept in it is set clear of its new walls (`server/replan.ts`), and a boulder where there was none the same |
| What whoever starts here reads | 160 KB | 13 (`docs/HANDOFF.md`); what was, `docs/HISTORY.md` |

## Next, best first

1. **`server/world.ts` `buildWorldData`: some 6 s at every start of a server** when it was measured, on top of the map,
   nearly all of it `plan` in `src/world/buildings.ts`. The loader's lane has since made the searches in it ask only of what
   is near (basements, ways out, `bunker-unclip.ts`): measure again on a quiet PC first. What was left then: `planBuilding`,
   a third of it, plans every building from nothing though most are of a kind already planned. Keep each kind's plan and lay
   it at the next one's place. It pays in every test that starts a server and in every restart of the live one. To profile
   it: `node --cpu-prof --import tsx <script>` (through `npx tsx` only the launcher is seen).
2. **The slowest tests.** admin 500 s (679 under load), clothes 277, handover 199, bunker-door 160, probation 158,
   keep 125, death 123. Most of it is servers started and waited for. With the PC
   at its limit a server can take over a minute; the tests wait three before they say it did not start.
3. **Files over 800 lines: 37 without the films, holding some 52,800 lines.** Every read of one is paid for, and
   `scripts/split/` parts them without changing a line. Next: `server/index.ts` 1448, `server/npcs.ts` 1223,
   `server/handle.ts` 1186, `sim/bunker.ts` 1147, `game/game/online.ts` 1132 (one method of it, `wireNet`, is 560 lines), `server/admin.ts`
   1060 (one function, `command`, is 750: a table of commands would part it), `game/doll.ts` 1048. When their lanes are in:
   `game/weapons.ts` 5765, `ui/inventory-ui.ts` 3294, `world/buildings.ts` 3189, `core/audio.ts` 2978,
   `world/worldgen/generate.ts` 2745, `game/player.ts` 1479. (`api/_lib/payouts.ts` 1700 is money: leave it whole until
   somebody works on it.)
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

- `Avatar.setStay` (`game/avatar.ts`, `avatar/acts.ts`): a body kept in one movement (on a ladder, swimming, asleep).
  Written, and nothing asks for it: join it up or delete it with the branch it feeds
- what a solo game built is not kept with its save: the two methods meant for it were never called, and are gone
- `wood_stove_door`: the stove's own door, packed as a model of its own and put nowhere, so every wood stove stands open
- `liftPack`'s branch for an arm (`game/rig.ts`); a gun in somebody else's hands still goes through it
- $ paid-before `PAID_BEFORE_AT`, custody `stripTags`, rewards `onTagPay` and `RewardsModal.openAtEntry`, store/account `onPerks`

## Said twice

Runs of seven lines and more, the same in two places: 445 lines in the game and its scripts, 3,759 in the tests, 8,480
in the films (each film copies the one before it: a shared stage would pay for itself in the next film).

- `game/botcheck-strip.ts` and `game/botcheck.ts`: 71 lines
- the tests' own `Player`, `Conn` and server starters: one `test/_server.ts` would hold them
- `scripts/fetch-assets.mjs` and `haven-models.mjs` 28; `sim/course.ts` and `sim/range.ts` 24; `film`, `stills` and
  `icons` 50 between them; `game/blast.ts` and `game/flames.ts` 16; `game/garage.ts` with itself 12

## Files in `public/` that nothing names (none deleted)

Left because something outside the repo may show them: `changelog/media/` payout-rules-1022, holder-bonus,
blood-on-the-glass, blood-low, first-payout, zona-edge, free-tags, nsb-paid, arena-door, rocks-fixed, rocks-black (`.jpg`),
and `brand/icon-512.png` 57 KB. `node scripts/forget.mjs` lists what lies in the models' and pictures' folders unknown.

## Times

Type check 9.9 s cold, 4 to 5 after (25 on a busy PC). `fingerprint.ts` 1 min 39. The build was not measured.
