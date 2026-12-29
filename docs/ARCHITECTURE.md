# ZONA: where the code is

Made by `node scripts/architecture.mjs` from the files themselves (size, and the first sentence of each file's header
comment): run it again after adding, moving or splitting a file. Read `CLAUDE.md` first. Five giant files were cut into
folders on 2026-10-14 (`src/game/game/`, `src/world/worldgen/`, `src/sim/castle/`, `src/world/castle-shape/`, and
`server/` beside `index.ts`): the old file is still there and still exports everything it did, so import from it.

## Tools for working on it

Each says at its head how it is used and why it is there.

| command | what it does |
|---|---|
| `node scripts/typecheck.mjs` | the types of the game, the server and the api at once; read its exit code |
| `node scripts/test-changed.mjs [commit]` | only the tests that read a file changed since that commit (or since the last one); `--list` names them and runs none; test names instead of a commit run those |
| `node scripts/test-all.mjs [jobs] [name ...]` | every test, several at a time, or those named |
| `node scripts/ship-check.mjs [live commit]` | what a release of this tree needs: PROTOCOL, WORLD_REV, LOOT_REV, the walls baked, the lean copies, the note, the changelog |
| `npx tsx scripts/dead.ts` | exports, files and methods nobody uses |
| `node scripts/forget.mjs [id ...] [--write]` | takes a model or a picture out whole (files, copies, manifest, config, credits), and refuses while anything names it; with no id, what lies there unknown |
| `npx tsx scripts/split/state.ts` | moves fields of `Game` into a class of their own, and every use of them with it |
| `npx tsx scripts/split/cut.ts, methods.ts` | cut a file or a class into parts without changing a line of what they move |
| `npx tsx scripts/split/imports.ts` | takes out the imports a move left unused |
| `npx tsx scripts/split/fingerprint.ts <file.json>` | proof that a move changed nothing: the prints of the whole world, before and after |


## api/_lib/

| file | lines | what it is |
|---|---:|---|
| `live.ts` | 25 | The payout system as it runs for real: the settings from the environment, the real chain, the real file store, the real clock. |
| `paid-before.ts` | 589 | The treasury's payments to players up to 2026-10-20T06:38:54.361Z, read off the chain (each with a receipt or a memo: 580 of them, 7.750265 SOL to 108 wallets). |
| `paused.ts` | 9 | Payouts paused (the owner, 2026-12-28: |
| `payouts.ts` | 1704 | Paying for dog tags. A tag cashed in is paid out of the treasury to the wallet the player gave; the treasury is kept topped up by collecting the coin's creator rewards; and every payment is written in a book the... |
| `posts.ts` | 21 | The posts of the game's X account that its main menu shows (see api/updates.ts), by the number at the end of each post's link: x.com/ZonaSOL_/status/<this>. |
| `pump.ts` | 264 | Creator rewards on pump.fun: where a coin's creator fees pile up, and the transactions that bring them home to the creator's wallet. |
| `shop-items.ts` | 115 | What the store sells (2026-10-22), read by the site's check (shop.ts), the store's page (src/ui/store/) and the game server (server/perks.ts). |
| `shop.ts` | 416 | The store's money (2026-10-22): a price quoted in SOL, the payment found on chain and checked, and the book of what was bought. |
| `solana.ts` | 443 | Just enough of Solana to pay somebody: keys, addresses, a transaction put together and signed by hand, and the handful of questions asked of an RPC node. |
| `store.ts` | 184 | Where the payout system keeps what it must not forget: one small JSON file (the book) in Vercel Blob. |

## api/

| file | lines | what it is |
|---|---:|---|
| `admin.ts` | 124 | Who may give orders on the game server, and who is kept off it: kept where a restart of the game server does not lose it (2026-10-11). |
| `boot.ts` | 33 | How the game's start went on somebody's machine. |
| `cashin.ts` | 45 | Called by the game server when a dog tag has been held for its full time (TAG_HOLD: twenty minutes), and again for as long as that tag has not been settled. |
| `cashins.ts` | 670 | The payouts page (/payouts, see vercel.json): what the treasury holds, what a tag pays now, every tag cashed in and what became of it, and every collection of creator rewards, each payment with the transaction... |
| `keep.ts` | 121 | What the game server must not forget between its restarts: everybody's character, and every stash (2026-10-12). |
| `store.ts` | 151 | The store (2026-10-22): its prices quoted in SOL, payments checked on chain, and who has what. |
| `tick.ts` | 37 | The housekeeping: collects the coin's creator rewards when enough are waiting, and goes back over the tags that are not settled yet (a payment still on its way, a tag waiting for the treasury or for tomorrow's limit). |
| `updates.ts` | 87 | The game's news, for its main menu: the last few posts of its X account, each with what it says, its picture or film, and where it is on X. |

## server/

