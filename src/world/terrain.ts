import * as THREE from 'three';
import { caveMouths, inMouth } from '../sim/pass';
import { assets } from '../core/assets';
import { TOUCH } from '../core/device';
import { physics } from '../core/physics';
import { SHADOW_FRUSTA, castsAnywhere, groundUnder, type Atmosphere } from './atmosphere';
import { GROUND_NORMAL, GROUND_PARS, GROUND_SAMPLE } from './ground-paint';
import { buildGround } from './ground-pictures';
import { Beyond } from './beyond';
import { MAX_WELLS, TERRAIN_AO, TERRAIN_NORMAL, TERRAIN_PARS, TERRAIN_SAMPLE, WELL_CUT, WELL_PARS } from './terrain-paint';
import { macroTexture } from './macro';
import { CRAG_MOSS, KINDS, KIND_NAMES, SNOW_GROUND, paintKind, type Ground, type Kind } from './ground';
import { NearGround } from './ground-fine';
import { COARSE_AT, groundWork, type GroundWork } from './ground-work';
import { snowUniforms, tellSnow } from './snow';
import { CELL, SNOW, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_X1, WORLD_Z0, WORLD_Z1, bunkerPlace, groundField, heightAt, idx, type World } from './worldgen';
import { frameToWorld, inWell, type Basement } from '../sim/basements';
import { BUNKER, bunkerAt, bunkerLocal } from '../sim/bunker';
import { WET_GROUND } from './weather-paint';

// The paint as it was: four layers, in the order of the splat's channels (grass, forest floor, rock, gravel), and
// the metres each was laid to a repeat. The paint as it is now has the kinds of src/world/ground.ts, each at the
// size its picture is in life (these four were laid a third to more than twice too large, which is half of why a
// stone in them was so easy to find again).
const LAYERS = ['leafy_grass', 'brown_mud_leaves_01', 'aerial_rocks_02', 'rocks_ground_02'];
const TILE = [3.2, 3.0, 6.0, 2.6];
const ARRAY_RES = 1024;
/**
 * The paint as it was before 2026-10-13 ("its very noticable its tiled an dugly and we need natural ground"): on a
 * development build with `?ground=old`, to photograph and to time the new against from the same eye. A phone is
 * given the old paint until the new has a lighter path of its own for it.
 */
export const OLD_PAINT = TOUCH || (!!import.meta.env?.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('ground') === 'old');

/**
 * How much of each place is desert (`World.sand`), at half the ground's measure, for the old paint: it has no kinds of
 * ground, and its splat laid grass in the canyon, drawn green on a phone and red on a computer. A third of a megabyte.
 */
