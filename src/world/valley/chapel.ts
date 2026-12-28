// The ruined chapel, "Chasovnya": a log nave whose east end and half its roof have come down. Its walls are courses of
// round logs crossed at the corners, whole on the north, broken down in steps to the east and along the south; its
// rafters stand bare over the west half with some of their boards on; the rest lies inside where it fell. Over the
// door a boarded belfry leans, its cross still up. Logs and planks only (src/world/valley/timber.ts); its frame is the
// place's own: x along the nave, the door in the west end.

import { CHAPEL } from '../../sim/valley';
import { Timber, type V3 } from './timber';

const W = 4.2, D = 2.7, C = 0.235;

export function layChapel(ground: (x: number, z: number) => number): Timber {
  const L = CHAPEL.level, t = new Timber([L.x, L.y, L.z], L.rot, 9), c = Math.cos(L.rot), s = Math.sin(L.rot), g = (x: number, z: number) => ground(L.x + x * c + z * s, L.z - x * s + z * c) - L.y;
  const r = (k: number) => { const q = Math.sin(k * 127.1 + 3.7) * 43758.5453; return q - Math.floor(q); };
  // how many courses still stand at a spot along each wall
  const north = () => 13, south = (x: number) => (x < -1.2 ? 13 : x < 0.4 ? 10 : x < 2.2 ? 7 : 4), west = () => 13, east = (z: number) => (z < -1.4 ? 9 : z < 0.6 ? 4 : 2);
  const walls: { a: V3; b: V3; up: (d: number) => number; holes: [number, number, number, number][] }[] = [
    { a: [-W, 0, -D], b: [W, 0, -D], up: (d) => north() - (d > 7.4 ? 3 : 0), holes: [[2.2, 2.95, 1.1, 2.3], [5, 5.75, 1.1, 2.3]] },
    { a: [-W, 0, D], b: [W, 0, D], up: (d) => south(d - W), holes: [[2.2, 2.95, 1.1, 2.3], [5, 5.75, 1.1, 2.3]] },
    { a: [-W, 0, -D], b: [-W, 0, D], up: west, holes: [[D - 0.62, D + 0.62, -1, 2.15]] },
    { a: [W, 0, -D], b: [W, 0, D], up: (d) => east(d - D), holes: [] },
  ];
  walls.forEach(({ a, b, up, holes }, n) => {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), at = (d: number, y: number): V3 => [a[0] + ((b[0] - a[0]) * d) / len, y, a[2] + ((b[2] - a[2]) * d) / len];
    for (let k = -1; k < 13; k++) {
      const y = (k + 0.5 + (n > 1 ? 0.5 : 0)) * C;
      // (each course cut at the openings, and where the wall has come down)
      const cuts: [number, number][] = [];
      let from = -1;
      for (let q = 0; q <= len * 10; q++) {
        const d = q / 10, there = k < up(d) + (r(k * 7 + n) - 0.5) && !holes.some(([h0, h1, y0, y1]) => d > h0 && d < h1 && y > y0 && y < y1);
        if (there && from < 0) from = d;
        if (from >= 0 && (!there || q >= len * 10 - 0.5)) { if (d - from > 0.25) cuts.push([from, d]); from = -1; }
      }
      for (const [d0, d1] of cuts) {
        const e0 = d0 < 0.05 ? -0.3 - 0.08 * r(k + n) : d0 - (up(d0 - 0.2) !== up(d0 + 0.2) ? 0.3 * r(k * 3) : 0), e1 = d1 > len - 0.15 ? len + 0.3 + 0.08 * r(k * 5 + n) : d1 + (holes.some(([h0]) => Math.abs(h0 - d1) < 0.15) ? 0 : 0.35 * r(k * 11 + n));
        t.pole(at(e0, y), at(e1, y), C * 0.56, C * 0.52, k % 5 === 3 ? 'grey' : 'dark', { sides: 8, bow: 0.012 });
      }
    }
    // (solid, stretch by stretch, as high as it stands; clear of the openings a body fits)
    const step = 0.7;
    for (let d = 0; d < len - 0.01; d += step) {
      const d1 = Math.min(len, d + step), h = Math.min(up(d + 0.1), up(d1 - 0.1)) * C, door = holes.find(([h0, h1, y0]) => y0 < 0 && d + 0.1 < h1 && d1 - 0.1 > h0), m = (d + d1) / 2;
      const lo = door ? 2.15 : -0.3;
      if (h <= lo) continue;
      const nx = (b[2] - a[2]) / len * 0.13, nz = (b[0] - a[0]) / len * 0.13, x0 = door ? (m < D ? Math.min(d1, door[0]) : d) : d, spans: [number, number, number, number][] = door ? [[d, d1, 2.15, h], ...(d < door[0] ? [[d, door[0], -0.3, 2.15] as [number, number, number, number]] : []), ...(d1 > door[1] ? [[door[1], d1, -0.3, 2.15] as [number, number, number, number]] : [])] : [[x0, d1, lo, h]];
      for (const [p, q, y0, y1] of spans) t.hull([p, q].flatMap((v) => [y0, y1].flatMap((y) => [-1, 1].map((o): V3 => { const P = at(v, y); return [P[0] + nx * o, P[1], P[2] + nz * o]; }))), 'wood');
    }
    for (const [h0, h1, y0, y1] of holes) for (const d of [h0, h1]) t.board(at(d, Math.max(y0, 0)), at(d, y1), 0.26, 0.05, 'grey', { up: n < 2 ? [1, 0, 0] : [0, 0, 1] });
  });
  // THE ROOF: pairs of rafters to a ridge, bare but for the boards still on it
  const e = 13 * C + 0.02, top = e + 2.35, over = 0.45, run = D + over, drop = (over * (top - e)) / D;
  const rafter = (x: number, side: number, part = 1): [V3, V3] => [[x, e - drop, side * run], [x, e - drop + (top - e + drop) * part, side * run * (1 - part)]];
  for (let k = 0; k < 9; k++) {
    const x = -W - 0.25 + k * 0.98;
    for (const side of [-1, 1]) {
      const stands = side < 0 ? (k < 6 ? 1 : k === 6 ? 0.55 : 0) : k < 4 ? 1 : k === 4 ? 0.4 : 0;
      if (!stands) continue;
      const [p, q] = rafter(x, side, stands);
      t.pole(p, q, 0.07, 0.06, 'dark', { sides: 6 });
    }
    if (k < 4) t.pole([x, e + 0.9, -D * 0.62], [x, e + 0.9, D * 0.62], 0.05, 0.05, 'dark', { sides: 6 });
  }
  t.pole([-W - 0.4, top, 0], [0.9, top - 0.04, 0], 0.08, 0.07, 'dark', { sides: 6 });
  for (const side of [-1, 1]) for (let q = 0; q < 15; q++) {
    const u = (q + 0.5) / 15, x1 = side < 0 ? 1.6 - 1.7 * r(q * 3) - (q > 9 ? 1.4 : 0) : -1.7 - 2 * r(q * 5 + 1);
    if (r(q * 13 + side) > 0.86) continue;
    const p = (x: number): V3 => [x, e - drop + (top - e + drop) * u + 0.09, side * run * (1 - u)];
    t.board(p(-W - 0.45 - 0.1 * r(q)), p(x1), 0.205, 0.026, r(q * 17) > 0.5 ? 'grey' : 'dark', { up: [0, D, side * (top - e)] });
  }
  // (what fell: rafters from the broken wall down to the floor, boards every way, a log or two)
  for (const [a, b, w] of [[[1.1, 2.3, 2.5], [2.9, 0.12, -1.3], 0], [[2.6, 1.5, 2.6], [1.5, 0.1, -0.4], 0], [[3.4, 0.9, 2.4], [0.7, 0.14, 0.9], 0], [[3.9, 0.55, -0.6], [1.6, 0.12, -1.9], 0], [[1.3, 0.5, 0.2], [3.7, 0.3, 1.1], 1], [[0.6, 0.12, 1.2], [2.8, 0.42, 0.1], 1], [[2, 0.2, -1.9], [3.5, 0.6, 0.3], 1], [[-0.6, 0.08, 1.7], [1.4, 0.2, 2.1], 1], [[4.6, 0.1, 1.2], [6.3, 0.06, 2.6], 1], [[4.4, 0.12, -0.4], [6.8, 0.1, 0.7], 2], [[0.4, 0.14, 3.6], [2.9, 0.16, 4.3], 2], [[3.2, 0.1, 3.5], [5.2, 0.14, 4.6], 1]] as [V3, V3, number][]) {
    const lay = (v: V3): V3 => (Math.abs(v[0]) > W || Math.abs(v[2]) > D ? [v[0], v[1] + g(v[0], v[2]), v[2]] : v);
    if (w === 1) t.board(lay(a), lay(b), 0.21, 0.028, 'grey'); else t.pole(lay(a), lay(b), w ? 0.12 : 0.07, w ? 0.11 : 0.06, 'dark', { sides: 7, ...(w ? { solid: 'wood' as const } : {}) });
  }
  // the floor: boards over the west half, holes in them; earth where they rotted
  for (let q = 0; q < 24; q++) { const z = -D + 0.22 + q * 0.21; if (z > D - 0.15 || r(q * 7) > 0.8) continue; t.board([-W + 0.12, 0.05, z], [-0.4 + 2.4 * (r(q * 3) - 0.5), 0.05, z], 0.2, 0.035, 'dark'); }
  // the screen before the altar, half of it standing
  for (let q = 0; q < 8; q++) { const z = -D + 0.2 + q * 0.21; t.board([1.95, 0, z], [1.95 + 0.02 * q, 2.1 - 0.25 * r(q * 9), z], 0.2, 0.03, 'grey', { up: [1, 0, 0] }); }
  t.board([1.93, 1.2, -D + 0.1], [1.98, 1.15, -D + 1.8], 0.12, 0.05, 'dark', { up: [1, 0, 0] });
  t.hull([[1.88, 0, -D], [2.04, 0, -D], [1.88, 1.9, -D], [2.04, 1.9, -D], [1.88, 0, -D + 1.8], [2.04, 0, -D + 1.8], [1.88, 1.9, -D + 1.8], [2.04, 1.9, -D + 1.8]], 'wood');
  // THE BELFRY over the door, leaning north where its sill gave: four posts, a skirt of boards, a boarded cap, a cross
  const B = 0.72, lean = (x: number, h: number, z: number): V3 => [-W + 1 + x + h * 0.03, top - 0.55 + h, z - h * 0.13];
  for (const [x, z] of [[-B, -B], [B, -B], [B, B], [-B, B]]) t.board(lean(x, 0, z), lean(x, 2.3, z), 0.12, 0.12, 'dark');
  for (let q = 0; q < 4; q++) for (const [p, d, up] of [[[-B, -B], [B, -B], [0, 0, 1]], [[-B, B], [B, B], [0, 0, 1]], [[-B, -B], [-B, B], [1, 0, 0]], [[B, -B], [B, B], [1, 0, 0]]] as [number[], number[], V3][]) if (!(q === 2 && up[0] && p[0] > 0)) t.board(lean(p[0], 0.2 + q * 0.23, p[1]), lean(d[0], 0.2 + q * 0.23, d[1]), 0.22, 0.03, 'grey', { up });
  for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
    t.board(lean(x0 * B, 2.28, z0 * B), lean(x1 * B, 2.28, z1 * B), 0.12, 0.12, 'dark');
    for (let q = 0; q < 6; q++) { const u = (q + 0.5) / 6, k = 1.22 * (1 - u), k1 = 1.22 * (1 - u - 0.04); t.board(lean(x0 * B * k, 2.32 + u * 1.7, z0 * B * k), lean(x1 * B * k1, 2.32 + u * 1.7, z1 * B * k1), 0.34, 0.03, 'dark', { up: [(x0 + x1) / 2, 0.55, (z0 + z1) / 2] }); }
  }
  t.board(lean(0, 3.7, 0), lean(0, 5.2, 0), 0.075, 0.06, 'dark', { up: [1, 0, 0] });
  for (const [h, w, k] of [[4.9, 0.18, 0], [4.65, 0.36, 0], [4.15, 0.22, 0.09]]) t.board(lean(-0.02, h + k, -w), lean(-0.02, h - k, w), 0.07, 0.045, 'dark', { up: [1, 0, 0] });
  return t;
}
