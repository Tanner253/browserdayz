// The game's own bodies on the sandbox floor (src/dev/sandbox.ts `&bodies=`): each one stood, crouched or lying,
// holding what it is told and going the way it is told, posed by the game's own Avatar (the motion capture's steps,
// the hands on the gun, the aim), with no world and no server (the owner, 2026-10-25: "why are sessions not using the
// stage as a default for testing? so they dont have ot build the whole world for every animation test"). Every body is
// a cell of the picture; `&frames=` draws them again at successive moments, a block of cells each, for a moving
// picture (progress/anim-tools/sheet-gif.mjs cuts the blocks apart).
//
//   &bodies=free.walk,ak.aim.crouch.walk.L,m9.aim,hatchet.jog.FL,ak.prone.walk,free.turn,bat.b2
//     each body's words, by dots: what is held (free, or an item: ak, m9, hatchet...), b0..b3 (a survivor's body, as
//     the game puts it on: none, the old suit), aim, crouch or prone, idle /
//     walk / jog / sprint / run (the hurried crouch) or a pace (v2.5, m/s), a way (F B L R FL FR BL BR), turn (on the
//     spot), up / down (the aim pitched), noise (the way gone jittered 8 degrees, as another player's is), lag (the way gone following the facing a beat late, as another player's does turning), limp, prod (production's steps: the body's own clips), swing (a blow with what is in the fist, the moments drawn across it),
//     back-ak (that thing slung on the back; twice, two of them crossed), saw / arm / eat / drink / bandage (the hands at that work, as the game's act shows it to everybody)
//     shot (killed as the first moment is drawn, with whatever pace it has: avatar/going-down.ts), legs (its pace and its
//     turns those of the server's survivors, src/sim/legs.ts: sets off as the first moment is drawn, turns a right angle
//     0.8 s on, stands from 1.6 s and turns about on the spot from 2.2 s)
//   &frames=12&fps=15&settle=1.2    moments drawn (after so many seconds of going), how many a second
//   &across=4                       moments to a row of blocks (a picture is drawn no more than 8192 a side)
//   &cols=4&view=q                  bodies across a block; the camera (q, side, front, back, top), framed on each body
//   &mods=rifle_wrap,pu_scope       attachments fitted to every gun held, where they fit; &bare=1 the gun alone, no body

import * as THREE from 'three';
import { Avatar, GEAR, GEAR_SHOWN, GUN_ELBOW, facepiece } from '../game/avatar';
import { POSE, type Gesture } from '../game/avatar/pose';
import { ItemModels } from '../game/loot';
import { inUse } from '../game/in-fist';
import { lookFor } from '../game/look';
import { Weapons } from '../game/weapons';
import { CLOTHES, ITEMS, magFits } from '../sim/items';
import { sortWorn } from '../game/survivors';
import { CRAWL, CROUCH_RUN, HANDS_FREE, AIM_SLOW, STANDS_OVER } from '../game/player';
import { GoingDown } from '../game/avatar/going-down';
import { LEGS, stride, turned } from '../sim/legs';
import { goesOn } from '../sim/run-down';
import type { Atmosphere } from '../world/atmosphere';

interface Stage {
  q: URLSearchParams;
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  sun: THREE.DirectionalLight;
  cw: number;
  ch: number;
  cols: number;
  rows: number;
  say: (i: number, text: string) => void;
}

/** the hands' work a cell can be shown at (src/game/avatar/pose.ts Gesture) */
const ACTS: Gesture[] = ['saw', 'arm', 'eat', 'drink', 'bandage'];

/** the ways, radians to the body's left of ahead */
const WAYS: Record<string, number> = { F: 0, FL: 45, L: 90, BL: 135, B: 180, BR: -135, R: -90, FR: -45 };

export interface BodySpec { words: string; held: string | null; body: number | null; wear: string[] | null; aim: boolean; crouch: boolean; prone: boolean; speed: number; way: number; turn: boolean; pitch: number; limp: boolean; swing: boolean; prod: boolean; noise: boolean; lag: boolean; act: Gesture | null }

