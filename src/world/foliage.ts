// Shader patches shared by every instanced foliage / prop material:
//  - wind: whole-plant sway (height-weighted) + leaf flutter
//  - LOD dithering: screen-space dissolve between LOD levels (no popping)
//  - translucency: sunlight bleeding through leaves when looking toward the sun

import * as THREE from 'three';
import type { ShaderPatch } from './atmosphere';
import { SNOW_LIFT, snowUniforms } from './snow';
import { SNOW } from './worldgen';
import { weatherProp } from './weathering';

export const wind = {
  uTime: { value: 0 },
  uWindDir: { value: new THREE.Vector3(0.8, 0, 0.6).normalize() },
  uWindStrength: { value: 1.0 },
};

export interface FoliageOpts {
  /** metres of height over which sway reaches full amplitude */
  height?: number;
  /** sway amplitude in metres at the top */
  sway?: number;
  /** leaf flutter amplitude in metres (0 for bark / rocks) */
  flutter?: number;
  /** sunlight transmission strength (leaves) */
  translucency?: number;
  // Kept for callers. Three supplies both in the shadowed incident light.
  sunDir?: THREE.Vector3;
  sunColor?: THREE.Color;
  /** the tree's crown, its model's own measure: its middle (x, y, z) and how far it reaches from its trunk */
  crown?: [number, number, number, number];
  /** whose bark or leaf it is: what is laid by kind (moss and lichen on a trunk, how much of a leaf light goes through) is a number in a uniform, never a shader of its own */
  of?: 'pine' | 'birch' | 'oak' | 'aspen' | 'ash';
  /**
   * Snow on it, where it stands above the snow line (SNOW in the world's generator; 2026-10-13: "snowcapped, with
   * snowy rocks and snowy trees"). 'leaf' catches snow on the tops of sprays and in clumps at the tips.
   * 'solid': bark and stone, on what faces the sky and not on what stands upright.
   */
  snow?: 'leaf' | 'solid';
  /** Meltwater freezes on stone below the snow cap. */
  icyRock?: boolean;
  /**
   * WHERE IT MEETS THE GROUND, for a thing seated in it (src/world/seat.ts; with `snow: 'solid'`): [how far over
   * its lowest point the ground meets it, its model's own measure; how high snow is drifted against it, metres].
   * The owner (2026-10-14): "half floating disconnected from the ground oobjects dont look good". A thing that
   * stands in the ground is damp and dark at its foot, and where snow lies the snow is banked against it: no hard
   * line between a brown stump and white ground. Painted from how high over its own foot a point of it is, which
   * its model says: nothing is asked of the ground, and nothing more is drawn.
   */
  foot?: [number, number];
  /** what it is, for the weather on it (a thing that is neither plant nor stone: src/world/weathering.ts) */
  wear?: string;
}

/**
 * Where snow lies on what stands at `o` (a place in the world): the line is ragged over the ground, not level. By
 * its height, or by its place (src/world/snow.ts: about the fort and along the track to it the ground is reckoned
 * higher than it stands). A material that has this in its shader is handed `snowUniforms` with it; one that is not
 * reads the rule by height alone.
 */
export const SNOW_LIES = /* glsl */ `${SNOW_LIFT}
float snowLies(vec3 o) {
  float ragged = sin(o.x * 0.043) * 6.0 + sin(o.z * 0.057 + 1.3) * 6.0;
  return smoothstep(${SNOW.from.toFixed(1)}, ${SNOW.full.toFixed(1)}, o.y + ragged + snowLift(o.xz));
}`;
export { snowUniforms };
// The whole tree shares its foot's climate, including during the atlas handover.
export const TREE_SNOW = /* glsl */ `${SNOW_LIFT}
uniform vec2 uRimeWind;
float treeSnow(vec3 foot) {
  float altitude = foot.y + snowLift(foot.xz);
  float frost = smoothstep(${(SNOW.from - 13).toFixed(1)}, ${(SNOW.from + 27).toFixed(1)}, altitude);
  return frost * (1.64 - 0.64 * frost);
}`;
/** snow, as paint: what the ground's own is (src/world/terrain.ts) */
export const SNOW_PAINT = 'vec3(0.80, 0.83, 0.88)';

