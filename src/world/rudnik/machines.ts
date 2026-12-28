// WHAT THE WORKS WORKED WITH, inside its buildings on the north rim and down the cliff (src/world/rudnik/works-plans.ts):
// the drum that wound the cages, the jaws and the hopper over them, the tubs the ore settled in, the two mills, the
// gates of the bins, the winch of the incline. And what ties the houses together out of doors: the stairs from one to
// the next, the launders the wash ran down. Each house stands square to the world, its own frame the world's.

import { WORKS_DECKS, WORKS_FLIGHTS } from '../../sim/rudnik-works';
import type { BuildingPlot } from '../worldgen/layout';
import { binsLoft } from './bins-loft';
import { mix, type Kit, type P3 } from './timber';
import { postDown } from './trestle';

type Ground = (x: number, z: number) => number;

function winding(k: Kit, T: (x: number, y: number, z: number) => P3) {
  // the drum in its cradle, cheeks and brake rim, the ropes off its top and out by the slot
  k.rod('timber', T(-1.05, 1.75, -0.6), T(1.05, 1.75, -0.6), 1.28, 18, { solid: true });
  for (let i = -6; i <= 6; i++) if (Math.abs(i) > 1) k.rod('rail', T(i * 0.13 - 0.05, 1.75, -0.6), T(i * 0.13 + 0.05, 1.75, -0.6), 1.33, 16);
  for (const s of [-1.12, 1.12]) k.wheel('rust', T(s, 1.75, -0.6), [1, 0, 0], 1.62, { spokes: 8, rim: 0.2, deep: 0.1 });
  k.wheel('steel', T(1.5, 1.75, -0.6), [1, 0, 0], 1.3, { spokes: 6, rim: 0.14, deep: 0.16 }).rod('rail', T(-1.7, 1.75, -0.6), T(2.3, 1.75, -0.6), 0.1, 8);
  for (const s of [-1.6, 1.85]) { k.box('concrete', ...span(T(s - 0.22, 0, -1.3), T(s + 0.22, 1.5, 0.1)), { solid: true }); k.beam('rust', T(s, 1.72, -0.9), T(s, 1.72, -0.3), 0.36, 0.4); }
  k.rod('steel', T(2.1, 0.72, -0.6), T(3.1, 0.72, -0.6), 0.5, 12, { solid: true }).box('rust', ...span(T(2.0, 0, -1.1), T(3.2, 0.3, -0.1)));
  for (const s of [-0.68, 0.68]) k.rod('rail', T(s * 0.8, 3.06, -0.9), T(s * 0.7, 4.0, 4.2), 0.025, 5);
  k.box('steel', ...span(T(0.9, 0, 2.05), T(1.5, 0.95, 2.4)), { solid: true });
  for (const s of [1.0, 1.2, 1.4]) k.rod('rust', T(s, 0.9, 2.2), T(s, 1.45, 2.05 + k.jog(0.12)), 0.016, 5);
}
/** two corners as a box wants them */
const span = (a: P3, b: P3): [number, number, number, number, number, number] => [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[2], b[2])];

