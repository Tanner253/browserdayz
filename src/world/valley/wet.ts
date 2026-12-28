// What water does to the empty valley's rock: the brook's stones pale and grey above, dark and shining at the waterline
// (their scans are of a desert's: tan and red), and the cliff beside the fall black with its spray.

import * as THREE from 'three';
import type { Lake, River } from '../../sim/water';
import type { ShaderPatch } from '../atmosphere';
import { FALL } from '../../sim/valley';
import { onLine, within } from '../worldgen/valley';

const VERTEX = ['#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
  {
    vec4 wp = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
    #endif
    vWash = ( modelMatrix * wp ).xyz;
    vStone = 0.5;
    #ifdef USE_INSTANCING
      vStone = fract( sin( dot( instanceMatrix[3].xz, vec2( 12.99, 78.23 ) ) ) * 4375.85 );
    #endif
    WATER
  }`];
/** a wash put into a rock's material: `level` what the vertex reads, `wet` how wet a point is (0 to 1), `colour` done to the dry stone */
function wash(o: { uniforms: Record<string, THREE.IUniform>; pars: string; vertex: string; wet: string; colour: string; dark: number }): ShaderPatch {
  return (s) => {
    Object.assign(s.uniforms, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWash;\nvarying float vLevel;\nvarying float vStone;\n${o.pars}`).replace(VERTEX[0], VERTEX[1].replace('WATER', o.vertex));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWash;\nvarying float vLevel;\nvarying float vStone;\nfloat washWet;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n{\n${o.colour}\nfloat ragged = 0.5 * sin( vWash.x * 7.3 + 2.0 * sin( vWash.z * 5.1 ) ) + 0.5 * sin( vWash.z * 8.7 + vWash.y * 4.0 );\nwashWet = ${o.wet};\ndiffuseColor.rgb *= mix( 1.0, ${o.dark.toFixed(2)}, washWet );\n}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, max( 0.42, roughnessFactor * 0.62 ), washWet );');
  };
}

/** the height of the water nearest each spot of the valley, a sample a metre */
const BOX = { x0: -962, x1: -708, z0: 362, z1: 462 };
function levels(rivers: River[], lakes: Lake[]): THREE.DataTexture {
  const W = BOX.x1 - BOX.x0, H = BOX.z1 - BOX.z0, d = new Uint16Array(W * H), runs = rivers.filter((r) => r.pts.length > 1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = BOX.x0 + i + 0.5, z = BOX.z0 + j + 0.5;
    let best = 12, y = -50;
    for (const r of runs) { const o = onLine(r.pts, x, z); if (o.d < best) (best = o.d), (y = r.pts[o.k][2] + (r.pts[o.k + 1][2] - r.pts[o.k][2]) * o.t); }
    for (const l of lakes) if (within(l.outline, x, z) || onLine(l.outline, x, z).d < Math.min(best, 2.5)) y = l.level;
    d[j * W + i] = THREE.DataUtils.toHalfFloat(y);
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const brookWash = (rivers: River[], lakes: Lake[]) => ({
  key: 'brook-stone',
  patch: wash({
    uniforms: { tLevel: { value: levels(rivers, lakes) } },
    pars: 'uniform sampler2D tLevel;',
    vertex: `vLevel = texture2D( tLevel, ( vWash.xz - vec2( ${BOX.x0.toFixed(1)}, ${BOX.z0.toFixed(1)} ) ) / vec2( ${(BOX.x1 - BOX.x0).toFixed(1)}, ${(BOX.z1 - BOX.z0).toFixed(1)} ) ).r;`,
    // (a hand over the water at the most, and up a stone in patches as far as it is splashed)
    wet: '1.0 - smoothstep( 0.02, 0.15 + 0.05 * ragged, vWash.y - vLevel )',
    // (no two the same grey: some warm, some blue, some dark)
    colour: 'float grey = dot( diffuseColor.rgb, vec3( 0.32, 0.54, 0.14 ) );\ndiffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 1.04, 1.0, 0.94 ), vec3( 0.95, 1.0, 1.05 ), fract( vStone * 7.0 ) ) * pow( grey, 0.8 ) * mix( 0.42, 0.82, vStone ), 0.8 );',
    dark: 0.38,
  }),
});

export const fallWash = () => ({
  key: 'fall-wet',
  patch: wash({
    uniforms: {}, pars: '', vertex: 'vLevel = 0.0;',
    wet: `( 1.0 - smoothstep( 4.2, 8.5, abs( vWash.x - ${FALL.x.toFixed(1)} ) + 1.1 * ragged ) ) * smoothstep( ${(FALL.z - 5).toFixed(1)}, ${(FALL.z + 3).toFixed(1)}, vWash.z ) * ( 1.0 - smoothstep( ${(FALL.lip + 1).toFixed(1)}, ${(FALL.lip + 3).toFixed(1)}, vWash.y ) )`,
    // (one rock for the whole bowl: the orange of a desert's block taken down to the wall's brown grey, moss left green)
    colour: 'float ochre = smoothstep( 1.25, 2.2, diffuseColor.r / max( diffuseColor.b, 0.01 ) ) * step( diffuseColor.g, diffuseColor.r );\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.03, 1.0, 0.95 ) * dot( diffuseColor.rgb, vec3( 0.3, 0.55, 0.15 ) ) * 0.8, 0.75 * ochre );', dark: 0.42,
  }),
});
