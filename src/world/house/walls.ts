// The outside walls of a building brought out of the flat: lapped boards, round logs crossed at the corners, bricks
// stood over the windows, sills, casings, plaster fallen off the brick in plates (2026-12-27, the owner: "buildings can
// and should be redone they not look realistic enough"). All of it in a side's own frame: x along the wall to the
// right as it is looked at, y up from the floor, z out of the wall's face. The boards lie on the picture's own boards.
import * as THREE from 'three';
import type { MatKey } from '../buildings';
import { at, sideFrame, type Hole, type HouseJob } from './parts';
import { rollerDoor, slidDoor } from './openings';
import { dice, seedOf, Shape } from './shape';

/** a hole in a side's own frame */
interface Cut { x0: number; x1: number; y0: number; y1: number; kind: Hole['kind']; storey: number }
export interface Face { side: Hole['side']; S: THREE.Matrix4; L: number; cuts: Cut[]; gable: boolean; against: boolean }

/** where the boards of each picture meet, as shares of the picture from its foot */
const LAPS: Partial<Record<MatKey, number[]>> = {
  ...Object.fromEntries((['planks_ext', 'planks_green', 'planks_blue', 'planks_brown'] as MatKey[]).map((k) => [k, Array.from({ length: 13 }, (_, i) => 0.0379 + i / 13)])),
  boards_blue: Array.from({ length: 6 }, (_, i) => 0.0573 + i / 6),
  boards_green: [0.053, 0.258, 0.4625, 0.673, 0.848],
};
/** whole bricks in the picture of the new red ones: u0, v0, u1, v1 */
const BRICKS: [number, number, number, number][] = [[128, 60, 241, 90], [260, 150, 359, 178], [374, 150, 488, 180], [133, 241, 248, 272], [134, 333, 252, 363], [134, 427, 249, 456], [506, 333, 624, 362], [63, 105, 180, 135]]
  .map(([x0, y0, x1, y1]) => [x0 / 640, 1 - y1 / 640, x1 / 640, 1 - y0 / 640]);
/** the types whose walls are logs, whatever they are painted from far off */
const LOGS = /^(cabin|izba|izba_two|izba_wet|smokehouse)$/;
const T = 0.2;
/** walls of plaster, whose openings are lined with it */
const LIMED = /^(plaster_|hosp_|ochre_)/;

/** is it built of logs? (the rest of the wooden ones are boarded) */
export const isLogs = (type: string, ext: MatKey, seed: number) => /^(planks|boards_)/.test(ext) && LOGS.test(type) && (type === 'cabin' || Math.abs(seed) % 3 !== 0);

const nameOf = (f: Face) => `${f.L.toFixed(2)}|${f.gable ? 'g' : ''}|${f.cuts.map((c) => [c.x0, c.x1, c.y0, c.y1].map((v) => v.toFixed(2)).join(',')).join(';')}`;

export function facesOf(job: HouseJob): Face[] {
  return job.sides.map((side) => {
    const long = side === 'front' || side === 'back', turn = side === 'back' || side === 'right' ? -1 : 1;
    const cuts = job.holes.filter((h) => h.side === side).map((h) => ({ x0: Math.min(h.a * turn, h.b * turn), x1: Math.max(h.a * turn, h.b * turn), y0: h.bottom, y1: h.top, kind: h.kind, storey: h.storey }));
    return { side, S: sideFrame(side, job.w, job.d), L: long ? job.w : job.d, cuts, gable: !long && job.roofType === 'gable', against: side === 'left' ? job.against[0] : side === 'right' ? job.against[1] : false };
  });
}

/** @returns its sides, with every window shut up for good among their openings */
export function outsideWalls(job: HouseJob): Face[] {
  const roll = dice(job.seed ^ 0x71c3), faces = facesOf(job);
  const boards = /^(planks|boards_)/.test(job.ext), brick = /brick/.test(job.ext) && job.ext !== 'lime_brick';
  const logs = isLogs(job.type, job.ext, job.seed);
  for (const f of faces) {
    if (f.against) continue;
    if (logs) logWall(job, f);
    else if (boards) lapWall(job, f);
    for (const c of f.cuts.slice()) {
      if (c.kind === 'window') windowDress(job, f, c, boards, brick, logs, roll);
      else if (c.kind === 'door') doorDress(job, f, c, boards, brick, logs);
      else if (c.kind === 'gap' && c.y0 < 0.05 && c.x1 - c.x0 > 1.8 && c.x1 - c.x0 < 6) {
        // a way in for a cart or a car: a barn's door slid aside, a garage's wound up
        const S = f.S.clone().multiply(at((c.x0 + c.x1) / 2, c.y0, 0)), w = c.x1 - c.x0, h = c.y1 - c.y0;
        const room = [...f.cuts.filter((q) => q !== c), { x0: f.L / 2 - 0.05, x1: Infinity }, { x0: -Infinity, x1: -f.L / 2 + 0.05 }], right = Math.min(...room.filter((q) => q.x0 >= c.x1).map((q) => q.x0)) - c.x1, left = c.x0 - Math.max(...room.filter((q) => q.x1 <= c.x0).map((q) => q.x1));
        if (/^(barn|sawmill|boathouse)/.test(job.type) && Math.max(left, right) > w * 0.75 && c.y1 + 0.4 < topOf(job, f)) slidDoor(job, S, w, h, right > left ? 1 : -1, Math.max(left, right), boards ? 'planks' : 'planks_ext');
        else if (/garage|police|fire|depot/.test(job.type) && c.y1 + 0.45 < topOf(job, f)) rollerDoor(job, S, w, h);
      }
    }
    if (SHUT.test(job.type)) shutUp(job, f, boards, brick, logs, roll);
    if (!boards && !job.dressed) plates(job, f, brick, roll);
  }
  if (boards && !logs) corners(job, faces);
  if (!boards && !brick && !job.dressed) bands(job, faces);
  if (brick && !job.dressed && !/^(works|zavod)/.test(job.type)) brickwork(job, faces);
  return faces;
}