/** what a cell's words ask for, at the pace the game would go at (src/game/player.ts: 1.7 walking, 4.0 at a jog, 6.2 flat out, 1.9 crouched) */
export function specOf(words: string): BodySpec {
  const w = words.split('.');
  const has = (k: string) => w.includes(k);
  const held = w.find((k) => ITEMS[k]) ?? null;
  const aim = has('aim'), crouch = has('crouch'), prone = has('prone');
  const way = Object.keys(WAYS).find((k) => has(k));
  const pace = w.find((k) => /^v[\d.]+$/.test(k));
  let speed = 0;
  if (pace) speed = +pace.slice(1);
  else if (has('walk') || has('jog') || has('sprint') || has('run')) {
    speed = prone ? CRAWL : crouch ? (has('run') ? CROUCH_RUN : 1.9) : has('sprint') ? 6.2 : has('jog') ? 4.0 : 1.7;
    if (!has('sprint')) {
      if (!held) speed *= HANDS_FREE;
      if (aim) speed *= AIM_SLOW;
      if (way && Math.abs(WAYS[way]) > 90) speed *= 0.75;
    }
  }
  // (b0..b3: one of the survivors' bodies, as the game puts it on, in what a new life wears; none: the old suit)
  const body = w.find((k) => /^b\d$/.test(k));
  // (wear-parka-smock_pants: what it wears instead of a new life's clothes)
  const wear = w.find((k) => k.startsWith('wear-'))?.slice(5).split('-') ?? null;
  return { words, held, body: body ? +body.slice(1) : null, wear, aim, crouch, prone, speed, way: THREE.MathUtils.degToRad(WAYS[way ?? 'F']), turn: has('turn'), pitch: has('up') ? 0.45 : has('down') ? -0.45 : 0, limp: has('limp'), swing: has('swing'), prod: has('prod'), noise: has('noise'), lag: has('lag'), act: (w.find((k) => ACTS.includes(k as Gesture)) as Gesture | undefined) ?? null };
}

/** a stand-in for the game's sky and sun: what a body and a gun ask of it */
export function atmosphereOf(scene: THREE.Scene, sun: THREE.DirectionalLight): Atmosphere {
  const daylight = { value: 1 };
  const register = (mat: THREE.Material, patch?: (s: THREE.WebGLProgramParametersWithUniforms) => void, key?: string) => {
    if (!patch) return mat;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDaylight = daylight;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDaylight;');
      patch(shader);
    };
    mat.customProgramCacheKey = () => 'sandbox|' + (key ?? '');
    return mat;
  };
  return {
    envMap: scene.environment, sunColor: sun.color, sunIntensity: sun.intensity, sunDir: sun.position.clone().normalize(),
    register, registerObject: (o: THREE.Object3D) => o.traverse((m) => ([] as THREE.Material[]).concat((m as THREE.Mesh).material ?? []).forEach((x) => register(x))),
  } as unknown as Atmosphere;
}

