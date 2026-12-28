// The guns' and the bodies' own page (tools/gunbench.html): what is in the hands and who is met, drawn by the game's own
// renderer, light, hands and effects, on thirty metres of sand with a wall, a roof and a patch of grass. No map, no
// server, no HUD: it is up in seconds where the game takes a minute and a half, and it steps the game's own time by
// exact amounts, so a change is judged on the same picture as before it (progress/up/guns-tools/bench.js lays the
// sheets out). Not in the built site.
//
//   B.place('sun' | 'shade' | 'roof' | 'wall' | 'grass')   where one stands and what one looks at
//   await B.hold('ak', { mag, loaded, mods })               the gun up in the hands (null: bare hands)
//   B.step(n)                                               n sixtieths of the game's time, nothing drawn
//   B.draw()                                                the game's own picture of this moment
//   B.key('Mouse0', true)                                   a button held, or let go
//   await B.people([...]), await B.infected([...])          bodies stood in a row, facing the eye

import { sayLamps } from '../core/lamplight';
import * as THREE from 'three';
import { Renderer } from '../core/renderer';
import { assets } from '../core/assets';
import { Strips } from '../core/strips';
import { Input } from '../core/input';
import { physics } from '../core/physics';
import { Atmosphere } from '../world/atmosphere';
import type { Terrain } from '../world/terrain';
import { Player } from '../game/player';
import { Effects } from '../game/effects';
import { Weapons } from '../game/weapons';
import { Avatar, type Gesture } from '../game/avatar';
import { inUse } from '../game/in-fist';
import { lookFor } from '../game/look';
import { sortWorn } from '../game/survivors';
import { ItemModels } from '../game/loot';
import { Lamps } from '../game/lamps';
import { MODES, stagePoser } from '../game/animals';
import { registerCoat } from '../game/animal-look';
import { GEAR, GEAR_SHOWN } from '../game/avatar/gear';
import { bodyOf, drawFar, type InfectedKind } from '../game/infected-kinds';
import { infectedMoves } from '../game/infected-moves';
import { infectedLook, sizeOf } from '../game/infected-look';
import { PlayerInventory } from '../sim/inventory';
import { ITEMS, makeItem } from '../sim/items';
import { closeOn, type Wish } from './fp-close';
import type { HoldSide } from '../game/fp-hold';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('game') as HTMLCanvasElement;
const r = new Renderer(canvas, { msaa: +(Q.get('msaa') ?? 4), ao: Q.get('ao') !== '0' });
r.renderer.debug.checkShaderErrors = true;
// (single pictures are taken here, not frames after one another: each waits for its shaders, as three itself does. Left out of
// the picture until they are made (src/core/shaders.ts), a gun and whoever held it were missing from half a sheet.)
delete (r.renderer as unknown as { mayDraw?: unknown }).mayDraw;
assets.maxAnisotropy = 8;
assets.strips = new Strips(r.renderer);
await Promise.all([physics.init(), assets.init()]);
const atmo = new Atmosphere(r.renderer, r.scene, r.camera);
atmo.gases = [];
await atmo.init();

// ---- the ground: sand, a strip of grass's own ground to the left, a plastered wall, a roof on posts behind
const paint = (id: string, by: number, color = 0xffffff) => {
  const t = assets.pbr(id);
  for (const k of [t.map, t.normalMap, t.armMap]) if (k) (k.wrapS = k.wrapT = THREE.RepeatWrapping), k.repeat.set(by, by);
  return atmo.register(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, roughness: 1, color }), undefined, 'bench');
};
const slab = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, surface: string) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  r.scene.add(m);
  physics.addStatic(physics.R.ColliderDesc.cuboid(w / 2, h / 2, d / 2), surface as never, { x, y, z });
  return m;
};
slab(120, 1, 120, 0, -0.5, 0, paint('sand_01', 40), 'dirt');
slab(14, 0.04, 14, -14, 0.01, -8, paint('grass_ground', 6), 'grass');
slab(6, 3, 0.3, 10, 1.5, -6, paint('damaged_plaster', 2), 'plaster');
slab(0.3, 3, 6, 13, 1.5, -3, paint('damaged_plaster', 2), 'plaster');
const planks = paint('weathered_planks', 2);
slab(8, 0.2, 8, 0, 3, 20, planks, 'wood');
slab(8, 3, 0.2, 0, 1.5, 24, planks, 'wood');
slab(0.2, 3, 8, 4, 1.5, 20, planks, 'wood');

