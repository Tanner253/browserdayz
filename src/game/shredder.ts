// The recycler as it is seen and heard (2026-12-27; the owner: "our trader outpost and recyclers need to be higher quality
// as well or redone ... make the game look as good and realistic as possible"): a scrap shredder on a skid, its diesel at
// one end and its chute and control box at the other. Set level with the ground it is on, its oil soaked into the soil
// round it. Running: two toothed shafts turn against each other in the hopper's throat and drag a thing down between
// them, the whole of it shakes, the lamp on the control box goes round, the stack smokes, and at each bite there are
// sparks, dust and bits down the chute. What it takes in and gives out is src/sim/craft/recyclers.ts; which machines
// there are, their stores and who runs them, src/game/craft-recyclers.ts. Every place below is in the machine's own
// metres, read off its model (scripts/shredder.mjs): x to its front, y up, the foot at 0.

import * as THREE from 'three';
import { assets } from '../core/assets';
import { audio } from '../core/audio';
import { LampLight } from '../core/lamplight';
import { physics } from '../core/physics';
import { FACE_TURN } from '../sim/camp';
import type { Effects } from './effects';

export const SHREDDER = { model: 'scrap_shredder', shaft: 'scrap_shredder_shaft' };

/** the two shafts: how far each lies either side of `mid`, their height, where along the machine's width; and how far each is moved along itself, so that the teeth of one go between the other's (half their pitch) */
const SHAFT = { mid: -0.0034, apart: 0.1309, y: 0.7627, z: 0.079, half: 0.0212, axis: 0.1661 };
const LAMP = new THREE.Vector3(0.839, 1.12, -0.541), STACK = new THREE.Vector3(-0.72, 1.09, 0.41);
/** the hopper's throat, over the shafts; the chute's head, and the way down it */
const THROAT = new THREE.Vector3(0, 1.0, 0.08), CHUTE = new THREE.Vector3(0.31, 0.58, 0.19), DOWN = new THREE.Vector3(0.81, -0.585, 0);
/** what stops a body and a round: the hopper on its block, the engine, the chute's tray, the control box (middle and half size) */
const SOLID: [THREE.Vector3Tuple, THREE.Vector3Tuple][] = [
  [[0, 0.672, 0.1], [0.51, 0.672, 0.5]],
  [[-0.76, 0.5, 0.1], [0.25, 0.5, 0.56]],
  [[0.78, 0.2, 0.16], [0.27, 0.2, 0.44]],
  [[0.86, 0.56, -0.56], [0.13, 0.56, 0.14]],
];
/** drawn from near by, with its shafts and what it does, within `near` m; its far copy past that; heard and seen to work within `alive` */
const NEAR = 16, ALIVE = 45;
/** what is seen going down between the shafts: real things that do, small enough for the throat */
const FED: [string, number][] = [['sheet_metal', 0.4], ['metal_pipe', 1.15], ['hardware', 1.6]];

const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const AMBER = new THREE.Color(0xff8a1c), rand = () => Math.random() - 0.5;

export interface ShredderHost {
  scene: THREE.Scene;
  effects: Effects | null;
  /** the ground's height */
  ground: (x: number, z: number) => number;
  /** makes a material lit as the world is (the atmosphere's) */
  register: (m: THREE.Material) => void;
}

export class Shredder {
  readonly root = new THREE.Group();
  /** what shakes: all of it but the ground it is on */
  private body = new THREE.Group();
  private near: THREE.Object3D | null = null;
  private far: THREE.Object3D | null = null;
  private shafts: THREE.Object3D[] = [];
  private beacon: THREE.MeshStandardMaterial | null = null;
  private fed: THREE.Object3D[] = [];
  private stain: THREE.Mesh | null = null;
  private asked = false;
  /** 0 standing still to 1 at its speed; how hard the last bite still shakes it; the clock, and when it bites and smokes next */
  private go = 0;
  private jolt = 0;
  private t = Math.random() * 60;
  private bite = 0.8;
  private puff = 0;
  private falls: number[] = [];
  /** which of the things fed to it is going down (-1: none), and how far */
  private eats = -1;
  private sunk = 0;

