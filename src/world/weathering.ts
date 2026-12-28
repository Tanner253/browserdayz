// Wear changes the surface before Three lights it. All paints in a family share a program.
import { Vector4 } from 'three';
import type { ShaderPatch } from './atmosphere';
import type { Surface } from '../core/physics';
import type { MatKey } from './buildings';
import { WEAR_VERTEX, WEAR_VERTEX_PARS, wearUniforms } from './wear-data';
import { SNOW_LIES, SNOW_PAINT, snowUniforms } from './foliage';
import { macroTexture } from './macro';

export interface Wear { patch: ShaderPatch; key: string }

// Both building paths expand BoxGeometry to triangles before merging. Recover its face coordinates
// (a b d, b c d) without another attribute. Only the box pieces use these distances.
const BOX_VERTEX = /* glsl */ `
int cornerID = gl_VertexID % 6;
vWearBox = vec2(cornerID == 2 || cornerID >= 4 ? 1.0 : 0.0,
                cornerID == 0 || cornerID == 2 || cornerID == 5 ? 1.0 : 0.0);
`;

// Keep courses level and continuous over the openings, but start each house on a different brick.
const COURSE = /* glsl */ `
float course = fract(vHouse.x * 13.71);
#ifdef USE_MAP
  vMapUv.x += course;
#endif
#ifdef USE_NORMALMAP
  vNormalMapUv.x += course;
#endif
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv.x += course;
#endif
#ifdef USE_AOMAP
  vAoMapUv.x += course;
#endif
#ifdef USE_METALNESSMAP
  vMetalnessMapUv.x += course;
#endif
`;

const BOX = /* glsl */ `
varying vec2 vWearBox;
vec2 wearSpan() {
  // Undo the screen projection, so a streak is still five centimetres wide at a slant.
  vec2 x = dFdx(vWearBox), y = dFdy(vWearBox);
  vec3 dx = dFdx(vWearP), dy = dFdy(vWearP);
  return vec2(length(dx * y.y - dy * x.y), length(dy * x.x - dx * y.x))
       / max(abs(x.x * y.y - x.y * y.x), 1e-14);
}
`;

const PLACE = /* glsl */ `
varying vec3 vWearP;
varying vec4 vWearLand;
uniform sampler2D tWearNoise;
float wearGrey(vec3 c) { return dot(c, vec3(0.27, 0.60, 0.13)); }
`;

const SOLID = /* glsl */ `
varying float vWearUp;
varying float vWearOne;
varying float vWearSnow;
uniform vec4 uWearKind;
`;

// A board's picture holds a dozen boards, and laid over and over it was the same dozen in rows. Each board of a wall is
// given another's face, begun somewhere else along it, and is cut and begun again every few metres; each course of a
// brick wall another course (by two, so that the joints still break). uWearRows: how many the picture holds, where the
// first begins, 1 where they stand on end, 1 for bricks.
const ROWS_PARS = /* glsl */ `
uniform vec4 uWearRows;
vec2 wearShift = vec2(0.0);
float wearBoard = 0.5, wearButt = 0.0;
float wearDie(float a, float b) { return fract(sin(a * 12.9898 + b * 78.233) * 43758.5453); }
`;
const ROWS = /* glsl */ `
#include <map_fragment>
#ifdef USE_MAP
{
  vec2 rowDx = dFdx(vMapUv), rowDy = dFdy(vMapUv);
  if (uWearRows.x > 0.0) {
    // (the house's number is whole again before it is thrown dice with: carried from a wall's corners it is out in its last
    // place from dot to dot, the dice made that another board, and every gap between two was a row of black specks)
    float row = floor((uWearRows.z > 0.5 ? vMapUv.x : vMapUv.y) * uWearRows.x + uWearRows.y), of = floor(vHouse.x * 255.0 + 0.5) * 0.12157;
    if (uWearRows.w > 0.5) {
      wearShift = vec2(floor(wearDie(row, of) * 5.0) / 5.0, 2.0 * floor(wearDie(row, of + 3.0) * uWearRows.x * 0.5) / uWearRows.x);
    } else {
      float along = (uWearRows.z > 0.5 ? vMapUv.y : vMapUv.x) * 0.43 + wearDie(row, of) * 7.0, piece = floor(along);
      wearShift = vec2(wearDie(row, piece + of), floor(wearDie(row, piece + of + 5.0) * uWearRows.x) / uWearRows.x);
      if (uWearRows.z > 0.5) wearShift = wearShift.yx;
      else wearButt = 1.0 - smoothstep(0.0012, 0.0022, abs(fract(along + 0.5) - 0.5));
      wearBoard = wearDie(row, piece + of + 9.0);
    }
    diffuseColor = vec4(diffuse, opacity) * textureGrad(map, vMapUv + wearShift, rowDx, rowDy);
  }
}
#endif
#define vRoughnessMapUv (vRoughnessMapUv + wearShift)
`;
const ROWS_LATER = /* glsl */ `
#define vNormalMapUv (vNormalMapUv + wearShift)
#define vAoMapUv (vAoMapUv + wearShift)
`;

