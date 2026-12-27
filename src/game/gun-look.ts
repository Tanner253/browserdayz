import * as THREE from 'three';

/** Updated together by weapons.ts, including while switching guns. */
export const GUN_LIGHT = {
  uGunSun: { value: new THREE.Vector3(0, 1, 0) },
  uGunSunNow: { value: new THREE.Color(0, 0, 0) },
  uGunSky: { value: 1 },
  uGunGround: { value: new THREE.Color(0.3, 0.26, 0.2) },
  uGunFlash: { value: new THREE.Color(0, 0, 0) },
  uGunFlashAt: { value: new THREE.Vector3() },
};

export type GunStuff = 'gun' | 'arm' | 'glass';

// Grain, machining lines, small clumps and broad smears share one footprint.
// All periods divide the tile so even the long scratches cross its join.
function makeDetail() {
  const bytes = new Uint8Array(256 * 256 * 4);
  let seed = 0x6d2c8127;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24);
  const lattice = Uint8Array.from({ length: 65536 }, random);
  const mix = (a: number, b: number, t: number) => a + t * (b - a);
  const field = (x: number, y: number, w: number, h: number, offset: number) => {
    const i = (x & -w), j = (y & -h);
    const u = (x - i) / w, v = (y - j) / h;
    const a = ((j + offset) & 255) << 8, b = ((j + h + offset) & 255) << 8;
    const next = (i + w) & 255;
    return mix(mix(lattice[a + i], lattice[a + next], u), mix(lattice[b + i], lattice[b + next], u), v);
  };
  for (let y = 0, k = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      bytes[k++] = random();
      bytes[k++] = field(x, y, 32, 1, 11) * 0.72 + field(x, y, 8, 2, 79) * 0.28;
      bytes[k++] = field(x, y, 4, 4, 153);
      bytes[k++] = field(x, y, 32, 16, 57) * 0.65 + field(x, y, 8, 8, 143) * 0.35;
    }
  }
  const t = new THREE.DataTexture(bytes, 256, 256);
  t.name = 'Brushing and fibre';
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

let detail: THREE.DataTexture | undefined;

const varyings = /* glsl */ `
uniform float uStuff;
varying vec3 vGunP, vGunLocalN, vGunAxis;
`;

const vertex = /* glsl */ `
  vec3 gunScale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vGunP = position * gunScale;
  vGunLocalN = normalize(normal / max(gunScale, vec3(0.000001)));
  // (a flat piece is packed with no depth at all: its own z is then nothing, and one NaN blackens the whole bloom)
  vec3 gunZ = modelViewMatrix[2].xyz;
  if (dot(gunZ, gunZ) < 1.0e-14) gunZ = cross(modelViewMatrix[0].xyz, modelViewMatrix[1].xyz) + vec3(0.0, 0.0, 1.0e-12);
  vGunAxis = gunZ / max(length(gunZ), 1.0e-12);
  if (uStuff > 1.5) {
    // A planar ocular needs a radius even with no UVs or maps.
    vec3 halfSize = uGunHalfSize * gunScale;
    float radius = max(max(halfSize.x, halfSize.y), max(halfSize.z, 0.0001));
    vGunP = mat3(modelViewMatrix) * (position - uGunCentre) / radius;
  }
`;

const pars = /* glsl */ `
uniform sampler2D uGunDetail;
uniform vec3 uGunSun, uGunSunNow, uGunGround, uGunFlash, uGunFlashAt;
uniform float uGunSky;

float gunValue(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec3 gunLift(vec3 colour, float y, float floorY) {
  // Keep the darkest engraved lines and the hue of the original dye.
  vec3 hue = (colour + 0.007) / (y + 0.007);
  float open = 0.46 + 0.54 * smoothstep(0.0, 0.013, y);
  return colour + mix(vec3(1.0), hue, 0.68) * floorY * open / (1.0 + 13.0 * y);
}

vec4 gunGrain(vec3 p) {
  vec3 w = vGunLocalN * vGunLocalN;
  w *= w;
  w /= max(0.0001, w.x + w.y + w.z);
  return texture2D(uGunDetail, p.zy) * w.x
       + texture2D(uGunDetail, p.zx) * w.y
       + texture2D(uGunDetail, p.xy) * w.z - 0.5;
}
`;

