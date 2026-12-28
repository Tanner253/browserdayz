// The faces of PRIOZERNY's houses, brought out of the even (2026-12-28; of the first pictures: "far too clean and even.
// Broken and boarded windows, balconies each a little different, stains under sills and gutters, fallen plaster showing
// brick, burnt flats, downpipes, entrance canopies"). Told each house as its walls are laid (buildings.ts), as
// `outsideWalls` is: pipes, joints and panels are parts of the house (src/world/house/parts.ts); what is a stain, a
// poster or a shirt on a line is a mark (marks.ts). Drawn only: nothing here stops a body, nor changes the plan.

import * as THREE from 'three';
import type { MatKey } from '../buildings';
import { hungThings } from '../house/hung';
import { at, type HouseJob } from '../house/parts';
import { dice } from '../house/shape';
import { plates, type Face } from '../house/walls';
import { mark } from './marks';
import { Laid, frame } from './mesher';

type Cut = Face['cuts'][number];

/** near a spot along a wall, where nothing opens on any floor: or nothing, if there is none within `reach` */
function clear(f: Face, x: number, half: number, reach = 0.8): number | null {
  for (let o = 0; o <= reach; o += 0.1) for (const s of [1, -1]) {
    const q = x + s * o;
    if (Math.abs(q) + half < f.L / 2 - 0.02 && !f.cuts.some((c) => c.x0 - half < q && c.x1 + half > q)) return q;
  }
  return null;
}
/** is a stretch of a wall at some height free of openings? */
const blank = (f: Face, x0: number, x1: number, y0: number, y1: number) => x0 > -f.L / 2 + 0.25 && x1 < f.L / 2 - 0.25 && !f.cuts.some((c) => c.x0 - 0.12 < x1 && c.x1 + 0.12 > x0 && c.y0 - 0.12 < y1 && c.y1 + 0.2 > y0);

/** a balcony told by its door and the window beside it: from where to where its slab goes */
function balconyOf(f: Face, c: Cut): [number, number] | null {
  if (c.kind !== 'door' || c.storey === 0) return null;
  const w = f.cuts.find((q) => q.kind === 'window' && q.storey === c.storey && (Math.abs(q.x0 - c.x1) < 0.9 || Math.abs(c.x0 - q.x1) < 0.9));
  return w ? [Math.min(c.x0 - 0.3, w.x0 - 0.28), Math.max(c.x1 + 0.3, w.x1 + 0.28)] : null;
}

const JUNK = ['cardboard_box_01', 'wooden_crate_01', 'old_tyre', 'SchoolChair_01', 'metal_trash_can@0', 'cardboard_box_01', 'Barrel_01'];
const WASH = ['sheet', 'shirt', 'trousers', 'towel', 'sheet2', 'shirt2'];

