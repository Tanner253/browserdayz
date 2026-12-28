// What a public room has that no model is: an icon wall, a key rack, a board with a timetable. Laid as pieces of one picture
// into one thing to draw, in a frame of their own (x to the right of who looks at it, y up, z toward them), so that each
// is made once in its own measure and stood wherever a plan has a wall for it.

import * as THREE from 'three';

/** a piece of the picture: left, top, wide and high in its points */
export type Cell = readonly [number, number, number, number];
type V = [number, number, number];

export class Laid {
  private pos: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private m = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  /** @param size the picture's side in its points */
  constructor(readonly size = 2048) {}
  /** where what is laid next stands */
  at(m: THREE.Matrix4): this { this.m = m; return this; }
  get empty() { return !this.idx.length; }

  private corner(p: V, u: number, v: number, c: number) {
    this.v.set(...p).applyMatrix4(this.m);
    this.pos.push(this.v.x, this.v.y, this.v.z); this.uv.push(u / this.size, 1 - v / this.size); this.col.push(c, c, c);
  }
  /** four corners from the lower left the way round against the clock, the piece laid over them; `lit` darkens it (soot, a hollow) */
  quad(a: V, b: V, c: V, d: V, [l, t, w, h]: Cell, lit = 1, foot = lit): this {
    const n = this.pos.length / 3, e = 0.75;
    this.corner(a, l + e, t + h - e, foot); this.corner(b, l + w - e, t + h - e, foot); this.corner(c, l + w - e, t + e, lit); this.corner(d, l + e, t + e, lit);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    return this;
  }
  /** the same with the piece lying on its side: a board drawn standing, laid along from the first corner to the second */
  turned(a: V, b: V, c: V, d: V, [l, t, w, h]: Cell, lit = 1): this {
    const n = this.pos.length / 3;
    this.corner(a, l, t, lit); this.corner(b, l, t + h, lit); this.corner(c, l + w, t + h, lit); this.corner(d, l + w, t, lit);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    return this;
  }
  /** upright, facing who looks at it */
  face(x0: number, x1: number, y0: number, y1: number, z: number, cell: Cell, lit = 1, foot = lit): this { return this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], cell, lit, foot); }
  /** a block: `front` over its face, `side` over the rest that can be seen; its back is left out */
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, front: Cell, side: Cell, lit = 1, back = false): this {
    this.face(x0, x1, y0, y1, z1, front, lit);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side, lit * 0.8).quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side, lit * 0.8);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], side, lit * 0.92).quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], side, lit * 0.55);
    if (back) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], side, lit * 0.85);
    return this;
  }
  /** a band of carving from x0 to x1, turned over at every `step` so that its ends meet; a block if it stands out from z0 */
  band(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, cell: Cell, side: Cell, step: number, lit = 1): this {
    const n = Math.max(1, Math.ceil((x1 - x0) / step - 1e-6));
    for (let k = 0; k < n; k++) {
      const a = x0 + k * step, b = Math.min(x1, a + step), part = (b - a) / step, w = cell[2] * part;
      const c: Cell = k % 2 ? [cell[0] + cell[2], cell[1], -w, cell[3]] : [cell[0], cell[1], w, cell[3]];
      this.face(a, b, y0, y1, z1, c, lit);
    }
    const e = 0.004;
    return this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side, lit * 0.8).quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side, lit * 0.8)
      .quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], side, lit * 0.9).quad([x0, y0 + e, z0], [x1, y0 + e, z0], [x1, y0 + e, z1], [x0, y0 + e, z1], side, lit * 0.5);
  }
  /** the half of a round column that stands out of a wall: the piece lies along it (a column drawn lying down) */
  column(x: number, y0: number, y1: number, r: number, z: number, [l, t, w, h]: Cell, lit = 1, sides = 6): this {
    const n = this.pos.length / 3;
    for (let k = 0; k <= sides; k++) {
      const a = Math.PI * (k / sides), c = lit * (0.72 + 0.28 * Math.sin(a));
      for (const [y, u] of [[y0, 0], [y1, 1]] as const) this.corner([x - Math.cos(a) * r, y, z + Math.sin(a) * r], l + u * w, t + (h * k) / sides, c);
      if (k) { const q = n + k * 2; this.idx.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); }
    }
    return this;
  }
  /** a flat board of any outline (against the clock), the piece laid over the box about it, seen from both sides: `back` the piece on its back, stood on its end (boards run up it) */
  leaf(line: [number, number][], z: number, thick: number, [l, t, w, h]: Cell, back: Cell, lit = 1): this {
    const xs = line.map((p) => p[0]), ys = line.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const flat = THREE.ShapeUtils.triangulateShape(line.map((p) => new THREE.Vector2(...p)), []);
    for (const [at, cell, f] of [[z, [l, t, w, h], false], [z - thick, back, true]] as const) {
      const n = this.pos.length / 3;
      for (const [x, y] of line) {
        const a = (x - x0) / (x1 - x0), b = (y1 - y) / (y1 - y0);
        this.corner([x, y, at], cell[0] + (f ? b : a) * cell[2], cell[1] + (f ? a : b) * cell[3], f ? lit * 0.8 : lit);
      }
      for (const [a, b, c] of flat) this.idx.push(n + a, n + (f ? c : b), n + (f ? b : c));
    }
    line.forEach((p, k) => { const q = line[(k + 1) % line.length]; this.quad([p[0], p[1], z], [p[0], p[1], z - thick], [q[0], q[1], z - thick], [q[0], q[1], z], [back[0], back[1], 24, 24], lit * 0.7); });
    return this;
  }

  made(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
