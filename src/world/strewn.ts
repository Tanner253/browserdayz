// WHAT LIES STREWN OVER THE GROUND (2026-12-27; the owner, of the desert demo: "this level of quality and detail is
// needed for zona"): small stones, rocks to knee height, desert bushes with their tufts and dead sticks, the twigs under
// a wood. All scans (scripts/strewn.mjs). None of it is solid and none is known to the server: it is what the ground is
// made of, and it is walked over, so nothing here stands above a man's knee but a bush he can push through.
//
// It is dealt, not placed. A sort of thing is one square of ground's worth of it (`deal`: so many scans at random in the
// square, one mesh), laid square beside square round the eye; every square shifts, turns and sizes its own things by its
// place in the world, so no two are alike and the same place always has the same stones. How much of a thing stands
// where is a map of the world two metres to a point (`densities`), read off the ground's own paint. The card does the
// rest: it stands each thing on the ground, tilts it to the slope, and leaves out what the map has no room for.

import * as THREE from 'three';
import { assets } from '../core/assets';
import { RNG, clamp, smoothstep } from '../core/noise';
import { TOUCH } from '../core/device';
import { SHADOW_FRUSTA, cascadeOf, type Atmosphere } from './atmosphere';
import { wind } from './foliage';
import { CANYON_ROCK_TINT, KIND_AT } from './ground';
import { worldUniforms, type Terrain } from './terrain';
import { BUILDING_FOOTPRINT } from './worldgen/layout';
import { CELL, SEA_LEVEL, heightAt, WORLD_NX as NX, WORLD_NZ as NZ, WORLD_X0 as X0, WORLD_Z0 as Z0, type World } from './worldgen';

interface Lod { n: number; i: number; p: number; m: number; u: number; x: number }
interface Part { sort: string; name: string; r: number; h: number; lods: Lod[]; card?: [number, number, number] }
interface Kit { parts: Part[]; cards: { cols: number; rows: number } }

/** which of the map's channels says how much of a sort there is: loose stones, rocks, bushes, a wood's litter */
type Pick = [number, number, number, number];
interface Layer {
  name: string;
  of: [sort: string, share: number, min: number, max: number][];
  /** the side of its square, metres, and how many things lie in one where the ground is thickest with them */
  side: number;
  many: number;
  pick: Pick;
  /** the bands it is drawn in: to how many metres, which copy of each scan (9: its photograph), and by how many squares a side at once */
  bands: [to: number, lod: number, tiles: number][];
  look: 'stone' | 'plant';
  /** how far it is sunk, as a share of its height */
  sink: number;
  /** stones lie as the ground does; a plant stands up */
  tilt: number;
  shade?: number;
  /** how high a thing must be to be drawn all the way out, metres: a smaller one ends sooner, by its height */
  high?: number;
}

/**
 * One copy melts into the next over this much of the way on, by the dots the trees change by: each was cut to the next on a
 * ring round the eye, and a bush was a photograph from 52 m on. (The owner, 2026-12-27: "little shrubs and stuff pop into
 * quality as yuo get closer to them and its jarring".)
 */
const MELT = 1.4;
const LAYERS: Layer[] = [
  { name: 'pebbles', of: [['pebble', 1, 0.5, 1.25]], side: 4, many: 10, pick: [1, 0, 0, 0], bands: [[9, 0, 1], [34, 1, 2]], look: 'stone', sink: 0.12, tilt: 1 },
  // (a scan of a rock is 15 to 30 cm across: from a fist to a thing a man steps over, many small to one large)
  { name: 'rocks', of: [['rock', 1, 0.45, 2.6]], side: 8, many: 21, pick: [0, 1, 0, 0], bands: [[12, 0, 1], [48, 1, 2], [150, 2, 4]], look: 'stone', sink: 0.24, tilt: 0.8, shade: 26, high: 0.3 },
  { name: 'bushes', of: [['wild_rooibos', 0.46, 0.85, 2.1], ['tuft', 0.44, 0.75, 1.6], ['stick', 0.1, 0.7, 1.3]], side: 16, many: 38, pick: [0, 0, 1, 0], bands: [[15, 0, 1], [40, 1, 1], [88, 2, 2], [300, 9, 4]], look: 'plant', sink: 0.02, tilt: 0.15, shade: 30 },
  { name: 'litter', of: [['stick', 1, 0.5, 1.1]], side: 8, many: 5, pick: [0, 0, 0, 1], bands: [[12, 0, 1], [34, 1, 2]], look: 'plant', sink: 0.1, tilt: 1 },
];
/**
 * A square's things in shares, the ones that lie nearly everywhere first: each share is a shape of its own, drawn only in
 * the squares with so much on them. (Dealt whole, every square drew all it could ever hold, most of it folded to nothing:
 * nearly four of the five million triangles of a desert's frame, and half a million in a meadow that had three stones.)
 */
