// EVERY BUILDING ON THE MAP LOOKED OVER FOR WHAT IS WRONG WITH ITS PLAN (2026-12-27, the owner: "some of the floor plans
// and buildings are missing walls or have gaps or weird design"). No browser, no graphics card: the map is laid as the
// server lays it, and the boxes each building is made of are measured. It ends in failure if anything is found.
//
//   npx tsx scripts/plan-check.ts                      every kind: what is wrong, and with how many of that kind
//   npx tsx scripts/plan-check.ts house_two izba       those kinds only
//   npx tsx scripts/plan-check.ts --rooms house_two    ... and each room: how big, how many doors and windows, what is in it
//   npx tsx scripts/plan-check.ts --sheet out.jpg      ... and each kind's plan drawn from above, its faults ringed in red
//   npx tsx scripts/plan-check.ts --plans            the plans alone, without the finished shapes' faces (the slower half)
//   npx tsx scripts/plan-check.ts --prove              the checker itself: a sound house, and the same one broken twelve ways
//
// What it looks for (scripts/plan-check/checks.ts): walls missing or not meeting; slits at ceilings, floors and corners
// (the air round a house is let in with every opening stopped up); openings that overlap or run off a wall; doors onto a
// wall, a drop or a thing; rooms nobody can walk to; stairs with no head room or landing; windows cut or stood across;
// things in walls, in doorways, in each other or in the air; places for things nobody can reach. And of the finished
// shapes (faces.ts): faces within a centimetre of one plane, that flicker; faces seen from behind, that are seen
// through; shapes inside out. Faults are said once for each kind of building, with how many on the map have them.

import { doorsAndWindows, furniture, leaks, openings, places, roomFaults, stairs, walk, type Fault, type Walk } from './plan-check/checks';
import { faces, turned } from './plan-check/faces';
import { aabb, box, gather, lines, onLine, thing, type Box, type House, type V3 } from './plan-check/gather';

const args = process.argv.slice(2), flag = (n: string) => args.includes(n), after = (n: string) => (flag(n) ? args[args.indexOf(n) + 1] : undefined);
const sheet = after('--sheet'), only = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--sheet');
const { houses, decks } = gather();

/** a neighbour's box in this building's measure */
const moved = (b: Box, from: House, to: House): Box => {
  const turn = from.plot.rot - to.plot.rot, c = Math.cos(turn), s = Math.sin(turn), C = Math.cos(to.plot.rot), S = Math.sin(to.plot.rot);
  const dx = from.plot.x - to.plot.x, dz = from.plot.z - to.plot.z, ox = dx * C - dz * S, oz = dx * S + dz * C, dy = from.plot.floorY - to.plot.floorY;
  const v = (p: V3): V3 => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c].map((q) => (Math.abs(q) < 1e-6 ? 0 : q)) as V3, m = v(b.c);
  return box([m[0] + ox, m[1] + dy, m[2] + oz], b.ax.map(v) as [V3, V3, V3], b.h, `${from.plot.type}'s ${b.what}`, b.soft);
};
const near = (h: House, of: 'solids' | 'drawn', reach: number): Box[] => houses.filter((o) => o !== h && Math.hypot(o.plot.x - h.plot.x, o.plot.z - h.plot.z) < (Math.hypot(o.bp.w, o.bp.d) + Math.hypot(h.bp.w, h.bp.d)) / 2 + reach).flatMap((o) => o[of].map((b) => ({ ...moved(b, o, h), square: moved(b, o, h).square && b.square })))
  .filter((b) => b.lo[0] < h.bp.w / 2 + reach && b.hi[0] > -h.bp.w / 2 - reach && b.lo[2] < h.bp.d / 2 + reach && b.hi[2] > -h.bp.d / 2 - reach);

