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

/** ('thing': what is eaten, drunk or put on a wound: its paint as it came, lit as the gun beside it is) */
export type GunStuff = 'gun' | 'arm' | 'glass' | 'thing';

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
uniform float uStuff, uGunInk, uGunFinish;
varying vec2 vGlove;
varying vec3 vGunP, vGunLocalN, vGunAxis;
`;

const vertex = /* glsl */ `
  vec3 gunScale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vGunP = position * gunScale;
  vGlove = vec2(-1.0, 0.0);
  #ifdef USE_SKINNING
    if (uStuff == 1.0 && uHandBones.x >= 0.0) {
      vec4 l = step(uHandBones.x, skinIndex) * step(skinIndex, vec4(uHandBones.y));
      vec4 r = step(uHandBones.z, skinIndex) * step(skinIndex, vec4(uHandBones.w));
      vec4 digits = l * step(uHandBones.x + 0.5, skinIndex) + r * step(uHandBones.z + 0.5, skinIndex);
      vGlove = vec2(dot(skinWeight, l + r), dot(skinWeight, digits));
    }
  #endif
  vec3 localN = normal / max(gunScale, vec3(0.000001));
  vGunLocalN = localN / max(length(localN), 0.000001);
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

// Broad reflections lose the ground's colour before they lose their value.
vec3 gunBounce(float rough, float up) {
  float y = gunValue(uGunGround);
  float underside = 1.0 - smoothstep(-0.68, 0.46, up);
  float tint = mix(0.11, 0.61, underside) * (1.0 - 0.82 * rough);
  vec3 neutral = vec3(0.955, 0.985, 1.045) * y;
  return mix(neutral, uGunGround, tint) * mix(0.62, 0.96, underside);
}

