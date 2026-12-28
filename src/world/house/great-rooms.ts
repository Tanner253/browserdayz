// The two great rooms that were let down by a flat lid (2026-12-27): the cathedral, whose ceiling is now boards on dark
// beams with a painted frieze under them, and the machine hall of the works, whose floor above stands on ribs of
// concrete, pipes along its back wall. All of it only seen: what stops a body is where it was.
import * as THREE from 'three';
import { at, type HouseJob } from './parts';
import type { RoomFace } from './insides';
import { Shape } from './shape';

export const CHURCH = /^(cathedral|cathedral_arm|cathedral_apse|chapel)$/;
const n = (v: number) => v.toFixed(2), T = 0.2;

/** @param storeys the floors' feet and heights, from the ground up @param clear stretches of x left free of ribs: a stairwell */
export function greatRooms(job: HouseJob, faces: RoomFace[], storeys: { y: number; h: number }[], clear: [number, number][]) {
  if (CHURCH.test(job.type)) church(job, faces, storeys[0]);
  else if (job.type === 'works_hall') works(job, storeys[0], clear);
}

function church(job: HouseJob, faces: RoomFace[], st: { y: number; h: number }) {
  const small = job.w < 9, wide = small ? 0.2 : 0.3, deep = small ? 0.24 : 0.4, count = Math.max(2, Math.round((job.w - 0.4) / 2.7)), t = job.tile('planks_ext');
  job.part({
    paint: 'planks_ext', shape: `great|${n(job.w)}x${n(job.d)}|${count}`, at: at(0, st.y + st.h, 0), far: 80,
    make: () => {
      const s = new Shape(), z = job.d / 2 - T, x0 = -job.w / 2 + T, step = (job.w - 2 * T) / count;
      for (let k = 0; k < count; k++) {
        const x = x0 + step * (k + 0.5), lie = { along: 'x' as const, shift: [k * 0.27, k * 0.4] as [number, number] };
        // (this picture's boards lie, where the others' stand: turned on the faces seen from below, and the grain runs with the beam)
        s.box(x - wide / 2, x + wide / 2, -deep, 0.02, -z, z, t, { not: 'zZY', ...lie });
        // (its ends on corbels, cut back under it in two steps)
        for (const e of [-1, 1]) for (const [out, y0, y1] of [[0.62, -deep - 0.16, -deep + 0.01], [0.34, -deep - 0.34, -deep - 0.15]]) {
          const a = e * z, b = e * (z - out);
          s.box(x - wide / 2 + 0.03, x + wide / 2 - 0.03, y0, y1, Math.min(a, b), Math.max(a, b), t, { not: e > 0 ? 'Z' : 'z', ...lie });
        }
      }
      // (and the plate along each long wall that they lie on)
      for (const e of [-1, 1]) s.box(x0, -x0, -0.2, 0.02, Math.min(e * z, e * (z - 0.16)), Math.max(e * z, e * (z - 0.16)), t, { not: e > 0 ? 'ZY' : 'zY' });
      return s.made();
    },
  });
  // the frieze: a band of dull red on the lime between two white lines, over the heads of the windows
  if (!small) for (const f of faces) {
    const top = f.h - deep - 0.42, foot = top - 0.5;
    if (f.L < 1.5 || f.cuts.some((c) => c.y1 > foot && c.y0 < top)) continue;
    const band = (paint: 'paint_rose' | 'office_dado', y0: number, y1: number, out: number) => job.part({
      paint, shape: `frieze|${n(f.L)}|${n(y0)}|${n(y1)}`, at: f.G, far: 80,
      make: () => new Shape().box(0.004, f.L - 0.004, y0, y1, 0, out, job.tile(paint), { not: 'z' }).made(),
    });
    band('paint_rose', foot, top, 0.008);
    band('office_dado', foot - 0.05, foot, 0.016);
    band('office_dado', top, top + 0.05, 0.016);
  }
}

function works(job: HouseJob, st: { y: number; h: number }, clear: [number, number][]) {
  const hw = job.w / 2 - T, hd = job.d / 2 - T, t = job.tile('wall_concrete'), sig = `${n(job.w)}x${n(job.d)}`;
  job.part({
    paint: 'wall_concrete', shape: `ribs|${sig}`, at: at(0, st.y + st.h, 0), far: 80,
    make: () => {
      const s = new Shape(), free = (x: number) => !clear.some(([a, b]) => x > a - 0.2 && x < b + 0.2);
      for (let x = -hw + 1.3; x < hw - 0.5; x += 3) {
        if (free(x)) s.box(x - 0.13, x + 0.13, -0.27, 0.03, -hd, hd, t, { not: 'zZY', shift: [x * 0.13, 0.2] });
        // (a light rib half way between two)
        if (free(x + 1.5) && x + 1.5 < hw - 0.3) s.box(x + 1.44, x + 1.56, -0.13, 0.03, -hd, hd, t, { not: 'zZY', shift: [x * 0.21, 0.5] });
      }
      return s.made();
    },
  });
  // two pipes the length of the back wall, one lagged, on hooks; the thinner turns down to the floor at its end
  const pipe = (paint: 'steel' | 'cold_steel', r: number, list: [[number, number, number], [number, number, number]][]) => job.part({
    paint, shape: `hallpipe|${paint}|${sig}`, at: at(0, st.y, 0), far: 80,
    make: () => {
      const s = new Shape(), tile = job.tile(paint), N = 8;
      for (const [a, b] of list) {
        const A = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(A), long = way.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize());
        s.skin([0, 1].map((e) => Array.from({ length: N + 1 }, (_, i) => {
          const o = new THREE.Vector3(Math.cos((-i / N) * Math.PI * 2), 0, Math.sin((-i / N) * Math.PI * 2)).applyQuaternion(q), p = o.clone().multiplyScalar(r).add(A).addScaledVector(way, e);
          return { p: p.toArray() as [number, number, number], n: o.toArray() as [number, number, number], uv: [((i / N) * Math.PI * 2 * r) / tile, (e * long) / tile] as [number, number] };
        })));
      }
      for (let x = -hw + 0.8; x < hw; x += 2.4) if (paint === 'steel') s.box(x - 0.015, x + 0.015, st.h - 0.5, st.h, -hd + 0.28, -hd + 0.31, tile).box(x - 0.015, x + 0.015, st.h - 0.52, st.h - 0.49, -hd, -hd + 0.31, tile);
      return s.made();
    },
  });
  const y = st.h - 0.34;
  pipe('cold_steel', 0.075, [[[-hw, y, -hd + 0.19], [hw, y, -hd + 0.19]]]);
  pipe('steel', 0.032, [[[-hw + 0.09, y - 0.12, -hd + 0.09], [hw, y - 0.12, -hd + 0.09]], [[-hw + 0.09, 0, -hd + 0.09], [-hw + 0.09, y - 0.12, -hd + 0.09]]]);
}