/** a plastered house's corners: a band laid on thicker down either side of each, whitewashed where the walls are painted */
function bands(job: HouseJob, faces: Face[]) {
  const paint: MatKey = /^plaster_(yellow|green|blue)/.test(job.ext) ? 'limewash' : job.ext, tile = job.tile(paint), OUT = 0.024;
  for (const f of faces) {
    if (f.against) continue;
    const long = f.side === 'front' || f.side === 'back', top = topOf(job, f);
    for (const sx of [-1, 1]) {
      const end = (f.L / 2) * sx, near = Math.min(1e9, ...f.cuts.map((c) => (sx > 0 ? end - c.x1 : c.x0 - end))), wide = Math.min(0.34, near - 0.14);
      // (nothing of it where another part of the building stands against that side)
      const next = faces.find((q) => q.side === (long ? (f.side === 'front') === sx > 0 ? 'right' : 'left' : (f.side === 'right') === sx < 0 ? 'front' : 'back'));
      if (wide < 0.12 || !next || next.against) continue;
      const h = long ? (f.side === 'front' ? top : job.H) : job.roofType === 'shed' && next.side === 'front' ? job.H + job.rise - 0.05 : job.H;
      job.part({
        paint, shape: `corner band|${paint}|${wide.toFixed(2)}x${h.toFixed(2)}|${sx}|${long}`, at: f.S.clone().multiply(at(end, 0, 0)), far: 150,
        make: () => new Shape().box(sx > 0 ? -wide : long ? -OUT : 0, sx > 0 ? (long ? OUT : 0) : wide, -0.08, h, -0.01, OUT, tile, { not: long ? 'zy' : sx > 0 ? 'zyX' : 'zyx' }).made(),
      });
    }
  }
}

/** how far out from its middle a wall goes at a height */
const reach = (job: HouseJob, f: Face, y: number) => (f.gable && y > job.H ? Math.max(0, (f.L / 2) * (1 - (y - job.H) / job.rise)) : f.L / 2);
const topOf = (job: HouseJob, f: Face) => (f.gable ? job.H + job.rise : job.roofType === 'shed' && f.side === 'front' ? job.H + job.rise : job.H);

/** boards one over the next, each hung out a little at its foot; here and there one sprung, or gone */
export function lapWall(job: HouseJob, f: Face) {
  const laps = LAPS[job.ext], tile = job.tile(job.ext);
  const v = Math.abs(job.seed) % 3, name = `laps|${job.ext}|${nameOf(f)}|${job.H.toFixed(2)}|${job.rise.toFixed(2)}|${job.storeys.map((y) => y.toFixed(2))}|${v}`;
  job.part({
    paint: job.ext, shape: name, at: f.S, far: 70,
    make: () => {
      const s = new Shape(), d = dice(seedOf(name)), top = topOf(job, f);
      // (the picture starts at the wall's own corner: a side wall runs between the front wall and the back one)
      const from = f.side === 'front' || f.side === 'back' ? -f.L / 2 : -f.L / 2 + T;
      if (!laps) return battens(s, job, f, from, top, tile).made();
      for (let q = 0; q < job.storeys.length; q++) {
        const y0 = job.storeys[q], y1 = job.storeys[q + 1] ?? top, edges: number[] = [];
        for (let k = -1; k * tile < y1 - y0; k++) for (const e of laps) edges.push(y0 + (k + e) * tile);
        for (let i = 0; i + 1 < edges.length; i++) {
          const ea = edges[i], eb = edges[i + 1];
          if (eb <= y0 + 0.02 || ea >= y1 - 0.02 || d() < 0.012) continue;
          const out = 0.017 + d() * 0.007 + (d() < 0.04 ? 0.02 : 0), z = (y: number) => out + (0.004 - out) * ((y - ea) / (eb - ea));
          const joint = (d() - 0.5) * f.L * 0.8, step = 0.004;
          const ys = [Math.max(ea, y0), ...f.cuts.flatMap((c) => [c.y0, c.y1]).filter((y) => y > Math.max(ea, y0) + 1e-3 && y < Math.min(eb, y1) - 1e-3).sort((a, b) => a - b), Math.min(eb, y1)];
          for (let j = 0; j + 1 < ys.length; j++) {
            const a = ys[j], b = ys[j + 1], mid = (a + b) / 2, ra = reach(job, f, a), rb = reach(job, f, b);
            const cuts = f.cuts.filter((c) => c.y0 < mid && c.y1 > mid).sort((p, r) => p.x0 - r.x0);
            let x = -Infinity;
            for (const c of [...cuts, { x0: Infinity, x1: Infinity }]) {
              for (const [l, r, more] of [[x, Math.min(c.x0, joint), 0], [Math.max(x, joint + 0.004), c.x0, step]] as [number, number, number][]) {
                if (r - l < 0.01) continue;
                const la = Math.max(l, -ra), lb = Math.max(l, -rb), pa = Math.min(r, ra), pb = Math.min(r, rb), za = z(a) + more, zb = z(b) + more;
                if (pa - la < 0.01) continue;
                const U = (px: number) => (px - from) / tile, V = (py: number) => (py - y0) / tile;
                s.quad([la, a, za], [pa, a, za], [Math.max(pb, lb), b, zb], [lb, b, zb], [U(la), V(a)], [U(pa), V(a)], [U(Math.max(pb, lb)), V(b)], [U(lb), V(b)]);
                // (the shadow line: the foot of the board, seen from below)
                if (j === 0) s.quad([la, a, 0.001], [pa, a, 0.001], [pa, a, za], [la, a, za], [U(la), V(a)], [U(pa), V(a)], [U(pa), V(a) + 0.01], [U(la), V(a) + 0.01]);
              }
              x = c.x1;
            }
          }
        }
      }
      return s.made();
    },
  });
}

/** boards stood on end: a batten over every second joint */
function battens(s: Shape, job: HouseJob, f: Face, from: number, top: number, tile: number) {
  for (let k = 0; ; k++) {
    const x = from + tile * (0.07 + (k * 2) / 14);
    if (x > f.L / 2 - 0.03) return s;
    const high = f.gable ? Math.min(top, job.H + job.rise * (1 - Math.abs(x) / (f.L / 2))) : top;
    let y = -0.02;
    for (const c of [...f.cuts.filter((q) => q.x0 < x + 0.03 && q.x1 > x - 0.03).sort((a, b) => a.y0 - b.y0), { y0: high, y1: high }]) {
      if (c.y0 - y > 0.05) s.box(x - 0.022, x + 0.022, y, c.y0, 0.001, 0.017, tile, { not: 'zyY' });
      y = c.y1;
    }
  }
}