function crusher(k: Kit, T: (x: number, y: number, z: number) => P3) {
  // the floor over the jaws, where the gallery from the headframe comes in: windows over the river; its stair along the front wall
  const h = 4.5;
  k.deck(T(-6.78, h, 2.75), T(-1.4, h, 2.75), 3.7, { bearers: false });
  for (const x of [-6.6, -4.0, -1.5]) for (const z of [1.0, 4.5]) k.beam('timber', T(x, 0, z), T(x, h - 0.18, z), 0.2, 0.2, { solid: true });
  for (const z of [1.0, 4.5]) k.beam('timber', T(-6.78, h - 0.3, z), T(-1.4, h - 0.3, z), 0.18, 0.26);
  for (const x of [-5.4, -2.7]) k.beam('timber', T(x, h - 0.28, 0.95), T(x, h - 0.28, 4.6), 0.14, 0.22);
  k.stairs(T(-1.4, h, 4.1), T(3.5, 0.02, 4.1), 1.1, { rail: 'right' });
  k.rail([T(-1.42, h, 3.5), T(-1.42, h, 1.9)]).rail([T(-1.42, h, 0.92), T(-6.7, h, 0.92)]);
  // the belt's head and the hopper it fed; the jaws under it, two flywheels, the motor and its belt
  k.beam('char', T(-7.3, h + 0.6, 1.38), T(-0.7, h + 0.86, 1.38), 0.62, 0.05).rod('rust', T(-0.7, h + 0.72, 1.04), T(-0.7, h + 0.72, 1.72), 0.16, 10);
  for (const z of [1.04, 1.72]) k.beam('rust', T(-7.3, h + 0.5, z), T(-0.6, h + 0.76, z), 0.06, 0.16);
  for (const x of [-5.6, -3.4, -1.6]) for (const z of [1.04, 1.72]) k.beam('rust', T(x, h, z), T(x, h + 0.56, z), 0.06, 0.06);
  k.solid('metal', T(-7.2, h + 0.4, 1.38), T(-0.7, h + 0.5, 1.38), 0.76, 0.8);
  const a: P3[] = [T(-1.0, 4.35, -0.2), T(1.6, 4.35, -0.2), T(1.6, 4.35, 2.4), T(-1.0, 4.35, 2.4)], b: P3[] = [T(-0.2, 2.55, 0.6), T(0.8, 2.55, 0.6), T(0.8, 2.55, 1.6), T(-0.2, 2.55, 1.6)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.face('rust', b[i], a[i], a[j], b[j], { both: true }).beam('rust', a[i], a[j], 0.1, 0.14).beam('rust', T([-0.95, 1.55, 1.55, -0.95][i], 0, [-0.15, -0.15, 2.35, 2.35][i]), a[i], 0.12, 0.12, { solid: true }); }
  k.box('steel', ...span(T(-0.55, 0.5, 0.35), T(1.35, 2.5, 1.85)), { solid: true }).box('concrete', ...span(T(-0.9, 0, 0.1), T(1.8, 0.5, 2.1)), { solid: true });
  for (const z of [0.16, 2.04]) k.wheel('rust', T(0.9, 1.75, z), [0, 0, 1], 0.86, { spokes: 6, rim: 0.15, deep: 0.16 });
  k.rod('steel', T(3.0, 0.66, 0.35), T(3.0, 0.66, 1.25), 0.4, 12, { solid: true }).box('concrete', ...span(T(2.6, 0, 0.2), T(3.4, 0.26, 1.4)));
  for (const y of [-0.78, 0.78]) k.beam('char', T(0.9, 1.75 + y, 0.16), T(3.0, 0.66 + y * 0.35, 0.16), 0.12, 0.02);
  // the carts' line in at the side, over the bars of the pit
  k.track([T(-8.2, 0, -2.5), T(1.4, 0, -2.5)]);
  k.box('char', ...span(T(-1.0, 0.0, -3.5), T(1.6, 0.012, -1.5)));
  for (let i = 0; i < 11; i++) k.beam('rail', T(-0.95 + i * 0.25, 0.03, -3.5), T(-0.95 + i * 0.25, 0.03, -1.5), 0.07, 0.06);
  for (const z of [-2.9, -2.1]) k.beam('timber', T(1.7, 0, z), T(1.7, 1.0, z), 0.2, 0.2);
  k.beam('timber', T(1.7, 0.75, -3.3), T(1.7, 0.75, -1.7), 0.22, 0.26, { solid: true });
}

function wash(k: Kit, T: (x: number, y: number, z: number) => P3) {
  // the tubs, staves in hoops, what settled left dry in them; the trough that fed them along the back wall
  for (const x of [-4.4, -1.0, 2.4]) {
    k.rod('plank', T(x, 0, 1.7), T(x, 1.15, 1.7), 1.28, 20, { solid: true }).rod('sand', T(x, 1.0, 1.7), T(x, 1.16, 1.7), 1.16, 20);
    for (const y of [0.2, 0.62, 1.04]) for (let i = 0; i < 18; i++) { const p = (i / 18) * 6.2832, q = ((i + 1) / 18) * 6.2832; k.beam('rust', T(x + Math.cos(p) * 1.3, y, 1.7 + Math.sin(p) * 1.3), T(x + Math.cos(q) * 1.3, y, 1.7 + Math.sin(q) * 1.3), 0.03, 0.07, { open: true }); }
    k.beam('timber', T(x, 1.9, 0.2), T(x, 1.9, 3.2), 0.14, 0.18).rod('rust', T(x, 1.2, 1.7), T(x, 2.5, 1.7), 0.05, 7);
    k.beam('plank', T(x, 2.42, -3.4), T(x, 1.5, 0.75), 0.4, 0.05).beam('plank', T(x - 0.2, 2.5, -3.4), T(x - 0.2, 1.58, 0.75), 0.04, 0.2).beam('plank', T(x + 0.2, 2.5, -3.4), T(x + 0.2, 1.58, 0.75), 0.04, 0.2);
  }
  k.beam('plank', T(-6.4, 2.42, -3.7), T(4.4, 2.34, -3.7), 0.62, 0.05).beam('plank', T(-6.4, 2.6, -4.0), T(4.4, 2.52, -4.0), 0.05, 0.4).beam('plank', T(-6.4, 2.6, -3.4), T(4.4, 2.52, -3.4), 0.05, 0.4);
  for (const x of [-6.2, -2.7, 0.7, 4.2]) k.beam('timber', T(x, 0, -3.42), T(x, 2.4, -3.42), 0.13, 0.13, { solid: true });
}