// The sky as an eye set for daylight has it on dark metal: most of its blue taken out. As bright as it is now, a blued
// steel cover under it was navy from end to end.
vec3 gunHeaven(vec3 sky) {
  return mix(vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.02, 1.0, 0.97), sky, 0.36) * uGunSky;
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
    return PI * (gunHeaven(envMapColor.rgb) + gunBounce(0.82, worldNormal.y) * (0.5 - 0.5 * worldNormal.y));`)
  .replace('return envMapColor.rgb * envMapIntensity;', `
    float band = 0.045 + roughness * roughness * 0.72;
    float up = (vec4(normal, 0.0) * viewMatrix).y;
    return mix(gunBounce(roughness, up), gunHeaven(envMapColor.rgb), smoothstep(-band, band, reflectVec.y));`)
  .replace('return envMapColor.rgb * envMapIntensity;', 'return gunHeaven(envMapColor.rgb);');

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
  // (told by its bits: Direct3D's compiler takes it that nothing is ever not a number, and leaves isnan out)
  if (any(equal(floatBitsToUint(normal) & 0x7f800000u, uvec3(0x7f800000u))) || dot(normal, normal) < 0.25) normal = nonPerturbedNormal;
  vec3 gunSunView = mat3(viewMatrix) * uGunSun;
  vec3 gunSunLit = vec3(0.0);
  vec3 gunV = normalize(vViewPosition);
  vec3 gunBase = diffuseColor.rgb;
  // (a pack whose steel is painted near white is blacked here, and its wood left red)
  gunBase *= mix(uGunInk, 1.0, smoothstep(0.22, 0.5, 1.0 + max3(-gunBase) / (0.004 + max3(gunBase))));
  float gunY = gunValue(gunBase);
  float gunUp = inverseTransformDirection(nonPerturbedNormal, viewMatrix).y;
  float gunSlope = length(normal - nonPerturbedNormal);
  float gunWear = 0.0, gunFibre = 0.0, gunRim = 0.0, gunSteel = 0.0;
  float gunLeather = 0.0, gunCrease = 0.0;
  float gunCurve = 0.0, gunFoot = 0.0, gunPolish = 0.0, gunPlastic = 0.0;
  #ifndef FLAT_SHADED
    // Signed change of normal per metre separates a convex lip from a groove.
    vec3 gunDx = -dFdx(vViewPosition), gunDy = -dFdy(vViewPosition);
    vec3 gunNx = dFdx(nonPerturbedNormal), gunNy = dFdy(nonPerturbedNormal);
    gunFoot = max(length(gunNx), length(gunNy));
    gunCurve = (dot(gunDx, gunNx) + dot(gunDy, gunNy))
             / max(1.0e-9, dot(gunDx, gunDx) + dot(gunDy, gunDy));
  #endif
  if (uStuff < -0.5) {
    // (a tin, a jug, a bandage: nothing told of it but a fine grain, its own shine a little uneven, and light on its lips)
    vec4 grain = gunGrain(vGunP * 9.5);
    float lip = smoothstep(120.0, 520.0, gunCurve) * (1.0 - smoothstep(0.35, 0.7, gunFoot));
    gunSteel = smoothstep(0.25, 0.8, metalnessFactor);
    gunPlastic = 1.0 - gunSteel;
    diffuseColor.rgb = gunLift(gunBase, gunY, 0.004) * (1.0 + grain.r * 0.09 + grain.b * 0.08) * (1.0 - 0.3 * smoothstep(60.0, 400.0, -gunCurve));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.12 + 0.03, lip * (0.5 + grain.b));
    metalnessFactor = min(metalnessFactor, 0.72);
    roughnessFactor = clamp(roughnessFactor * 0.86 + grain.g * 0.10 + grain.a * 0.08, 0.24, 0.94);
    gunPolish = 0.3 + 0.5 * smoothstep(-0.14, 0.19, grain.a);
  } else if (uStuff < 0.5) {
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
    float dull = smoothstep(0.52, 0.85, roughnessFactor);
    float black = 1.0 - smoothstep(0.025, 0.073, gunY);
    // Some packs mark the whole receiver metallic, down to the rubber switches.
    gunSteel = hard * (1.0 - 0.74 * paint) * (1.0 - 0.91 * wood) * (1.0 - (0.39 + 0.31 * black) * dull);
    gunPlastic = (1.0 - gunSteel) * (1.0 - wood) * (1.0 - 0.65 * paint);
    float edge = smoothstep(185.0, 620.0, gunCurve);
    float bevel = smoothstep(0.14, 0.49, gunSlope);
    float chips = grain.b * 0.46 + mark.b * 0.42 + grain.g * 0.25;
    float lip = max(edge, bevel * (0.61 + 0.39 * localPeak));
    // Let chips interrupt the edge. A bright marking alone is still ink.
    float abrasion = lip + localPeak * 0.36 + chips;
    gunWear = smoothstep(0.73, 1.04, abrasion) * smoothstep(-0.23, 0.12, chips);
    gunWear *= (0.06 + 0.94 * hard) * (1.0 - wood) * (0.61 + 0.39 * localPeak);
    float oil = smoothstep(0.02, 0.38, mark.a + grain.a * 0.59 + grain.g * 0.16);
    float dust = smoothstep(0.18, 0.95, gunUp) * (0.008 + 0.013 * grain.b + 0.011 * mark.a) * (1.0 - oil);
    vec3 finish = gunLift(gunBase, gunY, mix(0.017, 0.058, gunSteel));
    finish *= 1.0 - black * gunPlastic * 0.26;
    finish *= 1.0 + grain.r * (0.08 + gunPlastic * 0.38) + grain.g * gunSteel * 0.13 + mark.b * 0.054;
    finish = mix(finish, max(finish, vec3(0.46, 0.47, 0.49)), gunWear);
    diffuseColor.rgb = mix(finish, vec3(0.34, 0.30, 0.25), max(0.0, dust));
    metalnessFactor = mix(0.024 + 0.78 * gunSteel, 0.95, gunWear);
    float satin = mix(0.49, 0.235, gunSteel) + 0.34 * roughnessFactor - wood * 0.10;
    satin += grain.g * 0.11 + mark.b * 0.065 - oil * 0.081 + dust * 1.8;
    roughnessFactor = clamp(mix(satin, 0.195 + grain.g * 0.065, gunWear), 0.17, 0.88);
    gunPolish = smoothstep(-0.14, 0.19, grain.a + mark.b * 0.36 + oil * 0.15);
    if (uGunFinish == 1.0) {
      // The hood is anodised. Keep the printed ink and recessed controls.
      // (the brown of its scuffs is a colour too: ink is only what is bright)
      float label = max(smoothstep(0.32, 0.6, gunY), smoothstep(0.55, 0.85, colour) * smoothstep(0.07, 0.16, gunY));
      float coat = (0.012 + 0.011 * smoothstep(0.001, 0.069, gunY)) * (1.0 + 0.14 * grain.r);
      diffuseColor.rgb = mix(vec3(0.90, 0.96, 1.0) * coat, gunBase, label);
      gunWear = gunSteel = 0.0;
      gunPlastic = 1.0;
      roughnessFactor = 0.66 + 0.046 * grain.b;
      metalnessFactor = 0.12;
      normal = normalize(mix(nonPerturbedNormal, normal, 0.56));
    } else if (uGunFinish == 2.0) {
      // The slide is brushed along local X. Keep the hammer recesses dark.
      float steel = smoothstep(0.004, 0.038, gunY) * (1.0 - paint * 0.78);
      float brushLine = texture2D(uGunDetail, vGunP.xy * 9.5).g * 0.08 - 0.04 + grain.r * 0.04;
      vec3 alloy = vec3(0.155, 0.16, 0.168) * (0.81 + 0.36 * smoothstep(0.013, 0.16, gunY) + brushLine);
      diffuseColor.rgb = mix(diffuseColor.rgb, alloy, steel * 0.87);
      metalnessFactor = mix(metalnessFactor, 0.76, steel);
      roughnessFactor = mix(roughnessFactor, 0.465 + brushLine, steel);
      gunWear *= 0.21;
      gunPolish *= 0.28;
      normal = normalize(mix(nonPerturbedNormal, normal, 1.0 - 0.34 * steel));
    }
    vec3 brush = cross(normal, vGunAxis);
    normal = normalize(normal + brush * grain.g * (0.036 + 0.12 * gunPlastic)
                       + cross(brush, normal) * grain.r * (0.015 + gunPlastic * 0.18));
  } else if (uStuff < 1.5) {
    #ifdef USE_MAP
      vec2 cloth = vMapUv;
    #else
      vec2 cloth = vGunP.xy + vGunP.z * vec2(0.43, 0.71);
    #endif
    float fingers = smoothstep(0.17, 0.84, vGlove.y);
    gunLeather = vGlove.x < 0.0 ? smoothstep(18.0, 83.0, gunCurve) : smoothstep(0.14, 0.72, vGlove.x);
    float closeUp = 1.0 - smoothstep(0.32, 0.47, length(vViewPosition));
    vec4 fibre = texture2D(uGunDetail, cloth * 8.6) - 0.5;
    vec4 dye = texture2D(uGunDetail, cloth * 1.63) - 0.5;
    float phase = dot(cloth, vec2(4770.0, 2990.0));
    // (gone well before a thread is two dots wide: the seams of the picture turn it, and it read as herringbone)
    float twill = sin(phase) * (1.0 - smoothstep(0.5, 1.5, fwidth(phase))) * closeUp * (1.0 - gunLeather);
    float hollow = smoothstep(21.0, 158.0, -gunCurve);
    float groove = 1.0 - smoothstep(0.003, 0.024, gunY);
    float ridge = smoothstep(0.095, 0.36, gunSlope);
    gunCrease = max(hollow, groove * (0.57 + 0.43 * ridge));
    float rub = smoothstep(28.0, 125.0, gunCurve) * gunLeather * (0.53 + 0.47 * fingers);
    rub *= (1.0 - gunCrease) * (0.82 + dye.b * 0.36);
    // Stitch across the raised lips already in the normal map. (Not on the rifles' dark sleeves: the whole of that cloth
    // is as dark as a groove, and every fold of it was sewn, this way and that, in a herringbone as wide as a finger.)
    float stitch = 0.0;
    #if defined(USE_NORMALMAP_TANGENTSPACE)
      vec2 along = cloth.yx * 1660.0;
      vec2 dash = smoothstep(vec2(-0.25), vec2(0.5), cos(along)) * (1.0 - smoothstep(vec2(1.2), vec2(3.0), fwidth(along)));
      float across = smoothstep(-0.08, 0.08, abs(mapN.x) - abs(mapN.y));
      stitch = mix(dash.y, dash.x, across) * ridge * (1.0 - hollow) * (0.36 + 0.64 * groove) * smoothstep(0.022, 0.052, gunY);
    #endif
    gunFibre = (0.62 + fibre.b * 0.28 + twill * 0.05) * (1.0 - gunCrease * 0.72) * (1.0 - gunLeather * 0.56);
    vec3 clothBase = gunLift(gunBase, gunY, 0.021) * 1.26;
    float pores = fibre.r * 0.39 + fibre.b * 0.15 + dye.r * 0.086;
    float nap = 1.0 + mix(fibre.r * 0.26 + fibre.b * 0.11, pores, gunLeather) + twill * 0.025;
    vec3 worn = mix(clothBase, clothBase * 1.19 + vec3(0.023, 0.018, 0.012), rub);
    diffuseColor.rgb = worn * nap * (1.0 - 0.39 * gunCrease + 0.47 * stitch);
    metalnessFactor = 0.0;
    roughnessFactor = clamp(0.89 + fibre.b * 0.083 - gunLeather * 0.21 - rub * 0.13, 0.49, 0.98);
    #if defined(USE_NORMALMAP_TANGENTSPACE)
      vec3 thread = tbn[0] * (0.14 * fibre.r + 0.016 * twill) + tbn[1] * fibre.g * 0.11;
      if (!any(equal(floatBitsToUint(thread) & 0x7f800000u, uvec3(0x7f800000u))) && dot(thread, thread) < 0.25)
        normal = normalize(normal + thread);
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
    // A narrow cross-section follows the sun. Only small polished stretches catch it.
    vec3 halfSun = gunSunView + gunV;
    vec3 across = halfSun - vGunAxis * dot(vGunAxis, halfSun);
    vec3 h = halfSun / max(0.001, length(halfSun));
    vec3 radial = across / max(0.001, length(across));
    vec3 n = mix(nonPerturbedNormal, normal, 0.42);
    float tube = smoothstep(11.0, 41.0, gunCurve) * (1.0 - smoothstep(0.13, 0.37, abs(dot(n, vGunAxis))));
    float width = 0.012 + min(0.044, 0.68 * gunFoot);
    vec3 delta = n - radial;
    vec3 facet = normal - h;
    float band = exp2(-dot(delta, delta) / (width * width)) * tube;
    float fleck = exp2(-dot(facet, facet) / (0.00053 + width * width));
    float glint = max(band, fleck) * smoothstep(0.0, 0.29, gunNL);
    glint *= max(gunWear, gunSteel * (0.14 + 0.86 * gunPolish));
    reflectedLight.directSpecular += gunSunLit * (1.12 * glint);
    // (and a broad low sheen over whatever leans toward it: a black rifle in full sun is a warm dark grey, not a hole)
    reflectedLight.directSpecular += gunSunLit * (0.0042 + 0.028 * pow4(saturate(dot(normal, h)))) * saturate(gunNL);
    float matte = gunPlastic * (1.0 - gunWear);
    reflectedLight.indirectSpecular *= 1.0 - 0.54 * matte;
    reflectedLight.directSpecular *= 1.0 - 0.37 * matte;
  } else if (uStuff < 1.5) {
    float wrap = saturate((gunNL + 0.42) / 1.42) - saturate(gunNL);
    vec3 fuzz = mix(diffuseColor.rgb, vec3(0.18, 0.155, 0.12), 0.26) * gunGrazing * gunFibre;
    reflectedLight.directDiffuse += gunSunLit * (diffuseColor.rgb * (0.32 * wrap)
      + fuzz * (0.05 + 0.19 * saturate(gunNL)));
    reflectedLight.indirectDiffuse += fuzz * (uGunSky * 0.38 + gunBounce(0.9, gunUp) * 0.47);
    reflectedLight.indirectDiffuse *= 1.0 - gunCrease * 0.41;
    reflectedLight.directSpecular *= (0.24 + 0.37 * gunLeather) * (1.0 - gunCrease * 0.7);
    reflectedLight.indirectSpecular *= (0.28 + 0.26 * gunLeather) * (1.0 - gunCrease * 0.7);
  } else {
    vec3 mirror = inverseTransformDirection(reflect(-gunV, normal), viewMatrix);
    float sky = smoothstep(-0.08, 0.11, mirror.y);
    float rim = gunRim * (1.0 - smoothstep(0.94, 1.07, length(vGunP)));
    vec3 coat = mix(vec3(0.11, 0.025, 0.095), vec3(0.019, 0.124, 0.099), sky);
    vec3 source = mix(uGunGround, vec3(0.62, 0.80, 1.0) * uGunSky, sky);
    reflectedLight.indirectSpecular += source * coat * rim;
  }

  if (max3(uGunFlash) > 0.0) {
    // Light from the walls reaches the back of the receiver and the cuffs.
    vec3 toFlash = uGunFlashAt + vViewPosition;
    float d2 = dot(toFlash, toFlash);
    float invD = inversesqrt(max(d2, 0.000001));
    vec3 L = toFlash * invD;
    float radius = min(1.0, 0.10 * invD);
    float facing = saturate((dot(normal, L) + radius) / (1.0 + radius));
    float wrap = 0.16 / (1.0 + 6.0 * max(0.0, d2 - 0.16));
    vec3 flash = uGunFlash * (wrap + 0.65 * facing / (1.0 + 9.0 * d2));
    vec3 H = gunV + L;
    float nh = saturate(dot(normal, H) * inversesqrt(max(dot(H,H), 0.000001)));
    float shine = pow(nh, mix(74.0, 6.0, max(radius, roughnessFactor)));
    float edge = max(gunWear, 0.52 * smoothstep(105.0, 480.0, gunCurve));
    reflectedLight.directDiffuse += flash * diffuseColor.rgb * (0.32 - 0.12 * metalnessFactor);
    reflectedLight.directSpecular += flash * (facing * shine * (0.018 + metalnessFactor * 0.37)
      + (0.014 + gunGrazing * 0.056 + edge * 0.14) * metalnessFactor);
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
  const handBones = new THREE.Vector4(-1, -1, -1, -1);
  if (stuff === 'arm') {
    // Each pack keeps a wrist and all its digits together in the skin palette.
    let seen: THREE.Skeleton | undefined;
    m.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
      const sk = (object as THREE.SkinnedMesh).skeleton;
      if (!sk || seen === sk) return;
      seen = sk;
      handBones.set(-1, -1, -1, -1);
      let slot = 0;
      sk.bones.forEach((bone, i) => {
        if (slot >= 4 || !/^(Hand_[LR]|[LR]_wrist)/i.test(bone.name)) return;
        let last = i;
        bone.traverse((child) => {
          if ((child as THREE.Bone).isBone) last = Math.max(last, sk.bones.indexOf(child as THREE.Bone));
        });
        handBones.setComponent(slot++, i);
        handBones.setComponent(slot++, last);
      });
    };
  }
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
      uStuff: { value: stuff === 'gun' ? 0 : stuff === 'arm' ? 1 : stuff === 'thing' ? -1 : 2 },
      uHandBones: { value: handBones },
      // (the holographic sight on every gun is the Benelli's own, and named as its third paint)
      uGunFinish: { value: /^(eotech|B_M3_S_90_S_3$)/i.test(m.name) ? 1 : /^(Slide|MainBody)$/.test(m.name) ? 2 : 0 },
      uGunInk: { value: (m.userData.ink as number | undefined) ?? 1 },
      uGunDetail: { value: detail ??= makeDetail() },
      uGunCentre: { value: centre },
      uGunHalfSize: { value: halfSize },
    });
    shader.vertexShader = varyings + 'uniform vec3 uGunCentre, uGunHalfSize; uniform vec4 uHandBones;\n' + shader.vertexShader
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
