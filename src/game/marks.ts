// The marks a round leaves, by what it hit: worked out as a surface with a depth, and its colour and its slopes both
// taken from that, so that a hole has a lit side and a shaded one as everything round it has (they were flat discs drawn
// with a brush, and on a sunlit wall read as stickers, 2026-12-27). Made once, at the start: by the
// ground's worker while it waits for the map, a third of a second the page has for something else; by the page itself
// where there is no such worker (`giveMarks`).

import * as THREE from 'three';

export type HoleKind = 'masonry' | 'wood' | 'metal' | 'soil' | 'sand';
/** how wide each picture is laid, metres: the hole itself is the middle of it, the rest is what was thrown or cracked round it */
export const HOLE_SIZE: Record<HoleKind, number> = { masonry: 0.17, wood: 0.13, metal: 0.085, soil: 0.27, sand: 0.36 };
export const HOLE_OF: Record<string, HoleKind> = {
  plaster: 'masonry', concrete: 'masonry', rock: 'masonry', asphalt: 'masonry', glass: 'masonry',
  wood: 'wood', cloth: 'wood', metal: 'metal', grass: 'soil', dirt: 'soil', gravel: 'soil', foliage: 'soil',
};

const S = 144;
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** at a point (-1..1 each way): how high it stands, how much of what was there is covered, and its colour (as seen, 0..1) */
type Point = { h: number; a: number; c: [number, number, number] };
const AT: Record<HoleKind, (x: number, y: number) => Point> = {
  // a chipped crater with the pale stuff of the wall bare in it, the hole at its foot, hairlines, and its dust on the face
  masonry(x, y) {
    const an = Math.atan2(y, x), rag = 1 + 0.5 * (noise(an * 1.6 + 9, 2) - 0.5) + 0.32 * (noise(x * 7 + 3, y * 7) - 0.5), r = Math.hypot(x, y) / rag;
    const hole = 1 - step(0.09, 0.14, r), bowl = 1 - step(0.34, 0.42, r), grit = noise(x * 26, y * 26), lump = noise(x * 9 + 40, y * 9);
    let crack = 0;
    for (let i = 0; i < 5; i++) {
      const a = i * 1.27 + 0.6 * hash(i, 5), off = Math.abs((((an - a + 0.35 * (noise(r * 5, i * 9) - 0.5) + Math.PI * 5) % (Math.PI * 2)) - Math.PI));
      crack = Math.max(crack, (1 - step(0.006, 0.016 + 0.01, off * r)) * step(0.36, 0.42, r) * (1 - step(0.5 + 0.35 * hash(i, 8), 0.62 + 0.36 * hash(i, 8), r)));
    }
    const dust = (1 - step(0.38, 1, r)) * (0.35 + 0.65 * noise(an * 5, r * 2)) * 0.42;
    const pale = 0.62 + 0.2 * (grit - 0.5) + 0.16 * (lump - 0.5) - 0.16 * (1 - step(0.12, 0.34, r));
    const k = mix(mix(0.66, pale, bowl), 0.03, hole) * (1 - crack * 0.75);
    return { h: -bowl * (1 - step(0.1, 0.4, r)) * 1.0 - bowl * 0.35 + bowl * 0.28 * (lump - 0.5) + bowl * 0.1 * grit - hole * 0.8 - crack * 0.25, a: Math.max(bowl, hole, crack * 0.8, dust), c: [k, k * 0.955, k * 0.88] };
  },
  // fibres torn out along the grain (up and down), pale where they are fresh, a small round hole with a dark lip
  wood(x, y) {
    const fibre = noise(x * 34, y * 2.2), wide = noise(x * 11 + 5, y * 0.8 + 3), r = Math.hypot(x, y);
    const reach = Math.hypot(x * 2.5, y * (0.95 + 1.1 * (fibre - 0.4))) + 0.25 * (wide - 0.5), torn = 1 - step(0.42, 0.56, reach);
    const hole = 1 - step(0.13, 0.17, r * (1 + 0.25 * (noise(x * 12, y * 12) - 0.5))), lip = (1 - step(0.17, 0.27, r)) * (1 - hole);
    const k = mix(0.5 + 0.42 * fibre, 0.02, hole) * (1 - 0.55 * lip) * (0.72 + 0.28 * step(0, 0.5, reach));
    return { h: torn * (0.75 * (fibre - 0.55) - 0.25) - hole * 1.2 + lip * 0.2, a: Math.max(torn * (0.55 + 0.45 * step(0.25, 0.6, fibre)), hole, lip), c: [k, k * 0.76, k * 0.5] };
  },
  // punched through: a sharp turned-in lip gone bright, the paint flaked off round it, a smear of grey on that
  metal(x, y) {
    const an = Math.atan2(y, x), r = Math.hypot(x, y) * (1 + 0.16 * (noise(an * 2 + 4, 1) - 0.5)), hole = 1 - step(0.2, 0.24, r), lip = step(0.2, 0.25, r) * (1 - step(0.27, 0.38, r));
    const flake = 1 - step(0.5, 0.53, r + 0.34 * (noise(an * 3.2, 7) - 0.4) + 0.12 * (noise(x * 14, y * 14) - 0.5)), soot = (1 - step(0.35, 1, r)) * 0.4 * (0.4 + 0.6 * noise(an * 6, r * 3));
    const bare = 0.55 + 0.3 * noise(x * 30 + 8, y * 5) + 0.35 * lip, k = mix(mix(0.13, bare, flake), 0.012, hole);
    return { h: lip * 0.7 - hole * 1.4 - (1 - step(0.24, 0.62, r)) * 0.55, a: Math.max(hole, flake, soot), c: [k, k, k * 1.02] };
  },
  // earth opened: dark and damp in the hole, clods round it, crumbs beyond
  soil(x, y) {
    const an = Math.atan2(y, x), clod = noise(x * 8 + 2, y * 8), crumb = noise(x * 22, y * 22 + 7), r = Math.hypot(x, y) * (1 + 0.5 * (noise(an * 2.2, 3) - 0.5));
    const pit = 1 - step(0.1, 0.36, r), ring = step(0.24, 0.38, r) * (1 - step(0.42, 0.62, r)), far = (1 - step(0.4, 1, r)) * step(0.6, 0.78, crumb);
    const k = mix(0.3, 0.1, pit) * (0.7 + 0.6 * clod);
    return { h: -pit * 1.0 + ring * (0.35 + 0.8 * (clod - 0.4)) + far * 0.3, a: Math.min(1, Math.max((1 - step(0.26, 0.54, r + 0.3 * (clod - 0.5))) * 0.95, ring * step(0.42, 0.6, clod), far * 0.9)), c: [k, k * 0.82, k * 0.6] };
  },
  // sand: a soft pit with a thrown-up rim and rays of it flung out, a shade darker than the skin of the ground it came through
  sand(x, y) {
    const an = Math.atan2(y, x), ray = noise(an * 4.5 + 20, 1), ripple = noise(x * 16, y * 16), r = Math.hypot(x, y) * (1 + 0.22 * (noise(an * 1.8, 5) - 0.5));
    const pit = 1 - step(0.04, 0.3, r), rim = step(0.2, 0.33, r) * (1 - step(0.36, 0.58, r)), rays = (1 - step(0.4, 0.98, r)) * step(0.4, 0.75, ray) * step(0.3, 0.45, r);
    const k = mix(0.66, 0.42, pit) + 0.1 * (ripple - 0.5) + 0.05 * rim;
    return { h: -pit * 0.95 + rim * 0.42 + rays * 0.14 + 0.06 * ripple, a: Math.min(1, Math.max((1 - step(0.2, 0.6, r)) * 0.72, rays * 0.4)), c: [k, k * 0.86, k * 0.66] };
  },
};
/** how steep the slopes are drawn */
const STEEP: Record<HoleKind, number> = { masonry: 5.5, wood: 4, metal: 5, soil: 6, sand: 7 };

