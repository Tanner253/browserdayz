// The waiting room of Priozerny's bus station: the board of departures, every one of them struck off, two ticket windows
// under it, and the counter where luggage was left and never asked for.

import type * as THREE from 'three';
import { DARK, LINEN, SIGN, TIMES, sign } from './cells';
import type { Cell, Laid } from './laid';
import { hungBoard } from './lobby';

/** the evacuation's paper off the town's noticeboard, stuck on a pane */
const ORDER: Cell = [1076, 108, 286, 362], STEEL: Cell = [4, 1026, 60, 8];

/** a ticket window: its frame, the pane with its curtain drawn, the bars, the shelf for the money */
function till(s: Laid, x: number, name: number, order: boolean) {
  const a = x - 0.6, b = x + 0.6, y0 = 1.04, y1 = 1.94;
  s.face(a, b, y0, y1, 0.012, DARK, 0.8).face(a + 0.05, x + 0.18, y0 + 0.3, y1, 0.016, LINEN, 0.55).face(x + 0.24, b, y0 + 0.26, y1, 0.016, LINEN, 0.5);
  for (const [l, r, d, u] of [[a - 0.06, a, y0 - 0.06, y1 + 0.06], [b, b + 0.06, y0 - 0.06, y1 + 0.06], [a, b, y1, y1 + 0.06], [a, b, y0 - 0.06, y0], [a, b, y0 + 0.24, y0 + 0.27]] as const) s.block(l, r, d, u, 0, 0.055, [0, 40, 512, 40], [0, 90, 200, 40], 0.95);
  for (let k = 1; k < 9; k++) { const q = a + (k * (b - a)) / 9; s.block(q - 0.006, q + 0.006, y0 + 0.27, y1, 0.03, 0.042, STEEL, STEEL, 0.8); }
  s.block(a - 0.04, b + 0.04, y0 - 0.1, y0 - 0.06, 0, 0.27, [0, 160, 512, 30], [0, 200, 512, 120]);
  if (order) s.quad([x + 0.1, 1.38, 0.047], [x + 0.43, 1.36, 0.047], [x + 0.45, 1.78, 0.047], [x + 0.12, 1.8, 0.047], ORDER, 1.05);
  hungBoard(s, x, 2.24, 1.36, 0.255, sign(name));
}

export function busHall(s: Laid, wall: (x: number, y: number, z: number, turn: number) => THREE.Matrix4) {
  s.at(wall(0, 0, -2.4, 0));
  hungBoard(s, -1.55, 2.62, 2.7, 1.69, TIMES, 0.09);
  till(s, -3.7, SIGN.till1, false); till(s, 0.6, SIGN.till2, true);
  hungBoard(s, -8.6, 2.76, 2.5, 0.47, sign(SIGN.luggage));
  // the boards the luggage stood on, their brackets
  for (const y of [1.3, 1.86]) {
    s.block(-10.7, -6.7, y, y + 0.036, 0, 0.36, [0, 60, 512, 30], [0, 90, 512, 160]);
    for (const x of [-10.4, -9.2, -8.0, -6.95]) s.block(x - 0.02, x + 0.02, y - 0.2, y, 0, 0.03, [0, 160, 40, 200], [0, 160, 40, 200], 0.8).block(x - 0.018, x + 0.018, y - 0.035, y, 0.03, 0.3, [0, 160, 40, 40], [0, 160, 200, 40], 0.7);
  }
}