// Age and colour follow the planted foot through both LODs and the atlas handover.
const plantTint = (tree: boolean) => /* glsl */ `
vec3 treeTint(vec2 foot, float pine) {
  vec2 seed = floor(foot * 8.0 + 0.5);
  vec2 age = fract(vec2(dot(seed, vec2(0.1371, 0.3117)), dot(seed, vec2(0.4193, 0.0737))));
  ${tree ? `
  // Most neighbours differ in value. A few turn gold, or die brown on the hill.
  float turn = smoothstep(0.903 + 0.069 * pine, 0.931 + 0.059 * pine, age.x);
  vec3 tint = 1.0 + (age.x - 0.46) * vec3(0.23, -0.025, -0.15);
  vec3 autumn = mix(vec3(1.42, 0.84, 0.64), vec3(1.30, 0.61, 0.53), pine);
  return (0.86 + 0.28 * age.y) * mix(tint, autumn, turn);` : `
  float gold = age.x - 0.5;
  return (0.82 + 0.36 * age.y) * (1.0 + gold * vec3(0.86, -0.13, -0.44));`}
}`;
export const TREE_TINT = plantTint(true);

// Reflectance relative to green. The models and the atlas use the same dry leaf colour.
export const CROWN_COLOUR = /* glsl */ `
vec3 crownColour(float pine) {
  return mix(vec3(0.655, 1.0, 0.355), vec3(0.59, 1.0, 0.31), pine);
}`;

// Three has already applied the shadow, hour and light intensity at RE_Direct, even for a bake.
// Thin surfaces need the diffuse sky lookup, but no glossy reflection or split-sum specular.
export function thinLight(source: string, leaves = false): string {
  const scatter = leaves ? '0.20 + (0.94 * uPine) * rim + 1.65 * pow4(rim)' : '0.20 + 1.65 * pow4(rim)';
  return source
    .replace('#include <lights_physical_pars_fragment>', /* glsl */ `#include <lights_physical_pars_fragment>
void thinDirect(IncidentLight light, vec3 n, vec3 eye, vec3 pigment, vec3 through, inout ReflectedLight sum) {
  float facing = dot(n, light.direction);
  float rim = max(0.0, -dot(eye, light.direction));
  float wrap = max(0.0, 0.75 * facing + 0.25);
  vec3 transmitted = through * (${scatter}) * (1.0 - 0.65 * max(facing, 0.0));
  sum.directDiffuse += light.color * RECIPROCAL_PI * pigment * (wrap + transmitted);
}
#undef RE_Direct
#undef RE_IndirectSpecular
#define RE_Direct(L,P,N,V,C,M,R) thinDirect(L,N,V,diffuseColor.rgb,plantThrough,R)`)
    .replace('#include <lights_fragment_end>', /* glsl */ `
reflectedLight.indirectDiffuse = (irradiance + iblIrradiance) * RECIPROCAL_PI * diffuseColor.rgb * plantSky;`);
}

const LEAF_VERTEX = /* glsl */ `
  vec3 q = (position - uCrown.xyz) / vec3(uCrown.w, max(uFol.x - uCrown.y, 0.01), uCrown.w);
  float shell = smoothstep(0.14, 0.91, length(q));
  float top = clamp(0.5 + 0.5 * q.y, 0.0, 1.0);
  float exposure = mix(0.33, 1.0, shell) * (0.64 + 0.36 * top);
  float bough = sin(dot(position, vec3(1.8, 3.7, -1.3)) + phase) * sin(position.z * 2.8 + position.y);
  vec3 tint = uFolBake ? vec3(1.0) : treeTint(origin.xz, uPine);
  tint *= 1.0 + vec3(0.27, 0.09, -0.12) * bough;
  float openSky;
  if (uCrown.y == 0.0) {
    // A rosette opens sideways as well as upwards. Its outer leaves clear the crowded foot.
    float clear = max(smoothstep(0.0, 0.83, q.y), smoothstep(0.09, 0.63, length(q.xz)));
    openSky = mix(0.40, 1.0, clear);
    tint = mix(vec3(1.0), tint, 0.32) * mix(0.56, 1.0, clear);
  } else {
    // Needles see light between neighbouring sprays even deep in the crown.
    openSky = mix(0.26 + 0.74 * exposure, 0.86 + 0.35 * shell + 0.15 * top, uPine);
    vec3 heart = mix(vec3(0.83, 0.60, 0.52), vec3(0.73, 0.86, 0.92), uPine);
    tint *= mix(heart, vec3(1.03, 1.0, 1.0), shell);
    tint *= mix(vec3(1.0), vec3(0.86, 0.9, 0.9), uPine);
  }
  vLeaf = vec4(tint, openSky);
  vSpray = vec4(0.0);
  if (vFolSnow > 0.0 || uFolBake) {
    vec2 reach = (mat3(modelMatrix) * rot * vec3(q.x, 0.0, q.z)).xz;
    float upwind = uFolBake ? 0.0 : -dot(reach, uRimeWind) * inversesqrt(0.12 + dot(reach, reach));
    float rim = smoothstep(0.18, 0.48, length(q.xz) + 0.18 * top * top);
    // The artist's normals point away from the crown. Remove that rise to find the top of each spray.
    float clump = fract(lp * 0.32) * 2.0 - 1.0;
    float seat = 0.31 * normal.y - 0.79 * (top - 0.5) + 0.085 * upwind;
    seat += 0.24 * clump + 0.46 * (0.425 - uv.y);
    // Only the exposed rim above the natural snow line carries hoar in addition to plates.
    rim *= 1.0 + 0.11 * smoothstep(${SNOW.from.toFixed(1)}, ${SNOW.full.toFixed(1)}, origin.y);
    vSpray = vec4(uv.y, clump, rim, seat);
  }
`;