const SHARES = [0, 0.12, 0.3, 0.6, 1];

/** to how many metres a thing so high is drawn */
const reachOf = (l: Layer, high: number) => l.bands[l.bands.length - 1][0] * (l.high ? clamp(high / l.high, 0.3, 1) : 1);

/** how much of each lies at every point of the world's net: stones, rocks, bushes, litter; and beside it how red the ground is */
function densities(world: World, terrain: Terrain): Uint8Array {
  const W = terrain.ground!.weights, S = world.splat, out = new Uint8Array(NX * NZ * 4), K = KIND_AT, H = world.heights;
  const w = (k: number, i: number) => W[k >> 2][i * 4 + (k & 3)] / 255;
  // (a slow pattern, so that stones lie in drifts with clean ground between them)
  const net = 24, gx = Math.ceil(NX / net) + 2, gz = Math.ceil(NZ / net) + 2, rng = new RNG(4417), slow = Float32Array.from({ length: gx * gz * 2 }, () => rng.next());
  const drift = (ix: number, iz: number, of: number) => {
    const u = ix / net, v = iz / net, a = Math.floor(u), b = Math.floor(v), s = smoothstep(0, 1, u - a), t = smoothstep(0, 1, v - b), at = (x: number, z: number) => slow[(z * gx + x) * 2 + of];
    return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t;
  };
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
    const i = iz * NX + ix;
    if (H[i] < SEA_LEVEL + 0.4) continue;
    const red = w(K.dune, i) + w(K.cracked, i) + w(K.canyon, i) + w(K.grit, i), foot = W[4][i * 4 + 2] / 255, d = drift(ix, iz, 0), e = drift(ix, iz, 1);
    // (the world calls sand bare, as it has no grass on it; what is meant here is ground that people have cleared)
    const bare = (S[i * 4 + 3] / 255) * (1 - clamp(red, 0, 1));
    const face = w(K.canyon, i) + w(K.rock, i), stony = w(K.grit, i) + w(K.stony, i), flat = 1 - clamp(face * 1.4, 0, 1);
    const lie = 0.25 + 0.95 * smoothstep(0.3, 0.72, d);
    out[i * 4] = 255 * clamp((stony * 0.95 + w(K.cracked, i) * 0.4 + w(K.dune, i) * 0.42 + w(K.trodden, i) * 0.3 + w(K.beach, i) * 0.05 + foot * 0.3) * lie * flat, 0, 1);
    out[i * 4 + 1] = 255 * clamp((stony * 0.7 + w(K.cracked, i) * 0.14 + w(K.dune, i) * 0.24 + foot * (0.35 + 0.5 * red) + face * 0.12) * lie * (1 - 0.75 * bare), 0, 1);
    out[i * 4 + 2] = 255 * clamp(red * flat * (1 - 0.5 * w(K.cracked, i)) * (0.16 + 0.8 * smoothstep(0.36, 0.74, e) + 0.35 * foot) * (1 - bare), 0, 1);
    out[i * 4 + 3] = 255 * clamp((w(K.needle, i) + w(K.leaf, i) + w(K.earth, i) * 0.6 + w(K.edge, i) * 0.35 + w(K.moss, i) * 0.4) * (0.3 + 0.8 * d), 0, 1);
  }
  // ---- small stones lie about the feet of the great ones they broke from, and scrub in their lee
  for (const t of world.rocks) if (t.kind.startsWith('namaqualand')) {
    const far = 3 + 2.2 * t.scale;
    for (let iz = Math.max(0, Math.floor((t.z - far - Z0) / CELL)); iz <= Math.min(NZ - 1, (t.z + far - Z0) / CELL); iz++) for (let ix = Math.max(0, Math.floor((t.x - far - X0) / CELL)); ix <= Math.min(NX - 1, (t.x + far - X0) / CELL); ix++) {
      const near = 1 - smoothstep(0.25, 1, Math.hypot(X0 + ix * CELL - t.x, Z0 + iz * CELL - t.z) / far), o = (iz * NX + ix) * 4;
      for (const [c, k] of [[0, 235], [1, 200], [2, 120]]) out[o + c] = Math.max(out[o + c], near * k);
    }
  }
  // ---- and none where people have cleared the ground, or built on it
  const none = (x: number, z: number, r: number, soft = 1.2, of = 15) => {
    for (let iz = Math.max(0, Math.floor((z - r - soft - Z0) / CELL)); iz <= Math.min(NZ - 1, Math.ceil((z + r + soft - Z0) / CELL)); iz++)
      for (let ix = Math.max(0, Math.floor((x - r - soft - X0) / CELL)); ix <= Math.min(NX - 1, Math.ceil((x + r + soft - X0) / CELL)); ix++) {
        const k = smoothstep(r, r + soft, Math.hypot(X0 + ix * CELL - x, Z0 + iz * CELL - z));
        for (let c = 0; c < 4; c++) if (of & (1 << c)) out[(iz * NX + ix) * 4 + c] *= k;
      }
  };
  for (const rd of [world.road, ...(world.roads ?? [])]) for (let i = 0; i + 1 < rd.points.length / 3; i++) {
    const ax = rd.points[i * 3], az = rd.points[i * 3 + 2], bx = rd.points[i * 3 + 3], bz = rd.points[i * 3 + 5], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
    for (let k = 0; k < n; k++) none(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, rd.width / 2 + 0.5, 1.6);
  }
  for (const rv of world.water?.rivers ?? []) for (const [x, z, , wide] of rv.pts) none(x, z, wide / 2);
  for (const b of world.buildings) {
    const [bw, bd] = BUILDING_FOOTPRINT[b.type] ?? [8, 8], hw = bw / 2 + 0.7, hd = bd / 2 + 0.7, c = Math.cos(b.rot), s = Math.sin(b.rot), r = Math.hypot(hw, hd) + CELL;
    for (let iz = Math.floor((b.z - r - Z0) / CELL); iz <= (b.z + r - Z0) / CELL; iz++) for (let ix = Math.floor((b.x - r - X0) / CELL); ix <= (b.x + r - X0) / CELL; ix++) {
      if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue;
      const dx = X0 + ix * CELL - b.x, dz = Z0 + iz * CELL - b.z, lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c);
      if (lx < hw + CELL * 0.7 && lz < hd + CELL * 0.7) out.fill(0, (iz * NX + ix) * 4, (iz * NX + ix) * 4 + 4);
    }
  }
  // ---- (nor under the snow, which lies in the east)
  for (let iz = 0; iz < NZ; iz++) for (let ix = Math.floor((-700 - X0) / CELL); ix < NX; ix++) {
    const i = (iz * NX + ix) * 4;
    if ((out[i] || out[i + 1] || out[i + 3]) && terrain.snowAt(X0 + ix * CELL, Z0 + iz * CELL)) out.fill(0, i, i + 4);
  }
  return out;
}