/** Logs laid one on another, each a half round out of the wall, their ends crossed at the corners. The outline of every log house of the villages. */
const DIA = 0.225;
function logWall(job: HouseJob, f: Face) {
  const long = f.side === 'front' || f.side === 'back', tile = job.tile('planks');
  // (the logs' sizes go by the height and the way it faces alone, so that one stack of ends does for every corner of its kind)
  const pile = `${job.H.toFixed(2)}|${long ? 0 : 1}|${Math.abs(job.seed) % 2}`, name = `logs|${nameOf(f)}|${job.rise.toFixed(2)}|${pile}`;
  job.part({
    paint: 'planks', shape: name, at: f.S, far: 260,
    make: () => {
      const s = new Shape();
      for (const { y, r, v0, out } of logsOf(pile, job.H, long)) {
        const cuts = f.cuts.filter((c) => c.y0 < y + r * 0.75 && c.y1 > y - r * 0.75).sort((a, b) => a.x0 - b.x0);
        let x = -f.L / 2;
        for (const c of [...cuts, { x0: f.L / 2, x1: f.L / 2 }]) {
          if (c.x0 - x > 0.03) half(s, x, c.x0, y, r, tile, v0);
          x = c.x1;
        }
        for (const sx of [-1, 1]) end(s, (sx * f.L) / 2, sx * (f.L / 2 + out[sx < 0 ? 0 : 1]), y, r, tile, v0);
      }
      return s.made();
    },
  });
  // Near by, the ends as they are sawn: round, each a little other in size, over the eight-sided ones; and moss in the seams.
  for (const sx of [-1, 1]) {
    const C = f.S.clone().multiply(at((sx * f.L) / 2, 0, 0));
    job.part({ paint: 'planks', shape: `log ends|${pile}|${sx}`, at: C, far: 45, make: () => stack(pile, job.H, long, sx, (s, l, x1, r) => round(s, sx, x1, l.y, r, tile, l.v0)) });
    job.part({ paint: 'log_end', shape: `log faces|${pile}|${sx}`, at: C, far: 45, make: () => stack(pile, job.H, long, sx, (s, l, x1, r, d) => sawn(s, sx, x1, l.y, r, d)) });
  }
  job.part({ paint: 'log_end', shape: `moss|${name}`, at: f.S, far: 45, make: () => {
    const s = new Shape(), d = dice(seedOf(name)), logs = logsOf(pile, job.H, long);
    for (let i = 0; i + 1 < logs.length; i++) {
      const y = (logs[i].y + logs[i].r + logs[i + 1].y - logs[i + 1].r) / 2;
      const cuts = f.cuts.filter((c) => c.y0 < y + 0.05 && c.y1 > y - 0.05).sort((a, b) => a.x0 - b.x0);
      let x = -f.L / 2;
      for (const c of [...cuts, { x0: f.L / 2, x1: 0 }]) {
        if (c.x0 - x > 0.1) moss(s, x, c.x0, y, d);
        x = c.x1;
      }
    }
    return s.made();
  } });
  // (the gable over them is boarded upright, as it is)
  if (f.gable) {
    const g = `gable|planks|${job.d.toFixed(2)}|${job.rise.toFixed(2)}`;
    job.part({
      paint: 'planks', shape: g, at: f.S.clone().multiply(at(0, job.H, 0)), far: 260,
      make: () => {
        const s = new Shape(), d = dice(7), h = f.L / 2, wide = 0.145;
        for (let x = -h + 0.02; x < h - 0.02; x += wide + 0.006) {
          const a = x, b = Math.min(x + wide, h - 0.01), z = 0.012 + d() * 0.012, foot = -0.05 - d() * 0.03;
          const ya = job.rise * (1 - Math.abs(a) / h), yb = job.rise * (1 - Math.abs(b) / h), u = d();
          if (Math.max(ya, yb) < 0.06) continue;
          s.quad([a, foot, z], [b, foot, z], [b, Math.max(yb, foot + 0.02), z], [a, Math.max(ya, foot + 0.02), z], [u, foot / tile], [u + wide / tile, foot / tile], [u + wide / tile, yb / tile], [u, ya / tile]);
          s.quad([a, foot, 0.001], [b, foot, 0.001], [b, foot, z], [a, foot, z], [u, 0], [u + 0.1, 0], [u + 0.1, 0.01], [u, 0.01]);
        }
        return s.made();
      },
    });
  }
}
interface Log { y: number; r: number; v0: number; /** how far its two ends stand past the corner */ out: [number, number] }
function logsOf(pile: string, H: number, long: boolean): Log[] {
  const d = dice(seedOf(pile)), logs: Log[] = [];
  for (let i = 0; ; i++) {
    // (a side's logs lie half a log over the front's: that is how they are notched into one another)
    const y = -0.02 + (i + (long ? 0.5 : 1)) * DIA * 0.94;
    if (y > H - 0.04) return logs;
    const r = (DIA / 2) * (0.96 + d() * 0.08), sag = (d() - 0.5) * 0.008;
    logs.push({ y: y + sag, r, v0: d(), out: [0.17 + d() * 0.07, 0.17 + d() * 0.07] });
  }
}
/** one corner's ends, each by `put`, as big as hides the plain one under it and up to a finger bigger */
function stack(pile: string, H: number, long: boolean, sx: number, put: (s: Shape, l: Log, x1: number, r: number, d: () => number) => void) {
  const s = new Shape(), d = dice(seedOf(`${pile}|${sx}`));
  for (const l of logsOf(pile, H, long)) put(s, l, l.out[sx < 0 ? 0 : 1], l.r * (1.035 + d() * 0.07), d);
  return s.made();
}
const SIDES = 16, ROUND = Array.from({ length: SIDES + 1 }, (_, k) => [Math.cos((k / SIDES) * Math.PI * 2), Math.sin((k / SIDES) * Math.PI * 2)]);
/** the round of a log's end, its edge worn off */
function round(s: Shape, sx: number, x1: number, y: number, r: number, tile: number, v0: number) {
  const row = ([c, n]: number[], k: number) => {
    const q = (x: number, by: number, lean: number) => ({ p: [sx * x, y + n * r * by, -0.02 + c * r * by * 0.86] as [number, number, number], n: [sx * lean, n, c] as [number, number, number], uv: [v0 + ((k / SIDES) * Math.PI * 2 * r) / tile, (sx * x) / tile] as [number, number] });
    const run = [q(-0.02, 1, 0), q(x1 - 0.006, 1, 0.15), q(x1 + 0.004, 0.95, 1)];
    return sx > 0 ? run : run.reverse();
  };
  s.skin(ROUND.map(row));
}
/** its sawn face: one of the picture's three ends, turned any way */
function sawn(s: Shape, sx: number, x1: number, y: number, r: number, d: () => number) {
  const cell = Math.floor(d() * 3), turn = d() * Math.PI * 2, flip = d() < 0.5 ? -1 : 1, u0 = cell % 2 ? 0.75 : 0.25, v0 = cell > 1 ? 0.25 : 0.75;
  const rim: [number, number, number][] = [], uvs: [number, number][] = [];
  for (let k = 0; k < SIDES; k++) {
    const [c, n] = ROUND[sx > 0 ? SIDES - k : k], a = turn + flip * Math.atan2(n, c);
    rim.push([sx * (x1 + 0.004), y + n * r * 0.95, -0.02 + c * r * 0.95 * 0.86]);
    uvs.push([u0 + Math.cos(a) * 0.228, v0 + Math.sin(a) * 0.228]);
  }
  s.fan(rim, uvs);
}
/** what the seam between two logs is packed with, out of true as a hand leaves it */
function moss(s: Shape, x0: number, x1: number, y: number, d: () => number) {
  const n = Math.max(1, Math.round((x1 - x0) / 0.6)), rows = [];
  let u = d();
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, w = 0.013 + d() * 0.012, z = 0.036 + d() * 0.014, m = y + (d() - 0.5) * 0.008, at = 0.55 + 0.4 * Math.abs(((u += 0.31) % 2) - 1);
    const q = (dy: number, dz: number, ny: number, v: number) => ({ p: [x, m + dy, dz] as [number, number, number], n: [0, ny, 1] as [number, number, number], uv: [at, v] as [number, number] });
    rows.push([q(w, 0.022, 0.8, 0.30), q(0, z, 0, 0.24), q(-w, 0.022, -0.8, 0.18)]);
  }
  s.skin(rows);
}
/** the half of a log that shows, from x0 to x1 */
function half(s: Shape, x0: number, x1: number, y: number, r: number, tile: number, v0: number) {
  const rows = [];
  for (let k = 0; k <= 5; k++) {
    const a = -1.35 + (k / 5) * 2.7, c = Math.cos(a), n = Math.sin(a);
    const q = (x: number) => ({ p: [x, y + n * r, c * r * 0.82] as [number, number, number], n: [0, n, c] as [number, number, number], uv: [v0 + (a * r) / tile, x / tile] as [number, number] });
    rows.push([q(x0), q(x1)]);
  }
  s.skin(rows);
}
/** a log's end past the corner: the whole round of it, and its cut face */
function end(s: Shape, x0: number, x1: number, y: number, r: number, tile: number, v0: number) {
  const rows = [], N = 8, dir = Math.sign(x1 - x0), cap: [number, number, number][] = [], uvs: [number, number][] = [], zc = -0.02;
  for (let k = 0; k <= N; k++) {
    const a = (k / N) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
    const q = (x: number) => ({ p: [x, y + n * r, zc + c * r * 0.86] as [number, number, number], n: [0, n, c] as [number, number, number], uv: [v0 + (a * r) / tile, x / tile] as [number, number] });
    rows.push(dir > 0 ? [q(x0), q(x1)] : [q(x1), q(x0)]);
    if (k < N) (cap.push([x1, y + n * r, zc + c * r * 0.86]), uvs.push([0.31 + n * 0.04, 0.42 + c * 0.03]));
  }
  s.skin(rows);
  if (dir > 0) (cap.reverse(), uvs.reverse());
  s.fan(cap, uvs);
}

