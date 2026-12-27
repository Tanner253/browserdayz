// Impact / weapon effects: billboard particle pool (dust, debris, sparks, blood),
// bullet-hole decals, muzzle flash light. Smoke and dust are puffs out of Kenney's Particle Pack (see
// scripts/fx.mjs); the rest of the textures are made here. A blast is not made here any more: see blast.ts.

import * as THREE from 'three';
import { LampLight } from '../core/lamplight';
import { assets } from '../core/assets';
import { physics, SOLID_GROUPS, type Surface } from '../core/physics';
import type { Atmosphere } from '../world/atmosphere';
import { roadLift } from '../world/road';
import { snowLift } from '../world/snow';
import { SNOW, type World } from '../world/worldgen';
import { AIR_AT, airGlsl, Blasts, type BlastKind } from './blast';
import { Flames, type Fire } from './flames';
import { HOLE_OF, HOLE_SIZE, bloodArt, holeArt, type HoleKind } from './marks';
import { GROUND, strike, type Bit, type Drawn } from './strikes';
import { KIND_NAMES } from '../world/ground';
import { CELL, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0 } from '../world/worldgen';
import { Cases } from './cases';
import { MuzzleFlash, MuzzleGas, muzzleArt } from './muzzle';

const MAX_P = 600;
const MAX_DECALS = 160;
const MAX_BLOOD = 220;
/** blood is on the ground and the walls this many seconds, and fades out over the last FADE of them (the owner,
 * 2026-10-20: "blood splatter and explosive black powder residue left behind needs to be cleaned up"; it stayed until
 * newer blood took its place). The same for the burnt ground a blast leaves: src/game/blast.ts BURN_LIFE. */
export const MARK_LIFE = 120, MARK_FADE = 30;
const _Z = new THREE.Vector3(0, 0, 1);
const _DOWN = new THREE.Vector3(0, -1, 0);
const _UP = new THREE.Vector3(0, 1, 0);
const _UP_OF = new THREE.Vector3();

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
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
const BLOOD_CELL: [number, number][] = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]];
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
const WIND = { x: 0.45, z: 0.28, lean: 0.14 };
/**
 * A campfire's smoke. `from`: how high over the foot of the fire the column gathers, metres: over the tops of
 * the flames, where the wisps that rise through them thin out (the column and they are one smoke: it began at
 * the tops of the logs, as round grey puffs in among the flames). `soft`: seconds a puff takes to be seen.
 */
const COLUMN = { from: 1.1, soft: 1.0 };
/**
 * A car on fire. `engine`: how big its flames are while it is alight and not yet gone up (1 is a campfire's),
 * and `wreck`: after it has. `full`, `burns`: a wreck burns at its fiercest for this many seconds after it
 * blows, and has settled by this many to a steady fire, `steady` as hard and `low` as big, which it keeps for as
 * long as it stands (2026-10-13: "when the car is burned and destroyed it should remain on fire like a campfire
 * animation with black smoke until it despawns". It was down to grey smoke in seventy seconds, and one come upon
 * after it had gone up was cold.)
 */
const CAR = { engine: 1.25, wreck: 2.1, full: 18, burns: 70, steady: 0.8, low: 1.35 };

const SURF_DUST: Partial<Record<Surface | 'dirt' | 'gravel', number>> = {
  grass: 0x6f6448, dirt: 0x6a5a44, gravel: 0x8a8070, rock: 0x8d877c, concrete: 0xa09a90, plaster: 0xb8b0a0,
  asphalt: 0x5a5856, wood: 0x8a6a48, metal: 0x707070, glass: 0xc8d0d0, cloth: 0x606050, foliage: 0x4a5a30, flesh: 0x5a0a08,
};

export class Effects {
  private particles: Particle[] = [];
  private mesh: THREE.InstancedMesh;
  private addMesh: THREE.InstancedMesh;
  private colorAttr: THREE.InstancedBufferAttribute;
  private addColorAttr: THREE.InstancedBufferAttribute;
  private lookAttr: THREE.InstancedBufferAttribute;
  private addLookAttr: THREE.InstancedBufferAttribute;
  private goAttr: THREE.InstancedBufferAttribute;
  private addGoAttr: THREE.InstancedBufferAttribute;
  private decals = new Map<HoleKind, { mesh: THREE.InstancedMesh; idx: number }>();
  private decalMats = new Map<HoleKind, THREE.Material>();
  private attached: THREE.Mesh[] = [];
  private holeGeo = new THREE.PlaneGeometry(1, 1);
  private blood!: THREE.InstancedMesh;
  private bloodCell!: THREE.InstancedBufferAttribute;
  /** when each was laid (seconds of `clock`), and the clock the shader fades them by */
  private bloodBorn!: THREE.InstancedBufferAttribute;
  private bloodIdx = 0;
  private clock = 0;
  private bloodNow = { value: 0 };
  private bloodSwept = 0;
  /** where the player is looking from: far-off blood is drawn bigger so a hit still reads */
  eye = new THREE.Vector3();
  /**
   * The one lamp for whatever flashes: a shot, and a blast. The brighter of the two has it (see `update`): it was
   * whoever asked last, so a shot fired as a drum went up put the drum's light out, and a blast's light was full
   * on for a tenth of a second and then gone between one frame and the next.
   */
  flashLight: LampLight;
  private flashT = 0;
  /** who has the lamp */
  private lampIs: 'shot' | 'blast' | null = null;
  /** grenades, drums of fuel and cars going up: everything of a blast (see blast.ts) */
  readonly blasts: Blasts;
  /** when a car was last said to have gone up (see `wrecked`): the blast that comes with that word is the car's */
  private carWent = -1e9;
  /** the flames at other people's muzzles: a few, used in turn */
  private flames: MuzzleFlash[] = [];
  private flame = 0;
  /** spent cases lying about */
  readonly cases: Cases;
  /** the thin smoke a shot leaves, and the sun as it falls on that */
  private readonly gas: MuzzleGas;
  private readonly gasSun = new THREE.Color();
  private readonly atmo: Atmosphere;
  /** whatever is on fire: a campfire, a car (and whatever else is given flames: see Flames) */
  readonly fire: Flames;
  private _m = new THREE.Matrix4();
  private _q = new THREE.Quaternion();
  private _s = new THREE.Vector3();

