// The truck garage: its pit boarded over, the board every tool had its painted place on, the rules nobody is left to keep.
import type * as THREE from 'three';
import { DARK, TOOLS, WOOD, boards, rule } from './cells';
import { FLOOR } from '../rudnik/bins-loft';
import type { Laid } from './laid';
import { hungBoard } from './lobby';

const chance = (n: number) => { const s = Math.sin(n * 61.3 + 1.9) * 43758.5; return s - Math.floor(s); };

/** the pit's steel lip and the sleepers over it, from the front of the bay to its back */
function pit(s: Laid, long: number) {
  const n = Math.floor(long / 0.235);
  s.quad([-0.5, 0.004, long / 2], [0.5, 0.004, long / 2], [0.5, 0.004, -long / 2], [-0.5, 0.004, -long / 2], DARK, 0.35);
  for (const x of [-0.56, 0.5]) s.block(x, x + 0.06, 0, 0.03, -long / 2, long / 2, [4, 1026, 60, 8], [4, 1026, 60, 8], 0.55);
  for (let k = 0; k < n; k++) {
    if (k === 6 || k === 7 || k === 15) continue;
    const z = -long / 2 + 0.12 + k * 0.235, turn = (chance(k) - 0.5) * 0.05, a = -0.62 + chance(k + 9) * 0.07, b = 0.62 - chance(k + 30) * 0.08, y = 0.034 + chance(k + 3) * 0.008, lit = 0.6 + chance(k + 60) * 0.35, c = boards(k, 1);
    const p = (x: number, h: number, dz: number): [number, number, number] => [x, h, z + dz + x * turn];
    s.turned(p(a, y, 0.108), p(b, y, 0.108), p(b, y, -0.108), p(a, y, -0.108), c, lit).turned(p(a, 0.004, 0.108), p(b, 0.004, 0.108), p(b, y, 0.108), p(a, y, 0.108), [c[0], 0, 20, 512], lit * 0.55).turned(p(b, 0.004, -0.108), p(a, 0.004, -0.108), p(a, y, -0.108), p(b, y, -0.108), [c[0], 0, 20, 512], lit * 0.55);
    s.quad(p(a, 0.004, -0.108), p(a, 0.004, 0.108), p(a, y, 0.108), p(a, y, -0.108), [c[0], 0, 80, 20], lit * 0.6).quad(p(b, 0.004, 0.108), p(b, 0.004, -0.108), p(b, y, -0.108), p(b, y, 0.108), [c[0], 0, 80, 20], lit * 0.6);
  }
}

export function truckGarage(s: Laid, wall: (x: number, y: number, z: number, turn: number) => THREE.Matrix4) {
  const Q = Math.PI / 2;
  s.at(wall(-2.5, 0, 1.3, 0)); pit(s, 5);
  s.at(wall(-8.3, 0, -2.3, Q)); hungBoard(s, 0, 1.92, 2.1, 1.31, TOOLS, 0.03);
  s.block(-1.09, 1.09, 1.225, 1.262, 0, 0.09, [0, 40, 512, 40], WOOD, 0.9);
  s.at(wall(0, 0, -4.3, 0)); hungBoard(s, -4.5, 2.35, 0.62, 0.93, rule(0), 0.02); hungBoard(s, -0.3, 2.2, 0.62, 0.93, rule(1), 0.02);
  s.at(wall(3.9, 0, 2.6, -Q)); hungBoard(s, 0, 1.75, 0.62, 0.93, rule(2), 0.02);
}

/** the tipping floor over the ore bins has one rule */
export function tippingFloor(s: Laid, wall: (x: number, y: number, z: number, turn: number) => THREE.Matrix4) {
  s.at(wall(1.6, FLOOR, -3.6, 0)); hungBoard(s, 0, 1.6, 0.6, 0.9, rule(0), 0.02);
}

/** the machine works in Priozerny: its rules on the posts the crane runs on */
export function craneRules(s: Laid, wall: (x: number, y: number, z: number, turn: number) => THREE.Matrix4) {
  for (const [x, back, n] of [[-6, true, 1], [0, true, 0], [6, true, 2], [-12, false, 0], [6, false, 1]] as const) { s.at(back ? wall(x, 0, -4.36, 0) : wall(x, 0, 5.62, Math.PI)); hungBoard(s, 0, 1.95, 0.46, 0.69, rule(n), 0.02); }
}
