// Impact / weapon effects: billboard particle pool (dust, debris, sparks, blood),
// bullet-hole decals, muzzle flash light. Smoke and dust are puffs out of Kenney's Particle Pack (see
// scripts/fx.mjs); the rest of the textures are made here. A blast is not made here any more: see blast.ts.

import * as THREE from 'three';
import { pen } from '../core/pen';
import { LampLight } from '../core/lamplight';
import { assets } from '../core/assets';
import '../core/physics';
import type { Surface } from '../core/physics';
import type { Atmosphere } from '../world/atmosphere';
import { roadLift } from '../world/road';
import { snowLift } from '../world/snow';
import { SNOW, type World } from '../world/worldgen';
import { Blasts, type BlastKind } from './blast';
import { bitFragment, bitVertex } from './effects/bit-shade';
import { Tracers } from './tracers';
import { Flames } from './flames';
import { HOLE_OF, bloodArt, holeArt, type HoleKind } from './marks';
import { GROUND, strike, type Bit, type Drawn } from './strikes';
import { KIND_NAMES } from '../world/ground';
import { CELL, heightAt, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0 } from '../world/worldgen';
import { Cases } from './cases';
import { BRAKED, MuzzleFlash, MuzzleGas, MuzzleSparks, muzzleArt } from './muzzle';
import { smokeMethods } from './effects/smoke';
import { stainsMethods } from './effects/stains';
import { weatherUniforms } from '../world/weather-paint';

const MAX_P = 600, _brake = new THREE.Vector3();
export const MAX_DECALS = 160;
export const MAX_BLOOD = 220;
/** blood is on the ground and the walls this many seconds, and fades out over the last FADE of them (the owner,
 * 2026-10-20: "blood splatter and explosive black powder residue left behind needs to be cleaned up"; it stayed until
 * newer blood took its place). The same for the burnt ground a blast leaves: src/game/blast.ts BURN_LIFE. */
export const MARK_LIFE = 120, MARK_FADE = 30;
export const _Z = new THREE.Vector3(0, 0, 1);
export const _DOWN = new THREE.Vector3(0, -1, 0);
export const _UP = new THREE.Vector3(0, 1, 0);
export const _UP_OF = new THREE.Vector3();

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(pen(c), size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function smokeTexture() {
  return canvasTex(128, (g, s) => {
    const img = g.createImageData(s, s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = (x - s / 2) / (s / 2), dy = (y - s / 2) / (s / 2);
        const r = Math.hypot(dx, dy);
        const n = 0.65 + 0.35 * Math.sin(x * 0.31 + Math.sin(y * 0.17) * 3) * Math.cos(y * 0.23 + Math.sin(x * 0.11) * 2);
        const a = Math.max(0, 1 - r) ** 1.6 * n;
        const i = (y * s + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(a * 255);
      }
    }
    g.putImageData(img, 0, 0);
  });
}

/** which quarter of the blood sheet: [u, v] of its corner */
export const BLOOD_CELL: [number, number][] = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]];
export type BloodKind = 0 | 1 | 2 | 3;

interface Particle {
  alive: boolean;
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  grow: number;
  color: THREE.Color;
  alpha: number;
  gravity: number;
  drag: number;
  additive: boolean;
  /** which picture of the sheet it is drawn with (0 to 2 a puff of smoke, 3 a plain dot), how it is turned, and how fast it turns */
  cell: number;
  rot: number;
  spin: number;
  /** seconds it takes to come to its full strength (0: it is there at once). Smoke that gathers over a fire is not a puff that appears */
  soft: number;
  /** how it is drawn, seen as a streak over how long, how many times longer than wide, how far the wind has it (see Bit in strikes.ts) */
  drawn: Drawn;
  shutter: number;
  long: number;
  wind: number;
}

/**
 * The wind a fire's smoke leans with (the signal smoke leans the same way), metres a second, and how far a
 * flame a metre high is pushed over by it.
 */
export const WIND = { x: 0.45, z: 0.28, lean: 0.14 };
/**
 * A campfire's smoke. `from`: how high over the foot of the fire the column gathers, metres: over the tops of
 * the flames, where the wisps that rise through them thin out (the column and they are one smoke: it began at
 * the tops of the logs, as round grey puffs in among the flames). `soft`: seconds a puff takes to be seen.
 */
export const COLUMN = { from: 1.1, soft: 1.0 };
/**
 * A car on fire. `engine`: how big its flames are while it is alight and not yet gone up (1 is a campfire's),
 * and `wreck`: after it has. `full`, `burns`: a wreck burns at its fiercest for this many seconds after it
 * blows, and has settled by this many to a steady fire, `steady` as hard and `low` as big, which it keeps for as
 * long as it stands (2026-10-13: "when the car is burned and destroyed it should remain on fire like a campfire
 * animation with black smoke until it despawns". It was down to grey smoke in seventy seconds, and one come upon
 * after it had gone up was cold.)
 */
