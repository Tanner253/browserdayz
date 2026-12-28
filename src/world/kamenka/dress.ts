// The faces of KAMENKA's houses made less even (2026-12-28; of its first pictures: the blank gables "need a window,
// drainpipe, painted sign or creeper"). Told each house as its walls are laid (src/world/buildings.ts), as the city's
// are (src/world/priozerny/dress.ts): pipes and awnings are parts of the house, a stain, a poster and a painted sign are
// marks (./marks.ts). Drawn only: nothing here stops a body, nor changes the plan.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { houseAt } from '../../sim/kamenka';
import { kamToTown } from '../../sim/kamenka-ground';
import type { KamType } from '../../sim/kamenka-sizes';
import type { MatKey } from '../buildings';
import { at, type HouseJob } from '../house/parts';
import { dice, Shape } from '../house/shape';
import { plates, type Face } from '../house/walls';
import { mark, marks } from './marks';
import { townTop } from './plans';

type P = [number, number, number];
type SideOf = Face['side'];

/** what is painted or grows on one house's blank wall: which side, its middle along it, its foot, how wide and high */
const ON_WALL: Partial<Record<KamType, [SideOf, number, number, number, number, string, number?][]>> = {
  // (the end of the upper street's row, over the place to look out from: it is what one climbs toward)
  kam_step_a: [['left', -1.1, 6.85, 5.4, 3.72, 'glory'], ['left', -2.7, -0.15, 3.1, 4.4, 'vine']],
  kam_yellow: [['left', 0.9, 7.05, 3.5, 1.28, 'forest']],
  kam_canteen: [['back', -3.4, -0.15, 3, 3.9, 'vine']], kam_brick: [['right', -2.6, -0.15, 3.2, 4.6, 'vine']], kam_baker: [['right', -2.7, -0.15, 2.9, 4.1, 'vine']],
  kam_hotel: [['left', -2.6, -0.4, 3.9, 5.6, 'vine'], ['back', 6.6, -0.4, 4, 5.4, 'vine']], kam_widow: [['left', -2.2, -0.4, 2.6, 3.4, 'vine']], kam_reading: [['right', 2.2, -0.5, 3, 4.2, 'vine']],
  kam_long: [['left', -2.4, -0.15, 2.9, 3.9, 'vine']], kam_hall: [['right', 3.4, -0.4, 3.4, 4.6, 'vine']],
};
/** the shops that have an awning out over their window, and its stripes */
const AWNING: Partial<Record<KamType, number>> = { kam_baker: 0, kam_grocer: 2, kam_corner: 1, kam_step_c: 0, kam_canteen: 1, kam_photo: 2 };
/** whose corner the street's name is on */
const NAMED: Partial<Record<KamType, string>> = { kam_brick: 'miners', kam_grocer: 'miners', kam_teacher: 'miners', kam_step_b: 'square', kam_hall: 'square', kam_wedge: 'upper', kam_miner: 'upper', kam_reading: 'upper' };

/** is a stretch of a wall at some height free of openings? */
const blank = (f: Face, x0: number, x1: number, y0: number, y1: number) => x0 > -f.L / 2 + 0.2 && x1 < f.L / 2 - 0.2 && !f.cuts.some((c) => c.x0 - 0.14 < x1 && c.x1 + 0.14 > x0 && c.y0 - 0.14 < y1 && c.y1 + 0.2 > y0);

/** a round bar laid in a house's frame */
function bar(a: P, b: P, r: number, tile: number, sides = 7) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), g = new THREE.CylinderGeometry(r, r, L, sides, 1, true), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 6.28 * r) / tile, (uv.getY(i) * L) / tile);
  return g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
}

