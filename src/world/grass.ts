// Each 4 m patch borrows one set of folded blades. The farther bands keep only
// the first roots, each drawn as a single triangle on the same terrain surface.

import * as THREE from 'three';
import { RNG } from '../core/noise';
import type { Atmosphere } from './atmosphere';
import { thinLight, wind } from './foliage';
import { KIND_NAMES, KINDS, PASTURE_SATURATION } from './ground';
import { worldUniforms, type Terrain } from './terrain';
import { CELL, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_X1, WORLD_Z0, WORLD_Z1, type Reeds } from './worldgen';

const PATCH = 4;
const BLADES = 8000;
interface GrassLevel {
  mesh: THREE.InstancedMesh;
  maxDist: number;
  count: number;
  /** share of the patch's blades drawn at this distance */
  frac: number;
  per: number;
}

export const grassUniforms = {
  uPlayer: { value: new THREE.Vector3(0, -1000, 0) },
  // The four nearest carcasses press the blades down so their legs remain visible.
  uPressed: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -1000, 0, 0)) },
};

// Both bands take the same prefix of roots. A ridge between the edges folds the near blade.
const NEAR_INDEX = [0, 1, 3, 0, 3, 2, 3, 1, 4, 2, 3, 5, 5, 3, 6, 3, 4, 6, 5, 6, 7];
const NEAR_SHAPE = [-0.5, 0, 0, 0.5, 0, 0, -0.5, 0.45, 0, 0, 0.45, 0.18,
  0.5, 0.45, 0, -0.5, 0.79, 0, 0.5, 0.79, 0, 0, 1, 0];
const FAR_SHAPE = [-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0];

function bladeGeometry(near = true): THREE.BufferGeometry {
  const rng = new RNG(777);
  const shape = near ? NEAR_SHAPE : FAR_SHAPE, faces = near ? NEAR_INDEX : [0, 1, 2];
  const vertsPer = shape.length / 3;
  const pos = new Float32Array(BLADES * vertsPer * 3);
  const blade = new Float32Array(BLADES * vertsPer * 4);
  const tuft = new Float32Array(blade.length);
  const index: number[] = [];
  // Four neighbouring sites are enough for a tuft. Share this search across all patches and frames.
  const n = 8, span = PATCH / n;
  const sites = Array.from({ length: n * n }, () => [rng.next() * 0.66 + 0.17, rng.next() * 0.66 + 0.17, rng.next()]);
  for (let b = 0; b < BLADES; b++) {
    const bx = rng.next() * PATCH, bz = rng.next() * PATCH;
    const x0 = Math.floor(bx / span - 0.5), z0 = Math.floor(bz / span - 0.5);
    let dx = 0, dz = 0, seed = 0, best = Infinity;
    for (let z = z0; z <= z0 + 1; z++) for (let x = x0; x <= x0 + 1; x++) {
      const site = sites[((z + n) % n) * n + (x + n) % n];
      const u = bx - (x + site[0]) * span, v = bz - (z + site[1]) * span;
      if (u * u + v * v >= best) continue;
      best = u * u + v * v;
      dx = u; dz = v; seed = site[2];
    }
    const base = b * vertsPer;
    const root = [bx, bz, rng.next(), rng.next()];
    const clump = [dx, dz, seed, (b + 0.5) / BLADES];
    pos.set(shape, base * 3);
    for (let i = 0; i < vertsPer; i++) {
      blade.set(root, (base + i) * 4);
      tuft.set(clump, (base + i) * 4);
    }
    for (const i of faces) index.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aBlade', new THREE.BufferAttribute(blade, 4));
  g.setAttribute('aTuft', new THREE.BufferAttribute(tuft, 4));
  // real normals are computed in the shader; the attribute keeps three from compiling a flat-shaded variant
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(PATCH / 2, 0.5, PATCH / 2), PATCH);
  return g;
}

