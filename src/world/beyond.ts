// THE LAND PAST THE MAP'S EDGE (the owner, 2026-12-27, flying at the south edge of the desert: "i dont like how off the
// map it looks ugly like in the picture"). The ground stopped at a line with the haze's blue under it, and the sea with
// it. The country goes on now, as far as it can be seen: nobody can walk there (the four walls of game.ts are where they
// were), nothing stands on it but trees, and nothing of it is a rule.
//
// It is the map's own ground turned over at its edge, so its paint is the ground's own, read from the same pictures (the
// shaders fold a place out there back onto the map: FOLD_GLSL). Turned over plainly, every slope that runs off the map
// would meet its likeness in a straight crease 4.6 km long: near the edge the ground instead goes on the way it was going
// (`carry` metres of that), and further out slow hills of its own are laid over it, so that it is nobody's mirror.
//
// Made a piece at a time as the eye comes within sight of it, the nearest first: no part of the loading, and somebody
// who never goes near an edge never has any of it.
import * as THREE from 'three';
import { Simplex, clamp, smoothstep } from '../core/noise';
import { CRAG, cragHeight, cragged, massif } from './worldgen/crags';
import { SEA_LEVEL, WORLD_X0, WORLD_X1, WORLD_Z0, WORLD_Z1, heightAt, slopeAt, type Instance, type World } from './worldgen';

/**
 * `out`, how far it goes (past the longest draw distance); `carry`, within how many metres of the edge the ground goes on
 * the way it was going; `hills`, metres from the edge its own hills begin and stand whole, how high and how broad; `range`, the
 * mountains behind them.
 */
export const BEYOND = { out: 1536, carry: 170, hills: { from: 60, full: 380, high: 26, broad: 520 }, range: { from: 40, full: 900, high: 420 } };

/** a place past the edge folded back onto the map, for the ground's shaders: uv (0..1 on the map) in, uv on the map out */
export const FOLD_GLSL = 'splatUv = 1.0 - abs(1.0 - abs(splatUv));';

const slow = new Simplex(6011);

/**
 * The mountain's crags go on past its edge (worldgen/crags.ts): the ground going on the way it was going made smooth heaps
 * a hundred metres high of the last slope. None over the desert, whose rims are its own.
 * @param h how high the ground is there @param d how far past the edge
 */
const crags = (x: number, z: number, h: number, d: number) => {
  const much = cragHeight(h) * smoothstep(0, 60, d) * smoothstep(-2100, -1700, x);
  // (the higher the smooth heap, the deeper it is cut: the last slope carried on stood a hundred metres over the map's own tops)
  return much > 0 ? much * (0.75 * CRAG.high + 0.5 * clamp(h - 185, 0, 90) * (1 - smoothstep(90, 360, d))) * cragged(x, z, 4) : 0;
};

/** how far a place is past the map's edge, across and down (0 on it; the west is sea, and no land goes on there) */
const past = (x: number, z: number) => [Math.max(0, x - WORLD_X1), Math.max(0, z - WORLD_Z1, WORLD_Z0 - z)] as const;

