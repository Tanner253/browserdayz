/**
 * PRIOZERNY as it is laid out (src/sim/priozerny*.ts), by its numbers alone: no page, no server. What the owner found
 * walking it on 2026-12-28, looked for over the whole town, so that the next thing moved in it does not bring one back.
 *
 * Run: npx tsx test/priozerny.test.ts
 */
import assert from 'node:assert/strict';
import { RNG } from '../src/core/noise';
import { CITY, RETAIN } from '../src/sim/priozerny';
import { PRIOZERNY, STEPS, type P2 } from '../src/sim/priozerny-ground';
import { FENCES, cityThings } from '../src/sim/priozerny-things';
import { isCity } from '../src/sim/priozerny-sizes';
import { blueprint } from '../src/world/blueprints';
import { BUILDING_FOOTPRINT } from '../src/world/worldgen';

let n = 0;
const ok = (what: string, f: () => void) => { f(); n++; console.log(`  ok  ${what}`); };
/** how far a spot is from a line's stretch */
const seg = (p: P2, a: P2, b: P2) => { const ex = b[0] - a[0], ez = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(p[0] - a[0] - ex * u, p[1] - a[1] - ez * u); };
/** the building a spot is in, `by` a little more than its walls */
const inside = ([x, z]: P2, by = 0) => CITY.find((b) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z, [w, d] = BUILDING_FOOTPRINT[b.type]; return Math.abs(dx * c - dz * s) < w / 2 + by && Math.abs(dx * s + dz * c) < d / 2 + by; });
const things = cityThings().map((t) => ({ ...t, x: t.x + PRIOZERNY.x, z: t.z + PRIOZERNY.z }));

ok('every flight of steps out of doors has two metres open before its foot and beyond its head', () => {
  const bad: string[] = [];
  for (const f of STEPS) {
    const L = Math.hypot(f.head[0] - f.foot[0], f.head[1] - f.foot[1]), ux = (f.head[0] - f.foot[0]) / L, uz = (f.head[1] - f.foot[1]) / L;
    for (const [end, at, way] of [['foot', f.foot, -1], ['head', f.head, 1]] as const) for (let d = 0.2; d <= 2; d += 0.2) for (const o of [-0.45, 0, 0.45]) {
      const p: P2 = [at[0] + ux * d * way - uz * o * f.w, at[1] + uz * d * way + ux * o * f.w], b = inside(p), t = things.find((q) => Math.hypot(q.x - p[0], q.z - p[1]) < 0.6);
      const wall = RETAIN.some((r) => r.line.slice(1).some((e, k) => seg(p, r.line[k], e) < 0.3));
      if (b || t || wall) bad.push(`the ${end} at ${at[0]},${at[1]}: ${b?.type ?? t?.kind ?? 'a terrace wall'} ${d.toFixed(1)} m on`);
    }
  }
  assert.equal(bad.length, 0, bad.slice(0, 4).join('; '));
});

ok('what stands on a floor a building carries out past its walls stands on that floor, not in it', () => {
  const bad: string[] = [];
  CITY.forEach((b, n) => {
    if (!isCity(b.type)) return;
    const bp = blueprint(b.type, new RNG(n)), c = Math.cos(b.rot), s = Math.sin(b.rot), floors = (bp.fittings ?? []).filter((f) => f.level === 0).flatMap((f) => f.list).filter((q) => !q.soft && q.y1 > -1 && q.y1 < 0.1 && q.x1 - q.x0 > 1.2 && q.z1 - q.z0 > 1.2);
    for (const t of things) {
      const dx = t.x - b.x, dz = t.z - b.z, x = dx * c - dz * s, z = dx * s + dz * c;
      const on = floors.filter((q) => q.x0 < x && q.x1 > x && q.z0 < z && q.z1 > z).sort((p, q) => q.y1 - p.y1)[0];
      if (on && Math.abs((t.y ?? -99) - b.floor - on.y1) > 0.03) bad.push(`${t.kind} by the ${b.type} at ${t.x.toFixed(1)},${t.z.toFixed(1)}`);
    }
  });
  assert.equal(bad.length, 0, bad.join('; '));
});

/** a building's four corners, and how near two such come (0: into one another) */
const cornersOf = (b: (typeof CITY)[number]): P2[] => { const [w, d] = BUILDING_FOOTPRINT[b.type], c = Math.cos(b.rot), s = Math.sin(b.rot); return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as P2[]).map(([i, j]) => [b.x + (i * w * c + j * d * s) / 2, b.z + (j * d * c - i * w * s) / 2]); };
const cross = (a: P2, b: P2, c: P2, d: P2) => { const o = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
const apart = (a: P2, b: P2, c: P2, d: P2) => (cross(a, b, c, d) ? 0 : Math.min(seg(a, c, d), seg(b, c, d), seg(c, a, b), seg(d, a, b)));

ok('no two buildings stand nearer than a metre and a half, but those built as one', () => {
  const bad: string[] = [], one = [['culture_front', 'culture_hall'], ['tower_core', 'tower_fallen'], ['school', 'school_gym']];
  CITY.forEach((a, i) => CITY.slice(i + 1).forEach((b) => {
    if (Math.hypot(a.x - b.x, a.z - b.z) > 50 || one.some((q) => q[0] === a.type && q[1] === b.type)) return;
    const A = cornersOf(a), B = cornersOf(b), d = Math.min(...A.flatMap((p, k) => B.map((q, j) => apart(p, A[(k + 1) % 4], q, B[(j + 1) % 4]))));
    if (d < 1.5) bad.push(`${a.type} ${a.x},${a.z} and ${b.type} ${b.x},${b.z}: ${d.toFixed(2)} m`);
  }));
  assert.equal(bad.length, 0, bad.join('; '));
});

ok('no fence goes through another nor stands in a building', () => {
  const bad: string[] = [], all = FENCES.flatMap((f, n) => f.line.slice(1).map((b, k) => ({ n, k, a: f.line[k], b }))), say = (p: P2) => p.map((v) => v.toFixed(1)).join(',');
  all.forEach((p, i) => {
    for (const q of all.slice(i + 1)) if (cross(p.a, p.b, q.a, q.b)) bad.push(`${say(p.a)} to ${say(p.b)} through ${say(q.a)} to ${say(q.b)}`);
    for (const b of CITY) { const B = cornersOf(b); if (Math.hypot(b.x - p.a[0], b.z - p.a[1]) < 60 && Math.min(...B.map((c, k) => apart(p.a, p.b, c, B[(k + 1) % 4]))) < 0.4) bad.push(`${say(p.a)} to ${say(p.b)} in the ${b.type}`); }
  });
  assert.equal(bad.length, 0, bad.join('; '));
});

console.log(`priozerny: ${n} passed`);
