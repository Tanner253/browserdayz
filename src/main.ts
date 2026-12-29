// (first of all: three.js's inspector hook is taken away before three loads, src/net/hook-trap.ts)
import './net/hook-trap';
// (the player's language, before anything is drawn)
import './i18n/boot';
import './ui/style.css';
import { EMBED } from './core/embed';
import './ui/hud.css';
import './ui/buttons.css';
import * as THREE from 'three';
import { Renderer } from './core/renderer';
import { assets } from './core/assets';
import { QUICK } from './core/quick';
import { Strips } from './core/strips';
import { physics } from './core/physics';
import { nearArena } from '../arena/rules';
import { wagerQuery } from './net/client';
import { haste, rush } from './core/breathe';
import { deviceId } from './net/device';
import { ARCADE, doorGo, modeOf, zoneAddress } from './core/arcade';
import { startAds } from './ui/ads';
import { DEATHS, DIED_AT, LEAN, TOUCH, bootDone, bootStage } from './core/device';
import { loadGraphics } from './core/settings';
import { SEA_LEVEL, WORLD_X0, WORLD_Z0, WORLD_Z1, heightAt } from './world/worldgen';
import { RudnikWorks } from './world/rudnik';
import { Towns } from './world/towns';
import { Ruins } from './world/ruins';
import { ruinLoot, ruinsPlan } from './sim/ruins';
import { giveWaves, Ocean } from './world/ocean';
import { depthBeyond } from './world/beyond';
import { Waterways } from './world/water';
import { WaterPlay } from './game/water-play';
import { Jeep } from './game/vehicle';
import { Fishing } from './game/fishing';
import { behind } from './world/water-behind';
import { waterAt } from './sim/water';
import { caveMouths } from './sim/pass';
import { MINE_MOUTH } from './sim/valley';
import { Valley } from './world/valley';
import { Camps } from './world/camps';
import { STATION_MOUTHS } from './sim/train-line';
import { boltMouth } from './sim/bunker-wings';
import { MINE_MOUTHS, onMineLine } from './sim/mine';
import { RUDNIK_MOUTHS, inAdit } from './sim/rudnik-works';
import { bunkerPlace } from './world/worldgen';
import { caveLootPoints, inCave } from './world/caves-carved';
import { PassCaves } from './world/caves';
import { RockField } from './world/rock-field';
import { CANYON_ROCK_TINT } from './world/ground';
import { came } from './net/came';
import { Strewn } from './world/strewn';
import { makeWires } from './world/wires';
import { giveMarks } from './game/marks';
import { outcropPieces } from './world/outcrops';
import { passPlan } from './world/worldgen';
import type { GroundMore } from './world/ground-work';
import { loadWorld, loadWorldAndGround, mapFrom } from './world/load-world';
import { Atmosphere, SHADOW_FRUSTA, castsInto } from './world/atmosphere';
import { menuEye } from './game/menu-eye';
import { askSky } from './world/sky';
import { installTiny, restHidden } from './core/tiny';
import { layBait } from './net/bait';
import { OLD_PAINT, Terrain } from './world/terrain';
import { setLand } from './world/wear-data';
import { Vegetation } from './world/vegetation';
import { Grass } from './world/grass';
import { swardMap } from './world/sward';
import { Undergrowth } from './world/undergrowth';
import { Buildings } from './world/buildings';
import { lightHouses } from './world/room-light';
import { buildRoad } from './world/road';
import { Game } from './game/game';
import { initRotatePrompt } from './ui/rotate';
import { LoadingScreen } from './ui/loading-screen';
import { hangSign } from './ui/loading-sign';
import { gasClouds } from './sim/gas';
import { buildWorks } from './world/works';
import { buildKamenka } from './world/kamenka/town';
import { buildPublicRooms } from './world/public-rooms';
import { buildCity } from './world/priozerny/city';
import { buildWells } from './world/wells';
import { wellSpots } from './sim/wells';

// before anything loads: a phone held upright needs a way forward straight away
initRotatePrompt();

// (window.__game a trap in a player's page from the first line on, and in development with ?bait, to try it)
const BAITED = !import.meta.env.DEV || new URLSearchParams(location.search).has('bait');
if (BAITED) layBait(['__game']);

