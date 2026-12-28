// THE WOOD PILES (2026-12-27, the owner: "these wood pile models look bad and float above the ground", "all these wood
// piles look bad"). There was one model for every one of them, a blurred scan of a heap with the flap of ground it had
// lain on. Here each is laid a log at a time out of real pictures:
//   timber_stack    – a sawmill's: round pine logs, bark on, stacked between stakes
//   firewood_stack  – a house's: split birch, two rows back to back, held at each end by a crib of pieces laid crosswise
//   firewood        – what is carried: an armful of the same, tied
// The bark of the pine is Poly Haven's scan (`pine_bark`, CC0); the sawn ends, the split faces and the birch's bark are
// pictures made for ZONA in Higgsfield, squared up and weathered here. How the pieces lie is not drawn but dropped: the
// split ones by the game's own physics, the logs each into the lowest hollow, so nothing hangs and nothing is regular.
//
//   ASSETS_SRC=<...>/assets-src node scripts/wood-piles.mjs           the pictures and the models' sources; then
//   packs.mjs --force <ids>, tier-now.mjs, and
//   ASSETS_SRC=<...>/assets-src node scripts/wood-piles.mjs --far     their copies for far off, into the manifest; then lean.mjs, lean-ktx.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import RAPIER from '@dimforge/rapier3d-compat';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SRC = process.env.ASSETS_SRC ?? path.join(ROOT, 'assets-src'), FROM = path.join(SRC, 'incoming/higgsfield/wood'), BARK = path.join(SRC, 'incoming/polyhaven/wood'), OUT = path.join(ROOT, 'public', 'assets');
const FAR = process.argv.includes('--far');
let seed = 1;
const d = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const between = (a, b) => a + (b - a) * d(), mix = (a, b, t) => a + (b - a) * t, held = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- the pictures
const read = async (f) => { const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
const take = (p, x, y) => {
  x = held(x, 0, p.w - 1.001); y = held(y, 0, p.h - 1.001);
  const i = x | 0, j = y | 0, a = x - i, b = y - j, at = (I, J, c) => p.data[(J * p.w + I) * 3 + c];
  return [0, 1, 2].map((c) => mix(mix(at(i, j, c), at(i + 1, j, c), a), mix(at(i, j + 1, c), at(i + 1, j + 1, c), a), b));
};
/** a square of a picture, each side running into the one across from it (faded over a sixth of it): laid side by side it has no seam */
function wrapped(p, x0, y0, span, size, fade = 0.16) {
  const out = Buffer.alloc(size * size * 3), f = (t) => { const s = held(t / fade, 0, 1); return s * s * (3 - 2 * s); };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size, X = x0 + u * span, Y = y0 + v * span, a = f(u), b = f(v);
    const here = take(p, X, Y), side = a < 1 ? take(p, X + span, Y) : here, below = b < 1 ? take(p, X, Y + span) : here, corner = a < 1 && b < 1 ? take(p, X + span, Y + span) : a < 1 ? side : below;
    for (let c = 0; c < 3; c++) out[(j * size + i) * 3 + c] = Math.round(mix(mix(corner[c], below[c], a), mix(side[c], here[c], a), b));
  }
  return { data: out, w: size, h: size };
}
/** a season out of doors: its yellow gone by so much, and darker */
const weather = (c, grey, gain) => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return [1.05, 1.0, 0.92].map((k, n) => held(mix(c[n], l * k, grey) * gain, 0, 255)); };
/** the lie of a surface out of its picture: what is dark is low */
async function relief(p, strength, soft) {
  const lum = new Float32Array(p.w * p.h);
  for (let k = 0; k < lum.length; k++) lum[k] = (p.data[k * 3] * 0.3 + p.data[k * 3 + 1] * 0.59 + p.data[k * 3 + 2] * 0.11) / 255;
  const bytes = Buffer.from(Float32Array.from(lum, (v) => v * 255).map(Math.round)), wide = await sharp(Buffer.from(Uint8Array.from(bytes)), { raw: { width: p.w, height: p.h, channels: 1 } }).blur(soft).toColourspace('b-w').raw().toBuffer();
  const h = Float32Array.from(lum, (v, k) => v - (wide[k] / 255) * 0.8), out = Buffer.alloc(p.w * p.h * 3), H = (i, j) => h[((j + p.h) % p.h) * p.w + ((i + p.w) % p.w)];
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
    const dx = (H(i - 1, j) - H(i + 1, j)) * strength, dy = (H(i, j + 1) - H(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1);
    out.set([dx / l, dy / l, 1 / l].map((v) => Math.round(v * 127.5 + 127.5)), (j * p.w + i) * 3);
  }
  return { data: out, w: p.w, h: p.h };
}
const png = async (p) => new Uint8Array(await sharp(p.data, { raw: { width: p.w, height: p.h, channels: 3 } }).png().toBuffer());