/** the ground's height anywhere: the map's own on it, and the land beyond's past its edge */
export function landAt(heights: Float32Array, x: number, z: number): number {
  const [dx, dz] = past(x, z);
  if (!dx && !dz) return heightAt(heights, x, z);
  // (down first, then across: in a corner both)
  const down = (px: number) => {
    if (!dz) return heightAt(heights, px, z);
    const edge = z > 0 ? WORLD_Z1 : WORLD_Z0, over = heightAt(heights, px, 2 * edge - z);
    return over + 2 * (heightAt(heights, px, edge) - over) * (1 - smoothstep(0, BEYOND.carry, dz));
  };
  let h = down(x);
  if (dx) {
    const over = down(2 * WORLD_X1 - x);
    h = over + 2 * (down(WORLD_X1) - over) * (1 - smoothstep(0, BEYOND.carry, dx));
  }
  const H = BEYOND.hills, d = Math.hypot(dx, dz);
  // (a mountain that runs off the map goes on up behind its edge. Folded over it fell away again a hundred metres out, and
  // every shoulder of it was a smooth round heap on the skyline)
  const ex = Math.min(x, WORLD_X1), ez = clamp(z, WORLD_Z0, WORLD_Z1), w = 0.45 * d + 12, ax = dz > dx ? w : 0, az = dz > dx ? 0 : w;
  let edge = 0;
  for (const k of [-1, -0.5, 0, 0.5, 1]) edge += heightAt(heights, Math.min(ex + k * ax, WORLD_X1), clamp(ez + k * az, WORLD_Z0, WORLD_Z1)) / 5;
  const climbs = smoothstep(95, 175, edge) * smoothstep(-2100, -1700, x);
  if (climbs > 0) { const up = edge + 0.16 * Math.min(d, 700), k = 30, over = (h - up) / k; h += climbs * (up + k * Math.log1p(Math.exp(clamp(over, -20, 20))) - h) * smoothstep(0, 90, d); }
  h += crags(x, z, h, d);
  if (d <= H.from) return h;
  // (the mountains the valley lies among: what is under them is still the map's likeness, and a range is what is seen)
  const R = BEYOND.range, far = smoothstep(R.from, R.full, d) * smoothstep(-2300, -1500, x);
  if (far > 0) h += far * R.high * (massif(x, z) - 0.55) * smoothstep(SEA_LEVEL + 1, SEA_LEVEL + 14, h);
  // (none of it in the sea or on the beach: the coast runs on)
  const dry = smoothstep(SEA_LEVEL + 1, SEA_LEVEL + 14, h);
  return h + dry * smoothstep(H.from, H.full, d) * H.high * slow.fbm(x / H.broad, z / H.broad, 3);
}

/** the trees of the land beyond: the map's own turned over with its ground, out to `far` metres past the edge */
export function treesBeyond(world: World, far: number): Instance[] {
  const out: Instance[] = [], at = (t: Instance, x: number, z: number) => {
    if (slopeAt(world.heights, t.x, t.z) > 1.2) return;
    // (nor on a crag that is only out there)
    if (Math.hypot(landAt(world.surface, x + 3, z) - landAt(world.surface, x - 3, z), landAt(world.surface, x, z + 3) - landAt(world.surface, x, z - 3)) > 8) return;
    // (another tree's turn and a little other size: no two either side of the edge are the same tree seen twice)
    const turn = Math.abs(Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453) % 1;
    out.push({ kind: t.kind, x, y: landAt(world.surface, x, z) - 0.25, z, rot: t.rot + 1 + 4 * turn, scale: t.scale * (0.9 + 0.2 * turn) });
  };
  for (const t of world.trees) {
    const e = 2 * WORLD_X1 - t.x, east = e - WORLD_X1 < far;
    if (east) at(t, e, t.z);
    for (const edge of [WORLD_Z0, WORLD_Z1]) {
      const z = 2 * edge - t.z;
      if (Math.abs(z - edge) >= far) continue;
      at(t, t.x, z);
      if (east) at(t, e, z);
    }
  }
  return out;
}

interface Piece { x0: number; z0: number; w: number; n: number; mid: THREE.Vector3; mesh: THREE.Mesh | null }