export const CAR = { engine: 1.25, wreck: 2.1, full: 18, burns: 70, steady: 0.8, low: 1.35 };

export const SURF_DUST: Partial<Record<Surface | 'dirt' | 'gravel', number>> = {
  grass: 0x6f6448, dirt: 0x6a5a44, gravel: 0x8a8070, rock: 0x8d877c, concrete: 0xa09a90, plaster: 0xb8b0a0,
  asphalt: 0x5a5856, wood: 0x8a6a48, metal: 0x707070, glass: 0xc8d0d0, cloth: 0x606050, foliage: 0x4a5a30, flesh: 0x5a0a08,
};

export class Effects {
  particles: Particle[] = [];
  mesh: THREE.InstancedMesh;
  addMesh: THREE.InstancedMesh;
  colorAttr: THREE.InstancedBufferAttribute;
  addColorAttr: THREE.InstancedBufferAttribute;
  lookAttr: THREE.InstancedBufferAttribute;
  addLookAttr: THREE.InstancedBufferAttribute;
  goAttr: THREE.InstancedBufferAttribute;
  addGoAttr: THREE.InstancedBufferAttribute;
  decals = new Map<HoleKind, { mesh: THREE.InstancedMesh; idx: number }>();
  decalMats = new Map<HoleKind, THREE.Material>();
  attached: THREE.Mesh[] = [];
  holeGeo = new THREE.PlaneGeometry(1, 1);
  blood!: THREE.InstancedMesh;
  bloodCell!: THREE.InstancedBufferAttribute;
  /** when each was laid (seconds of `clock`), and the clock the shader fades them by */
  bloodBorn!: THREE.InstancedBufferAttribute;
  bloodIdx = 0;
  clock = 0;
  bloodNow = { value: 0 };
  bloodSwept = 0;
  /** where the player is looking from: far-off blood is drawn bigger so a hit still reads */
  eye = new THREE.Vector3();
  /**
   * The one lamp for whatever flashes: a shot, and a blast. The brighter of the two has it (see `update`): it was
   * whoever asked last, so a shot fired as a drum went up put the drum's light out, and a blast's light was full
   * on for a tenth of a second and then gone between one frame and the next.
   */
  flashLight: LampLight;
  flashT = 0;
  /** who has the lamp */
  lampIs: 'shot' | 'blast' | null = null;
  /** grenades, drums of fuel and cars going up: everything of a blast (see blast.ts) */
  readonly blasts: Blasts;
  /** when a car was last said to have gone up (see `wrecked`): the blast that comes with that word is the car's */
  carWent = -1e9;
  /** the flames at other people's muzzles: a few, used in turn */
  flames: MuzzleFlash[] = [];
  flame = 0;
  /** spent cases lying about */
  /** rounds that are seen going (src/game/tracers.ts) */
  readonly tracers = new Tracers();
  readonly cases: Cases;
  /** the thin smoke a shot leaves, and the sun as it falls on that */
  readonly gas: MuzzleGas;
  private readonly sparks = new MuzzleSparks(96);
  /** how bright the lamp of the last shot began: it dies away with the flame */
  private shotLit = 0;
  readonly gasSun = new THREE.Color();
  readonly atmo: Atmosphere;
  /** whatever is on fire: a campfire, a car (and whatever else is given flames: see Flames) */
  readonly fire: Flames;
  _m = new THREE.Matrix4();
  _q = new THREE.Quaternion();
  _s = new THREE.Vector3();