/** @param B the building's frame in the world */
export function kamDress(job: HouseJob, faces: Face[], B: THREE.Matrix4) {
  const type = job.type as KamType, roll = dice(job.seed ^ 0x51a7), feet = type.startsWith('kam_step'), church = type === 'kam_nave' || type === 'kam_belfry', roof = job.deck ?? job.H, /* (the top of its face: no stain runs up past it into the air) */ rim = roof + (job.deck === null ? 0 : Math.min(0.6, job.rim.h)), spot = new THREE.Vector3();
  const plaster = /^(plaster_|ochre_|hosp_|church_|kam_)/.test(job.ext) && job.ext !== 'kam_fallen';
  for (const f of faces) {
    if (f.against) continue;
    const M = B.clone().multiply(f.S), e = f.S.elements, foot = (x: number) => Math.max(-3, job.ground(e[0] * x + e[12] + e[8] * 0.4, e[2] * x + e[14] + e[10] * 0.4));
    /** does a neighbour stand against the wall here, and as high? */
    const shut = (x: number, y: number) => { spot.set(x, y, 0.4).applyMatrix4(M); const [u, v] = kamToTown(spot.x, spot.z), h = houseAt(u, v); return h.off < 0 && townTop(h.p) > y + B.elements[13]; };
    const free = (x0: number, x1: number, y0: number, y1: number) => blank(f, x0, x1, y0, y1) && !shut(x0, y0) && !shut(x1, y0);
    const long = f.side === 'front' || f.side === 'back', street = feet && f.side === 'front' ? job.storeys[2] : 0;

    // ---- the rain's pipes of the flat roofs (a pitched one has its own, src/world/house/roofs.ts)
    if (job.deck !== null && long) for (const s of [-1, 1]) {
      const x = s * (f.L / 2 - 0.62), y1 = roof + 0.02;
      if (f.cuts.some((c) => c.x0 - 0.2 < x && c.x1 + 0.2 > x) || shut(x, y1 - 1) || (s > 0 && roll() < 0.3)) continue;
      const g = foot(x), y0 = roll() < 0.22 ? g + 1.4 + roll() * 1.3 : g + 0.16, L = Math.round((y1 - y0) * 10) / 10;
      pipe(job, f, x, y1 - L, L);
      mark(M, x - 0.4, x + 0.4, Math.max(g, y0 - 1.3), Math.min(rim, Math.max(g, y0 - 1.3) + 4.4), 'tall', 0.85, 0.007);
    }
    // ---- the damp under the roof, in stretches; what has run down under each sill; a balcony's rust
    for (let x = -f.L / 2 + 0.25; x < f.L / 2 - 1.4;) {
      const w = Math.min(2.2 + roll() * 3, f.L / 2 - 0.2 - x);
      if (roll() < 0.72 && !shut(x + w / 2, roof - 0.8)) mark(M, x, x + w, roof - 1 - roll() * 1.7, rim, roll() < 0.5 ? 'damp0' : 'damp1', 0.55 + 0.4 * roll(), 0.008);
      // (and what is splashed up from the ground)
      if (roll() < 0.6 && !shut(x + w / 2, 0.5)) { const g = foot(x + w / 2); marks.push({ p: ([[x + w, g + 1.1], [x, g + 1.1], [x, g - 0.1], [x + w, g - 0.1]] as const).map(([a, b]) => new THREE.Vector3(a, b, 0.064).applyMatrix4(M)), cell: 'damp1', alpha: 0.75 }); }
      x += w + roll() * 1.2;
    }
    for (const c of f.cuts) {
      if (c.kind === 'window' && roll() < 0.62) { const h = Math.min(0.7 + roll() * 0.9, c.y0 - foot(c.x0) - 0.1); if (h > 0.3) mark(M, c.x0 - 0.12, c.x1 + 0.12, c.y0 - 0.13 - h, c.y0 - 0.13, `grime${Math.floor(roll() * 2.99)}`, 0.5 + 0.45 * roll(), 0.0085); }
      if (c.kind === 'door' && c.storey > 0 && c.y0 !== street && f.side === 'front') mark(M, (c.x0 + c.x1) / 2 - 1.05, (c.x0 + c.x1) / 2 + 1.05, c.y0 - 1.5 - roll() * 0.6, c.y0 - 0.2, 'rust0', 0.85, 0.0095);
      if (church || c.kind !== 'door' || (c.storey && c.y0 !== street)) continue;
      // ---- papers by the doors
      for (const s of [-1, 1]) {
        const x = (s < 0 ? c.x0 - 0.55 : c.x1 + 0.55) + (roll() - 0.5) * 0.15, y = c.y0 + 1.15 + roll() * 0.3, cell = ['notice', 'poster0', 'poster2', 'notice', 'poster1', 'notice', 'poster3', 'poster0', 'poster2'][Math.floor(roll() * 8.99)];
        if (roll() < 0.55 && free(x - 0.29, x + 0.29, y, y + 0.9)) mark(M, x - 0.26, x + 0.26, y, y + (cell === 'notice' ? 0.7 : 0.76), cell, 0.95, 0.014);
      }
    }
    // ---- what somebody wrote, on a blank stretch at the height of a hand
    if (!church && roll() < 0.4) for (let n = 0; n < 5; n++) {
      const x = (roll() - 0.5) * (f.L - 3), w = 0.85 + roll() * 0.5, y = street + foot(x) * (street ? 0 : 1) + 1 + roll() * 0.3, cell = `write${Math.floor(roll() * 6.99)}`;
      if (!free(x - w, x + w, y, y + 0.9)) continue;
      mark(M, x - w, x + w, y, y + (cell === 'write1' ? 1 : w * 0.6), cell, 0.82, 0.013);
      break;
    }
    if (plaster) plates(job, f, false, roll, [0.4, 0.62, 0.95], 1.1, 150);
    for (const [side, x, y, w, h, cell, z] of ON_WALL[type] ?? []) if (side === f.side) mark(M, x - w / 2, x + w / 2, y, y + h, cell, 1, z ?? (cell === 'vine' ? 0.1 : 0.011));
    if (f.side !== 'front') continue;
    const named = NAMED[type];
    if (named) for (const x of [-f.L / 2 + 0.75, f.L / 2 - 0.75, 0]) if (free(x - 0.48, x + 0.48, street + 2.25, street + 2.6)) {
      job.part({ paint: 'roof_iron_clean', shape: 'street plate', at: f.S.clone().multiply(at(x, street + 2.27, 0)), far: 80, make: () => new Shape().box(-0.46, 0.46, 0, 0.28, 0.01, 0.05, 2, { not: 'z' }).made() });
      mark(M, x - 0.45, x + 0.45, street + 2.275, street + 2.545, named, 1, 0.056);
      break;
    }
    const awn = AWNING[type], win = f.cuts.find((c) => c.kind === 'window' && c.y0 - street > 0.4 && c.y0 - street < 0.6);
    if (awn !== undefined && win) awning(job, f, M, win.x0 - 0.22, win.x1 + 0.22, street + 2.4, awn);
  }
}

