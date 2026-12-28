// The floor over the ore bins, where the cars were tipped (2026-12-28; it was a bare room of boards over three gates in
// the ceiling below): a hopper of planks over every gate, the rails the cars came in on, the hoist on its beam, and a
// curtain round the corner where somebody has slept since. Made after everything else of the works, so that the dice of
// what stood here before it fall as they did.
import { SLAB } from '../blueprints/types';
import { skip } from './incline';
import type { Kit, P3 } from './timber';

/** the upper floor: over the room below and the slab between */
export const FLOOR = 3.7 + SLAB;

export function binsLoft(k: Kit, place: (x: number, y: number, z: number) => P3) {
  const T = (x: number, y: number, z: number) => place(x, FLOOR + y, z);
  const box = (stuff: 'plank' | 'timber' | 'rust', x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, solid = false) => { const a = T(x0, y0, z0), b = T(x1, y1, z1); k.box(stuff, a[0], b[0], a[1], b[1], a[2], b[2], { solid }); };
  // the hoppers, each over its gate (machines.ts, bins): one heaped, one half let down, one nearly run out
  for (const [x, full] of [[-6.4, 0.45], [-1.8, 0.86], [2.8, 0.2]] as const) {
    const a = x - 0.78, b = x + 0.78, c = 0.92, d = 2.48, h = 0.94, t = 0.07;
    box('plank', a, b, 0, h, c, c + t, true); box('plank', a, b, 0, h, d - t, d, true); box('plank', a, a + t, 0, h, c + t, d - t, true); box('plank', b - t, b, 0, h, c + t, d - t, true);
    for (const px of [a - 0.05, b - 0.05]) for (const pz of [c - 0.05, d - 0.05]) box('timber', px, px + 0.1, 0, h + 0.07, pz, pz + 0.1);
    for (const y of [0.2, 0.68]) { box('rust', a - 0.012, b + 0.012, y, y + 0.07, c - 0.014, c); box('rust', a - 0.012, b + 0.012, y, y + 0.07, d, d + 0.014); box('rust', a - 0.014, a, y, y + 0.07, c, d); box('rust', b, b + 0.014, y, y + 0.07, c, d); }
    // the ore in it: highest under where the cars tipped, drawn down over the gate
    const N = 7, at = (i: number, j: number): P3 => { const u = i / N, v = j / N, s = Math.sin(u * Math.PI) * Math.sin(v * Math.PI), n = Math.sin((i * 3.7 + j * 5.1 + x) * 2.3); return T(a + t + u * (b - a - 2 * t), Math.max(0.04, full + (full > 0.6 ? 0.34 : -0.3) * s + (i % N && j % N ? 0.045 * n : 0)), c + t + v * (d - c - 2 * t)); };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) k.face('rock', at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
    k.rod('rust', T(b + 0.2, 0.02, c + 0.2), T(b + 0.34, 1.12, c + 0.05), 0.02, 5).rod('rail', T(b + 0.33, 1.0, c + 0.06), T(b + 0.35, 1.2, c + 0.04), 0.03, 6);
  }
  // the rails let into the floor, a car of ore that was never tipped and an empty one
  for (const z of [-0.89, -0.17]) k.beam('rail', T(-8.7, 0.012, z), T(6.6, 0.012, z), 0.06, 0.05);
  box('timber', 6.6, 6.75, 0, 0.24, -1.05, -0.01, true);
  skip(k, T(5.4, 0.03, -0.53), [1, 0, 0], { ore: true });
  skip(k, T(-3.4, 0.03, -0.53), [1, 0, 0]);
  // the hoist: a beam the length of the floor over the hoppers, its block and its hook
  k.beam('rust', T(-8.75, 2.44, 1.7), T(8.75, 2.44, 1.7), 0.12, 0.18);
  for (const y of [2.34, 2.54]) k.beam('rust', T(-8.75, y, 1.7), T(8.75, y, 1.7), 0.2, 0.025);
  k.wheel('rail', T(0.42, 2.18, 1.7), [0, 0, 1], 0.13, { rim: 0.05, deep: 0.07, spokes: 4 });
  for (const s of [-0.12, 0.12]) k.rod('rail', T(0.42 + s, 2.18, 1.7), T(0.42 + s * 0.35, 1.16, 1.7), 0.012, 4);
  k.rod('rust', T(0.42, 1.18, 1.7), T(0.42, 1.0, 1.7), 0.045, 6).rod('rail', T(0.42, 1.0, 1.7), T(0.5, 0.88, 1.7), 0.02, 5).rod('rail', T(0.5, 0.88, 1.7), T(0.56, 0.98, 1.7), 0.016, 5);
  // the curtain on its cord, drawn half back
  k.rope(T(-3.28, 2.06, -3.55), T(-3.28, 2.06, -1.3), 0.05, 0.006, 'rail');
  const M = 18, fold = (i: number, y: number): P3 => T(-3.28 + 0.06 * Math.sin(i * 1.9) * (y < 1 ? 1.25 : 0.8), y, -3.5 + (i / M) * 1.35);
  for (let i = 0; i < M; i++) k.face('linen', fold(i, 0.28), fold(i + 1, 0.28), fold(i + 1, 2.03), fold(i, 2.03), { both: true });
}