// Close by the leaf's picture is read sharper than its size asks, which gives each needle its edge. Kept up further off it
// left single leaves between the dots, and a crown at 15 to 40 m ended in hard black specks (the picture is drawn without
// multisampling as a rule, so nothing softens them after). So the sharpness goes as the leaf grows small, and what its
// smaller copies lose in cover is given back. The middle mesh (positive fade-in)
// has larger sprays, a pine's by 55% and a broadleaf's by 15%, and needs that much less of the allowance.
const leafCut = (tree: boolean) => THREE.ShaderChunk.map_fragment
  .replace('vec4 sampledDiffuseColor', `vec2 leafDx = dFdx(vMapUv), leafDy = dFdy(vMapUv);
  float leafSmall = 0.5 * log2(max(max(dot(leafDx, leafDx), dot(leafDy, leafDy)), 1e-12)) + log2(float(textureSize(map, 0).x));
  vec4 sampledDiffuseColor`)
  .replace('texture2D( map, vMapUv )', `texture2D( map, vMapUv, ${tree ? 'uFolBake ? -1.0 : ' : ''}mix(-0.82, ${tree ? '-0.32 * (1.0 - uPine)' : '0.0'}, clamp(leafSmall - 0.2, 0.0, 1.0)) )`)
  .replace('diffuseColor *= sampledDiffuseColor;', `${tree ? 'if (!uFolBake) ' : ''}sampledDiffuseColor.a *= 1.0 + ${tree ? '(0.085 + 0.055 * uPine - (0.025 + 0.023 * uPine) * step(0.0, uLod.x))' : '0.14'} * clamp(leafSmall - 0.4, 0.0, 3.0);
  diffuseColor *= sampledDiffuseColor;`);

const LEAF_PAINT = /* glsl */ `
vec3 leaf = diffuseColor.rgb;
leaf.rb += (leaf.gg - leaf.rb) * (vec2(0.06, 0.09) * uPine);
#ifdef TREE_CROWN
// (a broadleaf crown against the sky was a brighter green than any May has: near to, where the photograph is the colour)
if (uPine < 0.5) leaf = mix(leaf, mix(vec3(dot(leaf, vec3(0.25, 0.65, 0.1))), leaf, 0.74) * 0.9, 1.0 - 0.8 * vCrownRange);
// Leave the photographed colour close up. Carry its green detail through the handover.
leaf.rb = mix(leaf.rb, leaf.gg * crownColour(uPine).rb, 0.91 * vCrownRange);
#endif
diffuseColor.rgb = leaf * vLeaf.rgb;
float cap = 0.0;
if (vFolSnow > 0.0 || uFolBake) {
  // Let the needle photograph break the lip of the plate. Only some tips carry its weight.
  float seat = vSpray.w + clamp(1.5 * (leaf.g - 0.085), -0.092, 0.092);
  seat += 0.21 * smoothstep(0.66, 0.98, vSpray.x) * smoothstep(-0.18, 0.32, vSpray.y);
  float plate = smoothstep(-0.035, 0.047, seat);
  cap = max(min(vSpray.z, 1.0) * plate, vSpray.z - 1.0);
  diffuseColor.rgb *= 1.0 - 0.34 * uPine * vFolSnow;
}
float laid = cap * vFolSnow;
vec3 rime = mix(vec3(0.36, 0.48, 0.64), ${SNOW_PAINT}, cap);
diffuseColor.rgb = mix(diffuseColor.rgb, rime, laid);
float plantSky = mix(vLeaf.a, 0.94, laid);
vec3 plantThrough = mix(vec3(1.14, 0.98, 0.42), vec3(1.44, 0.96, 0.18), uPine)
                  * (uTrans * (1.0 - laid) * vLeaf.a * (1.0 - 0.58 * uPine * vFolSnow));
`;

