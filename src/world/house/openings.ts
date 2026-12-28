// What hangs on and in a building's openings besides its frames (2026-12-27): glass whole, broken or gone, a light at a
// time; shutters of boards hung a little out of true; a roof over the front door.
import * as THREE from 'three';
import type { Blueprint, MatKey } from '../buildings';
import { at, type HouseJob, type HousePart } from './parts';
import { dice, seedOf, Shape } from './shape';

type P3 = [number, number, number];

/** where the bar across a window lies, over its foot (as planBuilding lays it) */
const barAt = (h: number) => h / 2 + 0.15;

/**
 * A window's glass where it is not one whole sheet: each of its four lights whole, broken to a ring of shards, or gone.
 * @param S the window's own frame: x from its middle, y from its foot, z = 0 the glass
 */
export function glazing(S: THREE.Matrix4, w: number, h: number, part: HouseJob['part'], roll: () => number, gone: boolean) {
  const v = Math.floor(roll() * 6);
  part({
    paint: 'glass', shape: `glass|${w.toFixed(2)}x${h.toFixed(2)}|${gone}|${v}`, at: S, far: 150, own: true,
    make: () => {
      const s = new Shape(), d = dice(seedOf(`${w}${h}${gone}${v}`)), fw = 0.095, bar = barAt(h);
      const both = (a: P3, b: P3, c: P3, e: P3) => {
        s.quad(a, b, c, e, [0, 0], [1, 0], [1, 1], [0, 1]);
        const k = (p: P3): P3 => [p[0], p[1], p[2] - 0.004];
        s.quad(k(b), k(a), k(e), k(c), [0, 0], [1, 0], [1, 1], [0, 1]);
      };
      let whole = 0;
      for (const [x0, x1] of [[-w / 2 + fw, -0.05], [0.05, w / 2 - fw]]) for (const [y0, y1] of [[0.055, bar - 0.03], [bar + 0.09, h - fw]]) {
        if (y1 - y0 < 0.1 || x1 - x0 < 0.1) continue;
        const t = d();
        if (!gone && (t < 0.5 || (whole === 0 && t < 0.62))) {
          both([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]);
          whole++;
          continue;
        }
        if (t > 0.9) continue;
        // round the edge, what is still held in the putty: long at the corners, little or nothing along the sides
        const N = 14, W = x1 - x0, H = y1 - y0, cx = x0 + W * (0.35 + d() * 0.3), cy = y0 + H * (0.4 + d() * 0.3), ring: [number, number, number][] = [];
        for (let i = 0; i < N; i++) {
          let u = ((i + (d() - 0.5) * 0.5) / N) * 2 * (W + H);
          u = (u + 2 * (W + H)) % (2 * (W + H));
          const p: [number, number] = u < W ? [x0 + u, y0] : u < W + H ? [x1, y0 + u - W] : u < 2 * W + H ? [x1 - (u - W - H), y1] : [x0, y1 - (u - 2 * W - H)];
          ring.push([p[0], p[1], gone ? d() * 0.22 : 0.12 + d() * d() * 0.62]);
        }
        for (let i = 0; i < N; i++) {
          const a = ring[i], b = ring[(i + 1) % N];
          if (d() < (gone ? 0.6 : 0.16)) continue;
          // (a corner of the light between two of them: the shard fills it)
          const corner: [number, number] | null = a[0] !== b[0] && a[1] !== b[1] ? [a[0] === x0 || a[0] === x1 ? a[0] : b[0], a[1] === y0 || a[1] === y1 ? a[1] : b[1]] : null;
          const mid = d() < 0.5 ? a : b, tip: P3 = [mid[0] + (cx - mid[0]) * mid[2], mid[1] + (cy - mid[1]) * mid[2], 0];
          if (corner) both([a[0], a[1], 0], [corner[0], corner[1], 0], [b[0], b[1], 0], tip);
          else both([a[0], a[1], 0], [b[0], b[1], 0], tip, tip);
        }
      }
      return s.made();
    },
  });
}