// The brick under fallen plaster was never meant to be seen: mortar smeared over it, dust in it, a brick here and there
// broken or gone. The plaster round it stands proud, and what it shades is told by the corners there being turned in.
const BARED = /* glsl */ `
  if (bared) {
    #ifdef USE_MAP
      float course = floor(vMapUv.y * uWearRows.x + uWearRows.y);
      float brick = floor((vMapUv.x + wearShift.x) * 5.0 - (mod(course, 2.0) > 0.5 ? 0.47 : 0.93));
      float lot = wearDie(brick, course + 1.7), burnt = wearDie(brick, course + 8.3);
      vec4 near1 = texture2D(tWearNoise, plane * 0.61), near2 = texture2D(tWearNoise, plane * 2.3);
      vec3 turnedN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      float rim = smoothstep(0.0, 0.20, 1.0 - saturate(dot(turnedN, nonPerturbedNormal)));
      c = mix(c, vec3(wearGrey(c)) * vec3(1.18, 0.98, 0.82), 0.50) * (0.58 + 0.54 * burnt);
      float gone = step(0.93, lot) * smoothstep(0.30, 0.42, near2.g);
      c = mix(c, vec3(0.030, 0.024, 0.019), 0.80 * gone);
      float smear = smoothstep(0.53, 0.61, 0.55 * near1.b + 0.45 * near2.b + 0.11 * rim + 0.10 * pit) * (1.0 - 0.75 * gone);
      c = mix(c, vec3(0.225, 0.196, 0.158) * (0.62 + 0.76 * near2.r), 0.80 * smear);
      c *= 1.0 - rim * saturate(0.52 - 0.55 * worldN.y);
      normal = normalize(mix(normal, nonPerturbedNormal, 0.55 * smear));
    #endif
  }
`;

// In the desert the wind heaps sand against what stands in its way, scours it as high as sand flies, and the sun has the
// rest. (The wind is the ground's own: airFlow in ground-paint.ts.)
const SAND = /* glsl */ `
    float desert = smoothstep(0.55, 0.92, dry) * (1.0 - snow);
    if (desert > 0.0) {
      float windward = 0.5 - 0.5 * dot(worldN.xz, vec2(0.91, -0.41));
      // (in drifts along the wall and not a line drawn round the house)
      vec3 lie = texture2D(tWearNoise, vec2(dot(vWearP.xz, vec2(0.71, 0.70)) * 0.034, 0.37)).rgb;
      vec3 grain = texture2D(tWearNoise, plane * vec2(1.7, 3.1)).rgb - 0.5;
      float heap = desert * mix(0.10, 0.36, windward) * (0.55 + 1.0 * smoothstep(0.25, 0.75, lie.b));
      float over = vWearUp - heap, bank = desert * (1.0 - smoothstep(-0.09, 0.07, over + 0.10 * (fleck - 0.5) + 0.14 * grain.r));
      float scour = desert * (0.40 + 0.60 * windward) * (1.0 - smoothstep(0.35, 1.65, over + 0.9 * (stain.r - 0.5) + 0.35 * (lines.g - 0.5)));
      c = mix(c, vec3(wearGrey(c) * 1.16 + 0.03) * vec3(1.14, 1.0, 0.82), 0.62 * scour);
      c = mix(c, c * 1.16 + 0.022, 0.75 * desert * smoothstep(1.1, 3.2, vWearUp) * (1.0 - roof));
      c = mix(c, earth * vec3(0.73, 0.86, 0.96) * (1.0 + 0.4 * (lie.g - 0.5) + 0.55 * grain.b + 0.35 * grain.g + 0.30 * (grit - 0.5)), max(bank, 0.30 * scour * smoothstep(0.42, 0.62, fleck)));
      // (it lies back from the wall, so the sky and a high sun are on it)
      normal = normalize(mix(normal, normalize(nonPerturbedNormal + 1.15 * (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.85 * bank));
      roughnessFactor = mix(roughnessFactor, 0.95, max(bank, 0.6 * scour));
      metalnessFactor *= 1.0 - bank;
    }
`;