/** the boards up each corner */
function corners(job: HouseJob, faces: Face[]) {
  const W = 0.115, P = 0.03, tile = job.tile(job.frames);
  for (const f of faces) {
    if (f.against) continue;
    const long = f.side === 'front' || f.side === 'back', h = long && job.roofType === 'shed' && f.side === 'front' ? job.H + job.rise : job.H;
    job.part({
      paint: job.frames, shape: `corner|${f.L.toFixed(2)}|${h.toFixed(2)}|${long}`, at: f.S, far: 300,
      make: () => {
        const s = new Shape(), x = f.L / 2;
        for (const sx of [-1, 1]) {
          const a = sx * (x + (long ? P : 0)), b = sx * (x - W);
          s.box(Math.min(a, b), Math.max(a, b), 0.02, h - 0.01, 0, P, tile, { not: 'zyY', along: 'y' });
        }
        return s.made();
      },
    });
  }
}

/** the types whose long blank walls have windows that were closed for good: bricked up, or shuttered */
const SHUT = /^(house_|cabin|izba|clinic|police|store|barracks|tavern|merchant|refectory|works_office)/;
/**
 * Windows closed for good along a blank stretch of wall: the frame and the sill still there, the light bricked up or a
 * pair of shutters barred over it. There is wall behind, indoors as well, so nothing of the plan is changed. (The
 * owner's builder, 2026-12-27, of a house in Pokrov: "a bare box with two windows on 14 m of wall".)
 */
