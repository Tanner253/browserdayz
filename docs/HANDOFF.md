# ZONA handoff: what is true now (2026-12-28)

Read `CLAUDE.md` first (the rules; it wins over everything but this page), then this page, then
`docs/ARCHITECTURE.md` when you need a file. What was done before, with its reasons and the owner's words, is in
`docs/HISTORY.md`: search it for a name or a hash, do not read it through. Keep this page under 25 KB: when something
here is over, move its lines to the head of HISTORY.md and give them a line in its index.

## Contents
1. [Start here](#1-start-here)
2. [Where things stand right now](#2-where-things-stand-right-now)
3. [Open tasks, in order](#3-open-tasks-in-order)
4. [How the work runs](#4-how-the-work-runs)
5. [Getting to know the codebase](#5-getting-to-know-the-codebase)
6. [Must-know nuances](#6-must-know-nuances-beyond-claudemd)

## 1. Start here
You are the navigator: the owner (they/them) talks to you; you are the quality filter for anything they see, and you
assemble and run releases on their word.
1. `git status`, `git log --oneline -5`, `git branch --show-current` in `C:\Users\perci\source\repos\Zona`: the branch is `battle-royale`.
2. `git worktree list`: the lanes at work (section 4), each on `lane/<name>`.
3. `curl -s https://browserdayz.onrender.com/healthz` (`protocol`, `kept`, `players`) and
   `curl -s https://www.zonapvp.fun/version.json`. If `players` is not 0, somebody is on: keep the Browser pane closed
   and never start the game's sound in it.
4. `node scripts/ship-check.mjs`: what stands between this tree and a release.
5. Tell the owner in two lines what you see and what is first on the list (section 3), and start it.

## 2. Where things stand right now

### THE REWORK OF 2026-12-27
The owner: "keep building polishing optimizing and making zona better", "everything is on the table to be reworked and improved", "we want everything ti look hyper realistic and consistent across the entire game", "and performance we need super smooth gameplay". The bar: `progress/up/bar.jpg` (four pictures of Red Canyon). Red Canyon itself is parked.

**What is new**
- Sky photographed and not painted, far mountains and mesas (`src/world/sky.ts`, `scripts/sky.mjs`), warm light and tone (`daylight.ts`), Astra's grounds: sand, snow, meadow, wood floor, street (`ground-paint.ts`, `terrain-paint.ts`).
- The sky is drawn where the haze closes (`sky.ts`, 0.97 of the drawing distance) and hides what is past it: a hill out there is all haze and was a blue cut-out against the far mesas.
- Desert: stones, scrub and pebbles by the square (`strewn.ts`), ridges of boulders (`worldgen/rock-heaps.ts`).
- Grass in clumps from one root, coloured by the ground under it (`src/world/grass.ts`); trees' far pictures (`tree-cards.ts`).
- Buildings: plans redrawn with a checker (`scripts/plan-check.ts`: 205 faults to 16 across 304 buildings), rooms in the brick block and the works office, walls, plaster, floors, ceilings repainted (page: `tools/walls.html`).
- Street lamps are wooden power poles with a factory lamp, wires hung from one to the next (`src/world/wires.ts`; the pole put together by `scripts/lamp-pole.mjs` from two Poly Haven scans). A pole is solid by its post alone (`POST` in `vegetation.ts`).
- Water with ripples, foam, depth; rods, worms, carp and mackerel (`src/sim/fishing.ts`, `server/fishing.ts`). PROTOCOL 82.
- Guns' flash, smoke, impacts, look (`src/game/gun-look.ts`); screens: menu, HUD, inventory.
- Rooms are lit by their windows (`src/world/room-light.ts`): each house says its windows (`Buildings.lit`), every lit shader reads the dozen nearest the eye. By day the picture opens up as an eye does when one steps in (`Film.look` in `daylight.ts`).
- Lamps in one list (`src/core/lamplight.ts`, `light-reach.ts`, `test/lamps-lit.test.ts`): they had gone dark on the branch and are lit again.
- Arena and battle royale off in one place: `src/core/arcade.ts`.
- Counted: players by week and month (`server/roster.ts`), how far visitors get and how long their start took (`server/came.ts`, the admin panel's "Where visitors stop").

### THE TWELVE HOURS OF 2026-12-28
The owner, 09:30 UTC: "we should build everything we discussed you should nto stop or ask me for input ... get this new version of zona ready that should be better in every way possible, and more performant". Pause at 95% of the week's usage.
- **One clean body** and clothes cut on it (`scripts/people/README.md`): the four AI bodies are gone. Guns sit in the shoulder, hands close on every gun by contact, a limp only with a broken leg.
- **New brand**: the word in shot steel (`scripts/brand/plate.mjs`), the loading screen made of it (`src/ui/loading-sign*.ts`, `tools/loading.html`), the menu over the survivor picked (`src/game/menu-scenes/home.ts`), banners (`scripts/brand/banner.mjs`), ember for gold (`src/ui/tokens.css`). The coin is spoken of only to who has given a wallet, and in Settings > Account.
- **Water**: swimming, drowning, hauling out (`src/game/swim.ts`), cars and helicopters drown (`FORD` in `src/sim/water.ts`, `HELI.dunk`), fish that nibble first.
- **The far country** past the map's edge is painted by the sky and loads nothing (`src/world/far-land*.ts`).
- **New places** (plan: `marketing/zona-plan-new-places.png`, approved), all merged: **Priozerny** on the lake (`src/sim/priozerny*.ts`), **Rudnogorsk** and its mine on both rims (`src/sim/rudnik*.ts`, `src/world/rudnik/`), **Kamenka** built again (`src/world/worldgen/kamenka.ts`), the **empty valley** (`src/sim/valley.ts`), five **camps of tents** (`src/sim/camps.ts`), and the villages off the grid: **Zelenaya Dolina** (`src/sim/dolina.ts`), Peski, Karavan, Bereg, Mys, Lipki, Ozerki. The church, hotel, market hall, bus station, truck garage and ore bins have rooms of their own (`src/world/public-rooms/`).
- At the release only whoever stands on the ground of a new place is set down afresh (REMADE and NEW_PLACES in `server/keep.ts`); WORLD_REV 33, LOOT_REV 30 and PROTOCOL 82 are already up: do not raise them again.
- The building trader moved to `-1022,-420`, on the rise north of Priozerny: the city's round had put it inside the Zona. The Zona's west line (x about -1950) runs through Rudnogorsk: the owner's to decide.
- **Rooms**: light falls from their own windows and darkens in the corners (`src/world/room-light.ts`), litter on every floor (`scripts/litter.mjs`, `src/world/house/litter.ts`), a pipe from every stove (`flues.ts`). A house's shapes are kept by name ACROSS houses: a name must hold `job.type` when the shape depends on the plan.
- **The far mountains** are rock: `src/world/worldgen/crags.ts` breaks the bare tops into ridges, keeping off all that stands there; `beyond.ts` goes on with them past the edge, `far-land.ts` paints cracks and ledges on the cliffs.
- **Weather** (`src/sim/weather.ts`): reckoned from the server's clock (`now` in the welcome) and nothing else sent, so everybody has the same sky; nine minutes a spell, two thirds of them clear. `src/game/weather.ts` drives it, `src/world/rain.ts` drops, splashes and the map of roofs, `src/world/weather-paint.ts` what every lit shader, the haze, the sky and the waters read of it, `src/core/weather-sound.ts` its sound. LOOKS AND SOUND ONLY: cold, wet clothes, sickness and drowned fires wait for the owner's word. On this machine `?weather=clear|grey|fog|rain|storm` holds one; pictures (`?quick`, `?view=`) are under a clear sky unless told.
- **Homes** lived in (`src/world/homes/`): 164 of them; the wall calendars say September 1991 (`scripts/homes-sheet.mjs`).
- **Muzzle fire** is made of the fire's own photographs, by gun, and none with a suppressor (`src/game/muzzle-flash.ts`; `node scripts/flash-sheet.mjs ak,ar15+can`). **Sand** runs over the desert in the wind (`src/world/blown-sand.ts`). The gate that keeps unmade shaders from holding the picture (`src/core/shaders.ts`) always gives the hands' scene its turn: without it a busy card drew no hands.
- **Worn gear** is the raw models hung as they came, never bent and never made anew (the owner, 2026-12-28): one line each in `GEAR` (`src/game/avatar/gear.ts`), found by measure (`progress/up/gear-fit.js`, `cap-fit.js`, `belt-gap.js`). No straps drawn by us.
- **Seats**: every body measured into every vehicle (`src/game/garage/seats.ts`, `avatar/seated.ts`; `tools/sandbox.html?car=jeep,police,heli&measure=1`).
- **Payouts are paused** (`api/_lib/paused.ts`): nothing paid or settled, the book kept as it stands, tags still counted.
- **Admin**: a page for the hour and the weather, for everybody at once (`server/sky.ts`, `/time`, `/weather`).
- **The front page** (`index.html`, `src/front/`) starts none of the game before PLAY; its pictures and films are in `public/front/`.
- Anything the server loads must read `import.meta.env?.DEV`, with the question mark: without it the server does not start, and only its own log says so.

**Ways of working made on the way**
- `node scripts/lane.mjs add|remove <name>`: a copy of the tree for one piece of work. `scripts/card-lock.mjs`: two pictures at once.
- `bash progress/up/view.sh "<name:x,y,z,yaw,pitch[,hour];...>" [w h]`: any views of the world, one run (y as `g1.7` is over the ground; the first view of a run may be off: put a throwaway first). `bash progress/up/rooms.sh "<type:floor>,..."`: any room of any building, the best corner found by itself.
- `tools/all.html?m=<regex>`: every model on one sheet.
- `node scripts/flight.mjs`: the start and a flight over the whole map, frame by frame, with what cost what; wants a quiet PC (about an hour, or one of `load`, `full`, `laptop`). `node scripts/flight/start-profile.mjs`: what the page is busy with till its menu.
- `?quick` on a dev page: the world alone, no loading screen.
- `src/dev/`: the walls, the sky, the water, a gun and the screens each alone on a page of its own (`docs/ARCHITECTURE.md`).
- `node scripts/test-changed.mjs`: only the tests a change can touch. `scripts/ship-check.mjs [main]`: what a release needs. `scripts/look-audit.mjs`: every model and picture against real measures. `scripts/dead.ts`, `scripts/plan-check.ts`.
- `scripts/look/flicker.js`: faces of two paints in one plane, which flicker, building by building (how to run it: its head).
- `progress/up/views.js`: `in:<type>[:n[:room]]` stands in a room of a building, in the corner opposite its window.
- `progress/up/tour2.js` and `tour3.js` (`JS=… SERVER=http://127.0.0.1:8080 bash progress/up/look.sh <name>`): every vehicle, wreck, the mine, the infected, in the whole game on the local server.
- `node progress/up/ask.mjs <port> <code>` asks a page that is stuck what it waits for; `where.mjs <port>` reads what its thread is in.
- `node scripts/glows.mjs [--mend <model>]`: models drawn white or black by what their files say. `node scripts/far-copy.mjs <id> [tris]`: one far copy. `node progress/up/pairs.mjs <run>`: before beside after, for the changelog.

**Measured, 2026-12-27 evening, against what is live** (2560×1440, this PC, turn about, the card let cool before each run: at 88 degrees it slows itself and everything reads three times too dear)
- A first visit at 50 Mbit to the menu: 22.9, 23.2, 23.2 s; live 44.2, 42.8, 43.6 (`progress/up/loader/pair.mjs`).
- 85 s of play on what new players were given until then (`BALANCED`, no grass): 84 and 83 frames a second, longest freeze 79 and 54 ms; live 73 and 73, 450 and 462 ms (`bash progress/up/cool-ab.sh`). `play.mjs` plays at full unless `PLAY_GFX` says otherwise.

- A new player on a computer starts with grass and smoothed edges (`FRESH` in `src/core/settings.ts`; the owner: "Turn it on"): the card took the same time in four still views; the figures are in HISTORY.md.
- The built copy on the local server (8080): menu, Deploy and a walk in the desert, no page errors (`node progress/up/join-built.mjs`; `window.__game` is a trap in a built page, so it goes by the page's buttons).

**Before it is released**
1. The owner has played it.
2. Walls baked again (`node scripts/solid-bake.mjs`, dev page up) if anything solid has moved since 2026-12-27 19:01: 40 seconds. Start the dev page afresh first if code was saved while it ran (it hands out a second copy of a saved file; the bake says so).
3. **Stashes and bases** settle themselves when the server starts: one that something new stands on is moved to open ground near by with everything in it (`server/rehome.ts`; the owner: "make sure player bases are not ruined or deleted"). `/healthz` says how many (`stashGuard`, `bases`).
4. `node scripts/ship-check.mjs` (it says what of the rest is owed: lean copies, changelog entry, map of the files).

### SINCE THE RELEASE (evening of 2026-12-28): on `battle-royale`, NOT live, wants a full deploy (PROTOCOL 83)
- **Guns first**: a carried gun is up before its player is let in (`src/game/carried.ts`, `game/enter.ts`), its files are fetched together and ahead of the rest, and its building goes before all other shared-out work (`breathe(…, gun)` in `src/core/breathe.ts`). Proven on the built page: AK in hand under 4 s after /give on a cold visit (about 7 before), and in the first picture on coming back. The tool: `progress/up/f9/cold.mjs`.
- **Rain and thunder** are recordings to Astra's brief (`src/core/weather-sound.ts`, `scripts/weather-sounds.mjs`, sources in `assets-src/sounds/weather`), quiet indoors, louder by a door or window (`src/game/shelter.ts`).
- **Standing**: weight on one leg, each body its own way, an idle gun let down (`src/game/avatar/at-ease.ts`).
- **F9 for everybody**: `src/ui/note.ts`, `server/notes.ts`, read in the admin panel under Reports. Phones have the feedback form only. On the owner's own copy `node scripts/pins.mjs` still lists them.
- **A page busy building hung up on the server that had just let it in** (4 s here, 12 s live, counted while the page itself stood still: `open` in `src/net/client.ts`): proven here, two drops in a row and then alone; only time awake counts now. Perhaps the rest of "it didnt put me in the world".
- **Delyanka was drawn at one height and walked on at another** (levelled in `heights`, not `surface`; live since the release): mended in `west.ts` `seen` (309f2806), the walls' print and the loot places unchanged. The whole suite ran 28 Dec evening: what failed was stale counts and this; mended, the rest passes.
- Bot check that did not let one in (b1a9ebe9: not proven by a run), house lights that came on at 15 m, roofs over stair heads, the ladder's sound, Kamenka's planks. The server's walls baked again for the planks.
- **One address for the owner**: http://localhost:8080 (`node scripts/local-build.mjs`); 5173 only while a picture is taken.
- **Logo and banner**: the grave with helmet and rifle by our lake (`progress/up/view/cross6.png`) accepted in tone, not yet put in; three squad banners sent (`progress/brand/v6`), none picked. The helmet's maker is to be credited when it ships (M1 Helmet by Melvin Stubbe, CC-BY-4.0).
- **Trailer**: in `lane/film`, 129 s, built and not filmed whole.

### What is live, and what is in it
- **Live since 2026-12-29 00:28 UTC:** site, server and `main` at `e5234898`, PROTOCOL 82. Mended since and NOT live: the bot check after an update, a failed gun asked for again, rooms lit from afar, F9 for admins, the menu's long message.
- **WORLD_REV and LOOT_REV are not raised, ever, for a change in one place.** What is kept in a house redrawn inside, or where a boulder has come up, is set clear of it by itself (`server/replan.ts`).
- **The server's walls** (`server/solids.bin.gz`) must be of the map as it is: `node scripts/solid-bake.mjs`, dev page up, after anything solid moved. Otherwise the server starts without walls and its log says `[walls] none`.
- **The way down** is whole and live: Bunker 17's Levels 1 to 3, the Old Mine, Bolotnaya, the Kupol, the train, the vault, and the chain of cards that opens them (`src/sim/sites.ts`, `server/sites.ts`).
- **Bandits**: the server's own armed survivors (`server/npcs.ts` and its `npc-*.ts`); live, seen by nobody in play yet: they go about by plans, up to three together (`npc-plans.ts`, `npc-roads.ts`; `scripts/npc-record.ts` runs them alone on the real map). They wear no tag, and a death by one leaves none.
- **Base building, gathering, crafting, raiding, traps** are live. C4 and satchel charges are held back ("coming soon").
- **Payouts**: rules in `api/_lib/payouts.ts`, the state at `/api/cashins?format=status`. The claim sweeps every coin the treasury made. Between players on one connection a tag still does not pay.
- **One address, many players**: `PER_ADDRESS` and `DEVICE_LIVE` are 0, any number, for a gaming café; set in Render's settings they win over that.
- **Pictures on a computer** are packed (KTX2, `public/assets/lean/512-256k/`): after a model changes, `node scripts/lean.mjs` and then `node scripts/lean-ktx.mjs`; nothing says when the second was forgotten.
- **Languages**: eight, from Settings > Game; players' chat is translated for whoever wants it.

## 3. Open tasks, in order
The owner's rules for all of it: visual quality first; once up to standard, move on; build cheap by design; develop
single things in the sandbox first; never change the ground round buried stashes.

0. **From the owner's first play of the release**: hands and gun late (mended, see SINCE THE RELEASE); a gun black on the ground: look at it on a built page.
0. **The hands, first after the release** (the owner, 2026-12-28): "when bandaging the right hand wrist is super bent ... we need to do all of the animations again. the hand and wrist positioning on some of the animations look SOO bad and goofy". Every use of an item in first person, bandaging first: a sheet of stills of each, no wrist past what a real one can do, and a test that says so.
1. **The cleanup** (`docs/CLEANUP-PLAN.md`): what is in the way of fast work, ranked, with figures.
2. **Seen in the characters and not mended** (2026-11-11): a few flecks at body 0's nape under the field jacket; a dark
   sliver across the T-shirt's front over the work trousers. How to look, and the traps in `scripts/wear.mjs`:
   HISTORY.md, 2026-11-11.
3. **A crowd crouching and standing will hitch**: a hit zone switched on or off costs a whole physics step (6 ms
   against 0.4). Send the zone far away and back instead. It wants two players to prove.
4. **Bandits**: seen by nobody but the owner in play since their fourth and fifth passes. No grenades and no cars.
5. **Phones**: packed pictures for them too (about 450 MB of the card less) want the owner's yes; the desert's cliff was
   drawn green on some.
6. **Anti-cheat, what is left** (`docs/ANTI-CHEAT.md`): walking through walls (phase 4), and doors on the server for
   players' rounds and sight (the bandits have them: `server/npc-doors.ts`).
7. **Server-run inventory**: no client authority over items; tag custody, the part that pays, is live.
8. **Later, not to be lost**: weather (rain, cold, shelter); crashed aircraft; attics; furniture to be searched
   everywhere; recorded sound for every generated one; the arena's wagers, round 2 (money: the owner's calls); a native
   app (an idea only); LAST, the Google Ads media (`progress/google-ads/plan.md`; never mention payouts or play to earn).

## 4. How the work runs
- **The owner's way**: short TL;DRs, pictures of work as it goes, a plan picture before anything big. Full URLs in chat,
  one per line, when they must download something; every model's licence checked first (record, description, the
  uploader's other uploads). They test by playing on 5173. When they say deploy, deploy at once; before that, nothing
  goes out, the site alone included.
- **Lanes**: a piece of work that must not break anybody else's pictures gets a copy of its own:
  `node scripts/lane.mjs add <name>` (`../zona-lanes/<name>`, branch `lane/<name>`), `... remove <name>` when it is in.
  Never by hand: the packages in it are a link to this copy's, and git, asked to remove a copy, deletes the real ones.
  CLAUDE.md says when lanes and agents are allowed at all. A lane commits to its own branch and never pushes; you judge
  its pictures yourself, then merge it (the owner: merge without asking) and tell the others to merge you.
- **One machine**: one headless game on the card at a time (`scripts/card-lock.mjs` queues them), three hidden Chromes
  in all, one full suite (`scripts/test-all.mjs` queues behind another). Never kill another's processes.
- **Tests**: `node scripts/test-changed.mjs` runs only what a change touches (names run those); the whole suite, once
  before a release: `node scripts/test-all.mjs [jobs]`, fewer jobs when others are at work. On a busy PC a server can take
  minutes to start: what fails is run again alone, and only that counts. A test that lists items fails when the rules
  change on purpose: bring its list up to date and say why.
- **A release**, on the owner's word:
  1. Merge the lanes. A conflict in `docs/ARCHITECTURE.md`: take either side, then `node scripts/architecture.mjs`.
  2. The dev page up: `node scripts/solid-bake.mjs`, last of all that touches the map.
  3. `node scripts/ship-check.mjs` until no line says MUST; `node scripts/typecheck.mjs; echo $?`; the suite.
  4. A changelog entry with pictures (`public/changelog/index.html`, pictures in `public/changelog/media/`; move the
     `Latest` tag to it), and `server/restart-note.json` (120 characters at most).
  5. If the ground changed: `npx tsx scripts/stash-guard.ts --cells` writes `server/changed-cells.json` again.
  6. From a clean copy of the commit: `git worktree add --detach <tmp> <commit>`; copy `.vercel` and
     `.env.local-server` into it; `cmd //c "mklink /J <tmp>\node_modules <repo>\node_modules"`; in it
     `node scripts/deploy.mjs --dry`, then `node scripts/deploy.mjs` (site, then the live server saves, then `main`).
     Stopped half way: `node scripts/deploy.mjs --server`.
  7. After: `/healthz` (protocol, `kept`, `stashGuard`), `/version.json`, `/api/cashins?format=status`;
     `git branch -f main <commit>`, the same for `site-live` and `hotfix`; the link first
     (`cmd //c "rmdir <tmp>\node_modules"`, seen to be gone), then `rm -rf <tmp>`, `git worktree prune`. Then this page.

## 5. Getting to know the codebase
- `docs/ARCHITECTURE.md`: every file, its size and what it is, and the tools for working on it. Start there, then read
  only the parts you need (grep first).
- The game in the browser: `src/game/game.ts` (the Game class, with a list of which file in `src/game/game/` holds each
  of its methods; what a feature keeps is in a class of its own: `game.sight`, `down`, `gesture`, `faces`, `about`,
  `supply`, `drums`), `src/game/weapons.ts` (guns, attachments and where they sit: `FIT`, `RED_DOT_AT`, `holoParts`),
  `src/ui/` (HUD, inventory `inventory-ui.ts`, admin panel `admin-ui.ts`, the door `door.ts`, the store).
- Shared rules: `src/sim/` (items in `src/sim/items/`: guns, parts with what each fits; loot; animals `animal-mind.ts`).
- The world: `src/world/worldgen.ts` and `src/world/worldgen/generate.ts` (one long function, its stages indexed at its
  head), buildings and their plans (`src/world/blueprints/`; `npx tsx scripts/plan-check.ts` walks every one), the fort (`castle*`).
- The server: `server/index.ts` (start-up in order, the loops), `server/handle.ts` (every message a player sends),
  `server/admin.ts` (every admin command), `server/keep.ts` (what outlives a restart). Payouts: `api/_lib/payouts.ts`.
- Seeing things: the sandbox `tools/sandbox.html` for one model, animation or screen (headless
  on the processor with `PLAY_NOWAIT=1 PLAY_GL=swiftshader` and `assets-src/_wf/me/sandbox-shot.js`); every screen of the
  game alone, `tools/screens.html` (`node scripts/screens.mjs`); any building with its lid off, `tools/walls.html`; the real game headless with
  `node assets-src/_wf/me/play.mjs <script.js> <out> 1600 900 "http://localhost:5173/zona?server=http://127.0.0.1:9"`
  (the dev page must be up: launch entry `zona-dev`). The harness in the page is `window.T` (`src/dev/harness.ts`:
  `T.boot()`, `T.kit()`, `T.give(id)`, `T.lineup({...})`, `T.tp`, `T.aim`) and the game is `window.__game`. Ready
  scripts to copy: `assets-src/_wf/me/inv-look.js` (inventory), `benelli-look.js` (sights hip and aimed),
  `deagle-mods-look.js` (a gun with parts, in the hands and on others), `door-shot.js` (the front page).
- Pictures of work go in `progress/<topic>/` (kept out of git, kept for the story).

## 6. Must-know nuances (beyond CLAUDE.md)
- **Models ship as copies**: computers draw every model from its lean copy at 512/256
  (`public/assets/lean/512-256/`), and bodies, clothes and whatever is held a size up only while close: in the hands,
  looked at, or within a few metres (`Assets.sharpen`, `src/game/near.ts`; which models: `src/core/near-models.ts`; the
  sizes: `DESK_CAP` and `DESK_NEAR` in `src/core/assets.ts`). Phones draw far things from `lean/256-128/` and the world
  copy near. `public/assets/models/hi/` holds each model as it came,
  which no player loads (`.vercelignore` keeps it off the site; tools like `scripts/sight-profile.mjs` read it).
- **Fixing a downloaded model**: edit its source in `assets-src/models/<dir>/` (keep the original beside it as
  `*.orig.*`), then `node scripts/packs.mjs <id> --force`, `node scripts/tier-now.mjs`, `node scripts/lods.mjs <id>`,
  `node scripts/lean.mjs`, and `npm run icons -- --only <item>` if its picture changes. `tier-now` also makes the copies
  of any other model that lacks them. Example: `assets-src/_wf/me/benelli-hood-fit.mjs` (the holo sight's hood).
- **A model stands by the middle of its box, on its lowest point** (`groundParts`, `src/core/gltf-utils.ts`), wherever its
  file has its origin; and a boulder, a stump or a log is then laid to the ground and sunk (`src/world/seat.ts`).
- **Never touch a collider that is off except to put it on**: Rapier takes it for changed and goes over all 73,000.
- **One holographic sight**: the Benelli's `sight` piece, taken off it by `holoParts()` for every gun that has `FIT.dot`;
  the item `red_dot` is the same piece (`model: 'benelli_m3', nodeRe: '^sight'`); `holo_sight.glb` only lends its lit
  mark. The AR-15's own sight is never shown (`never: ['foregrip', 'sight']`). A pistol's 1x red dot rides its slide
  unless `RED_DOT_AT` says `body` (the Desert Eagle's sits on its fixed barrel).
- **See-through, both sides** (`src/core/one-draw.ts`): such a material is drawn front-only over a doubled shape, so its
  `side` reads 0 at runtime by design. A see-through slit in a model is its geometry, not this.
- **Rebuild one garment at a time** (`node scripts/wear.mjs jeans`, then `lean.mjs`): all at once changes the flannel, the
  hoodie and the smock, whose files came from another state of the script.
- **Inventory**: the guns' panels are gone; each gun is two squares in the equipment strip with its parts under it.
- **Stashes**: never change the ground near a buried stash. The owner-only `/stashes` command lists them; the list must
  never be committed or copied into code or logs. The server's stash guard reports on `/healthz`.
- **Licences**: `assets-src/_not-licensed/` holds downloads that must never ship (README there). Poly Haven is free to
  use; any other site needs the owner's yes; nothing ripped.
- **Remote Control**: the owner may write from their phone, where the end-of-turn box does not show: put any question in
  your closing message.
- **Patching files**: the Edit tool for code. A Python patch must read and write with `encoding='utf-8'` and
  `newline=''` (the files hold non-ASCII; the default code page fails on them).
