// What a door looks like (2026-12-27). Every leaf in the game was the same grey barn boards with a black brick for a
// handle, in a hospital ward as in a cowshed. A leaf is now what its building would have: boards in a barn, a shed, a
// log house's front; a painted panelled door in a home; a flush one with a kick plate, and here and there a small wired
// window, in a hospital, a police station, a barracks and a works. All are still the one box drawn in one go
// (DoorBatch in buildings.ts): the panels, the plate and the chipped paint are worked out where the leaf is lit.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ShaderPatch } from './atmosphere';

export const BOARDS = 0, PANELLED = 1, FLUSH = 2;
/** added to a leaf that is an old street's front door: painted, and over again, in a colour somebody chose */
const STREET = 4;

/** which leaf a doorway of a building has. @param inner between two rooms */
export function leafOf(type: string, homely: boolean, wooden: boolean, inner: boolean): number {
  if (type.startsWith('kam_')) return /works|gate|nave|belfry/.test(type) && !inner ? BOARDS : homely || /hall|hotel/.test(type) ? PANELLED + (inner ? 0 : STREET) : FLUSH + (inner ? 0 : STREET);
  if (/^(barn|shed|sawmill|boathouse|smithy|smokehouse|shanty)/.test(type)) return BOARDS;
  if (type === 'hut') return inner ? FLUSH : BOARDS;
  if (homely || /^(townhouse|abbot|cells|flats)/.test(type)) return wooden && !inner ? BOARDS : PANELLED;
  if (/^(cathedral|chapel|belfry|refectory)/.test(type)) return inner ? PANELLED : BOARDS;
  return FLUSH;
}

const HOME = [0xd9d5c6, 0xd9d5c6, 0xcfc8b2, 0x9fb0b0, 0xa3ad92, 0x9a7a55].map((c) => new THREE.Color(c));
const PUBLIC = [0xd3d5cf, 0xc3c8c2, 0xa9b3ab, 0x8f9a98, 0x8c8473].map((c) => new THREE.Color(c));
const FRONT = [0x5f7a63, 0x6b4630, 0x4f6d80, 0x8a4334, 0x8f8160, 0x54605a, 0x7a5a3c].map((c) => new THREE.Color(c));
const METALS = [0xb4b0a6, 0xb4b0a6, 0x94825c].map((c) => new THREE.Color(c));

/** a leaf's line of the list: its paint, and in the last which leaf it is and a number of its own under one */
export function leafLine(kind: number, seed: number, into: Float32Array, at: number) {
  const street = kind >= STREET;
  if (street) kind -= STREET;
  const list = street ? FRONT : kind === PANELLED ? HOME : PUBLIC, c = list[Math.floor(seed * 7919) % list.length];
  c.toArray(into, at);
  into[at + 3] = kind + Math.min(0.99, seed);
}
/** steel for the most part, brass on one in three */
export const handleMetal = (seed: number) => METALS[Math.floor(seed * 5381) % METALS.length];

/** how far from a leaf's free edge its handle is, metres: on the stile */
export const HANDLE_IN = 0.066;

/** Both a door's handles in one: on each face a round rose, a turned lever toward the hinge, and the keyhole under it. */
export function handles(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], face = 0.025;
  const tube = (r0: number, r1: number, long: number, n: number, open: boolean) => new THREE.CylinderGeometry(r1, r0, long, n, 1, open);
  for (const s of [1, -1]) {
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number) => parts.push(g.translate(x, y, s * z));
    // (a cylinder stands along y: laid out from the leaf, its head outward)
    const out = (g: THREE.BufferGeometry) => g.rotateX((s * Math.PI) / 2);
    add(out(tube(0.026, 0.023, 0.008, 9, false)), 0, 0, face + 0.004);
    add(out(tube(0.009, 0.0075, 0.034, 6, true)), 0, 0, face + 0.025);
    // the lever: out of the neck, thinner to the middle, and its end turned down a little
    add(tube(0.0095, 0.0075, 0.066, 6, false).rotateZ(Math.PI / 2 + 0.03), -0.026, -0.0005, face + 0.041);
    add(tube(0.0075, 0.0098, 0.05, 6, false).rotateZ(Math.PI / 2 + 0.16), -0.081, -0.0055, face + 0.0405);
    add(out(tube(0.0165, 0.015, 0.005, 8, false)), 0, -0.078, face + 0.0025);
  }
  return mergeGeometries(parts, false)!;
}

