// Rock that meets the ground without a seam (the owner, 2026-10-16: "the mesh should blend i dont like the clipping").
// A scanned rock's own material, made so that within a metre of the ground under it (the terrain's own height, read as
// the terrain is drawn: the same triangles) it fades into the ground's own picture there: the canyon's layered rock on
// a face, scree or sand on the level, its edge broken by noise, its facing bent to the ground's, its gloss gone. So a
// piece stands in the ground and not on it, and no hard line runs round its foot. Shared: the pass's walls and cave
// mouths (src/world/caves.ts), the canyon country's outcrops (src/world/outcrops.ts), the world's boulders.
//
//   const b = blendPatch(terrain.heightTex, 'dune')        // 'dune': on sand, the level ground is the dunes' picture
//   atmo.register(material, b.patch, b.key)                // or laid after a patch of one's own (one patch a material):
//   atmo.register(material, (sh) => { mine(sh); b.patch(sh); }, `mine+${b.key}`)

import * as THREE from 'three';
import { assets } from '../core/assets';
import type { ShaderPatch } from './atmosphere';
import { CANYON_BEDS_GLSL, canyonBedsUniforms } from './canyon-beds';
import { KINDS, paintKind } from './ground';
import { worldUniforms } from './terrain';
import { CELL } from './worldgen';

export const BLEND = {
  /** metres over the ground over which a rock fades into it */
  reach: 0.9,
  /** metres either way its edge is broken by noise */
  edge: 0.45,
};

/** the ground a rock fades into on a face, and on the level: the ground's own kinds (src/world/ground.ts) */
type Flat = 'grit' | 'dune' | 'beach' | 'stony' | 'cracked';

const ready = new Map<string, Record<string, THREE.IUniform>>();
function uniformsFor(heightTex: THREE.Texture, flat: Flat) {
  const key = `${heightTex.uuid}:${flat}`;
  let u = ready.get(key);
  if (u) return u;
  const tex = (id: string) => assets.texture(assets.manifest.textures[id].diff, { srgb: true, repeat: true });
  const face = KINDS.canyon, level = paintKind(flat, assets.manifest.textures);
  u = {
    ...worldUniforms(),
    ...canyonBedsUniforms(),
    tBlendH: { value: heightTex },
    tBlendFace: { value: tex(face.tex) },
    tBlendLevel: { value: tex(level.tex) },
    uBlendSize: { value: new THREE.Vector4(face.size, level.size, BLEND.reach, BLEND.edge) },
    uBlendFaceTint: { value: new THREE.Vector3(...face.tint) },
    uBlendLevelTint: { value: new THREE.Vector3(...level.tint) },
  };
  ready.set(key, u);
  return u;
}

/**
 * A hole opened in the ground (a cave's mouth: src/sim/pass.ts caveMouths), as the terrain's wells take it: its middle,
 * its turn, its half sizes, and its floor. In it the ground's heights are of the rock cut away, metres over the floor
 * there, and a rock stood in it read them: painted as the ground up to them, a block by a mouth was a wedge of sand.
 */
export interface BlendHole {
  x: number;
  z: number;
  rot: number;
  hx: number;
  hz: number;
  floor: number;
}

