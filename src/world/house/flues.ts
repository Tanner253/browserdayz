// The stoves' pipes (2026-12-28): both stoves are scanned with a hand's breadth of pipe on them and no more, and every
// one stood in its room with its smoke going nowhere. Each has its pipe up to the ceiling, a collar where it goes through.
import * as THREE from 'three';
import type { Furn } from '../blueprints/types';
import type { HouseJob } from './parts';
import { Shape } from './shape';

/** where on its model a stove's stub of pipe is: across, along, its top, how thick (measured off the models) */
const STUB: Record<string, [number, number, number, number]> = {
  scandinavian_masonry_heater: [-0.027, -0.292, 2.36, 0.1],
  wood_stove: [0, -0.097, 1.35, 0.1],
};
const SIDES = 14, TILE = 1.2;

/** round a middle, from one height and thickness to the next: smooth about, a hard edge at each ring */
function turned(s: Shape, x: number, z: number, line: [number, number][]) {
  for (let i = 1; i < line.length; i++) {
    const [y0, r0] = line[i - 1], [y1, r1] = line[i], l = Math.hypot(y1 - y0, r1 - r0) || 1, ny = -(r1 - r0) / l, nr = (y1 - y0) / l;
    const ring = (y: number, r: number, v: number) => Array.from({ length: SIDES + 1 }, (_, k) => {
      const a = (k / SIDES) * Math.PI * 2, c = Math.cos(a), g = Math.sin(a);
      return { p: [x + r * c, y, z - r * g] as [number, number, number], n: [c * nr, ny, -g * nr] as [number, number, number], uv: [(a * 0.1) / TILE, v / TILE] as [number, number] };
    });
    s.skin([ring(y0, r0, y0), ring(y1, r1, y1 + Math.abs(r1 - r0))]);
  }
}

/** @param storeys each storey's floor, how high its ceiling is over that, and what stands on it */
export function flues(job: HouseJob, storeys: { y: number; h: number; stood: Furn[] }[]) {
  for (const { y, h, stood } of storeys) for (const f of stood) {
    const stub = STUB[f.id];
    if (!stub) continue;
    const k = f.scale ?? 1, r = stub[3] * k + 0.004, foot = (f.y ?? 0) + stub[2] * k - 0.05, top = h;
    if (top - foot < 0.12) continue;
    const c = Math.cos(f.rot), g = Math.sin(f.rot), x = f.x + (stub[0] * c + stub[1] * g) * k, z = f.z + (-stub[0] * g + stub[1] * c) * k;
    job.part({ paint: 'steel', shape: `flue|${f.id}|${k}|${foot.toFixed(3)}|${top.toFixed(3)}`, at: new THREE.Matrix4().makeTranslation(x, y, z), far: 45, make: () => {
      const s = new Shape(), line: [number, number][] = [[foot, r + 0.008], [foot + 0.05, r + 0.008], [foot + 0.05, r]];
      // (a length of pipe is a metre: a lap where each goes into the next)
      for (let j = foot + 0.8; j < top - 0.25; j += 0.95) line.push([j, r], [j, r + 0.006], [j + 0.045, r + 0.006], [j + 0.045, r]);
      line.push([top - 0.02, r], [top - 0.02, r + 0.075], [top, r + 0.08]);
      turned(s, 0, 0, line);
      return s.made();
    } });
  }
}
