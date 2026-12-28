// WHAT THE GROUND IS RECKONED FROM THE MAP, with nothing of the page in it: its corners and triangles, the kinds of ground
// at each point (ground.ts), the snow's picture and the grass the snow thins. It was three and a half seconds of the
// loading screen; the map's own worker does it now as soon as it has handed the map over (world.worker.ts), while the
// page makes the sky and plans the houses. Whoever has no such worker (a phone, a page of its own) calls it where it was.
import { DataUtils } from 'three';
import type { RockPiece } from '../sim/pass';
import { layGround, type Ground } from './ground';
import type { Waves } from './ocean-waves';
import { packSnowShelter, snowNet, snowPicture, snowThinsGrass, tellSnow, type SnowPicture } from './snow';
import { CELL, SQUARE_HALF, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0, bunkerPlace, idx, seenGround, type World } from './worldgen';

/** a tile of the ground: its place among the tiles, where its triangles are in the one list (at each fineness it is laid in), and how high it stands */
export interface Tile { i: number; j: number; x0: number; z0: number; x1: number; z1: number; lo: number; hi: number; snowTop: number; lods: [number, number][] }
export interface GroundWork {
  pos: Float32Array;
  nrm: Float32Array;
  /** how each square of the net leans, its rise to the east and to the south for a metre, as half floats: what the desert's paint reads its steepness from (`groundLean`, ground-paint.ts) */
  lean: Uint16Array;
  index: Uint32Array;
  tiles: Tile[];
  /** the world's grass as the snow leaves it */
  grass: Uint8Array;
  ground: Ground;
  snow: SnowPicture | null;
  more?: GroundMore;
}
/**
 * What else is reckoned from the map alone and wanted later in the start, made by the same worker while the page plans the
 * houses: a second and more of the page's own time (2026-12-27). Whoever has none of it makes it where it is wanted.
 */
export interface GroundMore {
  /** what lies strewn, and where (strewn-map.ts) */
  strewn: Uint8Array<ArrayBuffer>;
  /** the canyon country's rocks (outcrops.ts) */
  outcrops: RockPiece[];
  /** the picture the water's waves are drawn from (ocean-waves.ts) */
  waves: Waves;
}

/** quads along one side of a ground tile */
export const TILE_QUADS = 64;

/**
 * FAR GROUND DRAWN COARSER, in the west (2026-10-16). The ground west of the square is 288 tiles more, and looked at
 * from the village it was 0.9 million triangles more a frame, nearly all of them over a kilometre off, where a 2 m
 * square is a pixel. So each of its tiles is also laid with squares of 4 m and of 8 m (`COARSE_AT` says from how far),
 * its edges kept at 2 m whatever its middle is, so that tiles of any fineness meet without a crack. Its corners are
 * the net's own points and keep their normals: from far off it is lit as it was. The square's tiles are as they were.
 */
export const COARSE_AT = [400, 800];

/**
 * A tile's triangles with squares of `s` samples (2 or 4) inside and the net's own along its four edges: the middle
 * in squares of `s`, and between it and each edge a strip zipped from the edge's points to the middle's. `v(i, j)` is
 * the net's number of the tile's point (i, j); each triangle goes to `put` turned as the fine ground's are.
 */
