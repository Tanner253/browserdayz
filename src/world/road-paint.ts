import { SNOW_LIES, SNOW_PAINT, snowUniforms } from './foliage';
import { macroTexture } from './macro';
import { WEAR_VERTEX, WEAR_VERTEX_PARS, wearUniforms } from './wear-data';
import type { Wear } from './weathering';
import { WET_ROAD } from './weather-paint';

const ROAD = /* glsl */ `
{
  vec2 p = vWearP.xz;
  float across = vRoad.x, edge = vRoad.z;
  float dry = 1.0 - smoothstep(0.14, 0.58, vWearLand.a);
  vec3 earth = vWearLand.rgb;
  // The wind stays put when the road turns. Find the side facing it from the ribbon's tangent.
  vec2 wind = vec2(0.8944, 0.4472);
  vec2 side = dFdx(p) * dFdy(vRoad.y) - dFdy(p) * dFdx(vRoad.y);
  float facing = dot(side, wind) * inversesqrt(max(dot(side, side), 1e-18));
  // (two metres and more, the same every way: drawn out along the wind, the road broke in rays five metres long)
  vec4 field = texture2D(tWearNoise, vec2(dot(p, wind), dot(p, vec2(-wind.y, wind.x))) * 0.031);
  vec4 chips = texture2D(tWearNoise, p * 0.127 + field.rg * 0.026);
  float crumble = 0.56 * chips.g + 0.44 * chips.b;
  float lightness = dot(diffuseColor.rgb, vec3(0.28, 0.57, 0.15));
  float pit = 0.0;
  #ifdef USE_ROUGHNESSMAP
    pit = 0.73 - texelRoughness.r;
  #endif
  float grit = clamp((lightness - 0.067) * 5.5 - pit * 1.5, -0.48, 0.5);

  // Metres past the old edge. At junctions and blind ends aEdge also cuts across the ribbon.
  float over = (edge - 1.0) * vRoad.w;
  // (bites half a metre across, and in them lumps and slabs a hand wide with clean broken sides)
  float lump = texture2D(tWearNoise, p.yx * 0.39 + chips.rg * 0.05).g;
  float torn = over + (field.b - 0.5) * 0.46 + (chips.r - 0.5) * 0.78
               + (smoothstep(0.38, 0.62, lump) - 0.5) * 0.34 + (crumble - 0.5) * 0.3 - grit * 0.33;
  float gravel = smoothstep(-0.26, 0.22, torn);
  float loose = smoothstep(0.08, 0.34, grit + (chips.b - 0.5) * 0.63);
  float cover = 1.0 - smoothstep(-0.09, 0.06, torn);
  float dust = 1.0 - smoothstep(-0.12, 0.92, torn);
  float alpha = max(cover, dust * (0.53 + 0.47 * loose));
  alpha *= 1.0 - smoothstep(0.72, 1.14, over);
  float cut = max(0.0, edge - abs(across) / vRoad.w);
  alpha *= 1.0 - smoothstep(0.75, 1.0, edge) * smoothstep(0.01, 0.23, cut);
  diffuseColor.a *= alpha;

  float rut = abs(abs(across + (field.a - 0.5) * 0.34) - 0.86);
  float polish = (1.0 - smoothstep(0.07, 0.37, rut + (chips.a - 0.5) * 0.09)) * (1.0 - gravel);
  float repair = smoothstep(0.71, 0.754, field.r + (chips.a - 0.5) * 0.17 + grit * 0.08);
  float hollow = smoothstep(0.57, 0.78, field.a + 0.21 * (chips.r - 0.5) + pit + polish * 0.04);
  float damp = hollow * vWearLand.a * (1.0 - gravel);
  vec3 tar = diffuseColor.rgb * (0.98 + (field.g - 0.5) * 0.44);
  tar *= mix(vec3(1.0), vec3(0.49, 0.53, 0.59), repair);
  tar *= 1.0 - 0.19 * polish - 0.38 * damp;

  // Broken contours in world metres, opened by the pits in the scan. Fade subpixel fissures.
  float fault = field.g - 0.51 + 0.105 * (chips.r - 0.5) + 0.036 * (crumble - 0.5) - 0.019 * pit;
  float pixel = max(fwidth(fault), 0.001);
  // The blended road writes depth. Empty shoulder pixels must leave junctions and decals alone.
  if (diffuseColor.a < 0.001) discard;
  float width = 0.0035 + 0.009 * smoothstep(0.52, 0.77, chips.a + pit);
  float split = (1.0 - smoothstep(width, width + pixel, abs(fault))) * min(1.0, width * 2.0 / pixel);
  float fissure = smoothstep(0.12, 0.36, pit - 1.92 * (lightness - 0.065));
  float filled = smoothstep(0.46, 0.72, field.r + 0.16 * (chips.a - 0.5));
  tar = mix(tar, vec3(0.061, 0.058, 0.051) * (1.0 + crumble - 0.5), fissure * filled * 0.82);
  split = max(split * smoothstep(0.38, 0.64, field.b + 0.14 * edge), fissure * (1.0 - filled)) * (1.0 - repair);
  float weed = smoothstep(0.54, 0.73, chips.g + grit * 0.35) * smoothstep(0.4, 0.78, vWearLand.a);
  vec3 crack = mix(tar * 0.19, vec3(0.086, 0.105, 0.031) * (1.0 + grit), weed);
  tar = mix(tar, mix(crack, earth * 0.78, dry * 0.83), split);

  float bank = 0.5 - 0.5 * facing * clamp(across, -1.0, 1.0);
  // (soft tongues of it lie along the road, as the wheels and the wind leave them, and wander)
  vec4 blown = texture2D(tWearNoise, vec2(vRoad.y * 0.0087, across * 0.036) + field.rg * 0.06);
  float tongue = blown.b * 0.52 + blown.a * 0.33 + field.b * 0.15 + (chips.g - 0.5) * 0.17;
  float sand = dry * smoothstep(0.50, 0.86, tongue + edge * (0.10 + 0.18 * bank) - polish * 0.09 - grit * 0.12);
  vec3 drift = earth * (0.96 + 0.51 * grit + (chips.b - 0.5) * 0.28);
  vec3 shoulder = mix(drift, tar * (1.17 + grit), 0.25 + 0.54 * loose);
  tar = mix(tar, shoulder, gravel);
  diffuseColor.rgb = mix(tar, drift, max(sand * 0.94, dry * 0.045));
  roughnessFactor = mix(max(0.38, roughnessFactor - 0.16 * polish - 0.21 * damp - 0.07 * repair),
                        0.91, max(sand, gravel));
  normal = normalize(mix(normal, nonPerturbedNormal, 0.52 * sand + 0.18 * polish));

  // Keep the mountain road below the ragged edge of the fort's snow, as in buildRoad.
  vec2 roadPlace = snowPlace(p);
  float lies = snowLies(vWearP + vec3(0.0, -12.0 * smoothstep(0.0, 10.0, roadPlace.x), 0.0));
  if (lies > 0.0) {
    float track = 1.0 - smoothstep(0.07, 0.2, abs(edge - 0.38) + (crumble - 0.5) * 0.08);
    float laid = lies * (1.0 - 0.72 * track * (1.0 - 0.6 * smoothstep(0.75, 1.0, lies)));
    diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.72, lies * track), ${SNOW_PAINT}, laid);
  }
}`;