// Replace the missing lower hemisphere before Three integrates the BRDF.
// uGunSky already includes the hour and the roof above the player.
const environment = THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('return PI * envMapColor.rgb * envMapIntensity;', `
    return PI * (envMapColor.rgb * uGunSky + uGunGround * (0.5 - 0.5 * worldNormal.y));`)
  .replace('return envMapColor.rgb * envMapIntensity;', `
    float band = 0.045 + roughness * roughness * 0.72;
    return mix(uGunGround, envMapColor.rgb * uGunSky, smoothstep(-band, band, reflectVec.y));`)
  .replace('return envMapColor.rgb * envMapIntensity;', 'return envMapColor.rgb * uGunSky;');

// Reuse the PCF result. A second shadow lookup would be especially costly on hands.
const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
  /(getDirectionalLightInfo\([\s\S]*?)(RE_Direct\()/,
  `$1
    if (dot(directLight.direction, gunSunView) > 0.9995) {
      gunSunLit = max(gunSunLit, min(uGunSunNow, directLight.color));
    }
    $2`,
);

const finish = /* glsl */ `
  // (a triangle whose picture is one point of it has no way across it, and its mapped normal is no number: one such pixel blackens the whole bloom)
  if (any(isnan(normal)) || !(dot(normal, normal) > 0.25)) normal = nonPerturbedNormal;
  vec3 gunSunView = mat3(viewMatrix) * uGunSun;
  vec3 gunSunLit = vec3(0.0);
  vec3 gunV = normalize(vViewPosition);
  vec3 gunBase = diffuseColor.rgb;
  float gunY = gunValue(gunBase);
  float gunUp = inverseTransformDirection(nonPerturbedNormal, viewMatrix).y;
  float gunSlope = length(normal - nonPerturbedNormal);
  float gunWear = 0.0, gunFibre = 0.0, gunRim = 0.0, gunSteel = 0.0;
  float gunCurve = 0.0;
  #ifndef FLAT_SHADED
    // Signed change of normal per metre separates a convex lip from a groove.
    vec3 gunDx = -dFdx(vViewPosition), gunDy = -dFdy(vViewPosition);
    vec3 gunNx = dFdx(nonPerturbedNormal), gunNy = dFdy(nonPerturbedNormal);
    gunCurve = (dot(gunDx, gunNx) + dot(gunDy, gunNy))
             / max(1.0e-9, dot(gunDx, gunDx) + dot(gunDy, gunDy));
  #endif
  if (uStuff < 0.5) {
    vec4 grain = gunGrain(vGunP * 9.5);
    vec4 mark = texture2D(uGunDetail, (vGunP.zy + vGunP.x * vec2(0.37, 0.83)) * 4.7) - 0.5;
    float localPeak = 0.0;
    #ifdef USE_MAP
      float broad = gunValue(texture2D(map, vMapUv, 2.4).rgb);
      localPeak = smoothstep(0.09, 0.65, (gunValue(sampledDiffuseColor.rgb) - broad) / (0.014 + broad));
    #endif
    float colour = (max3(gunBase) + max3(-gunBase)) / (0.012 + max3(gunBase));
    float wood = smoothstep(0.18, 0.54, (gunBase.r - gunBase.b) / (gunY + 0.015))
               * smoothstep(0.025, 0.21, (gunBase.r - gunBase.g) / (gunY + 0.015));
    float paint = smoothstep(0.20, 0.58, colour);
    float hard = smoothstep(0.13, 0.77, metalnessFactor);
    float dull = smoothstep(0.59, 0.91, roughnessFactor);
    gunSteel = hard * (1.0 - 0.74 * paint) * (1.0 - 0.91 * wood) * (1.0 - 0.48 * dull);
    float polymer = (1.0 - gunSteel) * (1.0 - wood);
    float edge = smoothstep(105.0, 490.0, gunCurve);
    float bevel = smoothstep(0.065, 0.34, gunSlope);
    float chips = grain.b * 0.32 + mark.b * 0.25 + grain.g * 0.17;
    float abrasion = edge * 0.74 + bevel * 0.43 + localPeak * 0.55 + chips;
    gunWear = smoothstep(0.32, 0.99, abrasion) * (0.19 + 0.81 * hard) * (1.0 - wood);
    gunWear *= 0.48 + 0.52 * smoothstep(0.008, 0.075, gunY);
    float oil = smoothstep(0.02, 0.38, mark.a + grain.a * 0.59 + grain.g * 0.16);
    float dust = smoothstep(0.08, 0.88, gunUp) * (0.022 + 0.026 * grain.b + 0.018 * mark.a) * (1.0 - oil);
    vec3 finish = gunLift(gunBase, gunY, mix(0.034, 0.064, gunSteel));
    finish *= 1.0 + grain.r * (0.09 + polymer * 0.21) + grain.g * gunSteel * 0.19 + mark.b * 0.066;
    finish = mix(finish, max(finish, vec3(0.39, 0.395, 0.40)), gunWear * 0.82);
    diffuseColor.rgb = mix(finish, vec3(0.39, 0.30, 0.205), max(0.0, dust));
    metalnessFactor = mix(0.035 + 0.76 * gunSteel, 0.94, gunWear);
    float satin = mix(0.48, 0.235, gunSteel) + 0.34 * roughnessFactor - wood * 0.10;
    satin += grain.g * 0.135 + mark.b * 0.068 - oil * 0.098 + dust * 1.8;
    roughnessFactor = clamp(mix(satin, 0.22 + grain.g * 0.08, gunWear), 0.19, 0.88);
    vec3 brush = cross(normal, vGunAxis);
    normal = normalize(normal + brush * grain.g * (0.048 + 0.065 * polymer)
                       + cross(brush, normal) * grain.r * (0.019 + polymer * 0.095));
  } else if (uStuff < 1.5) {
    #ifdef USE_MAP
      vec2 cloth = vMapUv;
    #else
      vec2 cloth = vGunP.xy + vGunP.z * vec2(0.43, 0.71);
    #endif
    vec4 fibre = texture2D(uGunDetail, cloth * 7.25) - 0.5;
    vec4 dye = texture2D(uGunDetail, cloth * 1.63) - 0.5;
    float phase = dot(cloth, vec2(4650.0, 2790.0));
    float twill = sin(phase) * (1.0 - smoothstep(0.95, 3.02, fwidth(phase)));
    float seam = max(smoothstep(75.0, 380.0, -gunCurve), 1.0 - smoothstep(0.002, 0.022, gunY));
    gunFibre = (0.77 + fibre.b * 0.49 + dye.b * 0.26 + twill * 0.12) * (1.0 - seam * 0.56);
    vec3 clothBase = gunLift(gunBase, gunY, 0.021) * 1.26;
    float nap = 1.0 + fibre.r * 0.36 + fibre.b * 0.21 + dye.r * 0.15 + twill * 0.088;
    diffuseColor.rgb = clothBase * nap * (1.0 - 0.23 * seam);
    metalnessFactor = 0.0;
    roughnessFactor = clamp(0.82 + roughnessFactor * 0.13 + fibre.b * 0.09, 0.79, 1.0);
    #if defined(USE_NORMALMAP_TANGENTSPACE)
      normal = normalize(normal + tbn[0] * (0.16 * fibre.r + 0.047 * twill) + tbn[1] * fibre.g * 0.13);
    #endif
  } else {
    vec3 lens = vGunP - nonPerturbedNormal * dot(vGunP, nonPerturbedNormal);
    gunRim = smoothstep(0.28, 1.0, dot(lens, lens));
    normal = normalize(nonPerturbedNormal + lens * (0.28 + 0.11 * gunRim));
    diffuseColor.rgb = mix(vec3(0.012, 0.021, 0.033), vec3(0.072, 0.106, 0.137), gunRim);
    roughnessFactor = 0.112;
    metalnessFactor = 0.94;
  }
`;

const light = /* glsl */ `
  float gunNV = saturate(dot(normal, gunV));
  float gunNL = dot(normal, gunSunView);
  float gunGrazing = pow3(1.0 - gunNV);
  if (uStuff < 0.5) {
    // Brushing spreads the solar highlight along a tube, leaving end caps alone.
    vec3 halfSun = gunSunView + gunV;
    vec3 across = halfSun - vGunAxis * dot(vGunAxis, halfSun);
    float line = saturate(dot(normal, across) / max(0.001, length(across)));
    float glint = pow(line, 86.0) * saturate(gunNL) * (0.105 * gunSteel + 0.16 * gunWear);
    reflectedLight.directSpecular += gunSunLit * glint;
  } else if (uStuff < 1.5) {
    float wrap = saturate((gunNL + 0.42) / 1.42) - saturate(gunNL);
    vec3 fuzz = mix(diffuseColor.rgb, vec3(0.24, 0.20, 0.15), 0.39) * gunGrazing * gunFibre;
    reflectedLight.directDiffuse += gunSunLit * (diffuseColor.rgb * (0.32 * wrap)
      + fuzz * (0.05 + 0.19 * saturate(gunNL)));
    reflectedLight.indirectDiffuse += fuzz * (uGunSky * 0.38 + uGunGround * 0.55);
    reflectedLight.directSpecular *= 0.24;
    reflectedLight.indirectSpecular *= 0.28;
  } else {
    vec3 mirror = inverseTransformDirection(reflect(-gunV, normal), viewMatrix);
    float sky = smoothstep(-0.08, 0.11, mirror.y);
    float rim = gunRim * (1.0 - smoothstep(0.94, 1.07, length(vGunP)));
    vec3 coat = mix(vec3(0.11, 0.025, 0.095), vec3(0.019, 0.124, 0.099), sky);
    vec3 source = mix(uGunGround, vec3(0.62, 0.80, 1.0) * uGunSky, sky);
    reflectedLight.indirectSpecular += source * coat * rim;
  }

  if (max3(uGunFlash) > 0.0) {
    // The flame has width. Soften its reflection near the bore.
    vec3 toFlash = uGunFlashAt + vViewPosition;
    float d2 = dot(toFlash, toFlash);
    vec3 L = toFlash * inversesqrt(max(d2, 0.000001));
    float facing = saturate(dot(normal, L));
    vec3 H = gunV + L;
    float nh = saturate(dot(normal, H) * inversesqrt(max(dot(H,H), 0.000001)));
    float shine = pow(nh, mix(88.0, 7.0, roughnessFactor));
    vec3 flash = uGunFlash * facing / (1.0 + 14.0 * d2);
    reflectedLight.directDiffuse += flash * diffuseColor.rgb * (0.32 - 0.16 * metalnessFactor);
    reflectedLight.directSpecular += flash * (shine * (0.026 + metalnessFactor * 0.38)
      + (gunGrazing * 0.076 + gunWear * 0.17) * metalnessFactor);
  }
`;

const dot = (r: number, g: number, b: number) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};
let blank: { white: THREE.Texture; flat: THREE.Texture } | undefined;
/**
 * What a paint has no picture for is given a picture of one point that says nothing. Every set of pictures there was
 * (with shading and without, with a normal map and without) was a shader of its own to be made ready while one waits.
 */