export function coarseTile(q: number, s: number, v: (i: number, j: number) => number, put: (a: number, b: number, c: number) => void) {
  const tri = (p: [number, number], r: [number, number], t: [number, number]) => {
    const area = (r[0] - p[0]) * (t[1] - p[1]) - (r[1] - p[1]) * (t[0] - p[0]);
    if (area === 0) return;
    // (the fine ground's (a, c, b) has a turn less than nothing in (i, j): every one is laid so)
    if (area < 0) put(v(...p), v(...r), v(...t));
    else put(v(...p), v(...t), v(...r));
  };
  for (let j = s; j < q - s; j += s) for (let i = s; i < q - s; i += s) {
    tri([i, j], [i, j + s], [i + s, j]);
    tri([i + s, j], [i, j + s], [i + s, j + s]);
  }
  // (each strip: the edge's points, and the middle's nearest row of them, both along the strip from one corner to the other)
  const zip = (outer: [number, number][], inner: [number, number][], along: (p: [number, number]) => number) => {
    let a = 0, b = 0;
    while (a < outer.length - 1 || b < inner.length - 1) {
      if (b === inner.length - 1 || (a < outer.length - 1 && along(outer[a + 1]) <= along(inner[b + 1]))) tri(outer[a], outer[++a], inner[b]);
      else tri(outer[a], inner[++b], inner[b - 1]);
    }
  };
  const line = (n: number, f: (k: number) => [number, number]) => Array.from({ length: n }, (_, k) => f(k));
  const fine = q + 1, mid = (q - 2 * s) / s + 1;
  zip(line(fine, (k) => [k, 0]), line(mid, (k) => [s + k * s, s]), (p) => p[0]);
  zip(line(fine, (k) => [k, q]), line(mid, (k) => [s + k * s, q - s]), (p) => p[0]);
  zip(line(fine, (k) => [0, k]), line(mid, (k) => [s, s + k * s]), (p) => p[1]);
  zip(line(fine, (k) => [q, k]), line(mid, (k) => [q - s, s + k * s]), (p) => p[1]);
}

/** tiles across and down */
export const TILES_X = Math.ceil((WORLD_NX - 1) / TILE_QUADS), TILES_Z = Math.ceil((WORLD_NZ - 1) / TILE_QUADS);

