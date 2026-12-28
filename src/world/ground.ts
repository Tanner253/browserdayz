// Read the generated ground without changing it. Footsteps keep the original dominant
// surface, even where wind, water and traffic change the visible top dressing.

import { Simplex } from '../core/noise';
import { TRADER_SPOTS, YARD_WORN } from '../sim/camp-place';
import { snowNet } from './snow';
import { BUILDING_FOOTPRINT, CELL, SNOW, WORLD_NX as NX, WORLD_NZ as NZ, WORLD_X0 as X0, WORLD_Z0 as Z0, type World } from './worldgen';

/** what a footstep or a bullet is told the ground is (the four the game has sounds for) */
export type Sound = 'grass' | 'dirt' | 'rock' | 'gravel';

export interface Kind {
  /** its picture set (TEXTURES in scripts/assets.config.mjs) */
  tex: string;
  /** metres to a repeat: the size the picture is in life */
  size: number;
  /** what its colour is multiplied by, so that the kinds sit together as one country's ground */
  tint: [number, number, number];
  sound: Sound;
  /**
   * From far off each kind is also laid large, which is what gives distant ground a grain: this many times its own
   * size, as a share (0.27 unless said: nearly four times). Rock is laid much larger still, so that from across the
   * valley a face has crags and not a flat colour.
   */
  far?: number;
  /** on a steep face it is laid by the face's own direction, not from above (rock, and the stones under it) */
  sided?: boolean;
  /** its relief is soft and fine (grass, needles, moss): held at half the size, which is not seen and is a quarter of the memory */
  quiet?: boolean;
}

/** The kinds, in the order they are held in (four to a picture of weights: see layGround). */
export const KINDS = {
  // meadow: lush in the hollows and round the gardens, turf over most of it, dry on the knolls and toward the snow
  lush: { tex: 'leafy_grass', size: 1.85, tint: [0.43, 0.65, 0.47], sound: 'grass', quiet: true },
  turf: { tex: 'grass_ground', size: 2.15, tint: [1.12, 1.54, 1.28], sound: 'grass', quiet: true },
  dry: { tex: 'withered_grass', size: 2.0, tint: [0.61, 0.72, 0.51], sound: 'grass', quiet: true },
  // the thin grass and fallen twigs of a wood's edge and of the gaps in it
  edge: { tex: 'forrest_ground_01', size: 2.0, tint: [0.6, 0.66, 0.58], sound: 'grass', quiet: true },
  // forest floors: needles under pine, leaves under birch, oak and ash, moss in the damp shade, dark earth in the hollows
  // ('dirt' is what the game takes for being in the forest: its birds and its hush)
  needle: { tex: 'forrest_ground_03', size: 2.1, tint: [0.52, 0.55, 0.45], sound: 'dirt', quiet: true },
  leaf: { tex: 'dry_decay_leaves', size: 1.8, tint: [1.17, 1.97, 1.91], sound: 'dirt' },
  moss: { tex: 'forest_leaves_02', size: 2.4, tint: [0.5, 1.02, 1.14], sound: 'dirt', quiet: true },
  earth: { tex: 'forest_ground_06', size: 1.9, tint: [1.05, 1.35, 1.58], sound: 'dirt', quiet: true },
  // the trodden earth of a track, a yard, a camp (it answers as gravel did: a yard is not the forest)
  trodden: { tex: 'dry_mud_field_001', size: 2.05, tint: [1.5, 1.46, 1.38], sound: 'gravel', far: 0.185 },
  // stony ground: slopes too steep for turf and not steep enough to be a face, what has come down off a face to lie
  // at its foot, and the metalling along a road's edge (which had a picture of its own, the gravel with the white
  // stones in it: given up, so that the bank's slabs and their moss could be held without the card holding more)
  stony: { tex: 'rocky_trail', size: 1.55, tint: [0.56, 0.59, 0.6], sound: 'gravel', sided: true, far: 0.1 },
  // the rock of a steep face (a rock face photographed square on: the air photograph of fifty metres that was laid
  // here six metres wide smeared down every face it was on)
  rock: { tex: 'rock_face_03', size: 2.7, tint: [0.8, 0.98, 1.2], sound: 'rock', sided: true, far: 0.09 },
  // The slabs of a wood's bank: what breaks through the turf and litter of a low bank where it is steepest, under
  // and near trees and on the damp side of a hill. Such banks are all over the valley where people walk. This is the
  // air photograph the old paint had for all rock, at the size the old paint laid it (it is fifty metres in life; at
  // six its ledges and cracks are the size of a bank's, and that is what gave the old banks their slabs). What was
  // wrong with it was that it was laid from above and smeared down anything steep: it is laid by the face now.
  // Moss grows on it: see CRAG_MOSS.
  crag: { tex: 'aerial_rocks_02', size: 6.0, tint: [0.95, 0.97, 0.93], sound: 'rock', sided: true },
  // The coast and the desert of the west (2026-10-16, coast-kit's choice: progress/map3/kit/terrain-hookup.md): the
  // dunes' wind-rippled sand, the beach's dry sand and its wet at the water, cracked dry earth on the floors of washes
  // (the river's wadi, Kalat's flats); and the canyon country's layered red rock on its faces and the scree under them
  // (the owner: "like the grand canyon"). Where the desert is, and which of its sands, is the world's to say (`World.sand`).
  dune: { tex: 'aerial_beach_01', size: 6, tint: [1.6, 1.5, 1.32], sound: 'gravel' },
  beach: { tex: 'coast_sand_01', size: 4, tint: [1.7, 1.76, 1.91], sound: 'gravel' },
  wet: { tex: 'damp_beach_sand', size: 2, tint: [1, 1, 1], sound: 'gravel', quiet: true },
  cracked: { tex: 'mud_cracked_dry_riverbed_002', size: 2.3, tint: [1.18, 1.29, 1.39], sound: 'gravel' },
  canyon: { tex: 'cliff_side', size: 3.4, tint: [1.05, 0.9, 0.8], sound: 'rock', sided: true, far: 0.09 },
  grit: { tex: 'sandy_gravel_02', size: 2.5, tint: [1.13, 1.56, 2.24], sound: 'gravel', sided: true, far: 0.16 },
} satisfies Record<string, Kind>;

