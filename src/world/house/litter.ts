// What lies on a room's floor (2026-12-28: papered walls, casings, furniture, and under them a floor as if swept that
// morning): along the foot of every wall the plaster that came off it, or the earth and leaves the wind brought in,
// thinner toward a door; and out over the floor a few papers, laths, broken glass, a rag. One picture (scripts/litter.mjs),
// so a house is one more thing to draw, from inside and through a door only.
import * as THREE from 'three';
import { RNG } from '../../core/noise';
import type { HouseJob } from './parts';
import type { RoomFace } from './insides';
import { PAPERS, THINGS } from './litter-pieces';
import { Shape } from './shape';

/** a hole in the floors over the ground, and the foot of the stairs on it, in the building's frame */
export interface FloorHole { x0: number; x1: number; z0: number; z1: number }

const PX = 2048, ROW = 512, ROUND = 3.4, DEEP = 1;
/** off the floor: with the paint's own offset, clear of it at any distance it is seen from */
const LIFT = 0.004;
const uv = (x: number, y: number): [number, number] => [x / PX, 1 - y / PX];

/** a line from a to b crosses the line from c to d (on the floor's plane) */
function cross(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number) {
  const side = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  return side(ax, az, bx, bz, cx, cz) * side(ax, az, bx, bz, dx, dz) < 0 && side(cx, cz, dx, dz, ax, az) * side(cx, cz, dx, dz, bx, bz) < 0;
}

/** @param wooden boards all round: no plaster to fall @param bare a shed or a hall: earth and broken things, few papers */
export function litter(job: HouseJob, faces: RoomFace[], holes: FloorHole[], wooden: boolean, bare: boolean) {
  const rng = new RNG(job.seed ^ 0x3c6ef), p = new THREE.Vector3(), q = new THREE.Vector3();
  const walls = faces.map((f) => {
    const a = new THREE.Vector3().applyMatrix4(f.G), b = new THREE.Vector3(f.L, 0, 0).applyMatrix4(f.G);
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z, y: a.y };
  });
  /** whether there is a floor there */
  const floored = (f: RoomFace, x: number, z: number, room: number) => {
    p.set(x, 0, z).applyMatrix4(f.G);
    return !holes.some((h) => p.x > h.x0 - room && p.x < h.x1 + room && p.z > h.z0 - room && p.z < h.z1 + room);
  };
  faces.forEach((f, n) => {
    const doors = f.cuts.filter((c) => c.y0 < 0.05).sort((a, b) => a.x0 - b.x0), s = new Shape();
    // --- the drift along its foot: the stretches between the doors, less what is over a stairwell
    const row = wooden || bare ? (rng.chance(0.85) ? 1 : 0) : rng.chance(0.68) ? 0 : 1, deep = DEEP * rng.range(0.75, 1.15), shift = rng.next() * PX;
    let from = 0;
    for (const c of [...doors, { x0: f.L, x1: f.L }]) {
      const ends: [number, number][] = [];
      let a = -1;
      for (let x = from; x <= c.x0 + 1e-6; x += 0.125) {
        const on = floored(f, x, deep / 2, 0.06);
        if (on && a < 0) a = x;
        if (a >= 0 && (!on || x + 0.125 > c.x0 + 1e-6)) (x - a > 0.3 && ends.push([a, on ? c.x0 : x - 0.125]), (a = -1));
      }
      for (const [x0, x1] of ends) {
        // (thinner where it ends at a door: the picture's sparse part comes up to the wall there)
        const t = Math.min(0.45, (x1 - x0) / 2.5), wallAt = (x: number) => (x < 0.02 || x > f.L - 0.02 ? 0 : 0.62), y = LIFT, R = row * ROW;
        const cols = [[x0, wallAt(x0)], [x0 + t, 0], [x1 - t, 0], [x1, wallAt(x1)]];
        for (let i = 0; i < 3; i++) {
          const [xa, va] = cols[i], [xb, vb] = cols[i + 1], ua = (xa / ROUND) * PX + shift, ub = (xb / ROUND) * PX + shift, near = (v: number) => R + 5 + v * ROW, far = R + ROW - 7;
          s.quad([xa, y, deep], [xb, y, deep], [xb, y, 0.002], [xa, y, 0.002], uv(ua, far), uv(ub, far), uv(ub, near(vb)), uv(ua, near(va)));
        }
      }
      from = c.x1;
    }
    // --- and what lies about the floor before it, a little heap at a time
    const wall = walls[n], some = f.L * (bare ? 0.16 : 0.24);
    for (let k = Math.floor(some + rng.next()); k > 0; k--) {
      const cx = rng.range(0.3, Math.max(0.35, f.L - 0.3)), cz = rng.range(0.3, 0.3 + Math.min(3.4, f.L * 0.45)), of = rng.chance(bare ? 0.2 : wooden ? 0.45 : 0.62) ? PAPERS : THINGS;
      for (let i = rng.int(1, of === PAPERS ? 5 : 4); i > 0; i--) {
        const [px, py, pw, ph] = of.at[rng.int(0, of.at.length - 1)], w = pw * of.metres * 0.5, h = ph * of.metres * 0.5, r = Math.hypot(w, h);
        const x = cx + rng.range(-0.55, 0.55), z = cz + rng.range(-0.45, 0.45), turn = rng.next() * Math.PI * 2;
        if (z < 0.12 + r * 0.6 || !floored(f, x, z, r)) continue;
        // (in the same room: no wall of this floor between it and its own, nor under it)
        q.set(x, 0, z).applyMatrix4(f.G);
        p.set(x, 0, 0.05).applyMatrix4(f.G);
        const px0 = p.x, pz0 = p.z, dx = q.x - px0, dz = q.z - pz0, l = Math.hypot(dx, dz) || 1, ex = q.x + (dx / l) * r, ez = q.z + (dz / l) * r, sx = (-dz / l) * r, sz = (dx / l) * r;
        if (Math.abs(q.x) > job.w / 2 - 0.2 || Math.abs(q.z) > job.d / 2 - 0.2) continue;
        if (walls.some((v, j) => j !== n && Math.abs(v.y - wall.y) < 0.3 && (cross(px0, pz0, ex, ez, v.ax, v.az, v.bx, v.bz) || cross(q.x - sx, q.z - sz, q.x + sx, q.z + sz, v.ax, v.az, v.bx, v.bz)))) continue;
        const c = Math.cos(turn), g = Math.sin(turn), at = (u: number, v: number): [number, number, number] => [x + u * c - v * g, LIFT + 0.002, z + u * g + v * c];
        s.quad(at(-w, h), at(w, h), at(w, -h), at(-w, -h), uv(px, py + ph), uv(px + pw, py + ph), uv(px + pw, py), uv(px, py));
      }
    }
    if (s.triangles) job.part({ paint: 'floor_litter', shape: `litter|${job.type}|${job.seed}|${n}`, at: f.G, far: 45, make: () => s.made() });
  });
}