async function pictures() {
  const SIZE = 1024, made = {};
  // four sawn ends to a picture, each filling its quarter, and its own bark drawn on outward past its rim
  const ends = await read(path.join(FROM, 'ends.png')), sheet = { data: Buffer.alloc(SIZE * SIZE * 3), w: SIZE, h: SIZE }, cell = SIZE / 2;
  [[0, 0, 0.42], [2, 1, 0.5], [2, 0, 0.45], [1, 2, 0.55]].forEach(([cx, cy, grey], n) => {
    // (where the round lies in its square of the sheet: its bark is what is not black)
    const s = ends.w / 3, box = [Infinity, -Infinity, Infinity, -Infinity];
    for (let j = 8; j < s - 8; j += 2) for (let i = 8; i < s - 8; i += 2) {
      const k = (((cy * s + j) | 0) * ends.w + ((cx * s + i) | 0)) * 3;
      if (ends.data[k] + ends.data[k + 1] + ends.data[k + 2] > 130) { box[0] = Math.min(box[0], i); box[1] = Math.max(box[1], i); box[2] = Math.min(box[2], j); box[3] = Math.max(box[3], j); }
    }
    const mx = cx * s + (box[0] + box[1]) / 2, my = cy * s + (box[2] + box[3]) / 2, rx = ((box[1] - box[0]) / 2) * 0.975, ry = ((box[3] - box[2]) / 2) * 0.975;
    for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) {
      const x = (i + 0.5 - cell / 2) / (cell * 0.47), y = (j + 0.5 - cell / 2) / (cell * 0.47), r = Math.hypot(x, y), k = r > 1 ? 1 / r : 1;
      const c = weather(take(ends, mx + x * k * rx, my + y * k * ry), grey, 1.04);
      const q = ((((n >> 1) * cell + j) | 0) * SIZE + (n % 2) * cell + i) * 3;
      for (let e = 0; e < 3; e++) sheet.data[q + e] = Math.round(c[e]);
    }
  });
  made.ends = [sheet, await relief(sheet, 3.2, 10)];
  // four split faces side by side, their grain up the picture
  const split = await read(path.join(FROM, 'split.png')), faces = { data: Buffer.alloc(SIZE * SIZE * 3), w: SIZE, h: SIZE }, strip = split.w / 6;
  [[0, 0.5], [3, 0.5], [4, 0.1], [5, 0.62]].forEach(([k, grey], n) => {
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < 256; i++) {
      const c = weather(take(split, (k + 0.05 + (i / 256) * 0.88) * strip, (j / SIZE) * split.h), grey, k === 4 ? 1.0 : 0.82);
      for (let e = 0; e < 3; e++) faces.data[(j * SIZE + n * 256 + i) * 3 + e] = Math.round(c[e]);
    }
  });
  made.split = [faces, await relief(faces, 3.4, 9)];
  // the birch's bark, half a metre of it to the picture
  const birch = await read(path.join(FROM, 'birch.png')), skin = wrapped(birch, 60, 60, birch.w * 0.8, SIZE);
  for (let k = 0; k < SIZE * SIZE; k++) skin.data.set(weather([...skin.data.subarray(k * 3, k * 3 + 3)], 0.25, 0.8).map(Math.round), k * 3);
  made.birch = [skin, await relief(skin, 2.6, 9)];
  // the pine's: 0.8 m of the scan's two
  const pine = await read(path.join(BARK, 'pine_bark_diff_4k.jpg')), lie = await read(path.join(BARK, 'pine_bark_nor_4k.jpg')), at = [40, 1680], span = 1640;
  const rough = wrapped(pine, ...at, span, SIZE);
  for (let k = 0; k < SIZE * SIZE; k++) rough.data.set(weather([...rough.data.subarray(k * 3, k * 3 + 3)], 0.62, 0.96).map(Math.round), k * 3);
  made.pine = [rough, wrapped(lie, ...at, span, SIZE)];
  await fs.mkdir(path.join(FROM, 'made'), { recursive: true });
  for (const [k, [a, b]] of Object.entries(made)) { await fs.writeFile(path.join(FROM, 'made', `${k}_diff.png`), await png(a)); await fs.writeFile(path.join(FROM, 'made', `${k}_nor.png`), await png(b)); }
}

