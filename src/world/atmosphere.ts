// Sky, sun, image-based lighting, cascaded shadows and height fog.
//
// The sun direction is recovered from the HDRI itself (brightest texel) so the
// directional light always lines up with the sun in the sky. The sun is then
// clamped out of the environment map before PMREM filtering so direct light is
// not counted twice (once by the light, once by the IBL).

import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { GasPass } from './gas-pass';
import { assets } from '../core/assets';
import { LEAN, TOUCH } from '../core/device';
import { FAR_H, FAR_LAND, FAR_W, type FarFrom, type farLand } from './far-land';
import { HAZE_TINT, askSky, makeSky, type Sky } from './sky';
import { lampUniforms } from '../core/lamplight';
import { roomUniforms } from './room-light';
import { GREY_AIR, WEATHER_PARS, WET, WET_GROUND_PARS, WET_MIRROR, weatherUniforms } from './weather-paint';
import { type GasCloud, type GasZone } from '../sim/gas';

/** the sky paints the country past the draw distance (far-land.ts); a phone has its haze as it was, and `?nofar` shows anybody that */
export const FAR_COUNTRY = !TOUCH && !LEAN && !(import.meta.env?.DEV && new URLSearchParams(location.search).has('nofar'));

/** how thick the air itself is, to look through: three.js's own measure of it (what `FogExp2` is made with) */
export const AIR = 0.00076;
/** how fast the air thins with height (per metre): what the fog's lines are written with, and the lamps' glare (Lamps) */
export const AIR_FALL = 0.008;
/** the colour of the gas where the light is in it (linear, before the picture is finished) */
// (chlorine's: yellow and pale. Greener, a bank of it over a rise was a grassy hill from across the lake)
const GAS_COLOR = new THREE.Color(0.42, 0.4, 0.17);

/**
 * Night, as shares of what the day has: the moon for the sun (it stands where the sun stood:
 * the sky is a photograph, and the brightest thing in it is the one place a light can come
 * from), the sky's own light, the sky as it is seen, and the light that grass, leaves and
 * smoke carry baked into them. And the colours: of moonlight, of the low sun, of the air at night.
 */
const NIGHT = { sun: 0.1, sky: 0.09, back: 0.06, amb: 0.085 };
const MOON = new THREE.Color(0.6, 0.72, 1.0);
const LOW_SUN = new THREE.Color(1.0, 0.56, 0.3);
const NIGHT_AIR = new THREE.Color(0.018, 0.026, 0.046);
// Light scattered off nearby sunlit soil reaches even a level surface in shade.
const SHADE_RETURN = 0.34;
const SKY_FILL = new THREE.Color(0xb4d5ff).lerp(new THREE.Color(1.38, 1.02, 0.66), SHADE_RETURN);
const GROUND_BOUNCE = 2.65;

export type ShaderPatch = (shader: THREE.WebGLProgramParametersWithUniforms) => void;

/**
 * Anti-firefly: near-mirror surfaces (plastic bags, paint, glass, thin blades) turn
 * the HDR sun into sub-pixel specular spikes that bloom into flashes. A roughness
 * floor plus a cap on direct specular keeps highlights but kills the sparkle.
 */
export const antiFirefly: ShaderPatch = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, 0.3);')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.9));')
    // A single NaN/Inf MSAA sample (e.g. degenerate sub-pixel grass slivers) is
    // invisible on its own but the bloom mip chain smears it into a glowing orb.
    .replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\nif (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);\ngl_FragColor.rgb = clamp(gl_FragColor.rgb, vec3(0.0), vec3(32.0));',
    );
};

// (the sun's own turn, as three's cascades take it, and the eye seen from the sun: see Atmosphere.update)
const _grey = new THREE.Color(), _dark = new THREE.Color();
const _orient = new THREE.Matrix4(), _orientInv = new THREE.Matrix4();
const _ORIGIN = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0), _eye = new THREE.Vector3(), _place = new THREE.Vector3(), _dir = new THREE.Vector3();

/**
 * The frusta the sun's shadow maps are drawn through. Something meant to be drawn into the
 * shadow maps and nowhere else answers three's frustum test with "is it one of these?".
 * (Render layers cannot do it: the shadow pass tests an object's layers against the view
 * camera's, not the light's, so a layer the view leaves out is left out of the shadows too.)
 */
export const SHADOW_FRUSTA = new Set<THREE.Frustum | THREE.FrustumArray>();
/** which of the sun's cascades each of SHADOW_FRUSTA is (see castsInto) */
const CASCADE_OF = new Map<THREE.Frustum | THREE.FrustumArray, number>();
/** which cascade it is (0 the nearest), or undefined: no cascade's */
export const cascadeOf = (f: THREE.Frustum | THREE.FrustumArray) => CASCADE_OF.get(f);
/** the eye, the way it looks, how long the shadow of a man's height is now, and the depths each cascade is read at: kept by Atmosphere.update */
const SEEN = { eye: new THREE.Vector3(), fwd: new THREE.Vector3(), long: 10, lo: [] as number[], hi: [] as number[],
  /** across the view; and half its width as an angle, wider for the wider cascades (TURN) */
  right: new THREE.Vector3(1, 0, 0), sin: [] as number[], cos: [] as number[],
  /** toward the sun; how far across from the eye the widest map reaches (square to the sun), and how far toward and away from the sun its box goes */
  sun: new THREE.Vector3(0, 1, 0), across: Infinity, toward: Infinity, away: Infinity };
const _cast = new THREE.Vector3();

/** what flies, this frame: x, y, z and the ground's height under it, four numbers each (see flying) */
const FLYING: number[] = [];
/**
 * Something in the air at (x, y, z), the ground at `ground` under it: the cascade its shadow lies in is drawn this frame,
 * not in its turn. A helicopter's shadow lies far below and off to one side of it, in a wider cascade drawn every
 * second or fourth frame, and stepped as it flew (the owner, 2026-10-19: "the car shadows have been smoothed and fixed
 * but not the helicopter shadows"). Said every frame by whatever moves it.
 */
export function flying(x: number, y: number, z: number, ground: number) {
  FLYING.push(x, y, z, ground);
}

