// Rest-space detail stays on the cloth as the skeleton bends.
// (uTall: a body's own measure made metres above its soles. Bodies are packed into -1 to 1, and the heights here are metres:
// everything below a survivor's ribs was lit as the shell of a boot, and no head was ever found; 2026-12-28)
export const BODY_DECL = `uniform vec2 uTall;
float bodyUp = 0.0;
float fleshK = 0.0;
float deadK = 0.0;
float grainK = 0.5;
float bodyNear = 0.0;
float bodySkin = 0.0;
float bodyHair = 0.0;
float bodyShell = 0.0;
float bodyCloth = 0.0;
float bodyFold = 0.0;
vec3 bodyStrand = vec3(0.0);
vec2 bodySlope = vec2(0.0);`;

export const BODY_GRAIN = `
  bodyUp = vRest.y * uTall.x + uTall.y;
  float bodyD2 = dot(vViewPosition, vViewPosition);
  if (bodyD2 < 144.0) {
    bodyNear = 1.0 - smoothstep(49.0, 132.25, bodyD2);
    vec3 base = diffuseColor.rgb;
    float value = dot(base, vec3(0.213, 0.715, 0.072));
    float chroma = (max3(base) + max3(-base)) / (0.014 + max3(base));
    float warm = smoothstep(0.025, 0.27, (base.r - base.b) / (0.018 + value));
    float head = smoothstep(1.46, 1.68, bodyUp);
    float dark = 1.0 - smoothstep(0.025, 0.125, value);
    float grey = 1.0 - smoothstep(0.12, 0.39, chroma);
    // Grey hair can share the face mask. Leave the infected's pallor in their paint.
    float silver = head * grey * (1.0 - warm) * (1.0 - deadK) * smoothstep(0.038, 0.15, value);
    bodySkin = fleshK * (1.0 - silver * 0.89);
    float kit = 1.0 - bodySkin;
    float cap = head * kit;
    bodyHair = cap * max(silver, 0.31 * grey * (1.0 - dark) + 0.65 * warm * dark);
    bodyShell = (cap - bodyHair) * (0.47 + 0.53 * dark)
              + kit * (1.0 - smoothstep(0.12, 0.25, bodyUp)) * (0.4 + 0.6 * dark);
    bodyCloth = max(0.0, kit - bodyHair - bodyShell);

    vec3 dx = dFdx(vRest), dy = dFdy(vRest);
    // A line of constant phase follows the hair through a turn of the head.
    vec3 comb = vec3(1660.0, 218.0, 1090.0);
    bodyStrand.xy = vec2(-dot(dy, comb), dot(dx, comb));
    float pixel = max(length(dx), length(dy));
    float see = 1.0 - smoothstep(0.00085, 0.0032, pixel);
    float fleck = woundNoise(vRest * vec3(43.0, 51.0, 37.0)) - 0.5;
    float grain = 0.0, rib = 0.0;
    if (see > 0.0) {
      // The derivative of the continuous phase retires each thread before it aliases.
      // Dye can change across a texel. Keep it out of the strand frequency.
      vec3 thread = bodyHair > 0.18 ? comb : vec3(1410.0, 1870.0, -1030.0);
      float phase = dot(vRest, thread) + fleck * 1.6;
      vec2 stepUV = vec2(dot(dx, thread), dot(dy, thread));
      float contrast = 1.0 - smoothstep(0.94, 3.04, abs(stepUV.x) + abs(stepUV.y));
      float bundle = sin(phase * 0.47 + fleck * 2.7);
      float coarse = 1.0 - smoothstep(1.6, 5.8, abs(stepUV.x) + abs(stepUV.y));
      // (hair alone has them: the threads lie on planes through the body, and across the round of a shoulder in a shirt they
      // were rings, like a fingerprint. Cloth has its grain, below)
      rib = sin(phase) * contrast * bodyHair + 0.65 * bundle * coarse * bodyHair;
      vec3 scale = bodyHair > 0.18 ? vec3(387.0, 47.0, 351.0) : vec3(405.0);
      grain = woundNoise(vRest * scale) - 0.5;
      // Use the fibre slope directly. Differentiating the faded pattern would crease silhouettes.
      vec2 weave = stepUV * (cos(phase) * contrast * 0.064 * bodyHair);
      vec2 pores = vec2(grain, fleck * 0.46 - grain * 0.55) * (0.136 - 0.067 * bodySkin);
      bodySlope = (weave + pores) * see;
    }
    grainK += bodyNear * (grain * 0.65 * see + rib * 0.17 * see + fleck * 0.18);
    float yarn = rib * (0.07 + 0.22 * bodyHair) + grain * (0.16 + 0.43 * bodyHair);
    float shade = 1.0 + fleck * (0.054 + 0.14 * bodyShell + 0.18 * bodyHair) + yarn * see;
    vec3 skinTone = mix(vec3(1.02, 0.923, 0.866), vec3(0.988, 0.97, 0.964), deadK);
    skinTone += vec3(0.036, 0.055, 0.067) * fleck + grain * see * (0.074 + deadK * 0.083);
    vec3 surface = base * mix(vec3(shade), skinTone, bodySkin);
    // A trace of chalk on dark shell paint leaves the black strap recesses dark.
    surface += vec3(0.009, 0.009, 0.008) * bodyShell * smoothstep(0.001, 0.018, value) * dark;
    diffuseColor.rgb = mix(base, surface, bodyNear);
  }`;