// Untinted scan means in linear light. Apply the ground's current tint so the
// last band of blades doesn't leave a line when the pasture palette changes.
const SOIL = [
  [0.314, 0.232, 0.102], [0.156, 0.119, 0.048], [0.418, 0.298, 0.195], [0.286, 0.245, 0.114],
  [0.34, 0.219, 0.132], [0.172, 0.076, 0.035], [0.284, 0.17, 0.049], [0.103, 0.058, 0.028],
].map((rgb, k) => rgb.map((v, c) => v * KINDS[KIND_NAMES[k]].tint[c]));
const SOIL_W = Math.ceil(WORLD_NX / 2), SOIL_H = Math.ceil(WORLD_NZ / 2);
/** the ground's colour over the whole map, a point to every four metres (twice the light, to fill its eight bits) */
function soilPicture(terrain: Terrain) {
  const px = new Uint8Array(SOIL_W * SOIL_H * 4), [a, b] = terrain.ground!.weights;
  for (let j = 0; j < SOIL_H; j++) for (let i = 0; i < SOIL_W; i++) {
    const at = (j * 2 * WORLD_NX + i * 2) * 4, o = (j * SOIL_W + i) * 4;
    let sum = 0, r = 0, g = 0, l = 0;
    for (let k = 0; k < 8; k++) {
      const w = k < 4 ? a[at + k] : b[at + k - 4];
      if (!w) continue;
      sum += w; r += w * SOIL[k][0]; g += w * SOIL[k][1]; l += w * SOIL[k][2];
    }
    // (what is none of these, trodden earth or grit, counts as straw: a trace of lush in it had stood dark green blades on
    // a tan bank)
    const rest = Math.max(0, 255 - sum);
    sum += rest; r += rest * SOIL[2][0]; g += rest * SOIL[2][1]; l += rest * SOIL[2][2];
    const c = 510 / sum;
    px[o] = r * c; px[o + 1] = g * c; px[o + 2] = l * c; px[o + 3] = 255;
  }
  const t = new THREE.DataTexture(px, SOIL_W, SOIL_H);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class Grass {
  private levels: GrassLevel[] = [];
  private frustum = new THREE.Frustum();
  private sig = 0;
  private pv = new THREE.Matrix4();
  private box = new THREE.Box3();
  readonly radius = 50;
  private heights: Float32Array;
  private density = { value: 1 };
  private soil: THREE.DataTexture | null = null;

  /** the swamp's reed map (World.reeds), as the blades read it: grown tall where it says (see GRASS_BEGIN) */
  private reedTex: THREE.DataTexture;
  private reedBox: THREE.Vector4;

  constructor(private terrain: Terrain, private atmo: Atmosphere, heights: Float32Array, reeds?: Reeds) {
    this.heights = heights;
    const r = reeds ?? { x0: 0, z0: 0, cell: 1, nx: 1, nz: 1, data: new Uint8Array(1) };
    this.reedTex = new THREE.DataTexture(r.data, r.nx, r.nz, THREE.RedFormat);
    this.reedTex.magFilter = this.reedTex.minFilter = THREE.LinearFilter;
    this.reedTex.needsUpdate = true;
    this.reedBox = new THREE.Vector4(r.x0, r.z0, (r.nx - 1) * r.cell, (r.nz - 1) * r.cell);
  }

  build(scene: THREE.Scene) {
    const base = bladeGeometry(), one = bladeGeometry(false);
    const lv: [number, number][] = [
      // (folded blades only at one's feet: past five metres a blade is a sliver, and one triangle draws it)
      [5, 1],
      [10, 1],
      [19, 0.4],
      [42, 0.08],
      [this.radius, 0.03],
    ];
    const maxPatches = Math.ceil(((this.radius * 2) / PATCH + 2) ** 2);
    for (const [maxDist, frac] of lv) {
      const near = !this.levels.length, from = near ? base : one;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', from.getAttribute('position'));
      geo.setAttribute('aBlade', from.getAttribute('aBlade'));
      geo.setAttribute('aTuft', from.getAttribute('aTuft'));
      geo.setAttribute('normal', from.getAttribute('normal'));
      geo.setIndex(from.getIndex());
      geo.boundingSphere = base.boundingSphere;
      const mat = this.material();
      const mesh = new THREE.InstancedMesh(geo, mat, maxPatches);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.name = `grass:${this.levels.length}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      this.levels.push({ mesh, maxDist, count: 0, frac, per: near ? NEAR_INDEX.length : 3 });
    }
    this.setDensity(1);
  }

  /** Graphics option: how thick the grass is (1 = as built). */
  setDensity(k: number) {
    this.density.value = k;
    for (const l of this.levels) l.mesh.geometry.setDrawRange(0, Math.floor(BLADES * l.frac * k) * l.per);
  }

  private material() {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.7 });
    const t = this.terrain;
    this.soil ??= soilPicture(t);
    const uniforms = {
      tSoil: { value: this.soil },
      tHeight: { value: t.heightTex },
      tGrass: { value: t.grassTex },
      tMacro: { value: t.macroTex },
      tReed: { value: this.reedTex },
      uReedBox: { value: this.reedBox },
      ...worldUniforms(),
      uRadius: { value: this.radius },
      uDensity: this.density,
    };
    this.atmo.register(
      mat,
      (shader) => {
        Object.assign(shader.uniforms, uniforms, wind, grassUniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${GRASS_VERT_PARS}`)
          .replace('#include <beginnormal_vertex>', GRASS_NORMAL)
          .replace('#include <begin_vertex>', GRASS_BEGIN)
          .replace('#include <project_vertex>', GRASS_PROJECT)
          .replace('#include <worldpos_vertex>', GRASS_WORLDPOS)
          .replace('#include <fog_vertex>', GRASS_FOG);
        shader.fragmentShader = thinLight(shader.fragmentShader)
          .replace('#include <common>', '#include <common>\ncentroid varying vec4 vGrass;\nvarying float vGrassFar;')
          .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
normal = normalize(normal * (1.0 - 0.85 * vGrassFar) + viewMatrix[1].xyz * (0.62 + vGrassFar));`)
          .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
vec4 blade = clamp(vGrass, 0.0, 1.0);
diffuseColor.rgb *= blade.rgb;
float plantSky = 0.54 + 0.46 * blade.a;
vec3 plantThrough = vec3(0.39, 0.32, 0.12) * blade.a;`);
      },
      'grass',
    );
    return mat;
  }

  private shown = true;
  /** Graphics option: grass drawn at all (the owner, 2026-10-21: "make it a graphics ssetting to enable or disable it") */
  setShown(on: boolean) {
    this.shown = on;
    for (const l of this.levels) l.mesh.visible = on;
  }

  update(camera: THREE.Camera, player?: THREE.Vector3) {
    if (!this.shown) return;
    if (player) grassUniforms.uPlayer.value.copy(player);
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    for (const l of this.levels) l.count = 0;
    let sig = 0;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const r = this.radius;
    const x0 = Math.floor((cx - r) / PATCH) * PATCH;
    const z0 = Math.floor((cz - r) / PATCH) * PATCH;
    for (let pz = z0; pz <= cz + r; pz += PATCH) {
      for (let px = x0; px <= cx + r; px += PATCH) {
        const dx = Math.max(Math.abs(px + PATCH / 2 - cx) - PATCH / 2, 0);
        const dz = Math.max(Math.abs(pz + PATCH / 2 - cz) - PATCH / 2, 0);
        if (Math.hypot(dx, dz) > r) continue;
        if (px < WORLD_X0 || pz < WORLD_Z0 || px > WORLD_X1 - PATCH || pz > WORLD_Z1 - PATCH) continue;
        const h = this.sampleH(px + PATCH / 2, pz + PATCH / 2);
        // (How far it is from the eye, up included: from a helicopter the grass under it was drawn as thick as round
        // a pair of feet, 3 to 5 ms of the card's frame at 140 m (2026-10-15). Standing, the eye's height moves each
        // band out by a centimetre.)
        const d = Math.hypot(dx, dz, Math.max(0, Math.abs(cy - h) - 1));
        if (d > r) continue;
        // (and none where none grows: a road, a yard, rock, snow. Every blade there was worked out all the same, to
        // be drawn no taller than nothing)
        if (this.bare(px, pz)) continue;
        this.box.min.set(px, h - 2, pz);
        this.box.max.set(px + PATCH, h + 2, pz + PATCH);
        if (!this.frustum.intersectsBox(this.box)) continue;
        let lvl = this.levels[this.levels.length - 1];
        for (const l of this.levels) {
          if (d <= l.maxDist) {
            lvl = l;
            break;
          }
        }
        const arr = lvl.mesh.instanceMatrix.array as Float32Array;
        const o = lvl.count * 16;
        arr[o] = 1; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
        arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
        arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 1; arr[o + 11] = 0;
        arr[o + 12] = px; arr[o + 13] = 0; arr[o + 14] = pz; arr[o + 15] = 1;
        lvl.count++;
        sig = (Math.imul(sig, 31) + Math.imul(px, 73) + Math.imul(pz, 19) + this.levels.indexOf(lvl)) | 0;
      }
    }
    // the same patches at the same detail as last frame: nothing to send to the GPU
    if (sig === this.sig) return;
    this.sig = sig;
    for (const l of this.levels) {
      l.mesh.count = l.count;
      l.mesh.instanceMatrix.clearUpdateRanges();
      l.mesh.instanceMatrix.addUpdateRange(0, l.count * 16);
      l.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /**
   * Whether no blade of the patch can stand: the grass map, read as the shader reads it (blended between its
   * points), is under the least that grows (the shader's smoothstep(0.05, ...)) at every point it is read between.
   */
  private bare(px: number, pz: number) {
    const g = this.terrain.grassTex.image.data as Uint8Array;
    const i0 = Math.max(0, Math.floor((px - WORLD_X0) / CELL)), i1 = Math.min(WORLD_NX - 1, Math.ceil((px + PATCH - WORLD_X0) / CELL));
    const j0 = Math.max(0, Math.floor((pz - WORLD_Z0) / CELL)), j1 = Math.min(WORLD_NZ - 1, Math.ceil((pz + PATCH - WORLD_Z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (g[j * WORLD_NX + i] > 12) return false;
    return true;
  }

  private sampleH(x: number, z: number) {
    const ix = Math.min(WORLD_NX - 1, Math.max(0, Math.round((x - WORLD_X0) / CELL)));
    const iz = Math.min(WORLD_NZ - 1, Math.max(0, Math.round((z - WORLD_Z0) / CELL)));
    return this.heights[iz * WORLD_NX + ix];
  }
}

const GRASS_VERT_PARS = /* glsl */ `
attribute vec4 aBlade;
attribute vec4 aTuft;
uniform float uDensity;
uniform sampler2D tHeight;
uniform sampler2D tGrass;
uniform sampler2D tSoil;
uniform sampler2D tMacro;
// (the swamp's reeds, and the box they are mapped over: its corner and size in metres)
uniform sampler2D tReed;
uniform vec4 uReedBox;
// (the world's north-west corner and size in metres; its samples across and down; metres between samples)
uniform vec4 uWorld;
uniform vec2 uWorldRes;
#define GRASS_CELL ${CELL.toFixed(1)}
uniform float uRadius;
uniform float uTime;
uniform vec3 uWindDir;
uniform float uWindStrength;
uniform vec3 uPlayer;
uniform vec4 uPressed[4];
centroid varying vec4 vGrass;
varying float vGrassFar;
vec3 gWorld;
vec3 gNormal;

float hAt(ivec2 c) {
  c = clamp(c, ivec2(0), ivec2(uWorldRes) - 1);
  return texelFetch(tHeight, c, 0).r;
}
// same triangulation as the terrain mesh / physics heightfield
float terrainH(vec2 p) {
  vec2 g = (p - uWorld.xy) / GRASS_CELL;
  vec2 i = floor(g);
  vec2 f = g - i;
  ivec2 c = ivec2(i);
  float h00 = hAt(c), h10 = hAt(c + ivec2(1, 0)), h01 = hAt(c + ivec2(0, 1)), h11 = hAt(c + ivec2(1, 1));
  if (f.x + f.y <= 1.0) return h00 + (h10 - h00) * f.x + (h01 - h00) * f.y;
  return h11 + (h01 - h11) * (1.0 - f.x) + (h10 - h11) * (1.0 - f.y);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`;

const GRASS_BEGIN = /* glsl */ `
vec3 transformed;
{
  vec2 patchO = instanceMatrix[3].xz;
  float tile = fract(dot(patchO, vec2(0.1031, 0.0719)));
  vec2 flipTile = 2.0 * step(vec2(0.5), fract(vec2(tile, tile * 5.0))) - 1.0;
  vec2 wp = patchO + 2.0 + flipTile * (aBlade.xy - 2.0);
  vec2 offset = aTuft.xy * flipTile;
  float family = fract(aTuft.z + tile);
  float vigour = fract(13.7 * family);
  float r1 = fract(aBlade.z + tile), r2 = fract(aBlade.w + tile * 3.7);
  vec2 uvW = ((wp - uWorld.xy) / GRASS_CELL + 0.5) / uWorldRes;
  float density = texture2D(tGrass, uvW).r;
  float wood = 1.0 - smoothstep(0.32, 0.62, density);
  float core = 1.0 - smoothstep(0.004, 0.066, dot(offset, offset));
  float keep = mix(smoothstep(0.04, 0.55, density) * (0.74 + 0.5 * core), density * ( 0.3 + 3.1 * core * step(0.5, vigour)), wood);
  float reed = 0.0, cattail = 0.0;
  vec2 ruv = (wp - uReedBox.xy) / max(uReedBox.zw, vec2(0.001));
  if (all(greaterThan(ruv, vec2(0.0))) && all(lessThan(ruv, vec2(1.0)))) {
    reed = smoothstep(0.12, 0.5, texture2D(tReed, ruv).r);
    if (reed > 0.05) {
      vec2 cell = floor(wp / 1.6);
      vec2 cen = (cell + 0.2 + 0.6 * vec2(hash12(cell * 3.1 + 1.7), hash12(cell * 5.3 - 2.9))) * 1.6;
      offset = wp - cen;
      family = hash12(cell + 9.1);
      keep = 0.14 * step(family, 0.8) * step(length(offset), 0.32 + 0.3 * hash12(cell - 4.4));
      cattail = step(0.86, r1);
    }
  }
  // Cull before the four height taps, both macro taps, wind and contact tests.
  bool marsh = reed > 0.05;
  if (r2 >= keep || (!marsh && density <= 0.05)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float baseY = terrainH(wp);
  float dist = length(vec3(wp.x - cameraPosition.x, max(0.0, abs(cameraPosition.y - baseY) - 1.0), wp.y - cameraPosition.z));
  float farK = smoothstep(0.32 * uRadius, uRadius, dist);
  float edge = 1.0 - smoothstep(0.51 * uRadius, uRadius, dist);
  // Each patch changes mesh after its last surplus blade has shrunk away.
  float rank = aTuft.w / max(uDensity, 0.001);
  float feet = smoothstep(6.0, 10.0, dist), first = smoothstep(12.0, 19.0, dist), last = smoothstep(28.0, 42.0, dist);
  float fade = 1.0 - smoothstep(0.0, 1.0, farK * farK * 1.5 + fract(r1 + r2) - 1.0);
  if (rank > 0.4) fade *= 1.0 - feet;
  else if (rank > 0.08) fade *= 1.0 - first;
  else if (rank > 0.03) fade *= 1.0 - last;
  if (fade * edge <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 macro = texture2D(tMacro, wp / 190.0).rgb;
  vec3 fine = texture2D(tMacro, wp / 37.0).rgb;
  float dry = smoothstep(0.24, 0.83, macro.r);
  float lush = smoothstep(0.27, 0.73, macro.g * 0.66 + fine.g * 0.34);
  // On a dry rise the weaker clumps give out first, leaving islands of exposed turf.
  if (!marsh && lush + 0.29 * vigour + 0.08 * core < 0.05 + 0.13 * dry) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float soft = step(0.50, family) * (1.0 - step(0.86, family));
  float seed = step(0.80, family) * step(0.90, r1) * step(0.60, density);
  float dead = step(r1, 0.045 + 0.21 * dry + 0.045 * wood);
  float stem = seed;
  float tall = (0.12 + 0.14 * r1 + 0.03 * soft) * (0.50 + 0.63 * lush) * (0.71 + 0.30 * core + 0.20 * vigour);
  float hgt = mix(min(0.425, tall), 0.30 + 0.16 * vigour, seed);
  hgt *= (1.0 - 0.45 * wood) * (1.0 - 0.25 * dead) * smoothstep(0.05, 0.36, density);
  float wid = mix(0.0065, 0.011, soft) * (0.84 + 0.33 * r1);
  if (marsh) {
    stem = cattail;
    hgt = (0.85 + 0.8 * r1 + 0.45 * cattail) * (0.65 + 0.35 * reed);
    wid = mix(0.05 + 0.035 * r1, 0.018, stem);
  } else {
    wid = mix(wid, 0.0036, stem);
  }
  float pressed = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 q = uPressed[i];
    if (q.w > 0.0 && abs(q.y - baseY) < 1.5)
      pressed = max(pressed, 1.0 - smoothstep(q.w * 0.55, q.w, length(wp - q.xz)));
  }
  hgt *= (1.0 - 0.8 * pressed) * fade * (marsh ? 1.0 - smoothstep(0.72 * uRadius, uRadius, dist) : edge);
  // (never thinner than a pixel, or a far blade is there in one frame and gone in the next)
  wid = max(wid * (1.0 + 0.7 * feet + 0.9 * first + 0.75 * last), dist * 0.0016) * fade;
  float t = position.y;
  if (stem > 0.5 && t > 0.0 && t < 1.0) t = t < 0.6 ? 0.72 : 0.86;
  float ang = 6.2831853 * fract(vigour + r2 * 2.31 + r1 * 0.37);
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 side = vec2(dir.y, -dir.x);
  float run = dot(wp, uWindDir.xz);
  float front = sin(run * 0.51 - uTime * 2.45 + macro.b * 4.0 + fine.r * 1.5);
  float gust = smoothstep(-0.23, 0.96, front) * (0.55 + 0.45 * sin(run * 0.13 - uTime * 0.63));
  float blow = uWindStrength * (0.11 + 0.59 * gust) * (1.0 - 0.63 * wood);
  vec2 lean = vec2(family - 0.5, vigour - 0.5) * 0.56 + offset * 1.13 + dir * (0.15 + wood * 0.38 + dead * 0.27);
  if (marsh) lean = offset * 1.32 + dir * (0.21 + 0.51 * r1);
  lean = (lean + uWindDir.xz * blow) * (1.0 - 0.6 * stem);
  // (a seeding stalk carries its head over to one side)
  if (!marsh) lean += dir * (0.42 + 0.3 * r2) * stem;
  vec2 away = wp - uPlayer.xz;
  float pd = length(away);
  float push = (1.0 - smoothstep(0.25, 1.1, pd)) * step(abs(uPlayer.y - baseY), 2.5);
  lean = mix(lean, 1.55 * away / max(pd, 0.001), push);
  float curl = min(dot(lean, lean) * 0.29, 0.74);
  float head = stem * smoothstep(0.72, 0.86, t);
  float taper = mix(1.0 - 0.78 * t, 1.0 - 0.85 * t * t, float(marsh));
  float width = wid * mix(taper, 1.0 + head * (marsh ? 1.72 : 0.9), stem);
  vec2 arc = lean * (0.77 * hgt * t * t);
  vec2 xz = wp + arc + width * (side * position.x + dir * position.z);
  gWorld = vec3(xz.x, baseY + hgt * t * (1.0 - curl * t * t), xz.y);
  transformed = gWorld;
  // The folded faces turn differently into a low sun. The tip follows the tangent to the bent stem.
  vec2 face = dir + side * (position.x * 0.86);
  vec3 normalBlade = vec3(face.x * (1.0 - 3.0 * curl * t * t), -1.54 * t * dot(face, lean), face.y * (1.0 - 3.0 * curl * t * t));
  gNormal = normalBlade;
  vGrassFar = farK;
  vec3 soil = texture2D(tSoil, uvW * vec2(${(WORLD_NX / 2 / SOIL_W).toFixed(6)}, ${(WORLD_NZ / 2 / SOIL_H).toFixed(6)})).rgb * 0.5;
  soil *= 1.0 + 0.26 * (macro.g - 0.5) + 0.16 * (fine.b - 0.5);
  float cured = smoothstep(0.16, 0.84, 0.45 * dry + 0.35 * fine.g + 0.2 * family + 0.26 * (fine.b - 0.5));
  vec3 meadow = mix(soil, mix(vec3(0.132, 0.156, 0.066), vec3(0.27, 0.239, 0.146), cured), 0.43);
  vec3 bladeCol = meadow * mix(vec3(1.06, 1.02, 0.94), vec3(0.88, 0.98, 0.93), soft);
  bladeCol *= (0.75 + 0.41 * vigour + 0.14 * r1) * (0.85 + 0.30 * macro.g);
  bladeCol = mix(bladeCol, vec3(0.267, 0.221, 0.142), dead);
  bladeCol = mix(bladeCol, vec3(0.27, 0.224, 0.132), head);
  bladeCol *= mix(vec3(1.0), vec3(0.74, 0.78, 0.72), wood);
  if (marsh) {
    bladeCol = mix(vec3(0.083, 0.162, 0.046), vec3(0.32, 0.264, 0.09), clamp(family * 0.76 + 0.42 * r1, 0.0, 1.0));
    bladeCol = mix(bladeCol, vec3(0.116, 0.049, 0.017), head);
  }
  // (where it stands thin each blade is seen against the bare earth: in the earth's own colour, or it is a black spike)
  if (!marsh) bladeCol = mix(bladeCol, soil, 0.6 * (1.0 - smoothstep(0.22, 0.62, density)) * (1.0 - head));
  bladeCol *= (0.56 + 0.86 * t) * (1.0 + 0.29 * blow * t);
  if (!marsh) {
    bladeCol = mix(bladeCol, soil, 0.8 * farK);
    bladeCol = mix(vec3(dot(bladeCol, vec3(0.25, 0.65, 0.1))), bladeCol, ${PASTURE_SATURATION.toFixed(3)});
  }
  vGrass = vec4(bladeCol, (0.23 + 0.77 * t) * (1.0 - 0.65 * farK) * (1.0 - head * cattail));
}
`;

const GRASS_NORMAL = /* glsl */ `
vec3 objectNormal = vec3(0.0, 1.0, 0.0);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(1.0, 0.0, 0.0);
#endif
`;

// positions are already in world space; skip instanceMatrix
const GRASS_PROJECT = /* glsl */ `
vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
gl_Position = projectionMatrix * mvPosition;
vNormal = normalize((viewMatrix * vec4(gNormal, 0.0)).xyz);
`;

const GRASS_WORLDPOS = /* glsl */ `
vec4 worldPosition = vec4(transformed, 1.0);
`;

const GRASS_FOG = /* glsl */ `
#ifdef USE_FOG
  vFogWorldPos = transformed;
#endif
`;