/** The fade as a patch of its own and the key its programs are kept by, to be laid after another patch (see the head of this file). */
export function blendPatch(heightTex: THREE.Texture, flat: Flat = 'grit', holes: BlendHole[] = []): { patch: ShaderPatch; key: string } {
  const u = uniformsFor(heightTex, flat), n = holes.length;
  const hole = n
    ? {
        uBlendHoleA: { value: holes.map((h) => new THREE.Vector4(h.x, h.z, Math.cos(h.rot), Math.sin(h.rot))) },
        uBlendHoleB: { value: holes.map((h) => new THREE.Vector4(h.hx, h.hz, h.floor, 0)) },
      }
    : {};
  return {
    key: `rock-blend:${flat}:${n}`,
    patch: (shader) => {
      Object.assign(shader.uniforms, u, hole);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vBlendPos; varying float vBedTilt;\n${holesGlsl(n, 'vertex')}`)
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
          {
            vec4 bp = vec4( transformed, 1.0 );
            #ifdef USE_INSTANCING
              bp = instanceMatrix * bp;
            #endif
            vBlendPos = ( modelMatrix * bp ).xyz;
            vBedTilt = 0.0;
            #ifdef USE_INSTANCING
              vec3 axis = normalize(mat3(modelMatrix) * instanceMatrix[1].xyz);
              vec3 arm = vBlendPos - (modelMatrix * instanceMatrix[3]).xyz;
              vBedTilt = dot(arm, axis - vec3(0.0, 1.0, 0.0));
            #endif
            ${n ? 'blendHoleAt( vBlendPos.xz );' : ''}
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${BLEND_GLSL}\n${holesGlsl(n, 'fragment')}`)
        .replace(
          '#include <map_fragment>',
          /* glsl */ `#include <map_fragment>
          // the ground under the point, which way it faces, and how far over it the point is (its edge broken)
          float bGround;
          vec4 bSides = blendHeights(vBlendPos.xz, bGround);
          bGround = blendFloor(bGround);
          vec3 bN = normalize(vec3(blendFloor(bSides.x) - blendFloor(bSides.y), ${CELL.toFixed(1)}, blendFloor(bSides.z) - blendFloor(bSides.w)));
          vec3 bFold = texture2D( tCanyonMacro, desertFold(vBlendPos) ).rgb;
          vec3 bChip = texture2D( tCanyonMacro, desertChip(vBlendPos) ).rgb - 0.5;
          float bBreak = dot(vec3(bFold.g - 0.5, bChip.rb), vec3(0.8, 0.76, 0.44)) * uBlendSize.w;
          float bStone = smoothstep(0.34, 0.73, canyonExposure(1.0 - bN.y, canyonRubble(bFold.rb, bChip.rb)));
          // (on level ground what lies on a rock is what the wind left there: thick where the rock lies back, a hand high
          // against a steep side. A metre of it up a boulder's upright face was a pale skirt)
          vec3 bRock = inverseTransformDirection( normalize( vNormal ), viewMatrix );
          float bLies = max( bStone, mix( 0.12, 0.92, smoothstep( 0.3, 0.85, bRock.y + bChip.r * 0.23 ) ) );
          float bGap = vBlendPos.y - bGround + bBreak * bLies;
          float bK = ( 1.0 - smoothstep( 0.0, uBlendSize.z * bLies, bGap ) ) * smoothstep( -4.5, -3.5, bGap );
          // (in its beds, read as the terrain reads the canyon on a face: src/world/canyon-beds.ts)
          float bBow;
          // The stone has tipped since it broke off. Return to the cliff's level at the buried edge.
          vec3 bP = vBlendPos;
          bP.y += (vBedTilt + 0.26 * bFold.g + 0.08 * bChip.b - 0.13) * (1.0 - bK);
          vec3 bBeds = canyonBeds( bP, bBow );
          vec2 bUv = canyonFaceUv( vBlendPos, bN, bBow ) / uBlendSize.x;
          vec2 bSandUv = ( vBlendPos.xz + bRock.xz * max( vBlendPos.y - bGround, 0.0 ) ) / uBlendSize.y;
          vec2 bUx = dFdx(bUv), bUy = dFdy(bUv), bSx = dFdx(bSandUv), bSy = dFdy(bSandUv);
          float bSun = 0.0;
          #ifdef ATMO_SUN_DIR
            bSun = max(0.0, dot(mix(bRock, bN, bK), ATMO_SUN_DIR)) * uDaylight;
          #endif
          ${STONE_GRAIN}
          if (bK > 0.0) {
            vec3 bFace = vec3(0.0), bLevel = vec3(0.0);
            if (bStone > 0.0) {
              bFace = canyonFace(tBlendFace, bUv, bUx, bUy, ${KINDS.canyon.far.toFixed(3)}, vBlendPos) * uBlendFaceTint * bBeds;
              bFace = canyonFinish(bFace, bSun, smoothstep(0.44, 0.82, bN.y));
            }
            if (bStone < 1.0) bLevel = textureGrad(tBlendLevel, bSandUv, bSx, bSy).rgb * uBlendLevelTint;
            vec3 bFoot = mix(bLevel, bFace, bStone) * (1.0 - 0.72 * bStone * (1.0 - bStone));
            bFoot *= 1.0 - 0.32 * (1.0 - bLies) * (1.0 - bStone);
            diffuseColor.rgb = mix(diffuseColor.rgb, groundKnee(bFoot), bK);
          }`,
        )
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(clamp(roughnessFactor + 0.19 * bCrack + 0.11 * bDust - 0.065 * bWear, 0.38, 1.0), 0.95, bK);`)
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          normal = normalize(mix(normal - mat3(viewMatrix) * bSlope, mat3(viewMatrix) * bN, bK * 0.85));`,
        );
    },
  };
}