export const BODY_BUMP = `
  if (bodyNear > 0.0) {
    float dry = bodyNear * (1.0 - woundK);
    // Steep normals in a pale fold see less of the sky than the raised yarn.
    float pale = smoothstep(0.068, 0.38, dot(diffuseColor.rgb, vec3(0.213, 0.715, 0.072)));
    bodyFold = dry * bodyCloth * smoothstep(0.006, 0.115, 1.0 - dot(normal, nonPerturbedNormal)) * (0.14 + 0.28 * pale);
    float surfaceRough = 0.83 * bodyCloth + 0.51 * bodyShell + 0.59 * bodyHair
                       + (0.54 + 0.12 * deadK) * bodySkin;
    roughnessFactor = mix(roughnessFactor, surfaceRough + 0.12 * (grainK - 0.5), dry * 0.81);
    // Follow the posed surface even where the atlas has no usable tangent.
    vec3 gx = -dFdx(vViewPosition), gy = -dFdy(vViewPosition);
    bodyStrand = gx * bodyStrand.x + gy * bodyStrand.y;
    vec3 tx = cross(gy, normal), ty = cross(normal, gx);
    float scale = inversesqrt(max(1.0e-12, max(dot(tx, tx), dot(ty, ty))));
    vec3 lean = (tx * bodySlope.x + ty * bodySlope.y) * scale;
    normal = normalize(normal - lean * (faceDirection * dry));
  }`;

/**
 * What a flashlight throws on a body an arm's length off, many times the sun's, held where the picture can still show it:
 * a face lit so was a white shape with a nose. The light is held and not what comes back of it, so that dark cloth stays
 * dark beside white.
 */
export const LAMP_HELD = `
  float thrown = max3(reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.02)));
  if (thrown > 1.25) reflectedLight.directDiffuse *= (1.25 + 0.3 * log(1.0 + (thrown - 1.25) / 0.3)) / thrown;
`;
export const BODY_LIGHT = `
${LAMP_HELD}  if (bodyNear > 0.0) {
    float dry = bodyNear * (1.0 - woundK);
    float rim = pow3(1.0 - saturate(dot(geometryNormal, geometryViewDir)));
    float fibre = 0.68 + grainK * 0.64;
    float nap = rim * fibre * dry * (0.29 * bodyCloth + 0.53 * bodyHair);
    float sheen = bodyCloth * 0.19 + bodySkin * (0.60 - 0.16 * deadK)
                + bodyHair * (0.47 + 0.32 * fibre) + bodyShell * 0.88;
    reflectedLight.directSpecular *= mix(1.0, sheen, dry);
    reflectedLight.indirectSpecular *= mix(1.0, sheen * 0.79, dry);
    #if NUM_DIR_LIGHTS > 0
      // Scatter only light that survived the sun shadow, strongest near the terminator.
      float sun = saturate(dot(geometryNormal, directionalLights[0].direction));
      float scatter = bodySkin * dry * (1.0 - 0.81 * deadK) * (1.0 - smoothstep(0.035, 0.61, sun));
      reflectedLight.directDiffuse *= 1.0 + vec3(0.58, 0.056, -0.052) * scatter;
      if (bodyHair > 0.01) {
        vec3 h = geometryViewDir + directionalLights[0].direction;
        float alignment = dot(h, bodyStrand) * inversesqrt(max(1.0e-12, dot(h,h) * dot(bodyStrand,bodyStrand)));
        float silk = 1.0 - smoothstep(0.035, 0.25, abs(alignment - 0.095));
        float band = silk * bodyHair * dry * fibre;
        reflectedLight.directSpecular += reflectedLight.directDiffuse * band * vec3(0.69, 0.65, 0.59);
        reflectedLight.indirectSpecular += reflectedLight.indirectDiffuse * band * 0.14;
      }
    #endif
    reflectedLight.directDiffuse *= (1.0 + nap) * (1.0 - 0.46 * bodyFold);
    reflectedLight.indirectDiffuse *= (1.0 + nap * 1.18) * (1.0 - bodyFold);
    reflectedLight.indirectDiffuse *= 1.0 - bodyNear * 0.49 * (1.0 - smoothstep(-0.02, 0.55, bodyUp));
  }`;