function shutUp(job: HouseJob, f: Face, boards: boolean, brick: boolean, logs: boolean, roll: () => number) {
  const like = f.cuts.find((c) => c.kind === 'window' && c.x1 - c.x0 < 1.7) ?? { x0: 0, x1: 1.1, y0: 0.95, y1: 2.15 }, w = like.x1 - like.x0, h = like.y1 - like.y0;
  for (const base of job.storeys) {
    const y = base + (like.y0 - Math.max(...job.storeys.filter((q) => q <= like.y0 + 0.01), 0)), open = f.cuts.filter((c) => c.y0 < y + h + 0.3 && c.y1 > y - 0.3).sort((a, b) => a.x0 - b.x0);
    if (y + h > job.H - 0.35) continue;
    let from = -f.L / 2 + 0.55;
    const made: Cut[] = [];
    for (const c of [...open, { x0: f.L / 2 - 0.55, x1: Infinity }]) {
      const gap = c.x0 - from, n = Math.floor((gap - 0.9) / (w + 1.75));
      for (let k = 0; k < n; k++) {
        if (roll() < 0.12) continue;
        const x = from + (gap * (k + 0.5)) / n;
        made.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, kind: 'window', storey: 0 });
      }
      from = c.x1;
    }
    for (const c of made) {
      const S = f.S.clone().multiply(at((c.x0 + c.x1) / 2, c.y0, 0)), size = `${w.toFixed(2)}x${h.toFixed(2)}`, v = Math.floor(roll() * 3);
      if (boards) {
        const out = logs ? 0.125 : 0.045;
        job.part({ paint: 'planks', shape: `barred|${size}|${out}|${v}`, at: S, far: 150, make: () => {
          const s = new Shape(), t = job.tile('planks'), n = 6, b = w / n, d = dice(v + 5);
          for (let k = 0; k < n; k++) s.box(-w / 2 + k * b + 0.003, -w / 2 + (k + 1) * b - 0.003, 0, h, out - 0.035, out - 0.012 - d() * 0.008, t, { not: 'z', along: 'y', shift: [k * 0.29, 0] });
          for (const y0 of [h * 0.18, h * 0.76]) s.box(-w / 2 + 0.03, w / 2 - 0.03, y0, y0 + 0.095, out - 0.012, out + 0.014, t, { not: 'z', along: 'x' });
          s.box(-w / 2 - 0.09, w / 2 + 0.09, h * 0.47, h * 0.47 + 0.075, out + 0.004, out + 0.04, t, { not: 'z', along: 'x' });
          return s.made();
        } });
      } else {
        job.part({ paint: 'brick_bared', shape: `bricked|${size}|${v}`, at: S, far: 150, make: () => {
          // (laid by somebody who was no bricklayer: a hair back at one side, and mortar squeezed out)
          const t = job.tile('brick_bared'), s = new Shape();
          return sunk(s, [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([x, y]) => [x, y, 0.07]), [0, h / 2], (x) => 0.009 + (x / w) * 0.006, (x, y) => [0.23 * v + x / t, 0.1 + y / t]).made();
        } });
        if (!job.dressed && !brick) {
          // the beam over it, and round it the plaster made good where its casing was pulled off
          job.part({ paint: 'wall_concrete', shape: `beam over it|${size}`, at: S, far: 100, make: () => new Shape().box(-w / 2 - 0.19, w / 2 + 0.17, h + 0.004, h + 0.15, 0, 0.017, job.tile('wall_concrete'), { not: 'z' }).made() });
          job.part({ paint: 'plaster_grey', shape: `ghost of it|${size}|${v}`, at: S, far: 100, make: () => {
            const s = new Shape(), t = job.tile('plaster_grey'), d = dice(v + 11), around: [number, number, number, number][] = [];
            for (const [x0, y0, x1, y1, ox, oy] of [[-w / 2, 0, -w / 2, h, -1, 0], [w / 2, h, w / 2, 0, 1, 0]]) for (let k = 0; k <= 9; k++) around.push([x0 + ((x1 - x0) * k) / 9, y0 + ((y1 - y0) * k) / 9, ox * (0.05 + 0.10 * d()), oy]);
            for (const side of [around.slice(0, 10), around.slice(10)]) for (let k = 0; k < 9; k++) {
              const [ax, ay, ao] = side[k], [bx, by, bo] = side[k + 1], U = (x: number, y: number): [number, number] => [x / t, y / t];
              s.quad([ax, ay, 0.006], [bx, by, 0.006], [bx + bo, by, 0.002], [ax + ao, ay, 0.002], U(ax, ay), U(bx, by), U(bx + bo, by), U(ax + ao, ay));
            }
            return s.made();
          } });
        }
      }
      windowDress(job, f, c, boards, brick, logs, roll, true);
      f.cuts.push(c);
    }
  }
}