// ---- the shapes
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, k) => v - b[k]);
class Paints {
  by = {};
  of(paint) { return (this.by[paint] ??= { p: [], n: [], t: [], c: [], i: [] }); }
  /** a triangle or a fan of corners { at, n, uv, c }, wound to face the way `out` points */
  fan(paint, pts, out) {
    const m = this.of(paint), first = m.p.length / 3;
    for (const v of pts) { m.p.push(...v.at); m.n.push(...v.n); m.t.push(...v.uv); m.c.push(...(Array.isArray(v.c) ? v.c : [v.c, v.c, v.c])); }
    for (let k = 1; k + 1 < pts.length; k++) {
      const right = dot(cross(sub(pts[k].at, pts[0].at), sub(pts[k + 1].at, pts[0].at)), out) > 0;
      m.i.push(first, first + (right ? k : k + 1), first + (right ? k + 1 : k));
    }
  }
}
/** the ways a piece lies: its section's two ways (p, q) and the way it runs (a) */
const LIES = { x: { P: [0, 0, 1], Q: [0, 1, 0], A: [1, 0, 0] }, z: { P: [1, 0, 0], Q: [0, 1, 0], A: [0, 0, 1] } };
const TILE = { pine: 0.8, birch: 0.5 };

/**
 * One piece of wood. `ring`: its section's corners round, [p, q] from its heart, and whether the side from each to the next
 * is bark; `at`: where its heart is, and `turn`; `ends`: from where to where it runs. `air(p, q, np, nq)`: how much of the sky
 * a side sees there, 0 to 1. A side that sees next to none is drawn only near its end, and goes to black there.
 */