const BARK_PAINT = /* glsl */ `
  float north = smoothstep(-0.38, 0.88, -folN.z);
  float low = 1.0 - smoothstep(0.05, 1.9, vFolOver);
  float grain = dot(diffuseColor.rgb, vec3(0.3, 0.58, 0.12));
  float field = sin(dot(vFolWorld, vec3(4.7, 3.2, 5.4))) * sin(dot(vFolWorld, vec3(8.6, -4.3, -6.1)));
  float speck = 1.0 - abs(fract(grain * 4.5 + field * 0.19) * 2.0 - 1.0);
  float damp = 0.56 * north + 0.45 * low + 0.25 * field;
  float moss = smoothstep(0.49, 0.94, damp + 0.14 * speck) * (0.30 + 0.70 * low);
  float lichen = smoothstep(0.75, 0.94, speck) * smoothstep(0.38, 0.69, damp);
  vec3 bark = mix(diffuseColor.rgb, vec3(0.056, 0.081, 0.026) * (0.58 + 2.3 * grain), moss * 0.83);
  diffuseColor.rgb = mix(bark, vec3(0.24, 0.26, 0.17), 0.43 * lichen) * vBarkShade;
`;

/** Returns per-material LOD fade uniform plus the shader patch. */
export function foliagePatch(opts: FoliageOpts): { patch: ShaderPatch; lod: { value: THREE.Vector4 } } {
  const lod = { value: new THREE.Vector4(-2, -1, 1e6, 1e6 + 1) };
  const height = opts.height ?? 10;
  const leaf = opts.snow === 'leaf';
  const bark = !!opts.crown && opts.snow === 'solid';
  const foot = opts.foot && opts.snow === 'solid' ? { value: new THREE.Vector2(...opts.foot) } : null;
  const moving = leaf || bark;
  const pars = /* glsl */ `
varying float vFolVis;
${opts.snow ? 'varying float vFolSnow;' : ''}
${foot ? 'uniform vec2 uFoot; uniform bool uIcyRock; varying float vFolOver; varying vec3 vFolWorld;' : ''}
${moving ? 'uniform vec4 uCrown; uniform bool uFolBake; uniform float uPine;' : ''}
${moving && opts.crown ? '#define TREE_CROWN\nvarying float vCrownRange;' : ''}
${bark ? 'varying float vBarkShade;' : ''}
${leaf ? 'varying vec4 vLeaf; varying vec4 vSpray;' : ''}`;

  const wear = opts.wear === undefined ? null : weatherProp(opts.wear);
  const patch: ShaderPatch = (shader) => {
    Object.assign(shader.uniforms, wind, {
      uLod: lod,
      uFol: { value: new THREE.Vector3(height, opts.sway ?? 0, opts.flutter ?? 0) },
      uCrown: { value: new THREE.Vector4(...(opts.crown ?? [0, height * 0.43, 0, height * 0.52])) },
      uPine: { value: opts.of === 'pine' ? 1 : 0 },
      uTrans: { value: opts.translucency ?? 0 },
      uFolBake: { value: false },
    }, opts.snow ? snowUniforms : null, foot ? { uFoot: foot, uIcyRock: { value: !!opts.icyRock } } : null);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
uniform float uTime;
uniform vec3 uWindDir;
uniform float uWindStrength;
uniform vec3 uFol;
uniform vec4 uLod;
${pars}
${leaf ? plantTint(!!opts.crown) : ''}
${moving ? TREE_SNOW : opts.snow ? SNOW_LIES : ''}`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
{
  vec3 instO = vec3(0.0);
  mat3 rot = mat3(1.0);
  #ifdef USE_INSTANCING
    instO = instanceMatrix[3].xyz;
    rot = mat3(instanceMatrix);
  #endif
  vec3 origin = (modelMatrix * vec4(instO, 1.0)).xyz;
  float d = distance(origin, cameraPosition);
  ${moving && opts.crown ? 'vCrownRange = smoothstep(12.0, 33.0, d);' : ''}
  // (coming in it keeps the dots that what it takes over from lets go, and going out the others: both by the same dots, a
  // trunk was half holes all the way through the change. Under nothing: coming in)
  float comes = smoothstep(uLod.x, uLod.y, d);
  vFolVis = comes < 1.0 ? comes - 1.0 : 1.0 - smoothstep(uLod.z, uLod.w, d);
  ${moving ? 'vFolSnow = treeSnow(origin);' : opts.snow ? 'vFolSnow = snowLies(origin);' : ''}
  ${moving ? `
  if (uFolBake) vFolSnow = 0.0;
  float phase = dot(origin.xz, vec2(0.071, 0.113));
  float h = clamp(position.y / uFol.x, 0.0, 1.5);
  vec3 lw = normalize(transpose(rot) * uWindDir);
  float gust = 0.65 + 0.35 * sin(uTime * 0.31 + phase * 0.5) * sin(uTime * 0.17 + phase);
  float s = uFol.y * uWindStrength * gust * h * h;
  transformed += lw * s * (0.6 + 0.4 * sin(uTime * 1.1 + phase));
  transformed += cross(lw, vec3(0.0, 1.0, 0.0)) * s * 0.3 * sin(uTime * 1.7 + phase * 1.3);
  ${leaf ? `
  float fl = uFol.z * uWindStrength * (0.4 + h);
  float lp = dot(position, vec3(1.7, 2.3, 1.1));
  transformed += vec3(sin(uTime * 6.1 + lp), sin(uTime * 7.3 + lp * 1.3) * 0.6, cos(uTime * 5.7 + lp)) * fl;
  ${LEAF_VERTEX}` : `
  float under = smoothstep(0.14, 0.85, position.y / max(uCrown.y, 0.1));
  vBarkShade = 1.0 - 0.36 * under * (1.0 - smoothstep(0.08, 0.75, length(position.xz) / uCrown.w));`}` : ''}
  ${foot ? `
  vFolWorld = origin + mat3(modelMatrix) * rot * position;
  vFolOver = (position.y - uFoot.x) * length(mat3(modelMatrix) * rot[1]);` : ''}
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${pars}\nuniform float uTrans;\n${bark ? 'uniform vec2 uRimeWind;' : ''}\n${leaf && opts.crown ? 'uniform vec4 uLod;\n' + CROWN_COLOUR : ''}`)
      .replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
if (vFolVis < 0.999) {
  float dots = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (vFolVis < 0.0 ? dots < -vFolVis : dots >= vFolVis) discard;
}`);

    if (leaf) {
      shader.fragmentShader = thinLight(shader.fragmentShader, true)
        .replace('#include <common>', '#define WET_SHINE 0.3\n#include <common>')
        .replace('#include <map_fragment>', leafCut(!!opts.crown) + `
// Preserve the stem of each deciduous spray and a few sheltered clusters.
float shed = 0.0;
#ifdef USE_MAP
if (${opts.crown ? 'uPine < 0.5' : 'false'} && (vFolSnow > 0.0 || uFolBake)) {
  shed = clamp(0.18 + 1.52 * abs(vMapUv.x - 0.5) + 0.31 * vSpray.y + 0.16 * vSpray.x, 0.0, 1.0);
  if (vFolSnow * shed > 0.46) discard;
}
#endif`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${LEAF_PAINT}`)
        .replace('#include <normal_fragment_begin>', `${opts.crown ? THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '') : '#include <normal_fragment_begin>'}
if (laid > 0.0) normal = normalize(normal + viewMatrix[1].xyz * (1.35 * laid * cap));`)
        .replace('#include <opaque_fragment>', /* glsl */ `
#if NUM_DIR_LIGHTS > 0 && !defined(USE_CSM)
  if (uFolBake) {
    // Reuse the bake's shadow for the upturned snow, without the green light through the needle.
    vec3 snowN = normalize(normal + viewMatrix[1].xyz * (1.35 * cap * cap));
    float sun = directLight.color.g * max(0.0, 0.75 * dot(snowN, directLight.direction) + 0.25);
    // Bias the winter mask above zero so the bake's firefly clamp preserves shed leaves.
    outgoingLight.b = 1.0 + (shed > 0.46 ? -shed : cap * (rime.g / 0.83) * RECIPROCAL_PI * (sun + 0.94 * (irradiance.g + iblIrradiance.g)));
    // The alpha test already cut the spray. A second partial cut at resolve thins the whole tree.
    outgoingLight.rg = vec2(outgoingLight.g, 0.0);
    diffuseColor.a = 1.0;
  }
#endif
#include <opaque_fragment>`);
    } else if (opts.snow === 'solid') {
      shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', /* glsl */ `#include <metalnessmap_fragment>
${bark ? 'float twigFrost = 0.0;' : ''}
{
  vec3 folN = normalize(vNormal) * mat3(viewMatrix);
  ${bark && foot ? BARK_PAINT : ''}
  ${foot ? `
  float footRag = 0.5 + 0.5 * sin(vFolWorld.x * 9.1 + vFolWorld.z * 7.3) * sin(vFolWorld.z * 11.7 - vFolWorld.x * 5.3);
  diffuseColor.rgb *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.12 + 0.22 * footRag, vFolOver));` : ''}
  ${bark ? `if (vFolSnow > 0.0 || uFolBake) {
    // Upright bark keeps a narrow windward stripe. Only branches can hold a broad cap.
    float stripe = uFolBake ? 0.10 : smoothstep(0.78, 0.98, -dot(folN.xz, uRimeWind) + 0.07 * (diffuseColor.g - 0.1));
    twigFrost = max(0.52 * stripe, 0.88 * smoothstep(0.41, 0.85, folN.y));
  }` : ''}
  if (vFolSnow > 0.0) {
    float laid = vFolSnow * ${bark ? 'twigFrost' : 'smoothstep(0.3, 0.7, folN.y)'};
    ${foot && !bark ? `if (uIcyRock) {
      // Keep the run in one place down the face. Break the snow lip with its grain.
      float grain = diffuseColor.g - 0.14;
      float up = folN.y + 0.25 * (footRag - 0.5) - 0.42 * grain;
      float ice = smoothstep(0.56, 0.91, footRag - grain) * smoothstep(-0.16, 0.35, up);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.48, 0.55, 0.63) + ice * vec3(0.14, 0.21, 0.27), vFolSnow);
      roughnessFactor = mix(roughnessFactor, 0.42 - 0.17 * ice, vFolSnow);
      laid = vFolSnow * smoothstep(0.37, 0.71, up);
    }` : ''}
    ${foot && !bark ? 'laid = max(laid, vFolSnow * (1.0 - smoothstep(0.0, uFoot.y * (0.45 + 1.1 * footRag), vFolOver)));' : ''}
    diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_PAINT}, laid);
    roughnessFactor = mix(roughnessFactor, 0.65, laid);
    metalnessFactor *= 1.0 - laid;
  }
}`);
      if (bark) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
// Roll off white bark in open sun without lifting the shaded foot.
float chalk = max(0.0, outgoingLight.g - 0.125);
outgoingLight *= 1.0 / (1.0 + 2.65 * chalk * vCrownRange * (1.0 - vFolSnow));
if (uFolBake) {
  outgoingLight.b = 1.0 + twigFrost * min(1.0, outgoingLight.g / max(0.025, diffuseColor.g));
  outgoingLight.r = 0.0;
}
#include <opaque_fragment>`);
    }
    wear?.patch(shader);
  };
  return { patch, lod };
}

export function setLodFade(lod: { value: THREE.Vector4 }, fadeIn: [number, number] | null, fadeOut: [number, number] | null) {
  lod.value.set(fadeIn ? fadeIn[0] : -2, fadeIn ? fadeIn[1] : -1, fadeOut ? fadeOut[0] : 1e6, fadeOut ? fadeOut[1] : 1e6 + 1);
}