// The scan supplies the stone's colour. Only the relief of cliff_side crosses the UV seams.
const STONE_GRAIN = /* glsl */ `
  vec3 bx = dFdx(vBlendPos), by = dFdy(vBlendPos);
  float bend = (dot(dFdx(bRock), bx) + dot(dFdy(bRock), by)) / max(1e-9, dot(bx,bx) + dot(by,by));
  float bWear = smoothstep(0.5, 3.2, bend) * (0.65 + 0.55 * bChip.r);
  float bRange = 1.0 - smoothstep(31.0, 40.0, length(vViewPosition));
  vec3 pFine = vec3(vBlendPos.x, -vBlendPos.y - vBedTilt - 0.22 * bBow, vBlendPos.z) / 1.28;
  vec3 dxFine = dFdx(pFine), dyFine = dFdy(pFine);
  float bGrain = 0.0;
  if (bRange > 0.0) {
    vec3 w = bRock * bRock;
    w = max(w * w - 0.015, 0.0);
    w /= dot(w, vec3(1.0));
    vec3 scan = vec3(0.0);
    if (w.x > 0.0) scan += w.x * textureGrad(tBlendFace, pFine.zy, dxFine.zy, dyFine.zy).rgb;
    if (w.y > 0.0) scan += w.y * textureGrad(tBlendFace, pFine.xz, dxFine.xz, dyFine.xz).rgb;
    if (w.z > 0.0) scan += w.z * textureGrad(tBlendFace, pFine.xy, dxFine.xy, dyFine.xy).rgb;
    // Centre on the photograph's linear mean, including its dark joints.
    bGrain = clamp(dot(scan, vec3(0.27,0.63,0.10)) / 0.119 - 1.0, -0.87, 1.42) * bRange;
  }
  // Convert screen differences to a surface slope in metres. Limit it at silhouettes.
  vec3 rx = cross(by, bRock), ry = cross(bRock, bx);
  float det = dot(bx, rx);
  vec3 bSlope = 0.008 * (rx * dFdx(bGrain) + ry * dFdy(bGrain));
  bSlope *= sign(det) * inversesqrt(max(1e-20, det * det + 5.0 * dot(bSlope, bSlope)));
  float bCrack = smoothstep(0.24, 0.66, -bGrain);
  float bDust = smoothstep(0.36, 0.95, bRock.y + 0.30 * bChip.g + 0.27 * smoothstep(0.2, 2.0, -bend) - 0.12 * bGrain);
  vec3 bColour = canyonFinish(diffuseColor.rgb * mix(vec3(1.0), bBeds, 0.68), bSun, bDust);
  diffuseColor.rgb = bColour * (1.0 + 0.49 * bGrain + 0.18 * bWear - 0.13 * bCrack);
`;

/**
 * The ground's pictures held down as the terrain holds them (src/world/terrain.ts: a scan's pale stones over 0.34 of
 * white kept to a fifth of their rise): a picture of the ground laid on anything else, and not held so, reads as a
 * pale patch where it meets the ground itself (the carved mouths did, 2026-10-16).
 */
export const GROUND_KNEE = /* glsl */ `
  vec3 groundKnee( vec3 c ) {
    float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
    return c * ( l < 0.34 ? 1.0 : ( 0.34 + ( l - 0.34 ) * 0.22 ) / max( l, 1e-4 ) );
  }
`;

/**
 * the ground's height, or a hole's floor in a hole (BlendHole: in the frame the terrain's wells are read in). Which
 * hole a point is in is asked of each corner of the rock (`blendHoleAt`), not of each pixel: five readings of the ground
 * to a pixel, nine holes to each, was the pass's walls' whole frame over again.
 */
const holesGlsl = (n: number, stage: 'vertex' | 'fragment') =>
  !n
    ? stage === 'vertex'
      ? ''
      : 'float blendFloor(float h) { return h; }'
    : stage === 'vertex'
      ? /* glsl */ `
  uniform vec4 uBlendHoleA[${n}];
  uniform vec4 uBlendHoleB[${n}];
  varying vec2 vBlendHole;
  void blendHoleAt( vec2 p ) {
    vBlendHole = vec2( 0.0, 0.0 );
    for ( int i = 0; i < ${n}; i++ ) {
      vec2 d = p - uBlendHoleA[i].xy;
      vec2 l = vec2( d.x * uBlendHoleA[i].z - d.y * uBlendHoleA[i].w, d.x * uBlendHoleA[i].w + d.y * uBlendHoleA[i].z );
      if ( abs( l.x ) < uBlendHoleB[i].x && abs( l.y ) < uBlendHoleB[i].y ) vBlendHole = vec2( 1.0, uBlendHoleB[i].z );
    }
  }`
      : /* glsl */ `
  varying vec2 vBlendHole;
  float blendFloor(float h) {
    // (the floor carried with how much of a corner is in a hole, and so read back whole between corners)
    return vBlendHole.x > 0.5 ? min( h, vBlendHole.y / vBlendHole.x ) : h;
  }`;

