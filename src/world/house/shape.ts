// A shape put together a face at a time, for the parts of a building that are not boxes (src/world/house/parts.ts).
import * as THREE from 'three';

type P = [number, number, number];
type UV = [number, number];

export class Shape {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];

  get triangles() {
    return this.idx.length / 3;
  }

  /** a flat face of four corners, anticlockwise as it is looked at */
  quad(a: P, b: P, c: P, d: P, ua: UV, ub: UV, uc: UV, ud: UV) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, at = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) this.nor.push(nx / l, ny / l, nz / l);
    this.uv.push(...ua, ...ub, ...uc, ...ud);
    this.idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
    return this;
  }

  /** a flat face of any outline that bends one way only (or is a fan about its first corner), anticlockwise as it is looked at */
  fan(points: P[], uvs: UV[]) {
    const [a, b, c] = points, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, at = this.pos.length / 3;
    points.forEach((p, i) => (this.pos.push(...p), this.nor.push(nx / l, ny / l, nz / l), this.uv.push(...uvs[i])));
    for (let i = 1; i + 1 < points.length; i++) this.idx.push(at, at + i, at + i + 1);
    return this;
  }

  /** a skin through rows of corners, smooth across: each row as long as the next, corner by corner anticlockwise as it is looked at */
  skin(rows: { p: P; n: P; uv: UV }[][]) {
    const at = this.pos.length / 3, w = rows[0].length;
    for (const r of rows) for (const c of r) this.pos.push(...c.p), this.nor.push(...c.n), this.uv.push(...c.uv);
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < w; i++) {
      const a = at + j * w + i, b = a + 1, c = a + w + 1, d = a + w;
      this.idx.push(a, b, c, a, c, d);
    }
    return this;
  }

  /**
   * A box, all but the faces named in `not` (x X y Y z Z: the low and the high of each way). The picture by the metre,
   * its grain along `along` where that is said; or every side one and the same piece of the picture, `face` (u0, v0, u1, v1).
   */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile: number, o: { not?: string; along?: 'x' | 'y' | 'z'; face?: [number, number, number, number]; shift?: UV } = {}) {
    const not = o.not ?? '', [su, sv] = o.shift ?? [0, 0];
    const uv = (p: P, axis: 0 | 1 | 2): UV => {
      let u = axis === 0 ? p[2] : p[0], v = axis === 1 ? p[2] : p[1];
      const ua = axis === 0 ? 'z' : 'x';
      // (the pictures of boards stand: their grain is along v)
      if (o.along === ua) [u, v] = [v, u];
      return [u / tile + su, v / tile + sv];
    };
    const put = (axis: 0 | 1 | 2, a: P, b: P, c: P, d: P) => {
      if (o.face) {
        const [u0, v0, u1, v1] = o.face;
        return this.quad(a, b, c, d, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
      }
      return this.quad(a, b, c, d, uv(a, axis), uv(b, axis), uv(c, axis), uv(d, axis));
    };
    if (!not.includes('x')) put(0, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (!not.includes('X')) put(0, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (!not.includes('y')) put(1, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (!not.includes('Y')) put(1, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!not.includes('z')) put(2, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (!not.includes('Z')) put(2, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    return this;
  }

  made(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

/** dice of its own for a shape or a house, 0 to 1 */
export function dice(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const seedOf = (name: string) => {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return h >>> 0;
};