// One tap for broad stains, a second for streaks. Only within reach do we resolve the grit.
const DETAIL = /* glsl */ `
  vec3 worldN = nonPerturbedNormal * mat3(viewMatrix);
  float ledge = smoothstep(0.33, 0.86, worldN.y);
  float rangeM = length(vViewPosition);
  float nearK = 1.0 - smoothstep(1.2, 8.0, rangeM);
  vec2 plane = abs(worldN.y) > 0.68 ? vWearP.xz :
               vec2(abs(worldN.x) > abs(worldN.z) ? vWearP.z : vWearP.x, vWearP.y);
  vec4 stain = texture2D(tWearNoise, plane * vec2(0.054, 0.041) + vWearP.zx * 0.006);
  vec2 lineUV = runUV * vec2(0.48, 0.032) + stain.rg * vec2(0.018, 0.041);
  vec2 lx = dFdx(lineUV), ly = dFdy(lineUV);
  vec2 grainUV = plane * 2.75;
  vec2 gx = dFdx(grainUV), gy = dFdy(grainUV);
  vec3 lines = vec3(0.5);
  if (rangeM < 42.0) {
    lines = mix(textureGrad(tWearNoise, lineUV, lx, ly).rgb, lines, smoothstep(21.0, 42.0, rangeM));
  }
  float grit = 0.0;
  if (rangeM < 4.0) {
    vec3 fine = (textureGrad(tWearNoise, grainUV, gx, gy).rgb - 0.5) * (1.0 - smoothstep(1.3, 4.0, rangeM));
    grit = fine.b;
    #ifdef USE_NORMALMAP_TANGENTSPACE
      normal = normalize(normal + (tbn[0] * fine.r + tbn[1] * fine.g) * 0.23 * relief);
    #endif
  }
  normal = normalize(mix(nonPerturbedNormal, normal, 1.0 + nearK * relief * 0.56));
  vec3 c = diffuseColor.rgb;
  float pit = 0.0;
  #ifdef USE_ROUGHNESSMAP
    pit = saturate((aoLevel - texelRoughness.r) * 3.7);
  #endif
  float fleck = 0.52 * stain.b + 0.29 * lines.g + 0.19 * stain.g + grit * 0.35;
  float run = smoothstep(0.51, 0.78, lines.b + 0.22 * (lines.r - 0.5));
  float wet = vWearLand.a;
  float dry = 1.0 - smoothstep(0.15, 0.58, wet);
  float snow = vWearSnow;
  vec3 earth = mix(vWearLand.rgb, vec3(0.55, 0.60, 0.64), snow);
  c *= (1.0 + grit * 0.28 + (stain.a - 0.5) * 0.23) * (1.0 - pit * (0.10 + 0.27 * nearK) * relief);
`;

