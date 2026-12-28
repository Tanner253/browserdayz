// The night's own sky (2026-12-28): stars, the Milky Way and the moon, painted by the sky itself where it is seen. They
// were fourteen hundred points laid over everything, all of one size, and shone through the far mountains, which the sky
// paints and no depth is written for; and the moon that lights the ground was the sun's disc turned down.

/** `uStars`: how much of a night it is, 0 to 1. `px`: how wide a point of the picture is, as an angle */
export const NIGHT_GLSL = /* glsl */ `
uniform float uStars;
vec4 starDice(vec2 p) {
  vec4 q = fract(p.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
float starMist(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(starDice(i).x, starDice(i + vec2(1.0, 0.0)).x, f.x), mix(starDice(i + vec2(0.0, 1.0)).x, starDice(i + 1.0).x, f.x), f.y);
}
// (the sky it is given, with the night's own lights in it)
vec3 nightAt(vec3 d, vec3 sky, float px) {
  // (the photograph's sun is still in its clouds, and drowned the moon: what is brighter than a moonlit cloud is brought down to one)
  float most = max(sky.r, max(sky.g, sky.b)), over = max(most - 0.06, 0.0);
  vec3 lit = mix(sky, vec3(dot(sky, vec3(0.3, 0.5, 0.2))) * vec3(0.93, 0.98, 1.1), smoothstep(0.08, 0.4, most) * 0.8) / (1.0 + over * 3.6);
  // (none before a cloud: the photograph's clouds are there at night as well; and the thick air low down puts them out)
  float open = smoothstep(0.35, 0.6, (sky.b - sky.r) / max(sky.b, 1e-5)) * smoothstep(0.03, 0.3, d.y);
  vec3 a = abs(d), c = vec3(0.0);
  float face = a.y >= max(a.x, a.z) ? 0.0 : a.x >= a.z ? (d.x > 0.0 ? 1.0 : 2.0) : (d.z > 0.0 ? 3.0 : 4.0);
  vec2 p = face < 0.5 ? d.xz / a.y : face < 2.5 ? d.zy / a.x : d.xy / a.z;
  // the Milky Way: a band across the sky, mottled, with a dark lane down it, and most of the faint stars
  vec3 pole = vec3(0.683, 0.342, -0.645), across = normalize(cross(pole, vec3(0.0, 1.0, 0.0))), along = cross(across, pole);
  // (reckoned from its highest place, so that where the count begins again is under the ground)
  along *= sign(along.y);
  float side = dot(d, pole), turn = atan(dot(d, across), dot(d, along));
  vec2 m = vec2(turn * 3.1, side * 8.0);
  float mist = starMist(m) * 0.5 + starMist(m * 2.3 + 5.0) * 0.3 + starMist(m * 5.1 + 9.0) * 0.2;
  float band = exp(-side * side * 26.0), lane = exp(-pow((side - 0.03 + (mist - 0.5) * 0.16) * 17.0, 2.0));
  float milk = band * smoothstep(0.22, 0.8, mist) * (1.0 - 0.75 * lane);
  c += vec3(0.62, 0.66, 0.8) * milk * 0.024;
  // three lots of stars: few and bright, some, and very many hardly seen. Each spot a little over a point of the picture wide
  for (int k = 0; k < 3; k++) {
    float n = k == 0 ? 5.0 : k == 1 ? 17.0 : 71.0;
    vec2 q = p * n, i = floor(q);
    vec4 h = starDice(i + vec2(face * 71.0 + 13.0, float(k) * 193.0 + 7.0));
    if (h.z > (k == 0 ? 0.4 : k == 1 ? 0.5 : 0.12 + 0.55 * band * mist)) continue;
    float wide = k == 0 ? 0.85 + 0.4 * h.w : 0.75, r = px * n * (1.0 + dot(p, p)) * wide;
    // (anywhere in its square but its very edge: kept to the middle, the faint ones stood in rows)
    float rim = min(r * 1.6, 0.4);
    vec2 at = (i + rim + (1.0 - 2.0 * rim) * h.xy) / n;
    vec3 star = normalize(face < 0.5 ? vec3(at.x, sign(d.y), at.y) : face < 2.5 ? vec3(sign(d.x), at.y, at.x) : vec3(at.x, at.y, sign(d.z)));
    float off = distance(star, d) / (px * wide);
    float bright = k == 0 ? 0.16 + 0.9 * h.w * h.w * h.w * h.w : k == 1 ? 0.035 + 0.17 * h.w * h.w * h.w : 0.013 + 0.04 * h.w * h.w;
    c += mix(vec3(1.0, 0.8, 0.6), vec3(0.72, 0.85, 1.0), fract(h.z * 61.0)) * bright * exp(-off * off) * smoothstep(0.3, 0.16, r);
  }
  c *= open;
  // the moon, where its light comes from: twice as wide as the true one, or it is a speck
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), uSun)), up = cross(uSun, right);
  float mu = dot(d, uSun), away = acos(clamp(mu, -1.0, 1.0));
  if (mu > 0.9) {
    vec2 q = vec2(dot(d, right), dot(d, up)) / 0.0105;
    float disc = 1.0 - smoothstep(1.0 - px / 0.0105, 1.0 + px / 0.0105, length(q));
    // (its seas: dark and soft-edged, most of them on one side)
    float seas = smoothstep(0.42, 0.68, starMist(q * 1.25 + vec2(3.1, 7.7)) * 0.7 + starMist(q * 3.1 + 1.7) * 0.3 - q.x * 0.1);
    c = mix(c, vec3(1.7, 1.62, 1.42) * (1.0 - 0.6 * seas) * (0.9 + 0.2 * starMist(q * 9.0)), disc);
    lit *= 1.0 - disc;
    c += vec3(0.5, 0.6, 0.85) * (0.1 * exp(-away * 55.0) + 0.02 * exp(-away * 9.0));
  }
  return mix(sky, lit + c, uStars);
}`;