function piece(out, { ring, R, at, turn = 0, lie = 'x', ends, bark, air, caps = [true, true], bend = 0, tint = 1, stub = 0.12, cell = (d() * 4) | 0, strip = (d() * 4) | 0, rows = 1, shadeEnd = 1 }) {
  const { P, Q, A } = LIES[lie], c = Math.cos(turn), s = Math.sin(turn), pts = ring.map(([p, q]) => [at[0] + p * c - q * s, at[1] + p * s + q * c]), n = pts.length;
  const world = (p, q, a) => [0, 1, 2].map((k) => P[k] * p + Q[k] * q + A[k] * a), dir = (p, q) => [0, 1, 2].map((k) => P[k] * p + Q[k] * q);
  const long = ends[1] - ends[0], sag = (a) => bend * Math.sin((Math.PI * (a - ends[0])) / long), slide = d(), up = d() * 0.4;
  const colour = (v) => (Array.isArray(tint) ? tint.map((t) => t * v) : v * tint);
  let along = d();
  for (let k = 0; k < n; k++) {
    const [p0, q0] = pts[k], [p1, q1] = pts[(k + 1) % n], w = Math.hypot(p1 - p0, q1 - q0), flat = [(q1 - q0) / w, -(p1 - p0) / w], skin = ring[k][2];
    const norm = (p, q) => { if (!skin) return flat; const l = Math.hypot(p - at[0], q - at[1]) || 1; return [(p - at[0]) / l, (q - at[1]) / l]; };
    const n0 = norm(p0, q0), n1 = norm(p1, q1), open0 = air(p0, q0, ...n0), open1 = air(p1, q1, ...n1), seen = Math.max(open0, open1, air((p0 + p1) / 2, (q0 + q1) / 2, ...flat));
    // (the picture the right way about: its up is the way the piece runs, its right is what is right of that seen from outside)
    const sign = Math.sign(dot(cross(A, dir(...flat)), dir(p1 - p0, q1 - q0))) || 1;
    const U = skin ? [along, along + (sign * w) / TILE[bark]] : sign > 0 ? [(strip + 0.05) / 4, (strip + 0.05 + 0.9 * Math.min(1, w / 0.15)) / 4] : [(strip + 0.05 + 0.9 * Math.min(1, w / 0.15)) / 4, (strip + 0.05) / 4];
    const V = (a) => (skin ? -a / TILE[bark] + slide : 1 - up - ((a - ends[0]) / long) * Math.min(0.58, long / 0.9));
    along += skin ? (sign * w) / TILE[bark] : 0;
    const strips = [];
    if (seen > 0.07) for (let r = 0; r < rows; r++) strips.push([ends[0] + (long * r) / rows, ends[0] + (long * (r + 1)) / rows, 1, 1]);
    else { if (caps[0]) strips.push([ends[0], ends[0] + stub, 1, 0]); if (caps[1]) strips.push([ends[1] - stub, ends[1], 0, 1]); }
    const lit = (o, e, a) => { const from = Math.min(caps[0] ? a - ends[0] : 9, caps[1] ? ends[1] - a : 9); return colour(e === 0 ? 0.03 : held(mix(o * 1.15, 1, 0.42 * Math.exp(-from / 0.1)), 0.05, 1)); };
    for (const [a, b, ea, eb] of strips) {
      const corner = (p, q, nn, o, u, x, e) => ({ at: world(p, q + sag(x), x), n: dir(...nn), uv: [u, V(x)], c: lit(o, e, x) });
      out.fan(skin ? bark : 'split', [corner(p0, q0, n0, open0, U[0], a, ea), corner(p1, q1, n1, open1, U[1], a, ea), corner(p1, q1, n1, open1, U[1], b, eb), corner(p0, q0, n0, open0, U[0], b, eb)], dir(...flat));
    }
  }
  const spin = d() * 6.28, cs = Math.cos(spin), sn = Math.sin(spin), cu = (cell % 2) * 0.5 + 0.25, cv = (cell >> 1) * 0.5 + 0.25;
  [-1, 1].forEach((side, e) => {
    if (!caps[e]) return;
    const N = A.map((v) => v * side), lean = [between(-0.05, 0.05), between(-0.05, 0.05)];
    const tone = between(0.8, 1) * shadeEnd;
    out.fan('ends', pts.map(([p, q], k) => { const [x, y] = ring[k]; return { at: world(p, q, ends[e] + (x * lean[0] + y * lean[1]) * 0), n: N, uv: [cu + ((x * cs - y * sn) / R) * 0.235, cv + ((x * sn + y * cs) / R) * 0.235], c: colour(tone) }; }), N);
  });
}

/** how much of the sky is seen from a place in the section of a pile, by a side facing (np, nq): rays, against every other piece there as a round */
function airOf(rounds, floor = true) {
  return (self) => (p, q, np, nq) => {
    let got = 0, all = 0;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, dp = Math.cos(a), dq = Math.sin(a), face = dp * np + dq * nq;
      if (face <= 0.05) continue;
      const weight = face * (0.55 + 0.45 * dq), x = p + np * 0.012, y = q + nq * 0.012;
      all += weight;
      if (floor && dq < 0 && -y / dq < 0.7) continue;
      let hit = false;
      for (let j = 0; j < rounds.length && !hit; j++) {
        if (j === self) continue;
        const [cp, cq, r] = rounds[j], ox = cp - x, oy = cq - y, t = ox * dp + oy * dq;
        if (t < 0 || t > 1.2) continue;
        hit = Math.hypot(ox - dp * t, oy - dq * t) < r * 0.96;
      }
      if (!hit) got += weight;
    }
    return all ? got / all : 0;
  };
}
/** what stands behind the gaps of a face, black: the pile's outline a little inside itself */
function backing(out, rounds, a, side, lo, hi, inset) {
  const N = 26, top = (p) => rounds.reduce((m, [cp, cq, r]) => (Math.abs(p - cp) < r ? Math.max(m, cq + Math.sqrt(r * r - (p - cp) ** 2)) : m), 0);
  for (let k = 0; k < N; k++) {
    const p0 = mix(lo, hi, k / N), p1 = mix(lo, hi, (k + 1) / N), h = Math.min(top(p0), top(p1), top((p0 + p1) / 2)) - inset;
    if (h > 0.02) out.fan('ends', [[p0, 0], [p1, 0], [p1, h], [p0, h]].map(([p, q]) => ({ at: [a, q, p], n: [side, 0, 0], uv: [0.25, 0.25], c: 0.02 })), [side, 0, 0]);
  }
}
const roundOf = (R, n, bump = 0.05) => { const off = d() * 6.28; return Array.from({ length: n }, (_, k) => { const a = off + (k / n) * Math.PI * 2, r = R * (1 + between(-bump, bump)); return [Math.cos(a) * r, Math.sin(a) * r, true]; }); };
/** a split piece: so much of a round (`part` of a turn) of radius R, its corners from its own middle */
function splitOf(R, part, arc = 3) {
  const half = part * Math.PI, ring = [];
  for (let k = 0; k <= arc; k++) { const a = -half + (2 * half * k) / arc, r = R * between(0.95, 1.05); ring.push([Math.cos(a) * r, Math.sin(a) * r, k < arc]); }
  if (part < 0.45) ring.push([between(-0.004, 0.008), between(-0.006, 0.006), false]);
  return ring;
}

