// THE DESERT'S GROUND DRAWN FINER NEAR BY, WHERE IT BENDS (the owner, 2026-12-27, of the canyon: "looks jagged and doesnt
// look natural and smooth"). The map is a point every two metres, and a ledge that runs across that net at a slant came out
// as the teeth of a saw along its lip, its foot and its shadow. So a tile the eye is near is laid again: each square where
// the ground bends sharply as four, the points between on the curve through the points about them and never past them (a
// flat stays flat to its edge), cut along the ledge and not across it. What a body stands on is the net as it was: the two
// are a hand apart at a cliff's lip, and the same everywhere else.
//
// Made while the game runs, a tile at a time and a few rows of it a frame, as the land past the edge is (beyond.ts): for
// the whole map at the start it was fourteen seconds and 1.7 million points.
import * as THREE from 'three';
import { TILE_QUADS } from './ground-work';
import { CELL, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0, bunkerPlace, idx, seenGround, type World } from './worldgen';

/** how sharply the ground must bend for a square to be drawn as four (metres off the straight line, over a square), and how steep it must be there (rise over run) */
const BEND = 0.45, STEEP = 0.55;
/** a tile is laid finer from this near, and let go of past the second, metres; how long a frame may give to it, ms */
export const FINE_AT = [170, 230], A_FRAME = 1.2;

/** the desert's near tiles, each made as the eye comes near it, drawn in the ground's own paint in place of the net's */
export class NearGround {
  readonly group = new THREE.Group();
  /** the tiles drawn here now, and so not in the ground's one shape */
  readonly stands = new Set<THREE.BufferGeometry>();
  private meshes = new Map<THREE.BufferGeometry, THREE.Mesh | null>();
  private making: { tile: THREE.BufferGeometry; work: FineTile } | null = null;
  private net: { heights: Float32Array; open: Uint8Array | null } | null = null;

  constructor(private world: World, private paint: THREE.Material) {
    this.group.name = 'near ground';
  }

  /** @param tiles the ground's tiles, west of the desert's paint alone */
  update(tiles: readonly THREE.BufferGeometry[], eye: THREE.Vector3) {
    let next: THREE.BufferGeometry | null = null, best = FINE_AT[0];
    for (const t of tiles) {
      const d = t.boundingBox!.distanceToPoint(eye), m = this.meshes.get(t);
      if (m && d > FINE_AT[1]) {
        m.removeFromParent();
        m.geometry.dispose();
        this.meshes.delete(t);
        this.stands.delete(t);
      } else if (m === undefined && d < best) [best, next] = [d, t];
    }
    if (!this.making && next) {
      const b = next.boundingBox!;
      this.net ??= seenGround(this.world, bunkerPlace(this.world));
      this.making = { tile: next, work: new FineTile(this.net.heights, this.net.open, Math.round((b.min.x - WORLD_X0) / CELL), Math.round((b.min.z - WORLD_Z0) / CELL)) };
    }
    if (!this.making) return;
    const { tile, work } = this.making, till = performance.now() + A_FRAME;
    let geo: THREE.BufferGeometry | null | undefined;
    do geo = work.step(); while (geo === undefined && performance.now() < till);
    if (geo === undefined) return;
    this.making = null;
    if (!geo) return void this.meshes.set(tile, null);
    geo.boundingBox = tile.boundingBox;
    geo.boundingSphere = tile.boundingSphere;
    const m = new THREE.Mesh(geo, this.paint);
    m.name = 'near ground';
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.renderOrder = 5;
    this.meshes.set(tile, m);
    this.stands.add(tile);
    this.group.add(m);
  }
}

/** halfway between b and c on the curve through the four, never above or below the two */
const half = (a: number, b: number, c: number, d: number) => {
  const m = (9 * (b + c) - a - d) / 16;
  return b < c ? (m < b ? b : m > c ? c : m) : m < c ? c : m > b ? b : m;
};
/** a tile's own points by half squares across, and a margin of three each way for the slopes at its rim */
const Q = TILE_QUADS, M = 4, W = Q * 2 + 1 + M * 2;

/** One tile laid finer, a row at a time: `step` until it gives the shape (null: nothing in this tile bends). */
export class FineTile {
  private y = new Float32Array(W * W);
  private marked = new Uint8Array((Q + 2) * (Q + 2));
  private at = new Int32Array((Q * 2 + 1) * (Q * 2 + 1)).fill(-1);
  private pos: number[] = [];
  private nrm: number[] = [];
  private index: number[] = [];
  private row = -1;
  private any = false;

  /** @param x0 @param z0 the tile's first point on the net */
  constructor(private H: Float32Array, private open: Uint8Array | null, private x0: number, private z0: number) {}