function sameMaps(m: THREE.Material) {
  const c = m as THREE.MeshStandardMaterial;
  if (!c.isMeshStandardMaterial) return;
  blank ??= { white: dot(255, 255, 255), flat: dot(128, 128, 255) };
  c.map ??= blank.white;
  c.normalMap ??= blank.flat;
  c.roughnessMap ??= blank.white;
  c.metalnessMap ??= blank.white;
  c.aoMap ??= blank.white;
}

export function gunLook<T extends THREE.Material>(m: T, stuff: GunStuff): T {
  sameMaps(m);
  const centre = new THREE.Vector3(), halfSize = new THREE.Vector3(1, 1, 1);
  if (stuff === 'glass') {
    m.onBeforeRender = (_renderer, _scene, _camera, geometry) => {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      geometry.boundingBox!.getCenter(centre);
      geometry.boundingBox!.getSize(halfSize).multiplyScalar(0.5);
    };
  }
  m.customProgramCacheKey = () => 'zona-gun-look-1';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, GUN_LIGHT, {
      uStuff: { value: stuff === 'gun' ? 0 : stuff === 'arm' ? 1 : 2 },
      uGunDetail: { value: detail ??= makeDetail() },
      uGunCentre: { value: centre },
      uGunHalfSize: { value: halfSize },
    });
    shader.vertexShader = varyings + 'uniform vec3 uGunCentre, uGunHalfSize;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertex);
    shader.fragmentShader = varyings + shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', pars + environment)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + finish)
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <aomap_fragment>', light + '\n#include <aomap_fragment>');
  };
  m.needsUpdate = true;
  return m;
}