  constructor(readonly scene: THREE.Scene, atmo: Atmosphere) {
    this.atmo = atmo;
    this.cases = new Cases(scene, atmo);
    this.gas = new MuzzleGas(72, { uLight: atmo.daylight, uSun: { value: atmo.sunDir }, uSunColor: { value: this.gasSun } });
    this.gas.mesh.renderOrder = 6;
    this.sparks.mesh.renderOrder = 6;
    scene.add(this.gas.mesh, this.sparks.mesh);
    this.fire = new Flames(scene, atmo);
    this.blasts = new Blasts(scene, atmo, this.fire);
    for (let i = 0; i < MAX_P; i++) {
      this.particles.push({ alive: false, p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 1, grow: 0, color: new THREE.Color(), alpha: 1, gravity: 0, drag: 0, additive: false, cell: 3, rot: 0, spin: 0, soft: 0, drawn: 'puff', shutter: 0, long: 1, wind: 0 });
    }
    const quad = new THREE.PlaneGeometry(1, 1);
    // What everything is drawn with until the sheet of puffs has come (and for good, if it never does): the
    // made-up blob. Then the sheet: two tiles by two, a particle's own tile, turned its own way.
    const smoke = { value: smokeTexture() as THREE.Texture }, sheet = { value: 0 };
    // (by its address with its version in it, as every other file is asked for: asked for bare, a new sheet was never fetched by anybody who had the old one)
    new THREE.TextureLoader().load(assets.url('assets/fx/smoke.webp'), (t) => {
      t.colorSpace = THREE.NoColorSpace;
      smoke.value = t;
      sheet.value = 1;
    }, undefined, () => {});
    const fog = scene.fog as THREE.FogExp2 | null;
    const mk = (additive: boolean) => {
      const mat = new THREE.ShaderMaterial({
        // (smoke and dust have no light of their own: they are as bright as the hour. Flame and sparks are their own light.)
        // (And the air between has them, as it has everything else: a column of smoke across the valley stood as
        // sharp and as dark as one at arm's length, and one in the gas was drawn as if the gas were not there.
        // Reckoned at each puff's middle: see `airGlsl` in blast.ts.)
        uniforms: { uSun: { value: atmo.sunDir }, uWeather: weatherUniforms.uWeather, tMap: smoke, uSheet: sheet, uLight: additive ? { value: 1 } : atmo.daylight, fogColor: { value: fog ? fog.color : new THREE.Color() }, fogDensity: atmo.seconds },
        defines: fog ? { USE_FOG: '', FOG_EXP2: '' } : {},
        vertexShader: bitVertex(),
        fragmentShader: bitFragment(additive),
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const m = new THREE.InstancedMesh(quad, mat, MAX_P);
      m.frustumCulled = false;
      m.count = 0;
      m.renderOrder = 5;
      m.name = additive ? 'bits, bright' : 'bits';
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4);
      attr.setUsage(THREE.DynamicDrawUsage);
      const look = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4);
      look.setUsage(THREE.DynamicDrawUsage);
      const go = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4);
      go.setUsage(THREE.DynamicDrawUsage);
      m.geometry = quad.clone();
      m.geometry.setAttribute('iColor', attr);
      m.geometry.setAttribute('iLook', look);
      m.geometry.setAttribute('iGo', go);
      scene.add(m);
      return { m, attr, look, go };
    };
    const a = mk(false);
    const b = mk(true);
    this.mesh = a.m;
    this.colorAttr = a.attr;
    this.lookAttr = a.look;
    this.goAttr = a.go;
    this.addMesh = b.m;
    this.addColorAttr = b.attr;
    this.addLookAttr = b.look;
    this.addGoAttr = b.go;