const input = new Input(canvas);
input.locked = true;
const player = new Player({ surfaceAt: () => 'dirt' } as unknown as Terrain);
player.spawn(0, 0.05, 0, 0);
Avatar.ground = () => 0;
const inv = new PlayerInventory();
const fx = new Effects(r.scene, atmo);
(fx as unknown as { groundKind: (x: number, z: number) => string }).groundKind = (x, z) => (x < -7 && x > -21 && z > -15 && z < -1 ? 'grass' : 'sand');
const weapons = new Weapons(r.vmScene, r.vmCamera, atmo, player, inv, fx);
weapons.mainCam = r.camera;
weapons.itemModels = new ItemModels(atmo);
await weapons.needAll();
weapons.dressLight();
weapons.setLook(lookFor('Sable'));
/** the world's own hour (0 night .. 1 day; low: how near the ground the sun is said to be) */
let bodies: Avatar[] = [], manual = false;
const sixtieth = 1 / 60;
const lamps = new Lamps(r.scene);
r.scene.onBeforeRender = (_r, _s, cam) => sayLamps(cam.position);
let torch: [THREE.Vector3, THREE.Vector3] | null = null;
const step = (n = 1, dt = sixtieth, each?: (k: number) => void) => {
  for (let k = 0; k < n; k++) {
    each?.(k);
    player.look(input);
    physics.step(dt, (h) => {
      player.step(h, input);
      input.consumeFixed();
    });
    physics.world.propagateModifiedBodyPositionsToColliders();
    // (the body sets this in the game, a foot down at every half turn: there is none here)
    const pace = Math.hypot(player.vel.x, player.vel.z);
    if (pace > 0.3) player.stride += dt * Math.PI * (1.1 + 0.36 * pace);
    player.updateCamera(r.camera, dt, 1);
    const fov = weapons.scoped ? weapons.scopeFov(62) : weapons.aiming ? 62 * 0.8 : 62;
    r.camera.fov += (fov - r.camera.fov) * (1 - Math.exp(-12 * dt));
    r.camera.updateProjectionMatrix();
    r.camera.updateMatrixWorld();
    weapons.update(dt, input, r.camera, true);
    fx.eye.copy(r.camera.position);
    fx.update(dt);
    input.endFrame();
  }
};
const draw = () => {
  if (torch) lamps.beam(torch[0], torch[1], 1.5, 0.85, 0);
  lamps.update(r.camera, sixtieth);
  atmo.update();
  r.vmScene.visible = !(bodies.length || beasts.length) || manual;
  r.render(sixtieth);
};
const beasts: THREE.Object3D[] = [];
const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));