/** a brick stood out of the wall: its own face from the picture, on the sides that are seen */
const brickAt = (s: Shape, x0: number, x1: number, y0: number, y1: number, z: number, face: [number, number, number, number], upright: boolean) => {
  const [u0, v0, u1, v1] = face, m = 0.35;
  const F = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], k = 1) => {
    const V = v0 + (v1 - v0) * k, U = u0 + (u1 - u0) * k;
    if (upright) s.quad(a, b, c, d, [u0, v0], [u0, V], [u1, V], [u1, v0]);
    else s.quad(a, b, c, d, [u0, v0], [U, v0], [U, v1], [u0, v1]);
  };
  F([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
  F([x0, y0, 0], [x0, y0, z], [x0, y1, z], [x0, y1, 0], m);
  F([x1, y0, z], [x1, y0, 0], [x1, y1, 0], [x1, y1, z], m);
  s.quad([x0, y0, 0], [x1, y0, 0], [x1, y0, z], [x0, y0, z], [u0, v0], [u1, v0], [u1, v0 + (v1 - v0) * m], [u0, v0 + (v1 - v0) * m]);
  s.quad([x0, y1, z], [x1, y1, z], [x1, y1, 0], [x0, y1, 0], [u0, v0], [u1, v0], [u1, v0 + (v1 - v0) * m], [u0, v0 + (v1 - v0) * m]);
};

/** the corner piers of a brick house, its stepped head under the eaves and the row of bricks set out beneath */
function brickwork(job: HouseJob, faces: Face[]) {
  const piers = /^(house_brick|house_two|store|police|garage|clinic|barracks|flats|merchant)$/.test(job.type);
  for (const f of faces) {
    if (f.against) continue;
    const long = f.side === 'front' || f.side === 'back', x = f.L / 2, W = 0.38, P = 0.034;
    if (piers) for (const sx of [-1, 1]) {
      const a = sx * (x + (long ? P : -0.002)), b = sx * (x - W);
      if (f.cuts.some((c) => c.x0 < Math.max(a, b) + 0.05 && c.x1 > Math.min(a, b) - 0.05)) continue;
      job.solid(job.ext, Math.min(a, b), Math.max(a, b), 0.24, job.H - 0.17, 0.002, P, f.S);
    }
    if (!long || job.roofType === 'shed') continue;
    job.solid(job.ext, -x - 0.045, x + 0.045, job.H - 0.17, job.H - 0.085, 0.002, 0.05, f.S);
    job.solid(job.ext, -x - 0.085, x + 0.085, job.H - 0.085, job.H + 0.004, 0.002, 0.09, f.S);
    const n = Math.floor((f.L - 0.9) / 0.26), name = `teeth|${n}`;
    job.part({
      paint: 'brick_red', shape: name, at: f.S.clone().multiply(at(0, job.H - 0.25, 0)), far: 60,
      make: () => {
        const s = new Shape(), d = dice(seedOf(name));
        for (let k = 0; k < n; k++) if (d() > 0.05) brickAt(s, (k - (n - 1) / 2) * 0.26 - 0.06, (k - (n - 1) / 2) * 0.26 + 0.06, 0, 0.078, 0.046 + d() * 0.006, BRICKS[k % BRICKS.length], false);
        return s.made();
      },
    });
  }
}

/** what is round a window outside: a sill, and over it bricks on end, or a casing of boards, or a band in the plaster; and its sashes */
function windowDress(job: HouseJob, f: Face, c: Cut, boards: boolean, brick: boolean, logs: boolean, roll: () => number, blind = false) {
  const w = c.x1 - c.x0, h = c.y1 - c.y0, S = f.S.clone().multiply(at((c.x0 + c.x1) / 2, c.y0, 0)), size = `${w.toFixed(2)}x${h.toFixed(2)}`;
  const F = job.frames, tile = job.tile(F);
  if (!blind) sashes(job, S, w, h, size, T / 2 + 0.045);
  if (boards) {
    const out = logs ? 0.125 : 0.045, fancy = /^izba|^cabin|^house_small|^tavern/.test(job.type);
    job.part({
      paint: F, shape: `casing|${F}|${size}|${out}|${fancy}`, at: S, far: 130,
      make: () => {
        const s = new Shape(), W = 0.105, x = w / 2, not = 'z';
        for (const sx of [-1, 1]) s.box(sx > 0 ? x - 0.012 : -x - W, sx > 0 ? x + W : -x + 0.012, -0.03, h, -0.02, out, tile, { not, along: 'y' });
        s.box(-x - W - 0.02, x + W + 0.02, h - 0.012, h + 0.13, -0.02, out + 0.008, tile, { not, along: 'x' });
        s.box(-x - W - 0.05, x + W + 0.05, h + 0.13, h + 0.158, -0.02, out + 0.055, tile, { not, along: 'x' });
        // (the sill, and under it the apron)
        s.box(-x - W - 0.03, x + W + 0.03, -0.045, -0.012, -0.11, out + 0.05, tile, { not, along: 'x' });
        s.box(-x - W + 0.01, x + W - 0.01, -0.17, -0.045, -0.02, out - 0.012, tile, { not, along: 'x', shift: [0.41, 0.2] });
        if (fancy) {
          // a pediment, and the tooth cut out of the apron's foot
          const g = x + W + 0.03, z = out + 0.01, t = (p: number, q: number): [number, number] => [q / tile, p / tile];
          s.fan([[-g, h + 0.158, z], [g, h + 0.158, z], [0, h + 0.36, z]], [t(-g, 0), t(g, 0), t(0, 0.2)]);
          for (const sx of [-1, 1]) {
            const a: [number, number, number] = [sx * (g + 0.03), h + 0.158, 0], b: [number, number, number] = [0, h + 0.385, 0], e = 0.03, zo = out + 0.05;
            const [p, q] = sx > 0 ? [a, b] : [b, a];
            s.quad([p[0], p[1], zo], [p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], zo], [0, 0], [0.05, 0], [0.05, g / tile], [0, g / tile]);
            s.quad([p[0], p[1] - e, zo], [p[0], p[1], zo], [q[0], q[1], zo], [q[0], q[1] - e, zo], [0, 0], [0.03, 0], [0.03, g / tile], [0, g / tile]);
          }
          const n = Math.round((2 * (x + W)) / 0.09);
          for (let k = 0; k < n; k++) {
            const a = -x - W + 0.01 + (k * 2 * (x + W - 0.01)) / n, b = a + (2 * (x + W - 0.01)) / n;
            s.fan([[a, -0.17, out - 0.012], [(a + b) / 2, -0.215, out - 0.012], [b, -0.17, out - 0.012]], [t(a, 0), t((a + b) / 2, 0.05), t(b, 0)]);
          }
        }
        return s.made();
      },
    });
    return;
  }
  if (LIMED.test(job.ext) && !blind) lining(job, S, w, h, size, 0.004, -0.112);
  // a sill that sheds the rain: concrete under a brick wall's, folded iron on a plastered one
  const iron = !brick, sp: MatKey = iron ? 'cold_steel' : 'concrete', st = job.tile(sp), horn = 0.07;
  job.part({
    paint: sp, shape: `sill|${sp}|${w.toFixed(2)}`, at: S, far: 150,
    make: () => {
      const s = new Shape(), x = w / 2 + horn, thick = iron ? 0.028 : 0.06, z1 = iron ? 0.05 : 0.065, back = -0.1, yb = 0.022, yf = iron ? -0.012 : -0.008;
      s.quad([-w / 2, yf + ((yb - yf) * -0.002) / back, 0.002], [w / 2, yf + ((yb - yf) * -0.002) / back, 0.002], [w / 2, yb, back], [-w / 2, yb, back], [0, 0], [w / st, 0], [w / st, 0.1 / st], [0, 0.1 / st]);
      s.quad([-x, yf - 0.012, z1], [x, yf - 0.012, z1], [x, yf, 0.0], [-x, yf, 0.0], [0.3, 0], [0.3 + (2 * x) / st, 0], [0.3 + (2 * x) / st, 0.06 / st], [0.3, 0.06 / st]);
      s.quad([-x, yf - 0.012 - thick, z1], [x, yf - 0.012 - thick, z1], [x, yf - 0.012, z1], [-x, yf - 0.012, z1], [0.1, 0.2], [0.1 + (2 * x) / st, 0.2], [0.1 + (2 * x) / st, 0.2 + thick / st], [0.1, 0.2 + thick / st]);
      const yu = yf - 0.012 - (iron ? 0.004 : thick);
      s.quad([-x, yu, 0], [x, yu, 0], [x, yu, z1], [-x, yu, z1], [0, 0], [(2 * x) / st, 0], [(2 * x) / st, 0.06 / st], [0, 0.06 / st]);
      for (const sx of [-1, 1]) {
        const a: [number, number, number] = [sx * x, yf - 0.012 - thick, 0], b: [number, number, number] = [sx * x, yf - 0.012 - thick, z1], c1: [number, number, number] = [sx * x, yf - 0.012, z1], e: [number, number, number] = [sx * x, yf, 0];
        if (sx < 0) s.quad(a, b, c1, e, [0, 0], [0.03, 0], [0.03, 0.03], [0, 0.03]);
        else s.quad(b, a, e, c1, [0, 0], [0.03, 0], [0.03, 0.03], [0, 0.03]);
      }
      return s.made();
    },
  });
  if (job.dressed) return;
  if (brick) lintel(job, S, w, h);
  else if (Math.abs(job.seed) % 5 < 3) surround(job, S, w, h, size, roll);
}

/** The sides and head of an opening in a plastered wall, from its frame out to the wall's face: floated smooth and painted, as the band round it is. The wall's own cut edge showed there, a hand's breadth of roughcast that read as static on a screen (2026-12-27). */
function lining(job: HouseJob, S: THREE.Matrix4, w: number, h: number, size: string, foot: number, back: number) {
  const key: MatKey = 'trim_white', tile = job.tile(key);
  job.part({
    paint: key, shape: `lining|${size}|${back}`, at: S, far: 80,
    make: () => {
      const s = new Shape(), x = w / 2 - 0.004, y = h - 0.004, z = 0.0015, u = (z - back) / tile;
      s.quad([-x, foot, z], [-x, foot, back], [-x, y, back], [-x, y, z], [u, 0], [0, 0], [0, y / tile], [u, y / tile]);
      s.quad([x, foot, back], [x, foot, z], [x, y, z], [x, y, back], [0, 0.3], [u, 0.3], [u, 0.3 + y / tile], [0, 0.3 + y / tile]);
      s.quad([-x, y, back], [x, y, back], [x, y, z], [-x, y, z], [0, 0.6], [(2 * x) / tile, 0.6], [(2 * x) / tile, 0.6 + u], [0, 0.6 + u]);
      return s.made();
    },
  });
}

