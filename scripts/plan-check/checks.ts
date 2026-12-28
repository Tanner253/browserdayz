// What can be wrong with a building, looked for in the boxes it is made of (scripts/plan-check.ts).
import { FACADES } from '../../src/world/zavod-plans';
import { depth, lines, onLine, within, type Box, type House, type Line, type Thing, type V3 } from './gather';

export interface Fault { kind: string; what: string; at: V3; storey: number }
const T = 0.2, SLAB = 0.2, BODY = 0.27, TALL = 1.7, STEP = 0.42;
const n2 = (v: number) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const at3 = (p: V3) => `${n2(p[0])}, ${n2(p[2])}`;

/** the floors of a building: how high each is, and the box of air in it */
export const storeys = (h: House): { y: number; h: number }[] => {
  const bp = h.bp, out = [{ y: 0, h: bp.h }];
  if (bp.upper) out.push({ y: bp.h + T, h: bp.upper.h });
  let top = bp.h;
  for (const l of bp.levels ?? []) { out.push({ y: top + T, h: l.h }); top += T + l.h; }
  for (const s of bp.whole?.rooms ?? []) out.push({ y: s.y, h: s.h });
  return out;
};
export const storeyOf = (h: House, y: number) => { let k = 0; storeys(h).forEach((s, i) => { if (y > s.y - 0.3) k = i; }); return k; };
const J = (h: House) => new Set<string>(h.bp.joined ?? []);
/** the inside of it, wall face to wall face (to the edge where another part's wall is its own) */
export const inside = (h: House) => { const { w, d } = h.bp, j = J(h); return { x0: -w / 2 + (j.has('left') ? 0 : T), x1: w / 2 - (j.has('right') ? 0 : T), z0: -d / 2 + (j.has('back') ? 0 : T), z1: d / 2 - (j.has('front') ? 0 : T) }; };

/** the openings filled in: every one a box in its wall, so that what is left open is what nobody meant to be */
const plugs = (h: House): Box[] => lines(h.bp).flatMap((l) => l.openings.map((o) => onLine(l, Math.min(o.a, o.b), Math.max(o.a, o.b), l.y + o.bottom, l.y + o.top, -T / 2, T / 2, 'plug')));

// ---------------------------------------------------------------- the plan itself: openings in their walls
export function openings(h: House): Fault[] {
  const out: Fault[] = [], all = lines(h.bp);
  for (const l of all) {
    const say = (what: string, a: number) => out.push({ kind: 'opening', what: `${l.side} wall, floor ${l.storey}: ${what}`, at: l.along === 'x' ? [a, l.y, l.at] : [l.at, l.y, a], storey: l.storey });
    if (!(l.to - l.from > 0.05)) say(`a wall ${n2(l.to - l.from)} m long`, l.from);
    l.openings.forEach((o, i) => {
      const a = Math.min(o.a, o.b), b = Math.max(o.a, o.b), name = `${o.kind} ${n2(a)}..${n2(b)}`;
      if (a < l.from - 1e-6 || b > l.to + 1e-6) say(`${name} runs off the wall (${n2(l.from)}..${n2(l.to)})`, a);
      else if (l.side !== 'inner' && o.kind !== 'gap' && (a - l.from < 0.05 || l.to - b < 0.05)) say(`${name} in the corner, no wall beside it`, a);
      // (a facade's windows are the kit's, whose storey is a slab taller than the room: the slab shows behind the top pane)
      if (o.top > l.h + 1e-6 && !(FACADES[h.plot.type] && o.top < l.h + SLAB)) say(`${name} goes up through the ceiling (${n2(o.top)} of ${n2(l.h)})`, a);
      else if (l.h - o.top < 0.07 && !FACADES[h.plot.type]) say(`${name} has no lintel (${n2(l.h - o.top)} m of wall over it)`, a);
      if (o.kind === 'door' && o.top - o.bottom < 1.99) say(`${name} is ${n2(o.top - o.bottom)} m high`, a);
      if (o.kind === 'door' && b - a < 0.74) say(`${name} is ${n2(b - a)} m wide`, a);
      l.openings.forEach((p, k) => {
        if (k >= i) return;
        const pa = Math.min(p.a, p.b), pb = Math.max(p.a, p.b);
        if (a < pb - 1e-6 && b > pa + 1e-6 && o.bottom < p.top - 1e-6 && o.top > p.bottom + 1e-6) say(`${name} overlaps ${p.kind} ${n2(pa)}..${n2(pb)}`, a);
        else if (a < pb + 0.02 && b > pa - 0.02 && o.bottom < p.top && o.top > p.bottom) say(`${name} has no wall between it and ${p.kind} ${n2(pa)}..${n2(pb)}`, a);
      });
    });
    // a wall that ends in the middle of nothing, or a finger short of the wall it is meant to meet (a model's own walls are not among them)
    if (l.side === 'inner') for (const end of [l.from, l.to]) {
      const p: [number, number] = l.along === 'x' ? [end, l.at] : [l.at, end];
      let best = Infinity;
      for (const q of all) {
        if (q === l || q.y !== l.y || q.along === l.along) continue;
        const [u, v] = q.along === 'x' ? [p[0], p[1]] : [p[1], p[0]];
        if (u > q.from - T / 2 - 0.02 && u < q.to + T / 2 + 0.02) best = Math.min(best, Math.abs(v - q.at) - T / 2);
      }
      for (const b of h.solids) if (!b.soft && b.lo[1] < l.y + 1 && b.hi[1] > l.y + 1 && p[0] > b.lo[0] - 0.12 && p[0] < b.hi[0] + 0.12 && p[1] > b.lo[2] - 0.12 && p[1] < b.hi[2] + 0.12) { const mine = l.along === 'x' ? Math.abs((b.lo[2] + b.hi[2]) / 2 - l.at) < 0.11 && b.hi[0] - b.lo[0] > 0.12 && b.hi[2] - b.lo[2] < 0.21 : Math.abs((b.lo[0] + b.hi[0]) / 2 - l.at) < 0.11 && b.hi[2] - b.lo[2] > 0.12 && b.hi[0] - b.lo[0] < 0.21; if (!mine) best = Math.min(best, 0); }
      if (best > 0.015 && best < 0.6 && !h.bp.whole) out.push({ kind: 'gap', what: `inner wall, floor ${l.storey}: ends ${n2(best)} m short of the wall it runs to`, at: [p[0], l.y, p[1]], storey: l.storey });
    }
  }
  return out;
}

