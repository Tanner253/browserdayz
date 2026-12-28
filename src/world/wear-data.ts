// WHAT THE WEATHER HAS TO GO BY (2026-12-27): the facts that src/world/weathering.ts paints from, on everything built.
// Two pictures of the world, read at each corner of a thing and carried across it (so they cost a pixel nothing): how
// high the ground is there, and what the ground is made of (the dust it throws up, and how damp it keeps a wall's
// foot). And, for the buildings' own walls, two sets of four numbers a corner saying where on its wall a corner is.
// A corner that was given none of these reads nought in all of them, and nought is always "not said".

import * as THREE from 'three';
import { KIND_NAMES, type KindName } from './ground';
import { WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_X1, WORLD_Z0, WORLD_Z1 } from './worldgen';

/**
 * What each kind of ground leaves on a wall: its dust or its splashed mud, as an sRGB colour, and how damp it keeps
 * what stands on it (0 desert, 1 a wet wood). Not the ground picture's own mean: grass does not splash green, its earth does.
 */
const LEAVES: Record<KindName, [number, number, number, number]> = {
  lush: [92, 82, 58, 0.8],
  turf: [98, 86, 62, 0.66],
  dry: [122, 106, 78, 0.45],
  edge: [96, 84, 62, 0.74],
  needle: [78, 66, 48, 0.9],
  leaf: [80, 66, 46, 0.86],
  moss: [70, 66, 44, 1],
  earth: [78, 62, 44, 0.86],
  trodden: [118, 102, 78, 0.5],
  stony: [122, 112, 96, 0.5],
  rock: [120, 114, 104, 0.5],
  crag: [104, 100, 84, 0.7],
  dune: [186, 152, 112, 0.04],
  beach: [172, 150, 118, 0.2],
  wet: [128, 110, 84, 0.6],
  cracked: [168, 134, 98, 0.05],
  canyon: [172, 104, 66, 0.03],
  grit: [178, 122, 82, 0.05],
};

/** one point of the dust's picture to so many of the ground's net each way: 8 m */
const STEP = 4;
const blank = (fmt: THREE.PixelFormat, type: THREE.TextureDataType, data: Uint8Array | Float32Array) => {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, 1, 1, fmt, type);
  t.needsUpdate = true;
  return t;
};

/** shared by every weathered material: filled in once the ground is made (setLand) */
export const wearUniforms = {
  /** rgb the dust's colour (read as light), a how damp */
  tWearLand: { value: blank(THREE.RGBAFormat, THREE.UnsignedByteType, new Uint8Array([120, 105, 80, 128])) as THREE.Texture },
  /** metres, a point every 2 m (nothing said: far below, so that nothing is near the ground) */
  tWearGround: { value: blank(THREE.RedFormat, THREE.FloatType, new Float32Array([-1e4])) as THREE.Texture },
  uWearWorld: { value: new THREE.Vector4(WORLD_X0, WORLD_Z0, WORLD_X1 - WORLD_X0, WORLD_Z1 - WORLD_Z0) },
};

/** The ground made: its heights as it draws them, and what it is, point by point (Ground.top). */
export function setLand(heights: THREE.Texture, top: Uint8Array) {
  const w = Math.ceil(WORLD_NX / STEP), h = Math.ceil(WORLD_NZ / STEP), data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const sum = [0, 0, 0, 0];
      let n = 0;
      for (let b = 0; b < STEP; b++)
        for (let a = 0; a < STEP; a++) {
          const x = i * STEP + a, z = j * STEP + b;
          if (x >= WORLD_NX || z >= WORLD_NZ) continue;
          const l = LEAVES[KIND_NAMES[top[z * WORLD_NX + x]]];
          n++;
          for (let k = 0; k < 4; k++) sum[k] += l[k];
        }
      for (let k = 0; k < 4; k++) data[(j * w + i) * 4 + k] = Math.round((sum[k] / n) * (k === 3 ? 255 : 1));
    }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  wearUniforms.tWearLand.value = t;
  wearUniforms.tWearGround.value = heights;
}

