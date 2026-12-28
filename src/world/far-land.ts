// THE COUNTRY PAST THE DRAW DISTANCE (2026-12-28). What is drawn stops where the player's setting says (800 m, most of
// them) and there was only haze behind it: from the mountain, half the view was a grey sheet. The sky is drawn just inside
// that distance (sky.ts), so the sky paints it: every hill, wood, snowfield, roof, lake and the canyon, out to the
// horizon, found in ONE small picture of the whole map's heights and colours, a line of sight at a time. Nothing more is
// loaded, stood or drawn for it: it costs the sky's own pixels and a picture of six megabytes.
//
// The picture is reckoned here, off the page (far-land.worker.ts), once the ground is laid.
import { DataUtils } from 'three';
import { waterAt, type Waters } from '../sim/water';
import { BEYOND, landAt } from './beyond';
import { SEA_LEVEL, WORLD_NX, WORLD_X0, WORLD_X1, WORLD_Z0, WORLD_Z1, CELL, SNOW, heightAt } from './worldgen';

/** metres to a point of it, and the ground it covers: the map and the land beyond it (none in the west: that is sea) */
export const FAR_LAND = { step: 6, x0: WORLD_X0, z0: WORLD_Z0 - BEYOND.out, x1: WORLD_X1 + BEYOND.out, z1: WORLD_Z1 + BEYOND.out };
export const FAR_W = Math.round((FAR_LAND.x1 - FAR_LAND.x0) / FAR_LAND.step), FAR_H = Math.round((FAR_LAND.z1 - FAR_LAND.z0) / FAR_LAND.step);

/** what of the world it is made from: all of it plain numbers, for a worker to be handed */
export interface FarFrom {
  heights: Float32Array;
  /** the kind of ground there is most of at each point of the net, and each kind's mean colour (linear), three by three */
  top: Uint8Array;
  means: Float32Array;
  /** x, z and height of every tree; x and z of every house */
  trees: Float32Array;
  houses: Float32Array;
  water?: Waters;
}