const canvas = document.getElementById('game') as HTMLCanvasElement;
const loading = document.getElementById('loading')!;
const screen = new LoadingScreen(loading);
void hangSign(loading).then((s) => screen.hang(s));
const frame = () => new Promise((res) => setTimeout(res, 0));

// ------------------------------------------------------------------ the watch on the start
//
// A start that goes wrong used to say nothing: the bar stopped and that was all anybody could tell anyone. Now
// it says what it can on the screen, with a way to try again; and it tells the site (one line, see api/boot.ts)
// how it went on this machine: on every phone, since that is where it goes wrong and where nobody can look, and
// on anything it fails on.

/** the page's own watch (a plain script in index.html sets it up, before any of this could run) */
interface Watch { t0: number; stage: string; errs: string[]; done: boolean; say?: (text: string) => void }
const B = ((window as unknown as { __boot?: Watch }).__boot ??= { t0: Date.now(), stage: 'page', errs: [], done: false });
let card = '';

function stage(name: string) {
  B.stage = name;
  performance.mark(`stage: ${name}`);
  bootStage(name);
  screen.stage(name);
}

function tell(how: 'ok' | 'failed' | 'slow' | 'died' | 'lost', err = '') {
  if (!import.meta.env.PROD) return;
  try {
    const body = JSON.stringify({
      how,
      stage: B.stage,
      secs: Math.round((Date.now() - B.t0) / 1000),
      err: (err || B.errs.join(' | ')).slice(0, 300),
      died: DIED_AT,
      deaths: DEATHS,
      lean: LEAN ? 1 : 0,
      touch: TOUCH ? 1 : 0,
      got: Math.round(assets.received / 1048576),
      ua: navigator.userAgent.slice(0, 200),
      gl: card,
      screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
      mem: (navigator as { deviceMemory?: number }).deviceMemory ?? 0,
      map: mapFrom.how,
      mapS: mapFrom.secs,
    });
    if (!navigator.sendBeacon?.('/api/boot', new Blob([body], { type: 'application/json' }))) void fetch('/api/boot', { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch {
    /* it is only a report */
  }
}

came('page');
// (the last start here never finished: said before this one has had the chance to go the same way)
if (DIED_AT) tell('died');

/** a start that has gone quiet: nothing fetched, nothing finished, nothing said for this long, seconds */
const QUIET = 45;
{
  let was = '', quiet = 0;
  const watch = setInterval(() => {
    if (B.done) return clearInterval(watch);
    const now = `${B.stage}|${assets.received}`;
    quiet = now === was ? quiet + 5 : 0;
    was = now;
    if (quiet !== QUIET) return;
    // (reported, and no longer said on the screen: the owner, of its "Still loading ... Reload", "we need to get rid of this")
    tell('slow');
  }, 5000);
}

// (A phone that runs out of memory for the picture takes the picture away and leaves the page: a black screen
// that still hears every tap. It is said, with the way back.)
canvas.addEventListener('webglcontextlost', () => {
  setTimeout(() => {
    const gl = canvas.getContext('webgl2');
    if (gl && !gl.isContextLost()) return;
    tell('lost');
    screen.fail('the picture was shut down');
    B.say?.('Your device shut the game’s graphics down, which is nearly always for want of memory. Close other tabs and apps, then reload. If it then cannot start, close every window of the browser and open it again.');
    loading.classList.remove('done', 'off', 'hung', 'through');
  }, 3000);
});

async function boot() {
  // (`?sounds` on a development build is not the game: it is the page its sounds are heard on, old beside new)
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('sounds')) return (await import('./dev/sounds')).soundsPage();
  // (`?castle`: the fort on the mountain by itself, on a plain ridge, to be looked at and walked)
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('castle')) return (await import('./dev/castle')).castlePage();
  // (`?water`: the water by itself, in a small valley of its own)
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('water')) return (await import('./dev/water')).waterPage();
  // (`?post`: the same fort with the army's signals post stood on it, to be looked at)
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('post')) return (await import('./dev/castle-post')).postPage();
  // (Google Ads' tag, on the live site only: src/ui/ads.ts. Never in the game's way: a blocker that has taken its
  // names for itself, as Brave's shields may, made setting them throw, and the game never began, 2026-10-18)
  try {
    if (!EMBED) startAds();
  } catch {
    /* no tag: the game goes on */
  }
  // the door: which game, asked before anything is built (src/ui/door.ts); an address that says goes straight in
  // (with one game to play there is nothing to ask, and nothing is waited for: src/core/arcade.ts)
  let mode = modeOf(!!wagerQuery());
  if (!ARCADE) {
    if (/^\/store\/*$/.test(location.pathname)) void import('./ui/store/panel').then((m) => m.openStore());
    if (location.pathname !== '/zona') zoneAddress();
  }
  if (!mode) {
    stage('door');
    mode = await (await import('./ui/door')).openDoor();
    history.replaceState(null, '', `/${mode === 'br' ? 'battleroyale' : mode}${location.hash}`);
  }
  // (the battle royale's map: asked of its server while everything loads, the page cut to it once the world is made)
  const brMapP = ARCADE && mode === 'br' ? import('./game/br/cut').then((m) => m.brMapOfPage()) : null;
  // (the loading screen is the game's own: the other two say which they are)
  if (mode === 'br') {
    screen.mode('Battle Royale');
  }
  if (mode === 'arena') screen.mode('Arena');
  // The map, made on a worker of its own while everything else is fetched, and kept in the browser for the next
  // visit (src/world/load-world.ts; from the performance branch of 2026-10-15). Where a worker cannot be had, the
  // page makes it a stage at a time, as it did.
  // (and the ground reckoned from it on another, while the page goes on: a phone, whose memory is short, does without)
  let came1 = () => {};
  const changed = import.meta.env.DEV && /[?&](ruins|towns)\b/.test(location.search), mapCame = new Promise<void>((go) => (came1 = go)), maps = OLD_PAINT || changed ? { world: loadWorld(undefined, came1), ground: null } : loadWorldAndGround(came1, (a) => (giveWaves(a.waves), giveMarks(a.marks))), worldReady = maps.world;
  // (the lists of files and the physics asked for before the page is busy making the renderer)
  const listed = Promise.all([physics.init(), assets.init()]);
  rush(true);
  stage('renderer');
  // (a phone starts at its own settings: at the renderer's full ones, the whole start was drawn into buffers of four
  // samples a pixel at twice the screen's size, a hundred megabytes more on the card until the game put its own in,
  // and iPhones closed the page before that, 2026-10-23)
  const g0 = TOUCH ? loadGraphics() : null;
  const r = new Renderer(canvas, g0 ? { renderScale: g0.scale, msaa: g0.msaa, ao: g0.ao !== 'off', aoHalfRes: g0.ao === 'half' } : {});
  try {
    const gl = r.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    card = `${ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unnamed'} · ${gl.getParameter(gl.MAX_TEXTURE_SIZE)} · ${gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)}`.slice(0, 160);
  } catch {
    /* a browser that will not say */
  }
  // (the light's shaders, ahead of every other: drawn with first)
  const skyAsked = askSky(r.renderer);
  assets.maxAnisotropy = Math.min(16, r.maxAnisotropy);
  assets.usePacked(r.renderer);
  assets.smallFirst = !QUICK;
  assets.strips = new Strips(r.renderer);
  assets.onProgress = (d, t) => screen.files(d, t);
  stage('assets');
  await listed;
  // (the map's own file first: asked for beside a dozen others it was six seconds late)
  void Promise.race([mapCame, worldReady]).then(() => assets.ahead(), () => {});

  stage('world');
  await frame();
  const t0 = performance.now();
  const world = await worldReady;
  // (`?ruins`: the ruined town stood on a plain of its own in a corner of the map, to be looked at and walked in the game as it is)
  const ruins = import.meta.env.DEV && new URLSearchParams(location.search).has('ruins') ? await import('./dev/ruins') : null;
  ruins?.lay(world);
  // (`?towns`: a new town of the map three times over stood on level ground in a corner of today's map: src/dev/towns.ts)
  const towns = import.meta.env.DEV && new URLSearchParams(location.search).has('towns') ? await import('./dev/towns') : null;
  towns?.lay(world);
  // (The whole map, whichever game the page plays: the Arena and the battle royale were built cut down to their own
  // ground, and another game was another page to load. They hide what is outside it instead, and the page goes from one
  // game to another as it is: src/game/modes.ts. The owner, 2026-10-21: "Shouldn't I be able to switch between all
  // modes without refresh")
  if (mode === 'arena' && !world.castle) mode = 'zona';
  const brMap = brMapP ? await brMapP : -1;
  console.log(`worldgen ${(performance.now() - t0).toFixed(0)}ms, trees ${world.trees.length}, buildings ${world.buildings.length}`);

  stage('sky');
  const atmo = new Atmosphere(r.renderer, r.scene, r.camera);
  installTiny(r.scene, r.renderer, (f) => SHADOW_FRUSTA.has(f), castsInto);
  restHidden(r.scene);
  // (`?nogas` on a development build leaves it out of the shaders, to measure what it costs)
  atmo.gases = import.meta.env.DEV && new URLSearchParams(location.search).has('nogas') ? [] : gasClouds(world);
  await atmo.init(skyAsked, true);
  if (atmo.gasPass) r.overWorld(atmo.gasPass);
  if (!QUICK) r.askPasses();
  stage('ground');
  const terrain = new Terrain(world, atmo);
  // (its shape, kinds and pictures come in behind: waited for before the forest)
  terrain.begin(r.scene, maps.ground);
  // (and what the same worker has made besides, where it is in by the time it is wanted)
  let more: GroundMore | undefined;
  void maps.ground?.then((w) => {
    performance.mark('the ground is reckoned');
    more = w?.more;
  });
  // (the ground's shader takes the card's workers eight seconds and more by itself, and the first picture waited for that
  // one alone, every other long made, 2026-12-27: asked for now, while nothing but the ground and the sky is in the world.
  // The walls' and the woods' after it as they are raised: asked for by the first picture, seven of the walls' held the
  // menu back 17 s)
  // (and waited for to be asked, not to be made: left to go on by itself, the ground's was asked for when the houses stood,
  // nine seconds on, as the page did not stop for breath before)
  // (of what the menu's eye sees, five seconds on: the rest are asked for behind it, Game.buildRest)
  const asked = async (set?: (eye: THREE.PerspectiveCamera) => void) => {
    if (QUICK) return;
    menuEye(r.camera, world, performance.now() + 5000);
    set?.(r.camera);
    await r.compileSoftly([], true, Infinity, !TOUCH).catch((e) => console.error('shaders asked for early', e));
  };
  await asked();
  stage('buildings');
  const buildings = new Buildings(world, atmo);
  // (?nobatch: the walls drawn as before 2026-10-16, to compare the two)
  buildings.multiDraw = r.renderer.extensions.has('WEBGL_multi_draw') && !new URLSearchParams(location.search).has('nobatch');
  buildings.plan();
  // (the basements' steps are open in the ground: the houses are planned after the ground is made; the caves' mouths
  // once the caves stand, below)
  terrain.openWells(world.basements ?? []);
  buildings.build(r.scene);
  lightHouses(buildings.lit);
  await asked();
  ruins?.stand(world, atmo, r, terrain, buildings);
  void towns?.stand(atmo, r, buildings);
  // THE WEST (plan v5): the towns' walls, domes, facades and piers (src/world/towns.ts); Kalat's ruins
  // (src/world/ruins.ts), and its places for things after every other one, so that nothing is renumbered; the sea and
  // the lakes and the river (src/world/ocean.ts, water.ts). Each told every frame where the eye is (Game.beside).
  const ready = (o: THREE.Object3D) => r.ready(o).then(() => r.send(o));
  const ground = (x: number, z: number) => heightAt(world.heights, x, z);
  // (what is the Zone's alone, out of sight in the Arena: src/game/modes.ts)
  const zonaOnly: THREE.Object3D[] = [];
  const westTowns = world.towns?.length ? new Towns(atmo, r.scene, world.towns, buildings, ready, world.buildings) : null;
  void westTowns?.build();
  const kalat = world.kalat ? ruinsPlan(world.kalat) : [];
  const kalatRuins = kalat.length ? new Ruins(atmo, r.scene, kalat, ready, ground) : null;
  for (const { piece, place } of kalat) if (piece !== 'keep') buildings.lootPoints.push(...ruinLoot(piece, place, ground));
  // (the pass's caves, carved where the world was made (World.caves), dressed with the coast kit's rock; their places
  // for things after Kalat's, as the server lays them)
  const caves = new PassCaves(r.scene, atmo, passPlan, ground);
  // (the mouths opened in the ground once the caves are built and solid: opened first, a body at a mouth, or one come
  // back to a cave, had no floor until the rock models had loaded)
  await caves.build({ carved: world.caves, heightTex: terrain.heightTex });
  const valley = new Valley(r.scene, atmo, ground, world.hillCaves, world.water, ready);
  valley.rocks.camera = valley.stones.camera = r.camera;
  const camps = new Camps(r.scene, atmo, ground, ready);
  zonaOnly.push(valley.group, valley.rocks.group, valley.stones.group, camps.group);
  const place = bunkerPlace(world);
  terrain.openWells(world.basements ?? [], [...caveMouths(passPlan), ...STATION_MOUTHS, ...MINE_MOUTHS, ...RUDNIK_MOUTHS, ...MINE_MOUTH, ...(place ? [boltMouth(place)] : [])]);
  const opened = physics.holes;
  physics.holes = (x, z) => !!opened?.(x, z) || onMineLine(x, z);
  // (and its walls' rock got ready as the outcrops' is: each of its lists empty until the eye comes near, none was in
  // the drawing of the world at the start, and the driver did its first work on each as somebody walked into the pass,
  // the card held in Present for 80 to 650 ms at a time; 2026-10-19, traced)
  void caves.dressed.then(() => caves.field && ready(caves.field.group));
  if (caves.field) caves.field.camera = r.camera;
  buildings.lootPoints.push(...caveLootPoints());
  // (and the towns' parts': src/sim/town-parts.ts)
  buildings.lootPoints.push(...buildings.laterLoot);
  // (and the keep's in Kalat's middle, built since, after every other one so that nothing is renumbered: as the server lays them)
  for (const { piece, place } of kalat) if (piece === 'keep') buildings.lootPoints.push(...ruinLoot(piece, place, ground));
  // (the sea's, the lakes' and the river's water and the swamp's mist got ready as they are made: hidden at the start
  // (the mist by day) they were a shader made in the frame they were first shown. Only these few: everything the west
  // made, got ready at once, held the loot's own getting ready past its six seconds, and each new thing of loot was
  // half a second in the frame it was first drawn.)
  const beforeWater = new Set(r.scene.children);
  const sea = new Ocean(r.scene, atmo, {
    seaLevel: SEA_LEVEL, x0: WORLD_X0 - 300, x1: -3560, z0: WORLD_Z0 - 900, z1: WORLD_Z1 + 900, beyond: { west: 16000, north: 5000, south: 5000 },
    depthAt: depthBeyond(world.surface),
  });
  const waters = world.water ? new Waterways(r.scene, atmo, world.water, ground, { seaLevel: SEA_LEVEL }) : null;
  void r.ready(r.scene.children.filter((o) => !beforeWater.has(o)));
  // (the road, the works and the wells, each in a group of its own: the Zone's, but for any well by the fort. What
  // they put in later, as the crest's wreck when its model has come, goes into it as well.)
  const part = (name: string) => {
    const g = new THREE.Group();
    g.name = name;
    r.scene.add(g);
    return g;
  };
  // (the mining town's benches, stairs and iron: src/world/rudnik/)
  const rudnikPart = part('rudnik'), rudnik = new RudnikWorks(world, terrain, atmo, rudnikPart);
  zonaOnly.push(rudnikPart);
  const road = part('road'), works = part('works'), wellsGroup = part('wells'), wells = wellSpots(world);
  buildRoad(world, atmo, road, (o) => r.ready(o));
  buildWorks(world, atmo, works, buildings);
  buildKamenka(world, atmo, works, buildings);
  buildPublicRooms(world, atmo, works, buildings);
  buildCity(world, atmo, works, buildings);
  buildWells(wells, atmo, wellsGroup);
  zonaOnly.push(road, works);
  if (!world.castle || !wells.some((w) => nearArena(world, w.x, w.z))) zonaOnly.push(wellsGroup);
  for (const o of [kalatRuins?.group, caves.group, caves.field?.group, sea.group, waters?.group]) if (o) zonaOnly.push(o);
  // (a stash in a cave stands on the carved rock, whose floor is the plan's give or take most of a metre: measured once
  // the caves are solid and before what stands is drawn. The server keeps the plan's height, which opens it as well.
  // A ray finds only what a step of the world has taken in: one is taken first.)
  physics.step(1 / 30);
  for (const q of world.props) {
    if (q.kind !== 'weapons_case' || !inCave(q.x, q.y + 0.5, q.z)) continue;
    const hit = physics.raycast({ x: q.x, y: q.y + 1.6, z: q.z }, { x: 0, y: -1, z: 0 }, 4);
    if (hit) q.y = hit.point.y;
  }
  stage('forest');
  // (the far trees' pictures, made next, are the first thing lit by the sky)
  atmo.lightUp();
  await terrain.laid;
  // (the canyon country's outcrops, read off its ground: src/world/outcrops.ts; stood here, when the worker that reads them is done)
  const outcrops = new RockField(r.scene, atmo, more?.outcrops ?? outcropPieces(world, passPlan), { name: 'outcrops', near: 40, solid: 50, heightTex: terrain.heightTex, flat: 'grit', tint: CANYON_ROCK_TINT });
  outcrops.camera = r.camera;
  void outcrops.build().then(() => ready(outcrops.group));
  zonaOnly.push(outcrops.group);
  // (what the weather on everything built goes by: how high the ground is, and what it is made of)
  if (terrain.ground) {
    setLand(terrain.heightTex, terrain.ground.top);
    const tall = (kind: string) => assets.trees[kind]?.height ?? 8;
    atmo.farCountry({ heights: world.surface, top: terrain.ground.top, means: terrain.means, trees: Float32Array.from(world.trees.flatMap((t) => [t.x, t.z, tall(t.kind) * t.scale])), houses: Float32Array.from(world.buildings.flatMap((b) => [b.x, b.z])), water: world.water }, terrain.photos);
  }
  await frame();
  const veg = new Vegetation(world, atmo, terrain.heightTex);
  await veg.build(r.renderer, r.scene);
  const grass = new Grass(terrain, atmo, world.surface, world.reeds, swardMap(world, terrain, buildings.fences), world.bankReeds, world.splat);
  grass.build(r.scene);
  // (stones, bushes and sticks over the ground: src/world/strewn.ts)
  const strewn = new Strewn(atmo, terrain, world, more?.strewn);
  const wires = makeWires(world);
  if (wires) r.scene.add(wires);
  void strewn.build(r.scene).then(() => r.ready(strewn.group)).catch((e) => console.error('strewn', e));
  // (the woods as they are drawn from there: which trees are models and which are cards)
  await asked((eye) => veg.update(1, eye));

  stage('game');
  const game = new Game({ r, world, atmo, terrain, veg, grass, buildings, strewn });
  // (the canyon's rock, solid to the animals when the game is played alone, as the server makes it solid to its own)
  game.wild.rocks = [...caves.pieces, ...outcrops.pieces];
  // (each told where the eye is while it is to be seen: in the Arena none of them is, src/game/modes.ts)
  const zona = () => game.modes.mode !== 'arena';
  // (what grows low round the eye, come in by itself behind the start: src/world/undergrowth.ts)
  const under = new Undergrowth(world, terrain, atmo);
  r.scene.add(under.group);
  void under.build((o) => r.ready(o));
  game.beside.push((_dt, eye, camera) => under.update(eye, camera, zona(), game.gfx));
  if (westTowns) game.beside.push((_dt, eye) => zona() && westTowns.update(eye));
  if (kalatRuins) game.beside.push((_dt, eye) => zona() && kalatRuins.update(eye));
  game.beside.push((_dt, eye) => zona() && caves.update(eye));
  game.beside.push((_dt, eye) => zona() && outcrops.update(eye));
  game.beside.push((_dt, eye) => zona() && rudnik.update(eye));
  game.darkBeside.push(rudnik.dark);
  // (and the ground is no wall in the mine's adit, as it is none in the bunker)
  const dug = physics.dugOut;
  physics.dugOut = (x, y, z) => !!dug?.(x, y, z) || inAdit(x, y, z, 0.6);
  game.beside.push((_dt, eye, camera) => zona() && strewn.update(eye, camera));
  game.beside.push((dt, eye) => zona() && (valley.update(dt, eye), camps.update(eye)));
  game.darkBeside.push((x, y, z) => Math.max(caves.dark(x, y, z), valley.dark(x, y, z)));
  // (what touches the water: its rings, splashes, what floats on it. A phone keeps no picture of the world behind it)
  behind.on = !TOUCH;
  const play = new WaterPlay(game, world.water ?? null, ground), fishing = new Fishing(game, world.water, ground);
  game.beside.push((dt, eye) => {
    behind.next();
    if (zona()) {
      play.update(dt, eye);
      fishing.update(dt);
    }
  });
  game.beside.push((dt, eye, camera) => zona() && sea.update(dt, eye, camera));
  if (waters) {
    game.beside.push((dt, eye, camera) => zona() && waters.update(dt, eye, camera));
    const W = world.water!;
    game.player.water = (x, z) => waterAt(W, x, z, ground);
    Jeep.water = game.player.water;
    game.player.onWade = (x, y, z, depth) => play.foot(x, y, z, depth);
  }
  await game.init(stage);
  // (the game the page plays: what of the map is drawn, its edges and its menu; the Arena's fort made whole. Another
  // game, picked at the main menu over this page, is gone to as it is: src/game/modes.ts)
  game.modes.zonaOnly.push(...zonaOnly, game.gas.signGroup, ...atmo.gasDomes);
  if (mode === 'arena') stage('fort');
  await game.modes.enter(mode, brMap);
  doorGo.to = (m) => void game.modes.switchTo(m);
  doorGo.br = (map, search) => void game.modes.switchTo('br', map, search);
  // (the Zone's own way to the other games: the main menu over the page, src/ui/door.ts)
  if (ARCADE)
    document.querySelector('#hud .sm-arena')?.addEventListener('click', (e) => {
      e.preventDefault();
      void import('./ui/door').then((d) => d.doorOver(game.modes.mode));
    });
  // (development builds only, for the tests and the console: in a player's page it is a trap, see src/net/bait.ts)
  if (!BAITED) (window as unknown as Record<string, unknown>).__game = game;
  if (import.meta.env.DEV) (await import('./dev/harness')).installHarness(game);
  // (F8: a flight recorded for the tests to fly again: src/dev/flight-record.ts)
  if (import.meta.env.DEV) (await import('./dev/flight-record')).installFlightRecorder(game);
  // (F9: what is wrong, pinned to what is seen and sent to the dev: anybody's, src/ui/note.ts. At the menu there is nothing to
  // pin, and the form is opened. On the dev page the notes are kept by itself, and it opens their views: src/dev/pins-zona.ts)
  if (import.meta.env.DEV) (await import('./dev/pins-zona')).installPins(game);
  else addEventListener('keydown', (e) => {
    if (e.code !== 'F9' || e.repeat) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (game.started) void import('./ui/note').then((m) => m.openNote(game));
    else void import('./ui/feedback').then((m) => m.openFeedback());
  }, true);
  // (The guns, built under the loading screen before the menu's own extras (the sky, the films): one loading screen.
  // The owner, 2026-11-08: "i want one loading screen"; built behind the menu they were a second wait after Play. Kept
  // short by their files asked for at once (Weapons.load) and the item pictures made ahead (npm run icons), and counted
  // on the bar as they go (Game.readied), so that a start still at work never stands at 100%.)
  game.onReadied = (text) => stage(text);
  // (Two frames now and no more until the guns are built. Those ask for every shader the first picture wants, and the
  // card makes them while the page builds; the hundreds that were drawn behind the loading screen were half of the wait.)
  game.start();
  if (!QUICK) {
    // (a page in a tab behind draws none: it is not waited for)
    for (const from = r.shaders.frames; r.shaders.frames < from + 2 && !document.hidden; ) await frame();
    game.still = true;
    // (and of what is beside their picture, which the menu's eye turns to, and has come to stand since: one of the props' was
    // asked for by the first frame that lacked it, with all the rest made, and was a second or more of the wait by itself)
    if (!TOUCH) await r.compileSoftly([], true, Infinity, true).catch((e) => console.error('shaders asked for early', e));
  }
  // (the rifle, the range and the shaders of all the menu does not see: a phone's menu waits for them; a computer's does not,
  // src/game/game.ts, and they are begun when its first picture is made, below)
  if (TOUCH) game.buildBehind();
  await game.loaded;
  game.onReadied = null;
  game.still = false;
  // (what the first picture shows is all there: its files here, its shaders made. Ten seconds of it at most was too few: the menu came
  // up with no ground under the village, 2026-12-27. A minute is for a card that never says)
  stage('the first picture');
  // (One frame, and then none until what it lacked is made: drawn over and over meanwhile, the village kept the processor from
  // the card's own workers, who were making the shaders it waited for)
  if (!QUICK) {
    const t0 = performance.now(), from = r.shaders.frames, go = () => !document.hidden && performance.now() - t0 < 60_000;
    while ((r.shaders.frames < from + 3 || r.shaders.waiting || !assets.quiet) && go()) {
      await frame();
      const lack = r.shaders.lacking;
      if (!lack.length) continue;
      performance.mark(`shaders lacking: ${lack.length} of ${r.renderer.info.programs?.length} (${lack.slice(0, 3).join(' | ')})`);
      game.still = true;
      // (who this device is, which joining asks for: made here, while the page waits anyway; asked for at the way in it was 0.4 s of it)
      if (!TOUCH) await deviceId().catch(() => '');
      while (r.shaders.lacking.length && go()) await new Promise((next) => setTimeout(next, 60));
      game.still = false;
    }
    // (and when nothing was lacking: made already, this asks for nothing)
    if (!TOUCH) await deviceId().catch(() => '');
  }
  game.buildBehind();
  r.shaders.unhurried = false;
  rush(false);
  // (a page come back to by itself waits to go in from the first, with no Deploy pressed; and until the sign's last shot is
  // through, below, nobody can press it: a second and more of what goes on behind the menu)
  if (!TOUCH) haste(true);
  game.afterBoot();
  // (the Zone's how to play, once, on a browser's first visit; never on this machine's own runs, where every fresh
  // headless browser is a first visit: the owner, "when running locally simply disable the how to play modal")
  if (mode === 'zona' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) game.hud.howTo(false);
  B.done = true;
  const made = (r.renderer.info.programs ?? []) as unknown as { used?: boolean }[];
  performance.mark(`shaders at the menu: ${made.length}, drawn with ${made.filter((p) => p.used).length}`);
  came('menu', (Date.now() - B.t0) / 1000);
  screen.done();
  B.stage = 'up';
  bootDone();
  if (TOUCH) tell('ok');
  // (the last shot through the word, and in through the hole it makes: src/ui/loading-sign.ts)
  await screen.leave();
  if (!TOUCH && !game.wantIn) haste(false);
  loading.classList.add('done');
  setTimeout(() => loading.classList.add('off'), 700);
}

boot().catch((e) => {
  console.error(e);
  const what = String(e?.message ?? e);
  screen.fail(`error: ${what}`);
  // (No 3D for the page at all: the browser switches it off after the graphics have crashed, and a reload gets the
  // same answer until the whole browser is shut and opened again. Told to reload, a player shot while scoped and was
  // left at this, reloading, 2026-10-19: "while scoping someone i shoot then my screen blank".)
  if (/creating webgl context|webgl.*(not supported|unavailable|disabled)/i.test(what)) B.say?.('Your browser has switched off 3D graphics, which it does after the graphics crash. A reload is not enough: close every window of the browser and open it again. If it keeps happening, turn on "Use graphics acceleration when available" in its settings and update your graphics driver.');
  else B.say?.(`The game could not start (${what.slice(0, 120)}). Reload to try again: what has already come down is kept.`);
  tell('failed', what);
});