/** a field of heights as slopes: the picture three reads as a normal map */
function slopes(h: Float32Array, size: number, k: number): Uint8Array<ArrayBuffer> {
  const nor = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, dx = (h[y * size + Math.min(size - 1, x + 1)] - h[y * size + Math.max(0, x - 1)]) * k, dy = (h[Math.min(size - 1, y + 1) * size + x] - h[Math.max(0, y - 1) * size + x]) * k, l = 1 / Math.hypot(dx, dy, 1);
    nor[i * 4] = Math.round(127.5 - 127.5 * dx * l);
    nor[i * 4 + 1] = Math.round(127.5 - 127.5 * dy * l);
    nor[i * 4 + 2] = Math.round(127.5 + 127.5 * l);
    nor[i * 4 + 3] = 255;
  }
  return nor;
}
/** a mark's picture as plain numbers: its colour, and which way it slopes */
export interface Pixels { col: Uint8Array<ArrayBuffer>; nor: Uint8Array<ArrayBuffer> }
export interface Marks { holes: Record<HoleKind, Pixels>; blood: Pixels }
let dealt: Marks | null = null;
/** the marks' pictures, made elsewhere */
export const giveMarks = (m: Marks) => void (dealt = m);
export const makeMarks = (): Marks => ({ holes: Object.fromEntries((Object.keys(AT) as HoleKind[]).map((k) => [k, holePixels(k)])) as Record<HoleKind, Pixels>, blood: bloodPixels() });

function asTexture(data: Uint8Array<ArrayBuffer>, size: number, srgb: boolean) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Blood on a surface, four to a sheet: thrown the way the round went (up the picture), a pool, a scatter of drops, and
 * the few drops a wound leaves as its owner walks. Every drop adds to one depth of blood, so that drops which touch run
 * together; from the depth come the edge (sharp, drawn in by the grain of what it lies on), the colour (black-red where
 * it is deep, red and thin at the rim) and the swelling of it that catches the light.
 */