/**
 * The canyon's picture on a face as the terrain lays it at a distance (src/world/terrain.ts groundKind): from 18 to 70 m
 * off a copy KINDS.canyon.far as large comes in, up to 55% of it, its light and dark drawn out about the picture's own
 * mean; past 100 m the near copy goes to that mean. Read only at its near size, the carved rock round a mouth was the
 * same rock at a finer grain, a rectangle on the wall seen from across the pass. `far`: the far copy's share of the size.
 */
export const CANYON_FACE_GLSL = /* glsl */ `
  vec3 canyonFace( sampler2D t, vec2 uv, vec2 gx, vec2 gy, float far, vec3 P ) {
    float d = length( P - cameraPosition ), farBlend = smoothstep( 18.0, 70.0, d ), nearKeep = 1.0 - smoothstep( 100.0, 170.0, d );
    float farShare = 0.55 * farBlend + 0.3 * ( 1.0 - nearKeep );
    vec3 mean = textureLod( t, vec2( 0.5 ), 12.0 ).rgb, c = mean;
    if ( nearKeep > 0.0 ) c = mix( mean, textureGrad( t, uv, gx, gy ).rgb, nearKeep );
    if ( farShare > 0.0 ) c = mix( c, max( mean + ( textureGrad( t, uv * far, gx * far, gy * far ).rgb - mean ) * 1.8, 0.0 ), farShare );
    return c;
  }
`;

const BLEND_GLSL = /* glsl */ `
  ${GROUND_KNEE}
  ${CANYON_BEDS_GLSL}
  ${CANYON_FACE_GLSL}
  uniform sampler2D tBlendH, tBlendFace, tBlendLevel;
  uniform vec4 uWorld;
  uniform vec2 uWorldRes;
  uniform vec4 uBlendSize;
  uniform vec3 uBlendFaceTint, uBlendLevelTint;
  varying vec3 vBlendPos;
  varying float vBedTilt;
  float blendH( ivec2 c ) {
    c = clamp( c, ivec2( 0 ), ivec2( uWorldRes ) - 1 );
    return texelFetch( tBlendH, c, 0 ).r;
  }
  float blendPlane(vec4 h, vec2 f) {
    return h.x + dot(h.yz - h.xx, f) + max(0.0, f.x + f.y - 1.0) * (h.x + h.w - h.y - h.z);
  }
  // The four half-cell offsets straddle at most one extra row and one extra column.
  // Share the eight heights while preserving the terrain's exact diagonal.
  vec4 blendHeights(vec2 p, out float centre) {
    vec2 g = ( p - uWorld.xy ) / ${CELL.toFixed(4)};
    vec2 i = floor( g ), f = g - i;
    ivec2 c = ivec2( i );
    vec4 h = vec4(blendH(c), blendH(c + ivec2(1,0)), blendH(c + ivec2(0,1)), blendH(c + 1));
    centre = blendPlane(h, f);
    ivec2 e = ivec2(step(vec2(0.5), f)) * 3 - 1;
    vec2 x = vec2(blendH(c + ivec2(e.x,0)), blendH(c + ivec2(e.x,1)));
    vec2 z = vec2(blendH(c + ivec2(0,e.y)), blendH(c + ivec2(1,e.y)));
    vec2 dx = vec2(fract(f.x + 0.5), f.y), dz = vec2(f.x, fract(f.y + 0.5));
    return vec4(blendPlane(f.x < 0.5 ? vec4(x.x,h.x,x.y,h.z) : h, dx),
                blendPlane(f.x < 0.5 ? h : vec4(h.y,x.x,h.w,x.y), dx),
                blendPlane(f.y < 0.5 ? vec4(z,h.xy) : h, dz),
                blendPlane(f.y < 0.5 ? h : vec4(h.zw,z), dz));
  }
`;