const PARS = /* glsl */ `
attribute vec4 aItem;
uniform sampler2D tStrewnHeight;
uniform sampler2D tStrewn;
uniform vec4 uWorld;
uniform vec2 uWorldRes;
uniform vec4 uPick;
uniform vec4 uSquare;
uniform vec3 uStrewnEye;
uniform vec4 uBand;
uniform float uHigh;
uniform vec3 uSun;
uniform float uTime;
uniform vec3 uWindDir;
uniform float uWindStrength;
varying vec4 vStrewn;
varying float vMelt;
vec3 sNormal;
float sh(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hAt(ivec2 c) { return texelFetch(tStrewnHeight, clamp(c, ivec2(0), ivec2(uWorldRes) - 1), 0).r; }
`;

/** each point of a thing: where its thing stands in this square, whether it is there at all, and how it lies */
const place = (as: 'solid' | 'photo' | 'lying') => /* glsl */ `
vec3 transformed;
{
  vec2 org = instanceMatrix[3].xz + floor(aItem.xy) * uSquare.x;
  float tile = sh(org * 0.37 + uSquare.y);
  vec2 wp = org + fract(aItem.xy + vec2(tile, sh(org * 0.71 - uSquare.y))) * uSquare.x;
  float r1 = sh(wp * 3.17), r2 = sh(wp * 1.73 + 41.0);
  vec2 g = (wp - uWorld.xy) / ${CELL.toFixed(1)}, i = floor(g), f = g - i;
  ivec2 c = ivec2(i);
  float h00 = hAt(c), h10 = hAt(c + ivec2(1, 0)), h01 = hAt(c + ivec2(0, 1)), h11 = hAt(c + ivec2(1, 1));
  // (the same two triangles to a square as the ground is drawn with)
  bool low = f.x + f.y <= 1.0;
  float base = low ? h00 + (h10 - h00) * f.x + (h01 - h00) * f.y : h11 + (h01 - h11) * (1.0 - f.x) + (h10 - h11) * (1.0 - f.y);
  vec2 grad = (low ? vec2(h10 - h00, h01 - h00) : vec2(h11 - h01, h11 - h10)) / ${CELL.toFixed(1)};
  vec4 map = textureLod(tStrewn, (g + 0.5) / uWorldRes, 0.0);
  float dist = distance(vec3(wp.x, base, wp.y), uStrewnEye);
  // (small ones go first with distance, and none goes at once)
  float ends = ${as === 'lying' ? '1.0' : `uBand.y < uBand.z ? ${MELT.toFixed(2)} : 1.0`};
  float there = step(aItem.z, dot(map, uPick)) * step(uBand.x, dist) * step(dist, uBand.y * ends);
  float comes = uBand.x > 0.0 ? smoothstep(uBand.x, uBand.x * ${MELT.toFixed(2)}, dist) : 1.0;
  vMelt = comes < 1.0 ? comes - 1.0 : ends > 1.0 ? 1.0 - smoothstep(uBand.y, uBand.y * ends, dist) : 1.0;
  float upto = uBand.z * (uHigh > 0.0 ? clamp(aItem.w / uHigh, 0.3, 1.0) : 1.0);
  float size = there * (0.72 + 0.56 * r1 * r1) * (1.0 - smoothstep(upto * (0.55 + 0.3 * r2), upto * (0.7 + 0.3 * r2), dist));
  vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), normalize(vec3(-grad.x, 1.0, -grad.y)), uSquare.z));
${as === 'lying' ? /* glsl */ `
  // its shadow, laid along the ground away from the sun: a card as wide as it is and as long as the sun is low
  float flatly = length(uSun.xz), wide = abs(position.x) * size, tall = aItem.w * size * min(flatly / max(uSun.y, 0.1), 3.5);
  vec2 way = -uSun.xz / max(flatly, 1e-3), off = vec2(way.y, -way.x) * position.x * size + way * (position.z * (tall + wide) - 0.6 * wide);
  transformed = vec3(wp.x + off.x, base + dot(grad, off) + 0.03 + dist * 0.0012, wp.y + off.y);
  sNormal = vec3(0.0, 1.0, 0.0);
  vStrewn = vec4(sign(position.x), position.z * 2.0 - 1.0, smoothstep(uBand.w, uBand.w * 1.35, dist) * smoothstep(0.03, 0.12, uSun.y), 0.0);