/**
 * How far past the sides of the view what is there is still drawn into each cascade, radians: the nearest is drawn every
 * frame, the wider ones every second and every fourth, and a turn of more than this between has them drawn again at
 * once (Atmosphere.update).
 */
const TURN = [0.05, 0.2, 0.42];
/** the ground's height at a place, for how far below a thing its shadow falls (said by the terrain; null: as if it stood on it) */
let under: ((x: number, z: number) => number) | null = null;
export const groundUnder = (f: typeof under) => void (under = f);

/**
 * Whether a thing `r` round `at` is to be drawn into this map of the sun's shadow: true for anything that is not one
 * of the cascades; for a cascade, whether the thing or its shadow can lie in the part of the view the cascade is read
 * at (its depths, its fade into the next included, as the shader reads them: CSMShader; and between the view's sides).
 * The cascades are round the eye and hold what is behind it and what is nearer or further than they are read at as
 * well: a body beside the eye was drawn into all three (2026-10-15), and of a village's rooms, wherever one stood,
 * every chair, stove and lamp within twenty metres, a hundred and more draws a frame, for shadows nobody saw (2026-12-27).
 */
export function castsInto(f: THREE.Frustum | THREE.FrustumArray, at: THREE.Vector3, r: number): boolean {
  const i = CASCADE_OF.get(f);
  if (i === undefined || !SEEN.hi.length) return true;
  // (development: every one of them drawn, as it was, to look for a shadow this leaves out)
  if (import.meta.env.DEV && (globalThis as { __castAll?: boolean }).__castAll) return true;
  // (from the thing along the sun's line to the ground under it, and half as far again and a man's height for ground that falls away: a ball round all of that)
  const above = under ? Math.max(0, at.y - under(at.x, at.z)) : r;
  const half = Math.min(250, (above * 1.5 + r + 2.2) / Math.max(SEEN.sun.y, 0.04)) / 2;
  const x = at.x - SEEN.sun.x * half - SEEN.eye.x, y = at.y - SEEN.sun.y * half - SEEN.eye.y, z = at.z - SEEN.sun.z * half - SEEN.eye.z;
  const R = r + half + (i ? 1.5 : 0);
  const deep = x * SEEN.fwd.x + y * SEEN.fwd.y + z * SEEN.fwd.z, slack = R + (i ? Math.sqrt(x * x + y * y + z * z) * Math.sin(TURN[i] ?? 0.42) : 0);
  if (deep + slack < SEEN.lo[i] || deep - slack > SEEN.hi[i]) return false;
  const aside = Math.abs(x * SEEN.right.x + y * SEEN.right.y + z * SEEN.right.z);
  return deep * SEEN.sin[i] - aside * SEEN.cos[i] >= -R;
}

const _one = new THREE.Vector3(), _ball = new THREE.Sphere();
/** whether any of these copies of a thing (their matrices, one after another), each `r` round and standing on its place, is to be drawn into this map: see castsInto */
export function anyCasts(f: THREE.Frustum | THREE.FrustumArray, matrices: ArrayLike<number>, count: number, r: number): boolean {
  for (let k = 0; k < count; k++) {
    _one.set(matrices[k * 16 + 12], matrices[k * 16 + 13] + r * 0.5, matrices[k * 16 + 14]);
    _ball.center.copy(_one);
    _ball.radius = r;
    if (f.intersectsSphere(_ball) && castsInto(f, _one, r)) return true;
  }
  return false;
}

/**
 * Whether something round `at`, `r` across, can throw a shadow into any of the sun's maps now: inside the widest one's
 * box, seen along the sun's line (a shadow lands straight along that line, so nothing to one side of the box falls in
 * it, however tall). True until the first frame. (2026-10-20: the ground's four hundred tiles were each tested against
 * every map drawn, every frame, wherever on the map they lay.)
 */
export function castsAnywhere(at: THREE.Vector3, r: number): boolean {
  if (!SEEN.hi.length) return true;
  _cast.subVectors(at, SEEN.eye);
  // (and ten metres more: a wider map is moved on by a few metres at a time, and its box is known as it was last drawn)
  const along = _cast.dot(SEEN.sun), across = SEEN.across + r + 10;
  return _cast.lengthSq() - along * along <= across * across && along <= SEEN.toward + r + 10 && along >= -(SEEN.away + r + 10);
}

/**
 * The way shadows fall across the ground from what throws them (level, of length one), and how far the shadow of a
 * man's height reaches that way now, metres: Infinity until the first frame.
 */
export function shadowFall(out: THREE.Vector3): number {
  out.set(-SEEN.sun.x, 0, -SEEN.sun.z);
  const l = out.length();
  if (l < 1e-6) out.set(0, 0, 0);
  else out.divideScalar(l);
  return SEEN.hi.length ? SEEN.long : Infinity;
}

let rankNext = 0;
/**
 * Two surfaces of one plane argue over every pixel, and move as the eye does (the owner, 2026-11-01: "clean up overlapping z index arguing"). The bunker's rooms are laid floor by
 * floor and wall by wall, and a thousand places have one finish lying in another's plane: each paint here is given a rank of its own, and the higher always wins. No shader is changed by it.
 */
export function ranked<T extends THREE.Material>(m: T): T {
  if (m.transparent) return m;
  rankNext = (rankNext % 14) + 1;
  m.polygonOffset = true;
  m.polygonOffsetFactor = -0.25 * rankNext;
  m.polygonOffsetUnits = -2 * rankNext;
  return m;
}