/** the decks near a building, in its measure */
const decksBy = (h: House): Box[] => decks.filter((q) => Math.hypot(q.x - h.plot.x, q.z - h.plot.z) < 60).map((q) => {
  const C = Math.cos(h.plot.rot), S = Math.sin(h.plot.rot), dx = q.x - h.plot.x, dz = q.z - h.plot.z, t = q.rot - h.plot.rot, c = Math.cos(t), s = Math.sin(t);
  return box([dx * C - dz * S, q.y - h.plot.floorY, dx * S + dz * C], [[c, 0, -s], [0, 1, 0], [s, 0, c]].map((v) => v.map((e) => (Math.abs(e) < 1e-6 ? 0 : e))) as [V3, V3, V3], q.h, 'a deck');
});
/** the ground a building covers, in another's measure: x from, x to, z from, z to */
const cover = (o: House, h: House): [number, number, number, number] => { const q = moved(aabb([-o.bp.w / 2, 0, -o.bp.d / 2], [o.bp.w / 2, 1, o.bp.d / 2], ''), o, h); return [q.lo[0], q.hi[0], q.lo[2], q.hi[2]]; };
/** the parts of one building of several: those that stand wall to wall with one that is `joined` */
const parts = (h: House): House[] => {
  const got = [h];
  for (const a of got) for (const b of houses) {
    if (got.includes(b) || !(a.bp.joined?.length || b.bp.joined?.length) || Math.hypot(a.plot.x - b.plot.x, a.plot.z - b.plot.z) > 60) continue;
    const [x0, x1, z0, z1] = cover(b, a);
    if (x0 < a.bp.w / 2 + 0.05 && x1 > -a.bp.w / 2 - 0.05 && z0 < a.bp.d / 2 + 0.05 && z1 > -a.bp.d / 2 - 0.05) got.push(b);
  }
  return got.slice(1);
};
const kept = new Map<string, unknown>(), once = <V>(key: string | null, make: () => V): V => { if (key === null) return make(); if (!kept.has(key)) kept.set(key, make()); return kept.get(key) as V; };
function look(h: House, fresh = false): { faults: Fault[]; walk: Walk } {
  const by = [...near(h, 'solids', 2.2), ...decksBy(h)], hard = by.filter((b) => !b.soft), mine = parts(h);
  const others = mine.flatMap((o) => o.solids.map((b) => moved(b, o, h))), shut = others.filter((b) => b.square && !b.soft), seen = mine.flatMap((o) => o.drawn.filter((b) => b.square && b.what !== 'glass').map((b) => moved(b, o, h))).filter((b) => b.square);
  const all = [h, ...mine].map((o) => cover(o, h)), round = [Math.min(...all.map((q) => q[0])), Math.max(...all.map((q) => q[1])), Math.min(...all.map((q) => q[2])), Math.max(...all.map((q) => q[3]))] as [number, number, number, number];
  // (one of forty sheds alike is looked at once, but for where it stands)
  const same = fresh ? null : `${h.plot.type}|${JSON.stringify(h.bp)}|${h.things.filter((t) => t.own).length}`, alone = same !== null && !mine.length, level = [-1, 0, 1].every((i) => [-1, 0, 1].every((k) => Math.abs(h.ground((i * h.bp.w) / 2 + i, (k * h.bp.d) / 2 + k) + 0.1) < 0.3));
  const w = once(same && !by.length && level ? `walk|${same}` : null, () => walk(h, [...by, ...others], round));
  // (where another part of the building stands against it, that part's wall is this one's: its openings are its own ways through)
  const joins = mine.flatMap((o) => partPlugs(o, h));
  const faults = [...openings(h), ...once(alone ? `seen|${same}` : null, () => leaks(h, 'drawn', [...seen, ...joins])), ...once(alone ? `body|${same}` : null, () => leaks(h, 'solids', [...shut, ...joins])), ...(h.bp.whole ? [] : roomFaults(h, w)), ...doorsAndWindows(h, hard, hard), ...stairs(h), ...furniture(h, [...h.solids.filter((b) => !b.soft), ...hard]), ...places(h, w), ...(flag('--plans') ? [] : faces(h, w))];
  return { faults, walk: w };
}
/** a neighbour's openings stopped up, in this one's measure */
function partPlugs(o: House, h: House): Box[] {
  return lines(o.bp).flatMap((l) => l.openings.map((p) => moved(onLine(l, Math.min(p.a, p.b), Math.max(p.a, p.b), l.y + p.bottom, l.y + p.top, -0.1, 0.1, 'plug'), o, h)));
}

