// How much of the sun and the sky the trees over one's head let down. A tree's crown is nothing a ray meets (only its
// trunk is), so a gun carried through a forest was lit as in the open, a bright bar of steel in the dark (2026-12-27).
// Each crown is taken as a ball of leaves, and asked for only among the trees near by.

import type { TreeEntry } from '../core/assets';

interface Tree { x: number; y: number; z: number; scale: number; kind: string }
const CELL = 16;

export class Crowns {
  private readonly cells = new Map<number, number[]>();
  /** where the crown's middle is, across, up and along, and how far it reaches: four numbers a tree */
  private readonly at: Float32Array;

  constructor(trees: readonly Tree[], kinds: Record<string, TreeEntry>) {
    this.at = new Float32Array(trees.length * 4);
    trees.forEach((t, i) => {
      const k = kinds[t.kind];
      if (!k || t.kind.startsWith('bush')) return;
      const h = k.height * t.scale;
      this.at.set([t.x, t.y + h * 0.6, t.z, Math.min(k.radius * t.scale, h * 0.4)], i * 4);
      const c = this.key(t.x, t.z), had = this.cells.get(c);
      if (had) had.push(i);
      else this.cells.set(c, [i]);
    });
  }

  private key(x: number, z: number) {
    return Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
  }

  /** @returns what is let through of the sun and of the sky, each 0 to 1 */
  through(eye: { x: number; y: number; z: number }, sun: { x: number; y: number; z: number }, out: { sun: number; sky: number }) {
    out.sun = out.sky = 1;
    const at = this.at;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of this.cells.get(this.key(eye.x + i * CELL, eye.z + j * CELL)) ?? []) {
      const o = n * 4, r = at[o + 3], x = at[o] - eye.x, y = at[o + 1] - eye.y, z = at[o + 2] - eye.z;
      // the sun: how near its line passes to the middle of the crown
      const along = Math.max(0, x * sun.x + y * sun.y + z * sun.z), dx = x - sun.x * along, dy = y - sun.y * along, dz = z - sun.z * along;
      const k = 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / Math.max(0.5, r);
      if (k > 0) out.sun *= 1 - 0.75 * Math.min(1, k * 2);
      // the sky: a crown overhead takes most, one a few steps off a little of it
      const far = Math.hypot(x, z);
      if (y > 0) out.sky *= 1 - 0.34 * Math.max(0, 1 - far / (r * 2.4 + 2));
    }
    out.sky = Math.max(0.22, out.sky);
    return out;
  }
}