// Shared by the blades and the pasture visible between them.
export const PASTURE_SATURATION = 0.68;

// The scans have different white points. Match their linear means so either can arrive first.
export function paintKind(name: KindName, textures: Record<string, { diff: string; arm: string; nor: string }>): Kind {
  const kind = KINDS[name];
  const ready = (id: string) => textures[id]?.diff && textures[id].arm && textures[id].nor;
  if (name === 'dune' && ready('gravelly_sand'))
    return { ...kind, tex: 'gravelly_sand', size: 2.8, tint: [1.56, 2.18, 3.43], far: 0.16 };
  if (name === 'grit' && ready('dry_ground_rocks'))
    return { ...kind, tex: 'dry_ground_rocks', size: 2.45, tint: [1.18, 1.51, 2.31] };
  return kind;
}

/**
 * The scanned rocks of the canyon country (coast-kit's Namaqualand boulders and cliffs, the mountainside, the rock
 * faces that dress the pass): grey as they came, they are washed with the beds' red to stand in them, not on them.
 */
export const CANYON_ROCK_TINT: [number, number, number] = [1.23, 0.91, 0.71];

/**
 * The moss on a bank's slabs: not a kind of ground with a place of its own, but a picture the paint lays over the
 * crag where moss would grow (in the slabs' joints, on what of them faces up, more of it on the side of a hill the
 * sun does not reach). A mossy, lichened rock photographed close: on the slabs it is the moss and not the rock.
 */
export const CRAG_MOSS: Kind = { tex: 'mossy_rock', size: 3.0, tint: [0.6, 0.78, 0.56], sound: 'rock', quiet: true };

/**
 * SNOW ON THE GROUND, in one place, for whatever else snow lies on to match (the fort on the mountain, its rocks):
 * the colour it is from far off (as light, before the hour's light falls on it), and the picture it is given close
 * to, laid this many metres to a repeat. Where it lies is the world's to say (SNOW in src/world/worldgen.ts); how
 * it is drawn on the ground is src/world/terrain.ts.
 */
export const SNOW_GROUND = { tex: 'snow_02', size: 2.0, colour: [0.8, 0.83, 0.88] as [number, number, number], rough: 0.62 };

export type KindName = keyof typeof KINDS;
export const KIND_NAMES = Object.keys(KINDS) as KindName[];
/** each kind's place in the order */
export const KIND_AT = Object.fromEntries(KIND_NAMES.map((k, i) => [k, i])) as Record<KindName, number>;