` : as === 'photo' ? /* glsl */ `
  // a photograph turned to the eye, of the side it is seen from
  vec2 to = uStrewnEye.xz - wp;
  float az = atan(to.x, to.y), side = floor((az - r2 * 6.2832) / 1.5708 + 0.5), over = az - r2 * 6.2832 - side * 1.5708;
  vec3 across = vec3(cos(az), 0.0, -sin(az));
  transformed = vec3(wp.x, base - uSquare.w, wp.y) + (across * position.x + vec3(0.0, position.y, 0.0)) * size;
  sNormal = normalize(vec3(sin(az), 0.9, cos(az)) + across * position.x);
  vStrewnUv = (vec2(mod(aItem.w, 4.0) * 4.0 + mod(side + 8.0, 4.0), floor(aItem.w / 4.0)) + uv) * vStrewnCells;
  vStrewn = vec4(r1, uv.y, dot(map, uPick), 1.0 - smoothstep(0.0, 0.6, uv.y));
` : /* glsl */ `
  float a = r2 * 6.2832, ca = cos(a), sa = sin(a);
  vec3 q = vec3(position.x * ca + position.z * sa, position.y, position.z * ca - position.x * sa) * size;
  vec3 n = vec3(normal.x * ca + normal.z * sa, normal.y, normal.z * ca - normal.x * sa);
  vec3 tx = normalize(vec3(up.y, -up.x, 0.0)), tz = cross(tx, up);
  q.y -= aItem.w * uSquare.w * size;
  float sway = uWindStrength * uBand.w * q.y * q.y;
  transformed = vec3(wp.x, base, wp.y) + tx * q.x + up * q.y + tz * q.z;
  transformed.xz += uWindDir.xz * sway * (0.5 + 0.5 * sin(uTime * 1.7 + dot(wp, uWindDir.xz) * 0.4 + r1 * 6.0) + 0.25 * sin(uTime * 5.1 + r2 * 9.0));
  sNormal = normalize(tx * n.x + up * n.y + tz * n.z);
  vStrewn = vec4(r1, r2, clamp(q.y / max(aItem.w * size, 0.01), 0.0, 1.0), smoothstep(0.0, 0.5, map.b + map.r));
`}
}
`;

const counts: number[] = [], sigs: number[] = [];
/** a share of a layer in one of its bands: drawn by squares of `step` metres */
interface Band { l: Layer; c: number; from: number; to: number; step: number; least: number; mesh: THREE.InstancedMesh; most: number; seen: number }
/** a thing in a square, as dealt */
interface Item { x: number; z: number; there: number; part: Part; size: number }

export class Strewn {
  readonly group = new THREE.Group();
  private bands: Band[] = [];
  private map!: Uint8Array;
  private eye = { value: new THREE.Vector3() };
  private box = new THREE.Box3();
  private view = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  private shown = true;
  private thin = 1;
  private kit!: Kit;
  private bin!: ArrayBuffer;
  /** for each square of 8 m, the most there is of each channel in it (what is wholly bare is not drawn) */
  private most!: Uint8Array;

  constructor(private atmo: Atmosphere, private terrain: Terrain, private world: World) {
    this.group.name = 'strewn';
    this.group.matrixAutoUpdate = false;
  }