  constructor(private h: ShredderHost, private at: { x: number; y: number; z: number; rot: number }) {
    // (on the slope as so heavy a thing lies, its skid flat on the ground: laid level it stood a hand clear at one end or
    // was in the ground to its tray at the other. As high as the middle of what is under it.)
    const turn = at.rot + FACE_TURN, c = Math.cos(turn), s = Math.sin(turn), g = (u: number, v: number) => h.ground(at.x + u * c + v * s, at.z - u * s + v * c);
    const f = [g(0.95, 0.6), g(0.95, -0.6), g(-0.95, 0.6), g(-0.95, -0.6)];
    _x.set(c, (f[0] + f[1] - f[2] - f[3]) / 3.8, -s).normalize();
    _z.set(s, (f[0] - f[1] + f[2] - f[3]) / 2.4, c).normalize();
    _y.crossVectors(_z, _x).normalize();
    _z.crossVectors(_x, _y);
    this.root.position.set(at.x, (f[0] + f[1] + f[2] + f[3]) / 4 - 0.025, at.z);
    this.root.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    this.root.add(this.body);
    this.root.updateMatrixWorld(true);
    for (const [mid, half] of SOLID) physics.addStaticQuat(physics.R.ColliderDesc.cuboid(...half), 'metal', this.root.localToWorld(_p.set(...mid)), this.root.quaternion);
  }

  private async load() {
    this.asked = true;
    // (each paint lit as the world is, and by its lamps, its own beacon among them: a model as it comes knows neither)
    const shown = (o: THREE.Object3D) => (o.traverse((m) => void ((m as THREE.Mesh).isMesh && ((m.castShadow = m.receiveShadow = true), this.h.register((m as THREE.Mesh).material as THREE.Material)))), o);
    const [near, far, shaft] = await Promise.all([assets.model(SHREDDER.model), assets.model(SHREDDER.model, 1), assets.model(SHREDDER.shaft)]);
    this.far = shown(far.clone());
    this.near = shown(near.clone());
    this.near.traverse((o) => {
      const m = o as THREE.Mesh;
      // (every machine's lamp has the one material: whichever is running by says how bright it is, see lampOf)
      if (m.isMesh && (m.material as THREE.Material).name === 'beacon') this.beacon = m.material as THREE.MeshStandardMaterial;
    });
    for (const k of [1, -1]) {
      const pivot = new THREE.Group(), one = shown(shaft.clone());
      one.position.y -= SHAFT.axis;
      pivot.add(one);
      pivot.position.set(SHAFT.mid + k * SHAFT.apart, SHAFT.y, SHAFT.z + (k * SHAFT.half) / 2);
      this.near.add(pivot);
      this.shafts.push(pivot);
    }
    this.near.visible = this.far.visible = false;
    this.body.add(this.near, this.far);
    for (const [id, size] of FED) {
      const m = await assets.model(id).catch(() => null);
      if (!m) continue;
      const o = shown(m.clone());
      o.scale.multiplyScalar(size);
      o.visible = false;
      this.near.add(o);
      this.fed.push(o);
    }
  }

  /** in the world or out of it (the far end of what is drawn) */
  show(on: boolean) {
    if (on === !!this.root.parent) return;
    if (!on) return void (this.root.removeFromParent(), this.stain?.removeFromParent());
    if (!this.asked) void this.load();
    this.stain ??= stainAt(this.h, this.at);
    this.h.scene.add(this.root, this.stain);
  }

  /** each frame while it is in the world. `run`: whether it is switched on; `eye`: where it is seen from */
  update(dt: number, run: boolean, eye: THREE.Vector3) {
    if (!this.near || !this.far) return;
    const off = this.root.position.distanceTo(eye), close = off < NEAR;
    this.near.visible = close;
    this.far.visible = !close;
    // (two seconds to come up to its speed, three to run down: a flywheel's)
    this.go += ((run ? 1 : 0) - this.go) * (1 - Math.exp(-dt * (run ? 1.7 : 1.1)));
    if (this.go < 0.004 && !run) this.go = 0;
    lampOf(this, this.go > 0.3 && off < 60 ? Math.max(0, Math.sin(this.t * 7.5)) ** 3 * this.go : 0, this.root, this.beacon);
    if (!this.go || off > ALIVE) return;
    this.t += dt;
    this.jolt *= Math.exp(-dt * 7);
    // (a bite holds the shafts back for a moment, and the engine's beat goes through all of it)
    const beat = this.t * 66, by = (0.0011 + this.jolt * 0.004) * this.go;
    this.body.position.set(Math.sin(beat * 0.5) * by * 0.7, Math.sin(beat) * by, Math.cos(beat * 0.5) * by * 0.5);
    this.body.rotation.z = Math.sin(beat + 1) * by * 0.7;
    const turn = this.go * (1 - this.jolt * 0.75) * 1.7 * dt;
    this.shafts.forEach((s, i) => (s.rotation.z += i ? -turn : turn));
    if (close) this.feed(dt, run);
    this.smoke(dt, run);
    if (this.go > 0.6 && (this.bite -= dt) <= 0) {
      this.bite = 0.55 + Math.random() * 1.5;
      this.chew(0.45 + Math.random() * 0.55, off);
    }
    // (what was bitten off comes out a third of a second later)
    for (let i = this.falls.length - 1; i >= 0; i--) if ((this.falls[i] -= dt) <= 0) {
      this.falls.splice(i, 1);
      if (off < 22) this.bits();
    }
  }