export interface Ground {
  /** Four kinds per picture. The last two spare channels hold the bank foot and tree cover or canyon sediment. */
  weights: Uint8Array[];
  /** the kind there is most of at each point of the net (its place in KINDS) */
  top: Uint8Array;
  /** Keep sound and ambience independent of the visible dressing. */
  underfoot: Uint8Array;
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A field of the net evened out over `reach` points either way, twice over (near enough a soft round blur). */
function evened(field: Float32Array, reach: number): Float32Array {
  let cur = field;
  for (let pass = 0; pass < 4; pass++) {
    const next = new Float32Array(NX * NZ);
    // (a running sum along each row, then along each column: `step` is one point on along it, `len` how many there are)
    const rows = pass % 2 === 0, step = rows ? 1 : NX, row = rows ? NX : 1, lines = rows ? NZ : NX, len = rows ? NX : NZ;
    for (let a = 0; a < lines; a++) {
      const o = a * row;
      let sum = 0, count = 0;
      for (let b = 0; b <= Math.min(reach, len - 1); b++) { sum += cur[o + b * step]; count++; }
      for (let b = 0; b < len; b++) {
        next[o + b * step] = sum / count;
        const out = b - reach, come = b + reach + 1;
        if (out >= 0) { sum -= cur[o + out * step]; count--; }
        if (come < len) { sum += cur[o + come * step]; count++; }
      }
    }
    cur = next;
  }
  return cur;
}

/** every how many points of the net a slow pattern is reckoned (it is read between them) */
const COARSE = 4;
/** A slow pattern over the whole net, reckoned at every fourth point each way: `at` reads it anywhere between. */
function slow(fn: (x: number, z: number) => number) {
  const M = Math.ceil((NX - 1) / COARSE) + 1, MZ = Math.ceil((NZ - 1) / COARSE) + 1, data = new Float32Array(M * MZ);
  for (let j = 0; j < MZ; j++) for (let i = 0; i < M; i++) data[j * M + i] = fn(X0 + i * COARSE * CELL, Z0 + j * COARSE * CELL);
  return (ix: number, iz: number) => {
    const i = ix >> 2, j = iz >> 2, fx = (ix & 3) / COARSE, fz = (iz & 3) / COARSE, o = j * M + i;
    const a = data[o], b = data[o + 1] ?? a, c = data[o + M] ?? a, d = data[o + M + 1] ?? a;
    return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
  };
}

// Two facing walls wear a narrow passage right across. One wall alone keeps a grassy margin.
function yardWear(world: World, wear: Float32Array) {
  wear.fill(0);
  for (const b of world.buildings) {
    const [width, depth] = BUILDING_FOOTPRINT[b.type];
    const c = Math.cos(b.rot), s = Math.sin(b.rot), radius = Math.hypot(width, depth) / 2 + 6;
    const x0 = Math.max(0, Math.ceil((b.x - radius - X0) / CELL)), x1 = Math.min(NX - 1, Math.floor((b.x + radius - X0) / CELL));
    const z0 = Math.max(0, Math.ceil((b.z - radius - Z0) / CELL)), z1 = Math.min(NZ - 1, Math.floor((b.z + radius - Z0) / CELL));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const dx = X0 + i * CELL - b.x, dz = Z0 + j * CELL - b.z;
      const x = Math.abs(dx * c - dz * s), z = dx * s + dz * c;
      const end = Math.max(0, x - width / 2), side = Math.max(0, Math.abs(z) - depth / 2);
      const wall = Math.sqrt(end * end + side * side);
      const lane = (0.35 + 0.26 * smooth(0, 1.4, wall)) * (1 - smooth(2.15, 4.6, wall));
      // The plot gives the front (+Z), not the exact position of the door.
      const front = z - depth / 2;
      const door = (1 - smooth(1.3, width * 0.45 + 0.8, x)) * smooth(-1.8, 0, front) * (1 - smooth(3, 5.8, front));
      wear[j * NX + i] += Math.max(lane, door);
    }
  }
}

/** The traders' yards, bare from being stood in: how worn each point of them is, 0 to 1, by its number; and the rows that have any. */
function campWear() {
  const worn = new Map<number, number>(), rows = new Set<number>(), [bare, out] = YARD_WORN;
  for (const { yard: [cx, cz] } of TRADER_SPOTS) for (let j = Math.max(0, Math.ceil((cz - out - Z0) / CELL)); j <= Math.min(NZ - 1, (cz + out - Z0) / CELL); j++) for (let i = Math.max(0, Math.ceil((cx - out - X0) / CELL)); i <= Math.min(NX - 1, (cx + out - X0) / CELL); i++) {
    const k = 1 - smooth(bare, out, Math.hypot(X0 + i * CELL - cx, Z0 + j * CELL - cz));
    if (k > 0) (worn.set(j * NX + i, k), rows.add(j));
  }
  return { worn, rows };
}