const SPOT: Record<string, [number, number, number, number]> = { sun: [0, 0, 0.35, -0.06], shade: [10, -8.6, 0.2, -0.05], roof: [0, 20.5, 2.6, -0.04], wall: [9.6, -2.6, 0, -0.02], grass: [-12, -4, 0, -0.45], sand: [0, 0, 0.3, -0.45], away: [0, 0, 0.35 + Math.PI, -0.06] };
const B = {
  THREE, r, atmo, weapons, player, inv, fx, input, assets, step, draw, wait, physics,
  get bodies() { return bodies; },
  key: (k: string, on: boolean) => input.simulate(k, on),
  hour(light: number, low = 0) { atmo.setHour(light, low); atmo.update(); },
  place(name: string) {
    const [x, z, yaw, pitch] = SPOT[name] ?? SPOT.sun;
    player.spawn(x, 0.05, z, yaw);
    player.pitch = pitch;
    step(90);
  },
  async hold(id: string | null, o: { mag?: string; loaded?: number; mods?: string[] } = {}) {
    for (const k of ['Mouse0', 'Mouse2', 'KeyW', 'ShiftLeft', 'KeyR']) input.simulate(k, false);
    step(120);
    inv.clear();
    let it = null;
    if (id) {
      it = makeItem(id);
      Object.assign(it, { loaded: o.loaded ?? 5 }, o.mag ? { mag: o.mag } : {}, o.mods ? { mods: o.mods } : {});
      inv.hold(it);
      if (o.mag) {
        const m = makeItem(o.mag);
        m.rounds = (o.loaded ?? 6) - 1;
        inv.add(m);
      }
    }
    player.vitals.stamina = 100;
    weapons.take(it);
    step(150);
    return it;
  },
  clear() {
    for (const b of bodies) b.dispose();
    bodies = [];
    for (const b of beasts.splice(0)) b.removeFromParent();
  },
  /** survivors in a row 5 m in front of the origin, facing +z: [clothes and gear], the gun each holds, and which body */
  async people(list: { wear: string[]; gun?: string; body?: number; crouch?: boolean; aim?: boolean; walk?: number; yaw?: number }[], gap = 1.2, z = -5) {
    B.clear();
    const models = new ItemModels(atmo);
    for (const [i, s] of list.entries()) {
      const a = new Avatar() as Avatar & { pose: (yaw?: number, walk?: number, n?: number) => void };
      await a.load(atmo, 0, false, lookFor('bandit ' + i));
      a.wardrobe.setBody(s.body ?? i);
      await a.wardrobe.ready();
      const { worn, gear } = sortWorn(s.wear);
      a.wardrobe.setWorn(worn);
      await a.wardrobe.dressed();
      const items: { id: string; obj: THREE.Object3D }[] = [];
      for (const id of gear) if (GEAR_SHOWN.has(id) && GEAR[id]) items.push({ id, obj: (await models.get(id)).group.clone() });
      a.setGear(items);
      r.scene.add(a.root);
      if (s.gun) {
        const obj = weapons.worldModel(s.gun, []), grips = weapons.gripsOf(s.gun, []);
        if (obj && grips) a.setHeld(obj, grips, ITEMS[s.gun].weapon!.kind, true);
      }
      const at = new THREE.Vector3((i - (list.length - 1) / 2) * gap, 0, z), still = new THREE.Vector3();
      a.pose = (yaw = s.yaw ?? 0, walk = s.walk ?? 0, n = 90) => {
        still.set(Math.sin(yaw) * walk, 0, Math.cos(yaw) * walk);
        for (let k = 0; k < n; k++) a.update(sixtieth, at, still, Math.PI + yaw, !!s.crouch, false, false, 0, true, !!s.aim);
      };
      a.pose();
      bodies.push(a);
    }
  },
  async infected(list: [InfectedKind, number][], gap = 1.2, z = -5, far = false) {
    B.clear();
    for (const [i, [kind, n]] of list.entries()) {
      const a = new Avatar();
      a.zombieMoves = await infectedMoves(kind, n);
      a.zombieLook = infectedLook(kind, n);
      await a.load(atmo, 0, false, lookFor(''), `zombie_${bodyOf(kind, n).body}`);
      a.sick = { roused: 0, claw: -1, seed: (n * 7.31) % 20 };
      // (one body of the two in the file, as the game draws them: both at once looked like torn cloth)
      drawFar(a.root, !far), drawFar(a.root, far);
      const [across, up] = sizeOf(kind, n);
      a.root.scale.set(across, up, across);
      r.scene.add(a.root);
      const at = new THREE.Vector3((i - (list.length - 1) / 2) * gap, 0, z), still = new THREE.Vector3();
      a.root.position.copy(at);
      for (let k = 0; k < 60; k++) a.update(sixtieth, at, still, Math.PI, false, false, false, 0, true, false);
      bodies.push(a);
    }
  },
  /** a flashlight from there, to there (none: put out) */
  torch(from?: [number, number, number], to?: [number, number, number]) {
    torch = from && to ? [new THREE.Vector3(...from), new THREE.Vector3(...to).sub(new THREE.Vector3(...from))] : null;
  },
  /** animals in a row, each [kind, what it does, seconds into it, which way it faces] */
  async animals(list: [string, string, number, number][], gap = 2.6, z = -5) {
    B.clear();
    for (const [i, [kind, mode, at, yaw]] of list.entries()) {
      const p = await stagePoser(kind);
      if (!p) continue;
      p.pose(MODES[mode] ?? 0, at);
      p.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) (m.castShadow = m.receiveShadow = true), (m.frustumCulled = false), registerCoat(atmo, m.material as THREE.Material);
      });
      p.root.position.set((i - (list.length - 1) / 2) * gap, 0, z);
      p.root.rotation.y = yaw;
      r.scene.add(p.root);
      beasts.push(p.root);
    }
  },
  /** where an animal's head is */
  headOf(i: number): [number, number, number] | null {
    let at: THREE.Object3D | null = null;
    beasts[i]?.updateMatrixWorld(true);
    beasts[i]?.traverse((o) => void (!at && /head/i.test(o.name) && (o as THREE.Bone).isBone && (at = o)));
    return at ? (new THREE.Vector3().setFromMatrixPosition((at as THREE.Object3D).matrixWorld).toArray() as [number, number, number]) : null;
  },
  /** a gun or a thing to hit with given to the `i`th body, or taken from it, as the game gives it (Game.makeHeld) */
  /** a hand of ours closed on the gun that is held (./fp-close.ts): put on it at once, and its figures for FP_HOLDS given back */
  close(side: HoldSide, wish: Wish, without: string[] = []) {
    const m = (weapons as unknown as { current: { rig?: import('../game/rig').WeaponRig; pieces?: Map<string, THREE.Object3D>; shown?: [THREE.Object3D, string][] } }).current;
    const ours = m?.rig?.ours, on = m?.pieces?.get(wish.on ?? 'base') ?? m?.rig?.filed(wish.on ?? 'base'), plan = ours?.planOf(side);
    if (!m.rig || !ours || !on || !plan) return null;
    m.rig.rest();
    m.rig.root.updateWorldMatrix(true, true);
    const h = closeOn(plan, m.pieces?.size ? [...m.pieces].filter(([k]) => !without.includes(k)).map(([, o]) => o).concat((m.shown ?? []).filter(([o]) => o.visible).map(([o]) => o)) : [m.rig.root], on, wish);
    ours.hold(side, on, h);
    return h;
  },
  arm(i: number, id: string, mods: string[] = []) {
    const obj = id ? weapons.worldModel(id, mods) : null, grips = id ? weapons.gripsOf(id, mods) : null, w = ITEMS[id]?.weapon;
    bodies[i]?.setHeld(obj, grips, !id ? 'rifle' : w ? (w.akimbo ? 'pistol' : w.kind) : 'melee');
  },
  /** its hands put to something, with what they use in them, as everybody else is shown it (Game.act, Game.showUsed) */
  async use(i: number, act: Gesture | null, dur = 1, id = '') {
    const b = bodies[i];
    if (!b) return;
    b.act(act, dur);
    if (act !== 'eat' && act !== 'drink' && act !== 'bandage' && act !== 'open') return;
    b.useThing(id && ITEMS[id] ? await inUse(id, act === 'open' ? 'work' : act, (n) => weapons.itemModels!.get(n)) : null, id);
  },
  /** what it has on its back */
  sling(i: number, list: [string, string[]][]) {
    bodies[i]?.setSlung(weapons.slungOf(list));
  },
  /** everybody stood turned `yaw`, walking at `walk` m/s on the spot, `n` sixtieths on */
  pose(yaw: number, walk = 0, n = 60) {
    for (const b of bodies) (b as unknown as { pose?: (y: number, w: number, n: number) => void }).pose?.(yaw, walk, n);
  },
  /** the eye put anywhere, the hands put away */
  eye(from: [number, number, number], to: [number, number, number], fov = 40) {
    const c = r.camera;
    c.position.set(...from);
    c.up.set(0, 1, 0);
    c.lookAt(...to);
    c.fov = fov;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  },
  hands(on: boolean) { manual = on; },
};
export type Bench = typeof B;
B.place('sun');
draw();
await assets.idle();
draw();
Object.assign(window, { B, T: B, __game: B });