  constructor(private scene: THREE.Scene, atmo: Atmosphere) {
    this.atmo = atmo;
    this.cases = new Cases(scene, atmo);
    this.gas = new MuzzleGas(72, { uLight: atmo.daylight, uSun: { value: atmo.sunDir }, uSunColor: { value: this.gasSun } });
    this.gas.mesh.renderOrder = 6;
    scene.add(this.gas.mesh);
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
        uniforms: { uSun: { value: atmo.sunDir }, tMap: smoke, uSheet: sheet, uLight: additive ? { value: 1 } : atmo.daylight, fogColor: { value: fog ? fog.color : new THREE.Color() }, fogDensity: atmo.seconds },
        defines: fog ? { USE_FOG: '', FOG_EXP2: '' } : {},
        vertexShader: /* glsl */ `
          attribute vec4 iColor;
          // (its tile and how it is turned; how old it is, 0 to 1; how it is drawn: 0 a puff, 1 dust, 2 a chip)
          attribute vec4 iLook;
          // (which way it goes and how far of that is seen as a streak, metres; and how many times longer than wide it is)
          attribute vec4 iGo;
          uniform float uSheet;
          uniform vec3 uSun;
          varying vec4 vColor;
          varying vec2 vUv;
          varying vec4 vAir;
          varying vec4 vKind;
          varying vec2 vAt;
          varying vec3 vSun;
          varying float vContact;
          ${airGlsl()}
          void main() {
            // (the sheet is laid out from its top; a picture is read from its foot)
            vUv = mix(uv, (uv + vec2(mod(iLook.x, 2.0), 1.0 - floor(iLook.x * 0.5))) * 0.5, uSheet);
            vColor = iColor;
            vec3 c = instanceMatrix[3].xyz;
            float s = length(instanceMatrix[0].xyz);
            float age = iLook.z;
            vec3 path = iGo.xyz;
            bool spark = iLook.w < 0.5 && iGo.w <= 0.0;
            bool dust = iLook.w > 0.5 && iLook.w < 1.5 && abs(iGo.w - 1.0) > 0.1;
            if (spark && iGo.w < 0.0) {
              // A straight path comes from the pool. Fold it at the first floor contact.
              float t = age * 0.62, hit = -iGo.w, after = max(0.0, t - hit);
              float speed = max(0.0, hit * 9.8 - path.y / 0.018);
              c.y += -4.9 * t * t + 1.42 * speed * after;
              c.xz -= path.xz * (0.38 * after / 0.018);
              path.y += 0.018 * (1.42 * speed * step(hit, t) - 9.8 * t);
              path.xz *= 1.0 - 0.38 * step(hit, t);
              vColor.a *= 1.0 - smoothstep(0.058, 0.086, after / max(0.01, speed));
            }
            vec4 mv = viewMatrix * vec4(c, 1.0);
            vec3 line = mat3(viewMatrix) * path;
            vec2 went = line.xy;
            if (spark || dust) went += mv.xy * line.z / max(0.08, -mv.z);
            float by = length(went);
            vec2 q = position.xy;
            vec2 side = vec2(cos(iLook.y), sin(iLook.y));
            if (iLook.w > 1.5) {
              q.x *= 0.32 + 0.68 * abs(cos(iLook.y * 1.7));
              q.y *= iGo.w;
            } else if (by > (dust ? 0.00001 : max(s * 0.02, 0.00001))) {
              side = vec2(went.y, -went.x) / by;
              float stretch = by / max(0.0001, s);
              if (dust) {
                // End-on jets should open into a fan rather than a full-length stripe.
                float along = min(1.0, by / max(0.001, length(path)));
                stretch += max(0.0, iGo.w - 1.0) * along * (1.0 - age);
                stretch = min(stretch, 8.0);
              }
              q.y *= 1.0 + stretch;
            }
            vec2 along = vec2(-side.y, side.x);
            vec2 offset = (side * q.x + along * q.y) * s;
            mv.xy += offset;
            vec3 toSun = mat3(viewMatrix) * uSun;
            vSun = vec3(dot(toSun.xy, side), dot(toSun.xy, along), toSun.z);
            if (!dust && iLook.w < 1.5 && by > s * 0.02) vSun = toSun;
            vKind = vec4(iLook.w, age, iLook.y + (dust ? 7.0 * iLook.x : 0.0), iGo.w);
            vAt = position.xy * 2.0;
            vContact = 1.0;
            if (dust && iGo.w < 0.0) {
              float lift = dot(offset, viewMatrix[1].xy) - iGo.w;
              vContact = lift / max(0.022, 0.28 * s);
            }
            vec3 world = c;
            ${AIR_AT}
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tMap;
          uniform float uLight;
          uniform float uSheet;
          varying vec4 vColor;
          varying vec2 vUv;
          varying vec4 vAir;
          varying vec4 vKind;
          varying vec2 vAt;
          varying vec3 vSun;
          varying float vContact;

          // Continuous folds across a card. The atlas supplies the finer suspended grit.
          float dustRoll(vec2 q) {
            vec2 p = floor(q), t = fract(q);
            t = t * t * (3.0 - 2.0 * t);
            vec4 x = p.x + vec4(0.0, 1.0, 0.0, 1.0);
            vec4 y = p.y + vec4(0.0, 0.0, 1.0, 1.0);
            vec4 h = fract(x * 0.1031 + y * 0.11369);
            h *= h + 33.33;
            h = fract(h * (h + h));
            return mix(mix(h.x, h.y, t.x), mix(h.z, h.w, t.x), t.y) - 0.5;
          }
          void main() {
            vec4 t = texture2D(tMap, vUv);
            float d = mix(t.a, t.r, uSheet), a = d * vColor.a;
            vec3 lit = vec3(1.0);
            vec2 p = vAt;
            float age = vKind.y;
            if (vKind.x > 1.5) {
              // Broken faces and a tapered end keep splinters distinct from clods.
              float shard = smoothstep(2.4, 4.3, vKind.w);
              float cut = abs(p.x + p.y * 0.16) + 0.26 * abs(p.y);
              float edge = max(cut + shard * 0.31 * p.y, abs(p.y - 0.11 * p.x));
              edge = max(edge, abs(0.69 * p.x - 0.79 * p.y) + 0.14 * sin(vKind.w * 21.0));
              float w = clamp(fwidth(edge) * 0.58, 0.023, 0.39);
              a = (1.0 - smoothstep(0.79 - w, 0.79 + w, edge)) * vColor.a;
              float side = dot(p, vSun.xy) + 0.33 * sin(vKind.z * 2.0);
              lit = mix(vec3(0.31, 0.35, 0.42), vec3(1.46, 1.31, 1.12), smoothstep(-0.12, 0.09, side));
            } else if (vKind.x > 0.5 && abs(vKind.w - 1.0) > 0.1) {
              float jet = step(2.5, vKind.w);
              vec2 q = p * mix(vec2(2.31, 1.89), vec2(4.8, 1.35), jet);
              q += vec2(vKind.w * 31.7, vKind.z * 0.2 - age * 1.82);
              float roll = dustRoll(q);
              float tear = dustRoll(mat2(2.53, 1.92, -1.92, 2.53) * q + vec2(roll * 1.9, age));
              float splay = mix(1.0, 1.24 - 0.63 * p.y, jet);
              vec2 bent = vec2(p.x * splay + roll * 0.43, p.y + tear * 0.24);
              float r = dot(bent, bent) + 0.34 * roll + 0.17 * tear;
              float lip = 1.0 - smoothstep(0.02, 0.31, abs(r - 0.43));
              float body = 1.0 - smoothstep(0.03, 0.94, r);
              float gaps = smoothstep(-0.25, 0.44, d * 0.48 + roll + tear * 0.58 - 0.32 * age);
              float streaks = smoothstep(-0.21, 0.27, tear + roll * 0.66);
              float density = (body + lip * 0.23) * (0.19 + gaps * 0.81);
              density *= mix(1.0, 0.36 + 1.34 * streaks, jet);
              float edge = 1.0 - smoothstep(0.69, 0.995, max(abs(p.x), abs(p.y)));
              float veil = 1.0 - 0.65 * smoothstep(0.15, 0.68, age);
              a = min(0.94, vColor.a * density * edge * veil * (1.0 - 0.35 * age));
              a *= smoothstep(0.0, 1.0, vContact);
              float side = dot(p + vec2(roll, tear) * 0.87, vSun.xy) + 0.26 * vSun.z;
              lit = mix(vec3(0.34, 0.39, 0.47), vec3(1.65, 1.48, 1.21), smoothstep(-0.49, 0.62, side));
              lit *= 0.91 + 0.24 * lip + 0.16 * tear;
            } else if (vKind.x > 0.5) {
              // Keep the original response for blood spray.
              float gone = vKind.y * 0.5;
              a = smoothstep(gone, gone + 0.8, d) * vColor.a * 1.25;
              vec3 n = normalize(vec3(vAt * 0.95, sqrt(max(0.08, 1.0 - dot(vAt, vAt)))));
              float side = clamp(dot(n, vSun) * 0.55 + 0.5 + (0.45 - d) * 0.35, 0.0, 1.0);
              lit = mix(vec3(0.5, 0.56, 0.68), vec3(1.2, 1.12, 0.98), side);
            }
            if (vKind.x < 0.5 && vKind.w <= 0.0) {
              float tip = smoothstep(-1.0, 0.78, p.y);
              a = vColor.a * (1.0 - smoothstep(0.09, 0.94, abs(p.x) + 0.29 * p.y * p.y));
              a *= (0.14 + 0.86 * tip) * (1.0 - smoothstep(0.74, 1.0, p.y));
              lit = mix(vec3(1.0, 0.21, 0.02), vec3(1.0, 1.15, 1.2), tip * (1.0 - age));
            }
            if (a < 0.01) discard;
            gl_FragColor = vec4(vColor.rgb * lit * uLight * vAir.a${additive ? '' : ' + vAir.rgb'}, a);
          }`,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const m = new THREE.InstancedMesh(quad, mat, MAX_P);
      m.frustumCulled = false;
      m.count = 0;
      m.renderOrder = 5;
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
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.82, vBloodDry );');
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

