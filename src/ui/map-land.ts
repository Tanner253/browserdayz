// The land of the two paper maps, reckoned from the world's heights: the sheet opened large (bigmap.ts) and the corner map
// (minimap.ts). Arithmetic and nothing else, so that a worker does it (map-land.worker.ts) while the menu is up: on the page
// it was 3 s of what whoever pressed Deploy at once was waiting behind (2026-12-27). What is drawn over it is drawn on the page.
import { CELL, SEA_LEVEL, SQUARE_HALF, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0 } from '../world/worldgen/places';
import { TOUCH } from '../core/device';

/** what of the world the land is reckoned from */
export interface Lie { heights: Float32Array; sand?: Uint8Array | Uint8ClampedArray }
export type Land = Uint8ClampedArray<ArrayBuffer>;
/** a part of the sheet, or the corner map at this many pixels across and down */
export type Job = { area: Area } | { corner: [number, number] };

/** a part of the world printed: its north-west corner, its south-east, and how many pixels to a metre */
export interface Area { x0: number; z0: number; x1: number; z1: number; S: number }
/** pixels of the corner map per metre of world */
export const SCALE = 1;
/** metres between contour lines (every fifth is drawn heavier) */
export const CONTOUR = 25;
/** where the peak's snow lies, metres (the ridge's crest, 95 to 128 m, is under it) */
const SNOW_ON = 132;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** the land's colours, as the owner's picture has them: deep, before the light and shade are laid over them */
const PAPER = {
  lush: [74, 118, 50], dry: [132, 140, 76], field: [104, 132, 58],
  sand: [214, 172, 104], dune: [230, 198, 136], red: [168, 80, 48], stone: [124, 112, 94],
  snow: [234, 237, 240], shallow: [72, 128, 160], deep: [30, 70, 108],
};
/** a smooth noise of the world's own, 0 to 1, over squares `cell` metres across: what the country's colour varies by */
function vnoise(x: number, z: number, cell: number): number {
  const fx = x / cell, fz = z / cell, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const at = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  return (at(ix, iz) * (1 - sx) + at(ix + 1, iz) * sx) * (1 - sz) + (at(ix, iz + 1) * (1 - sx) + at(ix + 1, iz + 1) * sx) * sz;
}
const mix = (a: number[], b: number[], t: number) => a.map((v, j) => v + (b[j] - v) * t);