export class Atmosphere {
  sunDir = new THREE.Vector3(0.4, 0.7, 0.3).normalize();
  sunColor = new THREE.Color(1.16, 0.98, 0.74);
  private readonly bounce = new THREE.HemisphereLight(SKY_FILL, new THREE.Color(1, 0.92, 0.85).multiplyScalar(GROUND_BOUNCE), 0);
  private skyGain = 1;
  sunIntensity = 3.4;
  fogColor = new THREE.Color(0.62, 0.68, 0.74);
  /**
   * How much of the day's own light there is at this hour (1 by day, a few hundredths at
   * night). One object, handed as a uniform (`uDaylight`) to every shader that has light of
   * its own written into it and takes none from the lamps of the scene: the glow through
   * grass and leaves, the far trees' cards, smoke.
   */
  readonly daylight = { value: 1 };
  /** how far into the night it is: 0 by day, 1 at night */
  night = 0;
  /**
   * A light from nowhere, on everything alike and out unless something turns it up: an admin's night sight indoors
   * (see Game). It is no part of the hour's light and nothing that dims the hour dims it. (An ambient light is not
   * counted among the lights a shader is written for: turning it up makes no shader anew.)
   */
  readonly fill = new THREE.AmbientLight(0xffffff, 0);
  /**
   * What is left of the hour's light where the eye is, by what is over it: the gas, the
   * ground. Each that dims sets its own entry (1 and 1 when it does not).
   */
  cover: Record<string, { sun: number; sky: number }> = {};
  /** the sun's strength and colour and the sky's light as they are now, the hour and the cover both counted (the hands and the gun are lit by the same) */
  sunNow = 3.4;
  skyNow = 0.9;
  readonly sunTint = new THREE.Color(1, 0.95, 0.88);
  /**
   * The weather as it is where the eye is (src/game/weather.ts): how grey the sky, how thick the air, how wet what lies
   * open, how hard it rains, how near a storm is (0 to 1 each), and how bright a bolt is at
   * this moment, which way it is and its number.
   */
  readonly weather = { grey: 0, mist: 0, wet: 0, rain: 0, storm: 0, flash: 0, turn: 0, bolt: 0 };
  /** the air's colour as it is now */
  get air() { return (this.scene.fog as THREE.FogExp2).color; }
  /** the grey the world's own light was last made for, and that light */
  private litGrey = 0;
  private greyLight: THREE.WebGLRenderTarget | null = null;
  private makeLight: ((into: THREE.WebGLRenderTarget | null) => THREE.WebGLRenderTarget) | null = null;
  private asking = false;
  /** what the hour alone leaves: of the sun, the sky's light, the sky as seen, and the air's colour */
  private hour = { sun: 1, sky: 1, back: 1, air: new THREE.Color() };
  /** how low the sun stands (0..1): what the glow along the horizon is drawn by */
  private low = 0;
  private glow: THREE.Mesh | null = null;
  /** Every gas the world has: said before init, which writes them into every shader that takes fog. Each is drawn by the same lines. */
  gases: GasCloud[] = [];
  /**
   * The seconds gone by, as every shader that takes fog is told them: the gas drifts by them. They ride in on the
   * one number three.js hands to every such shader each frame by itself, the fog's `density`: the air's own
   * thickness never changes, so that is written into the shaders as a figure (AIR) and the number is free to
   * carry the time. A material that takes the fog's lines without being a fog material of three.js's own (the far
   * trees' cards) is handed this same object. Nothing else may read `scene.fog.density` as a thickness.
   */
  readonly seconds = { value: 0 };
  /** the works' gas (the first of them), for what asks only about that one: its loot, a trailer's shot of it */
  get gas(): GasZone | null {
    return this.gases[0] ?? null;
  }
  /** every gas's dome: out of sight where no gas is (src/game/modes.ts) */
  readonly gasDomes: THREE.Object3D[] = [];
  gasPass: GasPass | null = null;
  envMap!: THREE.Texture;
  private dome!: Sky;
  /** how brightly the sky itself is drawn at this hour: what a water mirrors (it lights the ground by less, `skyNow`) */
  get skySeen() {
    return this.dome.gain.value;
  }
  /** the sky as a light, sunny or grey as it is now: what the waters mirror */
  get skyLight() { return this.scene.environment!; }
  csm!: CSM;
  /** whether the sun's three shadow maps are drawn afresh: not for an eye shut in under the ground (src/game/underground.ts) */
  sunShadows(on: boolean) {
    this.csm.lights.forEach((l) => (l.shadow.autoUpdate = on));
  }
  private registered = new WeakSet<THREE.Material>();
  private frame = 0;
  /** the shape of the view the cascades were last cut for (width over height) */
  private aspect = 0;
  /** where the camera was, and which way it faced, when each cascade was last drawn */
  private drawn: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  /** the two wider cascades, round the eye: how far each reaches, and how far the eye may go before it is drawn again (see padCascades) */
  private round: ({ reach: number; pad: number } | undefined)[] = [];
  /** where each of those is now, seen from the sun (its middle, on whole texels) */
  private sunAt: THREE.Vector3[] = [];
  /** (development: the cascades fitted to the view as three fits them, as they were, to draw the same frame both ways: assets-src/_wf/me/shadow-ab.js) */
  fitToView = false;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {}

  /** what of the sky is sent for only once the game is up: the sharp picture of it (null: nothing, or it has been) */
  private later: (() => void) | null = null;
  /** The game is up: what was not worth making anybody wait for is sent for now. */
  afterBoot() {
    this.later?.();
    this.later = null;
  }

  /** makes the world's light of the sky, if `init` left it for later: before anything lit by it is drawn */
  lightUp = () => {};