/** A pair of shutters hung open beside a window: three boards and two ledges each, one of the pair now and then dropped off its upper hinge or gone. @param S x from the window's middle, y from its foot, z out of the wall */
export function shutters(job: HouseJob, S: THREE.Matrix4, w: number, h: number, off: number, paint: MatKey, roll: () => number) {
  const wide = Math.min(0.46, w / 2 - 0.02), tile = job.tile(paint);
  for (const sx of [-1, 1]) {
    const t = roll();
    if (t < 0.07) continue;
    // (hung on the casing's outer edge; the odd one hangs by its lower hinge alone)
    const lean = t < 0.14 ? sx * (0.1 + roll() * 0.12) : 0;
    const M = S.clone().multiply(at(sx * (w / 2 + 0.115), 0, off)).multiply(new THREE.Matrix4().makeRotationY(-sx * (0.06 + roll() * 0.1))).multiply(new THREE.Matrix4().makeRotationZ(-lean));
    job.part({
      paint, shape: `shutter|${paint}|${wide.toFixed(2)}x${h.toFixed(2)}|${sx}`, at: M, far: 150, own: true,
      make: () => {
        const s = new Shape(), n = 3, b = wide / n;
        for (let k = 0; k < n; k++) s.box(sx > 0 ? k * b + 0.002 : -(k + 1) * b + 0.002, sx > 0 ? (k + 1) * b - 0.002 : -k * b - 0.002, -0.02 - (k === 1 ? 0.006 : 0), h + 0.02, 0, 0.022, tile, { along: 'y', shift: [k * 0.37, 0] });
        const [x0, x1] = sx > 0 ? [0.02, wide - 0.02] : [-wide + 0.02, -0.02];
        for (const y of [0.16, h - 0.25]) s.box(x0, x1, y, y + 0.09, 0.022, 0.044, tile, { along: 'x', not: 'z' });
        return s.made();
      },
    });
    job.part({
      paint: 'steel', shape: `shutter strap|${wide.toFixed(2)}x${h.toFixed(2)}|${sx}`, at: M, far: 45, own: true,
      make: () => {
        const s = new Shape(), [x0, x1] = sx > 0 ? [-0.04, wide * 0.8] : [-wide * 0.8, 0.04];
        for (const y of [0.19, h - 0.22]) s.box(x0, x1, y, y + 0.032, 0.044, 0.049, 1, { not: 'z' });
        return s.made();
      },
    });
  }
}

