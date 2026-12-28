// What hangs and lies in a home that no model is: a carpet nailed over a bed, photographs, a calendar, curtains, the icons
// in the corner, a rug, an oilcloth. Pieces of one picture (./cells.ts), each made once in its own frame: x to the right of
// who looks at it, y up, z toward them (a rug's and a cloth's own y is up off what it lies on).
import { Shape } from '../house/shape';
import { CLOTHS, FRAMES, icon, LEAF, OILCLOTH, photo, SIDE, TOWEL, WOOD, YEAR, type Cell } from './cells';

type P = [number, number, number];

/** four corners from the lower left round against the clock; `part` of the piece only: left, top, right, bottom, 0 to 1 */
function put(s: Shape, a: P, b: P, c: P, d: P, [l, t, w, h]: Cell, [u0, v0, u1, v1]: [number, number, number, number] = [0, 0, 1, 1]) {
  const e = 1.5, U = (f: number) => (l + e + f * (w - 2 * e)) / SIDE, V = (f: number) => 1 - (t + e + f * (h - 2 * e)) / SIDE;
  return s.quad(a, b, c, d, [U(u0), V(v1)], [U(u1), V(v1)], [U(u1), V(v0)], [U(u0), V(v0)]);
}
/** a flat thing standing `deep` out from what it hangs on: its face, and its four edges in a sliver of `edge` */
function slab(s: Shape, x0: number, x1: number, y0: number, y1: number, z: number, deep: number, face: Cell, edge: Cell) {
  const f = z + deep, thin: [number, number, number, number] = [0, 0, 0.04, 1];
  put(s, [x0, y0, f], [x1, y0, f], [x1, y1, f], [x0, y1, f], face);
  put(s, [x0, y0, z], [x0, y0, f], [x0, y1, f], [x0, y1, z], edge, thin); put(s, [x1, y0, f], [x1, y0, z], [x1, y1, z], [x1, y1, f], edge, thin);
  put(s, [x0, y1, f], [x1, y1, f], [x1, y1, z], [x0, y1, z], edge, thin); put(s, [x0, y0, z], [x1, y0, z], [x1, y0, f], [x0, y0, f], edge, thin);
}

/** a carpet on a wall, its top edge sagging between the nails, its middle at x 0 and its foot at y 0 */
export function hungCarpet(w: number, h: number, cell: Cell) {
  const s = new Shape(), n = 8, out = (k: number) => 0.012 + (k % 2 ? 0.012 : 0), top = (k: number) => h - (k % 2 ? 0.014 : 0), x = (k: number) => -w / 2 + (k * w) / n;
  for (let k = 0; k < n; k++) put(s, [x(k), 0, out(k) + 0.008], [x(k + 1), 0, out(k + 1) + 0.008], [x(k + 1), top(k + 1), out(k + 1)], [x(k), top(k), out(k)], cell, [k / n, 0, (k + 1) / n, 1]);
  put(s, [-w / 2, 0, 0], [-w / 2, 0, 0.02], [-w / 2, h, 0.012], [-w / 2, h, 0], cell, [0, 0, 0.02, 1]);
  return put(s, [w / 2, 0, 0.02], [w / 2, 0, 0], [w / 2, h, 0], [w / 2, h, 0.012], cell, [0.98, 0, 1, 1]).made();
}

/** a photograph on its card behind glass in a frame, its middle at x 0, y 0 */
export function framed(k: number, w: number, h: number, frame: number) {
  const s = new Shape(), x = w / 2, y = h / 2, b = 0.017, f = 0.02, edge = FRAMES[frame];
  slab(s, -x, x, -y, y, 0.002, 0.012, photo(k), edge);
  for (const [x0, x1, y0, y1] of [[-x - b, x + b, y, y + b], [-x - b, x + b, -y - b, -y], [-x - b, -x, -y, y], [x, x + b, -y, y]]) slab(s, x0, x1, y0, y1, 0, f, edge, edge);
  return s.made();
}