/** bricks on end over an opening */
function lintel(job: HouseJob, S: THREE.Matrix4, w: number, h: number) {
  const n = Math.round((w + 0.3) / 0.079), v = Math.abs(job.seed) % 2, name = `lintel|${n}|${v}`;
  job.part({
    paint: 'brick_red', shape: name, at: S.clone().multiply(at(0, h, 0)), far: 90,
    make: () => {
      const s = new Shape(), d = dice(seedOf(name));
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * 0.079, slip = d() < 0.08 ? -0.012 - d() * 0.012 : 0;
        brickAt(s, x - 0.034, x + 0.034, 0.004 + slip, 0.236 + slip, 0.011 + d() * 0.006, BRICKS[(k * 3 + v) % BRICKS.length], true);
      }
      return s.made();
    },
  });
}

/** a band run in the plaster round an opening */
function surround(job: HouseJob, S: THREE.Matrix4, w: number, h: number, size: string, _roll: () => number, door = false) {
  const key: MatKey = 'trim_white', tile = job.tile(key);
  job.part({
    paint: key, shape: `band|${size}|${door}`, at: S, far: 140,
    make: () => {
      const s = new Shape(), x = w / 2, W = 0.13, P = 0.022, foot = door ? 0.28 : -0.09;
      for (const sx of [-1, 1]) s.box(sx > 0 ? x : -x - W, sx > 0 ? x + W : -x, foot, h + 0.002, 0, P, tile, { not: 'z' });
      s.box(-x - W, x + W, h, h + 0.15, 0, P + 0.004, tile, { not: 'z' });
      s.box(-x - W - 0.035, x + W + 0.035, h + 0.15, h + 0.19, 0, P + 0.045, tile, { not: 'z' });
      s.box(-0.07, 0.07, h - 0.02, h + 0.15, 0, P + 0.016, tile, { not: 'zY' });
      return s.made();
    },
  });
}

/** the sashes of a window in its frame: a stile and a rail round every light, seen from both sides. @param set how far back the middle of the frame is */
function sashes(job: HouseJob, S: THREE.Matrix4, w: number, h: number, size: string, set: number) {
  const F = job.frames, tile = job.tile(F);
  job.part({
    paint: F, shape: `sash|${F}|${size}`, at: S.clone().multiply(at(0, 0, -set)), far: 40,
    make: () => {
      const s = new Shape(), fw = 0.07, r = 0.034, z = 0.021;
      // (the bar across is where planBuilding lays it, 15 to 20 cm over the middle)
      const bar = h / 2 + 0.15, cols: [number, number][] = [[-w / 2 + fw, -0.025], [0.025, w / 2 - fw]], rows: [number, number][] = [[0.02, bar], [bar + 0.05, h - fw]];
      for (const [x0, x1] of cols) for (const [y0, y1] of rows) {
        if (y1 - y0 < 0.12 || x1 - x0 < 0.12) continue;
        s.box(x0, x0 + r, y0, y1, -z, z, tile, { along: 'y', not: 'xyY' });
        s.box(x1 - r, x1, y0, y1, -z, z, tile, { along: 'y', not: 'XyY' });
        s.box(x0 + r, x1 - r, y0, y0 + r * 1.3, -z, z, tile, { along: 'x', not: 'xXy' });
        s.box(x0 + r, x1 - r, y1 - r, y1, -z, z, tile, { along: 'x', not: 'xXY' });
      }
      return s.made();
    },
  });
}

/** a door's surround and its threshold */
function doorDress(job: HouseJob, f: Face, c: Cut, boards: boolean, brick: boolean, logs: boolean) {
  const w = c.x1 - c.x0, h = c.y1 - c.y0, S = f.S.clone().multiply(at((c.x0 + c.x1) / 2, c.y0, 0)), size = `${w.toFixed(2)}x${h.toFixed(2)}`, F = job.frames, tile = job.tile(F);
  if (boards) {
    const out = logs ? 0.125 : 0.045;
    job.part({
      paint: F, shape: `doorcase|${F}|${size}|${out}`, at: S, far: 130,
      make: () => {
        const s = new Shape(), W = 0.12, x = w / 2;
        for (const sx of [-1, 1]) s.box(sx > 0 ? x - 0.012 : -x - W, sx > 0 ? x + W : -x + 0.012, 0, h, -0.02, out, tile, { not: 'z', along: 'y' });
        s.box(-x - W - 0.02, x + W + 0.02, h - 0.012, h + 0.14, -0.02, out + 0.008, tile, { not: 'z', along: 'x' });
        s.box(-x - W - 0.05, x + W + 0.05, h + 0.14, h + 0.17, -0.02, out + 0.05, tile, { not: 'z', along: 'x' });
        return s.made();
      },
    });
  } else if (!job.dressed) {
    if (LIMED.test(job.ext)) lining(job, S, w, h, size, 0.02, -0.074);
    if (brick) lintel(job, S, w, h);
    else if (Math.abs(job.seed) % 5 < 3) surround(job, S, w, h, size, () => 0, true);
  }
  // (worn down in the middle by everybody who ever went in)
  job.part({
    paint: 'planks', shape: `threshold|${w.toFixed(2)}`, at: S, far: 35,
    make: () => {
      const s = new Shape(), t = job.tile('planks'), n = 6, z0 = -0.13, z1 = 0.012, y = (k: number) => 0.026 - 0.012 * Math.sin((k / n) * Math.PI);
      for (let k = 0; k < n; k++) {
        const a = -w / 2 + 0.07 + ((w - 0.14) * k) / n, b = a + (w - 0.14) / n;
        s.quad([a, y(k), z1], [b, y(k + 1), z1], [b, y(k + 1), z0], [a, y(k), z0], [0, a / t], [0, b / t], [0.08, b / t], [0.08, a / t]);
        s.quad([a, 0, z1], [b, 0, z1], [b, y(k + 1), z1], [a, y(k), z1], [0.1, a / t], [0.1, b / t], [0.12, b / t], [0.12, a / t]);
        s.quad([b, 0, z0], [a, 0, z0], [a, y(k), z0], [b, y(k + 1), z0], [0.1, b / t], [0.1, a / t], [0.12, a / t], [0.12, b / t]);
      }
      return s.made();
    },
  });
}

/**
 * A hole in the plaster, or an opening filled: the brick in it, its corners turned in along the edge, by which the paint
 * knows how near the edge is (BARED in weathering.ts) and is in its shade. @param round its outline anticlockwise, and how far in the shade reaches from each point
 */