const WALL = /* glsl */ `
{
  float porous = uWearKind.x, painted = uWearKind.y, iron = uWearKind.z, relief = uWearKind.w;
  bool bared = uWearFinish.x < -1.5;
  float wood = max(uWearFinish.x, 0.0), peel = bared ? 0.0 : max(-uWearFinish.x, 0.0), roof = uWearFinish.y, floorMat = uWearFinish.z, aoLevel = uWearFinish.w;
  bool house = vHouse.x > 0.0;
  bool outer = house && vHouse.y > 0.5;
  bool inner = house && vHouse.w > 0.5;
  bool inside = inner || (house && !outer && vHouse.z > 0.5);
  float seed = house ? vHouse.x : vWearOne;
  float age = 0.24 + 0.76 * fract(seed * 7.37 + 0.13);
  vec2 runUV = vec2(abs((nonPerturbedNormal * mat3(viewMatrix)).x) > abs((nonPerturbedNormal * mat3(viewMatrix)).z)
                    ? vWearP.z : vWearP.x, vWearP.y);
  #ifdef USE_MAP
    if (roof > 0.5) runUV = vMapUv * 2.0 + seed * 31.0;
  #endif
  ${DETAIL}
  c *= (0.84 + 0.32 * wearBoard) * (1.0 - 0.7 * wearButt);
  ${BARED}
  if (peel > 0.0) {
    // (one picture of red oil paint is every colour of it, and its colour lay on the bare plaster too: that is known by
    // its grey, and left grey. And on half of the wall the paint has held, its cracks closed)
    vec3 asShot = c / max(diffuse, vec3(0.01));
    float bare = 1.0 - smoothstep(1.35, 1.75, asShot.r / max(asShot.g, 0.002));
    float held = 1.0 - smoothstep(0.44, 0.56, 0.7 * stain.g + 0.3 * stain.b);
    c = mix(c, mix(asShot * vec3(0.80, 0.77, 0.71), vec3(0.34, 0.155, 0.118) * diffuse, held), bare);
    normal = normalize(mix(normal, nonPerturbedNormal, 0.85 * bare * held));
  }
  vec2 span = wearSpan();
  vec2 margin = min(vWearBox, 1.0 - vWearBox) * span;
  float corner = 0.0;
  if ((outer || inner) && vWear.w > 0.1)
    corner = 1.0 - smoothstep(0.025, 0.27, vWear.w - abs(vWear.z) + (fleck - 0.5) * 0.23);
  float old = age * (0.60 + 0.67 * stain.r);
  float chalk = saturate(old * (0.12 + 0.22 * painted) + (inside ? 0.0 : dry * 0.13));
  c *= mix(vec3(0.81, 0.86, 0.91), vec3(1.21, 1.13, 1.035), seed);
  c = mix(c, vec3(wearGrey(c) * 1.12 + 0.027), chalk);
  if (wood > 0.0) {
    // Lift the dark boards by their own grain, most on the small, tinted window frames.
    float grey = wearGrey(c);
    // (warm: the sky's own blue lies on it in the shade, and a neutral grey read as slate. Under a roof it stays brown.)
    vec3 silver = vec3(1.20, 1.0, 0.78) * (sqrt(max(grey, 0.0)) * 0.80 + 0.012);
    vec3 kept = vec3(1.24, 1.0, 0.73) * (sqrt(max(grey, 0.0)) * 0.42 + 0.004);
    c = mix(c, inside ? kept : silver, wood * (0.60 + 0.21 * stain.g));
  }

  if (inside) {
    if (inner) {
      float h = vWear.y;
      float grime = 1.0 - smoothstep(0.015, 0.55, h + (fleck - 0.5) * 0.51 - pit * 0.11);
      float touch = 1.0 - smoothstep(0.06, 0.34, abs(h - 1.01 + (stain.g - 0.5) * 0.17));
      float jamb = 1.0 - smoothstep(0.03, 0.35, margin.x);
      float scuff = touch * smoothstep(0.38, 0.67, fleck + 0.12 * jamb) * (0.27 + 0.73 * jamb);
      float smoke = 1.0 - smoothstep(0.0, 0.53, vWear.x + (stain.r - 0.5) * 0.22);
      c *= 1.0 - vec3(0.34, 0.40, 0.45) * saturate((grime + corner * 0.73 + scuff) * (0.66 + old * 0.63));
      c *= 1.0 - vec3(0.09, 0.16, 0.29) * smoke * (0.5 + old);
      roughnessFactor = mix(roughnessFactor, 0.56, scuff * 0.67);
    } else if (floorMat > 0.0 && ledge > 0.5) {
      float border = min(margin.x, margin.y) + 0.25 * (fleck - 0.5);
      float traffic = smoothstep(0.13, 0.94, border) * (0.56 + 0.42 * stain.r);
      c *= mix(vec3(0.58, 0.54, 0.49), vec3(1.0), smoothstep(0.06, 0.58, border));
      c = mix(c, c * 1.12 + 0.012, traffic * (1.0 - pit));
      // (a bare floor of concrete is grey with what was carried in: earth trodden to dust, thick along the walls, thin where people walk)
      if (floorMat > 1.5) {
        // (its shade has the whole sky's blue in it: the earth is warm enough to be seen through that)
        c = mix(c, vec3(0.205, 0.146, 0.088) * (0.58 + 0.84 * fleck), 0.16 + 0.42 * stain.b * (1.0 - 0.5 * traffic));
        // (and oil: old, soaked in, a dull shine on it)
        float oil = smoothstep(0.60, 0.76, stain.r + 0.42 * (fleck - 0.5));
        c *= 1.0 - vec3(0.52, 0.54, 0.54) * oil;
        roughnessFactor = mix(roughnessFactor, 0.36, 0.7 * oil);
      }
      roughnessFactor = mix(roughnessFactor, 0.48, traffic * 0.61);
    } else {
      float over = max(0.0, -worldN.y);
      c *= mix(vec3(1.0), vec3(0.96, 0.90, 0.78), over * old);
      if (over > 0.7 && porous > 0.9) {
        // Old limewash: a fine crack here and there, a little of it let go; and in one room of five or so what came
        // through the roof, a round stain or two no wider than an arm, a darker line where it stopped. (Every ceiling
        // had long brown lakes from wall to wall: they were the first thing seen in every house. 2026-12-27.)
        vec2 atM = plane + seed * vec2(37.0, 91.0), hx = gx / 2.75, hy = gy / 2.75;
        vec3 wide = textureGrad(tWearNoise, atM * 0.17, hx * 0.17, hy * 0.17).rgb, small = textureGrad(tWearNoise, atM * 0.9 + 0.3, hx * 0.9, hy * 0.9).rgb;
        float line = abs(wide.b + 0.16 * (small.g - 0.5) - 0.5), thin = 0.0035 + 0.9 * fwidth(wide.b);
        float crack = (1.0 - smoothstep(0.4 * thin, thin, line)) * smoothstep(0.50, 0.60, wide.r) * (0.0035 / thin);
        c *= 1.0 - 0.46 * crack;
        float flake = smoothstep(0.685, 0.70, small.r + 0.10 * (fleck - 0.5)) * smoothstep(0.42, 0.58, wide.g);
        c = mix(c, c * vec3(0.72, 0.69, 0.64), 0.5 * flake);
        c *= 0.95 + 0.10 * wide.g;
        vec2 cell = atM / 4.3, no = floor(cell);
        float lot = wearDie(no.x + 3.0, no.y + 11.0);
        if (lot < 0.21) {
          vec2 heart = 0.26 + 0.48 * vec2(wearDie(no.x, no.y + 5.0), wearDie(no.y, no.x + 9.0));
          float far = length(cell - no - heart) * 4.3 / (0.24 + 1.7 * lot) + 0.55 * (small.b - 0.5) + 0.30 * (wide.r - 0.5);
          float pool = 1.0 - smoothstep(0.93, 1.0, far), tide = pool * smoothstep(0.72, 0.94, far), again = smoothstep(0.50, 0.58, far) * (1.0 - smoothstep(0.58, 0.63, far));
          c *= 1.0 - vec3(0.07, 0.13, 0.22) * pool * (0.6 + 0.4 * age) - vec3(0.09, 0.13, 0.16) * max(tide, 0.6 * again);
        }
      }
      c = mix(c, vec3(0.24, 0.20, 0.15), ledge * (0.06 + 0.11 * fleck));
    }
  } else {
    float tide = 0.16 + (0.22 + 0.52 * wet) * (0.37 + old) + 0.42 * (stain.a - 0.5);
    // (its edge by the broad stains and the grain, never by the thin streaks: with those in it the line of salt along
    // it was drawn like a heartbeat's)
    float soak = 0.62 * stain.b + 0.38 * stain.g - 0.5;
    float height = vWearUp - tide - soak * 0.72 - 0.20 * pit - grit * 0.12;
    float foot = 1.0 - smoothstep(-0.21, 0.11, height);
    float splash = 1.0 - smoothstep(0.015, 0.32 + 0.21 * stain.g, vWearUp - (fleck - 0.5) * 0.34);
    float rain = 0.0, sill = 0.0;
    if (outer) {
      float down = max(0.0, vWear.y);
      if (vWear.y >= 0.0) {
        float trail = 1.0 - smoothstep(0.01, 0.14, down * 0.07 + abs(margin.x - 0.063 + (stain.b - 0.5) * 0.065));
        sill = (0.22 + 0.75 * run) * (1.0 - smoothstep(0.0, 0.46, down))
             + trail * (1.0 - smoothstep(0.15, 1.41, down)) * (0.62 + 0.56 * lines.r);
      }
      float eave = 1.0 - smoothstep(0.01, 0.55 + 1.25 * run, vWear.x);
      rain = saturate(sill + eave * (0.23 + 0.77 * run)) * (0.21 + 0.79 * wet) * (0.53 + old);
    }
    float damage = max(max(corner, foot * 0.81), min(1.0, sill));
    float chip = smoothstep(0.78, 0.91, damage * 0.39 + fleck * 0.69 + pit * 0.45 + old * 0.17);
    chip *= painted * saturate(damage * 1.6 + pit * 0.4);
    vec3 raw = mix(vec3(0.24, 0.185, 0.13), vec3(0.18, 0.132, 0.082), wood);
    c = mix(c, raw * (0.63 + 0.69 * stain.b + 0.51 * wearGrey(c)), chip * 0.85);
    c *= 1.0 - vec3(0.38, 0.41, 0.45) * saturate(rain + 0.58 * foot * wet * porous);
    float salt = smoothstep(-0.05, 0.05, height) * (1.0 - smoothstep(0.05, 0.34, height)) * wet * porous * (1.0 - wood);
    c = mix(c, vec3(0.50, 0.475, 0.41), salt * smoothstep(0.46, 0.80, fleck + 0.3 * (stain.r - 0.5) + 0.25 * pit) * 0.42);
    float growth = wet * porous * smoothstep(0.44, 0.74, fleck + 0.23 * pit + 0.12 * run);
    float moss = growth * saturate(foot + rain * 0.71 + roof * (0.34 + old) * ledge);
    c = mix(c, vec3(0.047, 0.057, 0.024) * (0.71 + stain.g), 0.73 * moss);
    if (iron > 0.0) {
      float oxide = smoothstep(0.62, 0.84, fleck + run * 0.19 + pit * 0.21 + old * 0.12);
      float rust = iron * mix(oxide, 1.0, step(0.99, iron));
      vec3 scale = vec3(0.152, 0.062, 0.031) * (0.49 + 0.87 * stain.g + 0.29 * run);
      c = mix(c, scale * 0.71 + c * vec3(0.94, 0.78, 0.62), rust);
      metalnessFactor *= (1.0 - rust) * (1.0 - 0.88 * painted);
      roughnessFactor = mix(roughnessFactor, 0.86, rust);
      // (and all of it by the ground, where it stands wet: a pipe's foot goes first)
      float low = step(0.2, iron) * (1.0 - smoothstep(0.05, 2.1, vWearUp + 0.9 * (stain.b - 0.5))) * smoothstep(0.42, 0.74, fleck + 0.25 * lines.r + 0.55 * (grit - 0.5));
      c = mix(c, mix(scale, vec3(wearGrey(scale)), 0.35) * 0.8 + c * 0.25, 0.75 * low * (1.0 - rust));
      metalnessFactor *= 1.0 - low;
      roughnessFactor = mix(roughnessFactor, 0.9, low);
    }
    if (roof > 0.0) {
      // (years of sun: old clay is a dull red-brown, never the orange it was fired; and grey rings of lichen on it)
      c = mix(c, wearGrey(c) * vec3(1.06, 1.0, 0.91), 0.36);
      float lichen = smoothstep(0.61, 0.78, fleck + 0.16 * pit + 0.09 * old + 0.17 * (stain.r - 0.5));
      c = mix(c, vec3(0.285, 0.28, 0.215), (0.35 + 0.65 * wet) * (1.0 - 0.7 * iron) * lichen * ledge * 0.46);
      c *= 1.0 + dry * 0.21;
    }
    float dust = (0.10 + 0.36 * dry * (roof > 0.0 && roof < 0.9 ? 0.3 : 1.0)) * ledge * (0.49 + fleck + pit * 0.54);
    dust += splash * (0.37 + 0.26 * dry) + dry * foot * 0.22;
    dust = min(dust, 0.83);
    c = mix(c, earth * (0.76 + 0.49 * stain.b + grit * 0.45), dust);
    c *= 1.0 + dry * foot * porous * 0.16;
    roughnessFactor = mix(roughnessFactor, 0.92, dust);
    metalnessFactor *= 1.0 - dust;
    ${SAND}
    float frost = snow * saturate(ledge * (0.81 + 0.35 * fleck) + splash * 0.43);
    c = mix(c, wearSnowColour, frost);
    roughnessFactor = mix(roughnessFactor, 0.65, frost);
    metalnessFactor *= 1.0 - frost;
    normal = normalize(mix(normal, nonPerturbedNormal, 0.49 * frost));
  }
  diffuseColor.rgb = c;
}`;