// ---------------------------------------------------------------- is it shut: from outside in through no opening
/**
 * The air round and in a building cut along every edge of every box, so that no slit is too thin to be found, and
 * filled from outside with every opening stopped up. Whatever is reached inside is reached by a hole. `with`: the
 * other parts of a building of several.
 */
export function leaks(h: House, what: 'drawn' | 'solids', others: Box[] = []): Fault[] {
  if (h.bp.whole || (h.bp.shell && what === 'drawn')) return [];
  const I = inside(h), E = 0.004, GROWN = 0.05;
  const all = [...(what === 'drawn' ? h.drawn.filter((b) => b.square && b.what !== 'glass') : h.solids.filter((b) => b.square && !b.soft)), ...plugs(h), ...others];
  // (what stops a body, grown by 5 cm on every side: a slit under ten is nothing to a body or a round. A model's walls stand
  // a hair back from its windows, and the coping round a stair head is only drawn)
  const list = what === 'drawn' ? all : all.map((b) => ({ ...b, lo: b.lo.map((v) => v - GROWN) as V3, hi: b.hi.map((v) => v + GROWN) as V3 }));
  const lo: V3 = [-h.bp.w / 2 - 0.6, 0.02, -h.bp.d / 2 - 0.6], hi: V3 = [h.bp.w / 2 + 0.6, h.H + (h.bp.deck ? h.bp.deck.h + 0.6 : 0.05), h.bp.d / 2 + 0.6];
  const cuts = [0, 1, 2].map((k) => {
    const v = [lo[k], hi[k], ...(k === 0 ? [I.x0, I.x1] : k === 2 ? [I.z0, I.z1] : [])];
    for (const b of list) if ([0, 1, 2].every((i) => b.hi[i] > lo[i] && b.lo[i] < hi[i])) for (const e of [b.lo[k], b.hi[k]]) if (e > lo[k] && e < hi[k]) v.push(e);
    v.sort((a, b) => a - b);
    return v.filter((e, i) => i === 0 || e - v[i - 1] > E);
  });
  const [X, Y, Z] = cuts, nx = X.length - 1, ny = Y.length - 1, nz = Z.length - 1;
  const full = new Uint8Array(nx * ny * nz), id = (i: number, j: number, k: number) => (j * nz + k) * nx + i;
  const span = (v: number[], a: number, b: number): [number, number] => { let i = 0; while (i < v.length - 1 && (v[i] + v[i + 1]) / 2 < a) i++; let j = i; while (j < v.length - 1 && (v[j] + v[j + 1]) / 2 < b) j++; return [i, j]; };
  for (const b of list) {
    const [i0, i1] = span(X, b.lo[0], b.hi[0]), [j0, j1] = span(Y, b.lo[1], b.hi[1]), [k0, k1] = span(Z, b.lo[2], b.hi[2]);
    for (let j = j0; j < j1; j++) for (let k = k0; k < k1; k++) full.fill(1, id(i0, j, k), id(i1, j, k));
  }
  const isIn = (i: number, j: number, k: number) => { const x = (X[i] + X[i + 1]) / 2, z = (Z[k] + Z[k + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; return x > I.x0 && x < I.x1 && z > I.z0 && z < I.z1 && y < h.H; };
  const stack: number[] = [];
  const enter = (i: number, j: number, k: number) => { const q = id(i, j, k); if (!full[q]) { full[q] = 2; stack.push(i, j, k); } };
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if ((i === 0 || k === 0 || i === nx - 1 || k === nz - 1 || j === ny - 1) && !isIn(i, j, k)) enter(i, j, k);
  // (not into a room: where the outside comes to one, that is the hole, and it is noted and left)
  const holes: { c: V3; s: V3 }[] = [];
  const seen = new Set<number>();
  while (stack.length) {
    const k = stack.pop()!, j = stack.pop()!, i = stack.pop()!;
    for (const [a, b, c] of [[i - 1, j, k], [i + 1, j, k], [i, j - 1, k], [i, j + 1, k], [i, j, k - 1], [i, j, k + 1]]) {
      if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz || full[id(a, b, c)]) continue;
      if (!isIn(a, b, c)) { enter(a, b, c); continue; }
      const q = id(a, b, c) * 3 + (a !== i ? 0 : b !== j ? 1 : 2);
      if (seen.has(q)) continue;
      seen.add(q);
      const s: V3 = [X[a + 1] - X[a], Y[b + 1] - Y[b], Z[c + 1] - Z[c]];
      const across = a !== i ? 0 : b !== j ? 1 : 2;
      s[across] = 0;
      const m: V3 = [(X[a] + X[a + 1]) / 2, (Y[b] + Y[b + 1]) / 2, (Z[c] + Z[c + 1]) / 2];
      if (a !== i) m[0] = X[Math.max(a, i)]; else if (b !== j) m[1] = Y[Math.max(b, j)]; else m[2] = Z[Math.max(c, k)];
      holes.push({ c: m, s });
    }
  }
  // (one hole, many cells: those within reach of one another said together)
  const groups: { lo: V3; hi: V3; n: number }[] = [];
  for (const { c, s } of holes) {
    const a = c.map((v, i) => v - s[i] / 2) as V3, b = c.map((v, i) => v + s[i] / 2) as V3;
    const g = groups.find((q) => [0, 1, 2].every((i) => a[i] < q.hi[i] + 0.06 && b[i] > q.lo[i] - 0.06));
    if (g) { for (let i = 0; i < 3; i++) { g.lo[i] = Math.min(g.lo[i], a[i]); g.hi[i] = Math.max(g.hi[i], b[i]); } g.n++; } else groups.push({ lo: a, hi: b, n: 1 });
  }
  return groups.map((g) => {
    const s = g.hi.map((v, i) => v - g.lo[i]) as V3, c = g.hi.map((v, i) => (v + g.lo[i]) / 2) as V3;
    return { kind: what === 'drawn' ? 'hole seen' : 'hole for a body', what: `open to outside at ${at3(c)}, ${n2(g.lo[1])}..${n2(g.hi[1])} m up, ${n2(s[0])} x ${n2(s[1])} x ${n2(s[2])}`, at: c, storey: storeyOf(h, c[1]) };
  });
}

// ---------------------------------------------------------------- walking it
const CELL = 0.1;
export interface Walk { x0: number; z0: number; nx: number; nz: number; /** by storey: 0 not a floor to stand on, 1 one nobody comes to, 2 one that is walked to */ floors: Uint8Array[]; /** by storey: which room a cell is in (0: wall) */ rooms: Int16Array[]; list: { storey: number; no: number; area: number; walked: number; at: V3; things: string[]; windows: number; doors: number }[] }
const SOFT_IDS = /^(ward_curtain|cardboard|trashbag)/;
/** a body let in by every way in from outside, wherever it can get to: every floor, up every stair */
export function walk(h: House, near: Box[] = [], round?: [number, number, number, number]): Walk {
  const { w, d } = h.bp, M = 2.2, R = round ?? [-w / 2, w / 2, -d / 2, d / 2], x0 = R[0] - M, z0 = R[2] - M, nx = Math.ceil((R[1] - R[0] + 2 * M) / CELL), nz = Math.ceil((R[3] - R[2] + 2 * M) / CELL);
  const ss = storeys(h), top = h.H + (h.bp.deck ? 3 : 0);
  // (what is walked on: every solid; what is walked into: the same, a body's half width wider, and what stands about)
  const body = [...h.solids, ...near, ...h.things.filter((t) => t.own && !SOFT_IDS.test(t.id) && t.hi[1] - t.lo[1] > 0.12)];
  const tops: [number, number, number][][] = Array.from({ length: nx * nz }, () => []), bars: [number, number][][] = Array.from({ length: nx * nz }, () => []);
  for (const b of body) {
    if (b.lo[1] > top + 2) continue;
    const isThing = 'id' in b, flat = b.square || isThing;
    const g = BODY, i0 = Math.max(0, Math.floor((b.lo[0] - g - x0) / CELL)), i1 = Math.min(nx - 1, Math.ceil((b.hi[0] + g - x0) / CELL)), k0 = Math.max(0, Math.floor((b.lo[2] - g - z0) / CELL)), k1 = Math.min(nz - 1, Math.ceil((b.hi[2] + g - z0) / CELL));
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const x = x0 + (i + 0.5) * CELL, z = z0 + (k + 0.5) * CELL;
      if (flat) {
        const dx = x - b.c[0], dz = z - b.c[2], u = Math.abs(dx * b.ax[0][0] + dz * b.ax[0][2]) - (b.square && !isThing ? (b.hi[0] - b.lo[0]) / 2 : b.h[0]), v = Math.abs(dx * b.ax[2][0] + dz * b.ax[2][2]) - (b.square && !isThing ? (b.hi[2] - b.lo[2]) / 2 : b.h[2]);
        const [uu, vv] = b.square && !isThing ? [Math.max(b.lo[0] - x, x - b.hi[0]), Math.max(b.lo[2] - z, z - b.hi[2])] : [u, v];
        if (uu < 1e-4 && vv < 1e-4) tops[k * nx + i].push([b.hi[1], b.lo[1], 0]);
        if (Math.hypot(Math.max(uu, 0), Math.max(vv, 0)) < g) bars[k * nx + i].push([b.lo[1], b.hi[1]]);
      } else {
        // (a slope: how high its top is here; its underside is a hand under that)
        const n = b.ax[1][1] > 0 ? b.ax[1] : (b.ax[1].map((q) => -q) as V3);
        if (n[1] < 0.3) { if (x > b.lo[0] - g && x < b.hi[0] + g && z > b.lo[2] - g && z < b.hi[2] + g) bars[k * nx + i].push([b.lo[1], b.hi[1]]); continue; }
        if (x < b.lo[0] - 1e-4 || x > b.hi[0] + 1e-4 || z < b.lo[2] - 1e-4 || z > b.hi[2] + 1e-4) continue;
        const y = b.c[1] + (b.h[1] - n[0] * (x - b.c[0]) - n[2] * (z - b.c[2])) / n[1];
        tops[k * nx + i].push([y, y - 0.1, 1]);
        bars[k * nx + i].push([y - 0.12, y]);
      }
    }
  }
  const stand: number[][] = Array.from({ length: nx * nz }, () => []), got: Set<number>[] = Array.from({ length: nx * nz }, () => new Set());
  for (let q = 0; q < nx * nz; q++) {
    const x = x0 + ((q % nx) + 0.5) * CELL, z = z0 + (Math.floor(q / nx) + 0.5) * CELL, g = h.ground(x, z);
    const c = [...tops[q].map((t) => t[0]), ...(Math.abs(x) > w / 2 + 0.02 || Math.abs(z) > d / 2 + 0.02 ? [g] : [])].sort((a, b) => a - b);
    for (const y of c) if (!stand[q].some((p) => Math.abs(p - y) < 0.02) && !bars[q].some(([a, b]) => b > y + STEP && a < y + TALL)) stand[q].push(y);
  }
  const stack: [number, number][] = [];
  const go = (q: number, y: number) => { if (!got[q].has(y)) { got[q].add(y); stack.push([q, y]); } };
  for (let q = 0; q < nx * nz; q++) { const i = q % nx, k = Math.floor(q / nx); if (i === 0 || k === 0 || i === nx - 1 || k === nz - 1) for (const y of stand[q]) if (y < Math.max(h.ground(x0 + (i + 0.5) * CELL, z0 + (k + 0.5) * CELL) + 0.5, 0.6)) go(q, y); }
  while (stack.length) {
    const [q, y] = stack.pop()!, i = q % nx, k = Math.floor(q / nx);
    for (const [a, c] of [[i - 1, k], [i + 1, k], [i, k - 1], [i, k + 1]]) if (a >= 0 && c >= 0 && a < nx && c < nz) for (const y2 of stand[c * nx + a]) if (y2 - y < STEP && y - y2 < 1.2) go(c * nx + a, y2);
  }
  // rooms: a floor's air parted by its walls, its openings stopped up, whatever stands in it left out
  const I = inside(h), stops = plugs(h), floors: Uint8Array[] = [], rooms: Int16Array[] = [], list: Walk['list'] = [], all = lines(h.bp);
  ss.forEach((s, storey) => {
    const f = new Uint8Array(nx * nz), r = new Int16Array(nx * nz), wall = new Uint8Array(nx * nz);
    for (const b of [...h.solids.filter((q) => q.square && !q.soft), ...stops]) if (b.lo[1] < s.y + 1.3 && b.hi[1] > s.y + 1.2) for (let i = Math.max(0, Math.floor((b.lo[0] - x0) / CELL)); i <= Math.min(nx - 1, (b.hi[0] - x0) / CELL); i++) for (let k = Math.max(0, Math.floor((b.lo[2] - z0) / CELL)); k <= Math.min(nz - 1, (b.hi[2] - z0) / CELL); k++) wall[k * nx + i] = 1;
    for (let q = 0; q < nx * nz; q++) {
      const x = x0 + ((q % nx) + 0.5) * CELL, z = z0 + (Math.floor(q / nx) + 0.5) * CELL;
      if (x < I.x0 || x > I.x1 || z < I.z0 || z > I.z1) { wall[q] = 1; continue; }
      for (const y of stand[q]) if (Math.abs(y - s.y) < 0.06) f[q] = Math.max(f[q], 1);
      for (const y of got[q]) if (Math.abs(y - s.y) < 0.06) f[q] = 2;
    }
    let no = 0;
    for (let q0 = 0; q0 < nx * nz; q0++) {
      if (wall[q0] || r[q0]) continue;
      no++;
      const cells = [q0];
      r[q0] = no;
      for (let n = 0; n < cells.length; n++) { const q = cells[n]; for (const m of [q - 1, q + 1, q - nx, q + nx]) if (m >= 0 && m < nx * nz && !wall[m] && !r[m]) { r[m] = no; cells.push(m); } }
      const area = cells.length * CELL * CELL, walked = cells.filter((q) => f[q] === 2).length * CELL * CELL;
      let sx = 0, sz = 0;
      for (const q of cells) { sx += q % nx; sz += Math.floor(q / nx); }
      const inRoom = (x: number, z: number) => r[Math.floor((z - z0) / CELL) * nx + Math.floor((x - x0) / CELL)] === no;
      const things = h.things.filter((t) => t.own && t.y > s.y - 0.2 && t.y < s.y + s.h - 0.1 && inRoom(t.c[0], t.c[2])).map((t) => t.id);
      const side = (kind: (k: string) => boolean) => all.filter((l) => l.storey === storey).reduce((n, l) => n + l.openings.filter((o) => { const m = (o.a + o.b) / 2; return kind(o.kind) && [-0.25, 0.25].some((e) => (l.along === 'x' ? inRoom(m, l.at + e) : inRoom(l.at + e, m))); }).length, 0);
      list.push({ storey, no, area, walked, at: [x0 + (sx / cells.length + 0.5) * CELL, s.y, z0 + (sz / cells.length + 0.5) * CELL], things, windows: side((k) => k === 'window'), doors: side((k) => k !== 'window') });
    }
    floors.push(f);
    rooms.push(r);
  });
  return { x0, z0, nx, nz, floors, rooms, list };
}
export function roomFaults(h: House, w: Walk): Fault[] {
  const out: Fault[] = [];
  for (const r of w.list) {
    if (r.area < 0.35) continue;
    // (under a boarded-in flight, or the shaft of a well: no floor to stand on, and none meant)
    const cells = w.rooms[r.storey].reduce((n, q, i) => n + (q === r.no && w.floors[r.storey][i] > 0 ? 1 : 0), 0) * CELL * CELL;
    if (r.walked < 0.05 && (cells > 0.1 || r.area > 1.2)) out.push({ kind: 'shut room', what: `floor ${r.storey}: ${r.area.toFixed(1)} m² at ${at3(r.at)} nobody can get into (${r.doors} doors)`, at: r.at, storey: r.storey });
    else if (cells - r.walked > 1) out.push({ kind: 'cut off', what: `floor ${r.storey}: ${(cells - r.walked).toFixed(1)} m² of the room at ${at3(r.at)} cut off by what stands in it`, at: r.at, storey: r.storey });
  }
  return out;
}
const walkedNear = (h: House, w: Walk, p: V3, r: number) => {
  const k = storeyOf(h, p[1]), f = w.floors[k];
  for (let i = Math.floor((p[0] - r - w.x0) / CELL); i <= (p[0] + r - w.x0) / CELL; i++) for (let j = Math.floor((p[2] - r - w.z0) / CELL); j <= (p[2] + r - w.z0) / CELL; j++) if (i >= 0 && j >= 0 && i < w.nx && j < w.nz && f[j * w.nx + i] === 2 && Math.hypot(w.x0 + (i + 0.5) * CELL - p[0], w.z0 + (j + 0.5) * CELL - p[2]) < r) return true;
  return false;
};