/** The little roof over a front door: two brackets sawn from beams, rafters, boards across them, the house's own covering on top. @param S x from the door's middle, y the floor, z out of the wall */
export function canopy(job: HouseJob, S: THREE.Matrix4, w: number, paint: MatKey) {
  const half = w / 2 + 0.44, tile = job.tile(paint), roof = job.roof, rt = job.tile(roof), Y = 2.62, OUT = 0.98, FALL = 0.32, len = Math.hypot(OUT, FALL), down = Math.atan2(FALL, OUT);
  const C = S.clone().multiply(at(0, Y, 0)).multiply(new THREE.Matrix4().makeRotationX(down));
  job.solid(roof, -half, half, 0.045, 0.07, 0.004, len + 0.05, C);
  const wood = (name: string, M: THREE.Matrix4, far: number, fill: (s: Shape) => void) => job.part({ paint, shape: `canopy ${name}|${paint}|${half.toFixed(2)}`, at: M, far, make: () => { const s = new Shape(); fill(s); return s.made(); } });
  wood('boards', C, 150, (s) => {
    // (seen from below: rafters, and the boards across them with a gap between each and the next)
    for (let k = 0; k < 4; k++) {
      const x = -half + 0.09 + (k * (2 * half - 0.18)) / 3;
      s.box(x - 0.028, x + 0.028, -0.055, 0.025, 0.004, len - 0.02, tile, { along: 'z', not: 'zY' });
    }
    for (let k = 0; k < 7; k++) s.box(-half + 0.01, half - 0.01, 0.025, 0.045, 0.01 + (k * len) / 7, ((k + 1) * len) / 7 - 0.012, tile, { along: 'x', shift: [k * 0.31, 0], not: 'Y' });
    s.box(-half - 0.012, half + 0.012, -0.045, 0.062, len, len + 0.022, tile, { along: 'x' });
    for (const sx of [-1, 1]) s.box(sx * (half + 0.012) - 0.011, sx * (half + 0.012) + 0.011, -0.045, 0.078, 0.004, len + 0.022, tile, { along: 'z' });
  });
  wood('brackets', S, 150, (s) => {
    for (const sx of [-1, 1]) {
      const x = sx * (half - 0.09), y1 = Y - 0.07;
      s.box(x - 0.035, x + 0.035, y1 - 0.78, y1, 0, 0.07, tile, { along: 'y', not: 'z' });
      s.box(x - 0.033, x + 0.033, y1 - 0.31, y1 - 0.235, 0.07, 0.84, tile, { along: 'z', not: 'z' });
      // (the strut, from the foot of the one to the end of the other)
      const a: [number, number] = [0.05, y1 - 0.74], b: [number, number] = [0.74, y1 - 0.31], t = 0.045, X0 = x - 0.028, X1 = x + 0.028;
      s.quad([X0, a[1], a[0] + t], [X1, a[1], a[0] + t], [X1, b[1], b[0] + t], [X0, b[1], b[0] + t], [0, 0], [0.05, 0], [0.05, 0.6], [0, 0.6]);
      s.quad([X1, a[1] + t, a[0]], [X0, a[1] + t, a[0]], [X0, b[1] + t * 0.4, b[0] - t], [X1, b[1] + t * 0.4, b[0] - t], [0, 0], [0.05, 0], [0.05, 0.6], [0, 0.6]);
      s.quad([X1, a[1], a[0] + t], [X1, a[1] + t, a[0]], [X1, b[1] + t * 0.4, b[0] - t], [X1, b[1], b[0] + t], [0, 0], [0.05, 0], [0.05, 0.6], [0, 0.6]);
      s.quad([X0, a[1] + t, a[0]], [X0, a[1], a[0] + t], [X0, b[1], b[0] + t], [X0, b[1] + t * 0.4, b[0] - t], [0, 0], [0.05, 0], [0.05, 0.6], [0, 0.6]);
    }
  });
  // the covering's own edge, where the sheet is cut
  job.part({
    paint: roof, shape: `canopy sheet|${roof}|${half.toFixed(2)}`, at: C, far: 80,
    make: () => {
      const s = new Shape(), n = Math.round((2 * half) / (rt / 16)) * 4, z1 = len + 0.075;
      const iron = roof.startsWith('roof_iron') || roof === 'roof_green_paint', A = iron ? 0.011 : 0.004;
      const up: { p: P3; n: P3; uv: [number, number] }[] = [], under: typeof up = [];
      for (let k = 0; k <= n; k++) {
        const x = -half - 0.02 + ((2 * half + 0.04) * k) / n, a = (k / 4) * Math.PI * 2, y = 0.083 + Math.sin(a) * A, nx = -Math.cos(a) * 0.55 * (iron ? 1 : 0.2);
        up.push({ p: [x, y, z1] as P3, n: [nx, 1, 0] as P3, uv: [x / rt, z1 / rt] as [number, number] }, { p: [x, y + 0.004, -0.0] as P3, n: [nx, 1, 0] as P3, uv: [x / rt, 0] as [number, number] });
        under.push({ p: [x, y - 0.004, 0] as P3, n: [-nx, -1, 0] as P3, uv: [x / rt, 0] as [number, number] }, { p: [x, y - 0.004, z1] as P3, n: [-nx, -1, 0] as P3, uv: [x / rt, z1 / rt] as [number, number] });
      }
      const rows = (l: typeof up) => [l.filter((_, i) => i % 2 === 0), l.filter((_, i) => i % 2 === 1)];
      s.skin(rows(up));
      s.skin(rows(under));
      return s.made();
    },
  });
}

