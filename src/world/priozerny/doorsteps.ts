// The step before every outside door of PRIOZERNY's own buildings (2026-12-28). A plan stands on a plinth, and the ground
// it is set on lies a hand to a pace lower: walked with the game's own body, the side and back doors of the House of
// Culture, the gym and the boat station could be come out of and not gone back into. Each has a slab of concrete at its
// sill and as many treads as reach the ground there; a door that has a porch or a portico in its plan keeps that alone.

import { RNG } from '../../core/noise';
import { isCity } from '../../sim/priozerny-sizes';
import { blueprint } from '../blueprints';
import type { World } from '../worldgen';
import { type Stock, die, frame, solidSlab, spot } from './mesher';
import type { Height } from './streets';

/** the sill's slab out from the wall, a tread's depth, the most a tread is high, and how low a sill needs neither */
const SLAB = 0.95, TREAD = 0.32, RISE = 0.18, LOW = 0.2;

export function doorsteps(st: Stock, H: Height, world: World) {
  world.buildings.forEach((b, n) => {
    if (!isCity(b.type)) return;
    const bp = blueprint(b.type, new RNG(b.seed)), m = frame(b.x, b.floorY, b.z, b.rot);
    for (const w of bp.walls) {
      if (w.side === 'inner') continue;
      const turn = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }[w.side], half = w.side === 'front' || w.side === 'back' ? bp.d / 2 : bp.w / 2;
      for (const o of w.openings) {
        if ((o.kind !== 'door' && o.kind !== 'gap') || o.bottom > 0.1 || o.join) continue;
        // (the wall's own frame: x along it, z out of it)
        const mid = (o.a + o.b) / 2, along = w.side === 'back' || w.side === 'right' ? -mid : mid, at = m.clone().multiply(frame(0, 0, 0, turn)).multiply(frame(along, 0, half, 0));
        const has = spot(frame(0, 0, 0, turn).multiply(frame(along, 0, half + 0.5, 0)), 0, 0, 0);
        if ((bp.fittings ?? []).some((f) => f.level === 0 && f.list.some((q) => !q.soft && q.y1 > -0.25 && q.y1 < 0.05 && q.x0 < has.x && q.x1 > has.x && q.z0 < has.z && q.z1 > has.z))) continue;
        const ground = (z: number) => Math.min(...[-0.4, 0, 0.4].map((x) => { const p = spot(at, x * (o.b - o.a), 0, z); return H(p.x, p.z) - b.floorY; }));
        if (ground(SLAB + 0.3) > -LOW) continue;
        const cast = st.at('concrete', b.x, b.z), wide = (o.b - o.a) / 2 + 0.28;
        let z = 0, y = -0.035;
        for (let k = 0; k < 9; k++) {
          const deep = k ? TREAD : SLAB, foot = Math.min(ground(z), ground(z + deep)) - 0.35, more = k ? 0.012 * (die(n, k) - 0.5) : 0;
          cast.slab(at, -wide + more, wide + more, foot, y, z, z + deep, '-y'); solidSlab(at, -wide, wide, foot, y, z, z + deep, 'concrete');
          z += deep;
          if (y - ground(z + 0.15) < RISE + 0.03) break;
          y -= RISE;
        }
      }
    }
  });
}