/**
 * A leaf is one box a metre each way stretched by its line of the list: its picture is laid as a box of its own size
 * had it, each face's two directions taken by as much as the leaf is stretched along them, its depth never.
 */
export const leafLook: ShaderPatch = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec4 aLeaf;
varying vec4 vLeafIs;
varying vec4 vLeafAt;
varying vec3 vLeafX;`)
    .replace('#include <uv_vertex>', `#ifdef USE_INSTANCING
  vec2 leafK = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  vec2 leafUv = uv * (abs(normal.y) > 0.5 ? vec2(leafK.x, 1.0) : abs(normal.x) > 0.5 ? vec2(1.0, leafK.y) : leafK);
  vLeafIs = aLeaf;
  // (where on the leaf, metres from the hinge and the floor; how wide it is; how high, less than nothing on its back, nothing on an edge)
  // (an edge is told its thickness too, or its chipped paint came out in bars across it)
  vLeafAt = vec4(position.xy * leafK + (abs(normal.z) > 0.5 ? 0.0 : position.z * length(instanceMatrix[2].xyz)), leafK.x, abs(normal.z) > 0.5 ? leafK.y * sign(normal.z) : 0.0);
  vLeafX = mat3(viewMatrix) * (mat3(modelMatrix) * (instanceMatrix[0].xyz / leafK.x));
  #undef MAP_UV
  #define MAP_UV leafUv
  #undef NORMALMAP_UV
  #define NORMALMAP_UV leafUv
  #undef ROUGHNESSMAP_UV
  #define ROUGHNESSMAP_UV leafUv
  #undef METALNESSMAP_UV
  #define METALNESSMAP_UV leafUv
  #undef AOMAP_UV
  #define AOMAP_UV leafUv
#endif
#include <uv_vertex>`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec4 vLeafIs;
varying vec4 vLeafAt;
varying vec3 vLeafX;
float leafHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float leafNoise(vec2 p) {
  vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f);
  return mix(mix(leafHash(i), leafHash(i + vec2(1.0, 0.0)), f.x), mix(leafHash(i + vec2(0.0, 1.0)), leafHash(i + 1.0), f.x), f.y);
}
/** how a moulding runs at d metres in from the edge of a panel: down into its groove, along it, and up onto the field */
float leafMould(float d) { return -1.15 * step(0.0, d) * (1.0 - smoothstep(0.009, 0.013, d)) + 0.5 * smoothstep(0.027, 0.031, d) * (1.0 - smoothstep(0.05, 0.056, d)); }`)
    // (after the colour and not the map: the walls' own weather reads the map over again behind it)
    .replace('#include <color_fragment>', `#include <color_fragment>