  /**
   * @param asked the sky's shaders, asked for ahead (sky.ts, askSky)
   * @param later the light is left for `lightUp`. Every shader is written for it from the start, as the place it will be
   *   in is there; made at once, it held the page 0.8 s for a shader asked for a second before (2026-12-27).
   */
  async init(asked = askSky(this.renderer), later = false) {
    // (three small files, 420 KB waited for: the photograph was 1.4 MB before the start and 20 after it)
    const files = assets.manifest.hdri.afternoon!;
    this.skyGain = 0.88;
    this.sunDir.set(...files.sun).normalize();
    // Hold the light on level ground whatever height the sun is given.
    this.sunIntensity = 2.48 / Math.max(this.sunDir.y, 0.3);
    this.fogColor.setRGB(...files.horizon).multiplyScalar(this.skyGain).lerp(new THREE.Color(0.38, 0.51, 0.69), 0.68);
    const sc = this.sunColor, sky = (this.dome = await makeSky(this.renderer, files, this.fogColor.clone().multiplyScalar(1 / this.skyGain), new THREE.Vector3(sc.r * 1.51, sc.g * 1.32, sc.b * 1.03), asked, !TOUCH));
    const { pmrem, room } = asked;
    const make = () => {
      this.lightUp = () => {};
      const { texture } = pmrem.fromEquirectangular(sky.light.texture, room);
      // (kept for the first grey day, but on a phone, whose light only grows dimmer)
      if (sky.again) this.makeLight = (into) => (sky.again!(), pmrem.fromEquirectangular(sky.light.texture, into));
      else { pmrem.dispose(); sky.light.dispose(); }
      return texture;
    };
    if (later && room) {
      this.envMap = room.texture;
      this.lightUp = make;
    } else this.envMap = make();

    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.58;
    this.scene.background = null;
    this.scene.add(sky.dome);
    this.scene.fog = new THREE.FogExp2(this.fogColor.getHex(), AIR);
    (this.scene.fog as THREE.FogExp2).color.copy(this.fogColor);

    this.installFogChunks();
    this.makeGas();
    this.buildGlow();
    this.scene.add(this.fill, this.bounce);
    this.setHour(1, 0);

    this.csm = new CSM({
      camera: this.camera,
      parent: this.scene,
      cascades: 3,
      maxFar: 160,
      mode: 'practical',
      shadowMapSize: 2048,
      lightDirection: this.sunDir.clone().negate(),
      lightIntensity: this.sunIntensity,
      lightNear: 1,
      lightFar: 900,
      lightMargin: 160,
      shadowBias: -0.00003,
    });
    this.csm.fade = true;
    this.csm.lights.forEach((l, i) => {
      l.color.copy(this.sunColor);
      l.shadow.camera.layers.enable(2);
      l.shadow.radius = i === 0 ? 1.65 : 1.15;
      SHADOW_FRUSTA.add(l.shadow.getFrustum());
      CASCADE_OF.set(l.shadow.getFrustum(), i);
    });
    this.padCascades();
    this.leanMaps();
  }