  async build(scene: THREE.Object3D) {
    // (read off the ground's paint first, which is let go once the card has it)
    this.map = densities(this.world, this.terrain);
    this.sum();
    const T = (f: string) => assets.image(`assets/strewn/${f}.webp`);
    const [json, bin, sc, sn, pc, pa, cc, ca] = await Promise.all([assets.raw('assets/strewn/strewn.json'), assets.raw('assets/strewn/kit.bin'), T('stone_c'), T('stone_n'), T('plant_c'), T('plant_a'), T('card_c'), T('card_a')]);
    this.kit = JSON.parse(new TextDecoder().decode(json)) as Kit;
    this.bin = bin;
    const map = new THREE.DataTexture(this.map, NX, NZ, THREE.RGBAFormat);
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    const tex = (img: ImageBitmap, colour: boolean, one = false) => {
      const t = new THREE.Texture(img);
      t.flipY = false;
      t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (one) t.format = THREE.RedFormat;
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    };
    const uniforms = { tStrewnHeight: { value: this.terrain.heightTex }, tStrewn: { value: map }, uStrewnEye: this.eye, uSun: { value: this.atmo.sunDir }, ...worldUniforms(), ...wind };
    const pics = { stone: [tex(sc, true), null, tex(sn, false)], plant: [tex(pc, true), tex(pa, false, true), null], card: [tex(cc, true), tex(ca, false, true), null] } as const;
    const reach = TOUCH ? 0.6 : 1;
    for (const l of LAYERS) {
      const all = l.bands[l.bands.length - 1][0] * reach, items = this.deal(l);
      let from = 0;
      for (const [upTo, lod, tiles] of l.bands) {
        const to = upTo * reach, photo = lod === 9, look = photo ? 'card' : l.look, step = l.side * tiles;
        const own = { ...uniforms, uPick: { value: new THREE.Vector4(...l.pick) }, uSquare: { value: new THREE.Vector4(l.side, LAYERS.indexOf(l) * 7.3, l.tilt, l.sink) }, uBand: { value: new THREE.Vector4(from, to, all, l.look === 'plant' && !photo ? 0.09 : 0) }, uHigh: { value: l.high ?? 0 } };
        const mat = this.material(look, pics[look], own, photo), shade = l.shade && from < l.shade ? this.shade(look, pics[look][1], own) : null;
        // (a wood's fallen sticks are weathered, not bleached: the plants' lift, meant for dull green leaves, had them glow like bone)
        if (l.name === 'litter') mat.color.setRGB(0.32, 0.34, 0.42);
        const last = to < all ? to * MELT : to, most = Math.ceil((2 * last) / step + 2) ** 2;
        for (let k = 0; k + 1 < SHARES.length; k++) {
          const geo = this.shape(l, items.filter((it) => it.there >= SHARES[k] && it.there < SHARES[k + 1]), lod, from / reach, tiles);
          if (!geo) continue;
          const mesh = new THREE.InstancedMesh(geo, mat, most);
          mesh.name = `strewn ${l.name} ${lod}`;
          mesh.count = 0;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          mesh.matrixAutoUpdate = false;
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          // (only the near ones throw a shadow, and only into the sharpest of the sun's maps: further off it is a texel or two)
          if (shade) {
            mesh.castShadow = true;
            mesh.customDepthMaterial = shade;
            mesh.frustumCulled = true;
            mesh.intersectsFrustum = (f) => !SHADOW_FRUSTA.has(f) || cascadeOf(f) === 0;
          }
          this.group.add(mesh);
          this.bands.push({ l, c: l.pick.indexOf(1), from, to: last, step, least: SHARES[k], mesh, most, seen: 0 });
        }
        from = to;
      }
      if (l.shade) this.shadows(l, items, uniforms, all / reach, reach);
    }
    // (the settings may have been given before there was anything to thin)
    this.setDensity(this.thin);
    scene.add(this.group);
  }