/** metres to one unit of `aWear` (kept as whole 16-bit numbers) */
export const WEAR_SPAN = 32;

/** the vertex shader's part: goes after #include <common>; `wearAt()` after #include <begin_vertex> */
export const WEAR_VERTEX_PARS = /* glsl */ `
uniform highp sampler2D tWearLand;
uniform highp sampler2D tWearGround;
uniform vec4 uWearWorld;
attribute vec4 aWear;
attribute vec4 aHouse;
varying vec3 vWearP;
varying vec4 vWearLand;
varying vec4 vWear;
varying vec4 vHouse;
varying float vWearUp;
varying float vWearOne;
float wearGround( vec2 p ) {
  ivec2 top = textureSize( tWearGround, 0 ) - 1;
  vec2 g = ( p - uWearWorld.xy ) / uWearWorld.zw * vec2( top ), i = floor( g ), f = g - i;
  ivec2 c = ivec2( i ), o = ivec2( 0 );
  float a = texelFetch( tWearGround, clamp( c, o, top ), 0 ).r, b = texelFetch( tWearGround, clamp( c + ivec2( 1, 0 ), o, top ), 0 ).r;
  float d = texelFetch( tWearGround, clamp( c + ivec2( 0, 1 ), o, top ), 0 ).r, e = texelFetch( tWearGround, clamp( c + ivec2( 1, 1 ), o, top ), 0 ).r;
  return mix( mix( a, b, f.x ), mix( d, e, f.x ), f.y );
}`;
export const WEAR_VERTEX = /* glsl */ `
{
  mat4 wearM = modelMatrix;
  #ifdef USE_BATCHING
    wearM = modelMatrix * batchingMatrix;
  #endif
  #ifdef USE_INSTANCING
    wearM = modelMatrix * instanceMatrix;
  #endif
  vWearP = ( wearM * vec4( transformed, 1.0 ) ).xyz;
  // (one number to a copy, from where it stands: a barrel is not the barrel beside it)
  vWearOne = fract( sin( dot( floor( wearM[ 3 ].xz * 8.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  vWearLand = textureLod( tWearLand, ( vWearP.xz - uWearWorld.xy ) / uWearWorld.zw, 0.0 );
  vWearUp = vWearP.y - wearGround( vWearP.xz );
  vWear = aWear * ${WEAR_SPAN.toFixed(1)};
  vHouse = aHouse;
}`;

/** Where the building being planned stands, for its pieces' corners: its frame undone, its rooms' half sizes and height, its own number 0 to 1. */
export interface WearHouse { inv: THREE.Matrix4; hw: number; hd: number; h: number; tone: number }
/** The stretch of wall being laid: its frame undone (x along it, y up, z out), its length and height, the sill over this piece if there is one. */
export interface WearFace { inv: THREE.Matrix4; length: number; height: number; sill?: number; outer: boolean }

/** the plain numbers of an attribute, three to a corner; out of any other sort they are read into some */
function plain(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  if (a.array instanceof Float32Array && a.itemSize === 3 && !a.normalized && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) return a.array;
  const to = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) to[i * 3 + k] = a.getComponent(i, k);
  return to;
}
const put = (v: number) => Math.round(Math.max(-1, Math.min(1, v / WEAR_SPAN)) * 32767);

/**
 * The two sets of numbers, put on a piece of a building (its corners already in the world):
 *   aWear, metres: outside x under the eave, y under the sill of the window over it (-1: no window over it),
 *                  z along the wall from its middle, w half the wall's length.
 *                  indoors x under the ceiling, y over that floor's boards, z and w as outside.
 *   aHouse: x the building's own number (0: no building), y 1 on the outer face of a wall whose numbers are said,
 *           z 1 indoors, w 1 on the inner face of a wall whose numbers are said.
 */
