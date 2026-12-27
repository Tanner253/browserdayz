// The inside of a building's walls (2026-12-27, the owner: "nothing should go untouched"): a skirting with a moulded
// top, casings round every door and window, a cove or a lath where the wall meets the ceiling, the painted line over an
// oil-painted dado, a switch by the door with its wire run up the wall, beams under a wooden house's ceiling. Seen from
// inside and through a door, so drawn from close by only.
import * as THREE from 'three';
import type { MatKey } from '../buildings';
import { at, type HouseJob } from './parts';
import { Shape } from './shape';

/** One face of a wall as a room sees it: x along it to the right, y up from that floor, z = 0 its surface, z into the room. */
export interface RoomFace { G: THREE.Matrix4; L: number; h: number; cuts: { x0: number; x1: number; y0: number; y1: number; kind: string }[]; dado: boolean }

/** what a room of a home may be done in: paper, oil paint come away in plates, distemper, or the bare plaster */
const PAPERED: MatKey[] = ['paper_ochre', 'paper_green', 'paint_rose', 'paint_green', 'int_painted', 'paper_bare', 'paper_blue', 'int_plaster'];
const WOODEN: MatKey[] = ['planks', 'paper_ochre', 'paint_green', 'planks', 'paper_green', 'paper_bare', 'int_plaster'];
const n = (v: number) => v.toFixed(2);
export const roomPaint = (wooden: boolean, dice: number): MatKey => {
  const list = wooden ? WOODEN : PAPERED;
  return list[Math.floor(dice * 0.9999 * list.length)];
};