function desertTex(world: World): THREE.DataTexture {
  const s = world.sand, w = Math.ceil(WORLD_NX / 2), h = Math.ceil(WORLD_NZ / 2), out = new Uint8Array(w * h);
  if (s) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[j * w + i] = s[(Math.min(WORLD_NZ - 1, j * 2) * WORLD_NX + Math.min(WORLD_NX - 1, i * 2)) * 4];
  const tex = new THREE.DataTexture(out, w, h, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Snow's picture, for where snow lies close to (SNOW_GROUND in src/world/ground.ts): one picture, made of the
 * set's three when somebody first goes near any snow, and not before. The two slopes of its relief; how bright each
 * point is against the picture's own mean (snow is given its colour by the ground's paint: this is only its
 * mottle); how open to the sky.
 */
async function buildSnow(set: { diff: string; nor: string; arm: string }): Promise<THREE.DataTexture> {
  const S = ARRAY_RES, canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const read = async (url: string) => {
    const img = await assets.image(url);
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(img, 0, 0, S, S);
    img.close();
    return ctx.getImageData(0, 0, S, S).data;
  };
  const data = new Uint8Array(S * S * 4);
  const diff = await read(set.diff);
  let mean = 0;
  for (let i = 0; i < S * S * 4; i += 4) mean += diff[i] * 0.3 + diff[i + 1] * 0.59 + diff[i + 2] * 0.11;
  mean /= S * S;
  for (let i = 0; i < S * S * 4; i += 4) data[i + 2] = Math.min(255, Math.max(0, 128 + (diff[i] * 0.3 + diff[i + 1] * 0.59 + diff[i + 2] * 0.11 - mean) * 4));
  const nor = await read(set.nor);
  for (let i = 0; i < S * S * 4; i += 4) {
    data[i] = nor[i];
    data[i + 1] = nor[i + 1];
  }
  const arm = await read(set.arm);
  for (let i = 0; i < S * S * 4; i += 4) data[i + 3] = arm[i];
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = assets.maxAnisotropy;
  t.needsUpdate = true;
  return t;
}

async function buildArray(urls: string[], srgb: boolean): Promise<THREE.DataArrayTexture> {
  const imgs = await Promise.all(urls.map((u) => assets.image(u)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ARRAY_RES;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(ARRAY_RES * ARRAY_RES * 4 * imgs.length);
  imgs.forEach((img, i) => {
    ctx.clearRect(0, 0, ARRAY_RES, ARRAY_RES);
    ctx.drawImage(img, 0, 0, ARRAY_RES, ARRAY_RES);
    data.set(ctx.getImageData(0, 0, ARRAY_RES, ARRAY_RES).data, i * ARRAY_RES * ARRAY_RES * 4);
    img.close();
  });
  const tex = new THREE.DataArrayTexture(data, ARRAY_RES, ARRAY_RES, imgs.length);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = assets.maxAnisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  // 16 MB per array: drop the CPU copy once it is on the GPU (smaller heap = cheaper GC)
  tex.onUpdate = () => {
    (tex.image as { data: Uint8Array | null }).data = null;
  };
  return tex;
}

/** a buffer's copy this side, let go once the card has it */
function letGo(this: THREE.BufferAttribute) {
  (this as unknown as { array: unknown }).array = null;
}

/** the world's net as the ground's shaders read it: its north-west corner and size in metres, its samples across and down */
export const worldUniforms = () => ({
  uWorld: { value: new THREE.Vector4(WORLD_X0, WORLD_Z0, WORLD_X1 - WORLD_X0, WORLD_Z1 - WORLD_Z0) },
  uWorldRes: { value: new THREE.Vector2(WORLD_NX, WORLD_NZ) },
});


/** runs of one shape's list of triangles, drawn at one go: how many bytes in each begins, how many corners each has, and how many runs there are (see `runs` in scripts/one-shader.ts) */
export interface Runs {
  starts: Int32Array;
  counts: Int32Array;
  n: number;
}
/** a tile of the ground: where it lies, and each fineness of it as a run of the list (`userData.lods`) */
type Tile = THREE.BufferGeometry;
const fine = (t: Tile) => (t.userData.lods as [number, number][])[(t.userData.lod as number | undefined) ?? 0];

const _shading: Tile[] = [];

export class Terrain {
  /** the ground, as a group of tiles */
  mesh!: THREE.Group;
  /** which tiles are drawn, by their corners in the world (null: all of them): a game cut down to a wager's arena draws only those within sight of it (arena/rules.ts, cutToArena) */
  only: ((x0: number, z0: number, x1: number, z1: number) => boolean) | null = null;
  heightTex!: THREE.DataTexture;
  /** the ground's own paint, for a lid laid over a hole in the ground (see where it is made) */
  lid: THREE.MeshStandardMaterial | null = null;
  /**
   * Where a basement's steps go down (src/sim/basements.ts), the ground is not drawn: each opening a turned
   * rectangle, its middle and its turn in `uWellA` (x, z, cos, sin), its half sizes in `uWellB`. Said by `openWells`
   * once the houses have been planned, which is after the ground is made.
   */
  readonly wells = {
    uWellA: { value: Array.from({ length: MAX_WELLS }, () => new THREE.Vector4()) },
    uWellB: { value: Array.from({ length: MAX_WELLS }, () => new THREE.Vector4()) },
    uWells: { value: 0 },
  };

  /**
   * the basements' open steps, and the mouths of the pass's caves (src/sim/pass.ts): not drawn, no grass within a
   * metre of them, and the ground's collider open there (see physics.holes)
   */
  openWells(list: Basement[], mouths: ReturnType<typeof caveMouths> = []) {
    // (And the bunker's stair where it comes up through the roof: the ground under the roof is drawn level with the
    // roof (see `seenGround`) and lay across the well, and the ground as it is dug came up through the top of the
    // flight, the owner 2026-10-19: "the lid of the bunker ... has a glitch where the stiars meet the surface".)
    const P = bunkerPlace(this.world), S = BUNKER.stair, f0 = BUNKER.hut.back + 0.5, f1 = S.foot + S.run + 0.5;
    const stair = P ? (() => { const [x, , z] = bunkerAt(P, 0, (f0 + f1) / 2); return { x, z, rot: P.rot, hx: S.half, hz: (f1 - f0) / 2 }; })() : null;
    if (stair) {
      this.wells.uWellA.value[0].set(stair.x, stair.z, Math.cos(stair.rot), Math.sin(stair.rot));
      this.wells.uWellB.value[0].set(stair.hx, stair.hz, 0, 0);
    }
    const o = stair ? 1 : 0, n = Math.min(list.length, MAX_WELLS - o);
    for (let i = 0; i < n; i++) {
      const b = list[i], w = b.well, [cx, cz] = frameToWorld(b, (w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2);
      this.wells.uWellA.value[o + i].set(cx, cz, Math.cos(b.rot), Math.sin(b.rot));
      this.wells.uWellB.value[o + i].set((w.x1 - w.x0) / 2, (w.z1 - w.z0) / 2, 0, 0);
    }
    const m = Math.min(mouths.length, MAX_WELLS - o - n);
    for (let k = 0; k < m; k++) {
      const q = mouths[k];
      this.wells.uWellA.value[o + n + k].set(q.x, q.z, Math.cos(q.rot), Math.sin(q.rot));
      this.wells.uWellB.value[o + n + k].set(q.hx, q.hz, 0, 0);
    }
    this.wells.uWells.value = o + n + m;
    const g = this.grassTex.image.data as Uint8Array;
    for (const b of list) {
      const [x0, z0, x1, z1] = b.box;
      for (let iz = Math.max(0, Math.floor((z0 - WORLD_Z0) / CELL) - 1); iz <= Math.min(WORLD_NZ - 1, Math.ceil((z1 - WORLD_Z0) / CELL) + 1); iz++)
        for (let ix = Math.max(0, Math.floor((x0 - WORLD_X0) / CELL) - 1); ix <= Math.min(WORLD_NX - 1, Math.ceil((x1 - WORLD_X0) / CELL) + 1); ix++)
          if (inWell([b], WORLD_X0 + ix * CELL, WORLD_Z0 + iz * CELL, 1)) g[idx(ix, iz)] = 0;
    }
    for (const q of mouths) {
      const r = Math.hypot(q.hx, q.hz) + 2;
      for (let iz = Math.max(0, Math.floor((q.z - r - WORLD_Z0) / CELL)); iz <= Math.min(WORLD_NZ - 1, Math.ceil((q.z + r - WORLD_Z0) / CELL)); iz++)
        for (let ix = Math.max(0, Math.floor((q.x - r - WORLD_X0) / CELL)); ix <= Math.min(WORLD_NX - 1, Math.ceil((q.x + r - WORLD_X0) / CELL)); ix++)
          if (inMouth([{ ...q, hx: q.hx + 1, hz: q.hz + 1 }], WORLD_X0 + ix * CELL, WORLD_Z0 + iz * CELL)) g[idx(ix, iz)] = 0;
    }
    this.grassTex.needsUpdate = true;
    const inStair = (x: number, z: number) => { if (!P) return false; const [r, f] = bunkerLocal(P, x, 0, z); return Math.abs(r) < S.half && f > f0 && f < f1; };
    physics.holes = (x, z) => inWell(list, x, z) || (mouths.length > 0 && inMouth(mouths, x, z)) || inStair(x, z);
  }
  splatTex!: THREE.DataTexture;
  grassTex!: THREE.DataTexture;
  macroTex!: THREE.DataTexture;
  /** what the ground is at each point of the net (src/world/ground.ts): reckoned when the ground is built */
  ground: Ground | null = null;
  /** the relief of the ground's pictures comes after the game is up: 'flat' until it has */
  relief: 'flat' | 'sharp' = 'flat';
  /** what a tile being drawn sets going, of the things that are not waited for before play (null: all of it has gone) */
  private later: ((tile: Tile, camera: THREE.Camera) => void) | null = null;

  constructor(private world: World, private atmo: Atmosphere) {}

  /** over when the ground stands whole: its shape, its kinds, its pictures (see `begin`) */
  laid: Promise<void> = Promise.resolve();

  /** all of it, waited for: for a page of its own that has nothing else to do meanwhile */
  async build(scene: THREE.Scene) {
    this.begin(scene);
    await this.laid;
  }

  /**
   * The ground begun: its paint, its collider and what the plants and the houses ask of it are there at once. What takes
   * long comes in behind, and `laid` is over when it has: the shape and the kinds (`work`: from the worker that reckons
   * them, or null: reckoned here) and the pictures. Until then nothing of it is drawn but a speck far under the map, which
   * is there so that the ground's shader, the longest of all to make, can be asked for in the meantime.
   */
  begin(scene: THREE.Scene, work: Promise<GroundWork | null> | null = null) {
    // (the world's net: NX samples across, west to east, and NZ down, north to south; X0 and Z0 its north-west corner)
    const NX = WORLD_NX, NZ = WORLD_NZ;
    const { heights, splat, grass } = this.world;
    // Where snow lies by place and not by height (src/world/snow.ts: about the fort and along its track, wherever
    // the world has them): told to every shader that asks where snow lies, before any of them is made.
    tellSnow(this.world);
    // (the kinds of ground, the shape, the grass the snow thins: ground-work.ts)
    const done = work ? work.then((w) => w ?? groundWork(this.world, !OLD_PAINT, this.only)) : Promise.resolve(groundWork(this.world, !OLD_PAINT, this.only));
    // --- data textures shared with grass / vegetation shaders
    const hf = new Float32Array(NX * NZ);
    hf.set(this.world.surface);
    this.heightTex = new THREE.DataTexture(hf, NX, NZ, THREE.RedFormat, THREE.FloatType);
    this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter;
    this.heightTex.needsUpdate = true;
    this.splatTex = new THREE.DataTexture(splat, NX, NZ, THREE.RGBAFormat);
    this.splatTex.magFilter = this.splatTex.minFilter = THREE.LinearFilter;
    this.splatTex.needsUpdate = true;
    this.grassTex = new THREE.DataTexture(grass, NX, NZ, THREE.RedFormat);
    this.grassTex.magFilter = this.grassTex.minFilter = THREE.LinearFilter;
    this.grassTex.needsUpdate = true;
    this.macroTex = macroTexture();

    const t = assets.manifest.textures;
    let uniforms: Record<string, THREE.IUniform>;
    /** what the paint is told when the kinds of ground are known, and the pictures it waits for */
    let told = (_: GroundWork) => {}, pictures: Promise<unknown>;
    if (OLD_PAINT) {
      const albedo = { value: null as THREE.Texture | null }, normals = { value: null as THREE.Texture | null }, arm = { value: null as THREE.Texture | null }, colour = { value: null as THREE.Texture | null };
      pictures = Promise.all([
        assets.image('assets/ground/colour.webp').then((img) => {
          const x = (colour.value = new THREE.Texture(img));
          x.colorSpace = THREE.SRGBColorSpace;
          x.flipY = x.generateMipmaps = false;
          x.minFilter = THREE.LinearFilter;
          x.needsUpdate = true;
          x.onUpdate = () => img.close();
        }),
        buildArray(LAYERS.map((l) => t[l].diff), true).then((x) => (albedo.value = x)),
        buildArray(LAYERS.map((l) => t[l].nor), false).then((x) => (normals.value = x)),
        buildArray(LAYERS.map((l) => t[l].arm), false).then((x) => (arm.value = x)),
      ]);
      uniforms = {
        tAlbedo: albedo,
        tNormal: normals,
        tArm: arm,
        tSplat: { value: this.splatTex },
        tDesert: { value: desertTex(this.world) },
        tGroundColour: colour,
        tMacro: { value: this.macroTex },
        uTile: { value: new THREE.Vector4(...TILE.map((v) => 1 / v)) },
        ...worldUniforms(),
        ...snowUniforms,
      };
    } else {
      // (the kinds of ground, and after them the one picture that is not a kind: the moss on the bank's slabs)
      if (KIND_NAMES.length !== 18) throw new Error('the paint reads eighteen kinds of ground, four to a picture of weights');
      const kinds: Kind[] = [...KIND_NAMES.map((k) => paintKind(k, t)), CRAG_MOSS];
      const made = buildGround(kinds, kinds.map((k) => t[k.tex]));
      pictures = made.laid.then(() => {
        this.means = Float32Array.from(kinds.flatMap((k, l) => made.mean[l].toArray().map((v, q) => v * k.tint[q])));
      });
      const picture = (data: Uint8Array, w: number, h: number) => {
        const tex = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, w, h, THREE.RGBAFormat);
        tex.magFilter = tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        return tex;
      };
      const kindsAt = 'ABCDE'.split('').map(() => ({ value: null as THREE.Texture | null }));
      const snowIs = new THREE.Vector4(...SNOW_GROUND.colour, 0);
      // What a snowy place's snow is like (`snowPicture`, src/world/snow.ts): the ruts and trodden lines on the
      // ways to the fort, the fort's foot, the hollows of the ground. Three pictures in one, each over its own
      // ground, read between their points. None in a world with no such place: the paint is then told of grounds
      // no bigger than nothing, and never looks.
      const ruts = { value: null as THREE.Texture | null }, picBox: { value: Float32Array } = { value: new Float32Array(16) }, picAt: { value: Float32Array } = { value: new Float32Array(16) }, wind = new THREE.Vector2();
      const leans = { value: null as THREE.Texture | null };
      told = ({ ground, snow: pic, lean }) => {
        const tex = new THREE.DataTexture(lean, NX, NZ, THREE.RGFormat, THREE.HalfFloatType);
        tex.minFilter = tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        leans.value = tex;
        ground.weights.forEach((w, i) => (kindsAt[i].value = picture(w, NX, NZ)));
        if (!pic) return;
        ruts.value = picture(pic.data, pic.w, pic.h);
        picBox.value = pic.box;
        picAt.value = pic.at;
        wind.set(pic.wind[0], pic.wind[1]);
      };
      uniforms = {
        ...snowUniforms,
        tRuts: ruts,
        uSnowPicBox: picBox,
        uSnowPicAt: picAt,
        uSnowWind: { value: wind },
        tColour: (this.photos = { value: made.colour }),
        tRelief: { value: made.loud },
        tReliefQuiet: { value: made.soft },
        tLean: leans,
        tKindsA: kindsAt[0],
        tKindsB: kindsAt[1],
        tKindsC: kindsAt[2],
        tKindsD: kindsAt[3],
        tKindsE: kindsAt[4],
        tMacro: { value: this.macroTex },
        tSnow: { value: null },
        uSnowIs: { value: snowIs },
        uLay: { value: kinds.map((k, l) => new THREE.Vector4(1 / k.size, k.far ?? 0.27, (k.sided ? 1 : 0) + (made.quiet[l] ? 2 : 0), made.place[l])) },
        ...worldUniforms(),
        uTint: { value: kinds.map((k) => new THREE.Vector3(...k.tint)) },
        uMean: { value: made.mean },
        uFlat: { value: made.flat },
      };
      // What is not waited for before play. The ground's pictures at their full size: sent for when the menu is up
      // (src/world/ground-pictures.ts). And snow's own picture: sent for when the eye first comes within
      // 140 m of ground high enough for snow to lie on (most who play never climb to it), or of ground it lies on
      // by place: the fort's and its track's, which is reckoned as high as that.
      assets.later(() => void made.sharpen().then(() => (this.relief = 'sharp'), (e) => console.warn('the ground left with its small pictures', e)));
      let snowAsked = false;
      this.later = (tile, camera) => {
        const box = tile.boundingBox;
        if (snowAsked || !box || (tile.userData.snowTop ?? box.max.y) < SNOW.from - 12 || box.distanceToPoint(camera.position) > 140) return;
        snowAsked = true;
        void buildSnow(t[SNOW_GROUND.tex]).then((tex) => {
          uniforms.tSnow.value = tex;
          snowIs.w = 1;
        }, (e) => console.warn('snow picture', e));
      };
    }
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    const paint = (shader: Parameters<Parameters<Atmosphere['register']>[1] & {}>[0]) => {
      Object.assign(shader.uniforms, uniforms, this.wells);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTerrainPos;\nvarying vec3 vTerrainNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvTerrainNormal = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `${WET_GROUND}#include <common>\n${OLD_PAINT ? TERRAIN_PARS : GROUND_PARS}\n${WELL_PARS}`)
        .replace('#include <clipping_planes_fragment>', `${WELL_CUT}\n#include <clipping_planes_fragment>`)
        .replace('#include <map_fragment>', OLD_PAINT ? TERRAIN_SAMPLE : GROUND_SAMPLE)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
        .replace('#include <normal_fragment_maps>', OLD_PAINT ? TERRAIN_NORMAL : GROUND_NORMAL)
        .replace('#include <aomap_fragment>', TERRAIN_AO);
    };
    // (a hill throws its shadow with its far side, as everything did: lit ground is not to be measured against itself)
    mat.shadowSide = THREE.BackSide;
    this.atmo.register(mat, paint, 'terrain');
    // The same paint for something laid level with the ground over a hole in it (the bunker's roof): drawn a hair
    // nearer the eye than it is, so that where the ground itself lies a finger under it the two do not flicker.
    this.lid = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
    // (one shader with the ground: it is the heaviest there is, and it was made twice; and its far side throws the shadow, as the ground's does)
    this.lid.shadowSide = THREE.BackSide;
    this.atmo.register(this.lid, paint, 'terrain');

    this.mesh = new THREE.Group();
    this.mesh.name = 'terrain';
    scene.add(this.mesh);
    const speck = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 1e-3, 1e-3, 0, 0]), 3)).setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)), mat);
    speck.position.y = -5000;
    speck.receiveShadow = speck.castShadow = true;
    // (in sight of every eye: only what the menu's eye sees is asked for at the start, and this lies under the map. The
    // ground's shader was asked for when the ground stood, ten seconds late, and the first picture waited for it alone, 2026-12-28)
    speck.frustumCulled = false;
    this.mesh.add(speck);
    this.laid = Promise.all([done.then((w) => {
      this.ground = w.ground;
      // (the houses may have cleared more of it since: what either has taken is gone)
      for (let i = 0; i < grass.length; i++) if (w.grass[i] < grass[i]) grass[i] = w.grass[i];
      this.grassTex.needsUpdate = true;
      told(w);
      this.stand(w, mat);
    }), pictures]).then(() => {
      this.mesh.remove(speck);
      speck.geometry.dispose();
    });

    // --- physics heightfield (column-major, rows along Z)
    const R = physics.R;
    const f = groundField(heights);
    groundUnder((x, z) => heightAt(heights, x, z));
    physics.ground = physics.addStatic(R.ColliderDesc.heightfield(f.rows, f.cols, f.heights, f.scale), 'grass', f.at);
  }

  /** each kind of ground's mean colour (linear), three by three, once its pictures are here: what the far country is painted with */
  means = new Float32Array(0);
  /** every kind of ground's photograph, one over another: the paint's own uniform, for the far country to read its rock from */
  photos: { value: THREE.Texture | null } = { value: null };

  /** the ground's pieces, of what has been reckoned (ground-work.ts) */
  private stand(w: GroundWork, mat: THREE.Material) {
    const posAttr = new THREE.BufferAttribute(w.pos, 3), nrmAttr = new THREE.BufferAttribute(w.nrm, 3), shared = new THREE.BufferAttribute(w.index, 1);
    // (the ground's corners, normals and triangles are let go this side once the card has them: nothing reads them
    // again, and a lost picture is a reload. Three times the ground, they were 94 MB of the page's memory kept for nothing.)
    for (const a of [posAttr, nrmAttr, shared]) a.onUpload(letGo);
    const shape = (box: THREE.Box3) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', posAttr);
      geo.setAttribute('normal', nrmAttr);
      geo.setIndex(shared);
      geo.boundingBox = box;
      geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      return geo;
    };
    this.tiles = w.tiles.map((q) => {
      const geo = shape(new THREE.Box3(new THREE.Vector3(q.x0, q.lo, q.z0), new THREE.Vector3(q.x1, q.hi, q.z1)));
      geo.userData.lods = q.lods;
      geo.userData.snowTop = q.snowTop;
      return geo;
    });
    // (One thing to draw in the picture and one in each of the sun's maps, whatever part of the ground is in sight: every
    // tile is a run of one list in one paint, and the card takes the runs of a drawing all together. Tile by tile, and
    // run by run where a whole square of them was in sight, the ground was 18 draws of the village's picture and 25 of
    // its shadows, a tenth of all the page had to say for a frame, 2026-12-27.)
    const box = new THREE.Box3();
    for (const t of this.tiles) box.union(t.boundingBox!);
    const whole = (this.whole = shape(box));
    const one = (shade: boolean) => {
      const n = this.tiles.length, runs: Runs = { starts: new Int32Array(n), counts: new Int32Array(n), n: 0 };
      const m = Object.assign(new THREE.Mesh(whole, mat), { runs });
      m.name = 'terrain';
      m.receiveShadow = true;
      m.castShadow = shade;
      m.matrixAutoUpdate = false;
      // drawn after everything else that is opaque: in a forest most of the ground is hidden behind
      // trunks, leaves and grass, and those pixels then skip the terrain's heavy shader entirely
      m.renderOrder = 5;
      m.intersectsFrustum = (f) => SHADOW_FRUSTA.has(f) === shade && this.lay(runs, f, shade ? this.casting : null);
      this.mesh.add(m);
      return m;
    };
    const seen = one(false);
    seen.onBeforeRender = (_r, _s, camera) => {
      if (this.later) for (const t of this.drawn) this.later(t, camera);
    };
    one(true);
    this.beyond = new Beyond(this.world.surface, mat);
    this.mesh.add(this.beyond.group);
    this.near = new NearGround(this.world, mat);
    this.mesh.add(this.near.group);
    this.desert = this.tiles.filter((t) => t.boundingBox!.max.x <= -1000);
    if (this.area) this.shown(this.area);
  }

  /** every tile */
  tiles: Tile[] = [];
  /** the country past the map's edge (none in a game cut down to a part of the map) */
  beyond: Beyond | null = null;
  /** the desert's tiles, and those of them drawn finer about the eye (ground-fine.ts) */
  private desert: Tile[] = [];
  near: NearGround | null = null;
  /** the tiles that can throw a shadow into any of the sun's maps now (null: not asked yet, any can) */
  private casting: Tile[] | null = null;
  /** the west's far tiles drawn coarser (see COARSE_AT); false, every tile is drawn fine, as the square's are */
  coarse = true;
  /** the tiles not drawn (see `shown`, `apart`) */
  private hidden = new Set<Tile>();
  private eye = new THREE.Vector3();
  /** the tiles of the picture as last laid, nearest first */
  private drawn: Tile[] = [];
  /** all of the ground as one shape, of which the runs are drawn */
  private whole!: THREE.BufferGeometry;
  private area: ((x0: number, z0: number, x1: number, z1: number) => boolean) | null = null;

  /** The tiles this frustum holds, as the runs to draw: those that lie one after another in the list as one. In the picture nearest first, so that a hill hides what is behind it before that is coloured. */
  private lay(runs: Runs, f: THREE.Frustum | THREE.FrustumArray, of: Tile[] | null): boolean {
    const shade = SHADOW_FRUSTA.has(f), into: Tile[] = shade ? _shading : this.drawn;
    into.length = 0;
    for (const t of of ?? this.tiles) if (!this.hidden.has(t) && !this.near?.stands.has(t) && f.intersectsSphere(t.boundingSphere!)) into.push(t);
    if (!shade) {
      for (const t of into) t.userData.away = t.boundingBox!.distanceToPoint(this.eye);
      into.sort((a, b) => a.userData.away - b.userData.away);
    }
    let n = 0;
    for (const t of into) {
      const [from, count] = fine(t);
      if (n && runs.starts[n - 1] + runs.counts[n - 1] * 4 === from * 4) runs.counts[n - 1] += count;
      else {
        runs.starts[n] = from * 4;
        runs.counts[n++] = count;
      }
    }
    runs.n = n;
    return n > 0;
  }

  /**
   * Only the tiles whose corners `area` takes are drawn (null: all of them): the Arena's page draws the ground about its
   * fort out to the hills round it, as `only` had it built (src/game/modes.ts). What stops a body is all of it still.
   */
  shown(area: ((x0: number, z0: number, x1: number, z1: number) => boolean) | null) {
    this.area = area;
    if (this.beyond) this.beyond.group.visible = !area && !this.only;
    this.hidden = new Set(this.tiles.filter((t) => {
      const b = t.boundingBox!;
      return area && !area(b.min.x, b.min.z, b.max.x, b.max.z);
    }));
  }

  /** one tile drawn by itself in a paint of its own (a trial of another ground: src/dev/ruins.ts) */
  apart(t: Tile, paint: THREE.Material) {
    const geo = new THREE.BufferGeometry(), like = this.whole;
    for (const k in like.attributes) geo.setAttribute(k, like.attributes[k]);
    geo.setIndex(like.index);
    geo.boundingBox = t.boundingBox;
    geo.boundingSphere = t.boundingSphere;
    geo.setDrawRange(...fine(t));
    const m = new THREE.Mesh(geo, paint);
    m.castShadow = m.receiveShadow = true;
    m.renderOrder = 5;
    this.hidden.add(t);
    this.mesh.add(m);
  }

  /** Where the eye is: how fine each of the west's tiles is drawn, by how far its nearest point is, and which tiles can shade anything now. */
  update(camera: THREE.Camera) {
    const c = this.eye.copy(camera.position), casting = (this.casting ??= []);
    casting.length = 0;
    if (this.beyond?.group.visible) this.beyond.update(c, (camera as THREE.PerspectiveCamera).far);
    if (!this.area && !this.only && this.coarse) this.near?.update(this.desert, c);
    for (const t of this.tiles) {
      const s = t.boundingSphere!;
      if (t.userData.lods.length > 1) {
        const d = this.coarse ? t.boundingBox!.distanceToPoint(c) : 0;
        t.userData.lod = d > COARSE_AT[1] ? 2 : d > COARSE_AT[0] ? 1 : 0;
      }
      if (castsAnywhere(s.center, s.radius)) casting.push(t);
    }
  }

  /** dominant surface for footsteps / bullet impacts */
  surfaceAt(x: number, z: number): 'grass' | 'dirt' | 'rock' | 'gravel' {
    const ix = Math.round((x - WORLD_X0) / CELL);
    const iz = Math.round((z - WORLD_Z0) / CELL);
    if (ix < 0 || iz < 0 || ix >= WORLD_NX || iz >= WORLD_NZ) return 'grass';
    // (by the kind of ground there is most of there: each kind answers as one of the four the game has sounds for)
    if (this.ground) return KINDS[KIND_NAMES[this.ground.underfoot[idx(ix, iz)]]].sound;
    const i = idx(ix, iz) * 4;
    const s = this.world.splat;
    let best = 0;
    for (let c = 1; c < 4; c++) if (s[i + c] > s[i + best]) best = c;
    return (['grass', 'dirt', 'rock', 'gravel'] as const)[best];
  }
}