/** @param B the building's frame in the world */
export function cityDress(job: HouseJob, faces: Face[], B: THREE.Matrix4) {
  const roll = dice(job.seed ^ 0x51a7), flats = /^(brick_|tower_)/.test(job.type), tower = job.type.startsWith('tower_'), plaster = /^(plaster_|church_)/.test(job.ext) && !tower, roof = job.deck ?? job.H, /* (the top of its face: no stain runs up past it into the air) */ rim = roof + (job.deck === null ? 0 : Math.min(0.5, job.rim.h)), turn = Math.atan2(B.elements[8], B.elements[10]);
  if (job.type === 'plant_hall') return;
  for (const f of faces) {
    if (f.against || (job.type === 'culture_front' && f.side === 'back')) continue;
    const M = B.clone().multiply(f.S), foot = (x: number) => { const e = f.S.elements, X = e[0] * x + e[12], Z = e[2] * x + e[14]; return Math.max(-3, job.ground(X, Z)); };
    // ---- the rain's pipes, down the ends and between one stair's flats and the next's
    const n = Math.max(1, Math.round(f.L / 12)), ends = Array.from({ length: n + 1 }, (_, k) => -f.L / 2 + 0.32 + ((f.L - 0.64) * k) / n);
    if ((f.side === 'front' || f.side === 'back') && !/garage|boat/.test(job.type)) for (const e of ends) {
      const x = clear(f, e, 0.12);
      if (x === null) continue;
      const g = foot(x), broken = roll() < 0.24 ? g + 1.6 + roll() * 1.6 : g + 0.16, H = roof - 0.12;
      pipe(job, f, x, broken, H);
      if (roll() < 0.8) mark(M, x - 0.42, x + 0.42, Math.max(g, broken - 1.6), Math.min(rim, Math.max(g, broken - 1.6) + 4.6 + roll() * 2), 'tall', 0.9, 0.006);
    }
    // ---- the damp under the parapet, in stretches
    for (let x = -f.L / 2 + 0.3; x < f.L / 2 - 1.4;) {
      const w = Math.min(2.4 + roll() * 3.4, f.L / 2 - 0.2 - x);
      if (roll() < 0.62) mark(M, x, x + w, roof - 1.1 - roll() * 1.9, rim, roll() < 0.5 ? 'damp0' : 'damp1', 0.6 + 0.4 * roll(), 0.008);
      x += w + roll() * 1.6;
    }
    // ---- what has run down under each window, and a burnt flat's smoke over it
    const windows = f.cuts.filter((c) => c.kind === 'window'), burnt = flats && windows.length > 4 ? 1 + Math.floor(roll() * 2.6) : roll() < 0.3 ? 1 : 0;
    for (const c of windows) if (roll() < 0.6) { const h = Math.min(0.7 + roll() * 0.9, c.y0 - foot(c.x0) - 0.05); if (h > 0.3) mark(M, c.x0 - 0.14, c.x1 + 0.14, c.y0 - 0.06 - h, c.y0 - 0.06, `grime${Math.floor(roll() * 2.99)}`, 0.55 + 0.45 * roll(), 0.007); }
    for (let k = 0; k < burnt; k++) {
      const c = windows[Math.floor(roll() * windows.length * 0.999)];
      if (!c) break;
      const w = (c.x1 - c.x0) * 0.5 + 0.55, x = (c.x0 + c.x1) / 2;
      mark(M, x - w, x + w, c.y1 - 0.12, c.y1 + 2.3 + roll() * 0.9, roll() < 0.5 ? 'soot0' : 'soot1', 1, 0.058);
      for (const q of windows) if (q !== c && Math.abs(q.x0 - c.x1) < 1.3 && q.storey === c.storey) mark(M, q.x0 - 0.5, q.x1 + 0.5, q.y1 - 0.1, q.y1 + 1.7, 'soot1', 0.8, 0.057);
    }
    // ---- the balconies: rust and damp from the slab, somebody's washing, what was put out of the way on it
    for (const c of f.cuts) {
      const b = balconyOf(f, c);
      if (!b) continue;
      const y = c.y0, out = 1.1;
      if (roll() < 0.7) mark(M, b[0], b[1], y - 1.3 - roll() * 0.7, y - 0.17, roll() < 0.5 ? 'rust0' : 'rust1', 0.9, 0.009);
      if (roll() < 0.75) mark(M, b[0], b[1], y - 0.02 + (roll() < 0.4 ? 0.3 : 0), y + 1.03, `grime${Math.floor(roll() * 2.99)}`, 0.9, out + 0.012);
      if (roll() < 0.34) {
        for (let x = b[0] + 0.25; x < b[1] - 0.7;) { const w = 0.45 + roll() * 0.5, h = 0.62 + roll() * 0.5; if (roll() < 0.8) mark(M, x, x + w, y + 2.06 - h, y + 2.06, WASH[Math.floor(roll() * WASH.length * 0.999)], 1, out - 0.22, true); x += w + 0.06 + roll() * 0.2; }
        job.part({ paint: 'steel', shape: `line|${(b[1] - b[0]).toFixed(2)}`, at: f.S.clone().multiply(at((b[0] + b[1]) / 2, y + 2.06, out - 0.22)), far: 80, make: () => new Laid(1.2).pipe({ x: -(b[1] - b[0]) / 2, y: 0, z: 0 }, { x: (b[1] - b[0]) / 2, y: 0, z: 0 }, 0.006, 4).made() });
      }
      if (roll() < 0.55) for (let k = 0; k < 1 + roll() * 1.6; k++) {
        const x = b[0] + 0.45 + roll() * (b[1] - b[0] - 0.9), p = new THREE.Vector3(x, y - 0.02, 0.56).applyMatrix4(M);
        if (x > c.x0 - 0.35 && x < c.x1 + 0.35) continue;
        hungThings.push({ kind: JUNK[Math.floor(roll() * JUNK.length * 0.999)], x: p.x, y: p.y, z: p.z, rot: turn + roll() * 6.28, scale: 1, far: 90 });
      }
    }
    // ---- at the height of a hand: papers by the doors, what was written on a blank stretch
    for (const c of f.cuts) if (c.kind === 'door' && c.storey === 0) for (const s of [-1, 1]) {
      const x = (s < 0 ? c.x0 - 0.62 : c.x1 + 0.62) + (roll() - 0.5) * 0.2, y = 1.15 + roll() * 0.3, cell = ['notice', 'poster0', 'poster2', 'notice', 'poster1'][Math.floor(roll() * 4.99)];
      if (roll() < 0.6 && blank(f, x - 0.3, x + 0.3, y, y + 0.9)) mark(M, x - 0.26, x + 0.26, y, y + (cell === 'notice' ? 0.7 : 0.76), cell, 0.95, 0.014);
    }
    for (let k = 0; k < (flats ? 2 : 1); k++) {
      const x = (roll() - 0.5) * (f.L - 4), w = 1.1 + roll() * 0.7, y = 0.95 + roll() * 0.3, cell = `write${Math.floor(roll() * 6.99)}`;
      if (roll() < 0.6 && blank(f, x - w, x + w, y, y + 0.95)) mark(M, x - w, x + w, y, y + (cell === 'write1' ? 1.15 : 0.72), cell, 0.85, 0.013);
    }
    if (flats && f.side === 'front') { const x = -f.L / 2 + 1.0; if (blank(f, x - 0.55, x + 0.55, 2.35, 2.62)) board(job, f, M, x, 2.36, 1.02, 0.22, street(B), 60); }
    // ---- the plaster gone from the brick in great plates
    if (plaster) { plates(job, f, false, roll, [0.6, 1.0, 1.45], 1.5, 320); plates(job, f, false, roll, undefined, 1.2, 150); }
    if (tower) joints(job, f, roll);
    if (flats && f.side === 'back') gas(job, f, roll);
    // ---- a blind end with a mosaic on it, facing whoever comes up the street
    if (job.type === 'brick_corner' && f.side === 'right' && blank(f, -4.6, 1.5, 4, 9)) mark(M, -4.55, 1.45, 3.9, 9.9, 'mosaic', 1, 0.02);
  }
  if (job.type === 'brick_shop') {
    // (the two shops at its ends, each with its own board)
    const f = faces.find((q) => q.side === 'front');
    if (f) for (const c of f.cuts) if (c.kind === 'door' && c.storey === 0 && Math.abs(c.x0) > 9) board(job, f, B.clone().multiply(f.S), (c.x0 + c.x1) / 2 + Math.sign(c.x0) * 0.9, 2.52, 3.0, 0.6, c.x0 < 0 ? 'bread' : 'pharmacy', 150);
  }
}

