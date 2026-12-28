// The rock that dresses the empty valley's scarp where it was cut: the fall's bowl and its lip, the mine's face and its
// cheeks. The ground's net is two metres and its walls are smooth; scanned rock breaks them, stands out of them at
// every height and lies fallen at their feet. Read off the ground itself, so that a piece is always in the wall it is
// of, by its own numbers and no chance: the same rock for everybody.

import { ADIT, FALL, waySide } from '../../sim/valley';
import { onLine } from '../worldgen/valley';
import type { FieldPiece } from '../rock-field';

type Ground = (x: number, z: number) => number;
const hash = (x: number, z: number, k: number) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

export function valleyRocks(ground: Ground): FieldPiece[] {
  const out: FieldPiece[] = [], fall = (x: number, z: number, d = 1) => [(ground(x + d, z) - ground(x - d, z)) / (2 * d), (ground(x, z + d) - ground(x, z - d)) / (2 * d)];
  const put = (id: string, x: number, y: number, z: number, turn: number, tilt: [number, number], scale: number, small = false) => out.push({ id, at: [x, y, z], turn, tilt, scale, ...(small ? { small } : {}) });
  /** a lump about a metre high for a `s` of 1: two scanned blocks, the split stack now and then (boulder_01, tried first, is torn and smeared seen near to) */
  const lump = (x: number, y: number, z: number, turn: number, tilt: [number, number], s: number, small = false) => {
    const stack = hash(x, z, 80) > 0.78;
    put(stack ? 'namaqualand_boulder_02' : 'namaqualand_boulder_03', x, y, z, turn, tilt, s * (stack ? 0.75 : 0.6), small);
  };
  // THE WALLS: great plates of cliff over whatever is as good as sheer, each its face out along the ground's fall, at
  // whatever height the wall is there; then lesser ones in what they left and beside the water and the way up
  const wall = (x0: number, x1: number, z0: number, z1: number, apart: number, size: number, keep: (x: number, z: number) => boolean, small = false, path = 0) => {
    const spots: [number, number, number][] = [];
    for (let gx = x0; gx < x1; gx += 0.8) for (let gz = z0; gz < z1; gz += 0.8) spots.push([gx + 0.7 * (hash(gx, gz, 1) - 0.5), gz + 0.7 * (hash(gx, gz, 2) - 0.5), hash(gx, gz, 3)]);
    for (const [x, z] of spots.sort((a, b) => a[2] - b[2])) {
      const [dx, dz] = fall(x, z, 1.4), s = Math.hypot(dx, dz), y = ground(x, z);
      if (s < 1.5 || !keep(x, z) || (path && blocks(x, y, z, 5 * size, path)) || taken.some((q) => Math.hypot(q[0] - x, q[1] - y, q[2] - z) < apart)) continue;
      taken.push([x, y, z]);
      const turn = Math.atan2(-dx, -dz), k = size * (0.85 + 0.35 * hash(x, z, 4)), t = turn + (hash(x, z, 5) - 0.5) * 0.5;
      // (its middle at the spot: its foot half its height below, set out by as much as the wall leans, its head back)
      // (and no higher than the ground behind it: a plate's head stood up out of the rim like a horn)
      const lean = Math.atan(1 / s) * 0.85, back = 0.55 * k, over = Math.max(0, y + 5.2 * k * Math.cos(lean) - 0.7 - ground(x + (dx / s) * 3.4 * k, z + (dz / s) * 3.4 * k));
      put('mountainside', x + Math.sin(turn) * (4.6 * k * Math.sin(lean) - back), y - 4.6 * k * Math.cos(lean) - Math.min(over, 5 * k), z + Math.cos(turn) * (4.6 * k * Math.sin(lean) - back), t, [-lean, (hash(x, z, 7) - 0.5) * 0.5], k, small);
    }
  };
  const taken: [number, number, number][] = [], off = (x: number) => Math.abs(x - FALL.x), up = (x: number, z: number, d = 1.9) => onLine(FALL.climb, x, z).d < d;
  // (would a plate `half` high there stand in the way up? not if its head is under the path, nor if its foot is over a body on it)
  const blocks = (x: number, y: number, z: number, half: number, d: number) => {
    const o = onLine(FALL.climb, x, z), [a, b] = [FALL.climb[o.k], FALL.climb[o.k + 1]], way = ground(a[0] + (b[0] - a[0]) * o.t, a[1] + (b[1] - a[1]) * o.t);
    return o.d < d && y + half * 0.8 > way && y - half < way + 2.1;
  };
  const bowl: [number, number, number, number] = [FALL.x - 18, FALL.x + 18, FALL.z - 6, FALL.z + 22];
  wall(...bowl, 6.4, 0.82, (x, z) => off(x) > 7.2 || z < FALL.z + 4, false, 4.6);
  wall(...bowl, 3.4, 0.42, (x, z) => off(x) > 5.4 || z < FALL.z + 4, false, 2.9);
  wall(...bowl, 1.7, 0.27, (x, z) => off(x) > 4.7 || z < FALL.z + 4, true, 1.45);
  // THE NOSES the fall breaks on: rock standing out of the wall between its strands, from each lip down, so that it
  // comes down as two or three waters and not as one white strip
  FALL.leaps.forEach((L, l) => {
    const foot = l === 0 ? FALL.ledge : FALL.pool, strands = [...L.strands].sort((p, q) => p[0] - q[0]);
    for (let n = 0; n + 1 < strands.length; n++) {
      const [dx, w] = strands[n], [ex, v] = strands[n + 1], gap = (dx + w / 2 + ex - v / 2) / 2;
      for (let y = L.y + 0.1, k = 0; y > foot + 0.8; y -= 1.5 + 1.1 * hash(k, n, 90 + l), k++) {
        const h = (i: number) => hash(k * 5 + n, l, 91 + i), x = FALL.x + gap + 0.5 * (h(0) - 0.5) + (L.y - y) * 0.012 * (n ? 1 : -1), s = 0.95 + 0.75 * h(1);
        let z = L.z - 8;
        while (z < L.z + 1.5 && ground(x, z) < y) z += 0.15;
        lump(x, y - 0.45 * s, z - (k ? 0.1 + 0.35 * h(2) : -0.25), h(3) * 6.28, [0.9 * (h(4) - 0.5), 0.9 * (h(5) - 0.5)], s, true);
      }
    }
  });
  // (and lumps of it wherever the wall is bare yet, most of them up the west side by the way to the ledge, where a plate would stand in it)
  for (let gx = bowl[0]; gx < bowl[1]; gx += 1.5) for (let gz = bowl[2]; gz < bowl[3]; gz += 1.5) {
    const x = gx + 0.9 * (hash(gx, gz, 60) - 0.5), z = gz + 0.9 * (hash(gx, gz, 61) - 0.5), [dx, dz] = fall(x, z, 1.2), s = Math.hypot(dx, dz), k = 1 + 0.9 * hash(gx, gz, 62);
    if (s < 1.1 || off(x) < 5 || hash(gx, gz, 63) > 0.8) continue;
    // (a wall's lump at any height of the wall under the spot)
    const y = ground(x, z) - (hash(gx, gz, 64) - 0.5) * Math.min(3, s), o = onLine(FALL.climb, x, z);
    if (o.d < 0.75 + 0.75 * k || taken.some((q) => Math.hypot(q[0] - x, q[1] - y, q[2] - z) < 1.1)) continue;
    lump(x - (dx / s) * 0.1, y - 0.5 * k, z - (dz / s) * 0.1, hash(gx, gz, 65) * 6.28, [1.2 * (hash(gx, gz, 66) - 0.5), 1.2 * (hash(gx, gz, 67) - 0.5)], k, true);
  }
  // (the mine's face and cheeks, and the brow over its mouth: the timbers stand proud of the rock)
  const M = ADIT;
  for (const [dx, dy, dz, k, r] of [[-7.4, -0.6, 0.4, 0.86, 0.12], [7.2, -0.5, 0.5, 0.82, -0.1], [-4.2, -0.3, -0.2, 0.36, 0.25], [4.3, -0.2, -0.2, 0.38, -0.3], [-3.9, 2.8, -0.1, 0.38, -0.2], [4, 2.9, 0, 0.36, 0.2], [0.2, 4.15, -0.45, 0.4, 0.08], [-2.4, 4.3, -0.25, 0.36, 0.35], [2.5, 4.25, -0.2, 0.38, -0.3], [-1.2, 6.9, 0.1, 0.42, -0.2], [1.8, 7.1, 0.2, 0.4, 0.25]]) put('mountainside', M.x + dx, M.y + dy, M.face + dz, Math.PI + r, [-0.12, 0.05 * dx * r], k);
  for (const [dx, dz, s] of [[-1.9, 0, 0.75], [-0.6, -0.25, 0.55], [0.7, 0.05, 0.9], [2.1, -0.1, 0.6]]) lump(M.x + dx, M.y + 4.28, M.face - 0.45 + dz, dx * 3, [0.2 * dx, 0.15], s);
  wall(M.x - 15, M.x + 15, M.yard.z0 + 1, M.face + 5, 3.4, 0.36, (x, z) => Math.abs(x - M.x) > 4.6 || z > M.face + 3);
  // THE FEET: what has come down, big in the pool's edge and small beyond it, none on the way in
  for (let k = 0; k < 46; k++) {
    const a = hash(k, 1, 20) * 6.283, r = 5.5 + 8.5 * hash(k, 2, 21), x = FALL.x + Math.sin(a) * r, z = FALL.z + 1 + Math.cos(a) * r * (Math.cos(a) > 0 ? 0.8 : 1.35), [dx, dz] = fall(x, z), s = hash(k, 3, 22);
    if (Math.hypot(dx, dz) > 1.1 || (off(x) < 1.7 && z > FALL.z) || up(x, z) || onLine([[-734, 435], [-729, 439.5]], x, z).d < waySide) continue;
    const y = ground(x, z), big = s > 0.62, scale = big ? 1.1 + 1.3 * hash(k, 4, 23) : 0.3 + 0.6 * hash(k, 4, 23);
    lump(x, y - 0.28 * scale, z, hash(k, 5, 24) * 6.28, [0.25 * (hash(k, 6, 25) - 0.5), 0.25 * (hash(k, 7, 26) - 0.5)], scale, !big);
  }
  // (and at the mine: waste too big to barrow, off either side of the yard and down the tip)
  for (let k = 0; k < 60; k++) {
    const u = hash(k, 8, 30), z = ADIT.tip.z1 - 7 + u * 24, side = k % 2 ? 1 : -1, x = ADIT.x + ADIT.tip.bend * Math.max(0, 1 - u * 1.25) + side * (ADIT.tip.half + 0.7 + 6.5 * hash(k, 9, 31) ** 1.6), s = 0.25 + 0.55 * hash(k, 10, 32) ** 2;
    lump(x, ground(x, z) - 0.2 * s, z, hash(k, 11, 33) * 6.28, [0.4 * (hash(k, 12, 34) - 0.5), 0.4 * (hash(k, 13, 35) - 0.5)], s, true);
  }
  return out;
}