  private readonly spawn = (o: Bit) => {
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

  /** a round into the world at a point: whether water over it took it (the water's own to say, src/game/water-play.ts) */
  onWater: (point: THREE.Vector3) => boolean = () => false;

  /** attachTo: moving objects (doors) get their holes parented so they move with them */
  impact(surface: Surface | string, point: THREE.Vector3, normal: THREE.Vector3, decal = true, attachTo?: THREE.Object3D) {
    // (into the water, and not the bed under it: src/game/water-play.ts)
    if (this.onWater(point)) return;
    const n = normal.clone().normalize();
    if (surface === 'flesh') {
      // called with a bare surface and no bullet direction: a burst straight off the body
      this.bleed(point, n.clone().negate(), 0.6);
      return;
    }
    // (the open ground answers as one of four, by the sound of a step on it: what is thrown up is by what lies there)
    const open = !attachTo && (surface === 'grass' || surface === 'dirt' || surface === 'gravel' || surface === 'rock') ? this.groundKind(point.x, point.z) : null;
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
   * A body was hit. A puff of red at the wound, drops thrown on through with the bullet and
   * a few back toward the shooter, and whatever was behind (and the ground underneath) spattered.
   * @param dir the way the bullet or the blow was travelling
   * @param power 1 = a rifle round, less for a pistol, a blade or a fist
   * @param self it is the player's own body: no cloud of it in front of the eyes
   */
  bleed(point: THREE.Vector3, dir: THREE.Vector3, power = 1, self = false) {
    const d = dir.clone().normalize();
    const far = THREE.MathUtils.clamp(point.distanceTo(this.eye) / 22, 1, 4);
    const rand = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    const red = () => new THREE.Color(0.1 + Math.random() * 0.05, 0.004, 0.003);
    // the puff: hangs at the wound for a moment, then thins
    const mist = self ? 0 : Math.round(3 + power * 4);
    for (let i = 0; i < mist; i++) {
      const out = i % 3 === 0 ? -0.9 : 1.2;
      this.spawn({ p: point.clone().addScaledVector(d, out > 0 ? 0.12 : -0.05), v: d.clone().multiplyScalar(out * (0.5 + Math.random())).add(rand().multiplyScalar(0.9)), max: 0.2 + Math.random() * 0.22, size: 0.045 * far, grow: (0.3 + power * 0.26) * far, color: red(), alpha: 0.55, gravity: 1.2, drag: 4.4, drawn: 'dust', shutter: 0.03 });
    }
    // drops: most carry on with the bullet, some come back out of the entry
    const drops = Math.round(10 + power * 18);
    for (let i = 0; i < drops; i++) {
      const back = i % 4 === 0;
      const v = d.clone().multiplyScalar(back ? -(1 + Math.random() * 2) : 2 + Math.random() * 5.5 * power).add(rand().multiplyScalar(back ? 2.4 : 3));
      v.y += 0.8 + Math.random() * 1.4;
      this.spawn({ p: point.clone().addScaledVector(d, back ? -0.04 : 0.14), v, max: 0.5 + Math.random() * 0.4, size: (0.008 + Math.random() * Math.random() * 0.026) * Math.sqrt(far), grow: 0, color: red(), alpha: 1, gravity: 9.8, drag: 0.5, shutter: 0.012 });
    }
    // a fist draws a little blood, not a spray of it
    if (power < 0.4) return;
    // what was behind them
    const through = d.clone();
    through.y -= 0.12;
    through.normalize();
    const wall = physics.raycast(point.clone().addScaledVector(d, 0.3), through, 2.6 + power * 1.6, SOLID_GROUPS);
    if (wall && wall.toi > 0.02) {
      const n = new THREE.Vector3(wall.normal.x, wall.normal.y, wall.normal.z);
      const upright = Math.abs(n.y) < 0.6;
      this.bloodDecal(new THREE.Vector3(wall.point.x, wall.point.y, wall.point.z), n, upright ? 0 : 1, (0.4 + Math.random() * 0.3) * (0.7 + power * 0.5), upright ? _UP : through);
    }
    // and the ground under and beyond them
    const n0 = Math.round(1 + power * 2);
    for (let i = 0; i < n0; i++) {
      const reach = i === 0 ? 0.15 : 0.5 + Math.random() * (0.8 + power * 1.4);
      const from = point.clone().addScaledVector(d, reach).add(rand().multiplyScalar(i === 0 ? 0.2 : 0.5));
      from.y = point.y + 0.1;
      const g = physics.raycast(from, _DOWN, 3, SOLID_GROUPS);
      if (!g || g.toi < 0.02) continue;
      const gn = new THREE.Vector3(g.normal.x, g.normal.y, g.normal.z);
      if (gn.y < 0.5) continue;
      this.bloodDecal(new THREE.Vector3(g.point.x, g.point.y, g.point.z), gn, i === 0 ? 2 : 0, (i === 0 ? 0.3 : 0.38) + Math.random() * 0.26 * power, d);
    }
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
    // (and how far the road's own surface stands over the ground that stops a body under it)
    this.blasts.liftAt = (x, z) => roadLift(world, x, z);
  }

  /** what the ground is at a spot, by the names strikes.ts knows (null: not said, or not ground) */
  groundKind: (x: number, z: number) => string | null = () => null;

  /** how far the view is thrown off by blasts just now (radians), for whoever holds the camera: see Blasts.shake */
  get shake() {
    return this.blasts.shake;
  }

  /**
   * A jeep that has been shot up: smoke off the bonnet, thicker the less it has left, and
   * flames in it once it is alight. Call every frame it should burn. A wreck that was seen to go up (see
   * `wrecked`) burns on for a while where it stands, and dies down to the smoke of a wreck.
   * @param fire it is alight, and about to go up
   * @param tilt how the car lies: its flames lean the way it leans
   * @param vel how it is moving: and trail behind it as it goes
   */
  engineSmoke(at: THREE.Vector3, state: { owed: number; fire?: Fire; blown?: number }, dt: number, fire: boolean, amount: number, tilt?: THREE.Quaternion, vel?: THREE.Vector3, burnt = false) {
    const since = state.blown === undefined ? Infinity : (performance.now() - state.blown) / 1000;
    // (how far a wreck's fire has settled from its fiercest to the steady one it keeps: one found burned already has)
    const settled = THREE.MathUtils.smoothstep(Math.min(since, CAR.burns), CAR.full, CAR.burns);
    // (how hard a wreck burns: all of it at first, then steadily for as long as it stands)
    const wreck = fire || !burnt ? 0 : THREE.MathUtils.lerp(1, CAR.steady, settled);
    if (fire || wreck > 0) {
      const f = this.fire.feed(state, at);
      // (alight, it burns the harder the nearer it is to going up; and whatever burns, catches over a second, not in a frame)
      const want = fire ? 0.55 + 0.45 * THREE.MathUtils.clamp((amount - 0.7) / 0.3, 0, 1) : wreck;
      f.strength = Math.min(want, f.strength + dt * 1.2);
      f.size = fire ? CAR.engine : THREE.MathUtils.lerp(CAR.wreck, CAR.low, settled);
      // (the black smoke of it is made below: of the flames' own smoke, only the wisps among them)
      f.smoke = 0.5;
      const up = _UP_OF.set(0, 1, 0);
      if (tilt) up.applyQuaternion(tilt);
      f.lean.set(up.x * 0.6 + WIND.x * WIND.lean, 0, up.z * 0.6 + WIND.z * WIND.lean);
      if (vel) f.lean.addScaledVector(vel, -0.06).setY(0);
      f.lean.clampLength(0, 0.9);
    }
    const burning = fire || wreck > 0.05;
    state.owed = Math.min(4, state.owed + dt * (4 + amount * 9) * (1 + wreck * 2));
    while (state.owed >= 1) {
      state.owed -= 1;
      const k = burning ? 0.05 + Math.random() * 0.06 : 0.16 + Math.random() * 0.12 - amount * 0.08;
      this.spawn({
        // (over the flames, where there are flames: the smoke of a burning car comes off the top of the fire, not out of the middle of it)
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.5, at.y + (burning ? 0.5 + wreck * 0.7 : 0), at.z + (Math.random() - 0.5) * 0.5),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.6 + 0.3, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6 + 0.2),
        max: 2 + Math.random() * 1.6 + amount * 1.5,
        size: 0.35,
        grow: 1.6 + amount * 1.6,
        color: new THREE.Color(k, k, k),
        alpha: 0.35 + amount * 0.35,
        gravity: -0.9,
        drag: 0.9,
        soft: burning ? 0.5 : 0,
      });
    }
  }