function mill(k: Kit, T: (x: number, y: number, z: number) => P3) {
  for (const x of [-3.4, 2.4]) {
    k.rod('steel', T(x - 1.6, 1.75, -0.9), T(x + 1.6, 1.75, -0.9), 1.05, 18, { solid: true });
    for (const o of [-1.62, -0.55, 0.55, 1.62]) k.rod('rust', T(x + o - 0.05, 1.75, -0.9), T(x + o + 0.05, 1.75, -0.9), 1.16, 18);
    // (its mouth and its toothed ring)
    k.rod('rust', T(x + 1.6, 1.75, -0.9), T(x + 2.25, 1.75, -0.9), 0.42, 12, { r1: 0.3 }).rod('rust', T(x - 2.25, 1.75, -0.9), T(x - 1.6, 1.75, -0.9), 0.3, 12, { r1: 0.42 });
    k.wheel('rust', T(x - 1.85, 1.75, -0.9), [1, 0, 0], 1.32, { spokes: 6, rim: 0.2, deep: 0.16 });
    for (const o of [-2.1, 2.1]) k.box('concrete', ...span(T(x + o - 0.2, 0, -1.5), T(x + o + 0.2, 1.42, -0.3)), { solid: true });
    k.box('rust', ...span(T(x - 1.2, 0, -1.5), T(x + 1.2, 0.5, -0.3)));
  }
  k.rod('rail', T(-6.0, 0.7, -2.3), T(4.6, 0.7, -2.3), 0.06, 7);
  for (const x of [-5.25, 0.55]) k.wheel('rust', T(x, 0.7, -2.3), [1, 0, 0], 0.42, { spokes: 5, rim: 0.12, deep: 0.16 }).beam('char', T(x, 1.12, -2.3), T(x, 2.9, -1.4), 0.12, 0.02);
}

function bins(k: Kit, T: (x: number, y: number, z: number) => P3) {
  // under the floor, over each mouth: the bin's own throat of plate, its gate and the lever that let it go
  for (const x of [-6.4, -1.8, 2.8]) {
    const a: P3[] = [T(x - 0.95, 3.6, 0.7), T(x + 0.95, 3.6, 0.7), T(x + 0.95, 3.6, 2.7), T(x - 0.95, 3.6, 2.7)], b: P3[] = [T(x - 0.42, 2.45, 1.3), T(x + 0.42, 2.45, 1.3), T(x + 0.42, 2.45, 2.1), T(x - 0.42, 2.45, 2.1)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.face('rust', b[i], a[i], a[j], b[j], { both: true }); }
    k.beam('steel', T(x - 0.55, 2.42, 1.7), T(x + 0.55, 2.42, 1.7), 0.95, 0.05).rod('rust', T(x + 0.5, 2.42, 1.7), T(x + 1.25, 2.05, 2.0), 0.025, 5);
  }
}

function winch(k: Kit, T: (x: number, y: number, z: number) => P3) {
  k.rod('timber', T(-1.2, 0.87, -0.2), T(-0.2, 0.87, -0.2), 0.34, 12, { solid: true });
  for (const x of [-1.24, -0.16]) k.wheel('rust', T(x, 0.87, -0.2), [1, 0, 0], 0.56, { spokes: 6, rim: 0.1, deep: 0.08 });
  for (const x of [-1.45, 0.4]) k.beam('timber', T(x, 0, -0.7), T(x, 0.95, -0.2), 0.16, 0.16).beam('timber', T(x, 0, 0.3), T(x, 0.95, -0.2), 0.16, 0.16).beam('timber', T(x, 0.08, -0.9), T(x, 0.08, 0.6), 0.18, 0.16);
  k.wheel('rust', T(0.2, 0.87, -0.2), [1, 0, 0], 0.42, { spokes: 5, rim: 0.12, deep: 0.1 }).rod('rail', T(-1.6, 0.87, -0.2), T(0.6, 0.87, -0.2), 0.04, 6).rod('rust', T(0.75, 0, -0.2), T(0.75, 1.2, 0.1), 0.03, 5);
}