/** a downpipe: the funnel under the roof's edge, its length in clamps, kicked out at the foot */
function pipe(job: HouseJob, f: Face, x: number, y: number, L: number) {
  const paint: MatKey = 'cold_steel', t = job.tile(paint), z = 0.14;
  job.part({
    paint, shape: `kam pipe|${L.toFixed(1)}`, at: f.S.clone().multiply(at(x, y, 0)), far: 320,
    make: () => {
      const s = new Shape().box(-0.13, 0.13, L - 0.2, L, 0.03, 0.26, t);
      for (let k = 1; k < L - 0.5; k += 2) s.box(-0.075, 0.075, k, k + 0.04, 0, z + 0.065, t, { not: 'z' });
      return mergeGeometries([s.made(), bar([0, 0.1, z], [0, L - 0.2, z], 0.055, t, 8), bar([0, 0.12, z], [0, -0.05, z + 0.17], 0.056, t, 8)], false)!;
    },
  });
}

/** an awning let down over a shop's window: two arms, a bar, and the cloth on them */
function awning(job: HouseJob, f: Face, M: THREE.Matrix4, x0: number, x1: number, y: number, n: number) {
  const w = x1 - x0, out = 1.05, drop = 0.42, t = job.tile('steel');
  job.part({
    paint: 'steel', shape: `kam awning|${w.toFixed(2)}`, at: f.S.clone().multiply(at((x0 + x1) / 2, y, 0)), far: 80,
    make: () => mergeGeometries([bar([-w / 2, -drop, out], [w / 2, -drop, out], 0.017, t, 6), ...[-w / 2 + 0.03, w / 2 - 0.03].flatMap((x) => [bar([x, -0.02, 0.06], [x, -drop, out], 0.014, t, 5), bar([x, -0.75, 0.06], [x, -drop, out], 0.012, t, 5)])], false)!,
  });
  const p = ([[x0, y - drop - 0.12, out + 0.12], [x1, y - drop - 0.12, out + 0.12], [x1, y + 0.02, 0.09], [x0, y + 0.02, 0.09]] as P[]).map((q) => new THREE.Vector3(...q).applyMatrix4(M));
  marks.push({ p, cell: `awn${n}`, alpha: 1, late: true });
}
