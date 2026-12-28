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

/** how many times the picture of its tops is halved: a point of the least is 768 m */
const TOPS = 7;
/**
 * THE HIGHEST THE LAND STANDS, about each point of it, at eight sizes: what a line of sight goes by. It used to feel its way
 * by how high over the ground it was, ran out of steps along a ridge or stepped through a peak, and every crest was
 * combed into dashes (2026-12-28). A point here is the highest of its own square and of the eight round it: a line that is
 * over that may go the whole width of a square and has missed nothing.
 */
export function farTops(high: Float32Array): Uint16Array<ArrayBuffer>[] {
  const round = (a: Float32Array, W: number, H: number) => {
    const b = new Float32Array(a.length), c = new Float32Array(a.length);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = j * W + i; b[o] = Math.max(a[o], a[i ? o - 1 : o], a[i < W - 1 ? o + 1 : o]); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = j * W + i; c[o] = Math.max(b[o], b[j ? o - W : o], b[j < H - 1 ? o + W : o]); }
    return c;
  };
  const out: Uint16Array<ArrayBuffer>[] = [];
  let W = FAR_W, H = FAR_H, at = round(high, W, H);
  for (let l = 0; l <= TOPS; l++) {
    const wide = round(at, W, H), half = new Uint16Array(wide.length);
    for (let o = 0; o < half.length; o++) half[o] = DataUtils.toHalfFloat(wide[o] + 0.3);
    out.push(half);
    const w = W >> 1, h = H >> 1, less = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = 2 * j * W + 2 * i; less[j * w + i] = Math.max(at[o], at[o + 1], at[o + W], at[o + W + 1]); }
    at = less; W = w; H = h;
  }
  return out;
}

/** the picture: red, green and blue as light falls on it (red under nothing: water), and how high it stands, as half floats */
export function farLand(f: FarFrom): { land: Uint16Array<ArrayBuffer>; tops: Uint16Array<ArrayBuffer>[] } {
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
    // (no wood climbs past where the map's own thins and stops: SNOW)
    if (own && h > SNOW.thin - 30) { const up = Math.max(0, 1 - (h - SNOW.thin + 30) / (SNOW.bare - SNOW.thin + 30)); wood[o] *= up; tall[o] *= up; }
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
  return { land: out, tops: farTops(high) };
}