const MACHINES: Partial<Record<string, typeof winding>> = { works_winding: winding, works_crusher: crusher, works_wash: wash, works_mill: mill, works_bins: bins, winch_house: winch };

export function buildMachines(k: Kit, ground: Ground, plots: BuildingPlot[]) {
  k.part = 'works';
  k.small(() => { for (const p of plots) MACHINES[p.type]?.(k, (x, y, z) => [p.x + x, p.floorY + y, p.z + z]); });

  // THE STAIRS from house to house, and the boards at their ends, on posts to the ground
  k.part = 'cliff';
  for (const f of WORKS_FLIGHTS) {
    k.stairs(f.top, f.foot, f.w, { stuff: f.stuff, rail: f.rail });
    const run = Math.hypot(f.top[0] - f.foot[0], f.top[2] - f.foot[2]), s: [number, number] = [(f.top[2] - f.foot[2]) / run, -(f.top[0] - f.foot[0]) / run], n = Math.max(1, Math.round(run / 3.2));
    for (let i = 0; i < n; i++) { const p = mix(f.foot, f.top, (i + 0.72) / n); for (const o of [-1, 1]) if (p[1] - 0.4 - ground(p[0], p[2]) > 0.4) postDown(k, ground, p[0] + s[0] * o * (f.w / 2 - 0.05), p[1] - 0.34, p[2] + s[1] * o * (f.w / 2 - 0.05), 0.15); }
  }
  // (the edge of the cut behind the washing house, a stride from the foot of the barracks' stair: a rail along it)
  k.rail(([[-1996.35, -546.4], [-1996.25, -544.2], [-1996.3, -541.6], [-1996.2, -538.8]] as const).map(([x, z]): P3 => [x, ground(x, z), z]));
  for (const [x0, x1, z0, z1, y] of WORKS_DECKS) {
    const longX = x1 - x0 > z1 - z0;
    if (longX) k.deck([x0, y, (z0 + z1) / 2], [x1, y, (z0 + z1) / 2], z1 - z0);
    else k.deck([(x0 + x1) / 2, y, z0], [(x0 + x1) / 2, y, z1], x1 - x0);
    for (const x of [x0 + 0.12, x1 - 0.12]) for (const z of [z0 + 0.12, z1 - 0.12]) if (y - ground(x, z) > 0.5) postDown(k, ground, x, y - 0.3, z, 0.15);
  }
  // (their open sides)
  k.rail([[-2002, 12.88, -543.4], [-2002, 12.88, -541.85], [-2004.4, 12.88, -541.85]]).rail([[-1999.95, 8.98, -531.4], [-1999.95, 8.98, -529.85], [-2002.4, 8.98, -529.85]]);
  k.rail([[-2042.6, 8.3, -394.85], [-2041.2, 8.3, -394.85]]);

  // THE LAUNDERS: what the crusher let go ran down to the wash, and from there to the mill, in troughs of boards from wall to roof
  for (const [a, b] of [[[-2012.4, 15.2, -543.3], [-2012.4, 12.3, -540.2]], [[-2007.2, 15.2, -543.3], [-2007.2, 12.3, -540.2]], [[-2010, 11.4, -531.3], [-2010, 7.1, -528.2]], [[-2012.6, 6.0, -519.3], [-2012.6, 4.6, -515.6]], [[-2005.6, 6.0, -519.3], [-2005.6, 4.6, -515.6]]] as [P3, P3][]) {
    k.beam('plank', a, b, 0.7, 0.06);
    for (const s of [-0.36, 0.36]) k.beam('plank', [a[0] + s, a[1] + 0.2, a[2]], [b[0] + s, b[1] + 0.2, b[2]], 0.05, 0.44);
    k.beam('tin', [a[0], a[1] + 0.46, a[2]], [b[0], b[1] + 0.46, b[2]], 0.86, 0.02);
  }
  k.small(() => { for (const p of plots) if (p.type === 'works_bins') binsLoft(k, (x, y, z) => [p.x + x, p.floorY + y, p.z + z]); });
}