/** A barn's door, slid aside on its rail and left there: ledged and braced boards on two wheels. @param S x from the middle of the way in, y the floor, z out of the wall; @param side which way it was slid; @param wide how much wall there is for it */
export function slidDoor(job: HouseJob, S: THREE.Matrix4, w: number, h: number, side: number, wide: number, paint: MatKey) {
  const W = Math.min(w + 0.2, wide - 0.1), H = h + 0.08, tile = job.tile(paint), x0 = side > 0 ? w / 2 + 0.06 : -w / 2 - 0.06 - W;
  job.part({
    paint, shape: `slid door|${paint}|${W.toFixed(2)}x${H.toFixed(2)}`, at: S.clone().multiply(at(x0, 0.05, 0.065)), far: 320,
    make: () => {
      const s = new Shape(), n = Math.round(W / 0.17), b = W / n, d = dice(n + 3);
      for (let k = 0; k < n; k++) s.box(k * b + 0.004, (k + 1) * b - 0.004, d() * 0.03, H - d() * 0.012, 0, 0.026 + d() * 0.004, tile, { along: 'y', shift: [k * 0.31, k * 0.17] });
      for (const y of [0.14, H * 0.5 - 0.06, H - 0.24]) s.box(0.02, W - 0.02, y, y + 0.13, 0.028, 0.058, tile, { along: 'x', not: 'z' });
      // (a brace from the foot of the one side to the head of the other, in both halves)
      for (const [ya, yb] of [[0.27, H * 0.5 - 0.06], [H * 0.5 + 0.07, H - 0.24]]) {
        const t = 0.14, z = 0.054, X = W - 0.03, l = Math.hypot(W, yb - ya) / tile, u = t / tile;
        s.quad([0.03, ya, z], [X, yb - t, z], [X, yb, z], [0.03, ya + t, z], [0, 0], [0, l], [u, l], [u, 0]);
        s.quad([0.03, ya, 0.028], [X, yb - t, 0.028], [X, yb - t, z], [0.03, ya, z], [0, 0], [0, l], [0.02, l], [0.02, 0]);
        s.quad([X, yb, 0.028], [0.03, ya + t, 0.028], [0.03, ya + t, z], [X, yb, z], [0, l], [0, 0], [0.02, 0], [0.02, l]);
      }
      return s.made();
    },
  });
  job.part({
    paint: 'steel', shape: `door rail|${w.toFixed(2)}|${W.toFixed(2)}|${H.toFixed(2)}|${side}`, at: S, far: 150,
    make: () => {
      const s = new Shape(), a = side > 0 ? -w / 2 - 0.1 : x0 - 0.05, b = side > 0 ? x0 + W + 0.05 : w / 2 + 0.1, y = H + 0.17;
      s.box(a, b, y, y + 0.055, 0.075, 0.087, 1.2);
      for (let k = 0; k <= 4; k++) { const x = a + 0.1 + ((b - a - 0.2) * k) / 4; s.box(x - 0.02, x + 0.02, y + 0.005, y + 0.05, 0, 0.075, 1.2, { not: 'zZ' }); }
      // (its two wheels and the straps they hang from)
      for (const u of [0.18, W - 0.18]) {
        const x = x0 + u, r = 0.06, rim: P3[] = [];
        s.box(x - 0.025, x + 0.025, H - 0.34, y + 0.09, 0.124, 0.13, 1.2);
        for (let k = 0; k < 12; k++) rim.push([x + Math.cos((k / 12) * 6.2832) * r, y + 0.105 + Math.sin((k / 12) * 6.2832) * r, 0.112]);
        s.fan(rim, rim.map((p) => [p[0], p[1]] as [number, number]));
        s.box(x - 0.03, x + 0.03, y + 0.075, y + 0.135, 0.075, 0.12, 1.2, { not: 'z' });
      }
      return s.made();
    },
  });
}