  /**
   * The two wider cascades are centred on the eye, not on the slice of the view each covers (as three fits them):
   * square to the sun, each reaches round the eye as far as its slice does at its furthest corner, whichever way the
   * eye looks, and a few metres more. A map of one is as good after a turn as before it, and is drawn again only when
   * the eye has gone those few metres, or in its turn for what moves (see update). Fitted to the slice, a turn of a
   * few degrees left the map behind, so that in play, the view always turning, both were drawn every frame: 2 to 3 ms
   * of the card's frame at the crossroads (2026-10-15, frozen against drawn, the view turning). The view being wide,
   * the slice's own box was nearly as wide already: these are a few per cent wider, and the maps no softer to the eye.
   */
  /**
   * A cascade's map made here, before three makes it (2026-11-11): the same depths, which are all a shadow is read
   * from (three's shaders take the map's depth texture), with a picture of one byte a point beside them where three
   * hangs four. Nothing reads that picture, and every shadow drawn was written to it: 76 MB of the card for the
   * three cascades at ultra, counted on the card (progress/perf-pass/census.js), now 19.
   */
  private leanMaps() {
    for (const l of this.csm.lights) {
      const s = l.shadow;
      if (s.map) continue;
      const map = new THREE.WebGLRenderTarget(s.mapSize.x, s.mapSize.y, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
      // (the depths as three sets a soft shadow's: compared on the card itself)
      const depth = new THREE.DepthTexture(s.mapSize.x, s.mapSize.y, THREE.UnsignedIntType);
      depth.name = `${l.name}.shadowMap`;
      depth.format = THREE.DepthFormat;
      depth.compareFunction = THREE.LessEqualCompare;
      depth.minFilter = depth.magFilter = THREE.LinearFilter;
      map.depthTexture = depth;
      s.map = map;
      s.camera.updateProjectionMatrix();
    }
  }

  private padCascades() {
    const csm = this.csm, cam = this.camera;
    // (each map's own push off the surface, by the size of its points: one figure for all three stood every stone and
    // crate half a pace off its own shadow, 2026-12-27)
    const press = () => csm.lights.forEach((l) => { const c = l.shadow.camera; l.shadow.normalBias = Math.max(0.02, (1.6 * (c.right - c.left)) / l.shadow.mapSize.x); });
    csm.lights.forEach((l, i) => {
      if (i === 0) return;
      if (this.fitToView) {
        const c = l.shadow.camera;
        if (l.shadow.mapSize.x !== csm.shadowMapSize) {
          l.shadow.mapSize.set(csm.shadowMapSize, csm.shadowMapSize);
          l.shadow.map?.dispose();
          l.shadow.map = null;
        }
        c.left *= 1.08;
        c.right *= 1.08;
        c.top *= 1.08;
        c.bottom *= 1.08;
        c.updateProjectionMatrix();
        this.round[i] = undefined;
        return;
      }
      const v = csm.frustums[i].vertices;
      const reach = Math.max(...v.near.map((p) => p.length()), ...v.far.map((p) => p.length()));
      // (the margin three adds to a cascade for the fade between cascades, as it works it out)
      const far = Math.max(cam.far, csm.maxFar), depth = v.far[0].z / (far - cam.near);
      const margin = csm.fade ? 0.25 * depth * depth * (far - cam.near) : 0;
      const pad = i === 1 ? 1.5 : 4;
      const half = reach + margin / 2 + pad;
      const c = l.shadow.camera;
      // (wider than the slice's own box by about a fifth, the map is drawn bigger by as much: each of its texels is the
      // ground one was, and the shadows no softer; measured both ways, the same frozen frame, shadow-ab.js)
      const fitted = (c.right - c.left) * 1.08;
      const size = Math.min(4096, Math.ceil((csm.shadowMapSize * (2 * half)) / fitted / 16) * 16);
      if (l.shadow.mapSize.x !== size) {
        l.shadow.mapSize.set(size, size);
        l.shadow.map?.dispose();
        l.shadow.map = null;
      }
      c.left = c.bottom = -half;
      c.right = c.top = half;
      // (deep enough for everything within reach below the eye, with the sun's margin above it)
      c.far = Math.max(900, 2 * reach + csm.lightMargin + 50);
      c.updateProjectionMatrix();
      this.round[i] = { reach, pad };
    });
    press();
    this.drawn.length = 0;
  }

  /** Graphics option: shadow map resolution (per cascade) and how far from the camera shadows reach. */
  setShadows(size: number, far: number) {
    const csm = this.csm;
    if (csm.shadowMapSize !== size) {
      csm.shadowMapSize = size;
      for (const l of csm.lights) {
        l.shadow.mapSize.set(size, size);
        l.shadow.map?.dispose();
        l.shadow.map = null;
      }
    }
    // (the wider cascades' own sizes follow from it: see padCascades)
    csm.maxFar = far;
    csm.updateFrustums();
    this.padCascades();
  }

  /** The air takes its colour from the sky behind the hills. */
  private installFogChunks() {
    // (The weather goes to every paint of three's own that takes fog, told or not: those whose shader was written again
    // after `register` had none of the mist, and wrecks, cars, cows and stones stood sharp and black in a fog that hid the
    // hill behind them: the owner, 2026-12-28, "some objects are immune to fog?". three gives each paint a copy of these:
    // this one's copy is itself.)
    const W = weatherUniforms.uWeather.value;
    W.clone = () => W;
    for (const kind of Object.values(THREE.ShaderLib)) if (kind.uniforms.fogColor) kind.uniforms.uWeather = weatherUniforms.uWeather;
    const s = this.sunDir;
    const sc = this.sunColor;
    const vec3 = (x: number, y: number, z: number) => `vec3(${x.toFixed(5)}, ${y.toFixed(5)}, ${z.toFixed(5)})`;
    THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogWorldPos;
#endif`;
    THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vec4 fogWorld = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    fogWorld = batchingMatrix * fogWorld;
  #endif
  #ifdef USE_INSTANCING
    fogWorld = instanceMatrix * fogWorld;
  #endif
  fogWorld = modelMatrix * fogWorld;
  vFogWorldPos = fogWorld.xyz;
#endif`;
    THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;${WEATHER_PARS}
  varying vec3 vFogWorldPos;
  // (the camera's own, for where it stops drawing: see fog_fragment)
  uniform mat4 projectionMatrix;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  #define ATMO_SUN_DIR ${vec3(s.x, s.y, s.z)}
  #define ATMO_SUN_COLOR ${vec3(sc.r * 1.51, sc.g * 1.32, sc.b * 1.03)}
  #define ATMO_FALLOFF ${AIR_FALL}
  float atmoFogAmount( vec3 ro, vec3 rd, float dist ) {
    #ifdef FOG_EXP2
      // (not fogDensity: that number carries the seconds gone by, see Atmosphere.seconds)
      float a = ${AIR.toFixed(6)};
    #else
      float a = 1.0 / max( fogFar, 1.0 );
    #endif
    // (mist is the same air, thicker, lying higher, and begun at the eye)
    float mist = uWeather.y;
    a *= 1.0 + 6.0 * mist * mist;
    // Thin air above the valley, a little blue even between high ridges.
    float h = max(ro.y + 0.5 * dist * rd.y, -15.0);
    float density = mix(0.18, 0.6, mist) + mix(0.82, 0.4, mist) * exp(-h * ATMO_FALLOFF);
    float column = dist * mix(0.14 + 0.86 * smoothstep(35.0, 420.0, dist), 1.0, 0.7 * mist);
    return 1.0 - exp(-a * density * column);
  }
  vec3 atmoFogColor( vec3 rd ) {
    // A broad warm lobe catches the horizon below the sun. Night keeps its own tint.
    float mu = max(dot(rd, ATMO_SUN_DIR), 0.0);
    vec3 hue = mix(mix(${HAZE_TINT}, ATMO_SUN_COLOR, mu * mu), vec3(1.0), uWeather.x);
    // (and the sky's own depth behind a hill that stands up into it: what fades fades into the sky that is there, which
    // is a third as light twenty degrees up as at the horizon. Of one colour, a far wood was a pale cut-out on deep blue.)
    float lift = max(rd.y, 0.0);
    float deep = mix(mix(0.5, 0.29, smoothstep(0.08, 0.5, lift)), 1.0, exp(-lift * 10.0));
    return fogColor * mix(vec3(1.0), hue, smoothstep(0.035, 0.34, fogColor.g)) * mix(deep, 1.0, 0.8 * uWeather.x);
  }
  // What the last quarter of the way closes in: the sky itself as it is drawn there at this hour (its gain: setHour). The
  // air has a colour of its own by night and goes slower than the sky at dusk, and a far table-top stood cut out in it.
  vec3 atmoSkyColor( vec3 rd ) {
    float mu = max(dot(rd, ATMO_SUN_DIR), 0.0), lift = max(rd.y, 0.0);
    float day = clamp((fogColor.g - ${NIGHT_AIR.g}) / ${(this.fogColor.g - NIGHT_AIR.g).toFixed(5)}, 0.0, 1.0);
    float deep = mix(mix(0.5, 0.29, smoothstep(0.08, 0.5, lift)), 1.0, exp(-lift * 10.0));
    return mix(${vec3(this.fogColor.r, this.fogColor.g, this.fogColor.b)} * mix(${HAZE_TINT}, ATMO_SUN_COLOR, mu * mu) * deep * mix(${(NIGHT.back / this.skyGain).toFixed(5)}, 1.0, pow(day, 2.4)), fogColor, uWeather.x);
  }
#endif`;
    THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  {
    vec3 fogRay = vFogWorldPos - cameraPosition;
    float fogDist = length( fogRay );
    vec3 fogDir = fogRay / max( fogDist, 1e-4 );
    float fogAmt = atmoFogAmount( cameraPosition, fogDir, fogDist ), fogShut = 0.0;
    // (the draw distance, which is the camera's far: the last quarter of the way to it closes in haze, so that where
    // nothing more is drawn there is no edge. Not where the sky paints the country beyond it: far-land.ts)
    if ( ${FAR_COUNTRY ? 'false && ' : ''}projectionMatrix[ 3 ][ 3 ] < 0.5 ) {
      float drawFar = projectionMatrix[ 3 ][ 2 ] / ( projectionMatrix[ 2 ][ 2 ] + 1.0 );
      fogShut = smoothstep( drawFar * 0.72, drawFar * 0.97, fogDist );
    }
    vec3 extinction = fogAmt + fogAmt * (1.0 - fogAmt) * vec3(-0.13, 0.0, 0.16);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, atmoFogColor(fogDir), extinction);
    if ( fogShut > 0.0 ) gl_FragColor.rgb = mix(gl_FragColor.rgb, atmoSkyColor(fogDir), fogShut);
  }
#endif`;
  }