/** the calendar on one sheet, a corner of it curling; or the block a leaf was torn from every day */
export function calendar(torn: boolean) {
  const s = new Shape();
  if (torn) { slab(s, -0.055, 0.055, -0.0715, 0.0715, 0, 0.022, LEAF, [LEAF[0] + 20, LEAF[1] + 150, 60, 40]); return s.made(); }
  const w = 0.16, h = 0.24;
  put(s, [-w, -h * 0.5, 0.005], [w, -h * 0.5, 0.005], [w, h, 0.003], [-w, h, 0.003], YEAR, [0, 0, 1, 0.75]);
  return put(s, [-w, -h, 0.03], [w, -h, 0.012], [w, -h * 0.5, 0.005], [-w, -h * 0.5, 0.005], YEAR, [0, 0.75, 1, 1]).made();
}

/**
 * A curtain rod over a window w wide, and what is left on it, gathered in folds: seen from the room and from the street.
 * The window's middle at x 0, the rod at y 0. @param drop how long they hang @param sides which are still there, left and right
 */
export function curtains(w: number, drop: number, cloth: number, sides: [boolean, boolean], seed: number) {
  const s = new Shape(), rod = w / 2 + 0.16, z = 0.085, cell = CLOTHS[cloth], wide = Math.min(0.52, w * 0.34);
  for (const [a, b] of [[-rod, rod]]) {
    put(s, [a, -0.011, z + 0.011], [b, -0.011, z + 0.011], [b, 0.011, z + 0.011], [a, 0.011, z + 0.011], WOOD, [0, 0, 1, 0.1]); put(s, [a, 0.011, z + 0.011], [b, 0.011, z + 0.011], [b, 0.011, z - 0.011], [a, 0.011, z - 0.011], WOOD, [0, 0, 1, 0.1]);
    put(s, [a, -0.011, z - 0.011], [b, -0.011, z - 0.011], [b, -0.011, z + 0.011], [a, -0.011, z + 0.011], WOOD, [0, 0, 1, 0.1]);
  }
  for (const x of [-rod + 0.03, rod - 0.03]) slab(s, x - 0.012, x + 0.012, -0.03, 0.02, 0, z, WOOD, WOOD);
  sides.forEach((there, side) => {
    if (!there) return;
    const n = 9, out = side ? 1 : -1, slip = (seed >> (side * 3)) % 7 === 0 ? 0.3 : 0;
    // (each fold as wide as it fell; the cloth drawn in toward the wall lower down)
    const at = (k: number, foot: boolean): P => {
      const f = k / n, x = out * (rod - 0.05 - f * wide * (foot ? 1.12 : 1)), deep = (k % 2 ? 0.034 : -0.014) * (foot ? 1.15 : 0.8);
      return [x, foot ? -drop + 0.02 * ((k * 7 + seed) % 3) : 0.012 - slip * f * f, z + deep + (foot ? 0.004 : 0)];
    };
    for (let k = 0; k < n; k++) {
      const l = side ? k + 1 : k, r = side ? k : k + 1, part: [number, number, number, number] = [k / n, 0, (k + 1) / n, Math.min(1, drop / 1.3)];
      if (side) part.splice(0, 4, (k + 1) / n, 0, k / n, Math.min(1, drop / 1.3));
      put(s, at(l, true), at(r, true), at(r, false), at(l, false), cell, part);
      put(s, at(r, true), at(l, true), at(l, false), at(r, false), cell, [part[2], part[1], part[0], part[3]]);
    }
  });
  return s.made();
}