export function roadPaint(): Wear {
  return {
    key: 'road',
    patch(shader) {
      Object.assign(shader.uniforms, wearUniforms, snowUniforms, { tWearNoise: { value: macroTexture() } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
${WEAR_VERTEX_PARS}
attribute float aEdge;
attribute vec2 aRoad;
varying vec4 vRoad;`)
        // The scan has one nearly continuous fracture. Change its course and spacing, in all maps together.
        .replace('#include <uv_vertex>', `#include <uv_vertex>
vec2 skew = 0.16 * sin(aRoad.y * vec2(0.113, 0.151)) + 0.057 * sin(aRoad.y * vec2(0.319, 0.227));
#ifdef USE_MAP
  vMapUv += skew;
#endif
#ifdef USE_NORMALMAP
  vNormalMapUv += skew;
#endif
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv += skew;
#endif
#ifdef USE_AOMAP
  vAoMapUv += skew;
#endif`)
        // In buildRoad the five-metre UV starts at the old left edge, including on narrow side streets.
        .replace('#include <begin_vertex>', `#include <begin_vertex>
${WEAR_VERTEX}
vRoad = vec4(aRoad, aEdge, max(0.1, uv.x * 5.0 - aRoad.x));`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `${WET_ROAD}#include <common>
varying vec4 vRoad;
varying vec3 vWearP;
varying vec4 vWearLand;
uniform sampler2D tWearNoise;
${SNOW_LIES}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${ROAD}`);
    },
  };
}