    for (const kind of ['masonry', 'wood', 'metal', 'soil', 'sand'] as HoleKind[]) {
      const dmat = new THREE.MeshStandardMaterial({
        ...holeArt(kind),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        roughness: kind === 'metal' ? 0.42 : 0.95,
        metalness: kind === 'metal' ? 0.6 : 0,
      });
      atmo.register(dmat);
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), dmat, MAX_DECALS);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = 3;
      mesh.name = `holes: ${kind}`;
      scene.add(mesh);
      this.decals.set(kind, { mesh, idx: 0 });
      this.decalMats.set(kind, dmat);
    }

    // blood on the ground and the walls: one sheet of four shapes, each decal shows one
    {
      const bmat = new THREE.MeshStandardMaterial({
        ...bloodArt(),
        normalScale: new THREE.Vector2(0.9, 0.9),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
        roughness: 0.22,
        metalness: 0,
      });
      const now = this.bloodNow;
      atmo.register(bmat, (shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }) => {
        shader.uniforms.uBloodNow = now;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec2 iCell;\nattribute float iBorn;\nuniform float uBloodNow;\nvarying float vBloodLeft;\nvarying float vBloodDry;')
          .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = uv * 0.5 + iCell;\n  vNormalMapUv = vMapUv;\n#endif\nvBloodDry = smoothstep( 6.0, 80.0, uBloodNow - iBorn );\nvBloodLeft = 1.0 - smoothstep( ${(MARK_LIFE - MARK_FADE).toFixed(1)}, ${MARK_LIFE.toFixed(1)}, uBloodNow - iBorn );`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vBloodLeft;\nvarying float vBloodDry;')
          // (wet, it shines; in a minute or so it is brown and dull)
          .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vBloodLeft;\ndiffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.55, 0.95, 0.85 ), vBloodDry );')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.82, vBloodDry );')
          // (low down and far off it mirrored so much sky that a pool on sand was pale blue, as water is)
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= vec3( 0.3, 0.2, 0.18 );');
      }, 'blood');
      const geo = new THREE.PlaneGeometry(1, 1);
      this.bloodCell = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLOOD * 2), 2);
      geo.setAttribute('iCell', this.bloodCell);
      this.bloodBorn = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLOOD), 1);
      geo.setAttribute('iBorn', this.bloodBorn);
      this.blood = new THREE.InstancedMesh(geo, bmat, MAX_BLOOD);
      this.blood.count = 0;
      this.blood.frustumCulled = false;
      this.blood.receiveShadow = true;
      this.blood.renderOrder = 3;
      this.blood.name = 'blood';
      scene.add(this.blood);
    }

    this.flashLight = new LampLight(0xffb060, 0, 14);
    // (once their pictures are here: nobody shoots before that)
    void muzzleArt().then((art) => {
      for (let i = 0; i < 6; i++) {
        const f = new MuzzleFlash(art);
        scene.add(f.root);
        this.flames.push(f);
      }
    });
  }

  readonly spawn = (o: Bit) => {
    let pt = this.particles.find((x) => !x.alive);
    if (!pt) {
      // (None left: the one nearest its end, which is all but faded out, gives up its place. A thing asked for
      // while every place was taken was simply not made, and nothing said so.)
      let least = Infinity;
      for (const x of this.particles) {
        if (x.life < least) {
          least = x.life;
          pt = x;
        }
      }
    }
    if (!pt) return;
    pt.alive = true;
    pt.p.copy(o.p);
    pt.v.copy(o.v ?? new THREE.Vector3());
    pt.max = o.max ?? 1;
    pt.life = pt.max;
    pt.size = o.size ?? 0.2;
    pt.grow = o.grow ?? 0;
    pt.color.copy(o.color ?? new THREE.Color(1, 1, 1));
    pt.alpha = o.alpha ?? 1;
    pt.gravity = o.gravity ?? 0;
    pt.drag = o.drag ?? 1;
    pt.additive = o.additive ?? false;
    pt.soft = o.soft ?? 0;
    pt.drawn = o.drawn ?? 'puff';
    pt.shutter = o.shutter ?? 0;
    pt.long = o.long ?? 1;
    pt.wind = o.wind ?? 0;
    // What swells as it goes is smoke or dust, and is drawn as a puff, each its own and turned its own way; what
    // does not (a spark, a chip of stone, a drop) is a dot. A light that swells (a flash) is a dot as well.
    const puff = pt.grow > 0 && !pt.additive, chip = pt.drawn === 'chip';
    pt.cell = puff ? Math.floor(Math.random() * 3) : 3;
    pt.rot = puff || chip ? Math.random() * Math.PI * 2 : 0;
    pt.spin = chip ? (Math.random() - 0.5) * 34 : puff ? (Math.random() - 0.5) * (pt.drawn === 'dust' ? 1.8 : 0.7) : 0;
  };

  /** a round into the world at a point: how high the water stands that took it there, or null (the water's own to say, src/game/water-play.ts) */
  onWater: (point: THREE.Vector3) => number | null = () => null;

  /** attachTo: moving objects (doors) get their holes parented so they move with them */
  impact(surface: Surface | string, point: THREE.Vector3, normal: THREE.Vector3, decal = true, attachTo?: THREE.Object3D) {
    // (into the water, and not the bed under it: src/game/water-play.ts)
    // (its rings and its fine drops are the water's; the column of it is a strike like any other: at ten metres the drops
    // alone were each less than a pixel, and nothing was seen)
    const wet = this.onWater(point);
    if (wet !== null) return strike(this.spawn, 'water', new THREE.Vector3(point.x, wet, point.z), new THREE.Vector3(0, 1, 0), point.distanceTo(this.eye));
    const n = normal.clone().normalize();
    if (surface === 'flesh') {
      // called with a bare surface and no bullet direction: a burst straight off the body
      this.bleed(point, n.clone().negate(), 0.6);
      return;
    }
    // (the open ground answers as one of four, by the sound of a step on it: what is thrown up is by what lies there)
    // (a boulder is rock whatever it stands in: one in a meadow threw up turf)
    const open = !attachTo && (surface === 'grass' || surface === 'dirt' || surface === 'gravel' || (surface === 'rock' && this.onGround(point))) ? this.groundKind(point.x, point.z) : null;
    const what = open ?? surface;
    strike(this.spawn, what, point, n, point.distanceTo(this.eye));
    if (decal && surface !== 'foliage' && surface !== 'glass') this.decal(point, n, what === 'sand' ? 'sand' : HOLE_OF[surface] ?? 'masonry', attachTo);
  }

  /**
   * A blow of a tool or a fist on the world (2026-10-24, the navigator of a bullet's cloud thrown up by a hatchet, bigger
   * than the trunk: "a small burst of wood chips and a little pale dust at the cut, about the size of the axe head,
   * gone in under a second ... grey chips and dust" for stone). A few chips flung a hand's breadth, and a breath of
   * dust; a spark or two off metal. No mark is left.
   */
  knock(surface: Surface | string, point: THREE.Vector3, normal: THREE.Vector3) {
    const n = normal.clone().normalize(), rand = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    const wood = surface === 'wood' || surface === 'foliage', stone = surface === 'rock' || surface === 'concrete';
    const chip = wood ? [0xd4b483, 0x7a5a3a] : stone ? [0x8c8a84, 0x5f5d58] : [SURF_DUST[surface as Surface] ?? 0x777060, 0x5a5448];
    const dust = new THREE.Color(wood ? 0xd8caa8 : stone ? 0xb4b2ac : (SURF_DUST[surface as Surface] ?? 0x8a8478));
    for (let i = 0; i < (wood || stone ? 7 : 4); i++) {
      this.spawn({ p: point.clone().addScaledVector(n, 0.02), v: n.clone().multiplyScalar(0.8 + Math.random() * 1.2).add(rand().multiplyScalar(1.6)), max: 0.3 + Math.random() * 0.3, size: 0.012 + Math.random() * 0.01, grow: 0, color: new THREE.Color(chip[i % 2]), alpha: 1, gravity: 9.8, drag: 1.2 });
    }
    for (let i = 0; i < 2; i++) {
      this.spawn({ p: point.clone().addScaledVector(n, 0.04), v: n.clone().multiplyScalar(0.25).add(rand().multiplyScalar(0.3)), max: 0.5 + Math.random() * 0.3, size: 0.05, grow: 0.22, color: dust.clone(), alpha: 0.3, gravity: -0.05, drag: 3 });
    }
    if (surface === 'metal') {
      for (let i = 0; i < 4; i++) this.spawn({ p: point, v: n.clone().multiplyScalar(1.5).add(rand().multiplyScalar(4)), max: 0.12 + Math.random() * 0.12, size: 0.012, color: new THREE.Color(3.5, 2.0, 0.7), alpha: 1, gravity: 9.8, drag: 0.2, additive: true });
    }
  }

  /**
   * Something gone into the water at its surface, `much` of a splash (a foot's 0.2, a round's or a stone's half, a body's
   * 1): a crown of drops thrown up and out, a taller few from its middle, and a breath of fine spray that hangs.
   */
  splash(at: THREE.Vector3, much: number) {
    const k = Math.min(1.3, 0.25 + much), rand = () => (Math.random() - 0.5) * 2;
    const drop = () => new THREE.Color(0.62, 0.68, 0.7).multiplyScalar(0.7 + Math.random() * 0.5);
    for (let i = 0, n = Math.round(8 + 20 * k); i < n; i++) {
      const a = Math.random() * Math.PI * 2, out = (0.35 + Math.random() * 0.9) * (0.5 + k);
      this.spawn({ p: at.clone().add(new THREE.Vector3(Math.cos(a) * 0.05, 0.01, Math.sin(a) * 0.05)), v: new THREE.Vector3(Math.cos(a) * out, (1 + Math.random() * 1.7) * (0.5 + k), Math.sin(a) * out), max: 0.4 + Math.random() * 0.35, size: 0.007 + Math.random() * 0.013, grow: 0, color: drop(), alpha: 0.85, gravity: 9.8, drag: 0.35 });
    }
    for (let i = 0, n = Math.round(4 * k); i < n; i++) {
      this.spawn({ p: at.clone(), v: new THREE.Vector3(rand() * 0.18, (2.4 + Math.random() * 1.6) * k, rand() * 0.18), max: 0.6 + Math.random() * 0.3, size: 0.012 + Math.random() * 0.012, grow: 0, color: drop(), alpha: 0.9, gravity: 9.8, drag: 0.2 });
    }
    for (let i = 0; i < 2; i++) {
      this.spawn({ p: at.clone(), v: new THREE.Vector3(rand() * 0.3, 0.5 * k, rand() * 0.3), max: 0.35 + Math.random() * 0.25, size: 0.1 * k, grow: 0.5, color: new THREE.Color(0.62, 0.68, 0.7), alpha: 0.2 * Math.min(1, k), gravity: 1.5, drag: 3 });
    }
  }

  /** One drop falling from what has come out of the water. */
  droplet(at: THREE.Vector3) {
    this.spawn({ p: at, v: new THREE.Vector3(0, -0.2, 0), max: 0.5, size: 0.007, grow: 0, color: new THREE.Color(0.55, 0.6, 0.62), alpha: 0.8, gravity: 9.8, drag: 0.1 });
  }

  /**
   * Something has gone off: a grenade, a drum of fuel, a car. All of it is made in blast.ts.
   * @param what which; or, as it used to be asked, whether it was fuel (true: a drum, or a car if one has just
   *   been said to have gone up: see `wrecked`)
   */
  explode(at: THREE.Vector3, what: boolean | BlastKind = false) {
    const kind: BlastKind = typeof what === 'string' ? what : !what ? 'grenade' : performance.now() - this.carWent < 150 ? 'vehicle' : 'drum';
    this.carWent = -1e9;
    this.blasts.go(at, kind, this.eye);
  }

  /**
   * Told once, by whoever made the world: what the ground is anywhere on it. A blast throws the ground it is on
   * and raises its dust, and what stops a body knows the open ground only as one thing: the road, the four
   * grounds the land is painted with and the snow on the heights are the world's to say (the same way a footstep
   * and a tyre are told: the road first, then the land's own). Snow lies by height, or by place: about the fort
   * and along its track the ground is reckoned higher than it stands (`snowLift`, src/world/snow.ts), and what
   * goes off there throws snow as it would on the mountain.
   */
  world(terrain: { surfaceAt(x: number, z: number): 'grass' | 'dirt' | 'rock' | 'gravel' }, world: World) {
    const snowUp = 1 / Math.hypot(1, SNOW.slope);
    this.blasts.groundAt = (x, y, z, up) => (roadLift(world, x, z) > 0 ? 'asphalt' : y + snowLift(world, x, z) > (SNOW.from + SNOW.full) / 2 && up > snowUp ? 'snow' : terrain.surfaceAt(x, z));
    const kinds = (terrain as { ground?: { top: ArrayLike<number> } | null }).ground;
    if (kinds) this.groundKind = (x, z) => {
      const ix = Math.round((x - WORLD_X0) / CELL), iz = Math.round((z - WORLD_Z0) / CELL);
      return ix < 0 || iz < 0 || ix >= WORLD_NX || iz >= WORLD_NZ || roadLift(world, x, z) > 0 ? null : GROUND[KIND_NAMES[kinds.top[iz * WORLD_NX + ix]]] ?? null;
    };
    this.onGround = (p) => Math.abs(p.y - heightAt(world.heights, p.x, p.z)) < 0.3;
    // (and how far the road's own surface stands over the ground that stops a body under it)
    this.blasts.liftAt = (x, z) => roadLift(world, x, z);
  }

  /** what the ground is at a spot, by the names strikes.ts knows (null: not said, or not ground) */
  groundKind: (x: number, z: number) => string | null = () => null;
  /** whether a spot is on the land itself, and not on something standing on it */
  onGround: (p: THREE.Vector3) => boolean = () => true;

  /** how far the view is thrown off by blasts just now (radians), for whoever holds the camera: see Blasts.shake */
  get shake() {
    return this.blasts.shake;
  }

  /** A thread of smoke off something that smoulders. */
  wisp(p: THREE.Vector3) {
    this.spawn({ p, v: new THREE.Vector3((Math.random() - 0.5) * 0.03, 0.14 + Math.random() * 0.06, (Math.random() - 0.5) * 0.03), max: 1.2 + Math.random() * 0.5, size: 0.01, grow: 0.06, color: new THREE.Color(0.8, 0.8, 0.8), alpha: 0.14, gravity: -0.04, drag: 0.7 });
  }

  /** @param flame the flame is drawn here too, this long (somebody else's shot: the player's own gun carries its own) */
  /** @param smoke how much smoke, of what a shot seen from outside gives (1): the one firing is given a good deal less (see tryFire) */
  /** @param burns how long the flame is, whoever draws it: the light it throws goes by it; `gun`, for what its muzzle makes of the flame and the gas */
  /** @param dark how little other light there is where it goes off (1 at night or down a bunker, 0 in the open at noon, when a shot lights nothing) */
  muzzle(worldPos: THREE.Vector3, dir: THREE.Vector3, big: boolean, suppressed = false, flame = 0, smoke = 1, dark = 1 - 0.8 * this.atmo.daylight.value, burns = flame, gun = '') {
    if (!suppressed && flame > 0) {
      const f = this.flames[this.flame++ % this.flames.length];
      if (!f) return;
      f.root.position.copy(worldPos);
      f.root.lookAt(worldPos.x + dir.x, worldPos.y + dir.y, worldPos.z + dir.z);
      // (lookAt points +z at it; the flame goes down -z)
      f.root.rotateY(Math.PI);
      f.fire(flame, gun, dark);
    }
    if (!suppressed) this.sparks.burst(worldPos, dir, Math.round(1 + burns * (4 + 8 * Math.random())));
    // (the lamp, unless a blast brighter than a shot has it)
    // (Set back from the muzzle, and weaker, since the lamps came on again, 2026-12-27: hung at the barrel's end it was
    // half a metre from whoever had walked up to it, and burned them white from the waist up. A wall three metres off
    // has a little over half the light it had.)
    // (And up over the barrel, not back along it, 2026-12-28: there it hung before the shooter's own chest, and by a grey
    // day they stood in their own shots lit yellow from hat to boots. By day a shot lights next to nothing.)
    const strong = THREE.MathUtils.clamp(10 + burns * 40, 15, 42);
    if (!suppressed && this.blasts.glow.strength < strong) {
      this.flashLight.position.copy(worldPos).addScaledVector(dir, -0.05).y += 0.5;
      this.flashLight.color.set(0xffc27a);
      this.flashLight.distance = 14;
      this.shotLit = this.flashLight.intensity = strong * (0.02 + 0.98 * dark * dark * dark);
      this.flashT = 0.055;
      this.lampIs = 'shot';
    }
    // (its smoke: a jet that is gone in an eighth of a second, and two or three thin parcels the wind has: muzzle.ts)
    this.gas.puff(worldPos, dir, big ? 0.4 : 0.24, Math.min(1, smoke));
    if (suppressed || !BRAKED.has(gun)) return;
    for (const s of [1, -1]) {
      _brake.set(-dir.z * s, 0.1, dir.x * s).normalize().addScaledVector(dir, -0.35);
      this.gas.puff(worldPos, _brake, 0.36, Math.min(1, smoke * 0.8));
    }
  }

  update(dt: number) {
    this.clock += dt;
    this.bloodNow.value = this.clock;
    if (this.clock - this.bloodSwept > 1) {
      this.bloodSwept = this.clock;
      this.sweepBlood();
    }
    this.blasts.update(dt, this.eye);
    this.fire.update(dt, this.eye);
    for (const f of this.flames) f.update(dt);
    this.gasSun.copy(this.atmo.sunTint).multiplyScalar(this.atmo.sunNow / 3.4);
    this.gas.update(dt, this.eye);
    this.sparks.update(dt);
    this.cases.update(dt);
    // The lamp. A shot has it for a twentieth of a second; a blast for as long as it is brighter than a shot is,
    // dying away as the blast says, and no shot takes it from a blast that is brighter than the shot.
    const glow = this.blasts.glow, lamp = this.flashLight;
    if (this.flashT > 0 && (this.flashT -= dt) <= 0 && this.lampIs === 'shot') this.lampIs = null;
    if (this.lampIs === 'shot') lamp.intensity = this.shotLit * Math.min(1, this.flashT / 0.04);
    if (glow.strength > (this.lampIs === 'shot' ? lamp.intensity : 0)) {
      this.lampIs = 'blast';
      this.flashT = 0;
      lamp.position.copy(glow.at);
      lamp.color.copy(glow.color);
      lamp.distance = glow.reach;
      lamp.intensity = glow.strength;
    } else if (this.lampIs === 'blast') this.lampIs = null;
    if (!this.lampIs && lamp.intensity !== 0) {
      lamp.intensity = 0;
      lamp.distance = 14;
      lamp.color.set(0xffb060);
    }
    let n = 0, na = 0;
    const ca = this.colorAttr.array as Float32Array;
    const cb = this.addColorAttr.array as Float32Array;
    const la = this.lookAttr.array as Float32Array;
    const lb = this.addLookAttr.array as Float32Array, ga = this.goAttr.array as Float32Array, gb = this.addGoAttr.array as Float32Array;
    /** a streak's length and way, and its age and kind, for the shader */
    const more = (look: Float32Array, go: Float32Array, i: number, pt: Particle, k: number) => {
      look[i * 4] = pt.cell; look[i * 4 + 1] = pt.rot + pt.spin * (pt.max - pt.life); look[i * 4 + 2] = 1 - k; look[i * 4 + 3] = pt.drawn === 'chip' ? 2 : pt.drawn === 'dust' ? 1 : 0;
      go[i * 4] = pt.v.x * pt.shutter; go[i * 4 + 1] = pt.v.y * pt.shutter; go[i * 4 + 2] = pt.v.z * pt.shutter; go[i * 4 + 3] = pt.long;
    };
    for (const pt of this.particles) {
      if (!pt.alive) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.alive = false;
        continue;
      }
      pt.v.y -= pt.gravity * dt;
      const slow = Math.exp(-pt.drag * dt);
      pt.v.multiplyScalar(slow);
      // (its own speed spent, what is left it is the wind's)
      if (pt.wind) (pt.v.x += WIND.x * pt.wind * (1 - slow)), (pt.v.z += WIND.z * pt.wind * (1 - slow));
      pt.p.addScaledVector(pt.v, dt);
      const k = pt.life / pt.max;
      // (dust swells fast and then hardly: it is thrown, and stops)
      const size = pt.size + pt.grow * (pt.drawn === 'dust' ? 1 - k * k * k : 1 - k);
      this._m.makeScale(size, size, size).setPosition(pt.p);
      const fade = Math.min(1, k * 2.5) * pt.alpha * (pt.soft > 0 ? Math.min(1, (pt.max - pt.life) / pt.soft) : 1);
      if (pt.additive) {
        this.addMesh.setMatrixAt(na, this._m);
        cb[na * 4] = pt.color.r; cb[na * 4 + 1] = pt.color.g; cb[na * 4 + 2] = pt.color.b; cb[na * 4 + 3] = fade;
        more(lb, gb, na, pt, k);
        na++;
      } else {
        this.mesh.setMatrixAt(n, this._m);
        ca[n * 4] = pt.color.r; ca[n * 4 + 1] = pt.color.g; ca[n * 4 + 2] = pt.color.b; ca[n * 4 + 3] = fade;
        more(la, ga, n, pt, k);
        n++;
      }
    }
    // (a tracer is a spark that lives for this frame: src/game/tracers.ts)
    this.tracers.take((t) => {
      if (na >= MAX_P) return;
      this._m.makeScale(t.size, t.size, t.size).setPosition(t.p);
      this.addMesh.setMatrixAt(na, this._m);
      const c = this.tracers.colour, i = na * 4;
      cb[i] = c.r; cb[i + 1] = c.g; cb[i + 2] = c.b; cb[i + 3] = t.glow;
      lb[i] = lb[i + 1] = lb[i + 2] = lb[i + 3] = 0;
      gb[i] = t.way.x; gb[i + 1] = t.way.y; gb[i + 2] = t.way.z; gb[i + 3] = 0;
      na++;
    });
    // upload only the live particles (nothing at all when none are alive)
    const upload = (mesh: THREE.InstancedMesh, color: THREE.InstancedBufferAttribute, look: THREE.InstancedBufferAttribute, go: THREE.InstancedBufferAttribute, count: number) => {
      const was = mesh.count;
      mesh.count = count;
      if (!count && !was) return;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, count * 16);
      mesh.instanceMatrix.needsUpdate = true;
      for (const at of [color, look, go]) {
        at.clearUpdateRanges();
        at.addUpdateRange(0, count * 4);
        at.needsUpdate = true;
      }
    };
    upload(this.mesh, this.colorAttr, this.lookAttr, this.goAttr, n);
    upload(this.addMesh, this.addColorAttr, this.addLookAttr, this.addGoAttr, na);
  }
}