/** the pieces the land beyond is laid in: 2 m squares along the edge as the map's own are, and broader ones further out */
function pieces(): Piece[] {
  const out: Piece[] = [];
  const lay = (x0: number, x1: number, z0: number, z1: number, w: number, step: number) => {
    for (let z = z0; z < z1; z += w) for (let x = x0; x < x1; x += w) out.push({ x0: x, z0: z, w, n: w / step, mid: new THREE.Vector3(x + w / 2, 0, z + w / 2), mesh: null });
  };
  // (rows of them by how far out: from, to, how big a piece, how big its squares)
  for (const [a, b, w, step] of [[0, 128, 128, 2], [128, 384, 256, 8], [384, BEYOND.out, 384, 16]] as const) {
    lay(WORLD_X0, WORLD_X1, WORLD_Z0 - b, WORLD_Z0 - a, w, step);
    lay(WORLD_X0, WORLD_X1, WORLD_Z1 + a, WORLD_Z1 + b, w, step);
    lay(WORLD_X1 + a, WORLD_X1 + b, WORLD_Z0, WORLD_Z1, w, step);
  }
  for (const z of [WORLD_Z0 - BEYOND.out, WORLD_Z1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const z0 = z + j * 384, near = i === 0 && (z < 0 ? j === 3 : j === 0);
    lay(WORLD_X1 + i * 384, WORLD_X1 + (i + 1) * 384, z0, z0 + 384, 384, near ? 4 : 16);
  }
  return out;
}

export class Beyond {
  readonly group = new THREE.Group();
  private pieces = pieces();
  private index = new Map<number, THREE.BufferAttribute>();

  /** `surface`: the world's ground as it is drawn; `paint`: the ground's own */
  constructor(private surface: Float32Array, private paint: THREE.Material) {
    this.group.name = 'beyond';
  }

  /** What of it is within `far` metres of the eye: one piece not made yet is made, the nearest, and those out of reach are not drawn. */
  update(eye: THREE.Vector3, far: number) {
    let next: Piece | null = null, best = far + 60;
    for (const p of this.pieces) {
      const h = p.w / 2, d = Math.hypot(Math.max(0, Math.abs(eye.x - p.mid.x) - h), Math.max(0, Math.abs(eye.z - p.mid.z) - h));
      if (p.mesh) p.mesh.visible = d < far;
      else if (d < best) { best = d; next = p; }
    }
    if (next) this.group.add((next.mesh = this.make(next)));
    return !next;
  }

  /** the triangles of a piece of n by n squares, and the skirt round it that covers the cracks between fine pieces and coarse */
  private triangles(n: number) {
    let at = this.index.get(n);
    if (at) return at;
    const s = n + 1, k: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * s + i;
      k.push(a, a + s, a + 1, a + 1, a + s, a + s + 1);
    }
    // (the skirt's corners come after the piece's own, side by side; seen from either side)
    const rim: ((q: number) => number)[] = [(q) => q, (q) => n * s + q, (q) => q * s, (q) => q * s + n];
    rim.forEach((edge, side) => {
      for (let q = 0; q < n; q++) {
        const a = edge(q), b = edge(q + 1), c = s * s + side * s + q, d = c + 1;
        k.push(a, b, c, b, d, c, a, c, b, b, c, d);
      }
    });
    this.index.set(n, (at = new THREE.BufferAttribute(new Uint16Array(k), 1)));
    return at;
  }

  private make(p: Piece): THREE.Mesh {
    const { n } = p, step = p.w / n, s = n + 1, g = s + 2, all = s * s + 4 * s;
    // (a row more on every side, for the slopes at its rim)
    const H = new Float32Array(g * g);
    for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) H[j * g + i] = landAt(this.surface, p.x0 + (i - 1) * step, p.z0 + (j - 1) * step);
    const pos = new Float32Array(all * 3), nrm = new Int16Array(all * 4), drop = 1 + step * 0.8;
    let lo = Infinity, hi = -Infinity;
    const put = (at: number, i: number, j: number, down: number) => {
      const c = (j + 1) * g + i + 1, nx = H[c - 1] - H[c + 1], nz = H[c - g] - H[c + g], ny = 2 * step, l = 32767 / Math.hypot(nx, ny, nz);
      pos[at * 3] = p.x0 + i * step;
      pos[at * 3 + 1] = H[c] - down;
      pos[at * 3 + 2] = p.z0 + j * step;
      nrm[at * 4] = nx * l;
      nrm[at * 4 + 1] = ny * l;
      nrm[at * 4 + 2] = nz * l;
      lo = Math.min(lo, H[c] - down);
      hi = Math.max(hi, H[c]);
    };
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) put(j * s + i, i, j, 0);
    for (let q = 0; q < s; q++) {
      put(s * s + q, q, 0, drop);
      put(s * s + s + q, q, n, drop);
      put(s * s + 2 * s + q, 0, q, drop);
      put(s * s + 3 * s + q, n, q, drop);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
    geo.setIndex(this.triangles(n));
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(p.x0, lo, p.z0), new THREE.Vector3(p.x0 + p.w, hi, p.z0 + p.w));
    geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(geo, this.paint);
    m.name = 'beyond';
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    // (after everything else that is opaque, as the ground is)
    m.renderOrder = 5;
    return m;
  }
}

/** the sea's depth past the edge as on it */
export const depthBeyond = (surface: Float32Array) => (x: number, z: number) => SEA_LEVEL - landAt(surface, clamp(x, WORLD_X0, WORLD_X1), z);
