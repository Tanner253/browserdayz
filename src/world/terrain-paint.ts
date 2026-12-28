// The phone shader and the cuts and occlusion shared by both paints.
import { FOLD_GLSL } from './beyond';
import { SNOW_LIFT } from './snow';
import { SNOW } from './worldgen';

/** how many basements' openings the ground's shader can leave undrawn */
export const MAX_WELLS = 48;
export const WELL_PARS = /* glsl */ `
uniform vec4 uWellA[${MAX_WELLS}];
uniform vec4 uWellB[${MAX_WELLS}];
uniform int uWells;
`;
/** (in the frame of each opening, as src/sim/basements.ts turns a point of the world: inside it, nothing is drawn) */
export const WELL_CUT = /* glsl */ `
for (int i = 0; i < ${MAX_WELLS}; i++) {
  if (i >= uWells) break;
  vec2 d = vTerrainPos.xz - uWellA[i].xy;
  vec2 l = vec2(d.x * uWellA[i].z - d.y * uWellA[i].w, d.x * uWellA[i].w + d.y * uWellA[i].z);
  if (abs(l.x) < uWellB[i].x && abs(l.y) < uWellB[i].y) discard;
}
`;

export const TERRAIN_PARS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tAlbedo;
uniform sampler2DArray tNormal;
uniform sampler2DArray tArm;
uniform sampler2D tSplat;
uniform sampler2D tDesert;
// (the computer's ground colours, a point to every two metres: scripts/ground-colour.mjs)
uniform sampler2D tGroundColour;
uniform sampler2D tMacro;
uniform vec4 uTile;
// (the world's north-west corner and its size in metres; its samples across and down)
uniform vec4 uWorld;
uniform vec2 uWorldRes;
varying vec3 vTerrainPos;
varying vec3 vTerrainNormal;
#define SNOW_FROM ${SNOW.from.toFixed(1)}
#define SNOW_FULL ${SNOW.full.toFixed(1)}
// (the upward part of the ground's normal on the steepest slope snow lies on)
#define SNOW_STEEP ${(1 / Math.hypot(1, SNOW.slope)).toFixed(3)}
// (where snow lies by place: how much higher a spot is reckoned to stand than it does)
${SNOW_LIFT}

// rotate uv by a per-cell random angle; two overlapping cells are blended to kill tiling
vec2 tRot(vec2 uv, float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * uv; }
`;

// Height-blended splat with dual-scale sampling to hide repetition.
export const TERRAIN_SAMPLE = /* glsl */ `
vec2 splatUv = (vTerrainPos.xz - uWorld.xy) / uWorld.zw;
// (past the map's edge its ground is turned over: src/world/beyond.ts)
${FOLD_GLSL}
splatUv = splatUv * (uWorldRes - 1.0) / uWorldRes + 0.5 / uWorldRes;
vec4 macro = texture2D(tMacro, vTerrainPos.xz / 190.0);
vec4 macro2 = texture2D(tMacro, vTerrainPos.xz / 37.0);
// jitter the splat lookup so layer boundaries are organic instead of grid-aligned
vec2 jitter = (macro2.rg - 0.5) * (2.6 / uWorld.zw);
vec4 w = texture2D(tSplat, splatUv + jitter);
// (the desert, as much as the world says it is (desertTex): its faces the canyon's red rock and the rest of it sand,
// both drawn from the rock layers and tinted below, where the splat had laid grass)
float desertK = texture2D(tDesert, splatUv).r;
float steepK = 1.0 - smoothstep(0.7, 0.9, normalize(vTerrainNormal).y);
w = mix(w, vec4(0.0, 0.0, max(w.b, steepK), w.r + w.g + w.a), desertK);

float camDist = length(vTerrainPos - cameraPosition);
vec2 dPx = dFdx(vTerrainPos.xz);
vec2 dPy = dFdy(vTerrainPos.xz);
float farBlend = smoothstep(18.0, 70.0, camDist);