// ---- the sawmill's: round logs between stakes, each let down into the lowest hollow there is
const STACK = { long: 2.96, half: 2.36, high: 1.42 };
function timber(far) {
  seed = 41;
  const out = new Paints(), logs = [], W = STACK.half;
  for (let tries = 0; tries < 400; tries++) {
    const r = tries % 5 === 0 ? between(0.09, 0.13) : between(0.13, 0.2);
    let best = null;
    for (let p = -W + r; p <= W - r; p += 0.01) {
      let q = r - 0.02;
      for (const [cp, cq, cr] of logs) if (Math.abs(p - cp) < r + cr) q = Math.max(q, cq + Math.sqrt((r + cr) ** 2 - (p - cp) ** 2) - 0.006);
      if (!best || q < best[1]) best = [p, q];
    }
    if (best[1] + r > STACK.high + 0.1 * Math.cos((best[0] / W) * 1.5) + (tries % 3) * 0.03) { if (logs.length > 40 && tries > 150) break; continue; }
    logs.push([best[0], best[1], r]);
  }
  const air = airOf(logs), sides = far ? 6 : 12;
  logs.forEach(([p, q, r], k) => {
    const ends = [-STACK.long / 2 + between(-0.05, 0.09), STACK.long / 2 - between(-0.05, 0.09)], tone = between(0.78, 1.08);
    piece(out, { ring: roundOf(r, sides, far ? 0 : 0.035), R: r, at: [p, q], ends, bark: 'pine', air: air(k), bend: between(-0.012, 0.012), tint: [tone, tone * between(0.95, 1), tone * between(0.9, 1)], stub: far ? 0.01 : 0.2, rows: 1, cell: k % 4, shadeEnd: 0.8 });
  });
  for (const side of [-1, 1]) backing(out, logs, side * (STACK.long / 2 - 0.24), side, -W, W, 0.02);
  // the stakes, driven in at each end: thin poles, a little out of true
  for (const sp of [-1, 1]) for (const x of [-0.95, 0.9]) stake(out, x + between(-0.05, 0.05), sp * (W + 0.055), sp, far);
  return { out, rounds: logs };
}
function stake(out, x, z, side, far) {
  const n = far ? 4 : 8, r = 0.045, top = 1.62 + between(-0.08, 0.08), lean = between(0, 0.03) * side, ring = Array.from({ length: n }, (_, k) => [(Math.cos((k / n) * 6.2832)), (Math.sin((k / n) * 6.2832))]), skid = d();
  for (let k = 0; k < n; k++) {
    const [a, b] = [ring[k], ring[(k + 1) % n]], u = (j) => (j / n) * 0.36 + skid;
    const at = (v, y) => ({ at: [x + v[0] * r, y, z + v[1] * r + (lean * y) / top], n: [v[0], 0, v[1]], uv: [-u(v === a ? k : k + 1), -y / TILE.pine], c: y === 0 ? 0.4 : 0.9 });
    out.fan('pine', [at(a, 0), at(b, 0), at(b, top), at(a, top)], [a[0] + b[0], 0, a[1] + b[1]]);
  }
  out.fan('ends', ring.map((v) => ({ at: [x + v[0] * r, top, z + v[1] * r + lean], n: [0, 1, 0], uv: [0.25 + v[0] * 0.23, 0.75 + v[1] * 0.23], c: 0.85 })), [0, 1, 0]);
}

