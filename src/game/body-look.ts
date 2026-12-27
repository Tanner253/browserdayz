// How a body takes the light, whoever's it is: a survivor's, what they wear, the infected's. One piece of shader for all
// of them (look.ts puts it into each), so it makes no program of its own.
//
// Cloth and skin were both drawn as one smooth matte plastic (the picture sheets of 2026-12-27): their pictures are 512
// across a whole body, so a hand's breadth off there was nothing in them finer than a fold. Cloth here has a nap, which
// catches light at its edges and never shines; skin is a little rough up close, and goes red where the light leaves it.

/** declared before main: how much of what is here is skin (0 cloth, 1 skin), and how much of it is dead */
export const BODY_DECL = `float fleshK = 0.0;
float deadK = 0.0;
float grainK = 0.5;`;

/**
 * After the colour is worked out: the grain, two sizes of it, finer than the picture has. Only near enough to be seen
 * (the noise is a dozen sines), and gone before a grain is a pixel across, so nothing crawls as a body walks.
 */
export const BODY_GRAIN = `
  float grainSee = 1.0 - smoothstep(0.0011, 0.0034, max(length(dFdx(vRest)), length(dFdy(vRest))));
  if (grainSee > 0.01) {
    float fine = woundNoise(vRest * mix(vec3(330.0, 210.0, 330.0), vec3(420.0), fleshK));
    float patchy = woundNoise(vRest * 46.0);
    grainK = mix(0.5, fine * 0.7 + patchy * 0.3, grainSee);
    // (the pores and threads darker than what stands between them, more so in cloth than in skin)
    diffuseColor.rgb *= 1.0 + (grainK - 0.5) * mix(0.55, 0.16 + 0.14 * deadK, fleshK);
  }`;

/** the grain stands up off the surface as well: the normal leant by how the grain changes across the pixel */
export const BODY_BUMP = `
  {
    vec3 gx = dFdx(-vViewPosition), gy = dFdy(-vViewPosition);
    vec3 r1 = cross(gy, normal), r2 = cross(normal, gx);
    float det = dot(gx, r1) * faceDirection;
    vec3 lean = sign(det) * (dFdx(grainK) * r1 + dFdy(grainK) * r2) * mix(0.0011, 0.00018 + 0.0003 * deadK, fleshK);
    normal = normalize(abs(det) * normal - lean);
  }`;

/** after the lights: what cloth and skin do with them */
export const BODY_LIGHT = `
  {
    float bodyEdge = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
    float nap = bodyEdge * bodyEdge * bodyEdge * (1.0 - fleshK) * (1.0 - woundK);
    reflectedLight.directDiffuse *= 1.0 + 0.55 * nap;
    reflectedLight.indirectDiffuse *= 1.0 + 0.8 * nap;
    // (thread has no polish: what shone on a shoulder was the plastic of it; blood keeps its wet)
    float dull = mix(0.3, 1.0, max(fleshK, woundK));
    reflectedLight.directSpecular *= dull;
    reflectedLight.indirectSpecular *= dull;
    #if NUM_DIR_LIGHTS > 0
      // light goes into skin and comes out redder where little of it falls: the edge of the shade, never the lit side
      float sunOn = dot(geometryNormal, directionalLights[0].direction);
      vec3 blood = mix(vec3(1.42, 0.8, 0.62), vec3(1.0), smoothstep(0.02, 0.5, sunOn));
      reflectedLight.directDiffuse *= mix(vec3(1.0), blood, fleshK * (1.0 - 0.65 * deadK));
    #endif
    // the ground and the other leg take the sky from the shins down: a body stood on the sand as if hung over it
    reflectedLight.indirectDiffuse *= mix(0.5, 1.0, smoothstep(-0.02, 0.55, vRest.y));
  }`;