if (flag('--prove')) {
  const good = houses.find((h) => h.plot.type === (only[0] ?? 'house_two'))!, base = look(good, true).faults;
  console.log(`${good.plot.id}, a ${good.plot.type}, as it is: ${base.length} faults`);
  for (const f of base) console.log(`   ${f.kind}: ${f.what}`);
  const { w, d, h: H } = good.bp, was = { solids: good.solids, drawn: good.drawn, things: good.things, bp: good.bp, shapes: good.shapes, ground: good.ground };
  const tries: [string, string, () => void][] = [
    ['its left wall taken away', 'hole seen', () => { const off = (b: Box) => !(b.square && b.lo[0] < -w / 2 + 0.01 && b.hi[0] < -w / 2 + 0.25 && b.hi[1] - b.lo[1] > 0.3); good.solids = was.solids.filter(off); good.drawn = was.drawn.filter((b) => !(b.square && b.lo[0] < -w / 2 + 0.15 && b.hi[0] < -w / 2 + 0.25 && b.lo[1] > -0.05)); }],
    ['a slit of one centimetre under its back wall', 'hole seen', () => { good.drawn = was.drawn.map((b) => (b.hi[2] < -d / 2 + 0.25 && b.lo[1] < 0.02 && b.hi[1] > 0.05 && b.square ? aabb([b.lo[0], 0.03, b.lo[2]], b.hi, b.what) : b)); }],
    ['a window run off the end of its wall', 'opening', () => { good.bp = { ...was.bp, walls: was.bp.walls.map((q) => (q.side === 'front' ? { ...q, openings: [...q.openings, { a: w / 2 - 0.5, b: w / 2 + 0.4, bottom: 0.9, top: 2, kind: 'window' as const }] } : q)) }; }],
    ['a cabinet stood in the front door', 'thing in doorway', () => { const o = good.bp.walls[0].openings.find((q) => q.kind === 'door')!; good.things = [...was.things, thing('painted_wooden_cabinet', (o.a + o.b) / 2, 0, d / 2 - 0.55, 0, 1, true)!]; }],
    ['a wall built across the room before the inner door', 'shut room', () => { const l = lines(good.bp).find((q) => q.side === 'inner')!; good.solids = [...was.solids, onLine(l, -9, 9, 0, H, 0.1, 0.2, 'a wall')]; }],
    ['a beam over the stairs', 'stairs', () => { const s = good.bp.stairs; if (s) good.solids = [...was.solids, aabb([s.x0, H - 0.3, Math.min(s.foot, s.top)], [s.x1, H + 0.2, Math.max(s.foot, s.top)], 'a beam')]; }],
    ['a table let into the wall', 'thing in a wall', () => { good.things = [...was.things, thing('WoodenTable_01', w / 2 - 0.4, 0, 0, 0, 1, true)!]; }],
    ['a crate hung in the air', 'thing in the air', () => { good.things = [...was.things, thing('wooden_crate_01', 0.6, 0.5, 1.6, 0, 1, true)!]; }],
    ['the ground gone from under the front door', 'door onto a drop', () => { good.ground = (() => { const g = good.ground; return (x: number, z: number) => g(x, z) - 1.5; })(); good.solids = was.solids.filter((b) => !(b.square && b.lo[2] > d / 2 - 0.05)); }],
    ['a second skin five millimetres off its front wall', 'flicker', () => { const f = was.shapes.find((q) => { q.geo.computeBoundingBox(); const b = q.geo.boundingBox!; return Math.abs(b.max.z - d / 2) < 0.002 && b.max.y - b.min.y > 1.5; })!; good.shapes = [...was.shapes, { key: 'planks', geo: f.geo.clone().translate(0.1, 0, 0.005) }]; }],
    ['one of its walls turned inside out', 'inside out', () => { const f = was.shapes.findIndex((q) => { q.geo.computeBoundingBox(); const b = q.geo.boundingBox!; return b.max.x - b.min.x > 0.8 && b.max.y - b.min.y > 2; }); good.shapes = was.shapes.map((q, i) => (i === f ? { ...q, geo: turned(q.geo) } : q)); }],
    ['and that wall looked at', 'seen from behind', () => { const f = was.shapes.findIndex((q) => { q.geo.computeBoundingBox(); const b = q.geo.boundingBox!; return b.max.x - b.min.x > 0.8 && b.max.y - b.min.y > 2; }); good.shapes = was.shapes.map((q, i) => (i === f ? { ...q, geo: turned(q.geo) } : q)); }],
  ];
  let missed = 0;
  for (const [what, kind, brk] of tries) {
    Object.assign(good, was);
    brk();
    const more = look(good, true).faults.filter((f) => !base.some((q) => q.what === f.what)), hit = more.find((f) => f.kind === kind);
    if (!hit) missed++;
    console.log(`${hit ? 'found ' : 'MISSED'}  ${what}: ${hit ? `${hit.kind}, ${hit.what}` : more.map((f) => f.kind).join(', ') || 'nothing said'}`);
  }
  process.exit(missed ? 1 : 0);
}

