// The town house came as one picture of all its walls, 9 mm a dot at its best: its brick was a red smear from across the
// street. What of it is brick (told by its colour) is laid again with the brick scan the houses have, by the metre, and
// keeps the smear for its broad tone ("the buildings textures dont look that good", the owner, 2026-12-27).
import type { Texture } from 'three';
import type { ShaderPatch } from './atmosphere';

const SKIN = /* glsl */ `
{
  vec3 faceN = normalize(nonPerturbedNormal * mat3(viewMatrix));
  if (abs(faceN.y) < 0.5) {
    vec2 along = normalize(vec2(faceN.z, -faceN.x));
    vec2 brickUV = vec2(dot(vWearP.xz, along), vWearP.y) * uSkinTile;
    float brick = smoothstep(1.8, 2.6, diffuseColor.r / max(diffuseColor.g, 0.003));
    float tone = clamp(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 17.0, 0.55, 1.35);
    diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tSkin, brickUV).rgb * tone, brick);
    vec3 bump = texture2D(tSkinN, brickUV).xyz * 2.0 - 1.0;
    vec3 brickN = mat3(viewMatrix) * (vec3(along.x, 0.0, along.y) * bump.x + vec3(0.0, bump.y, 0.0) + faceN * bump.z);
    normal = normalize(mix(normal, brickN, brick));
  }
}`;

export const shellSkin = (map: Texture, normalMap: Texture, tile: number): { patch: ShaderPatch; key: string } => ({
  key: 'skin',
  patch(shader) {
    Object.assign(shader.uniforms, { tSkin: { value: map }, tSkinN: { value: normalMap }, uSkinTile: { value: 1 / tile } });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tSkin;\nuniform sampler2D tSkinN;\nuniform float uSkinTile;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SKIN}`);
  },
});