// ---------------------------------------------------------------- doors, windows
/** what a door gives onto, both sides of it; a leaf's swing; a window's view */
export function doorsAndWindows(h: House, near: Box[], others: Box[]): Fault[] {
  const out: Fault[] = [], whole = lines(h.bp);
  const solid = [...h.solids.filter((b) => !b.soft), ...near], things = h.things.filter((t) => t.own);
  for (const l of whole) {
    if (l.storey > storeys(h).length - 1) continue;
    for (const o of l.openings) {
      const a = Math.min(o.a, o.b), b = Math.max(o.a, o.b), m = (a + b) / 2, name = `${l.side} ${o.kind} at ${n2(m)}, floor ${l.storey}`;
      const P = (u: number, n: number): V3 => (l.along === 'x' ? [u, l.y, l.at + n] : [l.at + n, l.y, u]);
      const say = (kind: string, what: string) => out.push({ kind, what: `${name}: ${what}`, at: P(m, 0), storey: l.storey });
      if (o.kind === 'window' || o.kind === 'grille') {
        for (const s of l.side === 'inner' ? [-1, 1] : [inSide(l)]) {
          const v = onLine(l, a + 0.06, b - 0.06, l.y + o.bottom + 0.05, l.y + o.top - 0.05, s > 0 ? T / 2 + 0.02 : -T / 2 - 0.14, s > 0 ? T / 2 + 0.14 : -T / 2 - 0.02, 'v');
          for (const q of [...h.solids.filter((e) => !e.soft || !e.square), ...h.drawn.filter((e) => e.square && /planks|concrete/.test(e.what))]) if (depth(v, q) > 0.012 && !isLeafy(q) && !(FACADES[h.plot.type] && (q.lo[1] > l.y + l.h - 0.01 || Math.min(b - q.lo[l.along === 'x' ? 0 : 2], q.hi[l.along === 'x' ? 0 : 2] - a) < 0.12))) { say('window cut', `across it inside, ${q.what} ${n2(q.lo[0])}..${n2(q.hi[0])}, ${n2(q.lo[1])}..${n2(q.hi[1])}, ${n2(q.lo[2])}..${n2(q.hi[2])}`); break; }
          if (o.kind === 'window') for (const t of things) {
            const c = onLine(l, a + 0.04, b - 0.04, l.y + o.bottom + 0.22, l.y + o.top - 0.05, s > 0 ? T / 2 : -T / 2 - 0.35, s > 0 ? T / 2 + 0.35 : -T / 2, 'v');
            if (depth(c, t) < 0.02) continue;
            const [p, q] = l.along === 'x' ? [Math.max(a, t.lo[0]), Math.min(b, t.hi[0])] : [Math.max(a, t.lo[2]), Math.min(b, t.hi[2])];
            if ((q - p) / (b - a) > 0.3 && t.id !== 'old_bed_frame' && !o.boards) say('window blocked', `${t.id} stands across ${Math.round(((q - p) / (b - a)) * 100)}% of it`);
          }
        }
        if (l.side !== 'inner' && !o.join) { const s = -inSide(l), v = onLine(l, a + 0.1, b - 0.1, l.y + o.bottom + 0.1, l.y + o.top - 0.1, s > 0 ? T / 2 + 0.03 : -T / 2 - 0.5, s > 0 ? T / 2 + 0.5 : -T / 2 - 0.03, 'v'); // (where the neighbour stands against it planBuilding leaves the window out, and the wall is whole there)
          const mid = onLine(l, (a + b) / 2 - 0.05, (a + b) / 2 + 0.05, l.y + (o.bottom + o.top) / 2 - 0.05, l.y + (o.bottom + o.top) / 2 + 0.05, -0.02, 0.02, 'm'), whole = h.solids.some((q) => q.square && q.what !== 'glass' && depth(mid, q) > 0.01 && q.hi[1] - q.lo[1] > 1.5);
          if (!whole && others.some((q) => depth(v, q) > 0.02)) say('window blind', 'another building’s wall is before it'); }
        continue;
      }
      if (o.bottom > 0.3) continue;
      for (const s of [-1, 1]) {
        const out1 = l.side !== 'inner' && s === -inSide(l);
        // a body's way through it, clear for a pace
        const way = onLine(l, m - BODY, m + BODY, l.y + STEP, l.y + TALL, s > 0 ? T / 2 - 0.05 : -T / 2 - 0.6, s > 0 ? T / 2 + 0.6 : -T / 2 + 0.05, 'v');
        for (const q of solid) if (depth(way, q) > 0.03) { say('door blocked', `${s === -inSide(l) || l.side === 'inner' ? 'beyond' : 'within'} it ${q.what} ${n2(q.lo[0])}..${n2(q.hi[0])}, ${n2(q.lo[2])}..${n2(q.hi[2])}`); break; }
        // what stands in its way, or in its leaf's
        const deep = o.kind === 'door' ? b - a - 0.1 : 0.7;
        for (const t of things) {
          const front = onLine(l, a + 0.07, b - 0.07, l.y + 0.05, l.y + 2, s > 0 ? T / 2 : -T / 2 - 0.55, s > 0 ? T / 2 + 0.55 : -T / 2, 'v'), sweep = onLine(l, a + 0.07, b - 0.07, l.y + 0.05, l.y + 2, s > 0 ? T / 2 : -T / 2 - deep, s > 0 ? T / 2 + deep : -T / 2, 'v');
          if (depth(front, t) > 0.02) say('thing in doorway', t.id);
          else if (o.kind === 'door' && depth(sweep, t) > 0.05) say('thing in a door’s swing', t.id);
        }
        // a floor beyond it
        const far = P(m, s * (T / 2 + 0.55)), tops = [...h.solids, ...near].filter((q) => (q.square ? within(q, [far[0], q.c[1], far[2]]) : far[0] > q.lo[0] && far[0] < q.hi[0] && far[2] > q.lo[2] && far[2] < q.hi[2]) && q.lo[1] < l.y + 0.25).map((q) => Math.min(q.hi[1], l.y + 0.3));
        const under = Math.max(out1 ? h.ground(far[0], far[2]) : -9, ...tops, -9);
        // (a model's own floors are not among what is measured here)
        if (under < l.y - 0.62 && !h.bp.whole && !(h.plot.type === 'boathouse' && l.side === 'back')) say('door onto a drop', `${under < -8 ? 'nothing' : `${n2(l.y - under)} m down`} beyond it`);
      }
    }
  }
  return out;
}
/** which side of an outside wall's line is indoors: 1 toward + of the other axis */
const inSide = (l: Line) => (l.at < 0 ? 1 : -1);
const isLeafy = (b: Box) => b.what === 'glass';