  private h(x: number, z: number) {
    return this.H[idx(x < 0 ? 0 : x >= WORLD_NX ? WORLD_NX - 1 : x, z < 0 ? 0 : z >= WORLD_NZ ? WORLD_NZ - 1 : z)];
  }
  /** the squares that bend: marked with those beside them, but none on the tile's rim (the next tile is the net's there) nor by a square that is not the ground's to draw */
  private mark() {
    const { x0, z0 } = this, rise = STEEP * 2 * CELL, S = Q + 2;
    for (let z = 0; z <= Q; z++) for (let x = 0; x <= Q; x++) {
      const X = x0 + x, Z = z0 + z, c = this.h(X, Z), l = this.h(X - 1, Z), r = this.h(X + 1, Z), u = this.h(X, Z - 1), d = this.h(X, Z + 1);
      if (Math.max(Math.abs(l + r - 2 * c), Math.abs(u + d - 2 * c)) < BEND || Math.max(Math.abs(r - l), Math.abs(d - u)) < rise) continue;
      this.any = true;
      for (let b = Math.max(0, z - 2); b <= Math.min(Q - 1, z + 1); b++) for (let a = Math.max(0, x - 2); a <= Math.min(Q - 1, x + 1); a++) this.marked[b * S + a] = 1;
    }
    const open = this.open;
    if (open && this.any) for (let z = 0; z < Q; z++) for (let x = 0; x < Q; x++) if (open[idx(x0 + x, z0 + z)]) for (let b = Math.max(0, z - 1); b <= z + 1; b++) for (let a = Math.max(0, x - 1); a <= x + 1; a++) this.marked[b * S + a] = 0;
  }
  /** the heights by half squares */
  private heights() {
    const { y, x0, z0 } = this;
    // (the net's own rows with the points between, then the rows between those)
    for (let v = 0; v < W; v += 2) for (let u = 0; u < W; u++) {
      const X = x0 + ((u - M) >> 1), Z = z0 + ((v - M) >> 1);
      y[v * W + u] = u & 1 ? half(this.h(X - 1, Z), this.h(X, Z), this.h(X + 1, Z), this.h(X + 2, Z)) : this.h(X, Z);
    }
    for (let v = 3; v < W - 3; v += 2) for (let u = 0; u < W; u++) y[v * W + u] = half(y[(v - 3) * W + u], y[(v - 1) * W + u], y[(v + 1) * W + u], y[(v + 3) * W + u]);
  }
  private point(u: number, v: number): number {
    const key = v * (Q * 2 + 1) + u, had = this.at[key];
    if (had >= 0) return had;
    const { y, x0, z0 } = this, S = Q + 2, c = (v + M) * W + u + M;
    const a = (u - 1) >> 1, b = u >> 1, e = (v - 1) >> 1, f = v >> 1;
    // (where finer ground meets the net it is the net: the line between the two corners, and their light)
    const inside = u > 0 && v > 0 && u < Q * 2 && v < Q * 2 && this.marked[e * S + a] && this.marked[e * S + b] && this.marked[f * S + a] && this.marked[f * S + b];
    const du = inside ? 1 : 2, mid = !inside && (u & 1 || v & 1);
    let h: number, nx: number, nz: number;
    if (mid) {
      const p = c - (u & 1) - (v & 1) * W, q = c + (u & 1) + (v & 1) * W;
      h = (y[p] + y[q]) / 2;
      nx = (y[p - 2] - y[p + 2] + y[q - 2] - y[q + 2]) / 2;
      nz = (y[p - 2 * W] - y[p + 2 * W] + y[q - 2 * W] - y[q + 2 * W]) / 2;
    } else {
      h = y[c];
      nx = (y[c - du] - y[c + du]) * (2 / du);
      nz = (y[c - du * W] - y[c + du * W]) * (2 / du);
    }
    const l = Math.hypot(nx, 2 * CELL, nz), n = this.pos.length / 3;
    this.pos.push(WORLD_X0 + x0 * CELL + (u * CELL) / 2, h, WORLD_Z0 + z0 * CELL + (v * CELL) / 2);
    this.nrm.push(nx / l, (2 * CELL) / l, nz / l);
    return (this.at[key] = n);
  }

  /** a row more of it: the shape when it is done, null if nothing in it bends, undefined while there is more to do */
  step(): THREE.BufferGeometry | null | undefined {
    if (this.row < 0) {
      this.mark();
      if (!this.any) return null;
      this.heights();
      this.row = 0;
      return undefined;
    }
    const z = this.row++, { index, y, open } = this;
    for (let x = 0; x < Q; x++) {
      if (open && open[idx(this.x0 + x, this.z0 + z)]) continue;
      if (!this.marked[z * (Q + 2) + x]) {
        const a = this.point(x * 2, z * 2), b = this.point(x * 2 + 2, z * 2), c = this.point(x * 2, z * 2 + 2);
        index.push(a, c, b, b, c, this.point(x * 2 + 2, z * 2 + 2));
        continue;
      }
      for (let v = z * 2; v < z * 2 + 2; v++) for (let u = x * 2; u < x * 2 + 2; u++) {
        const a = this.point(u, v), b = this.point(u + 1, v), c = this.point(u, v + 1), d = this.point(u + 1, v + 1), k = (v + M) * W + u + M;
        // (cut from corner to corner along the ledge, not across it)
        if (Math.abs(y[k] - y[k + W + 1]) < Math.abs(y[k + 1] - y[k + W])) index.push(a, c, d, a, d, b);
        else index.push(a, c, b, b, c, d);
      }
    }
    if (this.row < Q) return undefined;
    const geo = new THREE.BufferGeometry(), n = new Int16Array((this.nrm.length / 3) * 4);
    for (let i = 0, k = 0; i < this.nrm.length; i += 3, k += 4) for (let j = 0; j < 3; j++) n[k + j] = this.nrm[i + j] * 32767;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(n, 4, true));
    geo.setIndex(new THREE.BufferAttribute(this.pos.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
    return geo;
  }
}