  /** a thing going down between the shafts, standing on its edge, tossed at each bite */
  private feed(dt: number, run: boolean) {
    if (this.eats < 0) {
      if (!run || !this.fed.length) return;
      this.eats = Math.floor(Math.random() * this.fed.length);
      this.sunk = 0;
      const o = this.fed[this.eats];
      o.rotation.set(Math.PI / 2 + rand() * 0.5, Math.random() * 6, rand() * 0.9, 'YXZ');
      o.position.set(rand() * 0.12, 1.25, SHAFT.z + rand() * 0.25);
      o.visible = true;
    }
    const o = this.fed[this.eats];
    // (it drops to the teeth, then goes as they take it)
    this.sunk += dt * (o.position.y > 1.02 ? 1.4 : (0.05 + this.jolt * 0.35) * Math.max(0.25, this.go));
    o.position.y = 1.25 - this.sunk;
    o.position.x *= 1 - dt * 0.8;
    o.rotation.z += rand() * this.jolt * dt * 9;
    if (o.position.y < 0.5) {
      o.visible = false;
      this.eats = -1;
    }
  }

  private smoke(dt: number, run: boolean) {
    const fx = this.h.effects;
    if (!fx || (this.puff -= dt) > 0) return;
    this.puff = 0.045 + Math.random() * 0.04;
    // (black as it is started and at every bite, a thin haze otherwise)
    const hard = Math.max(run ? 1 - this.go : 0, this.jolt * 0.8), k = 0.16 - hard * 0.1;
    fx.spawn({ p: this.root.localToWorld(_p.copy(STACK)).clone(), v: new THREE.Vector3(rand() * 0.25, 1.1 + Math.random() * 0.7 + hard, rand() * 0.25), max: 1 + Math.random() * 0.9, size: 0.06, grow: 0.62 + hard * 0.4, color: new THREE.Color(k, k * 0.98, k * 0.95), alpha: (0.2 + hard * 0.34) * this.go, gravity: -0.25, drag: 1.1, soft: 0.05, wind: 0.8 });
  }

  /** the teeth close on something: `hard` 0 to 1 */
  private chew(hard: number, off: number) {
    this.jolt = Math.max(this.jolt, hard);
    this.falls.push(0.3 + Math.random() * 0.2);
    audio.shred(this.root.localToWorld(_p.copy(THROAT)), hard, off);
    const fx = this.h.effects;
    if (!fx || off > 30) return;
    const mouth = () => this.root.localToWorld(_p.copy(THROAT).add(_v.set(rand() * 0.3, rand() * 0.06, rand() * 0.45))).clone();
    if (Math.random() < 0.65) for (let i = 0, n = 2 + Math.round(hard * 7); i < n; i++) fx.spawn({ p: mouth(), v: new THREE.Vector3(rand() * 2.6, 1.2 + Math.random() * 2.2 * hard, rand() * 2.6), max: 0.2 + Math.random() * 0.4, size: 0.007 + Math.random() * 0.005, grow: 0, color: new THREE.Color(3.4, 1.7, 0.5), alpha: 1, gravity: 9.8, drag: 0.4, additive: true, shutter: 0.02 });
    for (let i = 0; i < 2; i++) fx.spawn({ p: mouth(), v: new THREE.Vector3(rand() * 0.4, 0.35 + Math.random() * 0.3, rand() * 0.4), max: 0.9 + Math.random() * 0.8, size: 0.07, grow: 0.4, color: new THREE.Color(0.3, 0.23, 0.17), alpha: 0.11 + hard * 0.1, gravity: 0.05, drag: 1.6, soft: 0.06, drawn: 'dust', wind: 0.5 });
  }