/** which street a house's plate says: by where it stands */
function street(B: THREE.Matrix4) {
  const x = B.elements[12], z = B.elements[14];
  return z < -262 ? 'stroit' : x < -1040 ? 'lenin' : x < -1012 ? 'zavod' : 'shkol';
}

/** a board of tin with a mark on it for its picture */
function board(job: HouseJob, f: Face, M: THREE.Matrix4, x: number, y: number, w: number, h: number, cell: string, far: number) {
  job.part({ paint: 'roof_iron_clean', shape: `board|${w}x${h}`, at: f.S.clone().multiply(at(x, y, 0)), far, make: () => new Laid(2).slab(new THREE.Matrix4(), -w / 2, w / 2, 0, h, 0.03, 0.055).made() });
  mark(M, x - w / 2, x + w / 2, y, y + h, cell, 1, 0.062);
}

/** a downpipe from the parapet's funnel to a hand over the ground, in its clamps, kicked out at the foot; or broken off part way */
function pipe(job: HouseJob, f: Face, x: number, y0: number, y1: number) {
  const a = Math.round(y0 * 20) / 20, b = Math.round(y1 * 20) / 20, whole = b - a;
  job.part({
    paint: 'cold_steel', shape: `downpipe|${whole.toFixed(2)}`, at: f.S.clone().multiply(at(x, a, 0)), far: 320,
    make: () => {
      const l = new Laid(1.6), I = new THREE.Matrix4(), z = 0.105;
      l.pipe({ x: 0, y: 0.1, z }, { x: 0, y: whole - 0.3, z }, 0.055, 8);
      l.pipe({ x: 0, y: 0.12, z }, { x: 0, y: -0.04, z: z + 0.16 }, 0.056, 8);
      l.take(new THREE.CylinderGeometry(0.13, 0.055, 0.24, 8, 1, true), at(0, whole - 0.18, z), [0.7, 0.24]).slab(I, -0.14, 0.14, whole - 0.07, whole, z - 0.12, z + 0.13);
      for (let y = 1.1; y < whole - 0.6; y += 2.1) l.slab(I, -0.075, 0.075, y, y + 0.04, 0, z + 0.065);
      return l.made();
    },
  });
}

