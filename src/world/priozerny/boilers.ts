// The two boilers of PRIOZERNY's boiler house (2026-12-28): the plan has the brick they are set in (works.ts, `boilerPlan`);
// here is what is round, which a plan has no word for: the iron drum bedded in the brick, its riveted end and hatch, the
// fire doors on their frames, the glasses and the pipes to the main that goes out to the houses.

import * as THREE from 'three';
import { CITY } from '../../sim/priozerny';
import { type Stock, frame, spot } from './mesher';

export function boilers(st: Stock) {
  const b = CITY.find((q) => q.type === 'boiler_house');
  if (!b) return;
  const m = frame(b.x, b.floor, b.z, b.rot), iron = st.at('roof_iron', b.x, b.z), steel = st.at('steel', b.x, b.z), red = st.at('roof_iron_red', b.x, b.z);
  /** a round thing lying along the boiler, from z0 to z1 */
  const drum = (to: typeof iron, x: number, y: number, z0: number, z1: number, r: number, sides = 22) => to.take(new THREE.CylinderGeometry(r, r, z1 - z0, sides), m.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, (z0 + z1) / 2)), [2 * Math.PI * r, z1 - z0]);
  const pipe = (to: typeof iron, r: number, ...way: [number, number, number][]) => { for (let k = 0; k + 1 < way.length; k++) { to.pipe(spot(m, ...way[k]), spot(m, ...way[k + 1]), r, 9); if (k) to.take(new THREE.SphereGeometry(r * 1.12, 10, 8), m.clone().multiply(new THREE.Matrix4().makeTranslation(...way[k]))); } };
  for (const x of [-3, 2.6]) {
    drum(iron, x, 2.28, -4.0, -0.98, 0.78);
    for (const z of [-3.96, -3.0, -2.05, -1.02]) drum(steel, x, 2.28, z - 0.045, z + 0.045, 0.805);
    // (the end: a hatch on its bolts, two glasses, a dial)
    drum(steel, x, 2.36, -1.0, -0.93, 0.27, 16);
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; drum(steel, x + Math.sin(a) * 0.22, 2.36 + Math.cos(a) * 0.22, -0.95, -0.9, 0.022, 6); }
    drum(steel, x + 0.46, 2.62, -1.0, -0.92, 0.1, 14);
    pipe(steel, 0.018, [x - 0.5, 2.1, -0.93], [x - 0.5, 2.62, -0.93]);
    // the fire doors, a handle on each, and the ash pit under them
    for (const s of [-1, 1]) { steel.slab(m, x + s * 0.21 - 0.18, x + s * 0.21 + 0.18, 0.56, 1.06, -1.16, -1.12); pipe(steel, 0.014, [x + s * 0.06, 0.74, -1.09], [x + s * 0.06, 0.92, -1.09]); }
    steel.slab(m, x - 0.36, x + 0.36, 0.3, 0.44, -1.2, -1.17);
    // up out of the drum to the main, down it a valve's red wheel; the flue behind, through the roof
    pipe(iron, 0.075, [x, 3.0, -1.6], [x, 3.78, -1.6], [x, 3.78, -4.1]);
    red.take(new THREE.TorusGeometry(0.17, 0.018, 6, 18), m.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 3.36, -1.6 + 0.16)));
    pipe(iron, 0.22, [x, 2.9, -3.4], [x, 4.38, -3.4]);
  }
  pipe(iron, 0.11, [-5.7, 3.78, -4.1], [5.7, 3.78, -4.1]);
}