// ---- the split wood, dropped piece by piece between two walls by the game's physics, and what comes to rest
await RAPIER.init();
/** `most`, or as many as fill it to `high`: the pieces' sections, where each lies and how it is turned (kept in made/: a rick takes a minute to come to rest) */
async function dropped({ from, ...of }) {
  const kept = path.join(FROM, 'made', `drop-${from}-${Object.values(of).join('-')}.json`);
  seed = from;
  const list = JSON.parse(await fs.readFile(kept, 'utf8').catch(() => 'null')) ?? fall(of);
  await fs.writeFile(kept, JSON.stringify(list));
  seed = from;
  return list;
}
function fall({ half, high, most = 999, big = 1 }) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }), fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  // (small steps and a drag on everything: at sixty to the second these thin things, held to one plane, boiled)
  world.timestep = 1 / 240;
  world.numSolverIterations = 8;
  world.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.5, 9).setTranslation(0, -0.5, 0).setFriction(0.7), fixed);
  for (const s of [-1, 1]) world.createCollider(RAPIER.ColliderDesc.cuboid(2, 9, 0.5).setTranslation(0, 9, s * (half + 0.5)).setFriction(0.1), fixed);
  const list = [];
  const top = (z, w) => list.reduce((m, b) => { const t = b.body.translation(); return Math.abs(t.z - z) < w ? Math.max(m, t.y + b.r) : m; }, 0);
  while (list.length < most) {
    const pick = d(), R = big * (pick < 0.2 ? between(0.05, 0.068) : pick < 0.5 ? between(0.08, 0.105) : between(0.105, 0.14)), part = pick < 0.2 ? 1 : pick < 0.5 ? 0.5 : between(0.2, 0.3);
    const ring = part === 1 ? roundOf(R, 7, 0.06) : splitOf(R, part, part === 0.5 ? 4 : 3), r = part === 1 ? R : R * 0.62;
    // (set down where the pile is lowest, as a hand does)
    let z = 0, low = Infinity;
    for (let k = 0; k <= 60; k++) { const p = mix(-half + r, half - r, k / 60), h = top(p, r * 0.9) + d() * 0.02; if (h < low) { low = h; z = p; } }
    if (low > high) break;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, low + R + 0.05, z).setRotation(turned(d() * 6.28)).enabledTranslations(false, true, true).enabledRotations(true, false, false).setLinearDamping(1.5).setAngularDamping(2));
    // (its section's p is z and its q is y; a turn about x takes z toward -y, hence the sign wherever it is read back)
    const hull = RAPIER.ColliderDesc.convexHull(new Float32Array(ring.flatMap(([p, q]) => [-0.2, q, p, 0.2, q, p])));
    world.createCollider(hull.setFriction(0.35).setRestitution(0).setDensity(500), body);
    list.push({ body, ring, R, r });
    for (let k = 0; k < 45; k++) world.step();
  }
  for (let k = 0; k < 400; k++) world.step();
  return list.map(({ body, ring, R, r }) => {
    const t = body.translation(), q = body.rotation(), turn = -2 * Math.atan2(q.x, q.w), mid = ring.reduce((m, v) => [m[0] + v[0] / ring.length, m[1] + v[1] / ring.length], [0, 0]);
    const c = Math.cos(turn), s = Math.sin(turn);
    return { ring, R, at: [t.z, t.y], turn, round: [t.z + mid[0] * c - mid[1] * s, t.y + mid[0] * s + mid[1] * c, r * 0.95] };
  });
}
const turned = (a) => ({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) });

