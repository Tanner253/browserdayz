// What was kept in a house redrawn since (server/replan.ts), against the live release's own houses: test/old-plans.json has
// the 428 places for things that moved on 2026-12-27, the ten searched things, and spots somebody could have stood at in
// each of the nine kinds, taken from its plans (main, a10fbe27). No server is started and nothing is asked of any.
//   npx tsx test/replan.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { walk } from '../scripts/plan-check/checks';
import { gather, type House } from '../scripts/plan-check/gather';
import { readWalls, roundHit } from '../server/walls';
import { buildWorldData } from '../server/world';
import { Economy, type WorldLoot } from '../src/sim/economy';
import { makeItem } from '../src/sim/items';
import { heirs } from '../src/sim/storage';

const ok = (what: string, fn: () => void) => { fn(); console.log(`  ok  ${what}`); };
const old = JSON.parse(fs.readFileSync('test/old-plans.json', 'utf8')) as { points: [number, number, number, number][]; searched: [string, string, number, number, number][]; bodies: Record<string, [number, number, number][]> };
const world = buildWorldData(process.cwd()), since = world.kept.since({});

ok('a save with no prints is known to be from before the nine houses were redrawn, and one written now of none', () => {
  for (const kind of Object.keys(old.bodies)) assert.ok(since.redrawn.has(kind), `${kind} is not known to have been redrawn`);
  const now = world.kept.since(world.kept.written());
  assert.equal(now.redrawn.size, 0);
  for (const at of Object.values(old.bodies).flat()) assert.equal(now.body(...at), null);
});

ok('what lay at a place for things is at the place now, every one of the 428, and no other is touched', () => {
  const economy = new Economy(world.lootPoints, { spawn() {}, despawn() {} } as never);
  const lay = (point: number, x: number, y: number, z: number): WorldLoot => { const item = makeItem('nails', 1); return { uid: item.uid, item, x, y, z, rot: 0, point, spawnedAt: 0 }; };
  const moved = old.points.map(([i, x, y, z]) => lay(i, x + 0.07, y, z - 0.07)), was = new Set(old.points.map((p) => p[0]));
  const still = world.lootPoints.flatMap((p, i) => (was.has(i) || i % 9 ? [] : [lay(i, p.x + 0.07, p.y, p.z - 0.07)]));
  economy.restore([...moved, ...still]);
  for (const l of moved) {
    const p = world.lootPoints[l.point];
    // (a place that moved by less than a thing is laid off its place is left: it lies there as it would have been laid)
    assert.ok(Math.hypot(l.x - p.x, l.z - p.z) < 0.12 && Math.abs(l.y - p.y) < 0.011, `place ${l.point} (${p.building}) has its thing ${Math.hypot(l.x - p.x, l.z - p.z).toFixed(2)} m off`);
  }
  for (const l of still) assert.equal(l.x, world.lootPoints[l.point].x + 0.07);
});

// (ten moved in October; since then five of them stood in rooms furnished afresh, or in the Kamenka that was built again, 2026-12-28:
// what stands there now is another thing, and is given nothing)
const REMADE = new Set(['crate_69_275', 'furn_-104_-9_263', 'crate_6374_4413', 'furn_-11597_87_2949', 'furn_-12791_190_-1038']);
old.searched = old.searched.filter(([id]) => !REMADE.has(id));
ok('the searched things that moved keep what was in them, and nothing else is given to anybody', () => {
  // (the save knew every id there is now but the new ones': those of its kind nearest to where each stood)
  const now = world.crates.map((c) => c.cid), moved = old.searched.map((s) => s[0]);
  const fresh = new Set(old.searched.map(([, kind, x, , z]) => world.crates.filter((c) => c.kind === kind.split('@')[0]).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0].cid));
  const to = heirs([...now.filter((id) => !fresh.has(id)), ...moved], now);
  assert.deepEqual([...to.keys()].sort(), [...moved].sort());
  assert.equal(new Set(to.values()).size, moved.length);
  for (const [id, , x, , z] of old.searched) {
    const c = world.crates.find((q) => q.cid === to.get(id))!;
    assert.ok(Math.hypot(c.x - x, c.z - z) < 1.3, `${id} went to one ${Math.hypot(c.x - x, c.z - z).toFixed(1)} m off`);
  }
  assert.equal(heirs(now, now).size, 0);
});

// (each new spot is looked at by the plans' own checker, which walks a body in from outside: scripts/plan-check)
const { houses } = gather(), walked = new Map<House, ReturnType<typeof walk>>();
const inside = (h: House, x: number, y: number, z: number) => {
  const c = Math.cos(h.plot.rot), s = Math.sin(h.plot.rot), dx = x - h.plot.x, dz = z - h.plot.z;
  return { x: dx * c - dz * s, y: y - h.plot.floorY, z: dx * s + dz * c };
};
const houseOf = (kind: string, x: number, y: number, z: number) => houses.find((h) => { const p = inside(h, x, y, z); return h.plot.type === kind && Math.abs(p.x) < h.bp.w / 2 && Math.abs(p.z) < h.bp.d / 2 && p.y > -0.5 && p.y < h.H; });