/** A garage's roller door, wound up into its box over the way in, its rails either side and a hand's breadth of it hanging */
export function rollerDoor(job: HouseJob, S: THREE.Matrix4, w: number, h: number) {
  job.solid('cold_steel', -w / 2 - 0.12, w / 2 + 0.12, h + 0.03, h + 0.4, 0.004, 0.3, S);
  job.part({
    paint: 'cold_steel', shape: `roller|${w.toFixed(2)}x${h.toFixed(2)}`, at: S, far: 150,
    make: () => {
      const s = new Shape(), t = 1.6, low = h - 0.34, N = 5;
      for (const sx of [-1, 1]) s.box(sx > 0 ? w / 2 - 0.01 : -w / 2 - 0.07, sx > 0 ? w / 2 + 0.07 : -w / 2 + 0.01, 0, h + 0.03, 0, 0.075, t, { not: 'z' });
      for (let k = 0; k < N; k++) {
        const y0 = low + (k * (h + 0.03 - low)) / N, y1 = low + ((k + 1) * (h + 0.03 - low)) / N, m = (y0 + y1) / 2, x = w / 2 - 0.02;
        for (const [ya, yb, za, zb] of [[y0, m, 0.03, 0.046], [m, y1, 0.046, 0.03]]) {
          s.quad([-x, ya, za], [x, ya, za], [x, yb, zb], [-x, yb, zb], [-x / t, ya / t], [x / t, ya / t], [x / t, yb / t], [-x / t, yb / t]);
          s.quad([x, ya, za - 0.004], [-x, ya, za - 0.004], [-x, yb, zb - 0.004], [x, yb, zb - 0.004], [x / t, ya / t], [-x / t, ya / t], [-x / t, yb / t], [x / t, yb / t]);
        }
      }
      s.box(-w / 2 + 0.02, w / 2 - 0.02, low - 0.05, low, 0.022, 0.054, t);
      // (the crease along the box, and its two end plates)
      s.box(-w / 2 - 0.13, w / 2 + 0.13, h + 0.205, h + 0.222, 0, 0.306, t, { not: 'z' });
      for (const sx of [-1, 1]) s.box(sx * (w / 2 + 0.125) - 0.008, sx * (w / 2 + 0.125) + 0.008, h + 0.015, h + 0.415, 0, 0.312, t, { not: 'z' });
      return s.made();
    },
  });
}