const RICK = { half: 1.34, high: 1.12, long: 0.5, crib: 0.52 };
const birchTone = () => { const t = between(0.8, 1.05); return [t, t * between(0.95, 1), t * between(0.88, 1)]; };
async function rick(far) {
  const out = new Paints(), all = [];
  for (const row of [-1, 1]) {
    const lying = await dropped({ from: 98 + row, half: RICK.half, high: RICK.high, big: 1.12 }), rounds = lying.map((l) => l.round);
    // (the cribs beside it are in its light as well)
    for (const e of [-1, 1]) for (let y = 0.06; y < RICK.high + 0.1; y += 0.12) rounds.push([e * (RICK.half + 0.1), y, 0.09]);
    all.push(...rounds);
    const air = airOf(rounds), x0 = row < 0 ? -RICK.long - 0.02 : 0.02, x1 = x0 + RICK.long;
    lying.forEach((l, k) => {
      const face = between(-0.035, 0.03), ends = row < 0 ? [x0 - face, x1] : [x0, x1 + face];
      if (far) return farFace(out, l, row < 0 ? ends[0] : ends[1], row);
      piece(out, { ...l, ends, bark: 'birch', air: air(k), caps: [row < 0 || l.at[1] > RICK.high - 0.1, row > 0 || l.at[1] > RICK.high - 0.1], tint: birchTone(), stub: 0.13 });
    });
    backing(out, rounds, row * (RICK.long - 0.1), row, -RICK.half - 0.05, RICK.half + 0.05, 0.07);
  }
  // the cribs: a layer across, a layer along, and so on up, a head higher than what they hold
  for (const e of [-1, 1]) {
    const mid = e * (RICK.half + RICK.crib / 2), H = 0.094, open = (p, q, np, nq) => held(0.42 + 0.35 * nq + 0.2 * Math.abs(np), 0.1, 1);
    for (let k = 0; k * H < RICK.high + 0.06; k++) {
      const y = k * H, lay = (lie, across, ends) => {
        const halfRound = d() < 0.55, R = halfRound ? 0.094 : 0.049;
        // (a half lies on its flat, its bark up; a round as it is)
        const ring = halfRound ? splitOf(R, 0.5, far ? 2 : 4) : roundOf(R, far ? 4 : 7, 0.05);
        piece(out, { ring, R, at: [across, halfRound ? y : y + R], turn: halfRound ? Math.PI / 2 : 0, lie, ends, bark: 'birch', air: open, tint: birchTone() });
      };
      if (k % 2) for (const x of far ? [-0.4, 0.4] : [-0.43, -0.2, 0.03, 0.24, 0.44]) lay('z', x + between(-0.02, 0.02), [mid - RICK.crib / 2 + between(-0.02, 0.03), mid + RICK.crib / 2 - between(-0.02, 0.03)]);
      else for (const row of [-1, 1]) for (const z of far ? [-0.17, 0.17] : [-0.17, 0, 0.17]) lay('x', mid + z + between(-0.012, 0.012), row < 0 ? [-RICK.long - 0.02 + between(-0.03, 0.03), -0.01] : [0.01, RICK.long + 0.02 + between(-0.03, 0.03)]);
    }
  }
  return { out, rounds: all };
}
/** a split piece from sixty metres: its end, square, and behind it the light top of the pile */
function farFace(out, l, x, side) {
  const s = l.round[2] * 0.98, [z, y] = l.round, t = birchTone(), cell = (d() * 4) | 0, u = (cell % 2) * 0.5 + 0.1, v = (cell >> 1) * 0.5 + 0.1;
  out.fan('ends', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ at: [x, y + b * s, z + a * s], n: [side, 0, 0], uv: [u + (a + 1) * 0.14, v + (b + 1) * 0.14], c: t.map((k) => k * 0.92) })), [side, 0, 0]);
  if (y > RICK.high - 0.05) out.fan('birch', [[0, -1], [1, -1], [1, 1], [0, 1]].map(([a, b]) => ({ at: [x - side * a * RICK.long, y + s, z + b * s * 1.15], n: [0, 1, 0], uv: [a, b * 0.2], c: t.map((k) => k * 0.8) })), [0, 1, 0]);
}

