// Which room of a floor a place is in (2026-12-27). A house's inside walls were all one picture from end to end, room
// after room: each room now has a paper or a paint of its own, on all four of its walls, so the walls have to be told
// which room they look into. The floor is laid out on a fine grid, the walls between rooms drawn on it, and each patch
// they close off is a room.
import { T, type WallDef } from '../blueprints/types';

const CELL = 0.2;

export interface RoomSpot { id: number; x: number; z: number; area: number; w: number; d: number; /** its corner of least x and z */ x0: number; z0: number }

export class Rooms {
  private nx: number;
  private nz: number;
  private id: Int16Array;
  readonly list: RoomSpot[] = [];
  /** the faces of the walls that run along z, and along x: where rooms can end */
  private xs: number[];
  private zs: number[];

  /** @param hw half the width of the building, @param hd half its depth, over the outside of its walls */
  constructor(private hw: number, private hd: number, walls: WallDef[]) {
    this.xs = [T - hw, hw - T], this.zs = [T - hd, hd - T];
    const nx = (this.nx = Math.ceil((2 * hw) / CELL)), nz = (this.nz = Math.ceil((2 * hd) / CELL)), id = (this.id = new Int16Array(nx * nz).fill(-2));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = -hw + (i + 0.5) * CELL, z = -hd + (j + 0.5) * CELL;
      if (Math.abs(x) > hw - T || Math.abs(z) > hd - T) id[j * nx + i] = -1;
    }
    for (const w of walls) {
      if (w.side !== 'inner' || !w.from || !w.to) continue;
      const [ax, az] = w.from, [bx, bz] = w.to, reach = T / 2 + 0.02;
      if (Math.abs(ax - bx) < 0.05) this.xs.push(ax - T / 2, ax + T / 2);
      if (Math.abs(az - bz) < 0.05) this.zs.push(az - T / 2, az + T / 2);
      const i0 = this.col(Math.min(ax, bx) - reach), i1 = this.col(Math.max(ax, bx) + reach), j0 = this.row(Math.min(az, bz) - reach), j1 = this.row(Math.max(az, bz) + reach);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) id[j * nx + i] = -1;
    }
    const stack: number[] = [];
    for (let s = 0; s < id.length; s++) {
      if (id[s] !== -2) continue;
      const n = this.list.length;
      let area = 0, sx = 0, sz = 0, x0 = nx, x1 = 0, z0 = nz, z1 = 0;
      id[s] = n;
      stack.push(s);
      while (stack.length) {
        const c = stack.pop()!, i = c % nx, j = (c - i) / nx;
        area++, (sx += i), (sz += j);
        if (i < x0) x0 = i;
        if (i > x1) x1 = i;
        if (j < z0) z0 = j;
        if (j > z1) z1 = j;
        // (written out: a list of the four ways, made anew for each of a floor's thousand patches, was most of this)
        if (i + 1 < nx && id[c + 1] === -2) (id[c + 1] = n), stack.push(c + 1);
        if (i > 0 && id[c - 1] === -2) (id[c - 1] = n), stack.push(c - 1);
        if (j + 1 < nz && id[c + nx] === -2) (id[c + nx] = n), stack.push(c + nx);
        if (j > 0 && id[c - nx] === -2) (id[c - nx] = n), stack.push(c - nx);
      }
      this.list.push({ id: n, x: -hw + (sx / area + 0.5) * CELL, z: -hd + (sz / area + 0.5) * CELL, area: area * CELL * CELL, w: (x1 - x0 + 1) * CELL, d: (z1 - z0 + 1) * CELL, x0: -hw + x0 * CELL, z0: -hd + z0 * CELL });
    }
  }
  private col(x: number) {
    return Math.max(0, Math.min(this.nx - 1, Math.floor((x + this.hw) / CELL)));
  }
  private row(z: number) {
    return Math.max(0, Math.min(this.nz - 1, Math.floor((z + this.hd) / CELL)));
  }
  /** the box a room lies in, to the faces of its walls: x0, z0, x1, z1 (the net's own squares stop up to a hand short of them) */
  box(room: RoomSpot): [number, number, number, number] {
    const to = (at: number, faces: number[]) => faces.reduce((best, v) => (Math.abs(v - at) < Math.abs(best - at) && Math.abs(v - at) < 0.27 ? v : best), at + 9) , or = (v: number, at: number) => (Math.abs(v - at) > 1 ? at : v);
    return [or(to(room.x0, this.xs), room.x0), or(to(room.z0, this.zs), room.z0), or(to(room.x0 + room.w, this.xs), room.x0 + room.w), or(to(room.z0 + room.d, this.zs), room.z0 + room.d)];
  }
  /** the room a place is in, or -1 in a wall */
  at(x: number, z: number) {
    return this.id[this.row(z) * this.nx + this.col(x)];
  }

  /** A wall's face cut where one room it looks into ends and the next begins. @param p where a place along it is, a hand's breadth out from the face */
  stretches(length: number, p: (along: number) => [number, number]): { x0: number; x1: number; room: number }[] {
    const out: { x0: number; x1: number; room: number }[] = [];
    let last = -1, gap = 0;
    for (let x = 0.05; x < length; x += 0.1) {
      const room = this.at(...p(x));
      if (room < 0) {
        gap = gap || x;
        continue;
      }
      if (room !== last) {
        // (the wall between the two is where they part)
        const edge = out.length ? (gap ? (gap + x) / 2 : x) : 0;
        if (out.length) out[out.length - 1].x1 = edge;
        out.push({ x0: edge, x1: length, room });
        last = room;
      }
      gap = 0;
    }
    return out.length ? out : [{ x0: 0, x1: length, room: 0 }];
  }
}