export async function stageBodies(o: Stage) {
  const { q, scene, renderer, sun, cw, ch, cols, say } = o;
  const specs = (q.get('bodies') ?? '').split(',').filter(Boolean).map(specOf);
  const frames = Math.max(1, Math.floor(+(q.get('frames') ?? 1))), fps = +(q.get('fps') ?? 15), settle = +(q.get('settle') ?? 1.2);
  const view = q.get('view') ?? 'q';
  const atmo = atmosphereOf(scene, sun);
  // (&pose=hold.butt.aim.1:0.03,elbow.aimR.x:0.4: any of the pose's figures tried without a change to the code)
  for (const [at, to] of (q.get('pose') ?? '').split(',').filter(Boolean).map((p) => p.split(':'))) {
    const way = at.split('.'), last = way.pop()!;
    const on = way.reduce((x, k) => (k === 'elbow' ? GUN_ELBOW : (x as Record<string, unknown>)[k]) as object, POSE as object) as Record<string, number>;
    if (typeof on?.[last] !== 'number') throw new Error('no such figure of the pose: ' + at);
    on[last] = +to;
  }
  Avatar.ground = () => 0;
  // (the guns as the game makes them for somebody's hands: its own loader, every gun)
  const guns = specs.some((s) => s.held || s.words.includes('back-'));
  const weapons = guns ? new Weapons(new THREE.Scene(), new THREE.PerspectiveCamera(), atmo, {} as never, { slots: {}, held: () => null } as never, {} as never) : null;
  if (weapons) await weapons.needAll();
  const held = (id: string) => {
    // (&mods=rifle_wrap,pu_scope: fitted to every gun held, where it fits)
    // (&mods=all: one of every place it has, and its long magazine where there is one. It has its own magazine in it always, as it is seen in a game)
    const taken = new Set<string>(), all = q.get('mods') === 'all', fits = Object.keys(ITEMS).filter((m) => magFits(m, id));
    const mods = (all ? Object.keys(ITEMS) : (q.get('mods') ?? '').split(',')).filter((m) => {
      const at = ITEMS[m]?.attach;
      if (!at?.fits.includes(id) || taken.has(at.slot) || ITEMS[m].mag) return false;
      return !!taken.add(at.slot);
    });
    const mag = q.get('mags') === 'long' ? fits.sort((a, b) => (ITEMS[a].mag?.capacity ?? 0) - (ITEMS[b].mag?.capacity ?? 0)).at(-1) : ITEMS[id]?.weapon?.mag;
    if (mag && q.get('mags') !== 'none') mods.push(mag);
    const def = ITEMS[id], obj = weapons!.worldModel(id, mods), grips = weapons!.gripsOf(id, mods);
    if (!obj || !grips) return null;
    if (def?.weapon) return { obj, grips, kind: def.weapon.akimbo ? ('pistol' as const) : def.weapon.kind };
    return def?.melee ? { obj, grips, kind: 'melee' as const } : null;
  };
  // (the things hung on a body, made as the game makes them for its figure)
  let models: ItemModels | null = null;
  // (each body on a spot of its own, far enough apart that one is not in another's picture)
  const bodies = await Promise.all(specs.map(async (s, i) => {
    const a = new Avatar();
    await a.load(atmo, 0, false, lookFor('Sable'));
    const { worn, gear } = sortWorn(s.wear ?? (s.body !== null ? CLOTHES.map(([, id]) => id) : []));
    if (s.body !== null) {
      a.wardrobe.setBody(s.body);
      await a.wardrobe.ready();
      a.wardrobe.setWorn(worn);
      await a.wardrobe.dressed();
    }
    // (and what is hung on the body, as the game's figure hangs it: Doll.wear, Avatar.setGear; on the old suit too)
    if (gear.length) {
      const items: { id: string; obj: THREE.Object3D }[] = [];
      for (const id of gear) {
        if (!GEAR_SHOWN.has(id)) continue;
        if (!GEAR[id]) {
          items.push({ id, obj: new THREE.Group() });
          continue;
        }
        const model = (await (models ??= new ItemModels(atmo)).get(id)).group.clone();
        items.push({ id, obj: id === 'gasmask' ? facepiece(model) : model });
      }
      a.setGear(items);
    }
    scene.add(a.root);
    a.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.frustumCulled = false; } });
    // (back-pickaxe: slung on its back, as the game hangs it there; two of them, crossed)
    const back = s.words.split('.').filter((w) => w.startsWith('back-')).map((w): [string, string[]] => [w.slice(5), []]);
    if (back.length && weapons) a.setSlung(weapons.slungOf(back));
    if (s.held) {
      const h = held(s.held);
      if (h) a.setHeld(h.obj, h.grips, h.kind, true);
      // (a thing that is no weapon, held for the hands' work: in the fist while they are at it, as the game shows it)
      else if (s.act && ITEMS[s.held] && !ITEMS[s.held].weapon && !ITEMS[s.held].melee) a.useThing(await inUse(s.held, s.act, (n) => (models ??= new ItemModels(atmo)).get(n)), s.held);
    }
    a.prone = s.prone;
    a.limping = s.limp;
    // (kept up: swim, tread, sleep; fetched the first time any is wanted)
    for (const w of ['swim', 'tread', 'ladder', 'sleep'] as const) if (s.words.split('.').includes(w)) {
      for (let i = 0; i < 60 && a.deeds && !a.deeds.get(w); i++) await new Promise((r) => setTimeout(r, 100));
      a.setStay(w);
    }
    // (prod: production's steps, the body's own clips, the motion capture taken off it)
    if (s.prod) {
      a.gait?.rest();
      a.deeds?.mute();
      a.gait = undefined;
      a.deeds = undefined;
    }
    // (every body from the same moment of its stride, so that two builds drawn side by side step together)
    (a as unknown as { phase: number }).phase = 0;
    if ((a as { gait?: { phase: number } }).gait) (a as unknown as { gait: { phase: number } }).gait.phase = 0;
    // (&bare=1: the body and what it wears not drawn, the thing in its hands alone: an attachment judged where it sits)
    if (q.get('bare') === '1') a.root.traverse((m) => void ((m as THREE.SkinnedMesh).isSkinnedMesh && (m.visible = false)));
    // (&bare=body: the body alone not drawn, &bare=worn what it wears: a fleck through a jacket judged as the jacket's
    // own or the body's, and the body seen as what is worn leaves it)
    const bare = q.get('bare');
    if (bare === 'body' || bare === 'worn') a.root.traverse((m) => void ((m as THREE.SkinnedMesh).isSkinnedMesh && /^survivor_/.test(((m as THREE.Mesh).material as THREE.Material).name) === (bare === 'body') && (m.visible = false)));
    return { a, s, pos: new THREE.Vector3((i % 8) * 12, STANDS_OVER, Math.floor(i / 8) * 12), face: 0, goes: 0, side: 0, down: null as GoingDown | null, legs: null as { v: number; bear: number; spin: number; t: number; yaw0: number } | null };
  }));
  const vel = new THREE.Vector3();
  let shown = false;
  const step = (dt: number) => {
    for (const b of bodies) {
      const { a, s } = b;
      const words = s.words.split('.');
      if (b.down) {
        b.face = b.down.step(dt, b.pos, vel, b.face);
        a.update(dt, b.pos, vel, b.face, false, true, false, 0, true, false);
        continue;
      }
      if (words.includes('legs')) {
        const L = (b.legs ??= { v: 0, bear: b.face + Math.PI, spin: 0, t: 0, yaw0: b.face });
        L.t = shown ? L.t + dt : 0;
        const on = L.t > 0 && L.t < 1.6, to = L.yaw0 + (L.t > 0.8 ? Math.PI / 2 : 0) + (L.t > 2.2 ? Math.PI : 0);
        if (on) stride(L, to + Math.PI, s.speed, Infinity, false, dt);
        else L.v = Math.max(0, L.v - LEGS.down * dt);
        b.face = turned(L, b.face, on ? L.bear - Math.PI : to, on ? 10 : 3.5, dt);
        vel.set(Math.sin(L.bear) * L.v, 0, Math.cos(L.bear) * L.v);
        b.pos.addScaledVector(vel, dt);
        a.update(dt, b.pos, vel, b.face, false, false, false, 0, true, s.aim);
        continue;
      }
      if (s.turn) b.face += dt * 1.6;
      const jit = s.noise ? (Math.random() - 0.5) * THREE.MathUtils.degToRad(16) : 0;
      b.goes += (b.face - b.goes) * (s.lag ? 1 - Math.exp(-2.5 * dt) : 1);
      vel.set(-Math.sin(b.goes + s.way + jit) * s.speed, 0, -Math.cos(b.goes + s.way + jit) * s.speed);
      b.pos.addScaledVector(vel, dt);
      a.update(dt, b.pos, vel, b.face, s.crouch, false, false, s.pitch, true, s.aim);
      // (the most of any clip of a gait's other ways that plays while it goes ahead: a strafe that shows)
      const gw = (a.gait as unknown as { w?: Map<string, number> } | undefined)?.w;
      if (gw && !s.way) for (const [n, k] of gw) if (/(FL|FR|BL|BR|B|L|R)(\.|$)/.test(n)) b.side = Math.max(b.side, k);
    }
  };
  // (gone on a while first, so what is shown is the going and not the start of it, at most a sixtieth at a step)
  const sub = (t: number) => { for (let k = Math.ceil(t * 60); k > 0; k--) step(t / Math.ceil(t * 60)); };
  // (and gone on from outside, so that a probe can follow a whole stride: window.stage.step(seconds))
  Object.assign((window as unknown as { stage: object }).stage, { step: sub, bodies });
  // (the hands' work begun before the going, so it is under way in the first moment drawn)
  for (const b of bodies) if (b.s.act) b.a.act(b.s.act, 30);
  sub(settle);
  shown = true;
  // (killed at the pace it has: the body laid as far on as the server lays it, and the tenth of a second further that it had got to there)
  for (const b of bodies) if (b.s.words.split('.').includes('shot')) {
    const x = -Math.sin(b.face), z = -Math.cos(b.face), on = b.s.speed > 0 ? goesOn(b.s.speed) + b.s.speed * 0.12 : 0;
    b.a.setDeath(1);
    b.down = GoingDown.of(b.pos, b.s.speed, { x: b.pos.x + x * on, y: b.pos.y, z: b.pos.z + z * on, rot: b.face });
    b.a.runsDown = !!b.down;
  }
  // (a blow begun as the first moment is drawn: the moments are across it)
  for (const b of bodies) if (b.s.swing) b.a.swing();
  const camera = new THREE.PerspectiveCamera(30, cw / ch, 0.05, 200);
  // (each moment a block of `per` bodies across: the blocks `across` to a row)
  const across = Math.min(frames, Math.max(1, Math.floor(+(q.get('across') ?? 1)))), per = cols / across, blockRows = Math.ceil(bodies.length / per);
  const cellOf = (f: number, i: number) => (Math.floor(f / across) * blockRows + Math.floor(i / per)) * cols + (f % across) * per + (i % per);
  const at = new THREE.Vector3(), ahead = new THREE.Vector3(), left = new THREE.Vector3();
  sun.shadow.camera.left = sun.shadow.camera.bottom = -60;
  sun.shadow.camera.right = sun.shadow.camera.top = 60;
  sun.shadow.camera.far = 200;
  sun.shadow.camera.updateProjectionMatrix();
  renderer.setScissorTest(true);
  // (how high each head is drawn, over the moments: what is shot at, against the eye the game sees from)
  const heads = bodies.map(() => [Infinity, -Infinity, 0]);
  for (let f = 0; f < frames; f++) {
    if (f) sub(1 / fps);
    bodies.forEach((b, i) => {
      const y = b.a.joints.head?.getWorldPosition(at).y ?? 0, h = heads[i];
      h[0] = Math.min(h[0], y); h[1] = Math.max(h[1], y); h[2] += y / frames;
    });
    for (const [i, b] of bodies.entries()) {
      const cell = cellOf(f, i);
      // framed on the body as it goes: the grid under it shows a foot that slides
      // (&near=height,distance[,left,ahead[,over]]: closer, on a hand or a face; left and ahead move the point looked at, over is how far above it the camera stands, 0 for level; metres)
      const near = q.get('near')?.split(',').map(Number);
      const low = near?.[0] ?? (b.s.prone ? 0.35 : b.s.crouch ? 0.65 : 0.95), d = near?.[1] ?? (b.s.prone ? 4.2 : 4.6);
      ahead.set(-Math.sin(b.face), 0, -Math.cos(b.face));
      left.set(-Math.cos(b.face), 0, Math.sin(b.face));
      const dir = { q: ahead.clone().multiplyScalar(0.8).addScaledVector(left, -0.6), side: left.clone().negate(), left: left.clone(), front: ahead.clone(), back: ahead.clone().negate(), top: ahead.clone().multiplyScalar(0.2) }[view] ?? ahead.clone();
      at.copy(b.pos).setY(low).addScaledVector(left, near?.[2] ?? 0).addScaledVector(ahead, near?.[3] ?? 0);
      // (&on=hand_r: on that bone, wherever it is: a hand on a grip)
      const bone = q.get('on') ? b.a.root.getObjectByName(q.get('on')!) : null;
      if (bone) bone.getWorldPosition(at);
      camera.position.copy(at).addScaledVector(dir.normalize(), d).setY(at.y + (view === 'top' ? 6 : near?.[4] ?? (bone ? 0.1 : 0.35)));
      camera.lookAt(at);
      sun.position.copy(b.pos).add(new THREE.Vector3(6, 9, 4));
      sun.target.position.copy(b.pos);
      sun.target.updateMatrixWorld();
      const vx = (cell % cols) * cw, vy = (o.rows - 1 - Math.floor(cell / cols)) * ch;
      renderer.setViewport(vx, vy, cw, ch);
      renderer.setScissor(vx, vy, cw, ch);
      renderer.render(scene, camera);
      say(cell, frames > 1 ? `${b.s.words} ${(f / fps).toFixed(2)} s` : b.s.words);
    }
  }
  // (and how low its skin comes over the floor (0), and its left toe joint: the soles, or a body that floats over it)
  const v = new THREE.Vector3();
  const sole = bodies.map(({ a }) => {
    let low = Infinity;
    a.root.updateMatrixWorld(true);
    a.root.traverse((m) => {
      const s = m as THREE.SkinnedMesh;
      if (!s.isSkinnedMesh || !s.visible || !s.geometry.attributes.position) return;
      for (let k = 0; k < s.geometry.attributes.position.count; k += 3) low = Math.min(low, s.localToWorld(s.getVertexPosition(k, v)).y);
    });
    // (and the left leg's joints as posed, cm, against the hip: forward, then up)
    const hip = a.root.getObjectByName('thigh_l')?.getWorldPosition(new THREE.Vector3());
    const leg = ['calf_l', 'foot_l', 'ball_l'].map((n) => {
      const p = a.root.getObjectByName(n)?.getWorldPosition(new THREE.Vector3());
      return p && hip ? `${n} ${(-(p.z - hip.z) * 100).toFixed(1)},${((p.y - hip.y) * 100).toFixed(1)} at ${(p.y * 100).toFixed(1)}` : n;
    });
    return [+low.toFixed(3), leg.join(' ')];
  });
  return { bodies: specs.map((s, i) => ({ words: s.words, speed: +s.speed.toFixed(2), side: +bodies[i].side.toFixed(3), head: heads[i].map((v) => +v.toFixed(3)), sole: sole[i] })), frames, fps, across, block: [per * cw, blockRows * ch] };
}