const PROP = /* glsl */ `
{
  float iron = uWearKind.x, chalk = uWearKind.y, drum = uWearKind.z, indoor = uWearKind.w;
  float relief = 0.48 + 0.49 * chalk, aoLevel = 0.86;
  // A continuous projection around a cylinder keeps the run below its own patch of rust.
  vec2 runUV = vec2(dot(vWearP.xz, vec2(0.81, 0.59)), vWearP.y);
  ${DETAIL}
  float age = 0.26 + 0.74 * vWearOne;
  float grey = wearGrey(c);
  float fade = chalk * age * (0.47 + 0.38 * stain.r + 0.17 * ledge);
  c = mix(c, vec3(grey * 0.93 + 0.055), fade);
  c *= 0.89 + 0.18 * vWearOne;
  if (indoor > 0.5) {
    // (old white gloss is yellow and grubby, darkest where hands have been: clean, a chair glowed in a dark room)
    float vivid = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = mix(c, grey * vec3(1.02, 1.0, 0.95), 0.58 * smoothstep(0.10, 0.34, vivid));
    float white = smoothstep(0.20, 0.55, grey);
    c *= mix(vec3(1.0), vec3(0.50, 0.435, 0.325), white);
    c = mix(c, vec3(0.115, 0.082, 0.052), 0.85 * white * smoothstep(0.62, 0.67, fleck + 0.20 * pit));
    c *= 1.0 - vec3(0.30, 0.35, 0.41) * smoothstep(0.47, 0.68, fleck + 0.12 * pit);
    float film = ledge * (0.045 + age * 0.12 + 0.07 * stain.b) + pit * 0.14;
    c = mix(c, vec3(0.28, 0.235, 0.18), film);
    roughnessFactor = mix(roughnessFactor, 0.88, film);
    metalnessFactor *= 1.0 - film;
  } else {
    float grime = 1.0 - smoothstep(0.015, 0.21 + 0.15 * stain.r, vWearUp + 0.23 * (fleck - 0.5));
    if (iron > 0.0) {
      float seam = 0.0, bleed = 0.0;
      if (drum > 0.0) {
        // groundParts puts the base at zero. These are the rolled rings on the two source meshes.
        vec3 ribs = drum < 1.5 ? vec3(0.273, 0.603, 0.872) : vec3(0.323, 0.622, 0.915);
        vec3 below = ribs - vWearLocalY;
        float band = min(min(abs(below.x), abs(below.y)), min(abs(below.z), abs(vWearLocalY - 0.012)));
        float fall = min(below.x < 0.0 ? 1.0 : below.x, below.y < 0.0 ? below.z : below.y);
        seam = 1.0 - smoothstep(0.008, 0.056, band + (fleck - 0.5) * 0.057);
        bleed = run * (1.0 - smoothstep(0.015, 0.26, fall)) * (1.0 - ledge);
      }
      float rust = smoothstep(0.70, 0.89, fleck + 0.23 * pit + 0.24 * grime + 0.32 * seam
                            + 0.29 * bleed + 0.17 * age + 0.08 * run);
      rust *= iron * (0.39 + 0.61 * age);
      vec3 oxide = mix(vec3(0.058, 0.021, 0.009), vec3(0.28, 0.079, 0.021), stain.g);
      c = mix(c, oxide * (0.73 + 0.54 * lines.g + 0.52 * grit), rust);
      metalnessFactor *= (1.0 - rust) * (1.0 - chalk * 0.66);
      roughnessFactor = mix(roughnessFactor, 0.85, max(fade, rust));
    }
    float dirt = min(0.80, grime * (0.54 + pit * 0.18) + ledge * (0.09 + 0.27 * dry + 0.13 * age) * (0.54 + fleck));
    c = mix(c, earth * (0.73 + 0.46 * stain.g + 0.32 * grit), dirt);
    c *= 1.0 - wet * grime * 0.31;
    float frost = snow * saturate(ledge * (0.68 + 0.49 * fleck) + 0.34 * grime);
    c = mix(c, wearSnowColour, frost);
    metalnessFactor *= (1.0 - dirt) * (1.0 - frost);
    roughnessFactor = mix(mix(roughnessFactor, 0.88, dirt), 0.65, frost);
  }
  diffuseColor.rgb = c;
}`;