// ---------------------------------------------------------------- stairs
export function stairs(h: House): Fault[] {
  const out: Fault[] = [], hard = [...h.solids.filter((b) => b.square && !b.soft), ...h.drawn.filter((b) => b.square && b.what !== 'glass' && b.hi[1] - b.lo[1] > 0.03 && !/^(steel|trim)$/.test(b.what))];
  const all = h.bp.stairs ? [h.bp.stairs] : [];
  for (const st of all) {
    const y1 = h.bp.h + T, dz = Math.sign(st.top - st.foot), L = Math.abs(st.top - st.foot), pitch = (Math.atan2(y1, L) * 180) / Math.PI;
    const say = (what: string, x: number, y: number, z: number) => out.push({ kind: 'stairs', what, at: [x, y, z], storey: 0 });
    if (pitch > 42.5) say(`the flight is ${pitch.toFixed(0)}° steep`, (st.x0 + st.x1) / 2, 0, st.foot);
    let low = Infinity, where: V3 = [0, 0, 0];
    for (let k = 0; k <= 24; k++) {
      const u = k / 24, z = st.foot + dz * L * u, y = y1 * u;
      for (const x of [st.x0 + 0.2, (st.x0 + st.x1) / 2, st.x1 - 0.2]) for (const b of [...hard, ...h.solids.filter((q) => !q.square && !q.soft)]) {
        if (b.lo[1] > y + 0.6 && x > b.lo[0] && x < b.hi[0] && z > b.lo[2] && z < b.hi[2]) { const n = b.square ? b.lo[1] : slopeUnder(b, x, z); if (n - y < low && n > y + 0.6) { low = n - y; where = [x, y, z]; } }
      }
    }
    if (low < 1.98) say(`${n2(low)} m of head room on the flight at ${at3(where)}`, ...where);
    const I = inside(h);
    const foot = dz > 0 ? st.foot - I.z0 : I.z1 - st.foot, head = dz > 0 ? I.z1 - st.top : st.top - I.z0;
    const run = (z: number, d: number, y: number) => { let far = 3; for (let q = 0.05; q < 3; q += 0.05) { const p: V3 = [(st.x0 + st.x1) / 2, y + 1, z + d * q]; if (hard.some((b) => within(b, p)) || h.things.some((t) => t.own && t.lo[1] < y + 0.9 && within(t, [p[0], Math.max(t.lo[1] + 0.05, Math.min(t.hi[1] - 0.05, y + 0.5)), p[2]]))) { far = q; break; } } return far; };
    const f = Math.min(foot, run(st.foot, -dz, 0)), t = Math.min(head, run(st.top, dz, y1));
    if (f < 0.75) say(`${n2(f)} m between its foot and what is before it`, (st.x0 + st.x1) / 2, 0, st.foot);
    if (t < 0.75) say(`${n2(t)} m of landing at its head`, (st.x0 + st.x1) / 2, y1, st.top);
    if (st.x1 - st.x0 < 0.8) say(`the flight is ${n2(st.x1 - st.x0)} m wide`, st.x0, 0, st.foot);
  }
  return out;
}
const slopeUnder = (b: Box, x: number, z: number) => { const n = b.ax[1][1] > 0 ? b.ax[1] : (b.ax[1].map((q) => -q) as V3); return n[1] < 0.2 ? Infinity : b.c[1] + (-b.h[1] - n[0] * (x - b.c[0]) - n[2] * (z - b.c[2])) / n[1]; };