/** What the sky is told of it, and how it finds the land along a line of sight (`landSeen`), lit and with the air laid over it. */
export const FAR_GLSL = /* glsl */ `
uniform sampler2D tLand;
uniform sampler2D tTops;
// (every kind of ground's photograph: the crags' is at ROCK_AT, which sky.ts says)
uniform highp sampler2DArray tRock;
#define LAND_SNOW ${SNOW.from}.0
// (the land's north-west corner, and one over its size; the highest of it, 0 while there is none)
uniform vec4 uLandBox;
uniform float uLandTop;
uniform vec3 uLandSun;
uniform vec3 uLandSky;
varying float vReach;
// (the west is sea for good; past the other edges it is turned over again)
vec4 farAt(vec2 p) { vec2 uv = (p - uLandBox.xy) * uLandBox.zw; uv.x = max(uv.x, 0.001); return textureLod(tLand, uv, 0.0); }
float topAt(vec2 p, float size) { vec2 uv = (p - uLandBox.xy) * uLandBox.zw; uv.x = max(uv.x, 0.001); return textureLod(tTops, uv, size).r; }
vec4 rockAt(vec3 p, float side, float size, float wide) {
  float less = max(log2(float(textureSize(tRock, 0).x) / size * wide), 0.0);
  return mix(textureLod(tRock, vec3(p.xy / size, ROCK_AT), less), textureLod(tRock, vec3(p.zy / size + 0.37, ROCK_AT), less), side);
}
// How much of the point looked at is land (its edge against the sky is a part of one), and its colour. px: a point's width, as an angle.
float landSeen(vec3 d, float px, out vec3 c) {
  c = vec3(0.0);
  vec3 o = cameraPosition;
  float t = vReach, level = max(length(d.xz), 1e-3), size = 3.0, near = 1.0, tNear = t;
  if (d.y > 0.0 && o.y + d.y * t > uLandTop) return 0.0;
  // (an eye under the ground sees none of it; fourteen metres, for the woods are in the heights)
  if (o.y < farAt(o.xz).a - 14.0) return 0.0;
  // (where what is drawn ends the land goes straight on)
  bool met = o.y + d.y * t < farAt(o.xz + d.xz * t).a;
  if (!met) for (int i = 0; i < 170; i++) {
    float y = o.y + d.y * t;
    if (t > 7000.0 || (d.y > 0.0 && y > uLandTop + 2.0)) break;
    float on = ${FAR_LAND.step}.0 * exp2(size) / level;
    if (min(y, y + d.y * on) > topAt(o.xz + d.xz * t, size)) { t += on; size = min(size + 1.0, ${TOPS}.0); continue; }
    if (size > 0.0) { size -= 1.0; continue; }
    float go = max(5.0, t * 0.0025) / level, over = o.y + d.y * (t + go) - farAt(o.xz + d.xz * (t + go)).a;
    if (over < 0.0) {
      float a = t, b = t + go;
      for (int k = 0; k < 4; k++) { float m = 0.5 * (a + b); if (o.y + d.y * m < farAt(o.xz + d.xz * m).a) b = m; else a = m; }
      t = b;
      met = true;
      break;
    }
    t += go;
    if (over < near * t) { near = over / t; tNear = t; }
    if (over > 14.0) size = 1.0;
  }
  float cover = met ? 1.0 : 1.0 - smoothstep(0.0, 1.1 * px, near);
  if (cover <= 0.0) return 0.0;
  if (!met) t = tNear;
  vec3 p = o + d * t;
  vec4 at = farAt(p.xz);
  float e = 5.0 + t * 0.0015;
  vec3 N = normalize(vec3(farAt(p.xz - vec2(e, 0.0)).a - farAt(p.xz + vec2(e, 0.0)).a, 2.0 * e, farAt(p.xz - vec2(0.0, e)).a - farAt(p.xz + vec2(0.0, e)).a));
  // (the crags and gullies finer than the picture: the same heights again, a ninth the size, on what is steep and not wooded)
  vec2 q = p.xz * 0.11;
  float rough = smoothstep(0.12, 0.6, 1.0 - N.y), f0 = farAt(q).a, broken = (f0 - farAt(q + vec2(3.0, 5.0)).a) * 0.1;
  N = normalize(N + rough * 0.16 * vec3(farAt(q - vec2(4.0, 0.0)).a - f0, 0.0, farAt(q - vec2(0.0, 4.0)).a - f0));
  at.rgb *= 1.0 + clamp(broken, -0.3, 0.3) * (0.35 + rough);
  // (and a cliff's own face, that a picture from above has none of: the photograph of the ground's own crags stood up against
  // it, ninety metres of it and thirty, by which way it faces. Snow lies on what of it stands out and turns up)
  float cliff = smoothstep(0.1, 0.32, 1.0 - N.y) * (1.0 - smoothstep(3500.0, 6500.0, t)) * step(0.0, at.r);
  if (cliff > 0.0) {
    float side = smoothstep(0.4, 0.6, abs(N.x) / (abs(N.x) + abs(N.z) + 1e-4)), wide = t * px;
    vec4 mean = textureLod(tRock, vec3(0.5, 0.5, ROCK_AT), 20.0), a = rockAt(p, side, 90.0, wide), b = rockAt(p, side, 29.0, wide);
    float up = a.a - rockAt(p + vec3(0.0, 2.2, 0.0), side, 90.0, wide).a + 0.6 * (b.a - rockAt(p + vec3(0.0, 0.8, 0.0), side, 29.0, wide).a);
    // (its light and dark, not its colours: lichen a hand wide was a violet field on a mountain)
    const vec3 grey = vec3(0.25, 0.65, 0.1);
    float grain = dot(a.rgb, grey) / dot(mean.rgb, grey) * (0.45 + 0.55 * dot(b.rgb, grey) / dot(mean.rgb, grey));
    at.rgb *= mix(1.0, clamp(pow(grain, 1.5), 0.25, 2.2), cliff);
    N = normalize(N + vec3(0.0, cliff * clamp(up * 2.6, -0.7, 0.7), 0.0));
    float snowy = smoothstep(LAND_SNOW, LAND_SNOW + 60.0, p.y) * smoothstep(0.5, 0.66, N.y + 0.5 * (a.a - mean.a) + 0.3 * (b.a - mean.a));
    at.rgb = mix(at.rgb, vec3(0.74, 0.78, 0.84), snowy * cliff);
  }
  // (by day one colour; at dusk the air is paler than the sky behind it, and a far sea lay white under an orange one)
  vec3 air = mix(atmoFogColor(d), atmoSkyColor(d), smoothstep(600.0, 2600.0, t));
  if (at.r < 0.0) c = mix(vec3(0.016, 0.034, 0.04) * (uLandSun + uLandSky), air, 0.5);
  else c = at.rgb * (uLandSky * (0.55 + 0.45 * N.y) + uLandSun * max(dot(N, uSun), 0.0));
  float amt = atmoFogAmount(o, d, t);
  // (miles off the haze is one veil over all of it. By how low a thing lies, as nearer, it hid the sea and the foot of the
  // mesas beyond it and left their tops clear: they hung in the sky)
  amt = mix(amt, 1.0 - exp(-t * 0.00036 * (1.0 + 6.0 * uWeather.y)), 0.85 * smoothstep(1200.0, 3400.0, t));
  c = mix(c, air, clamp(amt + amt * (1.0 - amt) * vec3(-0.13, 0.0, 0.16), 0.0, 1.0));
  return cover;
}`;