export function wearPiece(g: THREE.BufferGeometry, house: WearHouse | null, face: WearFace | null) {
  // (its sums written out on plain numbers, in three's own order, so that they come out the same to the last bit: tens of
  // thousands of pieces go through here under the loading screen, and through a vector and a call for each number it was a
  // tenth of the houses' making, 2026-12-27)
  const P = plain(g.getAttribute('position')), N = plain(g.getAttribute('normal')), n = P.length / 3, index = g.getIndex()?.array;
  const wear = new Int16Array(n * 4), of = new Uint8Array(n * 4);
  if (house) {
    const corners = index?.length ?? n, h = house.inv.elements, f = face?.inv.elements;
    const tone = Math.max(1, Math.round(house.tone * 255)), third = 1 / 3;
    for (let t = 0; t < corners; t += 3) {
      const a = (index ? index[t] : t) * 3, b = (index ? index[t + 1] : t + 1) * 3, c = (index ? index[t + 2] : t + 2) * 3;
      const cx = (P[a] + P[b] + P[c]) * third, cy = (P[a + 1] + P[b + 1] + P[c + 1]) * third, cz = (P[a + 2] + P[b + 2] + P[c + 2]) * third;
      for (let k = 0; k < 3; k++) {
        const j = k === 0 ? a : k === 1 ? b : c, at = (j / 3) * 4;
        const px = P[j], py = P[j + 1], pz = P[j + 2], nx = N[j], ny = N[j + 1], nz = N[j + 2];
        // (is what this face looks out on a room? a hand off it, and drawn in from the corners, which lie in the walls)
        const x = px + (cx - px) * 0.1 + nx * 0.12, y = py + (cy - py) * 0.1 + ny * 0.12, z = pz + (cz - pz) * 0.1 + nz * 0.12;
        const w = 1 / (h[3] * x + h[7] * y + h[11] * z + h[15]);
        const qx = (h[0] * x + h[4] * y + h[8] * z + h[12]) * w, qy = (h[1] * x + h[5] * y + h[9] * z + h[13]) * w, qz = (h[2] * x + h[6] * y + h[10] * z + h[14]) * w;
        of[at] = tone;
        of[at + 2] = Math.abs(qx) < house.hw && Math.abs(qz) < house.hd && qy > -0.05 && qy < house.h + 0.4 ? 255 : 0;
        if (!face || !f) continue;
        const ox = f[0] * nx + f[4] * ny + f[8] * nz, oy = f[1] * nx + f[5] * ny + f[9] * nz, oz = f[2] * nx + f[6] * ny + f[10] * nz;
        const out = oz * (1 / (Math.sqrt(ox * ox + oy * oy + oz * oz) || 1));
        if (Math.abs(out) < 0.5) continue;
        const v = 1 / (f[3] * px + f[7] * py + f[11] * pz + f[15]);
        const along = (f[0] * px + f[4] * py + f[8] * pz + f[12]) * v, up = (f[1] * px + f[5] * py + f[9] * pz + f[13]) * v;
        const outer = face.outer && out > 0;
        of[at + (outer ? 1 : 3)] = 255;
        wear[at] = put(face.height - up);
        wear[at + 1] = put(outer ? (face.sill === undefined ? -1 : face.sill - up) : up);
        wear[at + 2] = put(along - face.length / 2);
        wear[at + 3] = put(face.length / 2);
      }
    }
  }
  // (which way a corner faces kept in four bytes for twelve: that pays for most of the two sets. The house's walls are
  // some hundred megabytes on the card.)
  const facing = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) facing[i * 4 + k] = Math.round(N[i * 3 + k] * 127);
  g.setAttribute('normal', new THREE.BufferAttribute(facing, 4, true));
  g.setAttribute('aWear', new THREE.BufferAttribute(wear, 4, true));
  g.setAttribute('aHouse', new THREE.BufferAttribute(of, 4, true));
}