let stayed = 0, went = 0, far = 0;
ok('nobody is in a wall: each is where they were, or on a floor of the same house that is walked to from its door', () => {
  for (const [kind, list] of Object.entries(old.bodies)) for (const at of list) {
    const to = since.body(...at);
    if (!to) { stayed++; continue; }
    went++;
    far = Math.max(far, Math.hypot(to[0] - at[0], to[2] - at[2]));
    const h = houseOf(kind, ...at)!, p = inside(h, ...to);
    assert.equal(houseOf(kind, ...to), h, `${kind}: set down in another house, or out of doors`);
    assert.ok(Math.abs(to[1] - at[1]) < 0.3, `${kind}: from ${at[1].toFixed(1)} to ${to[1].toFixed(1)}, another floor`);
    const w = walked.get(h) ?? walked.set(h, walk(h)).get(h)!, storey = w.floors.findIndex((_, k) => Math.abs(p.y - (k ? h.bp.h + 0.2 : 0)) < 0.1);
    const cell = Math.floor((p.z - w.z0) / 0.1) * w.nx + Math.floor((p.x - w.x0) / 0.1);
    assert.equal(w.floors[storey]?.[cell], 2, `${kind}: ${p.x.toFixed(2)}, ${p.z.toFixed(2)} on floor ${storey} is not walked to`);
    assert.equal(since.body(...to), null, `${kind}: where they were set down is not clear either`);
  }
});

ok('what was dropped there is kept: left where it lies well, or laid on the floor of the same house', () => {
  for (const [kind, list] of Object.entries(old.bodies)) for (const [x, y, z] of list) {
    const to = since.thing(x, y, z);
    if (to) assert.equal(houseOf(kind, ...to), houseOf(kind, x, y, z), `${kind}: laid out of its house`);
  }
});
// ---- rock come up on open ground since (the desert's heaps, src/world/worldgen/rock-heaps.ts). Judged by the rocks' own
// triangles as the game lays them, out of the server's baked walls, and asked as if every boulder of the desert were new
assert.equal(await readWalls(gunzipSync(fs.readFileSync('server/solids.bin.gz')), null), '');
const inRock = (x: number, z: number, r = 0) => {
  const y = world.groundAt(x, z);
  return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => roundHit([x + dx, y + 4, z + dz], [x + dx, y + 0.3, z + dz]) !== null);
};
const allNew = world.kept.since({ plans: world.kept.written().plans, rocks: 0 });
const steep = (x: number, z: number) => Math.hypot(world.groundAt(x + 1, z) - world.groundAt(x - 1, z), world.groundAt(x, z + 1) - world.groundAt(x, z - 1)) / 2;
// (one taken off the map is kept a hundredth of its size, for the numbers of the rest: nothing lies under it)
// (those with nothing else solid close round them: a cliff's foot is not a boulder's)
const boulders = world.rocks.filter((r) => r.kind.startsWith('namaqualand') && (r.scale ?? 1) > 0.1 && steep(r.x, r.z) < 0.7 && Array.from({ length: 24 }, (_, k) => k * 0.262).every((a) => [1.9, 2.5, 3.2].every((d) => !inRock(r.x + Math.cos(a) * d * r.scale, r.z + Math.sin(a) * d * r.scale)))).slice(0, 200);
ok('whoever stood where a boulder is now is set down beside it; whoever was clear of it stays where they were', () => {
  let inside = 0, missed = 0, clear = 0, needless = 0, furthest = 0, still = 0;
  for (const r of boulders) for (let k = 0; k < 24; k++) {
    const a = k * 2.4, d = Math.sqrt(k / 24) * 3.2 * r.scale, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d, y = world.groundAt(x, z), to = allNew.body(x, y, z);
    if (inRock(x, z)) { inside++; if (!to) missed++; } else if (!inRock(x, z, 0.3)) { clear++; if (to) needless++; }
    if (!to) continue;
    const off = Math.hypot(to[0] - x, to[2] - z);
    furthest = Math.max(furthest, off);
    if (inRock(to[0], to[2], 0.25)) still++;
    assert.equal(to[1], world.groundAt(to[0], to[2]));
    assert.equal(allNew.body(...to), null, 'where they were set down is not clear either');
  }
  console.log(`      ${boulders.length} boulders: ${inside} places in one, ${missed} missed; ${clear} clear of all, ${needless} moved all the same; the furthest set ${furthest.toFixed(1)} m off, ${still} into another`);
  // (the needless are a hand's breadth from one: a step to the side)
  assert.ok(inside > 300 && missed <= inside * 0.02 && needless <= clear * 0.08 && still === 0 && furthest < 12);
});
ok('a stash, a body or a bag in one is laid beside it, to be got at; none is dropped, and with no rock new nothing moves', () => {
  const none = world.kept.since(world.kept.written());
  assert.equal(none.risen, 0);
  for (const r of boulders) {
    const y = world.groundAt(r.x, r.z), to = allNew.thing(r.x, y, r.z);
    assert.ok(to && !inRock(to[0], to[2], 0.25), `what lay under the boulder at ${r.x.toFixed(0)}, ${r.z.toFixed(0)} is under it still`);
    assert.equal(none.thing(r.x, y, r.z), null);
    assert.equal(none.body(r.x, y, r.z), null);
  }
});
// (a save from before rocks were counted is the live release's, whose 1222 are the first of those there are)
ok('of a save with no count, only what was added after the live release\'s rocks is new', () => assert.equal(since.risen, world.rocks.length - 1222));
console.log(`replan: of ${stayed + went} who could stand there before, ${stayed} stay as they were and ${went} are moved, the furthest ${far.toFixed(1)} m`);