/** the picture: red, green and blue as light falls on it (red under nothing: water), and how high it stands, as half floats */
export function farLand(f: FarFrom): Uint16Array<ArrayBuffer> {
  const { step, x0, z0 } = FAR_LAND, W = FAR_W, H = FAR_H, n = W * H;
  const high = new Float32Array(n), rgb = new Float32Array(n * 3), wood = new Float32Array(n), stood = new Float32Array(n), tall = new Float32Array(n), stone = new Float32Array(n);
  const put = (x: number, z: number, much: number, up: number, into: Float32Array) => {
    const fx = (x - x0) / step - 0.5, fz = (z - z0) / step - 0.5, ix = Math.floor(fx), iz = Math.floor(fz);
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const i = ix + a, j = iz + b;
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const k = Math.abs(1 - a - (fx - ix)) * Math.abs(1 - b - (fz - iz)) * much;
      into[j * W + i] += k;
      if (into === wood) stood[j * W + i] += up * k;
    }
  };
  // (the land beyond has the map's own trees turned over with it: beyond.ts)
  for (let t = 0; t < f.trees.length; t += 3) {
    const x = f.trees[t], z = f.trees[t + 1], up = f.trees[t + 2], much = Math.min(1.2, (0.12 * up * up) / (step * step) + 0.1);
    for (const px of [x, 2 * WORLD_X1 - x]) for (const pz of [z, 2 * WORLD_Z1 - z, 2 * WORLD_Z0 - z]) if (px < FAR_LAND.x1 && pz > z0 && pz < FAR_LAND.z1) put(px, pz, much, up * 0.8, wood);
  }
  for (let t = 0; t < f.houses.length; t += 2) for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) put(f.houses[t] + a, f.houses[t + 1] + b, 0.9, 5, stone);
  // (a wood stands as high as its trees where they close; a tree alone is a dark spot, and no hill of its own six metres wide)
  for (let o = 0; o < n; o++) {
    const shut = Math.min(1, Math.max(0, (wood[o] - 0.35) / 0.5));
    tall[o] = Math.max(Math.min(5, stone[o] * 6), wood[o] > 0 ? (stood[o] / wood[o]) * shut * shut * (3 - 2 * shut) : 0);
  }
  const ground = (x: number, z: number) => heightAt(f.heights, x, z);
  const fold = (v: number, lo: number, hi: number) => (v > hi ? 2 * hi - v : v < lo ? 2 * lo - v : v);
  const lay = new Float32Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) lay[j * W + i] = landAt(f.heights, x0 + (i + 0.5) * step, z0 + (j + 0.5) * step);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i + 0.5) * step, z = z0 + (j + 0.5) * step, o = j * W + i, mx = fold(x, WORLD_X0, WORLD_X1), mz = fold(z, WORLD_Z0, WORLD_Z1);
    const h = lay[o];
    const w = f.water && mx === x && mz === z ? waterAt(f.water, x, z, ground) : null;
    if (h < SEA_LEVEL || w) {
      high[o] = w ? w.surface : SEA_LEVEL;
      rgb[o * 3] = -1;
      continue;
    }
    // the ground: the kinds about the place, evened
    let r = 0, g = 0, b = 0;
    for (let a = 0; a < 9; a++) {
      const cx = Math.round((mx - WORLD_X0) / CELL) + (a % 3) - 1, cz = Math.round((mz - WORLD_Z0) / CELL) + ((a / 3) | 0) - 1;
      const k = f.top[Math.max(0, cz) * WORLD_NX + Math.min(WORLD_NX - 1, Math.max(0, cx))] * 3;
      if (!(k + 2 < f.means.length)) continue;
      r += f.means[k] / 9; g += f.means[k + 1] / 9; b += f.means[k + 2] / 9;
    }
    // (past the edge the land has crags of its own, that the map under its fold has not: no wood stands on those)
    const own = mx !== x || mz !== z, l = (a: number, b: number) => lay[Math.min(H - 1, Math.max(0, b)) * W + Math.min(W - 1, Math.max(0, a))];
    const steep = own ? Math.hypot(l(i + 1, j) - l(i - 1, j), l(i, j + 1) - l(i, j - 1)) / (2 * step) : Math.hypot(ground(mx + 3, mz) - ground(mx - 3, mz), ground(mx, mz + 3) - ground(mx, mz - 3)) / 6;
    if (own && steep > 1.1) (wood[o] *= Math.max(0, 1 - (steep - 1.1) / 0.3)), (tall[o] *= Math.max(0, 1 - (steep - 1.1) / 0.3));
    const lies = Math.min(1, Math.max(0, (h - SNOW.from) / (SNOW.full - SNOW.from))) * Math.min(1, Math.max(0, (SNOW.slope + 0.25 - steep) / 0.35));
    // (bare rock off the desert is grey, as the ground's own paint has it: its picture's mean is brown)
    const bare = Math.min(1, Math.max(0, (steep - 0.7) / 0.5)) * (r > 1.45 * g ? 0 : 1);
    r += (0.15 - r) * bare; g += (0.15 - g) * bare; b += (0.147 - b) * bare;
    const c = [r, g, b], cover = Math.min(1, wood[o]), built = Math.min(1, stone[o]);
    const leaf = [0.036, 0.052, 0.024], snow = [0.74, 0.78, 0.84], wall = ((i * 7 + j * 13) >> 2) % 3 ? [0.32, 0.29, 0.25] : [0.3, 0.17, 0.12];
    for (let q = 0; q < 3; q++) {
      c[q] += (snow[q] - c[q]) * lies;
      c[q] += (leaf[q] + 0.12 * lies - c[q]) * cover * 0.94;
      c[q] += (wall[q] - c[q]) * built;
      rgb[o * 3 + q] = c[q];
    }
    high[o] = h + tall[o];
  }
  // (a tussock or two in a swamp is not seen from here: a point with water nearly all round it, and hardly over it, is water)
  for (let pass = 0; pass < 2; pass++) for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const o = j * W + i;
    if (rgb[o * 3] < 0) continue;
    let wet = 0, level = 0;
    for (const a of [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1]) if (rgb[(o + a) * 3] < 0) { wet++; level = high[o + a]; }
    if (wet > 3 && high[o] - tall[o] < level + 1.2) { rgb[o * 3] = -1; high[o] = level; }
  }
  const out = new Uint16Array(n * 4), half = DataUtils.toHalfFloat;
  for (let o = 0; o < n; o++) for (let q = 0; q < 4; q++) out[o * 4 + q] = half(q < 3 ? rgb[o * 3 + q] : high[o]);
  return out;
}

