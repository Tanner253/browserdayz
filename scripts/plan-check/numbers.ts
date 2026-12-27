// WHAT A REDRAWN PLAN DID TO WHAT PLAYERS HAVE. The server knows a door by its number and its building's name, a place
// for a thing by its number, and a cupboard by where it stands (to a tenth of a metre), so after a plan is redrawn:
//   npx tsx scripts/plan-check/numbers.ts before.json     the first time, before the change: written down
//   npx tsx scripts/plan-check/numbers.ts before.json     after it: doors and places renumbered or gone, cupboards moved
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isSearchable } from '../../src/sim/storage';
import { gather } from './gather';

type Row = [string, number, number, number];
interface Numbers { doors: Row[]; places: Row[]; later: Row[]; boxes: Row[] }
const file = process.argv[2], { b, houses, world } = gather(), r = (v: number) => Math.round(v * 100) / 100;
const nearest = (x: number, z: number) => { let best = Infinity, id = 'nowhere'; for (const h of houses) { const d = Math.hypot(h.plot.x - x, h.plot.z - z) - Math.max(h.bp.w, h.bp.d) / 2; if (d < best) { best = d; id = `${h.plot.id} ${h.plot.type}`; } } return best < 6 ? id : 'the open'; };
const at = (q: { x: number; y: number; z: number; usage?: unknown }): Row => [String(q.usage ?? ''), r(q.x), r(q.y), r(q.z)];
const now: Numbers = {
  doors: b.doorSpecs.map((d) => [d.id, r(d.m.elements[12]), r(d.m.elements[13]), r(d.m.elements[14])]),
  places: b.lootPoints.map(at), later: b.laterLoot.map(at),
  boxes: world.props.filter((q) => isSearchable(q.kind.split(/[#@]/)[0])).map((q) => [q.kind, r(q.x), r(q.y), r(q.z)]),
};
if (!file || !existsSync(file)) {
  if (file) writeFileSync(file, JSON.stringify(now));
  console.log(`${now.doors.length} doors, ${now.places.length} + ${now.later.length} places, ${now.boxes.length} things that are searched${file ? `: written to ${file}` : ''}`);
  process.exit(0);
}
const was = JSON.parse(readFileSync(file, 'utf8')) as Numbers, far = (a: Row, c: Row) => Math.hypot(a[1] - c[1], a[2] - c[2], a[3] - c[3]);
const tell = (what: string, rows: string[]) => { const n = new Map<string, number>(); for (const q of rows) n.set(q, (n.get(q) ?? 0) + 1); console.log(`${what}: ${rows.length}`); for (const [q, k] of [...n].sort((a, c) => c[1] - a[1]).slice(0, 40)) console.log(`   ${k} x ${q}`); };
const type = (q: Row) => nearest(q[1], q[3]).split(' ').pop()!;
let bad = false;
const names = (n: Numbers) => n.doors.map((d) => d[0]);
console.log(`doors ${was.doors.length} -> ${now.doors.length}`);
if (was.doors.some((d, i) => d[0] !== names(now)[i])) { bad = true; tell('   DOORS RENUMBERED', was.doors.filter((d, i) => d[0] !== names(now)[i]).map(type)); }
tell('   doors moved (same number)', now.doors.filter((d, i) => was.doors[i] && far(d, was.doors[i]) > 0.05).map(type));
tell('   new doors, after all others', now.doors.slice(was.doors.length).map(type));
for (const k of ['places', 'later'] as const) {
  console.log(`${k} ${was[k].length} -> ${now[k].length}`);
  if (was[k].length !== now[k].length) bad = true;
  // (a place in its own building still is the same place, moved; one that is another building's now was renumbered)
  const off = now[k].map((q, i): [Row, Row] => [q, was[k][i]]).filter(([q, o]) => o && far(q, o) > 0.05), lost = off.filter(([q, o]) => nearest(q[1], q[3]) !== nearest(o[1], o[3]) && far(q, o) > 4);
  if (lost.length) { bad = true; tell('   PLACES RENUMBERED', lost.map(([, o]) => type(o))); }
  tell('   places moved in their own building', off.filter((q) => !lost.includes(q)).map(([, o]) => type(o)));
}
const key = (q: Row) => `${q[0]} ${Math.round(q[1] * 10)} ${Math.round(q[3] * 10)}`, has = new Set(now.boxes.map(key)), had = new Set(was.boxes.map(key));
tell('searched things no longer where they stood', was.boxes.filter((q) => !has.has(key(q))).map((q) => `${q[0]} of a ${type(q)}`));
tell('searched things where none stood', now.boxes.filter((q) => !had.has(key(q))).map((q) => `${q[0]} of a ${type(q)}`));
process.exit(bad ? 1 : 0);