  /** what is left of it, down the chute and over the lip of the tray */
  private bits() {
    const fx = this.h.effects;
    if (!fx) return;
    _x.copy(DOWN).applyQuaternion(this.root.quaternion);
    for (let i = 0, n = 5 + Math.floor(Math.random() * 6); i < n; i++) {
      const k = Math.random(), tone = 0.1 + Math.random() * 0.22;
      fx.spawn({ p: this.root.localToWorld(_p.copy(CHUTE).add(_v.set(k * 0.12, 0.02 - k * 0.085, rand() * 0.55))).clone(), v: _x.clone().multiplyScalar(0.8 + Math.random() * 0.5), max: 0.34 + Math.random() * 0.14, size: 0.012 + Math.random() * 0.018, grow: 0, color: k < 0.5 ? new THREE.Color(tone, tone * 0.98, tone * 0.95) : new THREE.Color(tone * 1.1, tone * 0.62, tone * 0.36), alpha: 1, gravity: 0.6, drag: 0, drawn: 'chip' });
    }
  }
}

// ---- the lamp: one light for whichever machine is running by (they stand half a kilometre apart and more)
let light: LampLight | null = null, lit: Shredder | null = null;
function lampOf(of: Shredder, k: number, root: THREE.Object3D, glass: THREE.MeshStandardMaterial | null) {
  if (k <= 0 && lit !== of) return;
  lit = of;
  light ??= new LampLight(AMBER, 0, 11, 1.7);
  root.localToWorld(light.position.copy(LAMP));
  light.intensity = k * 16;
  if (!glass) return;
  glass.emissive.copy(AMBER);
  glass.emissiveIntensity = 0.05 + k * 5;
}

// ---- what has run out of it: oil gone into the ground, and the filings trodden into that
let oil: THREE.MeshStandardMaterial | null = null;
function oilOf(register: (m: THREE.Material) => void) {
  if (oil) return oil;
  const W = 384, H = 288, c = document.createElement('canvas'), g = (c.width = W, c.height = H, c.getContext('2d')!), px = g.createImageData(W, H);
  // (chances out of a table, not worked out each time: two million sines were a 50 ms freeze the first time one came near)
  const dice = new Float32Array(4096).map((_, i) => { const s = Math.sin(i * 127.1 + 1) * 43758.5453; return s - Math.floor(s); });
  const hash = (x: number, y: number) => dice[(Math.imul(Math.floor(x * 7), 73) + Math.imul(Math.floor(y * 7), 1009)) & 4095];
  const noise = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, k = y - j, u = f * f * (3 - 2 * f), v = k * k * (3 - 2 * k);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
  const many = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1 + 9, y * 2.1) * 0.28 + noise(x * 4.7, y * 4.7 + 5) * 0.14 + noise(x * 11, y * 11) * 0.08;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x / W) * 2 - 1, v = (y / H) * 2 - 1, r = Math.hypot(u, v), n = many(x / 48, y / 48), o = (y * W + x) * 4;
    // (ragged pools near it, a stain with no edge about them, nothing at the picture's own edge)
    const pool = THREE.MathUtils.smoothstep(n - r * 0.55, 0.16, 0.27), about = Math.max(0, 1 - r) * n, speck = hash(x * 1.7, y * 2.3) > 0.985 - Math.max(0, 0.6 - r) * 0.02 ? 1 : 0;
    const tone = speck ? 70 + hash(y, x) * 60 : 20 + n * 14, rust = speck && hash(x, y + 7) > 0.5 ? 0.55 : 0.9;
    px.data[o] = tone; px.data[o + 1] = tone * rust; px.data[o + 2] = tone * rust * 0.82;
    px.data[o + 3] = 255 * Math.min(1, pool * 0.72 + about * 0.55 + (speck && r < 0.8 ? 0.3 : 0)) * THREE.MathUtils.smoothstep(1 - r, 0, 0.22);
  }
  g.putImageData(px, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  oil = new THREE.MeshStandardMaterial({ name: 'oil', map, transparent: true, depthWrite: false, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  register(oil);
  return oil;
}

/** the stain under a machine, laid on the ground point by point */
function stainAt(h: ShredderHost, at: { x: number; z: number; rot: number }): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(4.6, 3.5, 20, 15).rotateX(-Math.PI / 2), pos = geo.attributes.position as THREE.BufferAttribute, turn = at.rot + FACE_TURN, c = Math.cos(turn), s = Math.sin(turn);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.2, v = pos.getZ(i), x = u * c + v * s, z = v * c - u * s;
    pos.setXYZ(i, x, h.ground(at.x + x, at.z + z) + 0.012, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, oilOf(h.register));
  mesh.position.set(at.x, 0, at.z);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.name = 'oil';
  return mesh;
}