export function insides(job: HouseJob, faces: RoomFace[], wood: MatKey, cove: MatKey | null, storeys: { y: number; h: number }[], beams: boolean) {
  const tile = job.tile(wood);
  for (const f of faces) {
    const far = 45, sig = `${n(f.L)}x${n(f.h)}|${f.cuts.map((c) => [c.x0, c.x1, c.y0, c.y1].map(n).join()).join(';')}`;
    job.part({
      paint: wood, shape: `inside|${wood}|${sig}`, at: f.G, far,
      make: () => {
        const s = new Shape(), doors = f.cuts.filter((c) => c.y0 < 0.05).sort((a, b) => a.x0 - b.x0), CW = 0.085;
        // the skirting
        let x = 0;
        for (const c of [...doors, { x0: f.L + CW, x1: f.L + CW }]) {
          const a = x, b = c.x0 - CW;
          x = c.x1 + CW;
          if (b - a < 0.03) continue;
          const u = (v: number): number => v / tile;
          s.quad([a, 0, 0.018], [b, 0, 0.018], [b, 0.09, 0.018], [a, 0.09, 0.018], [0, u(a)], [0, u(b)], [0.09 / tile, u(b)], [0.09 / tile, u(a)]);
          s.quad([a, 0.09, 0.018], [b, 0.09, 0.018], [b, 0.115, 0.004], [a, 0.115, 0.004], [0.2, u(a)], [0.2, u(b)], [0.2 + 0.03 / tile, u(b)], [0.2 + 0.03 / tile, u(a)]);
        }
        // the casings: a flat board and a bead along its outer edge
        for (const c of f.cuts) {
          if (c.kind === 'gap') continue;
          const w0 = c.x0 + 0.012, w1 = c.x1 - 0.012, y0 = c.y0 < 0.05 ? 0 : c.y0 + 0.02, top = c.y1 - 0.012;
          s.box(w0 - CW, w0, y0, top, 0, 0.02, tile, { not: 'zyY', along: 'y' });
          s.box(w1, w1 + CW, y0, top, 0, 0.02, tile, { not: 'zyY', along: 'y' });
          s.box(w0 - CW, w1 + CW, top, top + CW, 0, 0.021, tile, { not: 'z', along: 'x' });
          s.box(w0 - CW - 0.004, w0 - CW + 0.016, y0, top + CW, 0, 0.03, tile, { not: 'zy', along: 'y' });
          s.box(w1 + CW - 0.016, w1 + CW + 0.004, y0, top + CW, 0, 0.03, tile, { not: 'zy', along: 'y' });
          s.box(w0 - CW - 0.01, w1 + CW + 0.01, top + CW - 0.004, top + CW + 0.018, 0, 0.036, tile, { not: 'z', along: 'x' });
          // (an apron under a window's board)
          if (c.y0 >= 0.05) s.box(w0 - CW * 0.6, w1 + CW * 0.6, c.y0 - 0.12, c.y0 - 0.04, 0, 0.018, tile, { not: 'z', along: 'x' });
        }
        return s.made();
      },
    });
    if (cove) {
      const wooden = cove !== 'ceiling';
      job.part({
        paint: cove, shape: `cove|${cove}|${n(f.L)}`, at: f.G.clone().multiply(at(0, f.h, 0)), far,
        make: () => {
          const s = new Shape(), t = job.tile(cove), r = wooden ? 0.035 : 0.075, rows = [];
          for (let k = 0; k <= 4; k++) {
            // (plaster: a hollow run between the wall and the ceiling; wood: a round lath nailed in the corner)
            const a = (k / 4) * (Math.PI / 2), c = Math.cos(a), n1 = Math.sin(a);
            const y = wooden ? -r * c : -r + n1 * r, z = wooden ? n1 * r : (1 - c) * r;
            const row = (x: number) => ({ p: [x, y - 0.002, z + 0.003] as [number, number, number], n: (wooden ? [0, -c, n1] : [0, -n1, c]) as [number, number, number], uv: [(k * r * 0.4) / t, x / t] as [number, number] });
            rows.push([row(0), row(f.L)]);
          }
          s.skin(rows);
          return s.made();
        },
      });
    }
    // the switch by a door, and its wire up the wall
    const doors = f.cuts.filter((c) => c.kind === 'door' && c.y0 < 0.05 && c.x1 + 0.35 < f.L && !f.cuts.some((q) => q !== c && q.x0 < c.x1 + 0.4 && q.x1 > c.x1));
    for (const c of doors) {
      job.part({
        paint: 'lamp', shape: `switch|${n(f.h)}`, at: f.G.clone().multiply(at(c.x1 + 0.24, 0, 0)), far: 45,
        make: () => {
          const s = new Shape();
          s.box(-0.04, 0.04, 1.42, 1.5, 0, 0.022, 1, { not: 'z' }).box(-0.014, 0.014, 1.44, 1.48, 0.022, 0.032, 1, { not: 'z' });
          s.box(-0.004, 0.004, 1.5, f.h - 0.02, 0.0, 0.008, 1, { not: 'zyY' });
          s.box(-0.028, 0.028, f.h - 0.2, f.h - 0.14, 0, 0.024, 1, { not: 'z' });
          return s.made();
        },
      });
    }
    // the line painted over the dado: never quite as clean as the wall
    if (f.dado) {
      job.part({
        paint: 'steel', shape: `line|${sig}`, at: f.G, far: 45,
        make: () => {
          const s = new Shape();
          let x = 0;
          for (const c of [...f.cuts.filter((q) => q.y0 < 1.46 && q.y1 > 1.44).sort((a, b) => a.x0 - b.x0), { x0: f.L + 0.09, x1: f.L + 0.09 }]) {
            if (c.x0 - 0.09 - x > 0.03) s.box(x, c.x0 - 0.09, 1.438, 1.462, 0, 0.005, 1.2, { not: 'zxX' });
            x = c.x1 + 0.09;
          }
          return s.made();
        },
      });
    }
  }
  if (beams) for (const st of storeys) {
    const count = Math.max(2, Math.round((job.w - 0.4) / 1.25)), t = job.tile('planks');
    job.part({
      paint: 'planks', shape: `beams|${n(job.w)}x${n(job.d)}|${count}`, at: at(0, st.y + st.h, 0), far: 45,
      make: () => {
        const s = new Shape(), z = job.d / 2 - 0.2;
        for (let k = 0; k < count; k++) {
          const x = -job.w / 2 + 0.2 + ((job.w - 0.4) * (k + 0.5)) / count;
          s.box(x - 0.07, x + 0.07, -0.15, -0.0005, -z, z, t, { not: 'zZY', along: 'z', shift: [k * 0.27, k * 0.4] });
        }
        return s.made();
      },
    });
  }
}