/** `paint`: with the kinds' weights and the snow's picture, for the paint as it is now; `only`: see Terrain.only */
export function groundWork(world: World, paint: boolean, only: ((x0: number, z0: number, x1: number, z1: number) => boolean) | null = null): GroundWork {
  const NX = WORLD_NX, NZ = WORLD_NZ, X0 = WORLD_X0, Z0 = WORLD_Z0;
  tellSnow(world);
  snowThinsGrass(world);
  // --- geometry (diagonal matches parry's heightfield triangulation)
  // What is DRAWN is not everywhere what is stood on (`heights`, which the collider below is made from): over
  // the fort's passage the ground is let down, and it is drawn where it was before that, with nothing laid over
  // it; and a few squares are not drawn at all (a hatch's stairwell opens in them, or they are inside the fort's
  // own stone). See `seenGround`.
  // (`lifted`: how much higher each point of the net is reckoned to stand for the snow; nothing in a world with no snowy place)
  const lifted = snowNet(world), { heights: drawn, open } = seenGround(world, bunkerPlace(world));
  const pos = new Float32Array(NX * NZ * 3);
  const nrm = new Float32Array(NX * NZ * 3);
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const i = idx(ix, iz);
      pos[i * 3] = X0 + ix * CELL;
      pos[i * 3 + 1] = drawn[i];
      pos[i * 3 + 2] = Z0 + iz * CELL;
      const hl = drawn[idx(Math.max(ix - 1, 0), iz)];
      const hr = drawn[idx(Math.min(ix + 1, NX - 1), iz)];
      const hd = drawn[idx(ix, Math.max(iz - 1, 0))];
      const hu = drawn[idx(ix, Math.min(iz + 1, NZ - 1))];
      const nx = hl - hr, ny = 2 * CELL, nz = hd - hu;
      const l = Math.hypot(nx, ny, nz);
      nrm[i * 3] = nx / l;
      nrm[i * 3 + 1] = ny / l;
      nrm[i * 3 + 2] = nz / l;
    }
  }
  const lean = new Uint16Array(paint ? NX * NZ * 2 : 0);
  if (paint) for (let iz = 0; iz < NZ - 1; iz++) for (let ix = 0; ix < NX - 1; ix++) {
    const i = idx(ix, iz), a = drawn[i], b = drawn[i + 1], c = drawn[i + NX], d = drawn[i + NX + 1];
    lean[i * 2] = DataUtils.toHalfFloat((b + d - a - c) / (2 * CELL));
    lean[i * 2 + 1] = DataUtils.toHalfFloat((c + d - a - b) / (2 * CELL));
  }
  // The ground is cut into tiles that share one set of vertices. Each tile is culled on
  // its own, by the camera and by every shadow cascade. As a single piece all 524 000
  // triangles were drawn four times a frame, whichever way you looked.
  const tiles: Tile[] = [];
  // (Every tile's triangles are in one list, laid so that each tile, each two by two of them and each four by four
  // is a run of it: a run is drawn at one go wherever all of it is in sight (see `update`), with nothing kept twice.)
  const sideX = TILES_X, sideZ = TILES_Z, laid: [number, number][] = [];
  for (let bz = 0; bz < sideZ; bz += 4) for (let bx = 0; bx < sideX; bx += 4)
    for (let sz = bz; sz < Math.min(bz + 4, sideZ); sz += 2) for (let sx = bx; sx < Math.min(bx + 4, sideX); sx += 2)
      for (let tz = sz; tz < Math.min(sz + 2, sideZ); tz++) for (let tx = sx; tx < Math.min(sx + 2, sideX); tx++) laid.push([tx, tz]);
  const index = new Uint32Array((NX - 1) * (NZ - 1) * 6);
  let k = 0;
  for (const [i, j] of laid) {
    const tx = i * TILE_QUADS, tz = j * TILE_QUADS;
    const x1 = Math.min(tx + TILE_QUADS, NX - 1), z1 = Math.min(tz + TILE_QUADS, NZ - 1);
    if (only && !only(X0 + tx * CELL, Z0 + tz * CELL, X0 + x1 * CELL, Z0 + z1 * CELL)) continue;
    const from = k;
    let lo = Infinity, hi = -Infinity, snowTop = -Infinity;
    for (let iz = tz; iz < z1; iz++) {
      for (let ix = tx; ix < x1; ix++) {
        const a = idx(ix, iz), b = idx(ix + 1, iz), c = idx(ix, iz + 1), d = idx(ix + 1, iz + 1);
        lo = Math.min(lo, drawn[a], drawn[b], drawn[c], drawn[d]);
        hi = Math.max(hi, drawn[a], drawn[b], drawn[c], drawn[d]);
        if (lifted) snowTop = Math.max(snowTop, drawn[a] + lifted[a], drawn[d] + lifted[d]);
        // (a square that is not the ground's to draw: see `seenGround`)
        if (open && open[a]) continue;
        // triangles (a, c, b) and (b, c, d): diagonal b-c, counter-clockwise from above
        index[k++] = a; index[k++] = c; index[k++] = b;
        index[k++] = b; index[k++] = c; index[k++] = d;
      }
    }
    // (the highest the tile is reckoned to stand by the snow: its own top, or more where snow lies by place)
    tiles.push({ i, j, x0: X0 + tx * CELL, z0: Z0 + tz * CELL, x1: X0 + x1 * CELL, z1: Z0 + z1 * CELL, lo, hi, snowTop: Math.max(hi, snowTop), lods: [[from, k - from]] });
  }
  // (the west's tiles laid again, coarser, after all of them: see COARSE_AT. In the same order, so that a run of
  // them is a run of each; each tile's `lods` says where each of its three is)
  const west = tiles.filter((t) => X0 + (t.i + 1) * TILE_QUADS * CELL <= -SQUARE_HALF);
  const per = (s: number) => { let n = 0; coarseTile(TILE_QUADS, s, () => 0, () => n++); return n * 3; };
  const all = new Uint32Array(k + west.length * (per(2) + per(4)));
  all.set(index.subarray(0, k));
  for (const s of [2, 4]) for (const t of west) {
    const tx = t.i * TILE_QUADS, tz = t.j * TILE_QUADS, from = k;
    coarseTile(TILE_QUADS, s, (a, b) => idx(tx + a, tz + b), (a, b, c) => { all[k++] = a; all[k++] = b; all[k++] = c; });
    t.lods.push([from, k - from]);
  }
  const ground = layGround(world, paint);
  // Underfoot and the dominant material were settled before packing the display channels.
  if (paint) packSnowShelter(world, ground.weights[3]);
  return { pos, nrm, lean, index: all, tiles, grass: world.grass, ground, snow: paint ? snowPicture(world) : null };
}