/** a gas main along a house's back over its ground floor, and its risers: the yellow paint every such yard has */
function gas(job: HouseJob, f: Face, roll: () => number) {
  const L = f.L - 1.2, y = 2.72, ups = Array.from({ length: Math.round(L / 3) }, (_, k) => clear(f, -L / 2 + (k + 0.5) * 3 + (roll() - 0.5), 0.06, 0.5)).filter((x): x is number => x !== null), top = (job.deck ?? job.H) - 1.2;
  job.part({
    paint: 'church_ochre', shape: `gas|${job.type}|${job.seed}|${f.side}`, at: f.S, far: 150,
    make: () => {
      const l = new Laid(2), z = 0.09;
      l.pipe({ x: -L / 2, y, z }, { x: L / 2, y, z }, 0.032, 6).pipe({ x: -L / 2, y: job.ground(0, 0) - 0.2, z }, { x: -L / 2, y, z }, 0.032, 6);
      for (const x of ups) l.pipe({ x, y, z }, { x, y: top, z }, 0.02, 5);
      for (let x = -L / 2 + 1; x < L / 2; x += 2.6) l.slab(new THREE.Matrix4(), x - 0.02, x + 0.02, y - 0.05, y + 0.05, 0, z);
      return l.made();
    },
  });
}

/** the seams of a house put up of panels, floor by floor, tarred and tarred again; and the tiled panels under its windows, some come away */
function joints(job: HouseJob, f: Face, roll: () => number) {
  const roof = job.deck ?? job.H, xs = [-7, -3.9, -1.3, 1.3, 3.9, 7].map((x) => (x * f.L) / 21).map((x) => clear(f, x, 0.06, 0.7)).filter((x): x is number => x !== null), v = Math.floor(roll() * 1e6);
  job.part({
    paint: 'bitumen', shape: `joints|${job.type}|${f.side}|${v}`, at: f.S, far: 320, own: true,
    make: () => {
      const l = new Laid(2.6), I = new THREE.Matrix4(), d = dice(v + 3);
      for (const x of xs) for (let y = 0.8; y < roof; y += 0.7) { const w = d() < 0.3 ? 0.05 + d() * 0.03 : 0.022, o = (d() - 0.5) * 0.02; l.slab(I, x + o - w, x + o + w, y, Math.min(roof, y + 0.705), 0, 0.004 + d() * 0.002, '-z+y-y'); }
      for (const y0 of job.storeys.slice(1)) for (let x = -f.L / 2 + 0.05; x < f.L / 2; x += 0.9) { if (d() < 0.35) continue; const w = 0.02 + d() * 0.05; l.slab(I, x, Math.min(f.L / 2, x + 0.92), y0 - 0.28 - w, y0 - 0.28 + w, 0, 0.004 + d() * 0.002, '-z-x+x'); }
      return l.made();
    },
  });
  const paint: MatKey = 'cell_dado';
  for (const c of f.cuts) {
    if (c.kind !== 'window' || c.storey === 0 || c.x1 - c.x0 < 1.3 || roll() < 0.16) continue;
    const w = c.x1 - c.x0 + 0.24;
    job.part({ paint, shape: `under|${w.toFixed(2)}`, at: f.S.clone().multiply(at((c.x0 + c.x1) / 2, c.y0 - 0.72, 0)), far: 320, make: () => new Laid(job.tile(paint)).box(w / 2, 0.29, 0.012, frame(0, 0.29, 0.004), '-z').made() });
  }
}