float leafKind = floor(vLeafIs.w), leafSeed = fract(vLeafIs.w), leafRough = -1.0, leafMetal = 0.0;
vec2 leafSlope = vec2(0.0);
float leafPx = max(length(dFdx(vLeafAt.xy)), length(dFdy(vLeafAt.xy)));
// (the wood under the paint: along one board of the picture, so that no joint shows)
vec3 leafWood = texture2D(map, vec2(0.05 + vLeafAt.x * 0.07, vLeafAt.y * 0.55 + leafSeed * 7.0)).rgb;
if (leafKind > 0.5) {
  vec2 p = vLeafAt.xy, size = vec2(vLeafAt.z, abs(vLeafAt.w));
  bool leafFace = size.y > 0.0;
  vec2 q = p + leafSeed * vec2(61.0, 37.0) + vec2(vLeafAt.w > 0.0 ? 0.0 : 19.0, 0.0);
  float near = clamp(0.016 / leafPx, 0.0, 1.0), groove = 0.0, plate = 0.0;
  float broad = leafNoise(q * 2.3), fine = leafNoise(q * 34.0), mid = leafNoise(q * 9.0);
  vec3 tint = vLeafIs.rgb * (0.86 + 0.2 * broad) * mix(1.0, dot(leafWood, vec3(1.1)) + 0.6, 0.16);
  float edge = leafFace ? min(min(p.x, size.x - p.x), size.y - p.y) : 0.0;
  if (leafFace) {
    vec2 lo, hi;
    if (leafKind < 1.5) {
      // two panels one over the other, or two pairs
      lo = vec2(0.115, 0.21); hi = vec2(size.x - 0.115, 0.83);
      if (p.y > 0.93) { lo.y = 1.03; hi.y = size.y - 0.125; }
      if (leafSeed > 0.45) { if (p.x < size.x * 0.5) hi.x = size.x * 0.5 - 0.045; else lo.x = size.x * 0.5 + 0.045; }
    } else {
      // the kick plate, and over it now and then a window
      lo = vec2(0.03, 0.035); hi = vec2(size.x - 0.03, 0.25);
      if (leafSeed > 0.5 && p.y > 0.8) { lo = vec2(size.x * 0.5 - 0.13, 1.36); hi = vec2(size.x * 0.5 + 0.13, 1.78); }
    }
    vec2 a = p - lo, b = hi - p, m = min(a, b);
    float d = min(m.x, m.y);
    vec2 way = m.x < m.y ? vec2(a.x < b.x ? 1.0 : -1.0, 0.0) : vec2(0.0, a.y < b.y ? 1.0 : -1.0);
    if (leafKind < 1.5) {
      leafSlope = way * leafMould(d) * near;
      groove = smoothstep(-0.002, 0.004, d) * (1.0 - smoothstep(0.02, 0.034, d));
    } else if (d > 0.0 && p.y < 0.8) {
      plate = 1.0;
      leafSlope = way * 0.5 * (1.0 - smoothstep(0.002, 0.004, d)) * near;
    } else if (d > -0.024 && p.y > 0.8) {
      leafSlope = way * (0.7 * (1.0 - smoothstep(-0.021, -0.017, d)) - 0.9 * smoothstep(-0.006, -0.003, d) * (1.0 - step(0.0, d))) * near;
      if (d > 0.0) plate = 2.0;
    }
  }
  // paint comes off at the edges, at the foot, and round the hand
  float hand = leafFace ? length((p - vec2(size.x - 0.07, 0.98)) * vec2(1.0, 0.7)) : 1.0;
  float worn = 0.81 - 0.2 * exp(-edge * 34.0) - 0.13 * exp(-p.y * 7.0) - 0.1 * exp(-hand * 13.0) - 0.05 * groove;
  float chip = 0.5 * mid + 0.34 * fine + 0.16 * leafNoise(q * 97.0) + 0.16 * (broad - 0.5);
  float bare = smoothstep(worn, worn + 0.025, chip), rim = smoothstep(worn - 0.05, worn, chip) * (1.0 - bare);
  vec3 col = mix(tint * (1.0 - 0.14 * rim), leafWood * 0.62, bare);
  col *= 1.0 - 0.32 * groove - 0.3 * exp(-hand * hand * 70.0) * (0.5 + 0.5 * mid) - 0.34 * exp(-p.y * 8.0) * (0.4 + 0.6 * broad);
  col = mix(col, vec3(0.16, 0.135, 0.1), 0.12 * smoothstep(0.55, 0.9, leafNoise(q * vec2(17.0, 1.1))));
  leafRough = mix(0.46 + 0.16 * broad, 0.86, bare);
  if (plate > 1.5) {
    vec2 w = abs(fract((p - vec2(0.0, 1.36)) / 0.0165) - 0.5);
    float wire = smoothstep(0.43, 0.47, max(w.x, w.y)) * clamp(0.004 / leafPx, 0.0, 1.0);
    col = mix(vec3(0.028, 0.034, 0.032) + 0.03 * broad, vec3(0.2), wire * 0.7);
    leafRough = 0.16 + 0.25 * mid;
  } else if (plate > 0.5) {
    float rub = leafNoise(q * vec2(5.0, 120.0));
    col = vec3(0.42, 0.42, 0.4) * (0.7 + 0.35 * rub) * (1.0 - 0.45 * smoothstep(0.6, 0.85, chip));
    leafRough = 0.42 + 0.25 * mid; leafMetal = 0.7;
  }
  diffuseColor.rgb = col;
}`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
if (leafRough >= 0.0) {
  roughnessFactor = leafRough; metalnessFactor = leafMetal;
  #ifdef USE_ROUGHNESSMAP
    texelRoughness.r = 1.0; // (no joints between boards for the weather to darken)
  #endif
}`)
    // (after the walls' weather, whose own relief is the boards'; and the shade the boards' picture has in its joints left out)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (leafKind > 0.5) {
  vec3 leafX = normalize(vLeafX), leafY = cross(nonPerturbedNormal, leafX) * (vLeafAt.w < 0.0 ? -1.0 : 1.0);
  normal = normalize(nonPerturbedNormal - leafSlope.x * leafX - leafSlope.y * leafY);
}`)
    .replace('#include <aomap_fragment>', `ReflectedLight leafLit = reflectedLight;
#include <aomap_fragment>
if (leafKind > 0.5) reflectedLight = leafLit;`);
};
