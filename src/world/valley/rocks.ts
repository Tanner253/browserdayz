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
  // THE WALLS: a piece every few metres over whatever is as good as sheer, its face out along the ground's fall
  const wall = (x0: number, x1: number, z0: number, z1: number, step: number, keep: (x: number, z: number) => boolean) => {
    for (let gx = x0; gx < x1; gx += step) for (let gz = z0; gz < z1; gz += step) {
      const x = gx + (hash(gx, gz, 1) - 0.5) * step * 0.8, z = gz + (hash(gx, gz, 2) - 0.5) * step * 0.8, [dx, dz] = fall(x, z, 1.4), s = Math.hypot(dx, dz);
      if (s < 1.5 || !keep(x, z)) continue;
      const turn = Math.atan2(-dx, -dz), big = hash(gx, gz, 3), k = 0.62 + 0.55 * hash(gx, gz, 4), y = ground(x, z);
      // (set back in it by what its rock goes back, its foot below the spot, its head leaning a little into the wall)
      if (big > 0.42) put('rock_face_01', x + Math.sin(turn) * 0.35, y - 1.7 * k, z + Math.cos(turn) * 0.35, turn + (hash(gx, gz, 5) - 0.5) * 0.7, [-0.12 - 0.2 * hash(gx, gz, 6), (hash(gx, gz, 7) - 0.5) * 0.4], k * 1.15);
      else put('namaqualand_boulder_04', x, y - 1.1 * k, z, hash(gx, gz, 8) * 6.28, [0.3 * (hash(gx, gz, 9) - 0.5), 0.3 * (hash(gx, gz, 10) - 0.5)], 0.9 + k);
    }
  };
  const wet = (x: number, z: number) => Math.abs(x - FALL.x) < 2.3 && z > FALL.z + 4, up = (x: number, z: number) => onLine(FALL.climb, x, z).d < 1.9;
  wall(FALL.x - 15, FALL.x + 17, FALL.z - 6, FALL.z + 21, 2.7, (x, z) => !wet(x, z) && !up(x, z));
  wall(ADIT.x - 13, ADIT.x + 13, ADIT.yard.z0, ADIT.face + 3, 2.6, (x, z) => Math.abs(x - ADIT.x) > 3.6 && z > ADIT.yard.z0 + 2);
  // (over the mine's mouth, where the brow is likeliest to come down on whoever stands there)
  for (const [dx, dy, k] of [[-3.4, 4.6, 0.95], [0.4, 6.1, 1.1], [3.6, 4.9, 0.9]]) put('rock_face_01', ADIT.x + dx, ADIT.y + dy, ADIT.face + 0.7, Math.PI + dx * 0.1, [-0.1, dx * 0.05], k);
  // THE FALL'S LIP: rock either side of the notch, and mossed slabs on the ledge the water breaks on
  for (const [dx, y, z, k] of [[-3.1, 58.6, 464.2, 1], [3.2, 58.9, 464, 0.95], [-4.4, 60.6, 466.8, 1.1], [4.6, 61, 467, 1.1]]) put('namaqualand_boulder_04', FALL.x + dx, y, z, dx * 2.1, [0.1, -0.06 * dx], k);
  for (const [dx, dz, k, r] of [[-3.6, 12.6, 0.42, 0.4], [3.4, 12.2, 0.38, 2.2], [0.4, 14.4, 0.3, 4.2]]) put('rock_moss_set_02', FALL.x + dx, FALL.ledge + 0.02, FALL.z + dz, r, [0, 0], k);
  // THE FEET: what has come down, big in the pool's edge and small beyond it, none on the way in
  for (let k = 0; k < 74; k++) {
    const a = hash(k, 1, 20) * 6.283, r = 5.5 + 8.5 * hash(k, 2, 21), x = FALL.x + Math.sin(a) * r, z = FALL.z + 1 + Math.cos(a) * r * (Math.cos(a) > 0 ? 0.8 : 1.35), [dx, dz] = fall(x, z), s = hash(k, 3, 22);
    if (Math.hypot(dx, dz) > 1.1 || (Math.abs(x - FALL.x) < 1.7 && z > FALL.z) || up(x, z) || onLine([[-734, 435], [-729, 439.5]], x, z).d < waySide) continue;
    const y = ground(x, z), big = s > 0.62, id = big ? (k % 3 ? 'namaqualand_boulder_03' : 'boulder_01') : k % 2 ? 'boulder_01' : 'namaqualand_boulder_05', scale = big ? 0.8 + 0.9 * hash(k, 4, 23) : 0.35 + 0.5 * hash(k, 4, 23);
    put(id, x, y - 0.28 * scale, z, hash(k, 5, 24) * 6.28, [0.25 * (hash(k, 6, 25) - 0.5), 0.25 * (hash(k, 7, 26) - 0.5)], scale, !big);
  }
  for (const [x, z, k, r] of [[-729.6, 436.4, 0.5, 0.3], [-711.4, 441.2, 0.55, 2.1], [-714.8, 434.4, 0.42, 4]]) put('rock_moss_set_01', x, ground(x, z) - 0.08, z, r, [0, 0], k);
  // (and at the mine: waste too big to barrow, off either side of the yard and down the tip)
  for (let k = 0; k < 60; k++) {
    const u = hash(k, 8, 30), z = ADIT.tip.z1 - 7 + u * 24, side = k % 2 ? 1 : -1, x = ADIT.x + ADIT.tip.bend * Math.max(0, 1 - u * 1.25) + side * (ADIT.tip.half + 0.7 + 6.5 * hash(k, 9, 31) ** 1.6), s = 0.25 + 0.55 * hash(k, 10, 32) ** 2;
    put(k % 3 ? 'namaqualand_boulder_05' : 'boulder_01', x, ground(x, z) - 0.2 * s, z, hash(k, 11, 33) * 6.28, [0.4 * (hash(k, 12, 34) - 0.5), 0.4 * (hash(k, 13, 35) - 0.5)], s, true);
  }
  return out;
}