const GLASS = /* glsl */ `
{
  vec2 span = wearSpan();
  vec2 margin = min(vWearBox, 1.0 - vWearBox) * span;
  float foot = vWearBox.y * span.y;
  vec3 n = nonPerturbedNormal * mat3(viewMatrix);
  vec2 p = vec2(abs(n.x) > abs(n.z) ? vWearP.z : vWearP.x, vWearP.y);
  vec3 dirt = texture2D(tWearNoise, p * vec2(0.39, 0.073)).rgb;
  float rim = 1.0 - smoothstep(0.008, 0.076, min(margin.x, margin.y) + 0.041 * (dirt.b - 0.5));
  float film = saturate(0.62 * rim + (1.0 - smoothstep(0.0, 0.23, foot)) * dirt.g + 0.09 * dirt.r);
  // (a sash hung as a part says nothing of itself: it is a window's too)
  float outside = vHouse.z < 0.5 ? 1.0 : 0.0;
  float farDay = outside * smoothstep(15.0, 32.0, length(vViewPosition)) * saturate(uDaylight);
  vec3 viewDirW = normalize(cameraPosition - vWearP);
  float grazing = 1.0 - saturate(dot(n, viewDirW));
  float fresnel = grazing * grazing * (0.32 + 0.68 * grazing);
  // Three already reflects the current sky. Tint the low reflection with the soil below the pane.
  float sky = smoothstep(-0.19, 0.17, reflect(-viewDirW, n).y);
  // (straight on, a pane by day is the dark of the room behind it, and only aslant the sky: it was a flat grey sheet)
  vec3 tint = mix(vWearLand.rgb * 0.11, vec3(0.026, 0.032, 0.036), sky);
  tint = mix(tint, mix(vWearLand.rgb * 0.5, vec3(0.15, 0.20, 0.25), sky), fresnel);
  diffuseColor.rgb = mix(diffuseColor.rgb, tint, farDay * 0.88);
  diffuseColor.rgb = mix(diffuseColor.rgb, vWearLand.rgb, film * (0.09 + 0.17 * farDay));
  roughnessFactor = mix(roughnessFactor, 0.62, 0.71 * film);
  float clearPane = mix(0.33, 0.64 + 0.25 * fresnel + 0.11 * film, outside);
  diffuseColor.a = mix(diffuseColor.a * min(clearPane, 1.0), 0.54 + 0.30 * fresnel + 0.11 * film, farDay);
}`;