// ---- what is carried: an armful, tied twice round
async function armful() {
  const out = new Paints(), lying = await dropped({ from: 12, half: 0.125, high: 0.16, most: 7, big: 0.62 }), rounds = lying.map((l) => l.round), air = airOf(rounds, false);
  lying.forEach((l, k) => piece(out, { ...l, ends: [-0.21 + between(-0.015, 0.012), 0.21 + between(-0.012, 0.015)], bark: 'birch', air: (...v) => Math.max(0.12, air(k)(...v)), tint: birchTone() }));
  // (the cord goes round the outermost corners of all of them)
  const pts = lying.flatMap((l) => { const c = Math.cos(l.turn), s = Math.sin(l.turn); return l.ring.map(([p, q]) => [l.at[0] + p * c - q * s, l.at[1] + p * s + q * c]); }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  const hull = [...half(pts), ...half([...pts].reverse())], r = 0.0045, mid = hull.reduce((m, p) => [m[0] + p[0] / hull.length, m[1] + p[1] / hull.length], [0, 0]);
  for (const x of [-0.11, 0.105]) for (const twin of [-r, r]) for (let k = 0; k < hull.length; k++) {
    const ringAt = ([p, q], j) => { const l = Math.hypot(p - mid[0], q - mid[1]), o = [(p - mid[0]) / l, (q - mid[1]) / l], a = (j / 5) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; return { at: [x + twin + s, q + o[1] * (r * 0.7 + c), p + o[0] * (r * 0.7 + c)], n: [Math.sin(a), o[1] * Math.cos(a), o[0] * Math.cos(a)], uv: [0.05 + (j / 5) * 0.03, (k % 9) / 9], c: [0.62, 0.52, 0.38] }; };
    for (let j = 0; j < 5; j++) { const a = ringAt(hull[k], j), b = ringAt(hull[k], j + 1), c = ringAt(hull[(k + 1) % hull.length], j + 1), e = ringAt(hull[(k + 1) % hull.length], j); out.fan('split', [a, b, c, e], a.n.map((v, q) => v + c.n[q])); }
  }
  return { out };
}

// ---- written
async function write({ out }, file, size) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(), mesh = doc.createMesh('wood');
  let tris = 0;
  for (const [paint, m] of Object.entries(out.by)) {
    const map = async (slot) => { const t = doc.createTexture(`${paint}_${slot}`); return t.setImage(new Uint8Array(await fs.readFile(path.join(FROM, 'made', `${paint}_${slot}.png`)))).setMimeType('image/png'); };
    const mat = doc.createMaterial(paint).setMetallicFactor(0).setRoughnessFactor(paint === 'birch' ? 0.8 : 0.93).setBaseColorTexture(await map('diff')).setNormalTexture(await map('nor'));
    const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', m.p.length / 3 > 65535 ? new Uint32Array(m.i) : new Uint16Array(m.i)))
      .setAttribute('POSITION', acc('VEC3', new Float32Array(m.p))).setAttribute('NORMAL', acc('VEC3', new Float32Array(m.n))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(m.t))).setAttribute('COLOR_0', acc('VEC3', new Float32Array(m.c.map((v) => held(v, 0, 1))))));
    tris += m.i.length / 3;
  }
  scene.addChild(doc.createNode('wood').setMesh(mesh));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  if (size) await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 84 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await fs.mkdir(path.dirname(file), { recursive: true });
  await io.write(file, doc);
  return tris;
}
await MeshoptEncoder.ready;
if (!FAR) {
  await pictures();
  for (const [id, made] of [['timber_stack', timber()], ['firewood_stack', await rick()], ['firewood', await armful()]]) console.log(`${id}: ${await write(made, path.join(FROM, `${id}.glb`))} triangles`);
} else {
  const file = path.join(OUT, 'manifest.json'), manifest = JSON.parse(await fs.readFile(file, 'utf8'));
  for (const [id, made] of [['timber_stack', timber(true)], ['firewood_stack', await rick(true)]]) {
    const tris = await write(made, path.join(OUT, 'models', `${id}_lod1.glb`), 256);
    manifest.models[id].lods = [{ url: `assets/models/${id}_lod1.glb`, tris }];
    console.log(`${id}, far off: ${tris} triangles`);
  }
  await fs.writeFile(file, JSON.stringify(manifest, null, 1));
}
