// Real things hung on a building (2026-12-27): the meter box by the door, the caged lamp over it, the air conditioner
// under a flat's window, a shop's roller shutter, the porcelain socket on a ceiling. Scanned models (Poly Haven, CC0),
// drawn with the props by their lists. They stop nothing and are found nowhere, so they are the page's alone: kept
// apart from the world's props, whose number and places the server shares.
import type { Instance } from '../worldgen';
import type { RoomSpot } from './rooms';
import type { HouseJob } from './parts';
import type { Face } from './walls';

/** every such thing in the world, filled as the buildings are planned and read once by the props' drawing */
export const hungThings: Instance[] = [];

/** a model's own size, metres, and how high its middle is over its foot as it hangs */
const SIZE = {
  exterior_aircon_unit: { w: 0.85, h: 0.93, d: 0.34 },
  power_box_01: { w: 0.46, h: 0.5, d: 0.4 },
  industrial_wall_lamp: { w: 0.27, h: 0.43, d: 0.14 },
  pull_chain_light_socket: { w: 0.11, h: 0.166, d: 0.11 },
} as const;
type Kind = keyof typeof SIZE;

/** @param put stands a thing: its place in the building's frame (y its foot) and its turn */
export function hang(job: HouseJob, faces: Face[], rooms: { y: number; h: number; list: RoomSpot[]; beams: number }[], put: (kind: string, x: number, y: number, z: number, rot: number, scale: number, far: number) => void, roll: () => number) {
  const wall = (f: Face, kind: Kind, x: number, mid: number, far: number, sub = '', scale = 1) => {
    const s = SIZE[kind], e = f.S.elements, z = (s.d / 2) * scale + 0.004;
    put(kind + sub, e[0] * x + e[8] * z + e[12], mid - (s.h / 2) * scale, e[2] * x + e[10] * z + e[14], Math.atan2(e[8], e[10]), scale, far);
  };
  const free = (f: Face, x: number, y: number, hw: number, hh: number) => Math.abs(x) + hw < f.L / 2 - 0.45 && !f.cuts.some((c) => c.x0 - 0.16 < x + hw && c.x1 + 0.16 > x - hw && c.y0 - 0.12 < y + hh && c.y1 + 0.2 > y - hh);
  const home = /^(house_|cabin|izba|tavern|merchant)/.test(job.type), shop = /^(store|clinic|brick_|tower_|militia|post_office|city_clinic|school|bus_station|police|works_office|barracks|flats|zavod_flats|hospital|police_)/.test(job.type), yard = /^(garage|works_hall|sawmill|smithy|guardpost|kam_works|kam_gate)/.test(job.type);
  if (!home && !shop && !yard) return;
  for (const f of faces) {
    if (f.against) continue;
    for (const c of f.cuts) {
      if (c.kind === 'door' && c.storey === 0) {
        if (!home || (f.side === 'front' && roll() < 0.5)) {
          const top = c.y1 + 0.36, side = c.x1 + 0.34;
          if (!home && job.type !== 'clinic' && job.type !== 'store' && top < job.H - 0.4) wall(f, 'industrial_wall_lamp', (c.x0 + c.x1) / 2, top, 90);
          else if (free(f, side, 1.95, 0.1, 0.2)) wall(f, 'industrial_wall_lamp', side, 1.95, 90);
        }
        if (!home && f.side === 'front' && roll() < 0.6) for (const x of [c.x0 - 0.62, c.x1 + 0.72]) if (free(f, x, 1.55, 0.26, 0.28)) {
          wall(f, 'power_box_01', x, 1.55, 60);
          break;
        }
      } else if (c.kind === 'window' && shop && roll() < (c.storey ? 0.3 : 0.14)) {
        for (const x of [c.x1 + 0.72, c.x0 - 0.72]) if (free(f, x, c.y0 + 0.2, 0.5, 0.5)) {
          wall(f, 'exterior_aircon_unit', x, c.y0 + 0.2, 128, roll() < 0.6 ? '#1' : '#0');
          break;
        }
      }
    }
  }
  if (!home && !shop) return;
  for (const st of rooms) for (const r of st.list) {
    if (r.area < 4 || r.w < 1.4 || r.d < 1.4) continue;
    // (between two beams where there are beams)
    const step = (job.w - 0.4) / Math.max(1, st.beams), x = st.beams ? -job.w / 2 + 0.2 + Math.round((r.x + job.w / 2 - 0.2) / step) * step : r.x;
    put('pull_chain_light_socket', x, st.y + st.h - SIZE.pull_chain_light_socket.h, r.z, roll() * 6.28, 1, 40);
  }
}