  /** the gas, drawn over the finished picture of the world (src/world/gas-pass.ts): none in a world with none, or none asked for */
  private makeGas() {
    if (!this.gases.length) return;
    this.gasPass = new GasPass(this.camera, this.gases, { sun: this.sunDir, colour: GAS_COLOR, dayAir: this.fogColor.r + this.fogColor.g + this.fogColor.b, air: AIR, airFall: AIR_FALL }, this.seconds, (this.scene.fog as THREE.FogExp2).color);
    this.gasDomes.push(...this.gasPass.marks);
  }

  /**
   * The country past the draw distance (far-land.ts): its picture made by a worker and handed to the sky.
   * @param from what it is made of (its arrays are the world's own, and are copied)
   * @param rock the ground's own uniform of its kinds' photographs (small ones give way to full ones in it)
   */
  farCountry(from: FarFrom, rock: { value: THREE.Texture | null }) {
    if (!FAR_COUNTRY) return;
    (this.dome.dome.material as THREE.ShaderMaterial).uniforms.tRock = rock;
    const worker = new Worker(new URL('./far-land.worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = (e) => console.warn('the far country', e.message);
    worker.onmessage = ({ data: { land: data, tops } }: MessageEvent<ReturnType<typeof farLand>>) => {
      worker.terminate();
      const t = new THREE.DataTexture(data, FAR_W, FAR_H, THREE.RGBAFormat, THREE.HalfFloatType), L = this.dome.land;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
      t.needsUpdate = true;
      const h = new THREE.DataTexture(tops[0], FAR_W, FAR_H, THREE.RedFormat, THREE.HalfFloatType);
      h.mipmaps = tops.map((d, l) => ({ data: d, width: FAR_W >> l, height: FAR_H >> l }));
      h.minFilter = THREE.NearestMipmapNearestFilter;
      h.magFilter = THREE.NearestFilter;
      h.wrapS = h.wrapT = THREE.MirroredRepeatWrapping;
      h.generateMipmaps = false;
      h.needsUpdate = true;
      L.tTops.value = h;
      let top = 0;
      for (let i = 3; i < data.length; i += 4) top = Math.max(top, THREE.DataUtils.fromHalfFloat(data[i]));
      L.tLand.value = t;
      L.uLandBox.value.set(FAR_LAND.x0, FAR_LAND.z0, 1 / (FAR_LAND.x1 - FAR_LAND.x0), 1 / (FAR_LAND.z1 - FAR_LAND.z0));
      L.uLandTop.value = top;
    };
    worker.postMessage(from);
  }

  private parts: THREE.IUniform | null = null;
  /**
   * Every lit material must go through here: CSM needs per-material uniforms and
   * custom shader patches must compose with it.
   */
  register(mat: THREE.Material, patch?: ShaderPatch, cacheKey?: string) {
    if (this.registered.has(mat)) return mat;
    this.registered.add(mat);
    if (!(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial && !(mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial && !(mat as THREE.MeshLambertMaterial).isMeshLambertMaterial && !(mat as THREE.MeshPhongMaterial).isMeshPhongMaterial) {
      return mat;
    }
    // (a thing throws its shadow with the side the sun is on as well as the far one. By three's rule it is the far side
    // alone, and that side of a stone sunk in the ground is under the ground: the shadow began a hand's breadth or a
    // pace away, and everything looked set down on air. The ground itself says otherwise: terrain.ts)
    if (mat.side === THREE.FrontSide) mat.shadowSide ??= THREE.DoubleSide;
    this.csm.setupMaterial(mat);
    const csmHook = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, r) => {
      csmHook.call(mat, shader, r);
      // (the depths the sun's maps part at are the same for every paint: one list for all of them, so that it is sent
      // to a shader once a drawing and not at each change of paint. See `numbers` in scripts/one-shader.ts.)
      shader.uniforms.CSM_cascades = this.parts ??= shader.uniforms.CSM_cascades;
      // (the hour, for whatever a patch writes into the shader that is light of its own)
      shader.uniforms.uDaylight = this.daylight;
      Object.assign(shader.uniforms, lampUniforms, roomUniforms, weatherUniforms);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDaylight;');
      patch?.(shader);
      antiFirefly(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `${WET}\n#include <emissivemap_fragment>`).replace('void main() {', `${WET_GROUND_PARS}void main() {`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${WET_MIRROR}`);
    };
    mat.customProgramCacheKey = () => 'csm|' + (cacheKey ?? '');
    return mat;
  }

  registerObject(obj: THREE.Object3D) {
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => this.register(m));
    });
  }

  /**
   * The hour.
   * @param light how much of the day's light there is: 1 by day, 0 at night
   * @param low how low the sun stands: 0 by day and by night, up to 1 in the middle of first light and of dusk
   */
  setHour(light: number, low: number) {
    const h = this.hour, L = THREE.MathUtils.lerp;
    this.night = 1 - light;
    // (the low sun is weaker as well as redder)
    h.sun = L(NIGHT.sun, 1, light) * (1 - 0.4 * low);
    h.sky = L(NIGHT.sky, 1, light);
    // (the sky goes sooner than the ground does: a bright noon sky over dim ground is no evening)
    h.back = L(NIGHT.back, this.skyGain, Math.pow(light, 2.4));
    this.low = low;
    this.daylight.value = L(NIGHT.amb, 1, light);
    this.sunTint.copy(MOON).lerp(this.sunColor, light).lerp(LOW_SUN, low * 0.75);
    h.air.copy(NIGHT_AIR).lerp(this.fogColor, light);
    // (and the air takes a little of the low sun's colour)
    h.air.r *= 1 + 0.22 * low;
    h.air.b *= 1 - 0.18 * low;
  }

  /** Puts the hour's light, less what is over the eye, on everything that carries it. */
  private applyLight() {
    const h = this.hour;
    let sun = h.sun, sky = h.sky;
    for (const k in this.cover) {
      sun *= this.cover[k].sun;
      sky *= this.cover[k].sky;
    }
    // (under cloud the sun is a glow with no shadows, and all there is comes from the sky. A camera opens up for such a day:
    // the sky itself goes nearly white and what lies under it can be seen. The heavier the rain, the darker)
    const W = this.weather, g = W.grey, dull = 1 - 0.2 * W.rain - 0.24 * W.storm;
    sun *= Math.pow(1 - 0.985 * g, 1.3);
    sky = sky * (1 + 1.75 * g) * dull + 1.1 * W.flash * (sky / Math.max(h.sky, 0.01));
    this.greyer(g);
    this.daylight.value = THREE.MathUtils.lerp(NIGHT.amb, 1, 1 - this.night) * (1 - 0.48 * g) * (1 - g + g * dull);
    this.sunNow = this.sunIntensity * sun;
    this.skyNow = (0.58 + 0.24 * this.night) * sky;
    this.bounce.intensity = 0.26 * sky * (1 - this.night) * (1 - 0.6 * g);
    for (const l of this.csm.lights) {
      l.intensity = this.sunNow;
      l.color.copy(this.sunTint);
    }
    this.scene.environmentIntensity = this.skyNow;
    // (a film may put a plain colour behind everything: then the sky is not drawn over it)
    this.dome.gain.value = h.back * (1 + g * (1.45 * dull - 1)) + (0.12 + 0.5 * h.back) * W.flash;
    const air = (this.scene.fog as THREE.FogExp2).color.copy(h.air);
    if (g > 0) air.lerp(_grey.copy(GREY_AIR).multiplyScalar(this.skyGain * dull * (1 - this.night)).add(_dark.setRGB(0.024, 0.028, 0.036).multiplyScalar(this.night)), g);
    if (W.flash > 0) air.addScalar(0.1 * W.flash);
    this.dome.bolt.set(W.turn, W.flash, W.bolt % 97);
    weatherUniforms.uWeather.value.set(g, W.mist, W.wet, W.rain);
    // (what the far country is lit by: the sun as a lit material has it, and the sky's own light)
    this.dome.land.uLandSun.value.copy(this.sunTint).multiplyScalar(this.sunNow / Math.PI);
    this.dome.land.uLandSky.value.copy(air).multiplyScalar(0.55 * this.skyNow);
    this.dome.dome.visible = !this.scene.background;
    if (this.glow) {
      this.glow.position.copy(this.camera.position);
      // (inside the draw distance, or the camera's far cuts it away)
      this.glow.scale.setScalar(Math.min(1, (this.camera.far * 0.9) / 1400));
      this.glow.visible = this.low > 0.01;
      (this.glow.material as THREE.ShaderMaterial).uniforms.uLow.value = this.low * (1 - 0.85 * g);
    }
    const dark = Math.max(0, this.night - 0.5) / 0.5;
    this.dome.night(dark * dark * (1 - g));
  }

  /** The sky and the light it gives turned grey: its files asked for at the first cloud, the light made again at each eighth of the way. */
  private greyer(g: number) {
    const f = assets.manifest.hdri.grey;
    if (!f || (g <= 0 && this.dome.grey.value <= 0)) return;
    if (!this.asking) {
      this.asking = true;
      void this.dome.greyFiles(f).then(() => (this.greyHere = true), () => undefined);
    }
    this.dome.grey.value = this.greyHere ? g : 0;
    const step = Math.round(this.dome.grey.value * 8) / 8;
    if (step === this.litGrey || !this.makeLight || !this.greyHere) return;
    this.litGrey = step;
    const now = this.dome.grey.value;
    this.dome.grey.value = step;
    this.greyLight = this.makeLight(this.greyLight);
    this.dome.grey.value = now;
    this.scene.environment = step > 0 ? this.greyLight.texture : this.envMap;
  }
  private greyHere = false;

  private buildGlow() {
    // The low sun's colour along the horizon, strongest toward where the sun is. (The sky is a
    // photograph and cannot be tinted: this is laid over it, behind everything else.)
    const sx = this.sunDir.x, sz = this.sunDir.z, sl = Math.hypot(sx, sz) || 1;
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(1400, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: { uLow: { value: 0 }, uSun: { value: new THREE.Vector2(sx / sl, sz / sl) } },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
          }`,
        fragmentShader: /* glsl */ `
          uniform float uLow;
          uniform vec2 uSun;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize( vDir );
            float toward = max( dot( normalize( d.xz + 1e-5 ), uSun ), 0.0 );
            float band = smoothstep( 0.42, 0.0, d.y ) * smoothstep( -0.12, 0.0, d.y );
            float a = uLow * band * ( 0.3 + 0.7 * toward * toward );
            vec3 c = mix( vec3( 1.0, 0.42, 0.14 ), vec3( 0.9, 0.5, 0.42 ), clamp( d.y * 3.0, 0.0, 1.0 ) );
            gl_FragColor = vec4( c * 0.85, a * 0.8 );
          }`,
      }),
    );
    glow.frustumCulled = false;
    glow.renderOrder = -9;
    glow.visible = false;
    this.scene.add(glow);
    this.glow = glow;
  }

  update() {
    this.applyLight();
    this.gasPass?.look();
    this.seconds.value = performance.now() / 1000;
    (this.scene.fog as THREE.FogExp2).density = this.seconds.value;
    // The cascades are cut from the shape of the view, and were cut once, when the game
    // started. Resize the window or go full screen and they went on covering the old shape:
    // on a screen that had become wider, nothing off to the sides was shadowed. (And started
    // in a window with no size yet, they covered nothing at all.)
    const shape = this.camera.aspect;
    if (shape > 0 && shape !== this.aspect) {
      this.aspect = shape;
      this.csm.updateFrustums();
      this.padCascades();
    }
    const csm = this.csm;
    csm.update();
    this.leanMaps();
    const cam = this.camera;
    // (what castsInto reads: the depths are the shader's own, with the fade on either side of each and twice over)
    {
      cam.getWorldPosition(SEEN.eye);
      cam.getWorldDirection(SEEN.fwd);
      SEEN.right.setFromMatrixColumn(cam.matrixWorld, 0).normalize();
      const wide = Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.getEffectiveFOV()) / 2) * cam.aspect);
      const d = csm.lightDirection, span = Math.min(cam.far, csm.maxFar) - cam.near;
      SEEN.long = Math.min(60, (2.2 * Math.hypot(d.x, d.z)) / Math.max(Math.abs(d.y), 0.04));
      for (let i = 0; i < csm.breaks.length; i++) {
        const a = csm.breaks[i - 1] ?? 0, b = csm.breaks[i], m = 0.25 * b * b;
        SEEN.lo[i] = (a - m) * span + cam.near;
        SEEN.hi[i] = (b + m) * span + cam.near;
        SEEN.sin[i] = Math.sin(wide + (TURN[i] ?? 0.42));
        SEEN.cos[i] = Math.cos(wide + (TURN[i] ?? 0.42));
      }
      // (each map's box: how far across from the eye it reaches at its corners, and along the sun's line toward it and away)
      SEEN.sun.copy(d).negate().normalize();
      SEEN.across = SEEN.toward = SEEN.away = 0;
      for (const l of csm.lights) {
        const c = l.shadow.camera;
        _cast.subVectors(c.position, SEEN.eye);
        const along = _cast.dot(SEEN.sun), off = Math.sqrt(Math.max(0, _cast.lengthSq() - along * along));
        SEEN.across = Math.max(SEEN.across, off + Math.SQRT2 * Math.max(Math.abs(c.left), Math.abs(c.right), Math.abs(c.top), Math.abs(c.bottom)));
        SEEN.toward = Math.max(SEEN.toward, along - c.near);
        SEEN.away = Math.max(SEEN.away, c.far - along);
      }
    }
    // (the two wider ones set round the eye, square to the sun, on whole texels of their maps so that what they
    // show does not crawl as the eye goes: see padCascades. Three's own sun turned as it turns it.)
    _orient.lookAt(_ORIGIN, csm.lightDirection, _UP);
    _orientInv.copy(_orient).invert();
    _eye.copy(cam.position).applyMatrix4(_orientInv);
    for (let i = 1; i < csm.lights.length && !this.fitToView; i++) {
      const l = csm.lights[i], c = l.shadow.camera, r = this.round[i];
      if (!r) continue;
      const texel = (c.right - c.left) / l.shadow.mapSize.x;
      const at = (this.sunAt[i] ??= new THREE.Vector3());
      at.set(Math.floor(_eye.x / texel) * texel, Math.floor(_eye.y / texel) * texel, _eye.z + r.reach + csm.lightMargin);
      _place.copy(at).applyMatrix4(_orient);
      l.position.copy(_place);
      l.target.position.copy(_place).add(csm.lightDirection);
    }
    // Shadows are the most expensive thing drawn: every caster again, once per cascade.
    // The nearest cascade is redrawn every frame. The two wider ones cover ground further
    // off, where a shadow a few frames old cannot be told from a fresh one, so they take
    // turns (for what moves in them): unless the eye has gone far enough to need them now.
    // Turning needs them no more than going: they are round the eye, and only what is far to the side or behind is left out (castsInto).
    this.frame++;
    cam.getWorldDirection(_dir);
    // (the cascades a flying thing's shadow lies in: where a line from it along the sun meets the ground under it, by
    // its depth in the view as the shader reads it)
    const ld = csm.lightDirection;
    let due = 0;
    // (development: as it was, for an A/B of what it costs: assets-src/_wf/me/replay.mjs --flip __noFlying)
    if ((globalThis as { __noFlying?: boolean }).__noFlying) FLYING.length = 0;
    for (let k = 0; k < FLYING.length; k += 4) {
      const up = FLYING[k + 1] - FLYING[k + 3], t = ld.y < -0.05 ? Math.max(0, up) / -ld.y : 0;
      const z = (FLYING[k] + ld.x * t - SEEN.eye.x) * SEEN.fwd.x + (FLYING[k + 3] - SEEN.eye.y) * SEEN.fwd.y + (FLYING[k + 2] + ld.z * t - SEEN.eye.z) * SEEN.fwd.z;
      for (let i = 0; i < SEEN.lo.length; i++) if (z + 12 >= SEEN.lo[i] && z - 12 <= SEEN.hi[i]) due |= 1 << i;
    }
    FLYING.length = 0;
    csm.lights.forEach((l, i) => {
      const s = l.shadow;
      s.autoUpdate = false;
      const drawn = (this.drawn[i] ??= { pos: new THREE.Vector3(Infinity, 0, 0), dir: new THREE.Vector3() });
      // (The nearest every frame. Drawn every other frame from 2026-10-18 for the frames it saved, everything that moved
      // near the eye, the eye's own body first, cast a shadow that stepped instead of moving: the owner, 2026-10-19,
      // "shadows now stutter really bad and no longer move smoothly. this change is not worht the save".)
      const near = false;
      const turn = i === 0 ? this.frame % 2 === 1 : i === 1 ? this.frame % 2 === 0 : this.frame % 4 === 1;
      const now = this.sunAt[i], r = this.round[i];
      // (development, as it was: fitted to the view, a turn of three or four degrees needed them drawn again)
      const gone = near
        ? drawn.pos.distanceToSquared(cam.position) > 1
        : this.fitToView
          ? drawn.pos.distanceToSquared(cam.position) > (i === 1 ? 0.5 : 4) || drawn.dir.dot(_dir) < (i === 1 ? 0.9986 : 0.9976)
          : !now || !r || Math.hypot(now.x - drawn.pos.x, now.y - drawn.pos.y) > r.pad * 0.9 || drawn.dir.dot(_dir) < Math.cos((TURN[i] ?? 0.42) * 0.9);
      if ((i === 0 && !near) || turn || gone || due & (1 << i) || !s.map) {
        s.needsUpdate = true;
        if (near || this.fitToView) {
          drawn.pos.copy(cam.position);
          drawn.dir.copy(_dir);
        } else {
          if (now) drawn.pos.copy(now);
          drawn.dir.copy(_dir);
        }
      }
    });
  }
}