  /**
   * THE FAR ONES' SHADOWS (2026-12-27): the sun's own maps hold these small things for `shade` metres only, and past
   * that a plain of a thousand stones lay flat as a picture of one. A dark shape laid on the ground by each, two
   * triangles, takes over where the true shadow ends. The same squares and the same hashes, so each lies by its own.
   */
  private shadows(l: Layer, items: Item[], uniforms: Record<string, THREE.IUniform>, far: number, reach: number) {
    const from = l.shade! * 0.62, to = far * 0.62 * reach, tiles = 4, step = l.side * tiles, most = Math.ceil((2 * to) / step + 2) ** 2;
    const own = { ...uniforms, uPick: { value: new THREE.Vector4(...l.pick) }, uSquare: { value: new THREE.Vector4(l.side, LAYERS.indexOf(l) * 7.3, 0, 0) }, uBand: { value: new THREE.Vector4(from, to, far * reach, from) }, uHigh: { value: l.high ?? 0 } };
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: false });
    mat.onBeforeCompile = (shader) => {
      this.stand(shader, own, 'lying');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vStrewn;')
        .replace('#include <map_fragment>', `diffuseColor.a = ${l.look === 'plant' ? '0.5' : '0.62'} * vStrewn.z * (1.0 - smoothstep(0.5, 1.0, length(vStrewn.xy)));\nif (diffuseColor.a < 0.004) discard;`);
    };
    mat.customProgramCacheKey = () => `strewn lying ${l.look}`;
    for (let k = 0; k + 1 < SHARES.length; k++) {
      const P: number[] = [], A: number[] = [], I: number[] = [];
      for (let tile = 0; tile < tiles * tiles; tile++) for (const { x, z, there, part, size } of items) {
        if (there < SHARES[k] || there >= SHARES[k + 1]) continue;
        const base = P.length / 3, w = part.r * size * (l.look === 'plant' ? 0.8 : 1.05);
        for (const [a, b] of [[-w, 0], [w, 0], [w, 1], [-w, 1]]) {
          P.push(a, 0, b);
          A.push(x + (tile % tiles), z + Math.floor(tile / tiles), there, part.h * size);
        }
        I.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
      }
      if (!I.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('aItem', new THREE.Float32BufferAttribute(A, 4));
      geo.setIndex(I);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const mesh = new THREE.InstancedMesh(geo, mat, most);
      mesh.name = `strewn ${l.name} shadows`;
      mesh.count = 0;
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 1;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      this.bands.push({ l, c: l.pick.indexOf(1), from, to, step, least: SHARES[k], mesh, most, seen: 0 });
    }
  }

  /** one square's worth of a sort, the likeliest to be there first */
  private deal(l: Layer): Item[] {
    const rng = new RNG(977 + LAYERS.indexOf(l) * 131);
    return Array.from({ length: l.many }, (_, k) => {
      // (dealt by thirds of the square, so that they neither heap nor leave holes: a low-discrepancy pair)
      const x = (k * 0.7548776662 + rng.next() * 0.09) % 1, z = (k * 0.5698402910 + rng.next() * 0.09) % 1;
      let pick = rng.next(), sort = l.of[0];
      for (const s of l.of) { sort = s; if ((pick -= s[1]) <= 0) break; }
      const of = this.kit.parts.filter((p) => p.sort === sort[0] || p.name.startsWith(sort[0])), part = of[Math.floor(rng.next() * of.length)];
      return { x, z, there: (k + 0.5) / l.many, part, size: sort[2] + (sort[3] - sort[2]) * rng.next() ** 3 };
    });
  }

  /** those of them as one shape at this copy of the scans, over so many squares a side (null: there is nothing in it) */
  private shape(l: Layer, items: Item[], lod: number, from: number, tiles: number) {
    const P: number[] = [], N: number[] = [], U: number[] = [], A: number[] = [], I: number[] = [];
    for (let tile = 0; tile < tiles * tiles; tile++) for (const { x, z, there, part, size } of items) {
      const ax = x + (tile % tiles), az = z + Math.floor(tile / tiles), base = P.length / 3;
      if (lod === 9) {
        const [row, wide, y0] = part.card ?? [0, 0, 0], w = wide * size;
        if (!part.card) continue;
        for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
          P.push(a * w, (y0 + b * wide) * size, 0);
          N.push(0, 1, 0);
          U.push(0.012 + (a + 0.5) * 0.976, 0.012 + (1 - b) * 0.976);
          A.push(ax, az, there, row);
        }
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
        continue;
      }
      // (a fist-sized rock at a hundred metres is a pixel: most of the far band's triangles were those)
      if (l.high && from > reachOf(l, part.h * size)) continue;
      const q = part.lods[Math.min(lod, part.lods.length - 1)], s = (part.r * 1.3 * size) / 32767;
      const p = new Int16Array(this.bin, q.p, q.n * 3), n = new Int8Array(this.bin, q.m, q.n * 3), u = new Uint16Array(this.bin, q.u, q.n * 2), ix = new Uint16Array(this.bin, q.x, q.i);
      for (let i = 0; i < q.n; i++) {
        P.push(p[i * 3] * s, p[i * 3 + 1] * s, p[i * 3 + 2] * s);
        N.push(n[i * 3] / 127, n[i * 3 + 1] / 127, n[i * 3 + 2] / 127);
        U.push(u[i * 2] / 65535, u[i * 2 + 1] / 65535);
        A.push(ax, az, there, part.h * size);
      }
      for (const i of ix) I.push(base + i);
    }
    if (!I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('aItem', new THREE.Float32BufferAttribute(A, 4));
    g.setIndex(I);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return g;
  }

  private stand(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }, own: Record<string, THREE.IUniform>, as: 'solid' | 'photo' | 'lying') {
    Object.assign(shader.uniforms, own);
    const cells = `const vec2 vStrewnCells = vec2(${(1 / this.kit.cards.cols).toFixed(6)}, ${(1 / this.kit.cards.rows).toFixed(6)});\nvarying vec2 vStrewnUv;`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}${as === 'photo' ? cells : ''}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', place(as))
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);\ngl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);')
      .replace('#include <fog_vertex>', '#ifdef USE_FOG\n  vFogWorldPos = transformed;\n#endif');
  }

  private material(look: 'stone' | 'plant' | 'card', [map, cut, relief]: readonly [THREE.Texture, THREE.Texture | null, THREE.Texture | null], own: Record<string, THREE.IUniform>, photo: boolean) {
    const stone = look === 'stone';
    const mat = new THREE.MeshStandardMaterial({ map, normalMap: relief, roughness: stone ? 0.88 : 0.8, metalness: 0, side: stone ? THREE.FrontSide : THREE.DoubleSide, envMapIntensity: 0.8, alphaTest: stone ? 0 : 0.42 });
    this.atmo.register(mat, (shader) => {
      this.stand(shader, own, photo ? 'photo' : 'solid');
      if (cut) shader.uniforms.tCut = { value: cut };
      shader.vertexShader = shader.vertexShader.replace('mvPosition;\n', 'mvPosition;\nvNormal = normalize((viewMatrix * vec4(sNormal, 0.0)).xyz);\n');
      const red = `vec3(${CANYON_ROCK_TINT.map((v) => v.toFixed(3)).join(', ')})`;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec4 vStrewn;\nvarying float vMelt;\n${cut ? 'uniform sampler2D tCut;' : ''}\n${photo ? 'varying vec2 vStrewnUv;' : ''}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vMelt < 0.999) {
  float dots = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (vMelt < 0.0 ? dots < -vMelt : dots >= vMelt) discard;
}`)
        .replace('#include <map_fragment>', photo ? 'diffuseColor *= texture2D(map, vStrewnUv);\ndiffuseColor.a = texture2D(tCut, vStrewnUv).r;' : `#include <map_fragment>${cut ? '\ndiffuseColor.a = texture2D(tCut, vMapUv).r;\n// (drawn small, a leaf covers less than a dot, and a bush far off would go thin)\nfloat cutSize = max(length(dFdx(vMapUv * 3072.0)), length(dFdy(vMapUv * 3072.0)));\ndiffuseColor.a *= 1.0 + 0.32 * clamp(log2(max(cutSize, 1.0)), 0.0, 4.0);' : ''}`)
        .replace('#include <color_fragment>', stone
          // the scans came from one white and pink beach of the Namaqualand: drawn together toward the ground they lie on
          ? `{ float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); vec3 bed = mix(vec3(0.96, 1.0, 1.02), ${red}, vStrewn.w); diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, 0.3) * bed * (0.4 + 0.4 * vStrewn.x); }`
          : // (a dry country's: the green of a watered scan drawn toward sage and straw, each plant by its own amount)
            'float leafy = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(diffuseColor.rgb, leafy * mix(vec3(1.18, 1.08, 0.78), vec3(1.5, 1.16, 0.62), vStrewn.x), 0.62) * (1.3 + 0.8 * vStrewn.x);')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n{ float up = ${photo ? 'vStrewn.y' : 'vStrewn.z'}, dark = mix(${stone ? '0.42' : '0.5'}, 1.0, smoothstep(0.0, ${stone ? '0.45' : '0.8'}, up)); reflectedLight.indirectDiffuse *= dark; reflectedLight.directDiffuse *= mix(0.6, 1.0, dark); }`);
      if (!stone) shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, ''))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n// (light through the leaves)\nreflectedLight.directDiffuse += diffuseColor.rgb * 0.16 * uDaylight * ${photo ? 'vStrewn.y' : 'vStrewn.z'};\nreflectedLight.directSpecular *= 0.3;`);
      if (photo) shader.vertexShader = shader.vertexShader.replace('vec4(r1, uv.y,', 'vec4(r1, 1.0 - uv.y,');
    }, `strewn ${look}`);
    return mat;
  }

  /** its shadow: the same standing, with the leaves cut out */
  private shade(look: 'stone' | 'plant' | 'card', cut: THREE.Texture | null, own: Record<string, THREE.IUniform>) {
    const mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    if (cut) { mat.map = cut; mat.alphaTest = 0.4; }
    mat.onBeforeCompile = (shader) => {
      this.stand(shader, own, 'solid');
      if (cut) shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a = texture2D(map, vMapUv).r;');
    };
    mat.customProgramCacheKey = () => `strewn shade ${look}`;
    return mat;
  }

  private sum() {
    const step = 4, w = Math.ceil(NX / step), h = Math.ceil(NZ / step), out = (this.most = new Uint8Array(w * h * 4)), m = this.map;
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
      const i = (z * NX + x) * 4, o = (Math.floor(z / step) * w + Math.floor(x / step)) * 4;
      for (let c = 0; c < 4; c++) if (m[i + c] > out[o + c]) out[o + c] = m[i + c];
    }
  }

  /** the most there is of a sort in a square, 0 to 1, the squares beside it that the map is blended from counted in */
  private thick(x: number, z: number, side: number, c: number) {
    // (the ground does not change: each square is looked into once, and not in every frame)
    const known = (this.known[side * 4 + c] ??= new Map()), key = (x - X0) * 16384 + (z - Z0), had = known.get(key);
    if (had !== undefined) return had;
    const is = this.thickest(x, z, side, c);
    known.set(key, is);
    return is;
  }
  private known: Record<number, Map<number, number>> = {};

  private thickest(x: number, z: number, side: number, c: number) {
    const w = Math.ceil(NX / 4), h = Math.ceil(NZ / 4), a = Math.floor((x - X0 - CELL) / 8), b = Math.floor((x + side - X0 + CELL) / 8), e = Math.floor((z - Z0 - CELL) / 8), f = Math.floor((z + side - Z0 + CELL) / 8);
    let most = 0;
    for (let j = Math.max(0, e); j <= Math.min(h - 1, f); j++) for (let i = Math.max(0, a); i <= Math.min(w - 1, b); i++) most = Math.max(most, this.most[(j * w + i) * 4 + c]);
    return most / 255;
  }

  /** how thick it lies, for the settings (1: as dealt) */
  setDensity(k: number) {
    this.thin = k;
    for (const b of this.bands) b.seen = 0;
  }

  show(on: boolean) {
    this.shown = this.group.visible = on;
  }

  update(eye: THREE.Vector3, camera: THREE.Camera) {
    if (!this.shown || !this.bands.length) return;
    this.eye.value.copy(eye);
    this.view.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // (a band's shares lie one after another in the list, and are laid by the same walk over its squares)
    for (let i = 0; i < this.bands.length; ) {
      let end = i + 1;
      while (end < this.bands.length && this.bands[end].l === this.bands[i].l && this.bands[end].from === this.bands[i].from && this.bands[end].step === this.bands[i].step) end++;
      this.lay(i, end, eye);
      i = end;
    }
  }

  private lay(first: number, end: number, eye: THREE.Vector3) {
    const { l, c, from, to, step, mesh: { castShadow } } = this.bands[first], half = step / 2, bands = this.bands, off = castShadow ? l.shade! * 0.5 : -1;
    for (let i = first; i < end; i++) counts[i] = sigs[i] = 0;
    for (let z = Math.floor((eye.z - to) / step) * step; z <= eye.z + to; z += step) for (let x = Math.floor((eye.x - to) / step) * step; x <= eye.x + to; x += step) {
      const ax = Math.abs(x + half - eye.x), az = Math.abs(z + half - eye.z), near = Math.hypot(Math.max(ax - half, 0), Math.max(az - half, 0));
      if (near > to) continue;
      // (the settings' thinning takes the rarer ones first, as a poorer ground does)
      const thick = this.thick(x, z, step, c) * this.thin;
      if (thick * l.many < 0.5) continue;
      const h = heightAt(this.world.heights, x + half, z + half);
      if (from && Math.hypot(ax + half, az + half, eye.y - h) < from) continue;
      this.box.min.set(x - 1, h - step * 1.2, z - 1);
      this.box.max.set(x + step + 1, h + step * 1.2, z + step + 1);
      // (what is behind the eye still throws its shadow into the view)
      if (near > off && !this.view.intersectsBox(this.box)) continue;
      for (let i = first; i < end; i++) {
        const b = bands[i];
        if (thick <= b.least || counts[i] >= b.most) break;
        const a = b.mesh.instanceMatrix.array as Float32Array, o = counts[i]++ * 16;
        a.fill(0, o, o + 16);
        a[o] = a[o + 5] = a[o + 10] = a[o + 15] = 1;
        a[o + 12] = x;
        a[o + 14] = z;
        sigs[i] = (Math.imul(sigs[i], 31) + Math.imul(x, 73) + Math.imul(z, 19) + 7) | 0;
      }
    }
    for (let i = first; i < end; i++) {
      const b = bands[i], m = b.mesh.instanceMatrix;
      b.mesh.visible = counts[i] > 0;
      if (sigs[i] === b.seen) continue;
      b.seen = sigs[i];
      b.mesh.count = counts[i];
      m.clearUpdateRanges();
      m.addUpdateRange(0, counts[i] * 16);
      m.needsUpdate = true;
    }
  }
}
