// THE MINING TOWN'S GROUND BY EYE: weeds gone to straw where no wheel and no foot goes, thickest against the fronts and
// the fences' feet; the spoil heaps the grey of waste rock and not the canyon's red. Paint and grass only: the last
// thing done to either there, after the town's lanes and yards (west-towns.ts fillTown).

import { Simplex, clamp, lerp, smoothstep } from '../../core/noise';
import { HEAPS, RUDNIK_TOWNS, RUINS, rudnikGround } from '../../sim/rudnogorsk';
import { BUILDING_FOOTPRINT, type BuildingPlot } from './layout';
import { CELL, WORLD_SEED } from './places';
import type { Net } from './west-relief';

export function paintRudnik(net: Net, plots: BuildingPlot[], splat: Uint8Array, grass: Uint8Array, sands: Uint8Array) {
  const n = new Simplex(WORLD_SEED + 3301), names = RUDNIK_TOWNS.map((t) => `${t.name.toLowerCase()}_`), mine = plots.filter((b) => names.some((q) => b.id.startsWith(q)));
  const walls = [...mine.map((b) => ({ x: b.x, z: b.z, rot: b.rot, w: BUILDING_FOOTPRINT[b.type][0] / 2, d: BUILDING_FOOTPRINT[b.type][1] / 2 })), ...RUINS.map((r) => ({ ...r, w: r.w / 2, d: r.d / 2 }))];
  const lanes = RUDNIK_TOWNS.flatMap((t) => rudnikGround(t).lanes.map((l) => ({ w: l.w, line: l.line.map(([x, z]) => [x + t.x, z + t.z]) })));
  const at = (x0: number, z0: number, x1: number, z1: number, f: (i: number, x: number, z: number) => void) => {
    for (let iz = Math.max(0, Math.floor((z0 - net.z0) / CELL)); iz <= Math.min(net.nz - 1, Math.ceil((z1 - net.z0) / CELL)); iz++)
      for (let ix = Math.max(0, Math.floor((x0 - net.x0) / CELL)); ix <= Math.min(net.nx - 1, Math.ceil((x1 - net.x0) / CELL)); ix++) f(iz * net.nx + ix, net.x0 + ix * CELL, net.z0 + iz * CELL);
  };
  const toLane = (x: number, z: number) => {
    let best = Infinity;
    for (const { line, w } of lanes) for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k], [bx, bz] = line[k + 1], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t) - w / 2);
    }
    return best;
  };
  for (const b of walls) {
    const c = Math.cos(b.rot), s = Math.sin(b.rot), r = Math.hypot(b.w, b.d) + 5;
    at(b.x - r, b.z - r, b.x + r, b.z + r, (i, x, z) => {
      const dx = x - b.x, dz = z - b.z, off = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - b.w), Math.max(0, Math.abs(dx * s + dz * c) - b.d));
      if (off < 0.6 || off > 4.6) return;
      const free = smoothstep(0.4, 1.6, toLane(x, z)), k = free * (1 - smoothstep(2.4, 4.6, off)) * smoothstep(-0.35, 0.25, n.noise(x * 0.16, z * 0.16));
      if (k <= 0.05) return;
      grass[i] = Math.max(grass[i], Math.round(165 * k));
      // (their litter dark under them, a third of the way to the forest's floor)
      for (let ch = 0; ch < 4; ch++) splat[i * 4 + ch] = Math.round(lerp(splat[i * 4 + ch], ch === 1 ? 255 : 0, 0.32 * k));
      sands[i * 4] = Math.round(sands[i * 4] * (1 - 0.34 * k));
    });
  }
  for (const h of HEAPS) {
    const xs = h.line.map((p) => p[0]), zs = h.line.map((p) => p[2]), R = 30;
    at(Math.min(...xs) - R, Math.min(...zs) - R, Math.max(...xs) + R, Math.max(...zs) + R, (i, x, z) => {
      let d = Infinity;
      for (let k = 0; k + 1 < h.line.length; k++) {
        const [ax, , az] = h.line[k], [bx, , bz] = h.line[k + 1], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
        d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
      }
      const k = (1 - smoothstep((h.foot ?? 16) * 0.72, h.foot ?? 16, d + 3 * n.noise(x * 0.11, z * 0.11))) * 0.9;
      if (k <= 0) return;
      for (let ch = 0; ch < 4; ch++) splat[i * 4 + ch] = Math.round(lerp(splat[i * 4 + ch], ch === 2 ? 170 : ch === 3 ? 85 : 0, k));
      sands[i * 4] = Math.round(lerp(sands[i * 4], 60, k));
      sands[i * 4 + 3] = Math.round(sands[i * 4 + 3] * (1 - k));
      grass[i] = Math.round(grass[i] * (1 - k));
    });
  }
}