function weather(family: 'wall' | 'prop' | 'glass', kind?: Vector4, finish?: Vector4, rows = new Vector4()): Wear {
  const prop = family === 'prop', glass = family === 'glass';
  return {
    key: glass ? 'worn-glass' : prop ? 'worn-prop' : 'worn',
    patch(shader) {
      Object.assign(shader.uniforms, wearUniforms, { tWearNoise: { value: macroTexture() } });
      if (kind) shader.uniforms.uWearKind = { value: kind };
      if (finish) Object.assign(shader.uniforms, { uWearFinish: { value: finish }, uWearRows: { value: rows } });
      // Snow changes over much larger distances than a wall. Keep its patch loop off the fragment stage.
      if (!glass) Object.assign(shader.uniforms, snowUniforms);
      const vertexPars = (prop ? 'varying float vWearLocalY;' : 'varying vec2 vWearBox;')
        + (glass ? '' : `\nvarying float vWearSnow;\n${SNOW_LIES}`);
      const atVertex = (prop ? 'vWearLocalY = position.y;' : BOX_VERTEX) + (finish ? COURSE : '')
        + (glass ? '' : '\nvWearSnow = snowLies(vWearP);');
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${WEAR_VERTEX_PARS}\n${vertexPars}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WEAR_VERTEX}\n${atVertex}`);
      const pars = PLACE + (prop ? '\nvarying float vWearLocalY;' : BOX + '\nvarying vec4 vHouse;')
        + (glass ? '' : SOLID + `\nconst vec3 wearSnowColour = ${SNOW_PAINT};`)
        + (finish ? '\nvarying vec4 vWear;\nuniform vec4 uWearFinish;' + ROWS_PARS : '');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${pars}\n`)
        .replace('#include <map_fragment>', finish ? ROWS : '#include <map_fragment>')
        .replace('#include <normal_fragment_maps>', `${finish ? ROWS_LATER : ''}#include <normal_fragment_maps>\n${glass ? GLASS : prop ? PROP : WALL}`);
    },
  };
}