function sunk(s: Shape, round: number[][], [cx, cy]: [number, number], z: (x: number) => number, uv: (x: number, y: number) => [number, number]) {
  const closed = [...round, round[0]], at = (x: number, y: number, nx = 0, ny = 0) => ({ p: [x, y, z(x)] as [number, number, number], n: [nx, ny, Math.sqrt(1 - nx * nx - ny * ny)] as [number, number, number], uv: uv(x, y) });
  const inner = closed.map(([x, y, lip]) => {
    const l = Math.hypot(x - cx, y - cy), k = 1 - Math.min(0.6, lip / l);
    return at(cx + (x - cx) * k, cy + (y - cy) * k);
  });
  s.skin([closed.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy);
    return at(x, y, (-(x - cx) / l) * 0.64, (-(y - cy) / l) * 0.64);
  }), inner]);
  return s.fan([[cx, cy, z(cx)], ...inner.map((q) => q.p)], [uv(cx, cy), ...inner.map((q) => q.uv)]);
}

/** Where the plaster has come off a wall in plates: the brick behind, and the broken edge standing over it. On a bare brick wall, what is left of the plaster it had. */
/** (`sizes`, `many`, `far`: a town's great public house has lost it by the square metre, and it is seen across the square) */
export function plates(job: HouseJob, f: Face, brick: boolean, roll: () => number, sizes = [0.34, 0.5, 0.78], many = 1, far = 70) {
  const n = 1 + Math.floor(roll() * 3.2 * many * Math.min(1.6, f.L / 8)), had: [number, number, number][] = [], used = new Set<string>();
  for (let k = 0, tries = 0; k < n && tries < 24; tries++) {
    const r = sizes[Math.floor(roll() * 2.99)], low = roll() < 0.55;
    // (at the foot, where the wet stands, and by the corners and the openings, before anywhere else)
    const near = f.cuts.length && roll() < 0.5 ? f.cuts[Math.floor(roll() * f.cuts.length)] : null;
    const x = near ? (roll() < 0.5 ? near.x0 - r * 1.25 - 0.18 : near.x1 + r * 1.25 + 0.18) : (roll() - 0.5) * (f.L - 2 * r - 0.9);
    const y = low ? 0.24 + r * (0.62 + 0.4 * Math.abs((x * 7.3) % 1)) : 0.5 + r + roll() * (job.H - 2 * r - 0.9);
    if (Math.abs(x) > f.L / 2 - r * 1.3 - 0.42 || y + r > job.H - 0.3) continue;
    if (f.cuts.some((c) => c.x0 - 0.16 < x + r * 1.2 && c.x1 + 0.16 > x - r * 1.2 && c.y0 - 0.12 < y + r * 0.85 && c.y1 + 0.26 > y - r * 0.85)) continue;
    if (had.some(([hx, hy, hr]) => Math.hypot(hx - x, hy - y) < hr + r + 0.1)) continue;
    had.push([x, y, r]);
    k++;
    // (three shapes of each size, and each the other way up too, its courses still level: never the same twice on one wall while
    // there is another. Two alike side by side at one height were what the eye went to)
    let v = Math.floor(roll() * 3), over = Math.floor(Math.abs(x) * 100) % 2;
    for (let q = 0; q < 5 && used.has(`${r}|${v}|${over}`); q++) (over = 1 - over) || (v = (v + 1) % 3);
    used.add(`${r}|${v}|${over}`);
    const M = f.S.clone().multiply(at(x, y, 0)), key: MatKey = brick ? 'plaster_grey' : job.ext;
    if (over) M.multiply(new THREE.Matrix4().makeRotationZ(Math.PI));
    // (each point: where, how thick the plaster is there and how far back from the edge it is loose, and how far in it shades)
    const outline = () => {
      // (plaster breaks in straight runs with sharp corners between them, and small bites out of the runs)
      const d = dice(seedOf(`plate${v}|${r}`)), K = 9 + v, big = Array.from({ length: K }, () => 0.52 + 0.5 * d()), N = K * 6, pts: [number, number, number, number, number][] = [];
      for (let i = 0; i < N; i++) {
        const k = Math.floor(i / 6), t = (i % 6) / 6, a = ((k + t + (d() - 0.5) * 0.12) / K) * Math.PI * 2, wob = big[k] + (big[(k + 1) % K] - big[k]) * t + (d() - 0.5) * 0.10 - (d() < 0.16 ? 0.11 : 0);
        pts.push([Math.cos(a) * r * wob * 1.25, Math.sin(a) * r * wob * 0.9, 0.005 + 0.013 * d(), 0.012 + 0.10 * d() * d(), 0.035 + 0.05 * d()]);
      }
      return pts;
    };
    if (!brick) job.part({
      paint: 'brick_bared', shape: `bared|${v}|${r}`, at: M, far, own: true,
      make: () => {
        const t = job.tile('brick_bared');
        return sunk(new Shape(), outline().map(([a, b, , , lip]) => [a, b, lip]), [0, 0], () => 0.004, (a, b) => [0.2 + a / t, 0.4 + b / t]).made();
      },
    });
    job.part({
      paint: key, shape: `plate|${key}|${v}|${r}|${brick}`, at: M, far, own: true,
      make: () => {
        const p = outline(), t = job.tile(key), s = new Shape(), N = p.length, z = 0.013;
        const U = (a: number, b: number): [number, number] => [0.4 + a / t, 0.1 + b / t];
        if (brick) s.fan([[0, 0, z], ...p.map(([a, b]): [number, number, number] => [a, b, z]), [p[0][0], p[0][1], z]], [U(0, 0), ...p.map(([a, b]) => U(a, b)), U(p[0][0], p[0][1])]);
        for (let i = 0; i < N; i++) {
          const [ax, ay, az, aw] = p[i], [bx, by, bz, bw] = p[(i + 1) % N], ka = 1 + aw / Math.hypot(ax, ay), kb = 1 + bw / Math.hypot(bx, by);
          if (brick) s.quad([ax, ay, 0.001], [bx, by, 0.001], [bx, by, z], [ax, ay, z], U(ax, ay), U(bx, by), U(bx * 0.98, by * 0.98), U(ax * 0.98, ay * 0.98));
          else {
            s.quad([bx, by, 0.003], [ax, ay, 0.003], [ax, ay, az], [bx, by, bz], U(bx, by), U(ax, ay), U(ax * 1.02, ay * 1.02), U(bx * 1.02, by * 1.02));
            s.quad([ax, ay, az], [ax * ka, ay * ka, 0.0008], [bx * kb, by * kb, 0.0008], [bx, by, bz], U(ax, ay), U(ax * ka, ay * ka), U(bx * kb, by * kb), U(bx, by));
          }
        }
        return s.made();
      },
    });
  }
}
