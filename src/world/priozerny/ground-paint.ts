// What lies flat underfoot in PRIOZERNY (2026-12-28): the square's slabs, the pavements, the yards' asphalt. Not the
// walls' paint (src/world/weathering.ts): that throws the ground's own earth a hand high up whatever stands in it, and
// all of a pavement is lower than that, so that the first square was a square of mud. Here the earth lies where a wind
// leaves it, grass has the joints, water has stood in the low places. The road's own numbers (src/world/road-paint.ts).

import { SNOW_LIES, SNOW_PAINT, snowUniforms } from '../foliage';
import { macroTexture } from '../macro';
import { WEAR_VERTEX, WEAR_VERTEX_PARS, wearUniforms } from '../wear-data';
import type { Wear } from '../weathering';
import { WET_ROAD } from '../weather-paint';

/** @param joints whether its picture has joints for grass to stand in (slabs), or cracks alone */
export function groundPaint(joints: boolean): Wear {
  return {
    key: `city-ground-${joints ? 1 : 0}`,
    patch(shader) {
      Object.assign(shader.uniforms, wearUniforms, snowUniforms, { tWearNoise: { value: macroTexture() } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${WEAR_VERTEX_PARS}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WEAR_VERTEX}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `${WET_ROAD}#include <common>
varying vec3 vWearP;
varying vec4 vWearLand;
uniform sampler2D tWearNoise;
${SNOW_LIES}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec2 p = vWearP.xz;
  vec4 field = texture2D(tWearNoise, p * 0.021);
  vec4 chips = texture2D(tWearNoise, p * 0.13 + field.rg * 0.03);
  float ao = 1.0;
  #ifdef USE_ROUGHNESSMAP
    ao = texelRoughness.r;
  #endif
  float light = dot(diffuseColor.rgb, vec3(0.28, 0.57, 0.15));
  float dry = 1.0 - smoothstep(0.14, 0.58, vWearLand.a);
  // (no slab the colour of the next: a broad unevenness, and stains a pace across)
  diffuseColor.rgb *= 0.80 + 0.40 * (field.g * 0.6 + chips.b * 0.4);
  float stain = smoothstep(0.55, 0.78, field.b * 0.62 + chips.r * 0.38);
  diffuseColor.rgb *= 1.0 - 0.34 * stain;
  // moss and grass where the joints are, thickest where nobody walks
  float joint = 1.0 - smoothstep(${joints ? '0.52, 0.86' : '0.30, 0.62'}, ao);
  float green = joint * smoothstep(0.36, 0.62, field.r * 0.7 + chips.g * 0.3);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.062, 0.078, 0.026) * (0.7 + 0.9 * chips.a), green * 0.86);
  // the earth blown over it, thin, in tongues
  float laid = smoothstep(0.58, 0.88, field.a * 0.55 + chips.g * 0.45 + 0.10 * dry) * (0.35 + 0.35 * dry);
  diffuseColor.rgb = mix(diffuseColor.rgb, vWearLand.rgb * (0.86 + 0.5 * chips.b), laid * (1.0 - 0.5 * green));
  roughnessFactor = mix(max(0.42, roughnessFactor - 0.22 * stain * vWearLand.a), 0.95, max(laid, green));
  normal = normalize(mix(normal, nonPerturbedNormal, 0.5 * laid));
  float lies = snowLies(vWearP);
  if (lies > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_PAINT}, lies);
}`);
    },
  };
}