| file | lines | what it is |
|---|---:|---|
| `acts.ts` | 577 | The server: what happens to players and things (locks, voice, carried things, seats, jeeps hurt and blown up, bodies, a kill). |
| `admin-bodies.ts` | 75 | Bodies cleared away by an admin, with whatever is on them: one (the one looked at, by its number, or the nearest), or every one within so many metres, as /delz puts down the infected (the owner, 2026-10-23: |
| `admin.ts` | 1073 | The server: what an admin can do that nobody else can (command: every slash command; login; putting a player off). |
| `aimwatch.ts` | 70 | The server: the bot check's own judging of an aim, run on every shot that hits a player in the world (2026-10-18, the owner, of bots that had passed the course and were punching players: |
| `animals.ts` | 222 | The server: the animals (2026-10-23). |
| `beds.ts` | 73 | Beds and sleeping bags as the server keeps them (2026-10-24, base building's fourth step). |
| `bodies.ts` | 90 | The bodies of the infected, searched as a player's is, and bodies cleared away by an admin. |
| `bodywatch.ts` | 201 | How a body moves, watched for a program walking it: standing on nothing, or to and fro on one spot doing nothing. |
| `botrules.ts` | 51 | The server: the numbers the bot rules go by, kept off the public code (the owner, 2026-10-18: |
| `boxes.ts` | 56 | A base's boxes as the server keeps them (2026-10-24, base building's fourth step). |
| `build.ts` | 395 | The server: base building (2026-10-24, the second step; the rules are src/sim/build/). |
| `came.ts` | 57 | How far each visitor gets, counted (2026-12-27: |
| `camp.ts` | 107 | The server: the trader camp (progression v3; the rules are src/sim/camp.ts and src/sim/jobs.ts). |
| `chat.ts` | 17 | A line of chat sent out, each reader having it in their own language (src/sim/chat-translate.ts). |
| `checks.ts` | 487 | The server: its own checks on where players say they are and what they say they did (moves, hills between, the zone, under the ground, gait). |
| `claims.ts` | 147 | The server: claims, upkeep and rot (2026-10-24, base building's third step; the rules are src/sim/build/upkeep.ts). |
| `craft.ts` | 175 | The server: crafting (2026-10-24, plan-crafting; the rules are src/sim/craft/). |
| `custody.ts` | 72 | Who holds each dog tag that can pay (one in `lootedTags`), as this server saw it change hands (2026-10-23, the owner: |
| `device.ts` | 93 | The server: the devices games run on (2026-10-16). |
| `doors.ts` | 51 | A base's doors as the server keeps them (2026-10-24, base building's fourth step; how a leaf swings, and what it may not swing through, is src/sim/build/doors.ts). |
| `drops.ts` | 131 | The server: supply drops and the helicopter that brings them. |
| `elite.ts` | 32 | The Elite: players whose last payout was at the top rate, each held by their key's hash (nobody's anything), with a crown by their name in chat (the owner, 2026-10-15: |
| `esp.ts` | 69 | An admin's far sight of the things about them (the owner, 2026-10-23: |
| `feedback.ts` | 73 | What players say from the menu's Feedback (src/sim/feedback.ts): kept with the world (keep.ts), told to every admin on as it comes, and listed in the admin panel above the reports. |
| `fishing.ts` | 84 | The server: fishing (2026-12-27; the rules are src/sim/fishing.ts). |
| `forge.ts` | 52 | The server: forges (2026-10-25, plan-crafting; the rules are src/sim/craft/forge.ts). |
| `gate.ts` | 794 | The server: who is let in and kept on (a life kept by the server, the bot check, the check that this is a person, bans, admins and roles). |
| `gather.ts` | 143 | The server: gathering (2026-10-24, base building's first step; the rules are src/sim/gather.ts). |
| `handle.ts` | 1202 | The server: handle, every message a player sends, checked and acted on. |
| `index.ts` | 1493 | ZONA game server. One process: serves the built client and runs the shared world over a WebSocket at /ws. |
| `keep.ts` | 950 | The server: what is kept between restarts (the save, the last word before a restart, a life put back). |
| `learn.ts` | 101 | The server: blueprints (progression v3; the rules are src/sim/craft/learn.ts). |
| `locks.ts` | 148 | Locks on a base as the server keeps them (2026-10-24, base building's fourth step; the rules are src/sim/build/locks.ts). |
| `notes.ts` | 59 | The pictures that come with players' F9 notes (src/ui/note.ts). |
| `npc-about.ts` | 191 | One of the server's survivors about a place with nobody to fight: where it comes to the map, what it picks up, a road it lies by, a window it looks out of. |
| `npc-doors.ts` | 86 | The map's doors, to the server's own survivors (2026-11-15). |
| `npc-fight.ts` | 502 | One of the server's survivors in a fight: cover, its sights, its rounds, running, the infected, and its end. |
| `npc-legs.ts` | 119 | How one of the server's survivors gets about: a step, the way round what is in it, and its turning. |
| `npc-mind.ts` | 61 | What kind of fighter each of the server's survivors is (2026-11-15). |
| `npc-plans.ts` | 752 | What a party of the server's survivors is about (2026-12-28). |
| `npc-roads.ts` | 137 | The way over the map from one place to another, for a party of the server's survivors (2026-12-28): hundreds of metres of it, round ridges, water and houses, along the road or the wood's edge, whichever they go by. |
| `npc-self.ts` | 251 | What one of the server's survivors is, how many there are and where, and the small questions every part of its mind asks (server/npcs.ts is their coming, their ten ticks a second and their end; npc-fight.ts the... |
| `npc-sight.ts` | 66 | What one of the server's survivors can see, and how soon (2026-11-15). |
| `npc-walk.ts` | 208 | Where one of the server's survivors can stand and walk, by the map's own walls and floors (2026-11-15). |
| `npcs.ts` | 313 | The server: armed survivors of its own (2026-11-14). |
| `party.ts` | 151 | Parties (2026-10-19), the lite first one: the owner, "players want to be able to team up with eachother, can we do a simple party system, with a very LITE indicator on friendlies ... |
| `perks.ts` | 97 | What players have bought at the store (2026-10-22), as the site's who-has-what list says it (api/store.ts): |
| `pinned.ts` | 52 | A player's name and payout wallet are fixed at their first cashed tag (the owner, 2026-10-22: |
| `plates.ts` | 121 | A store finish put on one gun (2026-10-22), Rust's way. |
| `players.ts` | 529 | The server: its players (who is connected, what each is told of the others, where a fresh one starts), what they send cleaned, and joining and leaving. |
| `proofs.ts` | 40 | What a page was banned for running, in full (the owner, 2026-10-27: |
| `queue.ts` | 149 | The server: the line to get in when it is full, and the leaderboard. |
| `raid.ts` | 162 | The server: raiding (base building's fifth step; the rules are src/sim/build/raid.ts). |
| `recycle.ts` | 61 | The server: recyclers (progression v3; the rules are src/sim/craft/recyclers.ts). |
| `rehome.ts` | 157 | A base the new map has put something through is moved whole to open ground near by. |
| `replan.ts` | 265 | Houses redrawn inside since something was kept in them (2026-12-27: nine kinds, among them every village house). |
| `reports.ts` | 75 | Reports from the death screen (src/sim/reports.ts has why; the page's form is src/ui/report.ts). |
| `roles.ts` | 72 | The server: the roles as the panel's Roles shows them, and whether an admin leaves a dog tag, set by an admin above them. |
| `roster.ts` | 78 | Everybody who has played, kept with the world, so that an admin can find and ban somebody who is neither on nor in "Left lately" (the owner, 2026-10-27: |
| `run-down.ts` | 23 | Where somebody killed at a run comes to lie (src/sim/run-down.ts): on ahead of where the round found them, if there is open floor for all of the way and the length of a body past it. |
| `salvage.ts` | 45 | The server: salvage (2026-10-25, plan-crafting; the rules are src/sim/craft/salvage.ts). |
| `searched.ts` | 220 | Crates, bodies, stashes, drops, furniture and bags lying about, gone through by several at once (2026-10-23, the owner's list: the "Opening…" wait and "Someone else is searching that"; "We should not have cut any... |
| `seen.ts` | 40 | Who has played lately, for the door's "N played today" (the owner, offered a true number in place of fake players to fill the count: |
| `sight.ts` | 103 | Where everybody is, told only to those who could see them (the owner, 2026-10-27: |
| `sites.ts` | 283 | The server: the way down's stops (the rules are src/sim/sites.ts). |
| `sky.ts` | 58 | The hour and the weather, and an admin's word over them (the owner, 2026-12-28: |
| `solid.ts` | 147 | A base's pieces as solid as the game has them, where the server judges (2026-10-24). |
| `stash-guard.ts` | 65 | The players' stashes against what this release changed on the map (2026-10-23, the owner: |
| `stash-list.ts` | 19 | Where every stash kept on the map lies, told to the owner alone by /stashes (server/admin.ts), so that a release that changes the map can be checked against them first (scripts/stash-guard.ts; the owner, 2026-10-23: |
| `stash-sight.ts` | 50 | A buried stash is told to a player only once they come near it (the owner, 2026-10-23: |
| `stash-spot.ts` | 55 | A buried stash whose ground the new map has put something on. |
| `storages.ts` | 55 | Furniture that holds the loot of its own places (src/sim/storage.ts): what is in it, as the server tells whoever opens it, and what they changed. |
| `store-admin.ts` | 54 | An admin's orders to the store's book (2026-10-22), from the STORE tab of their panel (src/ui/admin-store.ts): passed to the site, which keeps the book (api/store.ts), proved as the admin lists are (api/admin.ts):... |
| `tags.ts` | 279 | The server: cashed-in dog tags, who looted whose, and what a tag must have lived through to pay. |
| `throws.ts` | 65 | A thing thrown from somebody's hands, as the server believes it (src/sim/throw.ts has the throw itself): told as it leaves the hand ('toss': from where, how fast, at what power), and believed where its game then says... |
| `traps.ts` | 119 | The server: traps set on the ground (the rules are src/sim/traps.ts). |
| `walls.ts` | 110 | The map's own walls, floors and rocks on the server (the owner, 2026-10-27: |
| `west-cars.ts` | 47 | The west's car places (JEEP.refill): which stand a new car this second, and how long one of theirs may stand idle away from home. |
| `world.ts` | 260 | The server builds the same world the clients do, from the same code and seed, so loot points, crates, doors and spawn points line up exactly without sending the map. |
| `worn.ts` | 28 | Whether a player's own dog tag is round their neck, one a killer could take: what every game is told of each player, so that the tag is drawn on them only then (src/game/worn-tag.ts). |

## src/core/

| file | lines | what it is |
|---|---:|---|
| `ahead.worker.ts` | 33 | The start's files sent for while the page is building: a page that is busy asks for nothing and takes nothing in (Assets.ahead says what is asked for, and when). |
| `arcade.ts` | 41 | The Arena and the battle royale, put away for now (the owner, 2026-12-27: |
| `assets.ts` | 1191 |  |
| `audio.ts` | 3042 | Procedural audio. Every sound is synthesised from noise + oscillators at runtime: no licensed sample packs, tiny download, and endless variation per shot/step. Positional sounds use HRTF panners; gunshots get an... |
| `bones.ts` | 137 |  |
| `breathe.ts` | 193 | Work that nobody is waiting on this very frame (a model being made ready for the ground, a body for one of the infected who has come near, pictures sent on ahead to the graphics card) is done a few milliseconds at a... |
| `card-keep.ts` | 270 | Pictures taken off the graphics card that nothing in the world uses any more (2026-10-20, the owner: the card's memory at "7.4 of 8 GB — how do we reduce this?"). |
| `conversion.ts` | 16 | A player pressing to play, counted as a Google Ads conversion (the owner, 2026-10-22: |
| `device.ts` | 86 | What kind of device this is. |
| `embed.ts` | 17 | Played inside itch.io's page (the owner, 2026-10-23: |
| `full-later.ts` | 99 |  |
| `gamepad.ts` | 366 | A controller (PlayStation, Xbox, any the browser calls "standard"), read each frame, pressing the game's own controls by their names as the keyboard and the phone's buttons do (src/core/input.ts). |
| `gltf-utils.ts` | 201 |  |
| `input.ts` | 204 | Keyboard + mouse with pointer lock. |
| `keys.ts` | 188 | Which key does what, and how fast the mouse turns the head: both the player's to set (2026-10-12: |
| `lamplight.ts` | 74 | EVERY LAMP IN ONE LIST (2026-12-27). |
| `leave.ts` | 79 | Whether the page is being left on purpose (2026-10-14). |
| `light-reach.ts` | 118 | A lamp's light worked out only where it reaches (2026-10-20, the owner: |
| `model-light.ts` | 34 | How light a model's own paint is, put right (2026-12-27, the owner: |
| `near-models.ts` | 39 | Which model files a computer draws with their pictures at 1024 while they are close (DESK_NEAR and `sharpen` in src/core/assets.ts), where everything is drawn at 512. |
| `noise.ts` | 131 | Deterministic noise + RNG. |
| `one-draw.ts` | 123 | See-through things seen from both sides, drawn in one go and not two. |
| `pad-layout.ts` | 137 | A controller's buttons: what each does (the player's to change, as the keyboard's keys are: the owner, 2026-10-26, "controllers have asked for key remapping and rebinding options like we have for pc so they can make... |
| `pen.ts` | 8 | What a picture made for a thing in the world is drawn with: by the processor, and not by the card, as Chrome draws a page's own pictures. |
| `perf.ts` | 198 | Frame profiler + F3 overlay. |
| `physics.ts` | 252 | Rapier (Rust, compiled to WASM) physics. |
| `posed.ts` | 135 |  |
| `quick.ts` | 11 | `?quick` on a development page: the world to look at and nothing else, for a run that only takes pictures (the crew's wish, 2026-12-27: a picture of one place was a minute and a half, most of it a loading screen's... |
| `renderer.ts` | 965 |  |
| `settings.ts` | 170 | Graphics and sound options (Esc menu, Settings tab). |
| `shaders.ts` | 139 |  |
| `small.ts` | 46 | A picture made smaller on a thread of its own (2026-12-27, a play session timed frame by frame). |
| `small.worker.ts` | 15 | Pictures made smaller off the page's own thread (see small.ts). |
| `solid-later.ts` | 132 |  |
| `strips.ts` | 183 |  |
| `sums.ts` | 120 | Three's own sums over a shape's points (its box, its ball, the whole of it moved), done straight on the numbers the points are kept in. |
| `tiny.ts` | 107 |  |
| `upscale.ts` | 94 | The world drawn a little smaller than the screen and brought up to it (2026-12-27; the owner: |
| `weather-sound.ts` | 164 | The sound of rain and of thunder (src/game/weather.ts says how much of each). |

## src/dev/

| file | lines | what it is |
|---|---:|---|
| `all.ts` | 67 | Every model of the game on one sheet, each in a square of its own in the same daylight, so that the poor ones stand out beside the good ones (2026-12-28). |
| `beside.ts` | 148 | A model as it came beside what the game has made of it, row by row: the same view, the same light, the same size (2026-12-27; the owner: |
| `castle-post.ts` | 165 | `?post` on a development build: the fort on the mountain (src/world/castle.ts, the fort lane's, as its own page `?castle` stands it: on a plain ridge under the game's own sky and sun) with the signals post stood on... |
| `castle.ts` | 291 | `?castle` on a development build: the fort by itself (src/world/castle.ts), stood on a plain ridge under the game's own sky, sun and shadows, with the game's own survivor to walk it. |
| `clip.ts` | 138 | Cutting pictures and short films out of a film that is already made, in a browser: there is no other cutter on the machine. |
| `crossing.ts` | 114 | Big things that stand through one another, through a fence or through a house's wall, by the boxes their models fill as they are set down. |
| `fit.ts` | 108 | Fitting what is worn on the chest to the body, by measure and not by eye (dev only). |
| `flash-sheet.ts` | 60 | A shot, picture by picture: each gun's flame over one's own barrel, and the same shot by somebody else, coming at the eye and across it. |
| `flicker.ts` | 109 | Faces of the buildings that lie in one plane, one over the other, in two paints, and so flicker as somebody walks by: what scripts/look/flicker.js counts in the page, counted from the plan alone in seconds, with no... |
| `flight-record.ts` | 119 | A play session recorded to be played again, exactly, by the tests (development builds only, never shipped). |
| `floating.ts` | 83 | What lies or stands on the open ground with air under it, over every prop on the map: each model's own underside, a piece of its length at a time, set down as the game sets it, against the ground under that piece... |
| `fp-close.ts` | 157 | Works out a hold for ../game/fp-hold.ts on the gun's own skin (the bench only: |
| `gunbench.ts` | 296 | The guns' and the bodies' own page (tools/gunbench.html): what is in the hands and who is met, drawn by the game's own renderer, light, hands and effects, on thirty metres of sand with a wall, a roof and a patch of... |
| `harness.ts` | 632 | Development-only test harness (window.T). |
| `held-sheet.ts` | 287 | One picture for one thing in the hands: what it is like to hold and to use, first person above, everybody else's view of it below, the same moments every time (scripts/held-sheet.mjs <things> runs it on the small... |
| `look.ts` | 294 | Development-only tools for LOOKING at the game (window.D), beside the harness that drives it (window.T). |
| `overlap.ts` | 131 | Where two faces lie in one plane, facing the same way, over the same ground: the two are drawn turn and turn about and the wall flickers there ("z-fighting"). |
| `parts-count.ts` | 44 | What the relief on the buildings comes to, without a browser: npx tsx src/dev/parts-count.ts [type] Shapes and triangles kept, places stood, and faults (a NaN, a face turned inside out against its normals, an empty... |
| `pins-zona.ts` | 50 | F9 pins a note to what is seen, with its place and its picture, for whoever mends it (the owner, 2026-12-27, sharing x.com/kurotori4423's: |
| `poster.ts` | 1542 | The squad's map: a poster. |
| `ruins.ts` | 160 | `?ruins` on a development build: the ruined town (src/sim/ruins.ts) stood by itself on land of its own, in the game as it is, to be walked and looked at before it has a place on the map. |
| `sandbox-body.ts` | 312 | The game's own bodies on the sandbox floor (src/dev/sandbox.ts `&bodies=`): each one stood, crouched or lying, holding what it is told and going the way it is told, posed by the game's own Avatar (the motion... |
| `sandbox-build.ts` | 800 | The sandbox's base-building scenes (2026-10-24): each step of base building looked at on the plain floor before the world (the owner: |
| `sandbox-car.ts` | 286 | Every vehicle with its seats filled (src/dev/sandbox.ts `&car=`): the game's own models (garage/models.ts), its own bodies and its own seats (SEATS_OF, SIT_OF in garage.ts), so that a body put in a seat is judged,... |
| `sandbox-heads.ts` | 32 | The portraits a list of people shows (src/ui/icons.ts renderDoll, `face`: the admin panel, the player list, the kill feed), on the sandbox (src/dev/sandbox.ts `&ui=heads`): a row for each of the four bodies, a column... |
| `sandbox-infected.ts` | 199 | The infected in the sandbox as the game draws them (src/dev/sandbox.ts, &infected=): made by the game's own Avatar, with their kind's movements and the look their number gives them, and stepped by the game's own pose... |
| `sandbox-inventory.ts` | 316 | The sandbox's screens (2026-10-24, the owner: |
| `sandbox-screens.ts` | 237 | The game's screens, one address each, over a still of the world (2026-12-27: every screen to be judged and polished without the world, the graphics card or a server). |
| `sandbox-sim.ts` | 167 | The sandbox's behaviour checks (2026-10-24, the owner: |
| `sandbox.ts` | 401 | The sandbox (the stage until 2026-10-24, the owner: |
| `screens.ts` | 27 | The page of the game's screens (tools/screens.html): one address, one screen, over a still of the world, with no world made and no graphics card asked for (src/dev/sandbox-screens.ts says what there is). |
| `sky.ts` | 43 | The game's sky alone (tools/sky.html): eight ways round at the horizon, four higher up, as the game draws it by day; the last two rows by evening and by night. |
| `sounds.ts` | 476 | Development only: `?sounds` on the dev page (http://localhost:5173/?sounds). Not the game: a page to hear its sounds on, for whoever can hear. Whoever chose the recordings could not, and chose them by their names and... |
| `stance.ts` | 546 | Development-only measure of how a gun is held by a body seen from outside (window.ST), beside the harness that drives the game (window.T). |
| `sweep.ts` | 313 | Development-only numbers for every animation (window.S), beside the harness that drives the game (window.T) and the tools that photograph it (window.D). |
| `towns.ts` | 130 | `?towns` on a development build: a new town (src/sim/towns.ts) stood on level ground of its own in the north-west corner of today's map, in the game as it is, to be walked and looked at before it has its place in the... |
| `viewer.ts` | 85 | A look at models as the game will load them, without starting the game: for whoever is fitting a new one. |
| `walls-views.ts` | 121 | The places the walls are looked at from (src/dev/walls.ts): a building by its id, the eye at (ex, ez) looking at (lx, ly, lz) in the building's own frame, metres, its front +z, heights over its floor; or a place on... |
| `walls.ts` | 175 | WHAT IS BUILT, BY ITSELF (2026-12-27): the real light, ground, houses, roads, bridges and yard props of the map, and nothing else (no forest, loot, people or game), so that a change to a wall's paint is seen in half... |
| `water.ts` | 149 | `?water` on a development build: the water by itself (src/world/water.ts, src/world/ocean.ts), in a small valley with a river, a lake, a swamp and a stretch of shore, under the game's own sky, sun and shadows. |
| `weigh.ts` | 36 |  |
| `yard.ts` | 156 | The yard's own page (tools/yard.html): the recycler at work and the traders' outposts, drawn by the game's own renderer, light, lamps and effects on a plot of sloping ground, with nothing else of the game up. |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `about.ts` | 21 | What lies about the player: when the open pockets look again at the ground, and the bodies, crates and boxes within reach that are opened with them. |
| `admin-sight.ts` | 63 | What an admin sees that nobody else does: the names, the loot, the animals and the infected far off, the view free of the body, somebody else's shoulder, the night's sight; and when each was last asked of the server. |
| `airdrop.ts` | 363 | The helicopter that brings a supply drop, and the crate coming down under its canopy: what is seen of them and what is heard (2026-10-13). |
| `animal-look.ts` | 107 | How an animal's coat takes the light. |
| `animals.ts` | 601 | The animals as the game draws them (2026-10-23). |
| `arms.ts` | 553 | First-person arms, for everything that is held and has no hands of its own: a hatchet, a tin of beans, bare fists. |
| `avatar.ts` | 775 | The survivor's body. Used for the local player (the shadow, the flight in from the menu, and the body you see when you look down) and for every other character in the world. |

## src/game/avatar/

| file | lines | what it is |
|---|---:|---|
| `acts.ts` | 253 | What the body is told to do: blows, flinches, deaths, gestures, emotes and the wheel's calls, lying, sitting, leaning; and a clip laid over the rest. |
| `at-ease.ts` | 85 | Standing as people stand (the owner, 2026-12-28, of a squad stood together: |
| `bend.ts` | 87 | A vest is one stiff piece hung on the upper back, and a body is not: shouldering a rifle turns the chest a quarter of the way out of line with the belly, and the whole rig went with it, its pouches swung out before... |
| `climbing.ts` | 61 | A body on a ladder: the captured climb, played by how high it has got, its hands and feet then put on the rungs themselves (src/game/rungs.ts). |
| `close-loop.ts` | 35 |  |
| `deeds.ts` | 79 | What a survivor's body does besides stepping, on the same motion capture as its steps (src/game/avatar/gait.ts): how it goes down and how it takes a shot (in the body's own blend, in place of the old clips), and the... |
| `dress.ts` | 218 | What the body wears and carries: slung guns, worn gear, the dog tag, and what is on the face that a stock goes round. |
| `dying.ts` | 151 | What was in the hands of somebody going down (the owner, 2026-12-27: |
| `eyes-ahead.ts` | 30 | The head held to the way the body looks, whatever the movement under it does with it. |
| `feet.ts` | 477 | Feet held to the ground (the owner, 2026-12-27: |
| `gait.ts` | 274 | The body's steps, on motion capture (the owner, 2026-10-25: |
| `gear.ts` | 273 | What is worn, and where it sits on the body: hats, masks and vests on their bones, and what a mask hides of the head under it. |
| `gestures.ts` | 271 | The arms at the things they do of their own: fists up on guard and a punch thrown from it, the hands at work on something that is not a weapon (food, a drink, a dressing), and the wheel's calls (a wave, a point,... |
| `going-down.ts` | 60 | Somebody killed at a run, going down with the run still in them (src/sim/run-down.ts): their legs go on under them as the fall comes in (deathRun in deeds.ts), and the whole of them on over the ground, ever slower,... |
| `grasp.ts` | 403 | A body's hands closed on the gun it really holds (2026-12-28, the owner's marks on a picture of the AK and the AR-15: the fingers stood curled in the air beside the fore-end). |
| `hands.ts` | 292 | The hands: what is held (taken up, put away), the two-bone arms reaching for grips, fingers curled and thumbs laid. |
| `husk.ts` | 549 | What one of the infected's bodies does, frame by frame (the owner, 2026-12-27: |
| `loading.ts` | 221 | A gun being loaded, as everybody else sees it (the owner, 2026-12-27: |
| `make.ts` | 445 | The body: making it from its file (the skeleton the clips play on, the one drawn, the first-person copy), its look, and putting it away. |
| `pack-lean.ts` | 43 | A pack hangs from the shoulders and lies on the small of the back. |
| `pose.ts` | 222 | The body's clips and the numbers they are played by: which clips there are, lying, sitting, the live-tunable POSE table and the stances a gun is held in. |
| `seated.ts` | 192 | A body sat in a vehicle: put on the cushion by its hips, laid back against the seat, its head kept under the roof with whatever it wears on it, its feet on the floor and its hands at the wheel, whoever it is and... |
| `sick.ts` | 56 | The infected's feet kept on the ground, and a joint of theirs turned: what src/game/avatar/husk.ts works them with. |
| `stow.ts` | 86 | Something put away and something else taken out, as everybody else sees it (the owner, 2026-12-27: |
| `swimming.ts` | 45 | A body afloat: the captured strokes (deeds.ts: |
| `update.ts` | 972 | Each frame: the clips blended by what the body is doing, and everything posed on top of them. |
| `weight.ts` | 114 | A body has weight (the owner, 2026-12-27: |
| `wounds.ts` | 74 | Wounds on the body, and the infected's shared paints while they are unhurt. |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `blast.ts` | 898 | A blast: a grenade, a drum of fuel, a car going up. |

## src/game/blast/

| file | lines | what it is |
|---|---:|---|
| `rules.ts` | 298 | What a blast is made of: the kinds, their sizes and times, the dust of each ground, and the pictures' places on the sheet. |
| `shaders.ts` | 269 | The shaders blasts are drawn by: the cards of fire, smoke and dust, and what is thrown out of the ground. |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `body-look.ts` | 133 | Rest-space detail stays on the cloth as the skeleton bends. |
| `bolt.ts` | 90 | The bolt-hole's hatch, in the floor of the cellar beside the camp's far barracks (src/sim/bunker-wings.ts). |
| `botcheck-strip.ts` | 368 | The bot check as it was until 2026-10-15, kept for the ninth film (src/trailer/shots9.ts), which shows it: the game's own is the round course now (./botcheck.ts). |
| `botcheck.ts` | 480 | The bot check, as the player meets it: a round yard high over the middle of the map, walls and a hut and a catwalk in it, and six figures about it that the server walks and the server shows (src/sim/course.ts: read... |

## src/game/br/

| file | lines | what it is |
|---|---:|---|
| `cut.ts` | 30 | The battle royale's map for a page (2026-10-21): which of the three it is on, and its edge. |
| `look.ts` | 183 | What the battle royale puts in the world to be seen (2026-10-21): a faint ring of its rarity's colour round a thing on the ground, which turns slowly; the circle's edge, a faint wall in the gas's colour; the plane... |
| `mode.ts` | 499 | The battle royale in the game (2026-10-21): what the server says of the match, kept and shown (src/ui/br/hud.ts, ./look.ts), and what this player does in it: the six slots on keys 1-6, F to take a thing or to get a... |

## src/game/building/

| file | lines | what it is |
|---|---:|---|
| `aim.ts` | 341 | Where a piece would go: the plan held up, what it lines up with, and the ghost of it. |
| `beds.ts` | 127 | Beds and sleeping bags on the death screen (2026-10-24, base building's fourth step; the server's side server/beds.ts). |
| `boxes.ts` | 79 | A base's boxes in the game (2026-10-24, base building's fourth step; the server's side server/boxes.ts): each a store opened with F and filled as a crate is. |
| `claim-panel.ts` | 66 | The claim's own screen, as Rust's tool cupboard (the owner, 2026-10-25: |
| `claims.ts` | 242 | A base's claim as the game has it (2026-10-24, base building's third step; the server's side server/claims.ts). |
| `doors.ts` | 67 | A base's doors in the game (2026-10-24, base building's fourth step): |
| `draw.ts` | 488 | The bases as they are drawn and stood on (2026-10-24). |
| `flags.ts` | 132 | Each claim's pole and its flag. |
| `give.ts` | 64 | A bed or a sleeping bag of one's own given to somebody in one's party (the owner, 2026-10-27): looked at, G tapped goes through the party's members on the server, G held gives it to the one named. |
| `hammer.ts` | 296 | The hammer and the wheel: what is mended, upgraded, picked up and taken down, and what each choice on the wheel does. |
| `icons.ts` | 102 | The wheel's pictures (2026-10-24, the owner: |
| `index.ts` | 488 | Base building as the game has it (2026-10-24, the second step; the rules are src/sim/build/, the server's side server/build.ts). |
| `ladders.ts` | 118 | Ladders in the game (2026-10-24, base building's fourth step): a ladder leant on a wall, and the ladder under a hatch. |
| `locks.ts` | 284 | Locks in the game (2026-10-24, base building's fourth step; the rules src/sim/build/locks.ts, the server's side server/locks.ts). |
| `look.ts` | 352 | How a piece of a base looks (2026-10-24): its solids (src/sim/build/solids.ts) made into one shape for each kind and tier, and one paint for each tier, from Poly Haven's pictures (the owner's yes, plan v2: |
| `models.ts` | 417 | Base pieces drawn from models (2026-10-25: the navigator's queue, "Every Higgsfield model in: items, doors, furniture, palisade, gates"), in place of the boxes their solids are drawn as (src/sim/build/solids.ts). |
| `pickup.ts` | 50 | A thing set down in one's own base picked up whole by hand, with nothing in particular in the hands (the owner, 2026-10-26: |
| `prints.ts` | 190 | Blueprints in the game (2026-10-24, base building's fourth step; the rules src/sim/build/blueprints.ts). |
| `raid.ts` | 515 | Raiding in the game (src/sim/build/raid.ts the rules, src/sim/build/charges.ts every figure of a charge, server/raid.ts the server's side). |
| `told.ts` | 94 | What the server says of the bases: laid, gone, hurt, claimed, kept up. |
| `torches.ts` | 148 | Torches (2026-10-24, base building's fourth step). |
| `wheel.ts` | 103 | The building's two wheels (2026-10-24), on the game's one radial menu (src/ui/radial.ts): the plan's, its groups of pieces round the inside and the pieces of the group pointed at round the outside; and the hammer's,... |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `camera.ts` | 111 | Camera director: the view from the survivor's eyes, and the flight into them from the menu's aerial shot. |
| `camp.ts` | 227 | The trader camp as the game has it (progression v3; the rules are src/sim/camp.ts, the server's side server/camp.ts): its outposts where the camp's layer lays them (src/game/outpost.ts), each counter's trader... |
| `carried.ts` | 33 | The guns a player carries, kept on their own computer, so that they are built behind the menu the next time they come: what they carry is the server's to say, and it says it only once they are in. |
| `carry.ts` | 48 | What a thing held in the hand does because it has weight and somebody is walking with it: it trails the eye through a turn and swings on after it, no two steps carry it quite the same, a run throws it from side to... |
| `cases.ts` | 90 | Spent cases in the world. |
| `cellars.ts` | 77 | The basements as the game has them (src/sim/basements.ts): a bulb hung in each of their rooms and over the foot of their steps, lit for whoever is near enough to see by it, and how dark it is down there for the eye. |
| `character.ts` | 93 | A character other than the local player: body, hit zones (head / torso / legs) and health. |
| `clip-load.ts` | 72 | The Mosin's clip going in (2026-12-28). |
| `craft-forge.ts` | 174 | Forges as the game draws them (2026-10-25, plan-crafting; the rules are src/sim/craft/forge.ts, the server's side server/forge.ts), and the other pieces of crafting drawn by a model of their own (the research table):... |
| `craft-recyclers.ts` | 138 | Recyclers as the game has them (progression v3; the rules and the layer are src/sim/craft/recyclers.ts, the server's side server/recycle.ts): each machine where the layer laid it (drawn, solid and at work:... |
| `craft-salvage.ts` | 81 | Salvage as the game has it (2026-10-25, plan-crafting; the rules are src/sim/craft/salvage.ts, the server's side server/salvage.ts). |
| `craft-wrecks.ts` | 60 | Salvage's wrecks as the game draws them (2026-10-25; the layer is src/sim/craft/wrecks.ts): each wreck's model where the layer laid it, solid to a body and a bullet as the map's own cars are (a box round it), drawn... |
| `crafting.ts` | 299 | Crafting as the game has it (2026-10-24, plan-crafting; the rules are src/sim/craft/, the server's side server/craft.ts). |
| `crowns.ts` | 50 | How much of the sun and the sky the trees over one's head let down. |
| `doll.ts` | 1055 | The survivor in the middle of the inventory, alive. |
| `drums.ts` | 70 | The fuel drums (see src/sim/barrels.ts): one shot or caught in a blast goes up, sets off the next one along a moment later, and is stood up again after a while. |
| `effects.ts` | 641 | Impact / weapon effects: billboard particle pool (dust, debris, sparks, blood), bullet-hole decals, muzzle flash light. |

## src/game/effects/

| file | lines | what it is |
|---|---:|---|
| `bit-shade.ts` | 163 | How every loose bit is drawn (dust, smoke, chips, drops, sparks, a tracer): one card each, turned to the eye and drawn out along the way it goes. |
| `smoke.ts` | 236 | Effects: smoke and dust that goes on: a car alight, a campfire, tyres, flares and smoke grenades. |
| `stains.ts` | 150 | Effects: what stays on the ground and the walls: blood, pools of it, and bullet holes. |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `faces.ts` | 14 | How everybody is dressed, as their games said it, and the pictures of them made from it (the panel's heads, the portrait): what was last sent of this player's own, and what is drawn already. |
| `finish.ts` | 314 | A finish bought at the store (2026-10-22): the gun's own model, its metal plated in gold or nickel and buffed. |
| `fires.ts` | 354 | Campfires as the game has them (the rules are in src/sim/fires.ts): which fireplaces are alight and for how long yet, the ring of stones and wood that stands at each (cold, or burning), the flames and the smoke of... |
| `fishing.ts` | 384 | Fishing as the game has it (2026-12-27; the owner: |
| `flames.ts` | 648 | The flames of a fire: the ones that came with the campfire, moving the way they came, mended. |
| `flip-sights.ts` | 46 | Flip-up sights: the pair the MP7 came with, on the guns that came with a rail and nothing on it (the AR-15, the bolt rifle, the .50 and the Barrett). |
| `fp-hold.ts` | 179 | How our own hands close on a gun whose pack was drawn round another gun (2026-12-28, the owner: |
| `game.ts` | 2244 | The game: owns every system, runs the frame loop, and decides who is in charge of what. |

## src/game/game/

| file | lines | what it is |
|---|---:|---|
| `drops.ts` | 658 | The game: supply drops, targets when playing alone, and the flow of a life (death, respawn, pause). |
| `enter.ts` | 828 | The game: entering the world (joining a server or playing alone, the bot check's range, dressing the player). |
| `frame.ts` | 818 | The game: every frame (the main loop: input, the world, the camera, the sound, the HUD). |
| `guns.ts` | 505 | The game: attachments and magazines. |
| `hands.ts` | 774 | The game: inventory moves, the hot keys and the hands, and what an admin can do. |
| `hunt.ts` | 100 | The game: gutting and skinning an animal (2026-10-23). |
| `interact.ts` | 465 | The game: what is looked at and done with F (doors, containers, cars, fires, loot). |
| `items.ts` | 767 | The game: using things (eating, healing, reading, the radio) and the emote wheel. |
| `online.ts` | 1173 | The game: multiplayer (what the server says, wired to what is done about it; other players, bodies, stashes). |
| `reclaim.ts` | 40 | The game: a survivor's gear taken back off their own body at one press (the owner, 2026-10-25: |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `garage.ts` | 896 | Every jeep in this game, and the one the player is sitting in: getting in and out, the view from behind it, who it runs over, what it sounds like, how it burns, and keeping the server (and through it everybody else)... |

## src/game/garage/

| file | lines | what it is |
|---|---:|---|
| `models.ts` | 213 | What a vehicle is drawn by: its wheels, doors and glass found in its model and made ready, the police car's paint, the helicopter's rotors. |
| `seats.ts` | 67 | The seats of every vehicle: where whoever sits in each is put, and how they sit there (src/game/avatar/seated.ts). |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `gas.ts` | 346 | The gas as the game has it. |
| `gathering.ts` | 239 | Gathering as the game has it (2026-10-24, base building's first step; the rules are src/sim/gather.ts, the server's side server/gather.ts). |
| `gesture-state.ts` | 20 | The wheel of gestures and calls, and what the body was last told to do by it: held, danced, or said. |
| `goggles.ts` | 24 | Night vision: carried, and N puts it to the eye (src/sim/items/toys.ts). |
| `grenades.ts` | 137 | Thrown grenades. A grenade is a point flying under gravity that bounces off the world and goes off when its fuse runs out. Everyone is told where it left the hand and how fast (see the 'nade' message), and every game... |
| `gun-kick.ts` | 93 | How a gun jumps in the hands with a shot, over what its pack has drawn. |
| `gun-look.ts` | 433 |  |
| `hands-on.ts` | 390 | Our own arms on a pack drawn round another maker's arms (2026-10-17). |
| `held-kit.ts` | 233 |  |
| `held-mocap.ts` | 90 | First person on the motion capture (the owner, 2026-10-25: |
| `held-mouth.ts` | 93 | Eating, drinking and looking through a pair of glasses: when the thing is at the mouth and how it is turned there, for one's own hands (weapons.ts) and for the arms everybody else sees (avatar/gestures.ts) alike. |
| `held-size.ts` | 33 | How big a building material is in the hands (2026-10-24). |
| `heli.ts` | 275 | The helicopter as it is in one game (2026-10-14): a Jeep (src/game/vehicle.ts) in everything but how it moves and what turns on it, so that getting in and out, the seats, the view, being told of it by the server and... |
| `horns.ts` | 89 | A car's horn (H, held) and a police car's siren (J, on and off): the owner, 2026-10-14, "we need to add honking to the cars, and maybe a siren for the cop car, but siren not important definitley need honk". |
| `in-fist.ts` | 139 | A thing that is neither gun nor club, in a body's right fist (2026-10-24, moved here out of src/game/doll.ts, where the inventory's figure holds a bandage, a tin, a flask or a magazine so): the way a thing to hit... |
| `infected-kinds.ts` | 119 | The twelve kinds of the infected, and which one each is (the owner, 2026-10-25: |
| `infected-look.ts` | 173 | Each of the infected dressed as no other of its kind is (2026-10-25, from the owner's AAA bar: |
| `infected-moves.ts` | 58 | How the infected move: motion capture from Higgsfield's library (the owner, 2026-10-25: |
| `infected.ts` | 771 | The infected, as this game draws and (for the ones near its own player) moves them. |

## src/game/infected/

| file | lines | what it is |
|---|---:|---|
| `fight.ts` | 161 | How one of the infected that this game moves comes at somebody: the start as it knows them, the run at them, which blow and when, and what stops it. |
| `horde.ts` | 482 | All the infected of a game together: who is about, who runs which, what they hear, the bunker's own ways, and what the server says of them. |
| `show.ts` | 192 | What is seen and heard of one of the infected, in every game alike, from what each is told of it (its mode and what it is at: |
| `ways.ts` | 178 | How one of the infected this game moves gets about: what it stands on, a step into where there is room, and the way to somewhere by doors, stairs and the bunker's own. |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `key-hints.ts` | 178 | The keys that do something now, for the bottom-left corner: swapped as what the player is doing changes. |
| `lamps.ts` | 373 | Lamps: the lights people carry, the ones a jeep drives behind, and the ones that stand in the street. |
| `lift.ts` | 203 | The goods lift between Bunker 17's first two levels (the owner, 2026-10-31: a real cab, not a bar and a blink). |
| `load-show.ts` | 41 | How a gun is held up to be loaded, in one's own hands. |
| `lockers.ts` | 193 | The doors and lids of what is searched (the rule is in src/sim/crates.ts, HUNG): a locker's leaves and a crate's lid, hung on their hinges, shut until somebody has the thing open and swung wide for as long as they do. |
| `look.ts` | 306 | What a survivor looks like: jacket and trouser colours, skin, hair. |
| `loot.ts` | 447 | World items: the Central Economy decides *what* exists where; this module gives each entry a mesh + an interaction trigger, rests it properly on whatever it lies on (shelf, table, floor, sloped ground) and manages... |

## src/game/loot/

| file | lines | what it is |
|---|---:|---|
| `batches.ts` | 163 | Things of one kind drawn together, however many lie about. |
| `lying.ts` | 297 | One thing lying in the world, and a box, a stash or a body things are in. |
| `models.ts` | 373 | What each thing is drawn by as it lies on the ground: its model made ready once, whole, and lighter for afar. |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `marks.ts` | 173 | The marks a round leaves, by what it hit: worked out as a surface with a depth, and its colour and its slopes both taken from that, so that a hole has a lit side and a shaded one as everything round it has (they were... |
| `menu-eye.ts` | 28 |  |
| `menu-order.ts` | 90 | Which of the menu's scenes are shown first, which are said to be new, and what a browser remembers of having been shown. |
| `menu-scenes-new.ts` | 483 | The menu's scenes of what came to the game after 2026-10-13 (the owner, 2026-10-31: |
| `menu-scenes.ts` | 739 | What goes on behind the menu before a game is started: the Zone itself, with things happening in it. |

## src/game/menu-scenes/

| file | lines | what it is |
|---|---:|---|
| `country.ts` | 410 | The scenes out of doors and under the ground: a stash buried, a fire, a drop, the snow, the gas, the camp, the bunker. |
| `fights.ts` | 326 | The scenes of a fight: a chase, a firefight, a last stand, and one for each kind of gun. |
| `find.ts` | 142 | Finding somewhere to stage a scene: the ground, the roads, the buildings, what stands in the way. |
| `home.ts` | 61 | What the menu opens on, and comes back to between its scenes: the survivor who is picked, standing on the ridge over the valley with the fort below, in the low sun. |
| `places.ts` | 288 | The scenes of a place: the hospital, the ward, the morgue, the cells, the headquarters, the works. |

## src/game/

| file | lines | what it is |
|---|---:|---|
| `mocap-switch.ts` | 8 | The hands on motion capture (the blow, the jab, the sips and a grenade's follow-through in first person, and the body's blow, jab and drink seen by everybody: src/game/held-mocap.ts, the slash and the drink of... |
| `modes.ts` | 147 | The three games of one page (the owner, 2026-10-21: |
| `muzzle-flash.ts` | 326 | The flame at a gun's muzzle, made of the same photographs of fire a campfire and a grenade burn with (flames.ts), and coloured as theirs are. |
| `muzzle.ts` | 177 | The smoke of a shot. (The flame itself, its sparks and what each gun's is like: ./muzzle-flash.ts.) |
| `my-perks.ts` | 26 | What this player has from the store, as their server says it (S2C 'perks', server/perks.ts): the finishes they may put on their guns (Apply in the inventory: server/plates.ts), VIP (a gold dog tag round their neck),... |
| `near.ts` | 174 | What is near is drawn with its pictures at the size they came; what is far, with the world's copies. |
| `outpost.ts` | 478 | A trader's outpost as it is seen and walked into (2026-12-27; the owner: |
| `party.ts` | 176 | Your party (2026-10-19, the lite first one: see server/party.ts). |
| `pieces.ts` | 42 |  |
| `player.ts` | 1503 | First-person survivor: kinematic character controller (Rapier), movement model, stamina / vitals, camera feel (bob, lean, landing dip) and footsteps. |
| `procedural.ts` | 273 | The few meshes that have no scanned model: small machined parts built from a lathe profile, with a parkerised-steel material, and the stamped dog tag. |
| `racks.ts` | 208 | Gun racks that show what stands in them (the owner, 2026-10-17: |
| `remote.ts` | 816 | Other players. Each one is a body driven by the poses the server relays: interpolated a little in the past so movement is smooth, with hit zones your bullets and fists can land on, the weapon they are holding in... |
| `riders.ts` | 74 | The dead who ride on (2026-10-14). |
| `rig.ts` | 696 | A weapon pack in the hands of whoever holds the gun: the pack's own arms and its own gun, moved by its own animation. |
| `rod-in-hand.ts` | 99 | A fishing rod as it is held (2026-12-27; the fishing itself is src/game/fishing.ts): stood on its butt with its own line up the middle of the fist and its reel away from the holder, its blank bent toward the reel by... |
| `rungs.ts` | 72 | Hands and feet on a ladder: which rung each has hold of, from how high the body has got. |
| `shell-load.ts` | 58 | The shotgun loaded a shell at a time (2026-12-28): the pack's magazine movement put an empty hand under the gun once for every shell, and none was seen. |
| `shelter.ts` | 47 |  |
| `shredder.ts` | 276 | The recycler as it is seen and heard (2026-12-27; the owner: |
| `sites.ts` | 287 | The way down's stops as this game has them (the rules are src/sim/sites.ts, and the server runs them: server/sites.ts): the prompts at readers, gates and rides, the strong room's lock and the plant on Level 2. |
| `spot.ts` | 39 | Where somebody stands and what they are looking at, as a note pinned with F9 carries it (src/ui/note.ts, src/dev/pins-zona.ts): enough for whoever mends it to open the very same view again. |
| `strikes.ts` | 177 | Dust, chips and sparks share the existing billboard pool. |
| `supply.ts` | 23 | Supply drops: the crates standing, the ones in the air, the ones called for on a radio, and when the next is due. |
| `survivors.ts` | 812 | The survivors a player can be, and what they wear over their own skin (the owner, 2026-10-24: |
| `swim.ts` | 156 | Swimming (2026-12-28; the owner, of the lake: |
| `throwing.ts` | 166 | G, in the game: a tap puts what is in the hands down at the feet; held, a throw winds up, the bar filling with how long it is held, and letting go throws it along the way the player looks, as hard as the bar says... |
| `tool-swing.ts` | 225 | A tool or a blade in one's own hands: how it stands in the picture, the blows struck with it said a moment at a time, and how the fists lie round its handle whichever way that points. |
| `toys.ts` | 96 | What is left in the air by the small wins of 2026-10-31: a smoke grenade's smoke, and a flare hanging under its parachute. |
| `tracers.ts` | 65 | Tracers: one round in four of an automatic's, one in five of a rifle's, none from a pistol, a shotgun or anything quieted (the owner's navigator, 2026-12-27). |
| `trader.ts` | 92 | The traders as they are seen: a body behind each counter of the trader camp, the shop at the trading post and the stalls before it (src/sim/camp.ts says where they stand, what each sells and for what). |
| `train.ts` | 250 | The train: an open wagon on the line, with a shunter coupled to it, that a body can walk about in while it goes (the owner, 2026-10-31: |
| `traps.ts` | 110 | Traps on the ground, as this game has them (the rules are src/sim/traps.ts, and the server keeps them: server/traps.ts). |
| `underground.ts` | 94 | Shut in under the ground (the owner, 2026-11-01: |
| `vehicle.ts` | 647 | The jeep as it is in one game: a body on four sprung wheels, driven here or shown as somebody else drives it. |
| `voice.ts` | 347 | Talking to whoever is near (hold V). |
| `wall-shy.ts` | 57 | A gun held at a wall. It went through whatever stood before it: a rifle is most of a metre from the eye to its muzzle, and a doorway, a corner or a door one is about to open is nearer than that. As in DayZ, whoever... |
| `water-play.ts` | 196 | What the game does to the water, and it to the game (2026-12-27; the owner: |
| `way-down.ts` | 130 | The way down and what stands along it: the Old Mine's drifts, the floors under the bunker, the Kupol, Bolotnaya's works, the train and its tunnel, the goods lift, and the hatches between them. |
| `weapon-feel.ts` | 118 | What the hands and the gun do when nothing is asked of them, and the few things seen beside them: a breath that never comes round the same, the sun's shadow of the gun on the hands, a spent case with the shape of one. |
| `weapons.ts` | 6065 | Gunplay: viewmodel (own scene/camera), procedural animation (equip, bob, sway, recoil springs, bolt cycling, reloads), ballistics with gravity + drag simulated in sub-steps against the physics world, zeroing, scope +... |
| `weather.ts` | 111 | The weather as a player has it: the sky's clock (src/sim/weather.ts) made into light, air, drops, wet ground and sound where they stand. |
| `worn-tag.ts` | 157 | The dog tag worn on the chest (2026-10-22), so that a tag is seen on everybody: steel, or gold on a VIP. |
| `wreck-fire.ts` | 141 | The jeep that burns before the fort's gate, as the game has it (the rules are in src/sim/wreck-fire.ts, and where it stands is the fort's to say: src/sim/castle.ts). |

## src/i18n/

| file | lines | what it is |
|---|---:|---|
| `boot.ts` | 5 | Imported first by src/main.ts: the catalog is in before anything is drawn, so nobody sees English go by. |
| `index.ts` | 154 | / <reference types="vite/client" /> The game's words in the player's language (2026-10-30, the owner: |

## src/

| file | lines | what it is |
|---|---:|---|
| `main.ts` | 560 | (first of all: three.js's inspector hook is taken away before three loads, src/net/hook-trap.ts) |

## src/net/

| file | lines | what it is |
|---|---:|---|
| `bait.ts` | 43 | window.__game was the whole game, open to the console of every player's page, until 2026-10-20: a script passed round among players reached through it to draw everybody through walls and light the night (the owner,... |
| `came.ts` | 13 | Tells the game server how far this visitor has got (server/came.ts): a step's name and, for the menu, how long the start took. |
| `client.ts` | 498 | Client side of the game connection. |
| `device.ts` | 150 | The device this game runs on, boiled down to one hash and sent with `hello` (PROTOCOL 44). |
| `hook-trap.ts` | 80 | three.js hands every scene and renderer it makes to window.__THREE_DEVTOOLS__ when a page has one (its inspector's hook): a script that sets it before the game loads is given the whole world, and can draw everybody... |
| `orders.ts` | 241 | The orders an admin or a mod can give on the game server, typed where talk is typed (2026-10-11). |
| `protocol.ts` | 872 | Wire protocol between the game client and the server. |
| `timeline.ts` | 122 | When a report of somebody else's player was TRUE, as against when it got here. |

## src/sim/

| file | lines | what it is |
|---|---:|---|
| `airdrop.ts` | 484 | The supply drop comes by helicopter (2026-10-13: |
| `animal-calls.ts` | 26 | The animals' calls (2026-10-23): when a herd is heard, and which of it. |
| `animal-farm.ts` | 166 | The farm's animals (2026-12-27): a cow's quiet life in its yard (src/sim/animal-mind.ts calls this for its own). |
| `animal-fight.ts` | 391 | The animals that fight (2026-10-23): a bear's warning, rush and chase, and a wolf pack's hunt of whoever comes too near, and, hungry, of deer (src/sim/animal-mind.ts calls these for its own). |
| `animal-ground.ts` | 289 | The ground as the animals know it (2026-10-23): what kind of country a place is (field, forest, rock, snow, desert, water, a town), whether an animal can stand there, and whether it can see from one place to another. |
| `animal-mind.ts` | 838 | The animals' minds (2026-10-23): the herds, their ground and their day, what frightens them, the bear's charge and the wolves' hunt. |
| `animal-places.ts` | 153 | Where the animals are (2026-10-23): the herds' ground, each one's place in its herd and room from the rest, and whether a place will do for one (src/sim/animal-mind.ts calls these for its own). |
| `animals.ts` | 347 | Animals (2026-10-23). The owner: "We also need animals ... it may be time to implement hunting as a food source", and of how: "regarding animal logic just ask what does dayz or rust do and copy/revamp their... |
| `apart.ts` | 96 | The places stocked apart from the rest of the map, on top of it: the fort, the hamlet on its track, the wreck under the bridge, every cellar, Kalat and the new towns, the canyon pass. |
| `barrels.ts` | 31 | Fuel drums. The red barrels standing about the yards and sheds go up when a bullet finds them, and take whoever is standing near with them: a thing to shoot at instead of the man behind it, and a reason to look at... |
| `basements.ts` | 558 | Basements (2026-10-14). |
| `blood.ts` | 96 | Blood, which is not health (2026-10-13). |
| `box-ops.ts` | 143 | What is done in a crate, a body, a stash, a drop, a piece of furniture or a bag lying on the ground, as moves of one thing each (2026-10-23, the owner, of "Someone else is searching that": players locked out of a... |
| `bridge.ts` | 103 | The bridge on the loop road (2026-10-13: |

## src/sim/build/

| file | lines | what it is |
|---|---:|---|
| `bases.ts` | 455 | Every base on the map, as the server keeps them (server/build.ts) and as a game played alone keeps its own (src/game/building/index.ts): laid, nailed up, taken down, and kept in the save as short as it can be said. |
| `beds.ts` | 40 | How often a bed or a sleeping bag may be woken at, and how many a player may have (the owner, 2026-10-25: |
| `blueprints.ts` | 176 | Blueprints (2026-10-24, base building's fourth step). |
| `charges.ts` | 67 | THE ONE PLACE A CHARGE IS TUNED (the owner, 2026-10-25: |
| `doors.ts` | 86 | Doors, hatches, shutters and gates as they swing (2026-10-24, base building's fourth step). |
| `land.ts` | 81 | Where a base may stand (2026-10-24): out in the country, and not on a tree or a rock. |
| `locks.ts` | 82 | Locks on a base (2026-10-24, base building's fourth step). |
| `pieces.ts` | 222 | What a base is built of (2026-10-24, base building's second step; plan v2, approved by the owner with "think like rust how does rust do it"): |
| `raid.ts` | 82 | Raiding (base building's fifth step; the navigator's order: |
| `rooms.ts` | 104 | A room shut in stone (2026-10-24). |
| `snap.ts` | 598 | Where a piece can go (2026-10-24, base building's second step): |
| `solid.ts` | 385 | What of a base stops a body, a round and a blast, and what lies on it (2026-10-24). |
| `solids.ts` | 454 | What each piece is made of, as solids in its own frame (2026-10-24): boxes, upright prisms and a few hulls, the same list drawn by the game (src/game/building/draw.ts) and made into what stops a body and a bullet. |
| `upkeep.ts` | 126 | Upkeep and rot (2026-10-24, base building's third step). |

## src/sim/

| file | lines | what it is |
|---|---:|---|
| `bunker-deep.ts` | 561 | Levels 2 and 3, built by hand (the owner, 2026-11-01: |
| `bunker-unclip.ts` | 117 | Nothing in the bunker's rooms stands in anything else (the owner, 2026-11-01: |
| `bunker-wings.ts` | 136 | Level 1's wings (the owner, 2026-11-01: |
| `bunker.ts` | 1147 | The bunker: a place under the ground on the far side of the map from the Chemical Works. |
| `camp-place.ts` | 25 | Where the traders stand (the owner, 2026-10-25: |
| `camp.ts` | 238 | The trader camp (progression v3, the owner's yes 2026-10-25: |
| `camps.ts` | 111 | THE CAMPS OF TENTS (2026-12-28; the owner's note in the game, over the army's camp: |
| `castle-post.ts` | 477 | ORLINOYE, "the Eagle's Nest": the fort on the mountain as the army's signals and observation post, above ground. |
| `castle.ts` | 31 | The fort on the mountain: four round towers at the corners of a near-square, a square keep in the middle of it, a paved terrace all round between the two, and one way in, over a timber ramp from a rock on the east. |

## src/sim/castle/

| file | lines | what it is |
|---|---:|---|
| `ask.ts` | 215 | Questions asked of the fort at a point: under it, in its dark, what it cuts out of the ground, what it hides, its foot; and where the world set its loose pieces. |
| `loose.ts` | 283 | The fort's loose pieces: the ruined houses below it, the curved and long walls, the rocks, and the hatch with its passage under the ground. |
| `loot.ts` | 336 | What is in the fort and about it: its loot places by tier, the burning jeep before its gate, its props and lamps as the world has them, where the infected start, and where a thing may be stood. |
| `parts.ts` | 694 | The fort's parts: its whole layout (walls, keep, gatehouse, stairs, vaults), the kit pieces, its door, the rock it stands on, its fire baskets, furniture and lamps. |
| `plan.ts` | 452 | The fort's plan, its measures and words: where everything of it is (CASTLE, UNDER), what a part is, how its own measure is turned into the world's, its ground and its towers' girth. |

## src/sim/

| file | lines | what it is |
|---|---:|---|
| `chat-translate.ts` | 199 | Chat in the reader's language (2026-10-30, the owner: |
| `combat.ts` | 175 | Damage rules. The server uses these to decide how much a reported hit hurts, so a client can say "I hit player 7 in the head with a Mosin" but never "for 5000 damage". |
| `condition.ts` | 45 | How worn a thing that is worn is: |
| `cooking.ts` | 882 | Cooking spots (2026-10-13): whatever a fire is made in and food is made hot on. |
| `course.ts` | 591 | The bot check's 360-degree course: the yard, the six figures the server walks and shows, and the judge of a go. |

## src/sim/craft/

| file | lines | what it is |
|---|---:|---|
| `forge.ts` | 111 | The forge (2026-10-25, plan-crafting, ours: |
| `layer.ts` | 86 | Room on the map for crafting's layers of their own (2026-10-25: the wrecks, the recyclers, the trader camp's stalls). |
| `learn.ts` | 103 | Blueprints (progression v3, the owner's yes 2026-10-25: |
| `materials.ts` | 31 | Crafting's materials, their ids, piles and the forge's ratio, in one place (the navigator, 2026-10-25: |
| `places.ts` | 56 | Where a workbench's, a forge's or a research table's work is done (2026-10-25): near one of them standing in a base, any base's (Rust's bench is anybody's who stands at it). |
| `plan.ts` | 180 | What a craft takes out of a set of pockets, and what comes of it (2026-10-24): one rule, read by the game for its screen and by the server, which judges every craft on its own copy of the pockets (as building does). |
| `recipes.ts` | 154 | Every recipe, as data (2026-10-24, plan-crafting; progression v3, the owner's yes 2026-10-25). |
| `recyclers.ts` | 241 | Recyclers (progression v3, the owner's yes 2026-10-25: |
| `salvage.ts` | 102 | Salvage (2026-10-25, plan-crafting: |
| `wrecks.ts` | 81 | Salvage's wrecks (2026-10-25, plan-crafting: |

## src/sim/

| file | lines | what it is |
|---|---:|---|
| `crates.ts` | 235 | Searchable crates that are part of the map (the army's cases at the checkpoints, wooden crates in barns, sheds and yards, the lockers and cabinets). |
| `daynight.ts` | 91 | Day and night. The Zone has a day of thirty-two minutes: three quarters of it light (first light, a long day, dusk) and one quarter, eight minutes, night. The night is kept shorter than the time a dog tag has to be... |
| `desert.ts` | 204 | The desert's places for whoever starts on the coast (2026-10-18), the owner: |
| `dolina.ts` | 76 | ZELENAYA DOLINA'S YARDS (2026-12-28; the owner: |
| `drops.ts` | 258 | Supply drops. Every few minutes, while anybody is playing, a crate of the best things on the map is set down somewhere in the open and everyone is told where. It is there for a few minutes, or until somebody has... |
| `economy.ts` | 905 | Central Economy, modelled on DayZ's types.xml: every item type has a world-wide nominal (target) count, a minimum that triggers restocking, a lifetime after which untouched loot despawns, and usage tags that decide... |
| `emotes.ts` | 123 | The wheel (hold T): things to call out without a microphone, and things to do with the body. |
| `feedback.ts` | 14 | Feedback from the menu and the pause (the owner, 2026-12-27: |
| `fires.ts` | 140 | Campfires. The rings of stones at the lodges, the cabins and the hamlet can be lit. A fire is somewhere to mend: resting beside one puts health back far faster than it comes back on its own, and what is eaten beside... |
| `fishing.ts` | 91 | Fishing (2026-12-27, the owner: |
| `gas.ts` | 154 | The gas. One place on the map is sunk in it (the Chemical Works, in the cirque behind the checkpoint: the map's first expansion). A low dome of it lies over the place, thickest at the middle and thinning to nothing... |
| `gather.ts` | 185 | Gathering (2026-10-24, base building's first step): trees felled for logs, boulders broken for stone, logs sawn into planks, and the tools wearing out as they work. |
| `grenades.ts` | 290 | Grenades: what is thrown, how its fuse runs, and what the server believes of one. |
| `gunplay.ts` | 388 | How the guns shoot. One place for what each cartridge does in the air and what each gun does with it, read by the game (a bullet's flight, the kick, the cone a shot can land in, what its sights are set for) and by... |
| `heard.ts` | 57 | How far off a shot is heard (2026-10-19), by the round it fires: as loud as its distance makes it out to the first figure, then falling away steeply to nothing at the second. |
| `heli.ts` | 185 | The helicopter a player flies (2026-10-14), its rules shared by the game and the server: what it is, how it flies (src/game/heli.ts flies it by these numbers), and where it stands when the world is new. |
| `hitclock.ts` | 24 | How often a shooter's hits on one body are believed (server/tags.ts, mayHit): no oftener than the gun fires, over a run of them, with one allowed a gap early when the one before came late. |
| `infected-blows.ts` | 68 | How the infected strike (the owner, 2026-12-27: |
| `infected.ts` | 715 | The infected: the people who lived here, and did not leave. |
| `injury.ts` | 34 | A broken leg. A hard enough landing breaks one, and so, as often as not, does a bullet in the legs. On a broken leg nobody runs or jumps: it is a limp until it is set (a splint, or a first aid kit), or until it has... |
| `inventory.ts` | 810 | Grid inventory (DayZ / Tarkov style). |

## src/sim/inventory/

| file | lines | what it is |
|---|---:|---|
| `grid.ts` | 472 | A grid things lie in: a pocket, a box, a rack's bays, an admin's hold; what fits where, what is joined, how one is written down and read. |

## src/sim/

| file | lines | what it is |
|---|---:|---|
| `items.ts` | 613 |  |

## src/sim/items/

| file | lines | what it is |
|---|---:|---|
| `build.ts` | 161 | What a base is built from, and the tools that get it (2026-10-24, base building's first step; the rules of gathering are src/sim/gather.ts). |
| `craft.ts` | 112 | What crafting makes and is made of (2026-10-24, plan-crafting: the owner, "We need some sort of crafting like how rust has crafting ... |
| `fish.ts` | 39 | What fishing takes and gives (2026-12-27, the owner: |
| `guns.ts` | 353 | The guns, what they fire and the boxes it comes in. |
| `hunt.ts` | 83 | What a hunt gives, and what keeps a hunter well (2026-10-23, with the animals: src/sim/animals.ts). |
| `kit.ts` | 206 | What you hit with, eat, drink and mend with. |
| `parts.ts` | 300 | Magazines, and what is fitted to a gun. |
| `rules.ts` | 125 | What an item's `loot` says: |
| `tools.ts` | 98 | Tools and odds and ends, the dog tag, and what things are kept in. |
| `toys.ts` | 74 | The small wins of 2026-10-31 (the owner: |
| `wear.ts` | 463 | What is worn and carried. |

## src/sim/

| file | lines | what it is |
|---|---:|---|
| `jobs.ts` | 56 | Work the trader has. Three jobs a day, the same three for everybody (they come out of the date): the infected to be put down, something common to be brought in, something that has to be gone and got. Paid in scrap... |
| `kamenka-ground.ts` | 139 | KAMENKA'S GROUND (2026-12-28): the town laid out as a mountain town is. |
| `kamenka-sizes.ts` | 21 | How big each of KAMENKA's houses is, along its street and into its yard. |
| `kamenka-things.ts` | 113 | What stands about KAMENKA's streets and yards (2026-12-28): trees, wrecks, barricades, woodpiles, bins, benches, lamps. |
| `kamenka.ts` | 141 | KAMENKA'S HOUSES (2026-12-28): where each stands on its two streets (src/sim/kamenka-ground.ts), in rows wall to wall, as the streets bend. |
| `kit.ts` | 565 | A KIT of building pieces, and a LAYOUT made of them. |
| `kits.ts` | 113 | Whole sets of gear an admin can hand out in one go (2026-10-11): |
| `ladders.ts` | 84 | The ladders that are part of the map and of nobody's base: up the wall of a building to its roof (RoofLadder), and up the two tall chimneys. |
| `langs.ts` | 19 | The languages the game speaks (2026-10-30, the owner: |
| `legs.ts` | 45 | The legs of somebody the server walks about (server/npcs.ts), so that they go as a player's do (the owner, 2026-12-28: |
| `lipki.ts` | 132 | Lipki, the woodcutters' hamlet in the birch woods (2026-10-16, reworked): where its houses and what lies about them stand. |
| `load.ts` | 70 | What a load does to whoever carries it (2026-10-13: |
| `mine.ts` | 115 | The Old Mine: the way through the canyon wall at z 540, the one crossing of it but for the Pass. |
| `mokroye.ts` | 190 | Mokroye, the flooded hamlet in the swamp (2026-10-16, new): where its houses, boardwalks and what the water left stand. |
| `news.ts` | 202 | Hearts and comments on the entries of the changelog (2026-10-12: |
| `outposts.ts` | 371 | The small places of the open country (2026-10-23, the owner: |
| `ozerki.ts` | 91 | Ozerki, the fishing village on a lake in the north woods (2026-10-16, new): where its houses, piers and what lies about them stand. |
| `pass.ts` | 647 | THE PASS through the ridge, and its caves, as a plan (plan v5, the owner, 2026-10-16: |
| `placement.ts` | 28 | Whether an item can physically lie at a loot point. |
| `pokrov-towers.ts` | 254 | Inside Pokrov's corner towers (2026-10-19). |
| `pokrov.ts` | 159 | Pokrov, the white-walled monastery and the town outside its gate (2026-10-16, reworked): where its buildings and what lies about them stand, and the terrace it stands on. |
| `posts.ts` | 98 | The army's field posts in the west: a WW2 pillbox (the model "WW2 Field Bunker" by Golden, the one stood over Bunker 17's stair: see src/world/bunker.ts) by four of the western roads, its door to the road, a rack, a... |
| `powers.ts` | 112 | Four of an admin's tools that are about what is carried (2026-10-13: |
| `priozerny-ground.ts` | 183 | The ground PRIOZERNY stands on, and its streets (2026-12-28). |
| `priozerny-sizes.ts` | 18 | How much ground each of PRIOZERNY's own buildings takes (metres: along its front, front to back). |
| `priozerny-things.ts` | 216 | What lies about PRIOZERNY, what grows in it and how its ground is worn (src/sim/priozerny.ts stands its buildings). |
| `priozerny.ts` | 142 | PRIOZERNY, the city on the lake's east shore (2026-12-28; the owner, pinned to the bare hills there: |
| `range.ts` | 349 | The bot check (2026-10-12: |
| `reclaim.ts` | 64 | A survivor's gear taken back off their own body at one press (the owner, 2026-10-25: |
| `reports.ts` | 13 | A report from the death screen (the owner, 2026-10-27: |
| `rudnik-works.ts` | 129 | WHAT IS BUILT OF STONE, TIMBER AND IRON IN RUDNOGORSK (src/sim/rudnogorsk.ts), as numbers: the benches' stairs and gangways, and where a body may stand on any of it, for the server. |
| `rudnogorsk-sizes.ts` | 20 | The mining town's own kinds of building, and how big each is on the ground, wall to wall (their plans: src/world/rudnik/). |
| `rudnogorsk-things.ts` | 69 | WHAT STANDS OUT OF DOORS IN RUDNOGORSK AND ITS MINE (src/sim/rudnogorsk.ts): the models set about its buildings, in the world as the buildings are. |
| `rudnogorsk.ts` | 205 | RUDNOGORSK, the mining town at the canyon's east mouth (the owner's F9 note there: |
| `ruins-keep.ts` | 180 | The keep in Kalat's flat middle (2026-10-24, the owner: |
| `ruins.ts` | 34 | The ruined walled town in the desert: a palace-fort at its point, the best stretch of its wall with three towers, the bent gate over a causeway, a quarter of dug-out houses, the footings of the north wall with four... |

## src/sim/ruins/

| file | lines | what it is |
|---|---:|---|
| `found.ts` | 173 | what is found in the ruins, what burns there and who walks there (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.) |
| `ground.ts` | 344 | the ground each piece is built for and its floors, and the town as it stood: where each piece was, and the land round them (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on... |
| `pieces.ts` | 565 | the pieces themselves, part by part: the Alcazar, the curtain, the gate, the houses, the spur, the north wall, the stubs (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on... |
| `shapes.ts` | 184 | what a piece of the ruins is made of, where it stands, and the small sums every part of them uses (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was... |
| `walls.ts` | 134 | a wall cut into the lengths it is built of: its top line, its openings, its soffits (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.) |

## src/sim/

| file | lines | what it is |
|---|---:|---|
| `run-down.ts` | 19 | Killed at a run, a body goes on (the owner, 2026-12-28, of a video of men shot running: |
| `save.ts` | 51 | Local persistence for the single-player slice. |
| `sickness.ts` | 47 | Food poisoning (2026-10-23, with the animals; DayZ's). |
| `sites.ts` | 185 | The way down's stops out in the world (the owner, 2026-10-31: |
| `slopes.ts` | 236 | Steep ground: what legs can do on it. |
| `stash.ts` | 36 | Where a stash can be put under the ground (2026-10-12): out in the country, and nowhere else. |
| `storage.ts` | 128 | What can be searched, in one place: every model that holds things (a crate, a locker, a cabinet, a desk...), what it is called, how big its grid is, and where what is in it comes from. |
| `survivor.ts` | 48 | Who a survivor is: which of the bodies, and which voice calls out for them (the owner, 2026-10-24: |
| `throw.ts` | 92 | A thing thrown from the hands (the owner, 2026-10-23: |
| `tiers.ts` | 30 | The steps of the map. Every place a thing can lie is on one of five, and every sort of thing is kept on the steps it belongs to (src/sim/economy.ts): what a new arrival finds at the edge is not what is kept down the... |
| `town-parts.ts` | 129 | The towns grown (2026-10-23, the owner: |
| `towns.ts` | 374 | The new towns of the map three times over (2026-10-16): where each building stands, and the monastery's walls as pieces of the fort kit. |
| `train-line.ts` | 151 | The line under the map (the owner, 2026-10-31: |
| `train.ts` | 74 | The train's line and its run, the same on the server and in every game: a smooth curve through a list of points, walked by distance, and how far along it a train is at a moment, from standing to its speed and back to... |
| `traps.ts` | 58 | Traps set on the ground (2026-10-31, the owner: |
| `valley.ts` | 215 | THE EMPTY VALLEY, between Lipki and the west road (2026-12-28; the owner's note in the game: |
| `vehicles.ts` | 389 | Jeeps. A handful stand along the road and a few more out at the edge of the map, behind the outlying places; anybody can get in one and drive it, three more can ride, and it can be shot until it burns. It is the fast... |
| `voice.ts` | 29 | Talking to whoever is near (src/game/voice.ts): what the server and the game both go by. |
| `walkways.ts` | 44 | Walkways of boards on posts, from the pier kit (Poly Haven's modular wooden pier, src/world: pier_kit): a fishing village's piers, a swamp's boardwalks (2026-10-16). |
| `walls-print.ts` | 13 | A print of the map's buildings: the server's walls (server/solids.bin.gz, scripts/solid-bake.mjs) carry the print of the map they were baked from, and the server holds it against its own. |
| `watchtowers.ts` | 61 | Watchtowers: Pokrov's bell tower stood alone about the map (the owner, 2026-10-19, of the tower north of its church: "the watch tower we have in pokrov is super cool we should add those around the map i will put... |
| `water.ts` | 305 | Lakes and rivers, as rules: where the water is, how deep, which way it runs, and what it does to whoever walks into it. |
| `weather.ts` | 70 | THE WEATHER (2026-12-28, the first line of the roadmap's phase 4 that was still open). |
| `wells.ts` | 121 | Wells, and what hunger and thirst do before they kill. |
| `wreck-fire.ts` | 103 | The jeep that burns before the fort's gate, for good (the owner, 2026-10-14: |
| `zastava.ts` | 70 | Zastava, the post at the pass's east mouth (2026-10-16, new, plan v5): where its buildings and what lies about them stand. |
| `zavod.ts` | 83 | Zavod, the brick works by the river (2026-10-16): where its buildings and what lies about them stand. |

## src/trailer/

| file | lines | what it is |
|---|---:|---|
| `acts28-base.ts` | 258 | The twenty-eighth film's fourth act: |
| `acts28-fight.ts` | 507 | The twenty-eighth film's last acts. |
| `acts28-wild.ts` | 377 | The twenty-eighth film's first two acts: |
| `acts28-world.ts` | 135 | The twenty-eighth film's third act: |
| `acts29.ts` | 673 | The twenty-ninth film's shots, "Friendly" (shots29.ts). |
| `acts30.ts` | 594 | The thirtieth film's shots, "The way down" (shots30.ts, board marketing/plan-film-30.html, said yes to 2026-11-06). |
| `acts31.ts` | 569 | The thirty-first film's shots, "Come play" (shots31.ts, board marketing/plan-trailer-31.html, the owner 2026-11-15: |
| `arena26.ts` | 180 | The gameplay trailer's Arena (shots26.ts): one round at the fort, as the eleventh film made the Arena (shots11.ts: its measure of the fort, blue's two up the ramp and in at the gate, red on the keep's landing, and... |
| `base28.ts` | 173 | The base of the twenty-eighth film, laid by the game's own rules (Bases.lay, snap.ts spots): every piece goes where a player's could go, in the order a player would, on the meadow north of Pokrov with the pines round it. |
| `brbots.ts` | 68 | The other players in the battle royale's film (shots25.ts): sockets this page opens to the film's arena server (tools/br-film/vclock.mjs, whose clock the film moves on frame by frame) and moves itself, as people move... |
| `director.ts` | 977 | The trailer's director. |
| `footage.ts` | 88 | Footage one cut lays into another (2026-10-23, for the gameplay trailer, shots26.ts): the pictures another take kept frame by frame (film.mjs --frames <dir>: tools/trailer/out/<dir>/<frame>.jpg and sounds.json),... |
| `frame28.ts` | 399 | The twenty-eighth film's frame (shots28.ts): what every act reaches for. |
| `human.ts` | 303 | Movement with somebody behind it, for the films from the twenty-first on (2026-10-19, the owner: |
| `kit26.ts` | 299 | The gameplay trailer's set (shots26.ts): the ground and what stands in the way, the jeep on its road with friends in the back and the helicopter told where it is, the infected with their own minds, and the house in... |
| `music.ts` | 341 | The trailer's score, written as code: one row per bar (the chord, and how hard the band plays it), in D minor at 128 beats a minute, so a bar is 1.875 s and every cut in shots.ts lands on a bar line. |
| `music10.ts` | 352 | The tenth film's score: an old fort in the snow, slow and grand. |
| `music14.ts` | 612 | The fourteenth film's score ("What goes up", shots14.ts): the ninth's band (music9.ts, which says what each part is and how it is made), playing a tune of its own. |
| `music15.ts` | 251 | The fifteenth film's score ("Emotes", shots15.ts): club music, made here from nothing but oscillators and noise, as every score of these films is. |
| `music16.ts` | 404 | The sixteenth film's score ("This week in ZONA", shots16.ts): a trailer's, made here from nothing but oscillators and noise, as every score of these films is. |
| `music17.ts` | 630 | The seventeenth film's score ("The man in the window", shots17.ts): the ninth's band as the fourteenth had it (music9.ts says what each part is and how it is made), playing a tune of its own. |
| `music28.ts` | 629 | The twenty-eighth film's score ("Keep what you kill", shots28.ts): the seventeenth's band (music9.ts says what each part is and how it is made) at 128 beats a minute, with a tune of its own. |
| `music29.ts` | 330 | The twenty-ninth film's song, "Friendly" (shots29.ts): hardbass, made here from nothing but oscillators and noise, as every score of these films is. |
| `music3.ts` | 533 | The third trailer's score. |
| `music30.ts` | 273 | The thirtieth film's score ("The way down", shots30.ts): its own, written here, 96 beats a minute in D minor, bars of 2.5 s so every cut lands on one. |
| `music31.ts` | 201 | The thirty-first film's score ("Come play", shots31.ts): its own, written here, 150 beats a minute in D minor, bars of 1.6 s. |
| `music8.ts` | 374 | The eighth film's score, and nothing of the other seven in it. |
| `music9.ts` | 630 | The ninth film's score, and none of the other three bands in it. |
| `reel.ts` | 168 | A ten-second film of the changelog alone, as a call to check it and follow the game being made (the owner, 2026-10-15: |
| `scout28.ts` | 88 | A look round the world before the twenty-eighth film is staged (tools/trailer.html?cut=28&scout=1): every town from the air on one sheet, and the places the film could use printed: towns, helicopters, herds, ground... |
| `shots.ts` | 843 | The trailer, shot by shot. |
| `shots10.ts` | 896 | The tenth film: twenty seconds of the fort. |
| `shots11.ts` | 781 | The eleventh film: ten seconds of the Arena (2026-10-14). |
| `shots12.ts` | 968 | The twelfth film: thirty seconds of what is new (2026-10-14). |
| `shots13.ts` | 936 | The thirteenth film: thirty seconds of the Arena, and the wagers coming to it (2026-10-14). |
| `shots14.ts` | 1225 | The fourteenth film: "What goes up" (2026-10-14). About two minutes, the real game on a clock that only moves when the film says, as the others were. Asked for as "we should choreograph a story and make a short film... |
| `shots15.ts` | 330 | The fifteenth film: "Emotes" (2026-10-15). The owner: "make a trailer showing some of the emotes leading with balon the one i like, dance music, hype, dont have to render in the world can do it in a virtual space to... |
| `shots16.ts` | 462 | The sixteenth film: "This week in ZONA", for X (2026-10-15). Asked for as "we need a marketing post for our X some video trailer", the board marketing/plan-film-16.html said yes to with "make sure its powerful... |
| `shots17.ts` | 1767 | The seventeenth film: "The man in the window" (2026-10-16). A story, the real game on a clock that only moves when the film says. The owner: "a high quality trailer ... origional ... should tell a story ... maybe... |
| `shots18.ts` | 208 | The eighteenth film, 15 seconds: |
| `shots19.ts` | 218 | The nineteenth film, 15 seconds: |
| `shots2.ts` | 1384 | The second trailer: what has changed in the Zone. |
| `shots21.ts` | 748 | The twenty-first film, 70 s: |
| `shots22.ts` | 171 | The twenty-second film, 22 s: |
| `shots23.ts` | 207 | The twenty-third film, 15 seconds: the 9A-91 and the Barrett's bipod (the owner, 2026-10-20: |
| `shots24.ts` | 543 | The twenty-fourth film, 26 s: |
| `shots25.ts` | 712 | The twenty-fifth film, about 29 s: the battle royale (2026-10-21, the owner: |
| `shots26.ts` | 795 | The twenty-sixth film, about 70 s: the gameplay trailer (2026-10-23, the owner: |
| `shots27.ts` | 787 | The twenty-seventh film, about 31 s: the battle royale for the gameplay trailer (shots26.ts lays these pictures in, kept frame by frame by film.mjs --frames). |
| `shots28.ts` | 104 | The twenty-eighth film: |
| `shots29.ts` | 116 | The twenty-ninth film: |
| `shots3.ts` | 1664 | The third trailer: a story, and then how the money works. |
| `shots30.ts` | 26 | The thirtieth film: "The way down" (2026-11-06), for ZONA's X page, the owner: "i need a new marketing trailer to post for zona X page". About a minute, 16:9: one survivor down the card chain, live since 2026-11-01,... |
| `shots31.ts` | 28 | The thirty-first film: |
| `shots32.ts` | 106 | The thirty-second film: |
| `shots4.ts` | 1452 | The fourth trailer: the Zone has grown, and everything the other three were about. |
| `shots5.ts` | 982 | The fifth trailer: the infected, and what comes after them. |
| `shots6.ts` | 1214 | The sixth trailer: everything so far, in three minutes (96 bars at 128 BPM). |
| `shots7.ts` | 442 | The seventh film: a teaser of fifteen seconds (8 bars at 128 BPM) for what the Zone has gained. |
| `shots8.ts` | 918 | The eighth film: forty-five seconds (18 bars at 96 BPM) on what the guns have become, and what the hands now do. |
| `shots9.ts` | 1864 | The ninth film: "Nothing stays buried". Two minutes and twenty-four seconds (72 bars at 120 BPM), made the way the others were: the real game on a clock that only moves when the film says. |

## src/ui/

| file | lines | what it is |
|---|---:|---|
| `act-icons.ts` | 47 | What an entry of the inventory's menu does, as a small solid symbol before its words (the right button on a thing): so that a long menu is read at a glance. |
| `admin-store.ts` | 466 | The admin panel's STORE tab (2026-10-22). |
| `admin-ui.ts` | 883 | The panel of somebody with a role (2026-10-11; laid out again 2026-10-12). |

## src/ui/admin/

| file | lines | what it is |
|---|---:|---|
| `pages.ts` | 444 | The pages about everything else: entities, the server, everybody who ever played, reports, bans, roles. |
| `parts.ts` | 194 | What the panel's pages are made of: buttons, switches, lists of switches, fields, cards. |
| `player.ts` | 407 | The pages about one player: what can be done to them, what they can be given, what they carry. |
| `window.ts` | 97 | The admin panel's window: where it stands, how large it is, dragged and kept. |
| `world.ts` | 71 | The panel's page of the hour and the weather (the owner, 2026-12-28: |

## src/ui/

| file | lines | what it is |
|---|---:|---|
| `ads.ts` | 52 | Google Ads: its tag on the site, and its conversion sent once a page as the page is loaded (the owner, 2026-10-18, giving Google's own event snippet for the account's "Page view" conversion: |
| `adsense.ts` | 60 | Ads in the game's page (2026-10-22), through public/ads.js, on the live site only and never for a VIP or a no-ads buyer (what this browser has bought, asked of the site afresh, at most an hour old). |
| `arena-hud.ts` | 174 | The arena's own screen (2026-10-14). |
| `arena-menu.ts` | 233 | The Arena's own front (2026-10-14), its menu and the screens between matches. |
| `bigmap-names.ts` | 158 | Where the big map's names go, so that none lies on another (the owner, 2026-10-19, of the whole map: |
| `bigmap.ts` | 712 | The map, opened large (M), drawn as the owner's picture of it is (2026-10-17: |

## src/ui/bigmap/

| file | lines | what it is |
|---|---:|---|
| `draw.ts` | 423 | The map as it is drawn each time: the marks, what lies under the pointer, and everything on the paper. |
| `people.ts` | 333 | The admin's own layer of the big map: who is where, their dots, names and trails, and what a click on one does. |
| `sheet.ts` | 273 | The map's paper: the sheet it is drawn on once, ahead of time, and its words. |

## src/ui/

| file | lines | what it is |
|---|---:|---|
| `bookmark.ts` | 83 | A place the player marks on the map for themself (double-click or double-tap the sheet opened large, M): a pin there, and the same pin on the corner map, on its rim when the place is out of its view, with how far it is. |

## src/ui/br/

| file | lines | what it is |
|---|---:|---|
| `hud.ts` | 271 | The battle royale's screen (2026-10-21), the owner: |
| `menu.ts` | 236 | The battle royale's own front (2026-10-21), laid out as the Arena's is (src/ui/arena-menu.ts: a bar of tabs, the play panel with a side panel for friends), the owner: |

## src/ui/

| file | lines | what it is |
|---|---:|---|
| `craft-card.ts` | 170 | A recipe's card (2026-10-24, plan-crafting): what it makes, what it needs with what you carry in green and red, the place it needs, its time, how many (1, 5, the most), and Craft. |
| `crafting-ui.ts` | 242 | The Crafting tab (2026-10-25, plan-crafting): the inventory's left and middle turned to crafting, Carried kept on the right, where what the chosen recipe needs lights up. |
| `discord.ts` | 14 | The way in to the Discord, as a button beside every Store (the owner, 2026-10-24: |
| `dogtag.ts` | 166 | The dog tag on the menu: two steel tags on a ball chain, the player's name stamped into the front one as it is typed. |
| `door.ts` | 156 | The door (2026-10-14): zonapvp.fun asks what the visitor came for before anything is built. |
| `elite-crown.ts` | 37 | The Elite's crown by a name in chat, and a word about them with the pointer on it (the owner, 2026-10-15: |
| `emotes-menu.ts` | 241 | Emotes: the sixteen slots of the wheel (hold T) set by the player, each thing there is to call out or do watched first on the survivor (the owner, 2026-10-14: |
| `feedback.ts` | 84 | The menu's Feedback and Support the dev (the owner, 2026-12-27: |
| `guide.ts` | 215 | The building and crafting guide (the owner, 2026-10-25: |
| `howto-more.ts` | 87 | The How to Play card's second half (the owner, 2026-10-19: |
| `hud.ts` | 1366 | A lean HUD: small vitals, a compass strip, a corner map (src/ui/minimap.ts), prompts only when relevant. |

## src/ui/hud/

| file | lines | what it is |
|---|---:|---|
| `chat.ts` | 172 | The chat: its channels, its lines, the orders offered as one is typed, and a line's translation. |
| `each-frame.ts` | 295 | What the HUD shows of the game, frame after frame. |
| `front.ts` | 415 | The front page: its Deploy button, its sheets, the news, the map of where to start, the name, who is on and who waits. |
| `settings.ts` | 177 | Settings: the keys, the picture, the sound, and the account's own page. |

## src/ui/

| file | lines | what it is |
|---|---:|---|
| `icon-pack.ts` | 33 | a picture as the pack has it: what it was made from (see `iconSig`), and an address to show it by |
| `icons.ts` | 579 | Inventory icons rendered from the real 3D models at startup (no hand-made sprites). |
| `inv-card.ts` | 107 | What a thing is, and what to do with it (idea 15 of Fettah, a contributor, 2026-10-18). |
| `inv-piles.ts` | 166 | The inventory's tidying (Fettah's inventory pull request, a contributor's, 2026-10-18): a grid sorted kind by kind, piles of one thing joined, a bag's weight, and which things feed one another. |
| `inv-search.ts` | 21 | The search box at the top of Carried (idea 5, 2026-10-18: typing "9mm" dims everything else, lit as the things that go with a chosen one are). |
| `inv-take.ts` | 20 | The buttons over a crate or a body (idea 10, 2026-10-18): |
| `inv-types.ts` | 59 | A bag set for a kind of thing (2026-10-23, the owner: |
| `inventory-ui.ts` | 3307 | DayZ-style inventory. Three columns: Vicinity what is on the ground around you, and the crate / stash / body you opened Character the survivor with the places for what is worn either side of them (the rules' own... |
| `keypad.ts` | 157 | A lock's panel (2026-10-24, base building's fourth step, the owner: |
| `keys-view.ts` | 42 | The keys that do something now, drawn in the corner under the hands' mouse (what they are is src/game/key-hints.ts). |
| `kind-icons.ts` | 85 | What kind of thing an item is, as a small symbol in the top right of it in the inventory and on its hot keys, in the colour of its kind: so that a gun, its rounds, a bandage or a tin is told at a glance without the card. |
| `loading-screen.ts` | 226 | The loading screen's bar and the line under it. |
| `loading-sign.ts` | 75 | The loading screen's sign as the page sees it (src/ui/loading-sign.worker.ts draws it): it is handed a canvas, told how much is loaded, where the torch points and where it is shot at. |
| `loading-sign.worker.ts` | 266 | The loading screen's picture, drawn by a thread of its own so that it keeps moving while the page builds the world: |
| `map-land.ts` | 201 | The land of the two paper maps, reckoned from the world's heights: the sheet opened large (bigmap.ts) and the corner map (minimap.ts). |
| `map-land.worker.ts` | 19 | Lays the land of the paper maps off the page's own thread (map-land.ts says why). |
| `minimap.ts` | 567 | A small map in the corner of the screen: the ground, the forest, the road, the buildings, and an arrow for where you are and which way you face. |
| `note.ts` | 132 | A note pinned to what is seen, by anybody who plays (the owner, 2026-12-28: |
| `own-picture.ts` | 27 | The picture of this very gun: with the sight, the can, the light and the grip that are on it, the magazine that is in it and the finish it wears. |
| `pad-binds.ts` | 81 | A controller's buttons in Settings, Controls: each thing and the button it is on, clicked and put on another as the keyboard's keys are (the owner, 2026-10-26: |
| `person.ts` | 104 | The check that it is a person who is asking to play, and not a program (2026-10-12: connections made by a program came by the dozen, and stood in the world as players). |
| `platform.ts` | 33 | ZONA PvP, the platform both games stand under (2026-10-14). |
| `radial.ts` | 282 |  |
| `report.ts` | 70 | The death screen's Report (src/sim/reports.ts has why): a button, or R, opens a reason and a message; Send gives them to the server, which keeps them with how the death went for the admins (server/reports.ts). |
| `rewards.ts` | 427 | Dog tags and creator rewards: the illustrated explanation a player sees on entering the site, and the wallet address they give. |
| `rotate.ts` | 34 | The screen a phone shows while it is held upright. |
| `shop.ts` | 184 | A stall's counter at the trader camp (progression v3: |
| `spawn-map.ts` | 116 | The death screen's map (the owner, 2026-10-25: |
| `status-view.ts` | 248 | The survivor's state, drawn: a row of symbols in the corner of the game, and the same row again in the inventory. |
| `status.ts` | 265 | How a survivor's state is read: an icon each for health, blood, food and water, drawn in the colour of how it stands, with arrows beside it for which way it is going and how fast; and a badge for each thing that is... |

## src/ui/store/

| file | lines | what it is |
|---|---:|---|
| `account-pane.ts` | 28 | The store's part of Settings' Account page (2026-10-22): what this browser's account has (VIP and its days, no ads, the finishes), the account it is all kept under, and the way to the store. |
| `account.ts` | 87 | This browser's account at the store, and what it has (2026-10-22). |
| `panel.ts` | 253 | The store (2026-10-22): what is for sale, and paying for it with no wallet connected. |

## src/ui/

| file | lines | what it is |
|---|---:|---|
| `touch.ts` | 272 | On-screen controls for phones and tablets. |
| `updates.ts` | 161 | The game's news in a corner of its main menu: the last few posts of its X account, each with what it says, its picture or film, and a way to it on X. |
| `wheel-slots.ts` | 58 | The emote wheel's sixteen slots as this player has set them (Emotes, opened from the wheel: src/ui/emotes-menu.ts), kept in this browser. |
| `who.ts` | 46 | Which survivor you are, picked on the main menu as DayZ has it (the owner, 2026-10-24: |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `atmosphere.ts` | 878 | Sky, sun, image-based lighting, cascaded shadows and height fog. |
| `basement-build.ts` | 194 | What a basement is made of (src/sim/basements.ts says where its rooms, steps and things are): its walls, floors and ceilings, a frame of timber round every way through, its flights, and up in the yard the kerb round... |
| `batch-cull.ts` | 181 |  |
| `beds.ts` | 69 | WHICH BED STANDS WHERE, and what lies on it (2026-12-27, the owner: |
| `beyond.ts` | 207 | THE LAND PAST THE MAP'S EDGE (the owner, 2026-12-27, flying at the south edge of the desert: |
| `big-buildings.ts` | 1009 | The two buildings of several floors (2026-10-11): the district hospital in Kamenka and the police headquarters at the edge of the village. |
| `blown-sand.ts` | 215 | SAND ON THE WIND (2026-12-28, the owner of a film of somebody else's desert: |

## src/world/blueprints/

| file | lines | what it is |
|---|---:|---|
| `army.ts` | 178 | The army's: the long hut, the tent, the barracks, the strong room, the guard post. |
| `homes.ts` | 305 | Where people lived: the houses of the villages, the cabin, the brick block and the plank house on piles. |
| `index.ts` | 90 | Every type of building's plan, by its type (`blueprint`). |
| `public.ts` | 152 | What everybody came to: the shop, the clinic, the police post. |
| `types.ts` | 259 | What a plan of a building is made of: the openings in its walls, the walls, the floors over the ground one, stairs, what stands in it (`Blueprint`), and the makers of openings. |
| `yards.ts` | 101 | What stands in a yard: barn, shed, garage. |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `box-geo.ts` | 74 |  |
| `bridge.ts` | 680 | The road bridge as it is built (see src/sim/bridge.ts for what a bridge is, in figures, and src/world/worldgen.ts for where one stands): a reinforced-concrete road bridge of the kind the country it stands in built by... |
| `buildings.ts` | 3384 | Procedural buildings: walls with door/window cut-outs (two material layers), floors, ceilings, gable / shed / flat roofs, window frames + glass, hinged doors, hand-authored interior layouts with Poly Haven furniture,... |
| `bunker-deep.ts` | 726 | Levels 2 and 3 as they are built and as they move (src/sim/bunker-deep.ts says where everything is). |
| `bunker-dress.ts` | 405 | What makes a room of the bunker look left and not laid out (the owner, 2026-11-01: |
| `bunker-life.ts` | 176 | What moves down the bunker with nobody there (the owner, 2026-11-01: |
| `bunker.ts` | 1257 | The bunker as it is built (see src/sim/bunker.ts for what and where): the pad over the hole, the hut, the stair, the first level with its passage, rooms and benches, the door a keycard opens, the sealed way down, and... |

## src/world/camps/

| file | lines | what it is |
|---|---:|---|
| `index.ts` | 130 | The camps of tents as they are seen, over what the map lays by itself (src/sim/camps.ts): the army camp's trenches faced with boards and floored with duckboards, its gate and its knife-rests, the mast, the mat its... |
| `mat.ts` | 117 | The mat a helicopter is set down on in a field: steel planks punched with holes and hooked one into the next, laid straight on the earth, each lying as the ground under it has let it sink; a few torn out, the edges... |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `canyon-beds.ts` | 63 | THE CANYON'S BEDS as a chunk of shader (the terrain's, src/world/terrain.ts, and any other rock of the canyon: the carved rock round the caves' mouths, rock-blend's face), so that where a piece meets the wall its... |
| `castle-post-shape.ts` | 413 | The signals post on the fort (src/sim/castle-post.ts): the shapes of what is made by hand, as plain numbers. |
| `castle-post.ts` | 291 | The signals post on the fort (src/sim/castle-post.ts), as it is drawn and as it stops a body: what the game has no model for and is made here by hand. |
| `castle-shape.ts` | 21 | The fort's pieces (src/sim/castle.ts) as shapes: the triangles each is drawn with, by what it is made of, from near and from far; and what of it stops a body and a shot. |

## src/world/castle-shape/

| file | lines | what it is |
|---|---:|---|
| `base.ts` | 362 | The fort's shape, its ground floor: what a shape is made of (sheets, paints, pictures), the little sums every part uses, the weathering and the sky on its stone, what hides what. |
| `faces.ts` | 185 | The fort's shape: the one-plane pass (faces of two parts in one plane: which one is drawn). |
| `ground-parts.ts` | 322 | The fort's shape: the parts that meet the ground (mounds, the apron round a hatch, the lid over cut ground, lumps of rock, vaults). |
| `parts.ts` | 339 | The fort's shape: the plain parts (blocks, boxes, slabs, beams, rails, flights of steps, walls with their openings, curtain walls). |
| `shape.ts` | 215 | The fort's shape put together: every part laid where the world stands it, a piece at a time (castleShape, castleShapeIn, castleShapeSteps). |
| `towers.ts` | 390 | The fort's shape: its towers, their floors, doors, slits and stairs. |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `castle.ts` | 697 | The fort on the mountain, as it is drawn and as it stops a body. |
| `cave-carve.ts` | 414 | The pass's caves carved out of the rock, each one closed surface: rock is what is under the ground and outside every gallery, and the surface between rock and air is found on a grid (surface nets). |
| `caves-carved.ts` | 24 | The pass's caves carved under the world's ground (coast-kit's src/world/cave-carve.ts, to its plan, src/sim/pass.ts), once, where the world is made for the game: plain typed arrays, kept in the world's cache and sent... |
| `caves.ts` | 230 | The pass's walls and its caves, drawn and made solid (the plan is src/sim/pass.ts). |
| `cells.ts` | 89 |  |
| `crest.ts` | 53 | What is set down on the crest the fort stands on that is neither ground, rock nor the fort itself (MOUNTAIN.crest in src/world/worldgen.ts). |
| `daylight.ts` | 71 |  |
| `domes.ts` | 62 | Onion domes on drums, with a cross, for the new towns' churches (2026-10-16): what tells a church of these lands from a barn at a kilometre. |
| `door-look.ts` | 184 | What a door looks like (2026-12-27). |
| `facade.ts` | 188 | Facades of the downloaded modular kits laid over the game's own buildings (2026-10-16, the new land's towns). |
| `far-land.ts` | 222 | THE COUNTRY PAST THE DRAW DISTANCE (2026-12-28). |
| `far-land.worker.ts` | 9 | Lays the picture of the country past the draw distance off the page's own thread (far-land.ts says what it is). |
| `felling.ts` | 219 | Trees felled and standing again, as they are seen (2026-10-24, base building's first step; the rules are src/sim/gather.ts). |
| `foliage.ts` | 369 | Shader patches shared by every instanced foliage / prop material: - wind: whole-plant sway (height-weighted) + leaf flutter - LOD dithering: screen-space dissolve between LOD levels (no popping) - translucency:... |
| `gas-pass.ts` | 247 | The gas, drawn once over the finished picture of the world (2026-12-27). |
| `gatehouse.ts` | 686 | The ruined gatehouse at the end of the mountain road (MOUNTAIN in src/world/worldgen.ts; 2026-10-13: |
| `grass.ts` | 556 | Rough pasture: clumps, some forty blades fanning from one root, sixteen roots to a square metre, so that they lean into one another and the ground is seen only between them. |
| `ground-fine.ts` | 174 | THE DESERT'S GROUND DRAWN FINER NEAR BY, WHERE IT BENDS (the owner, 2026-12-27, of the canyon: |
| `ground-layer.ts` | 49 | One kind of ground's three pictures made into its layer of the ground's arrays (src/world/ground-pictures.ts), on a thread of its own (ground-pictures.worker.ts) or, where a browser has no canvas there, on the page. |
| `ground-paint.ts` | 757 |  |
| `ground-pictures.ts` | 179 |  |
| `ground-pictures.worker.ts` | 19 | The ground's layers made of their pictures while the page gets on with the houses (ground-layer.ts says how). |
| `ground-work.ts` | 172 | WHAT THE GROUND IS RECKONED FROM THE MAP, with nothing of the page in it: its corners and triangles, the kinds of ground at each point (ground.ts), the snow's picture and the grass the snow thins. |
| `ground.ts` | 539 | Read the generated ground without changing it. |
| `ground.worker.ts` | 33 | The ground reckoned while the page makes the sky and plans the houses (ground-work.ts says what). |
| `helipad.ts` | 69 | The pads the helicopters stand on (src/sim/heli.ts: on the hospital's roof, and by the fort): a painted circle and an H, as every pad has. |

## src/world/homes/

| file | lines | what it is |
|---|---:|---|
| `cells.ts` | 15 | Where each thing lies on the homes' picture (scripts/homes-sheet.mjs lays it; the two are changed together). |
| `cloth.ts` | 117 | What hangs and lies in a home that no model is: a carpet nailed over a bed, photographs, a calendar, curtains, the icons in the corner, a rug, an oilcloth. |
| `index.ts` | 220 | The small things people left in their houses (2026-12-28, the owner: |

## src/world/house/

| file | lines | what it is |
|---|---:|---|
| `boards.ts` | 98 | The boards over the shops and offices. |
| `door-steps.ts` | 67 | The stone steps down from a door the ground has fallen away from: straight out from it where there is room, else a landing at the door and the flight along the house's own wall. |
| `flues.ts` | 45 | The stoves' pipes (2026-12-28): both stoves are scanned with a hand's breadth of pipe on them and no more, and every one stood in its room with its smoke going nowhere. |
| `great-rooms.ts` | 87 | The two great rooms that were let down by a flat lid (2026-12-27): the cathedral, whose ceiling is now boards on dark beams with a painted frieze under them, and the machine hall of the works, whose floor above... |
| `hung.ts` | 60 | Real things hung on a building (2026-12-27): the meter box by the door, the caged lamp over it, the air conditioner under a flat's window, a shop's roller shutter, the porcelain socket on a ceiling. |
| `insides.ts` | 141 | The inside of a building's walls (2026-12-27, the owner: |
| `litter-pieces.ts` | 4 | Made by scripts/litter.mjs: where each piece lies in public/assets/tex/litter.webp (x, y, wide, high, points of 2048), and how many metres a point is. |
| `litter.ts` | 83 | What lies on a room's floor (2026-12-28: papered walls, casings, furniture, and under them a floor as if swept that morning): along the foot of every wall the plaster that came off it, or the earth and leaves the... |
| `openings.ts` | 249 | What hangs on and in a building's openings besides its frames (2026-12-27): glass whole, broken or gone, a light at a time; shutters of boards hung a little out of true; a roof over the front door. |
| `parts.ts` | 184 | What stands proud of a building's plain walls and roof: the laid tiles, the frames, sills, gutters, pipes and boards (2026-12-27, the owner: |
| `roofs.ts` | 682 | The slab still carries the player. |
| `rooms.ts` | 97 | Which room of a floor a place is in (2026-12-27). |
| `shanty.ts` | 301 | The plank house on piles, close by (2026-12-27, the owner: |
| `shape.ts` | 102 | A shape put together a face at a time, for the parts of a building that are not boxes (src/world/house/parts.ts). |
| `walls.ts` | 650 | The outside walls of a building brought out of the flat: lapped boards, round logs crossed at the corners, bricks stood over the windows, sills, casings, plaster fallen off the brick in plates (2026-12-27, the owner: |

## src/world/kamenka/

| file | lines | what it is |
|---|---:|---|
| `cloth.ts` | 79 | What hangs on Kamenka's washing lines: cloth with folds in it, not a picture of cloth on a card. |
| `dress.ts` | 127 | The faces of KAMENKA's houses made less even (2026-12-28; of its first pictures: the blank gables "need a window, drainpipe, painted sign or creeper"). |
| `marks.ts` | 197 | What the years left on KAMENKA's walls and streets (2026-12-28): rain and rust run down the plaster, posters, paint from a brush, the plates with the streets' names, two old painted signs on blind gables, the shops'... |
| `mesher.ts` | 121 | Shapes laid into one piece for each stuff: |
| `numbers.ts` | 66 | How KAMENKA's houses are counted (2026-12-28). |
| `plans.ts` | 104 | KAMENKA's houses, each by its line (2026-12-28). |
| `public.ts` | 259 | KAMENKA's houses that are no house of a row (2026-12-28): the gate over the road, the town hall and what the garrison made of it, the hotel, the workshop, the church and its belfry, and the house that burned. |
| `rooms.ts` | 205 | How KAMENKA's rooms are laid out and furnished (2026-12-28). |
| `row.ts` | 222 | A house of KAMENKA's rows (2026-12-28): a stair along one side of it, rooms on the street and on the yard, a way through from the one to the other. |
| `street.ts` | 201 | KAMENKA's stone (2026-12-28): the cobbles of the upper street and the setts of its square, the kerbs and pavements of the road, the walls between the two levels and the stairs up them, the boards from roof to roof. |
| `town.ts` | 94 | KAMENKA as it is drawn out of doors (2026-12-28): what is not one of its houses (src/world/kamenka/plans.ts), a prop (src/sim/kamenka-things.ts) or a tree. |
| `yard.ts` | 98 | What stands in KAMENKA's square and yards that is no prop (2026-12-28; of its first pictures: |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `kit.ts` | 301 | A layout of a kit's pieces (src/sim/kit.ts), as things to draw: every piece of the layout put into ONE shape for each of the kit's materials, so a whole fort of them is two or three things to draw however many pieces... |
| `kupol.ts` | 253 | Inside the Kupol's dome (the plan: |
| `load-world.ts` | 70 | The map is the same deterministic data on a worker; older browsers retain the staged path. |
| `lod-set.ts` | 329 | One kind of thing (a tree, a rock, a prop) drawn as instanced copies at several details, each told by how far it is. |
| `macro.ts` | 45 | THE GROUND'S LARGE NOISE: a tileable picture of slow noise (three of its places fbm at three sizes, the fourth a smoother noise that deals out the ground pictures' copies), read by the terrain, the grass and whatever... |
| `mine.ts` | 337 | The Old Mine as it is built (src/sim/mine.ts for what and where): rough rock round its incline, its drift, its galleries and its hoist room, one mesh for all of it, with plain boxes behind that surface to stop a... |
| `mokroye-plans.ts` | 30 | Mokroye, the flooded hamlet in the swamp (2026-10-16): its houses as the water has them. |
| `night-sky.ts` | 68 | The night's own sky (2026-12-28): stars, the Milky Way and the moon, painted by the sky itself where it is seen. |
| `ocean-waves.ts` | 260 | The sea's numbers, apart from how it is drawn (src/world/ocean.ts), so that they can be checked without a page: the picture its waves are drawn from, the tiles it is laid in, and how deep it is everywhere over them. |
| `ocean.ts` | 443 | THE SEA off the west coast (2026-10-16: |
| `outcrops.ts` | 171 | The canyon country's outcrops (the owner, 2026-10-16: |
| `outline.ts` | 228 | The edge of the Zona as one line. |
| `ozerki-plans.ts` | 53 | Ozerki, the fishing village on the lake (2026-10-16): its two buildings of its own. |
| `plans-print.ts` | 25 | A few letters for each kind of building's plan, that change when the plan does. |
| `pokrov-tents.ts` | 74 | The tented roofs over Pokrov's towers, as drawn (2026-10-23; the plan is src/sim/pokrov-towers.ts, TENT): the tent in painted iron with its seams running down it, boarded under; the board round its eave; the eight... |
| `pokrov-towers.ts` | 151 | Inside Pokrov's corner towers, as drawn (2026-10-19): the room's wall and ceiling, the doorway's lining, the floor, the stair and its parapet, and the hatch's edges. |
| `posts.ts` | 62 | The army's field posts by the western roads (src/sim/posts.ts): each the pillbox model ("WW2 Field Bunker"), drawn and made solid triangle for triangle, as the one over Bunker 17's stair is (src/world/bunker.ts), on... |

## src/world/priozerny/

| file | lines | what it is |
|---|---:|---|
| `blocks.ts` | 174 | PRIOZERNY's blocks of flats (2026-12-28): the brick five-storey ones, of two stairs or three, one with shops along its foot; and the nine-storey tower on the hill, whole and half fallen. |
| `boilers.ts` | 21 | The two boilers of PRIOZERNY's boiler house (2026-12-28; real models since that day, `works_boiler` in the plan, works.ts): what joins them to the house, which a plan has no word for: the steam pipe from each one's... |
| `city.ts` | 110 | PRIOZERNY as it is drawn out of doors (2026-12-28): what is not a house of `Buildings`, a prop or a tree. |
| `culture-inside.ts` | 51 | The House of Culture's inside (2026-12-28): the foyer's columns, the mosaic between the two ways into the hall and what was still pasted up; in the hall the curtain of red velvet, its one half drawn back and the... |
| `culture.ts` | 107 | The face of PRIOZERNY's House of Culture (2026-12-28; "the front is a flat box. |
| `doorsteps.ts` | 44 | The step before every outside door of PRIOZERNY's own buildings (2026-12-28). |
| `dress.ts` | 174 | The faces of PRIOZERNY's houses, brought out of the even (2026-12-28; of the first pictures: |
| `ground-paint.ts` | 57 | What lies flat underfoot in PRIOZERNY (2026-12-28): the square's slabs, the pavements, the yards' asphalt. |
| `marks.ts` | 200 | What forty years and the last one left on PRIOZERNY's walls and streets (2026-12-28; the coordinator of the first pictures: |
| `mesher.ts` | 108 | Shapes laid into one piece for each stuff: |
| `plans.ts` | 44 | Every building of PRIOZERNY's own by its type, for `blueprint` (src/world/blueprints/index.ts); and which wear a facade kit (src/world/zavod-plans.ts FACADES). |
| `public.ts` | 292 | What PRIOZERNY was for besides sleeping in (2026-12-28): the House of Culture on the square, the post office and the militia across it, the clinic and the school. |
| `rooms.ts` | 117 | How PRIOZERNY's rooms are furnished: a room says which stretches of its walls are free, and what is stood along them is taken off a list one after another, each with its back to the wall, never across a door and... |
| `rubble.ts` | 108 | The half of the tower that came down (2026-12-28; "the half-fallen tower must read from the air: torn slabs, rebar, a rubble slope one can climb"): a hill of broken concrete against the stump, down to the west as it... |
| `skyline.ts` | 74 | PRIOZERNY from over the lake (2026-12-28; "a far version for the towers so the skyline is seen from afar and nothing pops"): past the player's draw distance a house is let go of whole, and a nine-storey one went out... |
| `stone.ts` | 224 | PRIOZERNY's stone and iron out of doors (2026-12-28): the embankment's quay with its rail, the flights of steps between the city's levels, the walls that hold its banks, the dry fountain and the stele on the square,... |
| `streets.ts` | 142 | PRIOZERNY underfoot (2026-12-28): the pavements either side of its streets with their kerb stones, and what is paved that is no street: the square's slabs, the yards' old asphalt, the embankment's concrete. |
| `tower.ts` | 176 | The two nine-storey towers on PRIOZERNY's hill (2026-12-28): one whole, with steel stairs down its end as a second way out; the other's western half down since the shelling, its stair still standing in what is left,... |
| `works.ts` | 245 | PRIOZERNY at work and on its way (2026-12-28): the machine works under its chimney, its boiler house, the garages under the cliff, the market hall, the bus station, the boat station on the embankment. |
| `yard.ts` | 164 | What stands in PRIOZERNY's yards that is no prop (2026-12-28; "between the houses it is lawn: courtyards with playgrounds …; the wooden lane needs fences, gates, woodpiles, vegetable beds, wells"): fences that go... |

## src/world/public-rooms/

| file | lines | what it is |
|---|---:|---|
| `cells.ts` | 20 | Where each thing lies on the public rooms' picture (scripts/public-rooms.mjs lays it; the two are changed together). |
| `garage.ts` | 42 | The truck garage: its pit boarded over, the board every tool had its painted place on, the rules nobody is left to keep. |
| `icon-wall.ts` | 92 | The icon wall of a church (2026-12-28; what stood there was "a plank wall with three holes"): painted boards and gilt carving over the boards the plan has, the four icons one stands before beside the way through the... |
| `index.ts` | 62 | The big rooms of the towns that everybody used and that stood bare (2026-12-28, the owner's word for all of it: |
| `laid.ts` | 97 | What a public room has that no model is: an icon wall, a key rack, a board with a timetable. |
| `lobby.ts` | 70 | The hotel's lobby: the rack behind the desk with a hole and a key for every room, a runner to the stairs, the board the town read its last orders on, and a window somebody nailed up from the inside. |
| `market.ts` | 60 | The market hall of Priozerny: a striped awning over every row of counters, cloths on them, the prices of the last day, the sellers' signs on their rods, and the town's welcome come loose from the wall at one end. |
| `station.ts` | 34 | The waiting room of Priozerny's bus station: the board of departures, every one of them struck off, two ticket windows under it, and the counter where luggage was left and never asked for. |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `pump-works.ts` | 129 | Bolotnaya's works (the plan: |
| `rain.ts` | 169 | RAIN AND SNOW ABOUT THE EYE (2026-12-28), and what a drop does where it lands. |
| `ripples.ts` | 153 | The water stirred (2026-12-27; the owner: |
| `road-paint.ts` | 132 |  |
| `road.ts` | 149 | Asphalt ribbon draped over the terrain along the road spline, and past its edge a shoulder over which it crumbles into whatever ground it lies on. |
| `rock-blend.ts` | 281 | Rock that meets the ground without a seam (the owner, 2026-10-16: |
| `rock-field.ts` | 349 | A field of scanned rocks, drawn and made solid: the pass's walls and cave mouths (src/world/caves.ts) and the canyon country's outcrops (src/world/outcrops.ts). |
| `room-light.ts` | 340 | A ROOM IS LIT BY ITS WINDOWS (2026-12-27). |

## src/world/rudnik/

| file | lines | what it is |
|---|---:|---|
| `adit.ts` | 141 | THE ADIT (штольня): a door in the cliff's foot by the river, a tunnel on timber sets under the works, two drifts that were followed off it and given up, and the shaft, with a stair round its walls up into the... |
| `bins-loft.ts` | 42 | The floor over the ore bins, where the cars were tipped (2026-12-28; it was a bare room of boards over three gates in the ceiling below): a hopper of planks over every gate, the rails the cars came in on, the hoist... |
| `headframe.ts` | 153 | THE HEADFRAME (копёр) and what is about it on the north rim: thirty metres from the yard to its wheels, so that the mine is known from the far rim, from the road and from the sand beyond the canyon. |
| `home-plans.ts` | 314 | The houses and public rooms of Rudnogorsk, the mining town on the canyon's two rims (src/sim/rudnogorsk.ts says where each stands). |
| `incline.ts` | 111 | THE INCLINE (уклон) from the river to the north rim, by which props, sleepers and men went up and down on a rope: a ramp of timber that leaves the cliff's edge by its notch and stands on bents over the foot, with a... |
| `index.ts` | 122 | RUDNOGORSK'S STONE, TIMBER AND IRON (the kit: timber.ts), put up once when the world is, and drawn as a mesh for each stuff in each part of it. |
| `machines.ts` | 132 | WHAT THE WORKS WORKED WITH, inside its buildings on the north rim and down the cliff (src/world/rudnik/works-plans.ts): the drum that wound the cages, the jaws and the hopper over them, the tubs the ore settled in,... |
| `plans.ts` | 33 | The mining town's buildings by kind (src/world/blueprints/index.ts asks here for every kind it has none of its own for). |
| `signs.ts` | 80 | THE MINING TOWN'S SIGNS: every board in one picture, painted by hand here as the buildings' own are, so that they are one more mesh and no more. |
| `street.ts` | 127 | THE STREET, made narrower to the eye than it is wide to a cart: two worn wheel lines down it, old sleepers laid for a kerb either side, a walk of boards before the houses on the north as mining towns have for the... |
| `terraces.ts` | 91 | THE SOUTH BANK'S BENCHES (src/sim/rudnogorsk.ts BENCHES): the walls of dry stone that hold them, a stretch here and there where the stone went and sleepers and logs were put in its place, a coping of flat stones, the... |
| `timber.ts` | 234 | WHAT THE MINING TOWN'S CARPENTERS, SMITHS AND MASONS PUT UP, piece by piece: beams, boards, stairs, handrails, rods, rails, each laid where it is said in the world, drawn and solid at once. |
| `town-bits.ts` | 144 | WHAT MAKES RUDNOGORSK A PLACE SOMEBODY LIVED IN: the sand the wind has laid against its walls, so that they stand in the ground and not on it; what fire left of two houses; the cart on its plinth in the square; the... |
| `trestle.ts` | 145 | THE CROSSINGS: the ore railway's trestle from rim to rim, a truss of it over the road and the river; the tipple at its south end, its bin over the road; the plank bridge down by the post. |
| `works-plans.ts` | 180 | The buildings of the ore works on the canyon's north rim (Rudnik, the mine under Rudnogorsk: src/sim/rudnogorsk.ts says where each stands). |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `ruins-far.ts` | 101 | The ruined town as it is drawn from far off: what stops a body, and no more than that, but broken as the town is (2026-12-27; it was plain blocks painted one brown, and read as cardboard against the sand). |
| `ruins-shape.ts` | 564 | The shape of each piece of the ruined town, worked out from its parts (src/sim/ruins.ts): what is drawn, as triangles joined by what they are painted with, and what stops a body, as plain boxes, hulls and sheets. |
| `ruins.ts` | 266 | The ruined town as it is built (see src/sim/ruins.ts for what and where, src/world/ruins-shape.ts for its shape and for which pictures it is painted with): each piece stood in the world at its own place and turn, and... |
| `seat.ts` | 236 | HOW A THING THAT STANDS ON THE GROUND IS SEATED IN IT. |
| `shanty-lay.ts` | 173 | The plank house on piles came as six pictures of all of it, a blur from a few steps off ("this building is too low quality", the owner, 2026-12-27). |
| `shell-lay.ts` | 74 | The town house came as one picture of all of it, 9 mm a dot at its best: its walls, boards and ceilings were a smear from across a room ("the buildings textures dont look that good", the owner, 2026-12-27). |
| `sky.ts` | 264 | The sky as it is kept (scripts/sky.mjs): a small smooth picture of its light, a sheet of detail over it, and the far country standing on the horizon; under half a megabyte where the photograph itself was 22. |
| `snow.ts` | 698 | Where snow lies: by height, OR BY PLACE. |
| `stack-gallery.ts` | 101 | The iron on a tall chimney that somebody goes up by: the ladder in its hoops from the ground to the head, the gallery round the head, its boards, its brackets and its rail (the owner, 2026-12-28: |
| `station.ts` | 431 | A station of the line (src/sim/train-line.ts for where): a concrete hall dug round the end of the track, a platform level with the wagon's sides, a row of pillars to stand behind, a fence along the edge with a gate... |
| `strewn-map.ts` | 70 | How much of what lies strewn over the ground (strewn.ts) stands where: a map of the world two metres to a point, read off the ground's own paint. |
| `strewn.ts` | 483 | WHAT LIES STREWN OVER THE GROUND (2026-12-27; the owner, of the desert demo: |
| `sward.ts` | 102 | How the pasture stands, place by place: a map of two numbers every two metres that the blades (grass.ts) read under their clump's root. |
| `terrain-paint.ts` | 197 | The phone shader and the cuts and occlusion shared by both paints. |
| `terrain.ts` | 572 |  |
| `town-plans.ts` | 553 | The buildings of the new towns (2026-10-16), each drawn up for its place: |
| `towns.ts` | 302 | The new towns as they are drawn (2026-10-16): the monastery's walls, the fort kit's pieces re-skinned in white limewash, and the onion domes over the churches. |
| `tree-cards.ts` | 536 | Far trees: each a card with a picture of the tree on it, eight ways round, taken at the start under the game's own sun and sky. |
| `tunnel.ts` | 276 | The tunnel the train runs in (src/sim/train-line.ts for where). |
| `undergrowth.ts` | 303 | What grows low: tufts gone to seed, nettles, dandelions, ferns, wood sorrel, dead twigs, strewn round the eye over meadow and forest floor. |

## src/world/valley/

| file | lines | what it is |
|---|---:|---|
| `brook-stones.ts` | 47 | The stones of the valley's running water: cobbles in drifts along both its edges and in its shallows, half sunk; bigger ones where it slides, so that it goes down among rock; great worn boulders about the plunge pool. |
| `chapel.ts` | 94 | The ruined chapel, "Chasovnya": a log nave whose east end and half its roof have come down. |
| `fall.ts` | 202 | The waterfall down the scarp, "Vodopad": the gully's stream leaps off its lip to a ledge, runs over it and leaps again into the plunge pool (the stream, the pool and the brook off it are the map's own water:... |
| `index.ts` | 57 | The empty valley's places as they are seen and walked into, over what the map lays by itself (their buildings, their props, their water and their ground: src/sim/valley.ts, src/world/worldgen/valley.ts): the mine's... |
| `lying.ts` | 114 | Models of the valley's that lie as nothing off a shelf does: the plane on its slope and its wing at the wood's edge, a cart on its side at the foot of the tip, panels of the pasture's fence knocked flat, a ladder... |
| `mine-rock.ts` | 67 | The old mine's rock: one surface carved under the scarp as the pass's caves are (src/world/cave-carve.ts, to the plan in src/sim/valley.ts MINE_PASS), drawn and solid as it was carved. |
| `plain.ts` | 129 | What is built of planks and poles about the empty valley: the foot bridge over the brook, the trunk over the pond's outlet, the cabin's privy and wash line, and the graves by the ruined chapel, each a low mound, some... |
| `rocks.ts` | 89 | The rock that dresses the empty valley's scarp where it was cut: the fall's bowl and its lip, the mine's face and its cheeks. |
| `timber.ts` | 131 | Plain timber: boards, beams and poles, each a stick from one point to another, all of one stuff merged into one mesh. |
| `tower.ts` | 106 | The fire tower on the rim over the empty valley: four battered legs of round timber on stone feet, braced in three bays, a square stair climbing inside them eight flights to a boarded cab with a tin roof and no glass... |
| `wet.ts` | 86 | What water does to the empty valley's rock: the brook's stones pale and grey above, dark and shining at the waterline (their scans are of a desert's: tan and red), and the cliff beside the fall black with its spray. |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `vegetation.ts` | 712 | Instanced vegetation + scatter props with distance LODs, dithered transitions, baked tree impostors for the far field, and physics colliders. |
| `wall-lay.ts` | 271 |  |
| `water-behind.ts` | 146 | What every water needs of the picture it is laid over: the world behind it, as it has just been drawn, and how far off each point of that is. |
| `water-shade.ts` | 491 | How water looks: one shader for the sea, the lakes, the swamp and the river (2026-12-27, Astra's direction: |
| `water.ts` | 429 | Lakes and rivers, drawn (the owner, 2026-10-16: |
| `ways-out.ts` | 215 | Nothing stands in a building's way out (the owner, 2026-10-19: |
| `wear-data.ts` | 186 | WHAT THE WEATHER HAS TO GO BY (2026-12-27): the facts that src/world/weathering.ts paints from, on everything built. |
| `weather-paint.ts` | 152 | What the weather is to the shaders (src/sim/weather.ts is what it is; src/game/weather.ts drives it). |
| `weathered.ts` | 12 | A thing built that is not a house of `Buildings` (a bridge, a tank, a well, a pillbox): its paint registered with the walls' own weather, by what it is made of. |
| `weathering.ts` | 504 | Wear changes the surface before Three lights it. |
| `wells.ts` | 89 | The wells as they stand in the world: a round brick wall, water a little way down it, two posts and a roof over a windlass, a bucket on its rope. |
| `wires.ts` | 105 | The wires from one street's pole to the next (2026-12-27): every village and country road here has them, and a pole with none is a stick. |
| `works.ts` | 204 | The chimney and the tanks of the Chemical Works (see EXPANSION in worldgen.ts). |
| `world-cache.ts` | 76 |  |
| `world-file.ts` | 222 | THE MAP AS A FILE (2026-10-23): the world made once as the site is built (scripts/world-file.ts, run by the build: vite.config.ts `worldFile`) and fetched by the page, instead of made by every browser after every... |
| `world.worker.ts` | 67 | Only plain world data crosses the worker boundary; its typed-array storage is transferred once. |
| `worldgen.ts` | 15 | Deterministic world generation. |

## src/world/worldgen/

| file | lines | what it is |
|---|---:|---|
| `camps.ts` | 85 | THE CAMPS' GROUND (src/sim/camps.ts): the army camp's trenches dug and their spoil thrown up along one side, the level its helicopters' mat lies on, the track worn in past the gate and round the fire. |
| `coast-starts.ts` | 47 | Where anybody starts: on the beach of the far west coast (the owner, 2026-10-18: |
| `crags.ts` | 72 | The bare tops of the eastern mountain broken into ridges and gullies (2026-12-28). |
| `generate.ts` | 2793 | generateWorld: the whole map made from its seed, stage by stage (see the index below). |
| `ground.ts` | 233 | Questions of the ground's net: the height and slope at a point, the ground as it is drawn over the fort's cuts, a curve through points, and the evening and softening of a field. |
| `kamenka.ts` | 133 | KAMENKA BUILT AGAIN (2026-12-28), on the ground and among the lists the old town left. |
| `layout.ts` | 485 | The map's lines and areas: the mountain's and the loop road's lines, snow by height, the outlying places, where the play is, the hospital's grounds and the village's streets, the kinds of building and their footprints. |
| `opening.ts` | 222 | THE SQUARE OPENED TO THE WEST (2026-10-16, plan v2), done to the square when everything of it is made and before it is laid into the world (see `toWorld`, west.ts). |
| `places.ts` | 479 | The map's measures and its places as numbers: its size and seed, the expansions (the Chemical Works, the bunker, Kamenka), the loop road (LOOP) and the mountain with its fort (MOUNTAIN). |
| `priozerny.ts` | 148 | PRIOZERNY's ground as the world's net has it (src/sim/priozerny-ground.ts says what it is): the land shaped to its levels, plots and streets; what is paved, worn and grown over; and where nothing of the wild is planted. |
| `river-banks.ts` | 88 | THE RIVER'S BANKS THROUGH DRY COUNTRY. |
| `rock-heaps.ts` | 62 | OUTCROPS on the open sand of the desert (2026-12-27, the owner's pictures of what the desert should be: |
| `rudnik-ground.ts` | 86 | THE MINING TOWN'S GROUNDWORK (src/sim/rudnogorsk.ts says where): its street and tracks cut into the canyon's rims, a footing under each house, the waste rock tipped over the edge. |
| `rudnik-paint.ts` | 57 | THE MINING TOWN'S GROUND BY EYE: weeds gone to straw where no wheel and no foot goes, thickest against the fronts and the fences' feet; the spoil heaps the grey of waste rock and not the canyon's red. |
| `types.ts` | 144 | What a world is made of (World, Site, Instance, Solid, POI, Way, Worn): the types every part of the game reads it by. |
| `valley.ts` | 400 | THE EMPTY VALLEY'S GROUND (2026-12-28; the owner's note in the game, on the woods between Lipki and the west road: |
| `west-plan.ts` | 344 | THE WEST'S PLAN: where everything of the new ground goes, as numbers, and the questions only those numbers answer. |
| `west-relief.ts` | 433 | THE WEST'S RELIEF (plan v5 as the owner's client chose it, the desert made twice as big: |
| `west-towns.ts` | 415 | THE WEST'S TOWNS (2026-10-16): the new towns set down where plan v5 has them, each on level ground of its own, as their own data says (src/sim/towns.ts: the reference is lay() in src/dev/towns.ts, at the town's real... |
| `west-water.ts` | 307 | THE WEST'S WATER (2026-10-16): the owner, "i want lakes and rivers as well in natural spots in the map since we now have water". |
| `west.ts` | 957 | THE WEST (2026-10-16): the square laid into the world's rectangle, and the ground of the two squares west of it. |

## src/world/

| file | lines | what it is |
|---|---:|---|
| `zavod-plans.ts` | 222 | Zavod, the brick works by the river (2026-10-16): its buildings. |
| `zona-ways.ts` | 20 | The Zona's corridors, each a walkable line over the world's ground. |
| `zona.ts` | 190 | The Zona, where tags are earned: a round about each town, site and settlement east of a line across the map, joined by corridors, the middle of the valley filled in whole; and everywhere else is wilderness, for bases... |
