import type RAPIER from '@dimforge/rapier3d-compat';

type P = { x: number; y: number; z: number };
type Q = { x: number; y: number; z: number; w: number };

/** a shape's triangles as they lie in its model: x, y, z a point, three points' numbers a triangle */
export interface Net { at: ArrayLike<number>; index: ArrayLike<number> }

/** something solid that is not made yet: where it is, how far it reaches from there, what makes it, and whether a line truly meets it */
interface Waiting { x: number; y: number; z: number; r: number; make: () => RAPIER.Collider; meets?: (from: P, dir: P, len: number) => boolean }

/**
 * What is within NEAR of the eye is made, the nearest first: one a frame where it is close enough to be walked into
 * (SOON), and otherwise one every so many frames; what is UNDERFOOT where somebody is stood, before they are. Metres.
 */
const NEAR = 110, SOON = 40, EVERY = 6, UNDERFOOT = 24;
/** they are kept by squares of this side, so that a glance along the ground does not go through every one on the map */
const CELL = 64;
const keyOf = (cx: number, cz: number) => (cx + 4096) * 8192 + cz + 4096;

/**
 * Solid shapes made when they are wanted and not before the first frame (2026-12-27). The map's 1,231 boulders are each
 * solid as a net of a few thousand triangles, 6 ms of sorting apiece in the physics' engine: 7.5 s of the loading screen,
 * for boulders nearly all of which stand where nobody is. Nobody can tell which are made: a ray that meets one still
 * waiting makes it and is asked of it (Physics.raycast), and whatever is near the eye is made before anybody walks into it.
 *
 * What is far off is left unmade. (It was made too, one every fifth frame: 6 ms more on every fifth frame for the first
 * two minutes, felt as a flutter. And a shot made every boulder it passed within reach of, several in the one frame: now
 * the line is tried against the boulder's own triangles first, a fiftieth of the work, and only one it meets is made.)
 */
export class SolidLater {
  private cells = new Map<number, Waiting[]>();
  private frames = 0;
  /** how far the widest of them reaches */
  private widest = 0;
  left = 0;
  /** made since the world's last step: the engine's own queries do not see them until the next (they are asked one by one) */
  readonly fresh: RAPIER.Collider[] = [];

  add(at: P, r: number, make: () => RAPIER.Collider, meets?: Waiting['meets']) {
    const key = keyOf(Math.floor(at.x / CELL), Math.floor(at.z / CELL)), list = this.cells.get(key);
    const w: Waiting = { x: at.x, y: at.y, z: at.z, r, make, meets };
    if (list) list.push(w);
    else this.cells.set(key, [w]);
    this.widest = Math.max(this.widest, r);
    this.left++;
  }

  private take(list: Waiting[], i: number) {
    const w = list[i], last = list.pop()!;
    if (last !== w) list[i] = last;
    this.left--;
    this.fresh.push(w.make());
  }

  /** whatever still waits that a line meets, made */
  met(from: P, dir: P, len: number) {
    const tx = from.x + dir.x * len, tz = from.z + dir.z * len, r = this.widest;
    const x0 = Math.floor((Math.min(from.x, tx) - r) / CELL), x1 = Math.floor((Math.max(from.x, tx) + r) / CELL);
    const z0 = Math.floor((Math.min(from.z, tz) - r) / CELL), z1 = Math.floor((Math.max(from.z, tz) + r) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const list = this.cells.get(keyOf(cx, cz));
      if (!list) continue;
      for (let i = list.length - 1; i >= 0; i--) {
        const w = list[i], dx = w.x - from.x, dy = w.y - from.y, dz = w.z - from.z;
        const t = Math.max(0, Math.min(len, dx * dir.x + dy * dir.y + dz * dir.z)), ex = dx - dir.x * t, ey = dy - dir.y * t, ez = dz - dir.z * t;
        if (ex * ex + ey * ey + ez * ez > w.r * w.r || (w.meets && !w.meets(from, dir, len))) continue;
        this.take(list, i);
      }
    }
  }

  /** every one of them, wherever it is (the server's walls are written out of them: scripts/solid-bake.page.js) */
  all() {
    for (const list of this.cells.values()) while (list.length) this.take(list, list.length - 1);
  }

  /** all that stands about a place, made now: somebody is to stand there */
  about(x: number, z: number, within = UNDERFOOT) {
    const far = within + this.widest;
    for (let cx = Math.floor((x - far) / CELL); cx <= Math.floor((x + far) / CELL); cx++) for (let cz = Math.floor((z - far) / CELL); cz <= Math.floor((z + far) / CELL); cz++) {
      const list = this.cells.get(keyOf(cx, cz));
      if (list) for (let i = list.length - 1; i >= 0; i--) if (Math.hypot(list[i].x - x, list[i].z - z) < within + list[i].r) this.take(list, i);
    }
  }

  /** a frame of the game: the nearest to the eye is made */
  tick(eye: P) {
    if (!this.left) return;
    let of: Waiting[] | null = null, best = 0, near = NEAR;
    const far = NEAR + this.widest;
    for (let cx = Math.floor((eye.x - far) / CELL); cx <= Math.floor((eye.x + far) / CELL); cx++) for (let cz = Math.floor((eye.z - far) / CELL); cz <= Math.floor((eye.z + far) / CELL); cz++) {
      const list = this.cells.get(keyOf(cx, cz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const w = list[i], dx = w.x - eye.x, dy = w.y - eye.y, dz = w.z - eye.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - w.r;
        if (d < near) (near = d), (best = i), (of = list);
      }
    }
    this.frames++;
    if (of && (near < SOON || this.frames % EVERY === 0)) this.take(of, best);
  }
}

/** Does a line meet a net, stood at `at`, turned by `q` and `scale` times its size? (A hair generous: the engine has the last word.) */
export function netMet(net: Net, at: P, q: Q, scale: number, from: P, dir: P, len: number) {
  // (the line taken into the net's own frame, and not two thousand points out of it: turned back, and brought to its size)
  const back = (x: number, y: number, z: number, out: Float64Array) => {
    const tx = 2 * (-q.y * z + q.z * y), ty = 2 * (-q.z * x + q.x * z), tz = 2 * (-q.x * y + q.y * x);
    out[0] = (x + q.w * tx - q.y * tz + q.z * ty) / scale;
    out[1] = (y + q.w * ty - q.z * tx + q.x * tz) / scale;
    out[2] = (z + q.w * tz - q.x * ty + q.y * tx) / scale;
  };
  back(from.x - at.x, from.y - at.y, from.z - at.z, _o);
  back(dir.x, dir.y, dir.z, _d);
  const ox = _o[0], oy = _o[1], oz = _o[2], dx = _d[0], dy = _d[1], dz = _d[2], p = net.at, ix = net.index, E = 1e-4;
  for (let i = 0; i + 2 < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz;
    if (det === 0) continue;
    const sx = ox - p[a], sy = oy - p[a + 1], sz = oz - p[a + 2], u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < -E || u > 1 + E) continue;
    const kx = sy * uz - sz * uy, ky = sz * ux - sx * uz, kz = sx * uy - sy * ux, v = (dx * kx + dy * ky + dz * kz) / det;
    if (v < -E || u + v > 1 + E) continue;
    const t = (vx * kx + vy * ky + vz * kz) / det;
    if (t >= -1e-3 && t <= len + 1e-3) return true;
  }
  return false;
}
const _o = new Float64Array(3), _d = new Float64Array(3);