vec4 tAlb = vec4(0.0);
vec3 tNrm = vec3(0.0);
vec3 tArmV = vec3(0.0);
float layerW[4];
layerW[0] = w.r; layerW[1] = w.g; layerW[2] = w.b; layerW[3] = w.a;

// height-based blending: AO channel acts as a height proxy
float hts[4];
vec4 albs[4]; vec3 nrms[4]; vec3 arms[4];
float maxH = 0.0;
for (int i = 0; i < 4; i++) {
  hts[i] = -1.0;
  if (layerW[i] < 0.004) continue;
  float tile = uTile[i];
  vec2 uv = vTerrainPos.xz * tile;
  vec2 uvFar = tRot(vTerrainPos.xz * tile * 0.27, 0.9);
  vec2 gx = dPx * tile, gy = dPy * tile;
  vec4 a = textureGrad(tAlbedo, vec3(uv, float(i)), gx, gy);
  vec3 n = textureGrad(tNormal, vec3(uv, float(i)), gx, gy).xyz;
  vec3 r = textureGrad(tArm, vec3(uv, float(i)), gx, gy).xyz;
  if (farBlend > 0.0) {
    vec2 gxF = tRot(gx * 0.27, 0.9), gyF = tRot(gy * 0.27, 0.9);
    vec4 aF = textureGrad(tAlbedo, vec3(uvFar, float(i)), gxF, gyF);
    vec3 rF = textureGrad(tArm, vec3(uvFar, float(i)), gxF, gyF).xyz;
    a = mix(a, mix(a, aF, 0.55), farBlend);
    r = mix(r, mix(r, rF, 0.55), farBlend);
  }
  a.rgb /= i == 0 ? vec3(0.319, 0.235, 0.105) : i == 1 ? vec3(0.137, 0.098, 0.036) : i == 2 ? vec3(0.171, 0.122, 0.051) : vec3(0.171, 0.130, 0.079);
  albs[i] = a; nrms[i] = n; arms[i] = r;
  hts[i] = layerW[i] + r.r * 0.55;
  maxH = max(maxH, hts[i]);
}
float wsum = 0.0;
float bw[4];
for (int i = 0; i < 4; i++) {
  bw[i] = hts[i] < 0.0 ? 0.0 : max(hts[i] - (maxH - 0.22), 0.0);
  wsum += bw[i];
}
for (int i = 0; i < 4; i++) {
  if (bw[i] <= 0.0) continue;
  float k = bw[i] / wsum;
  tAlb += albs[i] * k;
  tNrm += (nrms[i] * 2.0 - 1.0) * k;
  tArmV += arms[i] * k;
}
// The colour is the computer's own ground's (its eighteen kinds, baked), and of these four pictures only the grain is kept:
// each against its own mean, most of its hue left out. Until 2026-12-28 a phone had the four as they are, tinted: neon grass
// over the green country, and the desert a road's grey stones, the same few to the horizon. On sand little of the stones.
{
  float sand = desertK * (1.0 - steepK);
  vec3 grain = mix(vec3(dot(tAlb.rgb, vec3(0.299, 0.587, 0.114))), tAlb.rgb, 0.35);
  tAlb.rgb = texture2D(tGroundColour, splatUv + jitter * 0.6).rgb * clamp(mix(vec3(1.0), grain, mix(0.92, 0.15, sand)), 0.3, 1.6);
  tNrm.xy *= 1.0 - 0.72 * sand;
  tArmV.r = mix(tArmV.r, 1.0, 0.75 * sand);
}
// large-scale colour variation (patchy dry grass, damp soil; none of it lush in the desert)
vec3 dry = vec3(1.06, 1.02, 0.86);
vec3 lush = vec3(0.84, 1.0, 0.86);
tAlb.rgb *= mix(mix(lush, dry, smoothstep(0.25, 0.85, macro.r)), dry, desertK) * (0.88 + 0.24 * macro.g);
tAlb.rgb *= mix(1.0, 0.92 + 0.16 * macro2.b, 0.7);
// photoscans bake in near-white pebbles; real ground albedo tops out ~0.45. Soft-knee
// compression stops sunlit pebbles blooming into sparkles that flicker with motion.
{
  float lumA = dot(tAlb.rgb, vec3(0.299, 0.587, 0.114));
  float knee = 0.34;
  float target = lumA < knee ? lumA : knee + (lumA - knee) * 0.22;
  tAlb.rgb *= target / max(lumA, 1e-4);
}
diffuseColor.rgb *= tAlb.rgb;
float tRough = clamp(tArmV.g * 1.05, 0.35, 1.0);
float tAO = tArmV.r;
// Snow, where the ground is high enough for it to lie and level enough to hold it (SNOW in the world's generator;
// 2026-10-13: "i want high elevation mountains to be snowcapped, and the surrounding area snowcapped"). Laid over
// whatever the ground is, after its own colour has been reckoned and held down: held down with it, snow is grey.
// Its line is ragged by the same slow pattern the grass is patched by, the stones still show through it a little
// where it begins, and its own small relief is flattened as it thickens: a drift has none. (High enough, or in a
// snowy place: about the fort and along its ways the ground is reckoned higher than it stands, and on the hill
// behind it snow holds on steeper ground than it does elsewhere: see snowPlace. This paint has no more of a
// place's snow than that: no ruts, nothing at the fort's foot.)
{
  float up = normalize(vTerrainNormal).y;
  float ragged = (macro.r - 0.5) * 16.0 + (macro2.b - 0.5) * 5.0;
  vec2 place = snowPlace(vTerrainPos.xz);
  float lies = smoothstep(SNOW_FROM, SNOW_FULL, vTerrainPos.y + ragged + place.x) * smoothstep(SNOW_STEEP - 0.07 - place.y, SNOW_STEEP + 0.05 - place.y, up);
  float thin = lies * (0.82 + 0.18 * smoothstep(0.0, 0.5, lies) * (1.0 - 0.5 * tArmV.r * (1.0 - lies)));
  vec3 snow = vec3(0.80, 0.83, 0.88) * (0.94 + 0.08 * macro2.g);
  diffuseColor.rgb = mix(diffuseColor.rgb, snow, thin);
  tNrm = mix(tNrm, vec3(0.0, 0.0, 1.0), thin * 0.8);
  tRough = mix(tRough, 0.62, thin);
  tAO = mix(tAO, 1.0, thin * 0.6);
}
`;

// planar mapping: tangent = +X, bitangent = image-up = -Z (see notes in terrain.ts)
export const TERRAIN_NORMAL = /* glsl */ `
{
  vec3 Nw = normalize(vTerrainNormal);
  vec3 Tw = normalize(vec3(1.0, 0.0, 0.0) - Nw * Nw.x);
  vec3 Bw = cross(Nw, Tw);
  vec3 tn = normalize(vec3(tNrm.xy * mix(1.0, 0.6, farBlend), max(tNrm.z, 0.2)));
  vec3 nW = normalize(Tw * tn.x + Bw * tn.y + Nw * tn.z);
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}
`;

export const TERRAIN_AO = /* glsl */ `
{
  // natural ground is a poor specular reflector; keep only a hint of sheen
  reflectedLight.directSpecular *= 0.25;
  #ifdef GROUND_KINDS
    // A crystal in shadow cannot catch the sun.
    reflectedLight.directDiffuse *= 1.0 + 0.48 * iceGlint;
    reflectedLight.indirectDiffuse *= 1.0 + snowCover * vec3(-0.32, -0.16, 0.13);
  #endif
  float ambientOcclusion = mix(1.0, tAO, 0.85);
  reflectedLight.indirectDiffuse *= ambientOcclusion;
  #if defined( USE_CLEARCOAT )
    clearcoatSpecularIndirect *= ambientOcclusion;
  #endif
  #if defined( USE_ENVMAP ) && defined( STANDARD )
    float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
    reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
  #endif
}
`;
