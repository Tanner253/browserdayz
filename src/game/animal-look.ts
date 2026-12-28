// How an animal's coat takes the light. The files say of their fur that it reflects nothing at all (an index of 1000 with
// a black tint, as their site exports it) or that it is two thirds metal (the cow), and either way a hide was one flat
// brown. So: a coat's own roughness, its picture standing up as its grain, hairs along the body close to, light through
// the hairs at its edge, and eyes that are wet and give a lamp's light back. One shader for every beast.
import * as THREE from 'three';
import { LAMP_HELD } from './body-look';
import type { Atmosphere } from '../world/atmosphere';

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
/** what of an animal a paint is: its coat, its horn, or its eyes (by the mesh's and the paint's names, as the files have them) */
const kindOf = (mesh: string, mat: string) => (/eye|Material_006|Material_002/i.test(`${mesh} ${mat}`) ? -1 : /chifre|horn|antler/i.test(`${mesh} ${mat}`) ? 0 : 1);
const looks = new WeakMap<THREE.Material, { kind: number; space: THREE.Matrix4; along: THREE.Vector3 }>();

/** An animal's model as it is loaded: what each of its paints is of, and what its file says wrong put right. */
export function readCoat(scene: THREE.Object3D) {
  scene.updateMatrixWorld(true);
  const made = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    // (their site calls every paint a physical one, which has nothing of one here and is a longer shader, and one more)
    const was = m.material as THREE.MeshStandardMaterial, mat = made.get(was) ?? new THREE.MeshStandardMaterial().copy(was), kind = kindOf(m.name, mat.name);
    made.set(was, mat);
    m.material = mat;
    mat.metalness = 0;
    mat.roughness = kind < 0 ? 0.09 : kind ? 0.82 : 0.55;
    // (its points in metres, as it stands: they are packed, and the hairs are laid by them; and which way it is long)
    const space = m.isSkinnedMesh ? new THREE.Matrix4().copy(m.skeleton.bones[0].matrixWorld).multiply(m.skeleton.boneInverses[0]).multiply(m.bindMatrix) : m.matrixWorld.clone();
    m.geometry.computeBoundingBox();
    const size = m.geometry.boundingBox!.clone().applyMatrix4(space).getSize(new THREE.Vector3());
    looks.set(mat, { kind, space, along: new THREE.Vector3(size.x > size.z ? 1 : 0, 0, size.x > size.z ? 0 : 1) });
  });
}

/** its paint handed to the light, with its coat (one not read by readCoat as it came) */
export function registerCoat(atmo: Atmosphere, mat: THREE.Material) {
  const look = looks.get(mat);
  if (!look) return atmo.register(mat);
  return atmo.register(mat, (s) => coatPatch(s, look), 'coat');
}

function coatPatch(shader: Shader, look: { kind: number; space: THREE.Matrix4; along: THREE.Vector3 }) {
  Object.assign(shader.uniforms, { uCoat: { value: look.kind }, uCoatSpace: { value: look.space }, uCoatAlong: { value: look.along } });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform mat4 uCoatSpace;\nvarying vec3 vCoat;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = (uCoatSpace * vec4(position, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform float uCoat;
uniform vec3 uCoatAlong;
varying vec3 vCoat;
float coatNear = 0.0, coatHair = 0.0;
float coatHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float coatNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(coatHash(i), coatHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(coatHash(i + vec3(0.0, 1.0, 0.0)), coatHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(coatHash(i + vec3(0.0, 0.0, 1.0)), coatHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(coatHash(i + vec3(0.0, 1.0, 1.0)), coatHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}`)
    .replace('#include <map_fragment>', `#include <map_fragment>
  if (uCoat > 0.5) {
    float coatD = length(vViewPosition), coatPx = max(length(dFdx(vCoat)), length(dFdy(vCoat)));
    coatNear = 1.0 - smoothstep(14.0, 34.0, coatD);
    // (locks a hand long and a finger wide, lying back along the body and a little down it; hairs in them close to)
    vec3 lie = uCoatAlong * 0.13 + vec3(0.0, 0.16, 0.0);
    vec3 q = vCoat * (vec3(1.0) - abs(uCoatAlong) * 0.86) + lie * dot(vCoat, uCoatAlong);
    float locks = coatNear > 0.0 ? coatNoise(q * 62.0) - 0.5 : 0.0, hairs = 0.0;
    float see = 1.0 - smoothstep(0.0012, 0.0046, coatPx);
    if (see > 0.0) hairs = (coatNoise(q * 330.0) - 0.5) * see;
    coatHair = (locks * (1.0 - smoothstep(0.004, 0.014, coatPx)) * 0.75 + hairs * 1.1) * coatNear;
    float patchy = coatNoise(vCoat * 5.5) - 0.5;
    diffuseColor.rgb *= (1.0 + coatHair * 0.62) * mix(vec3(1.0), vec3(1.10, 1.0, 0.88), patchy * 0.55);
  }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  #ifdef USE_MAP
  if (uCoat > 0.5 && coatNear > 0.0) {
    // (its picture's light and dark stand up: a parting is a hollow)
    vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
    const vec3 L = vec3(0.3, 0.59, 0.11);
    #ifdef USE_NORMALMAP_TANGENTSPACE
      const float raised = 0.0012;
    #else
      const float raised = 0.0055;
    #endif
    float h = dot(texture2D(map, vMapUv).rgb, L), k = raised * coatNear, e = 0.0015;
    float hx = (dot(texture2D(map, vMapUv + ux).rgb, L) - h) * k + dFdx(coatHair) * e, hy = (dot(texture2D(map, vMapUv + uy).rgb, L) - h) * k + dFdy(coatHair) * e;
    vec3 sx = -dFdx(vViewPosition), sy = -dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (hx * r1 + hy * r2);
    normal = normalize(max(abs(det), 1.0e-10) * normal - clamp(grad, -abs(det) * 0.9, abs(det) * 0.9));
  }
  #endif`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  ${LAMP_HELD}  if (uCoat > 0.5) {
    float rim = pow3(1.0 - saturate(dot(geometryNormal, geometryViewDir)));
    reflectedLight.directDiffuse *= 1.0 + rim * (1.1 + coatHair);
    reflectedLight.indirectDiffuse *= 1.0 + rim * (0.75 + coatHair);
    reflectedLight.directSpecular *= 0.45 + coatHair * 0.6;
  } else if (uCoat < -0.5) {
    // (a lamp looked back at from: what falls on an eye comes out again the way it came, green and gold)
    vec3 fell = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.03));
    reflectedLight.directSpecular += max(fell.r, fell.g) * (1.0 - uDaylight) * vec3(0.36, 0.52, 0.22) * pow4(saturate(dot(geometryNormal, geometryViewDir)));
  }`);
}