// Kind is porosity, paint loss, oxidation and relief. Finish is silvering, roof, floor and sound AO.
export function weatherWall(key: MatKey, surface: Surface): Wear {
  const wood = surface === 'wood', metal = surface === 'metal', plaster = surface === 'plaster';
  const roof = key.startsWith('roof_') || key === 'bitumen';
  const floor = key.startsWith('floor_');
  const painted = plaster || /^(boards_|frame_|planks_(green|blue|brown)|brick_white|plinth|steel|roof_(green_paint|iron_(red|green)))/.test(key);
  const block = key.includes('brick') || key === 'slab';
  const porosity = metal ? 0.26 : wood ? 0.70 : 0.96;
  const oxide = key === 'roof_iron' ? 1 : metal ? (roof ? 0.72 : 0.39) : 0;
  const silver = key === 'brick_bared' ? -2 : key.startsWith('paint_') ? -1 : key === 'trim' ? 1 : key === 'planks' ? 0.57 : wood && !floor ? 0.24 : 0;
  const ao = key === 'roof_slate' ? 0.64 : key === 'roof_iron' ? 0.79 : key === 'brick_red' || key === 'brick_bared' ? 0.85 : 0.93;
  return weather('wall', new Vector4(porosity, painted ? 1 : block ? 0.37 : 0.14, oxide, block || wood ? 1 : metal ? 0.46 : 0.84),
    // (a roof the wind sweeps, 0.6: the mining town's, on its rim)
    new Vector4(silver, /^roof_(tar|tin|sage|shifer)$/.test(key) ? 0.6 : +roof, key === 'floor_concrete' || key === 'floor_garage' ? 2 : +floor, ao), rowsOf(key));
}
// (measured on the pictures: the dark lines between the boards, the light ones between the courses)
const rowsOf = (key: MatKey) =>
  key.startsWith('planks_') ? new Vector4(13, 0.508) : key === 'planks' ? new Vector4(9, 0.46, 1) : key === 'boards_blue' ? new Vector4(6, 0.66)
  : key === 'brick_red' || key === 'brick_bared' ? new Vector4(14, 0.1, 0, 1) : undefined;

// (`trodden`: boards walked on, which keep no more dust than my roofs of felt do)
export function weatherShell(name: string): Wear {
  const roof = /roof|tile|slate/i.test(name), wood = /wood|plank|timber|door/i.test(name);
  const steel = /metal|iron|steel|tin_/i.test(name);
  return weather('wall', new Vector4(steel ? 0.27 : 0.84, 0.5, steel ? 0.64 : 0, 0.72),
    new Vector4(wood ? 0.38 : 0, /trodden/i.test(name) ? 0.6 : +roof, 0, 0.9));
}

// Props use oxidation, chalking, drum profile and shelter.
export function weatherProp(kind: string): Wear {
  const indoors = /table|chair|shel[fv]|cabinet|desk|bed_|stool|sofa|nightstand|bench|candlestick|heater|television|stove|bunker|hospital|cooler|curtain|ventilator|computer|locker|trolley|rack|lab_|med_|mop_|generator|propane|card_reader|breaker_box|valve_stand/i.test(kind);
  const drum = /^barrel_01$/i.test(kind) ? 1 : /^barrel_03$/i.test(kind) ? 2 : 0;
  const vehicle = /(?:^|_)car(?:_|$)|uaz|vehicle|truck/i.test(kind);
  const steel = vehicle || /container|metal|utility|lamp|case|steel|cart/i.test(kind);
  const chalk = drum ? 1 : vehicle || /container|painted|fence/i.test(kind) ? 0.72 : /tyre|tire|trashbag/i.test(kind) ? 0.12 : 0.35;
  return weather('prop', new Vector4(drum ? 1 : steel ? 0.68 : 0, chalk, drum, +indoors));
}

export const weatherGlass = (): Wear => weather('glass');