/** The windows of a model whose walls only stand open (`whole.sashes`: found with scripts/model-holes.mjs): a frame let into the hole, a light over a bar across its head, and under that two leaves swung in and left so, a pane broken, a leaf gone. Never shut: a body goes through there. */
export function openSashes(list: NonNullable<NonNullable<Blueprint['whole']>['sashes']>, tile: number, seed: number, o: { paint?: MatKey; /** how far back in the wall they stand */ set?: number } = {}): HousePart[] {
  const parts: HousePart[] = [], roll = dice(seed ^ 0x51a5), any: MatKey = roll() < 0.6 ? 'frame_green' : 'frame_blue', paint = o.paint ?? any, HEAD = 0.42;
  for (const [side, face, a, b, y0, y1] of list) {
    const turn = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }[side], w = b - a, h = y1 - y0, m = (a + b) / 2, across = side === 'front' || side === 'back';
    const S = new THREE.Matrix4().makeRotationY(turn).setPosition(across ? m : side === 'right' ? face : -face, y0, across ? (side === 'front' ? face : -face) : m).multiply(at(0, 0, -(o.set ?? 0.13)));
    parts.push({ paint, shape: `open frame|${paint}|${w.toFixed(2)}x${h.toFixed(2)}`, at: S, far: 150, make: () => {
      const s = new Shape(), t = 0.055, z = 0.04;
      for (const sx of [-1, 1]) s.box(sx > 0 ? w / 2 - t : -w / 2, sx > 0 ? w / 2 : -w / 2 + t, 0, h, -z, z, tile, { along: 'y', not: sx > 0 ? 'XyY' : 'xyY' });
      s.box(-w / 2 + t, w / 2 - t, 0, t, -z, z, tile, { along: 'x', not: 'xXy' });
      s.box(-w / 2 + t, w / 2 - t, h - t, h, -z, z, tile, { along: 'x', not: 'xXY' });
      s.box(-w / 2 + t, w / 2 - t, h - HEAD - 0.025, h - HEAD + 0.025, -z - 0.006, z + 0.006, tile, { along: 'x', not: 'xX' });
      for (let k = 1, n = Math.max(2, Math.round(w / 0.6)); k < n; k++) s.box(-w / 2 + (k * w) / n - 0.02, -w / 2 + (k * w) / n + 0.02, h - HEAD + 0.025, h - t, -0.025, 0.025, tile, { along: 'y', not: 'yY' });
      return s.made();
    } });
    if (roll() < 0.7) parts.push({ paint: 'glass', shape: `open head|${w.toFixed(2)}x${h.toFixed(2)}`, at: S, far: 150, make: () => new Shape().box(-w / 2 + 0.05, w / 2 - 0.05, h - HEAD + 0.02, h - 0.05, -0.002, 0.002, 1, { not: 'xXyY' }).made() });
    const lw = w / 2 - 0.055, lh = h - HEAD - 0.09;
    for (const sx of [-1, 1]) {
      const t = roll();
      if (t < 0.16) continue;
      const M = S.clone().multiply(at(sx * (w / 2 - 0.055), 0.058, -0.02)).multiply(new THREE.Matrix4().makeRotationY(-sx * (0.75 + roll() * 0.95)));
      if (t < 0.24) M.multiply(new THREE.Matrix4().makeRotationZ(sx * 0.07));
      const v = Math.floor(roll() * 5), name = `${lw.toFixed(2)}x${lh.toFixed(2)}|${sx}`, bar = lh * 0.64, r = 0.045, z = 0.019, X = (u: number, k: number): [number, number] => (sx > 0 ? [-k, -u] : [u, k]);
      parts.push({ paint, shape: `open leaf|${paint}|${name}`, at: M, far: 80, make: () => {
        const s = new Shape();
        for (const [u, k] of [[0, r], [lw - r, lw]]) s.box(...X(u, k), 0, lh, -z, z, tile, { along: 'y' });
        for (const [p, q] of [[0, r * 1.4], [bar, bar + 0.03], [lh - r, lh]]) s.box(...X(r, lw - r), p, q, -z, z, tile, { along: 'x', not: 'xX' });
        return s.made();
      } });
      parts.push({ paint: 'glass', shape: `open pane|${name}|${v}`, at: M, far: 80, make: () => {
        const s = new Shape(), d = dice(seedOf(`${name}${v}`));
        for (const [p, q] of [[r * 1.4, bar], [bar + 0.03, lh - r]]) {
          const [x0, x1] = X(r, lw - r), k = d();
          if (k < 0.25) continue;
          // (whole, or what a stone left of it: broken away in a slant from one corner)
          const c: P3[] = k > 0.6 ? [[x0, p, 0], [x1, p, 0], [x1, q, 0], [x0, q, 0]] : [[x0, p, 0], [x1, p, 0], [x1, p + (q - p) * (0.15 + d() * 0.3), 0], [x0 + (x1 - x0) * (0.3 + d() * 0.4), p + (q - p) * (0.1 + d() * 0.25), 0], [x0, p + (q - p) * (0.4 + d() * 0.5), 0]];
          // (fans about the corner at its foot, which sees all the others)
          s.fan(c, c.map((g) => [g[0], g[1]] as [number, number]));
          const back = [c[0], ...c.slice(1).reverse()].map((g) => [g[0], g[1], -0.004] as P3);
          s.fan(back, back.map((g) => [g[0], g[1]] as [number, number]));
        }
        return s.made();
      } });
    }
  }
  return parts;
}