const SHEET = 512;
export function bloodArt(): { map: THREE.Texture; normalMap: THREE.Texture } {
  const { col, nor } = dealt?.blood ?? bloodPixels();
  return { map: asTexture(col, SHEET, true), normalMap: asTexture(nor, SHEET, false) };
}
function bloodPixels(): Pixels {
  const size = SHEET, cell = 256, d = new Float32Array(size * size), col = new Uint8Array(size * size * 4), h = new Float32Array(size * size), R = Math.random;
  // (a drop: where in its quarter, 0 to 1, how big, and drawn out how far along which way)
  const drop = (q: number, u: number, v: number, r: number, long = 1, a = 0) => {
    const ox = (q % 2) * cell, oy = (q > 1 ? 0 : 1) * cell, cx = u * cell, cy = v * cell, R0 = r * cell * 1.7, reach = Math.ceil(R0 * long), ca = Math.cos(a), sa = Math.sin(a);
    for (let y = Math.max(3, Math.floor(cy - reach)); y <= Math.min(cell - 4, cy + reach); y++) for (let x = Math.max(3, Math.floor(cx - reach)); x <= Math.min(cell - 4, cx + reach); x++) {
      const dx = x - cx, dy = y - cy, along = (dx * ca + dy * sa) / long, across = -dx * sa + dy * ca, k = 1 - (along * along + across * across) / (R0 * R0);
      if (k > 0) d[(oy + y) * size + ox + x] += k * k;
    }
  };
  for (let i = 0; i < 22; i++) { const a = R() * 6.28, r = 0.12 * R(); drop(0, 0.5 + Math.cos(a) * r * 1.2, 0.27 + Math.sin(a) * r, 0.008 + R() * R() * 0.034, 1 + R(), a); }
  for (let i = 0; i < 80; i++) {
    const a = Math.PI / 2 + (R() - 0.5) * (R() < 0.7 ? 1.1 : 3.2), far = 0.05 + 0.6 * R() ** 1.7, r = (0.0025 + 0.012 * R() * R()) * (1.3 - far);
    // (the further it flew the longer it lies, and it leaves a smaller one ahead of it)
    drop(0, 0.5 + Math.cos(a) * far, 0.27 + Math.sin(a) * far, r, 1.5 + far * 6, a);
    drop(0, 0.5 + Math.cos(a) * (far + r * 7), 0.27 + Math.sin(a) * (far + r * 7), r * 0.45);
  }
  for (let i = 0; i < 16; i++) drop(1, 0.5 + (R() - 0.5) * 0.4, 0.5 + (R() - 0.5) * 0.4, 0.07 + R() * 0.09);
  for (let i = 0; i < 16; i++) { const a = R() * 6.28, r = 0.33 + R() * 0.13; drop(1, 0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.003 + R() * R() * 0.014); }
  for (let i = 0; i < 60; i++) { const a = R() * 6.28, r = 0.44 * R() ** 0.7; drop(2, 0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.003 + R() * R() * R() * 0.045, 1 + R() * 0.7, a); }
  drop(3, 0.5, 0.5, 0.11); drop(3, 0.7, 0.36, 0.045); drop(3, 0.33, 0.7, 0.036);
  for (let i = 0; i < 14; i++) { const a = R() * 6.28, r = 0.17 + R() * 0.1; drop(3, 0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.003 + R() * 0.007); }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, raw = d[i];
    if (raw <= 0) { col[i * 4] = 60; col[i * 4 + 1] = 4; col[i * 4 + 2] = 3; continue; }
    const v = raw * (0.35 + 1.3 * noise(x * 0.045 + 3, y * 0.045)) * (0.7 + 0.6 * noise(x * 0.13, y * 0.13)) * (0.8 + 0.4 * noise(x * 0.4 + 9, y * 0.4)), deep = step(0.34, 0.85, v), rim = step(0.3, 0.36, v) * (1 - step(0.36, 0.46, v));
    h[i] = step(0.28, 0.46, v) + 0.12 * deep * noise(x * 0.06 + 5, y * 0.06);
    const k = mix(1, 0.5, deep) * (1 - 0.35 * rim);
    // (darker than one would paint it: in full sun anything redder comes out pink)
    col[i * 4] = Math.round(66 * k); col[i * 4 + 1] = Math.round(4.5 * k); col[i * 4 + 2] = Math.round(3.5 * k);
    col[i * 4 + 3] = Math.round(255 * step(0.28, 0.32, v) * mix(0.9, 0.985, deep));
  }
  return { col, nor: slopes(h, size, 1.1) };
}

export function holeArt(kind: HoleKind): { map: THREE.Texture; normalMap: THREE.Texture } {
  const { col, nor } = dealt?.holes[kind] ?? holePixels(kind);
  return { map: asTexture(col, S, true), normalMap: asTexture(nor, S, false) };
}
function holePixels(kind: HoleKind): Pixels {
  const at = AT[kind], h = new Float32Array(S * S), col = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = (x / (S - 1)) * 2 - 1, v = (y / (S - 1)) * 2 - 1, p = at(u, v), edge = 1 - step(0.86, 1, Math.max(Math.abs(u), Math.abs(v)));
    h[i] = p.h;
    for (let c = 0; c < 3; c++) col[i * 4 + c] = Math.round(255 * Math.min(1, Math.max(0, p.c[c])));
    col[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, p.a * edge)));
  }
  return { col, nor: slopes(h, S, (STEEP[kind] * S) / 144) };
}