  /** A car has just gone up, and was seen to: its wreck burns from now (see `engineSmoke`). One found already burned out is cold. */
  wrecked(state: { owed: number; blown?: number }) {
    state.blown = performance.now();
    this.carWent = state.blown;
  }

  /**
   * A campfire: the flames that came with it, stood in the wood (see Flames); a spark now and then; and grey
   * smoke standing over it to be seen from a long way off. Call every frame it burns.
   * @param at the foot of the fire: the middle of its ring, at the ground
   * @param state the caller's own count of what is owed (each fire keeps its own pace), and its flames
   * @param life 1 burning well, down to 0 as it sinks to ash (or as it catches)
   * @param close near enough for its flames to be seen (far off, only its smoke is made)
   * @param turn how its ring is turned, radians: the flames that run along the logs lie along them
   * @param glow how bright it is at this moment, about 1 (whoever lights the ground from it says how its lamp flickers)
   */
  campfire(at: THREE.Vector3, state: { flame: number; smoke: number; fire?: Fire }, dt: number, life: number, close: boolean, turn = 0, glow = 1) {
    state.smoke = Math.min(3, state.smoke + dt * (1.6 + 3.2 * life));
    while (state.smoke >= 1) {
      state.smoke -= 1;
      const k = 0.1 + Math.random() * 0.08;
      this.spawn({
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.3, at.y + COLUMN.from + Math.random() * 0.3, at.z + (Math.random() - 0.5) * 0.3),
        // it climbs, and leans with the same wind the signal smoke leans with
        v: new THREE.Vector3(WIND.x + (Math.random() - 0.5) * 0.4, 1.3, WIND.z + (Math.random() - 0.5) * 0.4),
        max: 9 + Math.random() * 3,
        size: 0.45,
        grow: 9,
        color: new THREE.Color(k, k, k * 1.05),
        alpha: 0.42 + 0.26 * life,
        gravity: -2.2,
        drag: 0.6,
        soft: COLUMN.soft,
      });
    }
    if (!close) return;
    const f = this.fire.feed(state, at);
    f.strength = life;
    f.turn = turn;
    f.glow = glow;
    f.lean.set(WIND.x * WIND.lean, 0, WIND.z * WIND.lean);
    // a spark now and then, thrown up out of the wood
    state.flame = Math.min(2, state.flame + dt * 2.2 * life);
    while (state.flame >= 1) {
      state.flame -= 1;
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.2;
      this.spawn({
        p: new THREE.Vector3(at.x + Math.cos(a) * r, at.y + 0.5 + Math.random() * 0.4, at.z + Math.sin(a) * r),
        v: new THREE.Vector3((Math.random() - 0.5) * 1.1, 1.8 + Math.random() * 1.8, (Math.random() - 0.5) * 1.1),
        max: 0.7 + Math.random() * 0.8,
        size: 0.022,
        color: new THREE.Color(3, 1.4, 0.3),
        alpha: 1,
        gravity: 1.4,
        drag: 0.7,
        additive: true,
      });
    }
  }

  /** What a tyre throws up behind it: the colour of what it is on, more of it the faster it goes. */
  dust(at: THREE.Vector3, vel: THREE.Vector3, surface: string, amount: number, state: { owed: number }, dt: number) {
    state.owed = Math.min(3, state.owed + dt * amount * 11);
    while (state.owed >= 1) {
      state.owed -= 1;
      const c = new THREE.Color(SURF_DUST[surface as Surface] ?? 0x6f6448).multiplyScalar(0.9 + Math.random() * 0.25);
      this.spawn({
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.3, at.y + 0.1, at.z + (Math.random() - 0.5) * 0.3),
        v: new THREE.Vector3(vel.x * 0.25 + (Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.9, vel.z * 0.25 + (Math.random() - 0.5) * 1.2),
        max: 0.9 + Math.random() * 0.9,
        size: 0.4,
        grow: 2.2,
        color: c,
        alpha: surface === 'asphalt' ? 0.16 : 0.3,
        gravity: -0.2,
        drag: 1.6,
      });
    }
  }

  /**
   * Signal smoke: an orange column standing forty metres over a supply drop, to be seen
   * from across a valley. Call every frame it should burn.
   * @param state the caller's own count of how much smoke is owed (so each column keeps its own pace)
   */
  /** @param burning it is what burns that smokes (a wreck), not a flare: black, thicker, and it stands higher */
  signal(at: THREE.Vector3, state: { owed: number }, dt: number, burning = false) {
    state.owed = Math.min(3, state.owed + dt * (burning ? 7 : 5));
    while (state.owed >= 1) {
      state.owed -= 1;
      const k = 0.85 + Math.random() * 0.3;
      this.spawn({
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.3, at.y + 0.9, at.z + (Math.random() - 0.5) * 0.3),
        // it climbs, and leans a little with the wind as it goes
        v: new THREE.Vector3(0.5 + (Math.random() - 0.5) * 0.5, 1.4, 0.3 + (Math.random() - 0.5) * 0.5),
        max: (burning ? 10 : 7) + Math.random() * 2.5,
        size: burning ? 1.3 : 0.9,
        grow: burning ? 8 : 6.5,
        color: burning ? new THREE.Color(0.075 * k, 0.07 * k, 0.065 * k) : new THREE.Color(1.05 * k, 0.4 * k, 0.1 * k),
        alpha: burning ? 0.8 : 0.7,
        gravity: -3.3,
        drag: 0.58,
      });
    }
  }

  /**
   * A smoke grenade pouring (src/game/toys.ts): low, wide and thick, spreading from where it lies, and enough of it to
   * stand behind. @param age how long it has been pouring, seconds
   */
  smokeScreen(at: THREE.Vector3, state: { owed: number }, dt: number, age: number) {
    state.owed = Math.min(4, state.owed + dt * 11);
    while (state.owed >= 1) {
      state.owed -= 1;
      const a = Math.random() * Math.PI * 2, r = Math.min(7, 1 + age * 0.7) * Math.sqrt(Math.random()), k = 0.82 + Math.random() * 0.12;
      this.spawn({
        p: new THREE.Vector3(at.x + Math.cos(a) * r, at.y + 0.4 + Math.random() * 1.3, at.z + Math.sin(a) * r),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5),
        max: 13 + Math.random() * 5,
        size: 3,
        grow: 0.9,
        color: new THREE.Color(k, k, k * 0.97),
        alpha: 0.66,
        gravity: -0.12,
        drag: 0.6,
      });
    }
  }

  /** the thin smoke a flare leaves behind it */
  flareTrail(at: THREE.Vector3, state: { owed: number }, dt: number) {
    state.owed = Math.min(2, state.owed + dt * 9);
    while (state.owed >= 1) {
      state.owed -= 1;
      const k = 0.7 + Math.random() * 0.15;
      this.spawn({
        p: at.clone(),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3),
        max: 5 + Math.random() * 2,
        size: 0.5,
        grow: 0.7,
        color: new THREE.Color(k, k * 0.86, k * 0.84),
        alpha: 0.4,
        gravity: -0.05,
        drag: 0.4,
      });
    }
  }

  /** drops off an open wound: a few fall, and one lands */
  drip(from: THREE.Vector3) {
    for (let i = 0; i < 2; i++) {
      this.spawn({ p: from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1)), v: new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.4, (Math.random() - 0.5) * 0.3), max: 0.55, size: 0.028, grow: 0, color: new THREE.Color(0.5, 0.012, 0.008), alpha: 1, gravity: 9.8, drag: 0.2 });
    }
    const g = physics.raycast(from, _DOWN, 2.5, SOLID_GROUPS);
    if (!g || g.toi < 0.02) return;
    const gn = new THREE.Vector3(g.normal.x, g.normal.y, g.normal.z);
    if (gn.y > 0.5) this.bloodDecal(new THREE.Vector3(g.point.x + (Math.random() - 0.5) * 0.16, g.point.y, g.point.z + (Math.random() - 0.5) * 0.16), gn, 3, 0.15 + Math.random() * 0.13);
  }

  /** a pool spreading under a body */
  pool(x: number, y: number, z: number) {
    // (on what is under the place, however far down that is: with nothing found near, it was drawn where it was asked for, in the air)
    const g = physics.raycast({ x, y: y + 0.6, z }, _DOWN, 60, SOLID_GROUPS);
    if (!g || g.toi <= 0.02) return;
    this.bloodDecal(new THREE.Vector3(g.point.x, g.point.y, g.point.z), new THREE.Vector3(g.normal.x, g.normal.y, g.normal.z), 1, 0.95 + Math.random() * 0.3);
  }

  /**
   * @param along world direction the shape's "up" is turned toward (the way the blood was thrown); random if not given
   */
  private bloodDecal(point: THREE.Vector3, normal: THREE.Vector3, kind: BloodKind, size: number, along?: THREE.Vector3) {
    this._q.setFromUnitVectors(_Z, normal);
    let spin = Math.random() * Math.PI * 2;
    if (along) {
      // the plane's +Y after facing the normal, and where the throw direction falls on the surface
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this._q);
      const flat = along.clone().addScaledVector(normal, -along.dot(normal));
      if (flat.lengthSq() > 1e-4) {
        flat.normalize();
        spin = Math.atan2(new THREE.Vector3().crossVectors(up, flat).dot(normal), up.dot(flat)) + (Math.random() - 0.5) * 0.5;
      }
    }
    this._q.multiply(new THREE.Quaternion().setFromAxisAngle(_Z, spin));
    this._s.setScalar(size);
    this._m.compose(point.clone().addScaledVector(normal, 0.006), this._q, this._s);
    const i = this.bloodIdx;
    this.bloodIdx = (i + 1) % MAX_BLOOD;
    this.blood.setMatrixAt(i, this._m);
    this.bloodCell.setXY(i, BLOOD_CELL[kind][0], BLOOD_CELL[kind][1]);
    this.bloodBorn.setX(i, this.clock);
    this.blood.count = Math.min(MAX_BLOOD, this.blood.count + 1);
    this.blood.instanceMatrix.needsUpdate = true;
    this.bloodCell.needsUpdate = true;
    this.bloodBorn.needsUpdate = true;
  }

  /** blood gone out of sight is shrunk to nothing, so that the card draws none of it (once a second) */
  private sweepBlood() {
    let changed = false;
    const born = this.bloodBorn.array as Float32Array, mats = this.blood.instanceMatrix.array as Float32Array;
    for (let i = 0; i < this.blood.count; i++) {
      if (this.clock - born[i] < MARK_LIFE || (mats[i * 16] === 0 && mats[i * 16 + 5] === 0 && mats[i * 16 + 10] === 0)) continue;
      mats.fill(0, i * 16, i * 16 + 16);
      changed = true;
    }
    if (changed) this.blood.instanceMatrix.needsUpdate = true;
  }

  decal(point: THREE.Vector3, normal: THREE.Vector3, kind: HoleKind, attachTo?: THREE.Object3D, scale = 1) {
    const size = HOLE_SIZE[kind] * (0.85 + Math.random() * 0.35) * scale;
    this._q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    // wood splinters follow the (vertical) grain; others get a random spin
    const spin = kind === 'wood' ? 0 : Math.random() * Math.PI * 2;
    this._q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin));
    this._s.setScalar(size);
    this._m.compose(point.clone().addScaledVector(normal, 0.004), this._q, this._s);
    if (attachTo) {
      const hole = new THREE.Mesh(this.holeGeo, this.decalMats.get(kind)!);
      attachTo.updateMatrixWorld(true);
      hole.applyMatrix4(new THREE.Matrix4().copy(attachTo.matrixWorld).invert().multiply(this._m));
      hole.renderOrder = 3;
      attachTo.add(hole);
      // (a door's hinge that held nothing is kept out of the world until something hangs on it: see Door)
      if (!attachTo.parent) this.scene.add(attachTo);
      this.attached.push(hole);
      if (this.attached.length > 60) this.attached.shift()!.removeFromParent();
      return;
    }
    const d = this.decals.get(kind)!;
    d.mesh.setMatrixAt(d.idx, this._m);
    d.idx = (d.idx + 1) % MAX_DECALS;
    d.mesh.count = Math.min(MAX_DECALS, d.mesh.count + 1);
    d.mesh.instanceMatrix.needsUpdate = true;
  }

  /** A thread of smoke off something that smoulders. */
  wisp(p: THREE.Vector3) {
    this.spawn({ p, v: new THREE.Vector3((Math.random() - 0.5) * 0.03, 0.14 + Math.random() * 0.06, (Math.random() - 0.5) * 0.03), max: 1.2 + Math.random() * 0.5, size: 0.01, grow: 0.06, color: new THREE.Color(0.8, 0.8, 0.8), alpha: 0.14, gravity: -0.04, drag: 0.7 });
  }

  /** @param flame the flame is drawn here too, this long (somebody else's shot: the player's own gun carries its own) */
  /** @param smoke how much smoke, of what a shot seen from outside gives (1): the one firing is given a good deal less (see tryFire) */
  /** @param dark how little other light there is where it goes off (1 at night or down a bunker, 0 in the open at noon, when a shot lights nothing) */
  muzzle(worldPos: THREE.Vector3, dir: THREE.Vector3, big: boolean, suppressed = false, flame = 0, smoke = 1, dark = 1 - 0.8 * this.atmo.daylight.value) {
    if (!suppressed && flame > 0) {
      const f = this.flames[this.flame++ % this.flames.length];
      if (!f) return;
      f.root.position.copy(worldPos);
      f.root.lookAt(worldPos.x + dir.x, worldPos.y + dir.y, worldPos.z + dir.z);
      // (lookAt points +z at it; the flame goes down -z)
      f.root.rotateY(Math.PI);
      f.fire(flame);
    }
    // (the lamp, unless a blast brighter than a shot has it)
    if (!suppressed && this.blasts.glow.strength < (big ? 45 : 25)) {
      this.flashLight.position.copy(worldPos);
      this.flashLight.color.set(0xffc27a);
      this.flashLight.distance = 14;
      this.flashLight.intensity = (big ? 45 : 25) * (0.07 + 0.93 * dark * dark);
      this.flashT = 0.045;
      this.lampIs = 'shot';
    }
    // (its smoke: a jet that is gone in an eighth of a second, and two or three thin parcels the wind has: muzzle.ts)
    this.gas.puff(worldPos, dir, big ? 0.4 : 0.24, Math.min(1, smoke));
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
    this.cases.update(dt);
    // The lamp. A shot has it for a twentieth of a second; a blast for as long as it is brighter than a shot is,
    // dying away as the blast says, and no shot takes it from a blast that is brighter than the shot.
    const glow = this.blasts.glow, lamp = this.flashLight;
    if (this.flashT > 0 && (this.flashT -= dt) <= 0 && this.lampIs === 'shot') this.lampIs = null;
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