/** What the sky is told of it, and how it finds the land along a line of sight (`landSeen`), lit and with the air laid over it. */
export const FAR_GLSL = /* glsl */ `
uniform sampler2D tLand;
// (the land's north-west corner, and one over its size; the highest of it, 0 while there is none)
uniform vec4 uLandBox;
uniform float uLandTop;
uniform vec3 uLandSun;
uniform vec3 uLandSky;
varying float vReach;
// (the west is sea for good; past the other edges it is turned over again)
vec4 farAt(vec2 p) { vec2 uv = (p - uLandBox.xy) * uLandBox.zw; uv.x = max(uv.x, 0.001); return textureLod(tLand, uv, 0.0); }
float landDice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float landRoll(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(landDice(i), landDice(i + vec2(1.0, 0.0)), f.x), mix(landDice(i + vec2(0.0, 1.0)), landDice(i + 1.0), f.x), f.y);
}
// (cracked rock: three sizes, sixteen metres to four, the finest gone where it would only shimmer)
float landRock(vec2 p, float fine) {
  return 0.5 + (landRoll(p / 16.0) - 0.5) * 0.7 + (landRoll(p / 7.3 + 11.0) - 0.5) * 0.6 + (landRoll(p / 3.4 + 23.0) - 0.5) * 0.5 * fine;
}
bool landSeen(vec3 d, out vec3 c) {
  c = vec3(0.0);
  vec3 o = cameraPosition;
  float t = vReach, was = t, over = 1.0, overWas = 1.0;
  if (d.y > 0.0 && o.y + d.y * t > uLandTop) return false;
  // (an eye under the ground sees none of it; fourteen metres, for the woods are in the heights)
  if (o.y < farAt(o.xz).a - 14.0) return false;
  for (int i = 0; i < 130; i++) {
    float y = o.y + d.y * t;
    over = y - farAt(o.xz + d.xz * t).a;
    if (over < 0.0) break;
    if (t > 7000.0 || (d.y > 0.0 && y > uLandTop)) return false;
    was = t;
    overWas = over;
    // (up among the crags the land is four times as steep as anywhere else: a longer step went through a peak ten metres thick,
    // and what the lines beside it met hung in the sky)
    t += clamp(over * (y > 130.0 ? 0.3 : 0.8), t * 0.004, t * 0.06);
  }
  if (over >= 0.0 && d.y > -0.002) return false;
  if (over < 0.0 && t > was) t = mix(was, t, overWas / max(overWas - over, 1e-3));
  vec3 p = o + d * t;
  vec4 at = farAt(p.xz);
  float e = 5.0 + t * 0.0015;
  vec3 N = normalize(vec3(farAt(p.xz - vec2(e, 0.0)).a - farAt(p.xz + vec2(e, 0.0)).a, 2.0 * e, farAt(p.xz - vec2(0.0, e)).a - farAt(p.xz + vec2(0.0, e)).a));
  // (the crags and gullies finer than the picture: the same heights again, a ninth the size, on what is steep and not wooded)
  vec2 q = p.xz * 0.11;
  float rough = smoothstep(0.12, 0.6, 1.0 - N.y), f0 = farAt(q).a, broken = (f0 - farAt(q + vec2(3.0, 5.0)).a) * 0.1;
  N = normalize(N + rough * 0.16 * vec3(farAt(q - vec2(4.0, 0.0)).a - f0, 0.0, farAt(q - vec2(0.0, 4.0)).a - f0));
  at.rgb *= 1.0 + clamp(broken, -0.3, 0.3) * (0.35 + rough);
  // (and a cliff's own face, that a picture from above has none of: ribs and ledges, by how far along it and how high up)
  float cliff = smoothstep(0.22, 0.5, 1.0 - N.y) * (1.0 - smoothstep(2500.0, 4500.0, t));
  if (cliff > 0.0) {
    float side = smoothstep(0.35, 0.65, abs(N.x) / (abs(N.x) + abs(N.z) + 1e-4)), fine = 1.0 - smoothstep(900.0, 2000.0, t);
    float ribs = mix(landRock(vec2(p.x, p.y * 0.3), fine), landRock(vec2(p.z, p.y * 0.3 + 70.0), fine), side);
    float ledges = mix(landRock(vec2(p.x * 0.16 + p.y * 0.05, p.y), fine), landRock(vec2(p.z * 0.16 - p.y * 0.05, p.y + 70.0), fine), side);
    at.rgb *= 1.0 + cliff * clamp((ribs - 0.5) * 1.5 + (ledges - 0.5) * 1.1, -0.6, 0.7);
    N = normalize(N + vec3(0.0, cliff * (ledges - 0.5) * 1.2, 0.0));
  }
  // (by day one colour; at dusk the air is paler than the sky behind it, and a far sea lay white under an orange one)
  vec3 air = mix(atmoFogColor(d), atmoSkyColor(d), smoothstep(600.0, 2600.0, t));
  if (at.r < 0.0) c = mix(vec3(0.016, 0.034, 0.04) * (uLandSun + uLandSky), air, 0.5);
  else c = at.rgb * (uLandSky * (0.55 + 0.45 * N.y) + uLandSun * max(dot(N, uSun), 0.0));
  float amt = atmoFogAmount(o, d, t);
  c = mix(c, air, clamp(amt + amt * (1.0 - amt) * vec3(-0.13, 0.0, 0.16), 0.0, 1.0));
  return true;
}`;
