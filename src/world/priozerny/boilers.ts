// The two boilers of PRIOZERNY's boiler house (2026-12-28; real models since that day, `works_boiler` in the plan, works.ts):
// what joins them to the house, which a plan has no word for: the steam pipe from each one's valve to the main that goes
// out to the houses, and the flue from its stack through the roof.

import * as THREE from 'three';
import { CITY } from '../../sim/priozerny';
import { type Stock, frame, spot } from './mesher';

export function boilers(st: Stock) {
  const b = CITY.find((q) => q.type === 'boiler_house');
  if (!b) return;
  const m = frame(b.x, b.floor, b.z, b.rot), iron = st.at('roof_iron', b.x, b.z);
  const pipe = (r: number, ...way: [number, number, number][]) => { for (let k = 0; k + 1 < way.length; k++) { iron.pipe(spot(m, ...way[k]), spot(m, ...way[k + 1]), r, 9); if (k) iron.take(new THREE.SphereGeometry(r * 1.12, 10, 8), m.clone().multiply(new THREE.Matrix4().makeTranslation(...way[k]))); } };
  for (const x of [-3, 2.6]) {
    // (round its own flue, not through it)
    pipe(0.075, [x, 2.5, -0.72], [x, 3.5, -0.72], [x + 0.5, 3.5, -0.72], [x + 0.5, 3.5, -4.1], [x + 0.5, 3.78, -4.1]);
    pipe(0.15, [x, 2.6, -3.85], [x, 4.38, -3.85]);
  }
  pipe(0.11, [-5.7, 3.78, -4.1], [5.7, 3.78, -4.1]);
}