// The methods that live in effects/ (see each file there): TypeScript is told of them here, and they are put back on
// the class as it had them, not enumerable. (Cut out on 2026-12-27 so that effects.ts can be read in pieces.)
type Methods<T> = { [K in keyof T]: T[K] extends (this: Effects, ...a: infer A) => infer R ? (...a: A) => R : never };
export interface Effects {
  bleed: Methods<typeof stainsMethods>['bleed'];
  engineSmoke: Methods<typeof smokeMethods>['engineSmoke'];
  wrecked: Methods<typeof smokeMethods>['wrecked'];
  campfire: Methods<typeof smokeMethods>['campfire'];
  dust: Methods<typeof smokeMethods>['dust'];
  footDust: Methods<typeof smokeMethods>['footDust'];
  signal: Methods<typeof smokeMethods>['signal'];
  smokeScreen: Methods<typeof smokeMethods>['smokeScreen'];
  flareTrail: Methods<typeof smokeMethods>['flareTrail'];
  drip: Methods<typeof stainsMethods>['drip'];
  pool: Methods<typeof stainsMethods>['pool'];
  bloodDecal: Methods<typeof stainsMethods>['bloodDecal'];
  sweepBlood: Methods<typeof stainsMethods>['sweepBlood'];
  decal: Methods<typeof stainsMethods>['decal'];
}
for (const part of [smokeMethods, stainsMethods]) {
  for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(part))) Object.defineProperty(Effects.prototype, name, { ...d, enumerable: false });
}