/** The icons' corner: a shelf across it, an icon on it leaned back, and an embroidered towel over that. The corner itself at x 0, z 0, looked at from the room's middle; the shelf at y 0. */
export function iconCorner(which: number, towel: boolean) {
  const s = new Shape(), r = 0.29;
  s.fan([[0, 0, 0], [-r, 0, r], [r, 0, r]], [[0, 0], [0, 1], [1, 1]].map(([u, v]) => [(WOOD[0] + 4 + u * 240) / SIDE, 1 - (WOOD[1] + 4 + v * 240) / SIDE] as [number, number]));
  s.fan([[0, -0.02, 0], [r, -0.02, r], [-r, -0.02, r]], [[0, 0], [1, 1], [0, 1]].map(([u, v]) => [(WOOD[0] + 4 + u * 240) / SIDE, 1 - (WOOD[1] + 4 + v * 240) / SIDE] as [number, number]));
  put(s, [-r, -0.02, r], [r, -0.02, r], [r, 0, r], [-r, 0, r], WOOD, [0, 0, 1, 0.08]);
  const w = 0.135, h = 0.27, z0 = 0.215, z1 = 0.165, d = 0.024;
  put(s, [-w, 0, z0], [w, 0, z0], [w, h, z1], [-w, h, z1], icon(which));
  put(s, [-w, 0, z0 - d], [-w, 0, z0], [-w, h, z1], [-w, h, z1 - d], WOOD, [0, 0, 0.1, 1]); put(s, [w, 0, z0], [w, 0, z0 - d], [w, h, z1 - d], [w, h, z1], WOOD, [0, 0, 0.1, 1]);
  put(s, [-w, h, z1], [w, h, z1], [w, h, z1 - d], [-w, h, z1 - d], WOOD, [0, 0, 1, 0.1]);
  if (!towel) return s.made();
  // (over the top edge, down both sides of it, over the shelf's lip and a forearm's length below)
  for (const k of [-1, 1]) {
    const a = 0.085, b = 0.175, q = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, v0: number, v1: number) => (k < 0 ? put(s, [-x0 - 0.09, y0, z0], [-x0, y0, z0], [-x1, y1, z1], [-x1 - 0.09, y1, z1], TOWEL, [0, v0, 1, v1]) : put(s, [x0, y0, z0], [x0 + 0.09, y0, z0], [x1 + 0.09, y1, z1], [x1, y1, z1], TOWEL, [0, v0, 1, v1]));
    q(a + 0.045, 0.012, r + 0.012, a, h + 0.012, z1 + 0.012, 0, 0.35); q(b - 0.04, -0.3, r + 0.004, a + 0.045, 0.012, r + 0.012, 0.35, 1);
  }
  put(s, [-0.175, h + 0.012, z1 + 0.012], [0.175, h + 0.012, z1 + 0.012], [0.16, h + 0.016, z1 - 0.05], [-0.16, h + 0.016, z1 - 0.05], TOWEL, [0, 0, 1, 0.2]);
  return s.made();
}
/** a smaller icon on the wall beside it, its foot at y 0 */
export function smallIcon(which: number) { const s = new Shape(); slab(s, -0.085, 0.085, 0, 0.17, 0.003, 0.02, icon(which), [WOOD[0], WOOD[1], 60, 240]); return s.made(); }

/** a rug or a runner on a floor, w along x and d along z: thin, but proud of what the wind blew in under it */
export function rug(w: number, d: number, cell: Cell, turned: boolean) {
  const s = new Shape(), x = w / 2, z = d / 2, y = 0.01;
  if (turned) put(s, [x, y, z], [x, y, -z], [-x, y, -z], [-x, y, z], cell); else put(s, [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], cell);
  const edge: [number, number, number, number] = [0, 0, 1, 0.03];
  put(s, [-x, 0, z], [x, 0, z], [x, y, z], [-x, y, z], cell, edge); put(s, [x, 0, -z], [-x, 0, -z], [-x, y, -z], [x, y, -z], cell, edge);
  put(s, [x, 0, z], [x, 0, -z], [x, y, -z], [x, y, z], cell, edge); return put(s, [-x, 0, -z], [-x, 0, z], [-x, y, z], [-x, y, -z], cell, edge).made();
}

/** an oilcloth over a table's top (its half sizes): the corners pulled down a little further than the sides */
export function oilcloth(hx: number, hz: number, cell: Cell = OILCLOTH) {
  const s = new Shape(), x = hx + 0.006, z = hz + 0.006, y = 0.002, d = 0.13, o = 0.022, k = 0.9;
  // (the check is a hand wide whatever the table: as much of the piece as the top is of its 1.9 m)
  const v = Math.min(1, (hz / hx) * k + 0.05);
  put(s, [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], cell, [0, 0, 1, v]);
  put(s, [-x - o, y - d - 0.03, z + o], [x + o, y - d - 0.03, z + o], [x, y, z], [-x, y, z], cell, [0, 0, 1, 0.1]); put(s, [x + o, y - d - 0.03, -z - o], [-x - o, y - d - 0.03, -z - o], [-x, y, -z], [x, y, -z], cell, [0, 0, 1, 0.1]);
  put(s, [x + o, y - d - 0.03, z + o], [x + o, y - d - 0.03, -z - o], [x, y, -z], [x, y, z], cell, [0, 0, v, 0.1]);
  return put(s, [-x - o, y - d - 0.03, -z - o], [-x - o, y - d - 0.03, z + o], [-x, y, z], [-x, y, -z], cell, [0, 0, v, 0.1]).made();
}