// ---------------------------------------------------------------- what stands in it, what is kept in it
const PAIRS = /chair|stool|bench/i, TABLES = /table|desk|counter/i, HUNG = /extinguisher|xray|lamp|light|arm|curtain|viewer|instrument_tray|hospital_pc|Television|folded|blanket|candle/i;
export function furniture(h: House, walls: Box[]): Fault[] {
  const out: Fault[] = [], own = h.things.filter((t) => t.own);
  const say = (kind: string, t: Thing, what: string) => out.push({ kind, what: `${t.id} at ${at3([t.x, 0, t.z])}: ${what}`, at: t.c, storey: storeyOf(h, t.y) });
  const less = (t: Thing, e: number): Box => ({ ...t, h: [t.h[0] - e, t.h[1] - 0.03, t.h[2] - e], c: [t.c[0], t.c[1] + 0.03, t.c[2]] });
  own.forEach((t, i) => {
    const b = less(t, 0.005);
    let worst = 0, w: Box | null = null;
    for (const s of walls) { const dd = depth(b, s); if (dd > worst) [worst, w] = [dd, s]; }
    if (worst > 0.012 && w && t.id !== 'stone_fire_pit' && t.id !== 'body_lockers') say('thing in a wall', t, `${(worst * 100).toFixed(0)} cm into ${w.what}`);
    // what it stands on: a floor, or another thing's top
    if (!HUNG.test(t.id)) {
      const foot = t.lo[1], under = [...h.solids.filter((s) => !s.soft && s.square), ...own.filter((q) => q !== t)].filter((s) => s.hi[1] < foot + 0.12 && s.hi[1] > foot - 3 && within(s, [t.c[0], Math.min(s.hi[1] - 0.001, s.c[1]), t.c[2]])).map((s) => s.hi[1]);
      const best = Math.max(...under, -9);
      if (h.bp.whole || t.id === 'stone_fire_pit') { /* (the model's own floor; a ring of stones let into the ground) */ } else if (best < -8) say('thing in the air', t, 'nothing under it'); else if (foot - best > 0.04) say('thing in the air', t, `${((foot - best) * 100).toFixed(0)} cm over what is under it`);
    }
    own.forEach((q, k) => {
      if (k >= i) return;
      const dd = depth(less(t, 0.01), less(q, 0.01));
      if (dd < 0.03 || (PAIRS.test(t.id) && TABLES.test(q.id)) || (PAIRS.test(q.id) && TABLES.test(t.id)) || HUNG.test(t.id) || HUNG.test(q.id) || (t.id === 'old_tyre' && q.id === 'old_tyre')) return;
      say('thing in a thing', t, `${(dd * 100).toFixed(0)} cm into ${q.id} at ${at3([q.x, 0, q.z])}`);
    });
  });
  return out;
}
export function places(h: House, w: Walk): Fault[] {
  const out: Fault[] = [], hard = h.solids.filter((b) => !b.soft), { w: W, d: D } = h.bp;
  if (h.got && h.got !== h.asked) out.push({ kind: 'place lost', what: `${h.asked} places in the plan, ${h.got} made`, at: [0, 0, 0], storey: 0 });
  for (const q of h.loot) {
    if (Math.abs(q.at[0]) > W / 2 || Math.abs(q.at[2]) > D / 2) continue;
    const say = (what: string) => out.push({ kind: 'place', what: `${q.floor ? 'floor' : 'top'} place at ${at3(q.at)}, ${n2(q.at[1])} up: ${what}`, at: q.at, storey: storeyOf(h, q.at[1]) });
    const p: V3 = [q.at[0], q.at[1] + 0.05, q.at[2]], s = hard.find((b) => within(b, p, 0.02));
    if (s) say(`in ${s.what}`);
    else if (q.floor) { const t = h.things.find((e) => e.own && within(e, p, 0.04) && !HUNG.test(e.id)); if (t) say(`under or in ${t.id}`); }
    if (!h.bp.whole && !walkedNear(h, w, q.at, 1.35)) say('nobody can come near it');
  }
  return out;
}