const kinds = new Map<string, { h: House; w: Walk; faults: Fault[]; n: number; said: Map<string, { n: number; f: Fault; id: string }> }>();
let total = 0;
for (const h of houses) {
  if (h.plot.type === 'tower' || (only.length && !only.includes(h.plot.type))) continue;
  const { faults, walk: w } = look(h), k = kinds.get(h.plot.type) ?? kinds.set(h.plot.type, { h, w, faults, n: 0, said: new Map() }).get(h.plot.type)!;
  k.n++;
  total += faults.length;
  for (const f of faults) { const key = /cut off|shut room/.test(f.kind) ? `${f.kind}: floor ${f.storey}, about ${f.at[0].toFixed(0)}, ${f.at[2].toFixed(0)}` : `${f.kind}: ${f.what}`, s = k.said.get(key); if (s) s.n++; else k.said.set(key, { n: 1, f, id: h.plot.id }); }
}
const sums = new Map<string, number>();
for (const [type, k] of [...kinds].sort((a, b) => b[1].said.size - a[1].said.size)) {
  console.log(`${type} (${k.n} on the map): ${k.said.size ? `${k.said.size} faults` : 'sound'}`);
  for (const s of k.said.values()) {
    const what = `${s.f.kind}: ${s.f.what}`;
    sums.set(s.f.kind, (sums.get(s.f.kind) ?? 0) + 1); console.log(`   ${what}${k.n > 1 ? `  [${s.n} of ${k.n}, ${s.id}]` : ''}`); }
  if (flag('--rooms')) for (const r of k.w.list) if (r.area > 0.35) console.log(`   room ${r.no}, floor ${r.storey}, ${r.area.toFixed(1)} m² at ${r.at[0].toFixed(1)}, ${r.at[2].toFixed(1)}: ${r.doors} doors, ${r.windows} windows; ${r.things.join(', ') || 'EMPTY'}`);
}
console.log(`\n${[...sums].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing wrong'}: ${[...sums.values()].reduce((a, b) => a + b, 0)} faults of ${kinds.size} kinds, ${total} in the ${[...kinds.values()].reduce((a, k) => a + k.n, 0)} buildings on the map`);
if (sheet) {
  const { draw, sheets } = await import('./plan-check/sheet');
  const made = await sheets([...kinds].sort((a, b) => a[1].h.bp.w * a[1].h.bp.d - b[1].h.bp.w * b[1].h.bp.d).map(([type, k]) => draw(k.h, k.w, k.faults, `${type}, ${k.n} on the map, ${k.said.size} faults`)), sheet);
  console.log(made.join('\n'));
}
process.exit(total ? 1 : 0);