/** The ground of a world, kind by kind, done once when the ground is built. */
export function layGround(world: World, paint = true): Ground {
  // (the world's net: `N` the length of a row, west to east; NZ rows, north to south)
  const N = NX, n = NX * NZ;
  const H = world.heights, S = world.splat, sand = world.sand;
  const weights = paint ? Array.from({ length: Math.ceil(KIND_NAMES.length / 4) }, () => new Uint8Array(n * 4)) : [];
  // Borrow the bank channel until drainage is written. A peaked root bed survives the blur of the crowns.
  const roots = weights[4];
  const cellX = (x: number) => Math.round((x - X0) / CELL), cellZ = (z: number) => Math.round((z - Z0) / CELL);
  // (How high a point is reckoned to stand where the kinds of ground go by the snow line: the grass dries toward
  // it, and the moss of a wood's bank gives out under it. Its own height; and where snow lies by place and not by
  // height, about the fort and along its track, as much higher as the snow reckons it: src/world/snow.ts.)
  const lifted = snowNet(world), toSnow = lifted ? (i: number) => H[i] + lifted[i] : (i: number) => H[i];

  // --- hollows and knolls: the ground against the mean of the ground for some twenty metres about it
  const mean = evened(H, 6);
  // --- what stands over it: pine, and broadleaf (a bush is a little of that). Under the crown itself, for the litter
  // a lone tree sheds on grass; and spread over a dozen metres (`pineWood`, `broadWood`), for what kind of wood a
  // place is in: a forest's floor is needles or leaves from trunk to trunk, not a ring round each.
  const pine = new Float32Array(n), broad = new Float32Array(n);
  for (const t of world.trees) {
    const isPine = t.kind.startsWith('pine'), bush = t.kind.startsWith('bush');
    const R = (bush ? 2.2 : isPine ? 5.2 : 5.6) * t.scale, amount = bush ? 0.5 : 1, field = isPine ? pine : broad;
    const x0 = Math.max(0, cellX(t.x - R)), x1 = Math.min(N - 1, cellX(t.x + R)), z0 = Math.max(0, cellZ(t.z - R)), z1 = Math.min(NZ - 1, cellZ(t.z + R));
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      const dx = X0 + ix * CELL - t.x, dz = Z0 + iz * CELL - t.z, q = 1 - (dx * dx + dz * dz) / (R * R);
      if (q > 0) field[iz * N + ix] += amount * q * q;
      if (paint && !bush && q > 0.8) {
        const o = (iz * N + ix) * 4 + 2;
        roots[o] = Math.max(roots[o], 255 * smooth(0.8, 0.99, q));
      }
    }
  }
  const pineWood = evened(pine, 3), broadWood = evened(broad, 3);
  if (paint) for (const t of world.props) {
    if (t.kind !== 'tree_stump_01') continue;
    for (let j = Math.max(0, cellZ(t.z) - 1); j <= Math.min(NZ - 1, cellZ(t.z) + 1); j++) {
      for (let i = Math.max(0, cellX(t.x) - 1); i <= Math.min(N - 1, cellX(t.x) + 1); i++) {
        const o = (j * N + i) * 4 + 2, dx = X0 + i * CELL - t.x, dz = Z0 + j * CELL - t.z;
        roots[o] = Math.max(roots[o], 255 * (1 - smooth(0.5, 6.25, dx * dx + dz * dz)));
      }
    }
  }
  // --- how far from the edge of a road's asphalt (under it: less than nothing)
  const road = new Float32Array(n).fill(99);
  const roads: World['roads'] = [world.road, ...world.roads];
  for (const r of roads) {
    if (r.bridge) continue;
    const p = r.points, reach = r.width / 2 + 5;
    for (let k = 0; k + 1 < p.length / 3; k++) {
      const ax = p[k * 3], az = p[k * 3 + 2], bx = p[k * 3 + 3], bz = p[k * 3 + 5], ex = bx - ax, ez = bz - az, len2 = ex * ex + ez * ez || 1;
      const x0 = Math.max(0, cellX(Math.min(ax, bx) - reach)), x1 = Math.min(N - 1, cellX(Math.max(ax, bx) + reach));
      const z0 = Math.max(0, cellZ(Math.min(az, bz) - reach)), z1 = Math.min(NZ - 1, cellZ(Math.max(az, bz) + reach));
      for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
        const x = X0 + ix * CELL, z = Z0 + iz * CELL, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / len2));
        const qx = x - ax - ex * t, qz = z - az - ez * t, d = Math.sqrt(qx * qx + qz * qz) - r.width / 2;
        if (d < road[iz * N + ix]) road[iz * N + ix] = d;
      }
    }
  }
  // (the floor of the works is half hard standing: lorries, and whatever leaked)
  const works = world.sites.find((s) => s.kind === 'works');
  // (the sun stands in the south-east of the sky all day: a slope that falls away from it is the damp side of a hill)
  const sunX = 0.8, sunZ = 0.6;
  // --- Which rock is where. The world says "rock" of every slope over about thirty degrees, a bank in a wood and
  // a scarp on the mountain alike. Under and near trees and on the damp side of a hill it is the mossy outcrop of a
  // wood (`mossyAt`: how much so), which breaks through the turf and litter where the bank is steepest; high up and
  // in the open it is bare face. What comes down off a bare face lies under it (`nearFace`), and nowhere else is
  // there scree; the foot of a mossy bank (`nearCrag`) is dark and damp.
  const mossyAt = new Float32Array(n), faces = new Float32Array(n), crags = new Float32Array(n);
  for (let iz = 1; iz < NZ - 1; iz++) for (let ix = 1; ix < N - 1; ix++) {
    const i = iz * N + ix, gx = (H[i + 1] - H[i - 1]) / (2 * CELL), gz = (H[i + N] - H[i - N]) / (2 * CELL), slope = Math.sqrt(gx * gx + gz * gz);
    const shade = Math.min(1, Math.max(0, (gx * sunX + gz * sunZ) * 2.2)), wooded = smooth(0.04, 0.25, pineWood[i] + broadWood[i]);
    const m = Math.min(1, Math.max(wooded, shade * 0.8)) * (1 - smooth(SNOW.from - 70, SNOW.from - 25, toSnow(i)));
    mossyAt[i] = m;
    faces[i] = (S[i * 4 + 2] / 255) * (1 - m) * smooth(0.9, 1.3, slope);
    crags[i] = (S[i * 4 + 2] / 255) * m * smooth(0.55, 0.9, slope);
  }
  const nearFace = evened(faces, 2), nearCrag = evened(crags, 2);

  // A fan of red fines reaches beyond the last fallen stones. Reuse the face
  // field for a two-pass distance transform so this costs no extra map or sampler.
  const fines = faces;
  if (paint && sand) {
    const step = CELL / 48, diagonal = step * Math.SQRT2;
    for (let i = 0; i < n; i++) fines[i] = sand[i * 4] ? smooth(0.06, 0.54, faces[i] + crags[i]) : 0;
    for (const dir of [1, -1]) {
      for (let z = dir > 0 ? 1 : NZ - 2; z > 0 && z < NZ - 1; z += dir) {
        for (let x = dir > 0 ? 1 : N - 2; x > 0 && x < N - 1; x += dir) {
          const i = z * N + x, j = i - dir * N;
          if (sand[i * 4]) fines[i] = Math.max(fines[i], Math.max(fines[i - dir], fines[j]) - step, Math.max(fines[j - 1], fines[j + 1]) - diagonal);
        }
      }
    }
  }

  const n1 = new Simplex(7001), n2 = new Simplex(7002), n3 = new Simplex(7003);
  // (slow patterns, each some tens of metres to a hundred across: which grass, and where the moss is)
  const wide = slow((x, z) => n1.fbm(x * 0.011, z * 0.011, 3));
  const mid = slow((x, z) => n2.noise(x * 0.027, z * 0.027));
  const patch = slow((x, z) => n3.noise(x * 0.021, z * 0.021) * 0.5 + 0.5);
  const yards = crags; // Finished with the bank mask once the sediment has been spread.
  if (paint) yardWear(world, yards);
  const camps = campWear();
  const top = new Uint8Array(n), underfoot = paint ? new Uint8Array(n) : top;
  const K = KIND_AT, w = new Float32Array(KIND_NAMES.length);
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const i = iz * N + ix, x = X0 + ix * CELL, z = Z0 + iz * CELL;
      const g = S[i * 4] / 255, f = S[i * 4 + 1] / 255, r = S[i * 4 + 2] / 255, v = S[i * 4 + 3] / 255;
      const h = H[i];
      const gx = (H[iz * N + Math.min(ix + 1, N - 1)] - H[iz * N + Math.max(ix - 1, 0)]) / (2 * CELL);
      const gz = (H[Math.min(iz + 1, NZ - 1) * N + ix] - H[Math.max(iz - 1, 0) * N + ix]) / (2 * CELL);
      const slope = Math.sqrt(gx * gx + gz * gz);
      // (a hollow or a knoll is a couple of metres under or over the mean about it)
      const hollow = Math.min(1, Math.max(0, (mean[i] - h) / 2.2)), knoll = Math.min(1, Math.max(0, (h - mean[i]) / 2.2));
      // (it falls toward -gradient: shaded when that is away from the sun)
      const shade = Math.min(1, Math.max(0, (gx * sunX + gz * sunZ) * 2.2));
      const P = pine[i], B = broad[i], cover = Math.min(1, P + B), pines = P / (P + B + 1e-3);
      const PW = pineWood[i], BW = broadWood[i], wood = PW + BW, pineShare = PW / (wood + 1e-3);
      const m1 = wide(ix, iz), m2 = mid(ix, iz), m3 = patch(ix, iz);
      w.fill(0);

      // bare ground: stones along a road, trodden earth where it is wholly bare, and at its thin edges and in the
      // meadow's bald patches no more than dry grass
      const shoulder = 1 - smooth(0.6, 3.4, road[i]);
      const bare = smooth(0.42, 0.7, v);
      w[K.stony] = v * shoulder;
      w[K.trodden] = v * (1 - shoulder) * bare;
      w[K.dry] = v * (1 - shoulder) * (1 - bare);
      if (w[K.trodden] > 0.01) {
        // A yard is not swept, nor dry all over. Small stones lie about it in drifts and gather along its edges,
        // where feet and wheels have pushed them; and there are darker places where the water stands after rain.
        const strewn = Math.max(smooth(0.05, 0.6, n2.noise(x * 0.07 + 9, z * 0.07 - 4)) * 0.45, (1 - smooth(0.62, 0.97, v)) * 0.65);
        const stood = smooth(0.2, 0.62, n3.noise(x * 0.085 - 31, z * 0.085 + 12)) * 0.6 * (1 - strewn);
        w[K.stony] += w[K.trodden] * strewn;
        w[K.earth] += w[K.trodden] * stood;
        w[K.trodden] *= 1 - strewn - stood;
      }
      if (works && (x - works.x) * (x - works.x) + (z - works.z) * (z - works.z) < 10000) {
        const hard = smooth(-0.25, 0.35, n2.noise(x * 0.05 + 40, z * 0.05 - 17)) * 0.75;
        w[K.stony] += w[K.trodden] * hard;
        w[K.trodden] *= 1 - hard;
      }

      // grass: three of them, by how wet the place is (a hollow is, a knoll is not, and a slow pattern of its own
      // over a hundred metres says the rest), drying toward the snow line
      const wet = 0.5 * (hollow - knoll) + 0.75 * m1 + 0.2 * m2;
      const high = smooth(SNOW.from - 28, SNOW.from - 4, toSnow(i));
      const lush = smooth(0.15, 0.5, wet - high), dry = smooth(0.15, 0.5, -wet + high * 1.3);
      let grass = g;
      // what stands over grass sheds on it: litter under the crown, thinning out through twiggy grass into the meadow
      const litter = smooth(0.3, 0.95, cover) * 0.78, twigs = smooth(0.04, 0.4, cover) * (1 - litter) * 0.65;
      w[K.needle] += grass * litter * pines;
      w[K.leaf] += grass * litter * (1 - pines);
      w[K.edge] += grass * twigs;
      grass *= 1 - litter - twigs;
      w[K.lush] += grass * lush;
      w[K.dry] += grass * dry;
      w[K.turf] += grass * Math.max(0, 1 - lush - dry);

      // forest floor: by what stands over it; where nothing does (a gap, the wood's edge) twiggy grass; moss on the
      // damp side of a hill and in hollows, and in the deepest of those bare dark earth
      const open = 1 - smooth(0.02, 0.16, wood);
      const floor = f * (1 - open);
      const dark = smooth(0.6, 1, hollow) * 0.7;
      const mossy = smooth(0.45, 0.9, hollow * 0.7 + shade * 0.45 + m3 * 0.45) * 0.8 * (1 - dark);
      w[K.edge] += f * open;
      w[K.earth] += floor * dark;
      w[K.moss] += floor * mossy;
      w[K.needle] += floor * (1 - dark - mossy) * pineShare;
      w[K.leaf] += floor * (1 - dark - mossy) * (1 - pineShare);

      // ROCK (see `mossyAt` above for which rock is where).
      const face = smooth(0.7, 1.0, slope), breaks = smooth(0.55, 0.9, slope), below = smooth(0, 0.9, mean[i] - h);
      // Right under a bare face, and nowhere else, what would be grass or litter is part scree. At the foot of a
      // mossy bank it is dark damp earth.
      const scree = smooth(0.12, 0.4, nearFace[i]) * below * (1 - face) * 0.5;
      const foot = smooth(0.06, 0.3, nearCrag[i]) * below * (1 - breaks) * 0.6;
      if (scree > 0.01 || foot > 0.01) {
        for (let k = 0; k < K.earth; k++) {
          w[K.stony] += w[k] * scree;
          w[K.earth] += w[k] * foot;
          w[k] *= 1 - scree - foot;
        }
      }
      // In the open and on the mountain: bare rock where it is a face (a face that is not sheer has grass on its
      // ledges, in patches), stony ground where it is not.
      const bareRock = r * (1 - mossyAt[i]);
      const ledge = (1 - smooth(0.95, 1.35, slope)) * smooth(0.05, 0.5, m1 * 0.6 + m2 * 0.5) * 0.55;
      w[K.rock] += bareRock * face * (1 - ledge);
      w[K.dry] += bareRock * face * ledge;
      w[K.stony] += bareRock * (1 - face);
      // In a wood and on the damp side of a hill: a bank is turf and litter on top, with moss, and mossy rock breaks
      // through it where it is steepest. Not a quarry: no stones lie about it.
      const bank = r * mossyAt[i], wooded = smooth(0.04, 0.25, wood), mossOn = 0.25 + 0.3 * m3;
      w[K.crag] += bank * breaks;
      w[K.moss] += bank * (1 - breaks) * mossOn;
      w[K.needle] += bank * (1 - breaks) * (1 - mossOn) * wooded * pineShare;
      w[K.leaf] += bank * (1 - breaks) * (1 - mossOn) * wooded * (1 - pineShare);
      w[K.turf] += bank * (1 - breaks) * (1 - mossOn) * (1 - wooded);

      // THE DESERT, as much of the point as the world says it is (`World.sand`: how much desert, and of it how much
      // beach, wet sand and cracked earth): its rock the canyon's layered red, its stones scree, and all else of it sand.
      if (sand && sand[i * 4] > 0) {
        const o = i * 4, d = sand[o] / 255, beachy = sand[o + 1] / 255, wetted = sand[o + 2] / 255, washed = sand[o + 3] / 255;
        w[K.canyon] += (w[K.rock] + w[K.crag]) * d;
        w[K.grit] += w[K.stony] * d;
        w[K.rock] *= 1 - d;
        w[K.crag] *= 1 - d;
        w[K.stony] *= 1 - d;
        let soft = 0;
        for (let k = 0; k < K.dune; k++) if (k !== K.rock && k !== K.crag && k !== K.stony) { soft += w[k] * d; w[k] *= 1 - d; }
        const rest = Math.max(0, 1 - beachy - wetted - washed);
        w[K.beach] += soft * beachy;
        w[K.wet] += soft * wetted;
        w[K.cracked] += soft * washed;
        w[K.dune] += soft * rest;
      }

      let sum = 0, best = 0;
      for (let k = 0; k < w.length; k++) {
        sum += w[k];
        if (w[k] > w[best]) best = k;
      }
      underfoot[i] = best;
      if (!paint) continue;

      const west = sand ? sand[i * 4] / 255 : 0;
      const bankFoot = below * (1 - face) * smooth(0.008, 0.22, nearFace[i] + nearCrag[i]);
      const pool = smooth(0.08, 1.65, mean[i] - h) * (1 - smooth(0.12, 0.65, slope));
      const woodland = smooth(0.025, 0.21, wood);
      const contact = Math.max(bankFoot, pool * 0.72);
      const root = roots[i * 4 + 2] / 255;
      weights[4][i * 4 + 2] = Math.round(255 * contact);
      weights[4][i * 4 + 3] = Math.round(255 * (west > 0 ? fines[i] : cover));

      // Sediment settles on low flats. Keep a veil of sand even over a dry wash.
      if (west > 0) {
        const crust = w[K.cracked] * (0.4 + 0.45 * pool) * (1 - smooth(0.08, 0.35, slope));
        const sandBed = w[K.dune] + w[K.cracked] - crust;
        const swept = smooth(0.02, 0.32, slope) * (0.48 - 0.29 * smooth(-0.1, 0.16, gx * 0.91 - gz * 0.41));
        const gravel = Math.min(0.92, 0.09 + swept + bankFoot * 0.65 + fines[i] * 0.24 + shoulder * 0.35);
        w[K.cracked] = crust;
        w[K.grit] += sandBed * gravel;
        w[K.dune] = sandBed * (1 - gravel);
      }
      const lowland = west === 0 && r < 0.1 && toSnow(i) < SNOW.from - 12;
      // A few birches on a gentle bank shed under their own crowns. The wide census
      // of neighbours only closes the gaps in a continuous stand.
      const openBank = west === 0 && wood < 0.42 && r < 0.44 && high < 1
        ? (1 - smooth(0.04, 0.52, cover)) * (1 - smooth(0.14, 0.42, wood)) *
          (1 - smooth(0.32, 0.62, slope + m2 * 0.07)) * (1 - smooth(0.03, 0.44, r)) * (1 - high)
        : 0;
      if (west < 1 && f > 0 && (wood < 0.21 || openBank > 0)) {
        const gap = Math.max(openBank * 0.92, (1 - cover) * (1 - woodland) * smooth(-0.5, 0.43, m2 + 0.4 * m1));
        const fringe = gap * (w[K.edge] + w[K.needle] + w[K.leaf]);
        w[K.edge] *= 1 - gap;
        w[K.needle] *= 1 - gap;
        w[K.leaf] *= 1 - gap;
        w[K.turf] += fringe;
      }
      // Needles survive between trees on a bank, even on the dry side of the ridge.
      // Keep the old sound, road shoulder, rock faces and western sand.
      if (west === 0 && woodland > 0 && slope > 0.06) {
        const shed = woodland * (1 - openBank) * smooth(0.06, 0.31, slope) * (1 - shoulder) * (1 - bare);
        const litter = shed * (w[K.lush] + w[K.turf] + w[K.dry] + w[K.edge]);
        for (let k = K.lush; k <= K.edge; k++) w[k] *= 1 - shed;
        const stone = smooth(0.24, 0.69, slope + m2 * 0.15) * 0.7;
        const moss = smooth(0.26, 0.81, m3 + 0.3 * shade + 0.2 * pool) * (1 - stone) * 0.75;
        w[K.stony] += litter * stone;
        w[K.moss] += litter * moss;
        w[K.needle] += litter * (1 - stone - moss) * pineShare;
        w[K.leaf] += litter * (1 - stone - moss) * (1 - pineShare);
      }
      if (lowland && (woodland > 0 || root > 0) && v < 0.42) {
        // The nearest crown decides whose litter lands here. Only the bottoms of runnels stay bare.
        const bed = w[K.needle] + w[K.leaf] + w[K.moss] + w[K.earth];
        const humus = w[K.earth] * smooth(0.32, 0.88, pool + 0.28 * below);
        const cushion = Math.max(root * 0.88, smooth(0.36, 0.88, shade * 0.60 + m3 * 0.43 + 0.31 * pool) * 0.74);
        const moss = Math.min(bed - humus, Math.max(w[K.moss] * 0.75, (bed - humus) * cushion));
        const pineBed = pineShare + (pines - pineShare) * cover * 0.92;
        w[K.earth] = humus;
        w[K.moss] = moss;
        w[K.needle] = (bed - moss - humus) * pineBed;
        w[K.leaf] = (bed - moss - humus) * (1 - pineBed);
      }
      const sod = w[K.lush] + w[K.turf] + w[K.dry];
      if (sod > 0) {
        const bareSpots = smooth(0.21, 0.48, m3 - 0.5 - m2 * 0.34) * (1 - pool);
        const wear = Math.max(smooth(0.06, 0.54, v) * 0.74, bareSpots * (lowland ? 0.58 : 0.74) * (1 - bare)) * (1 - shoulder);
        // Drainage biases which plants survive. Leave both kinds in the sward,
        // so the fine grain can pick out stems and clumps within a two-metre cell.
        const moisture = wet * 0.58 + pool * 0.35 + shade * 0.18 - high * 0.25 + 0.29 * m2 - 0.13 * knoll;
        const green = (lowland ? 0.61 : 0.8) * smooth(0.025, 0.5, moisture);
        const straw = lowland ? 0.21 + 0.42 * smooth(-0.30, 0.35, -moisture) : 0.13 + 0.66 * smooth(-0.04, 0.45, -moisture);
        const moss = lowland ? Math.max(0.78 * root, smooth(0.14, 0.55, wood + shade * 0.31) * green) : smooth(0.14, 0.55, wood + shade * 0.31 + 0.4 * pool) * green;
        const seed = sod * (1 - wear);
        w[K.trodden] += sod * wear;
        w[K.moss] += seed * moss;
        w[K.lush] = seed * Math.max(0, green - moss);
        w[K.dry] = seed * Math.min(straw, 1 - Math.max(green, moss));
        w[K.turf] = seed * Math.max(0, 1 - Math.max(green, moss) - straw);
      }
      if (lowland && (yards[i] > 0 || v > 0.32) && ix > 0 && ix < N - 1 && iz > 0 && iz < NZ - 1) {
        // Carry wear from a mapped track into its margins. Overlapping aprons fill the alley between doors.
        const near = Math.max(S[(i - 1) * 4 + 3], S[(i + 1) * 4 + 3], S[(i - N) * 4 + 3], S[(i + N) * 4 + 3]) / 255;
        const traffic = Math.max(smooth(0.26, 0.94, yards[i] + 0.24 * v), smooth(0.44, 0.88, v + 0.27 * near));
        const compact = traffic * (1 - shoulder * 0.77);
        const grit = 0.10 + 0.25 * (1 - traffic) + 0.13 * m3;
        let worn = 0;
        for (let k = K.lush; k <= K.stony; k++) {
          worn += w[k] * compact;
          w[k] *= 1 - compact;
        }
        w[K.trodden] += worn * (1 - grit);
        w[K.stony] += worn * grit;
      }
      // (a trader's yard, wherever it is: trodden to earth and grit, ragged at its edge)
      const stood = paint && camps.rows.has(iz) ? (camps.worn.get(i) ?? 0) : 0;
      if (stood > 0) {
        const bareness = smooth(0.3, 0.72, stood + 0.3 * n3.noise(x * 0.31, z * 0.31)) * 0.94, grit = 0.12 + 0.2 * m3;
        let gone = 0;
        for (let k = K.lush; k <= K.stony; k++) {
          gone += w[k] * bareness;
          w[k] *= 1 - bareness;
        }
        w[K.trodden] += gone * (1 - grit);
        w[K.stony] += gone * grit;
        // (and no grass in it, but for a tuft at the edge: what stands there goes by a map of its own)
        world.grass[i] = Math.round(world.grass[i] * Math.max(0, 1 - bareness * 1.12));
      }
      const to = 255 / (sum || 1);
      for (let k = 0; k < w.length; k++) {
        if (w[k] > w[best]) best = k;
        // (never under nothing: a hair below it is 255 in a byte, a spot of the wrong ground)
        weights[k >> 2][i * 4 + (k & 3)] = Math.max(0, Math.round(w[k] * to));
      }
      top[i] = best;
    }
  }
  return { weights, top, underfoot };
}