/** the sheet's land laid into `D`, sixteen rows at a time: the first of them and how many */
export function* sheetLand(a: Area, world: Lie, D: Uint8ClampedArray): Generator<[from: number, rows: number]> {
  const S = a.S, NW = Math.round((a.x1 - a.x0) * S), NH = Math.round((a.z1 - a.z0) * S);
  // (the samples of the world's net the part covers: `nx` across from column `ox`, `nz` down from row `oz`)
  const H = world.heights, R = WORLD_NX, ox = (a.x0 - WORLD_X0) / CELL, oz = (a.z0 - WORLD_Z0) / CELL, nx = (a.x1 - a.x0) / CELL + 1, nz = (a.z1 - a.z0) / CELL + 1;
  // (how high and low the ground goes, read over the square as it always was, so that every part is coloured alike)
  let lo = 1e9, hi = -1e9;
  const side = (2 * SQUARE_HALF) / CELL + 1, sx0 = (-SQUARE_HALF - WORLD_X0) / CELL, sz0 = (-SQUARE_HALF - WORLD_Z0) / CELL;
  for (let i = 0; i < side * side; i += 5) {
    const h = H[(sz0 + Math.floor(i / side)) * R + sx0 + (i % side)];
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  // the ground's height under every point of a row of the sheet
  const row = (py: number, out: Float32Array) => {
    const fz = (Math.min(NH - 1, py) / (NH - 1)) * (nz - 1), z0 = Math.min(nz - 2, fz | 0), tz = fz - z0;
    for (let px = 0; px <= NW; px++) {
      const fx = (Math.min(NW - 1, px) / (NW - 1)) * (nx - 1), x0 = Math.min(nx - 2, fx | 0), tx = fx - x0, i = (oz + z0) * R + ox + x0;
      out[px] = (H[i] * (1 - tx) + H[i + 1] * tx) * (1 - tz) + (H[i + R] * (1 - tx) + H[i + R + 1] * tx) * tz;
    }
  };
  let prev = new Float32Array(NW + 1), cur = new Float32Array(NW + 1), next = new Float32Array(NW + 1);
  const sand = world.sand;
  row(0, cur);
  prev.set(cur);
  for (let y = 0; y < NH; y++) {
    row(y + 1, next);
    const wz = a.z0 + (y + 0.5) / S;
    for (let x = 0; x < NW; x++) {
      const h = cur[x], wx = a.x0 + (x + 0.5) / S;
      // how steep, metres in a metre, across and down the sheet
      const dx = (cur[x + 1] - cur[x > 0 ? x - 1 : 0]) * 0.5 * S, dz = (next[x] - prev[x]) * 0.5 * S;
      // The light: from the north-west and high, on ground made 2.6 times as steep as it is, so that the valley's low
      // hills read as well as the ridge and the dunes (the owner's picture: the land stands up off the sheet).
      const ux = -dx * 2.6, uz = -dz * 2.6, lam = Math.max(0, (-0.58 * ux + 0.67 - 0.58 * uz) / Math.hypot(ux, 1, uz));
      const lit = Math.min(1.28, Math.max(0.42, 0.32 + lam * 1.0));
      const steep = Math.hypot(dx, dz), k = (h - lo) / Math.max(1, hi - lo);
      const si = sand ? ((oz + Math.round((Math.min(NH - 1, y) / (NH - 1)) * (nz - 1))) * R + ox + Math.round((x / (NW - 1)) * (nx - 1))) * 4 : -1;
      const desert = si >= 0 ? sand![si] / 255 : 0;
      const n1 = vnoise(wx, wz, 90), n2 = vnoise(wx + 913, wz - 377, 23);
      // the country: lush low down and in the wet, olive and drier up the hills, in patches as fields and meadows are
      let c = mix(mix(PAPER.lush, PAPER.dry, Math.min(1, Math.max(0, k * 1.1 + (n1 - 0.5) * 0.7))), PAPER.field, n2 > 0.72 ? (n2 - 0.72) * 2 : 0);
      c = mix(c, mix(PAPER.sand, PAPER.dune, n1), desert);
      // rock where it is steep: the desert's and the canyon's red, in beds a metre or so thick; elsewhere grey stone
      if (steep > 0.7) {
        const band = 0.94 + 0.07 * Math.sin(h * 0.85 + n2 * 2.4);
        c = mix(c, desert > 0.3 ? PAPER.red.map((v) => v * band) : PAPER.stone, Math.min(1, (steep - 0.7) * 1.4));
      }
      if (h > SNOW_ON) c = mix(c, PAPER.snow, Math.min(1, (h - SNOW_ON) / 12));
      let shade = lit * (0.94 + k * 0.1);
      // the sea: deeper further out, and no light or shade on it
      if (h < SEA_LEVEL) {
        c = mix(PAPER.shallow, PAPER.deep, Math.min(1, (SEA_LEVEL - h) / 10));
        shade = 1;
      }
      let r = c[0] * shade, gr = c[1] * shade, bl = c[2] * shade;
      // a contour every twenty-five metres, faint: the light and shade say the rest
      const a0 = Math.floor(h / CONTOUR), ar = Math.floor(cur[x + 1] / CONTOUR), ad = Math.floor(next[x] / CONTOUR);
      if (h >= SEA_LEVEL && steep < 0.45 && (a0 !== ar || a0 !== ad)) {
        r += (40 - r) * 0.22;
        gr += (32 - gr) * 0.22;
        bl += (20 - bl) * 0.22;
      }
      const i = (y * NW + x) * 4;
      D[i] = r;
      D[i + 1] = gr;
      D[i + 2] = bl;
      D[i + 3] = 255;
    }
    const t = prev;
    prev = cur;
    cur = next;
    next = t;
    if ((y & 15) === 15 || y === NH - 1) {
      const from = y - (y & 15);
      yield [from, y - from + 1];
    }
  }
}

/** the corner map's land laid into `px`, a row at a time */
export function* cornerLand(NW: number, NH: number, world: Lie, px: Uint8ClampedArray): Generator<number> {
  // the ground: lighter where it is high, shaded on the slopes that face away from the light; the sea blue, darker
  // where it is deeper
  const H = world.heights, per = SCALE * CELL;
  const at = (px: number, py: number) => {
    const gx = Math.min(WORLD_NX - 1, Math.max(0, Math.round(px / per))), gz = Math.min(WORLD_NZ - 1, Math.max(0, Math.round(py / per)));
    return H[gz * WORLD_NX + gx];
  };
  // (how high and low the ground goes, read over the square, so that its colours are what they were before the
  // world grew west)
  let lo = 1e9, hi = -1e9;
  const ox = (-SQUARE_HALF - WORLD_X0) / CELL, oz = (-SQUARE_HALF - WORLD_Z0) / CELL, side = (2 * SQUARE_HALF) / CELL + 1;
  for (let i = 0; i < side * side; i += 7) {
    const h = H[(oz + Math.floor(i / side)) * WORLD_NX + ox + (i % side)];
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  for (let y = 0; y < NH; y++) {
    yield y;
    for (let x = 0; x < NW; x++) {
      const h = at(x, y);
      const i = (y * NW + x) * 4;
      if (h < SEA_LEVEL) {
        const deep = clamp((SEA_LEVEL - h) / 25, 0, 1);
        px[i] = 64 - deep * 34;
        px[i + 1] = 104 - deep * 44;
        px[i + 2] = 118 - deep * 30;
        px[i + 3] = 255;
        continue;
      }
      const k = clamp((h - lo) / Math.max(1, hi - lo), 0, 1);
      const shade = clamp(0.5 + (at(x + 2, y + 2) - at(x - 2, y - 2)) * -0.06, 0.25, 0.85);
      // (the desert of the west sand-coloured, its rock red: World.sand)
      const sand = world.sand ? world.sand[(Math.min(WORLD_NZ - 1, Math.max(0, Math.round(y / per))) * WORLD_NX + Math.min(WORLD_NX - 1, Math.max(0, Math.round(x / per)))) * 4] / 255 : 0;
      const lit = 0.55 + shade * 0.8;
      // (in the big map's colours, 2026-10-17: deep green country, olive up the hills, golden sand, the canyon's red
      // where the desert is steep, snow on the peaks)
      const steep = Math.abs(at(x + 1, y) - at(x - 1, y)) + Math.abs(at(x, y + 1) - at(x, y - 1));
      let r = (74 + k * 58) * (1 - sand) + 214 * sand, gg = (118 + k * 22) * (1 - sand) + 172 * sand, b = (50 + k * 26) * (1 - sand) + 104 * sand;
      if (sand > 0.3 && steep > 6 * per) [r, gg, b] = [r + (168 - r) * 0.7, gg + (80 - gg) * 0.7, b + (48 - b) * 0.7];
      if (h > 132) [r, gg, b] = [r + (234 - r) * clamp((h - 132) / 12, 0, 1), gg + (237 - gg) * clamp((h - 132) / 12, 0, 1), b + (240 - b) * clamp((h - 132) / 12, 0, 1)];
      px[i] = r * lit;
      px[i + 1] = gg * lit;
      px[i + 2] = b * lit;
      px[i + 3] = 255;
    }
  }
}

let worker: Worker | null = null, asked = 0, owed = 0;

/** The land of one of the maps from the worker; null where there can be none, and the page lays it. (Not on a phone: the worker's own copy of the world's heights is more than it has to spare.) */
export function landAhead(world: Lie, job: Job): Promise<Land | null> {
  if (TOUCH || typeof Worker === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const n = ++asked;
    try {
      if (!worker) {
        worker = new Worker(new URL('./map-land.worker.ts', import.meta.url), { type: 'module' });
        worker.postMessage({ lie: { heights: world.heights, sand: world.sand } });
      }
      const on = worker, over = (land: Land | null) => {
        on.removeEventListener('message', said);
        on.removeEventListener('error', failed);
        // (let go of once nothing more is asked: it holds the whole map's heights)
        if (!--owed) (on.terminate(), worker === on && (worker = null));
        resolve(land);
      };
      const said = (e: MessageEvent<{ n: number; land: Land }>) => e.data.n === n && over(e.data.land);
      const failed = (e: ErrorEvent) => (e.preventDefault(), over(null));
      owed++;
      on.addEventListener('message', said);
      on.addEventListener('error', failed);
      on.postMessage({ n, job });
    } catch {
      resolve(null);
    }
  });
}
