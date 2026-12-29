// A base the new map stands in is moved whole to open ground, and no other is touched (server/rehome.ts): bases built by
// the game's own rules, stood where the towns, the rocks, the trees and the water of this map are, and out in the
// country. On this map with its own baked walls; no server is started.
//   npx tsx test/rehome.test.ts
import assert from 'node:assert/strict';
import path from 'node:path';
import { carried, openGround, rehome, through, toldOf, type Ground } from '../server/rehome';
import { WALLS, loadWalls } from '../server/walls';
import { buildWorldData } from '../server/world';
import { Bases, heard, said, type KeptBase } from '../src/sim/build/bases';
import { layPrint } from '../src/sim/build/blueprints';
import { Solids, noBuilding, wetAt } from '../src/sim/build/land';
import { PIECES } from '../src/sim/build/pieces';
import { blocked, toWorld} from '../src/sim/build/snap';
import { plansPrint } from '../src/world/plans-print';
import { wallsPrint } from '../src/sim/walls-print';

const world = buildWorldData(process.cwd());
await loadWalls(path.join('server', 'solids.bin.gz'), wallsPrint(world.buildings, plansPrint(world.buildings, true)), () => {});
assert.ok(WALLS.on, `no walls: ${WALLS.why}`);
const solids = new Solids(world.trees, world.rocks), wet = wetAt(world.water, world.groundAt);
const why = (x: number, z: number) => noBuilding(x, z, world.places, world.buildings, world.spawns, wet);
const g: Ground = { groundAt: world.groundAt, water: world.water, places: world.places, buildings: world.buildings, spawns: world.spawns, solids: (x, z, w) => solids.near(x, z, w) };

/** a base of a blueprint laid on flat ground, its foot at a height, then said to stand at a place (as on the map before) */
let id = 1;
function at(print: string, x: number, z: number, yaw = 0.4, lift = 0.25): KeptBase {
  const y = world.groundAt(x, z), bs = new Bases({ ground: () => 0, why: () => null });
  const b = layPrint(bs, print, { x, z, yaw }, 'owner', 0, 'Owner', () => true);
  assert.ok(b.base, String(b.why));
  const base = b.base!;
  base.id = id++;
  base.oy = y + lift;
  return said(base, undefined, undefined, true);
}
const legal = (k: KeptBase) => {
  const b = heard(k)!;
  for (const p of b.pieces.values()) {
    const [x, , z] = toWorld(b, p.x, p.y, p.z);
    assert.equal(why(x, z), null, `a piece at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    if (!PIECES[p.k].ground) continue;
    // (the game's own rule for the ground under a foundation, asked of it alone)
    const alone = { ...b, pieces: new Map() }, no = blocked(alone, p.k, { x: p.x, y: p.y, z: p.z, r: p.r, on: [] }, (lx, lz) => { const [wx, , wz] = toWorld(b, lx, 0, lz); return world.groundAt(wx, wz) - b.oy; });
    assert.equal(no, null, `${p.k}: ${no}`);
  }
};

// (one in the middle of every kind of thing there is to be hit by)
const town = world.buildings.filter((_, i) => i % 24 === 0).map((b) => at('bp:house', b.x + 1, b.z - 1));
const tree = world.trees.filter((t, i) => i % 1500 === 7 && !why(t.x, t.z)).slice(0, 8).map((t) => at('bp:hut', t.x, t.z));
const rock = world.rocks.filter((t, i) => i % 40 === 3 && t.scale > 1 && !why(t.x, t.z)).slice(0, 8).map((t) => at('bp:tower', t.x, t.z));
// (and in the fellers' camp, 2026-12-28: its cabin, its shed, its truck, its container)
const camp = [...world.buildings.filter((b) => Math.hypot(b.x + 654, b.z + 298) < 20), { x: -642.5, z: -297.7 }, { x: -669.4, z: -295.4 }].map((b) => at('bp:hut', b.x, b.z));
const buried = [at('bp:house', -300, -60, 0.4, -3), at('bp:house', -300, 60, 0.4, 9)];
assert.equal(camp.length, 4);
const hit = [...town, ...tree, ...rock, ...camp, ...buried], t0 = Date.now(), r = rehome(hit, g, 1), ms = Date.now() - t0;
assert.equal(r.bases.length, hit.length, 'a base was lost');
assert.equal(r.stuck.length, 0, `no room for ${r.stuck.map((q) => q.by)}`);
assert.equal(r.moves.length, hit.length, `${hit.length - r.moves.length} with something in them were left: ${r.bases.filter((k) => !r.moves.some((m) => m.id === k[0])).map((k) => `${k[1].toFixed(0)},${k[3].toFixed(0)}`)}`);
r.bases.forEach((k, i) => {
  legal(k);
  // (every piece, its turn, tier, health, lock and store: the same to the letter)
  assert.deepEqual(k.slice(4), hit[i].slice(4));
  assert.equal(through(heard(k)!, g), null, `base ${k[0]} was moved into ${through(heard(k)!, g)}`);
});
for (const [i, a] of r.bases.entries()) for (const b of r.bases.slice(i + 1)) assert.ok(Math.hypot(a[1] - b[1], a[3] - b[3]) > 8, 'two were set down on each other');
const far = r.moves.map((m) => Math.hypot(m.dx, m.dz)).sort((a, b) => a - b);
console.log(`  ok  ${hit.length} bases stood in houses, trees, rocks and bad ground were moved whole and stand by the game's own rules: half within ${far[far.length >> 1].toFixed(0)} m, the furthest ${far.at(-1)!.toFixed(0)} m, ${ms} ms`);

// (somebody asleep upstairs, and a thing on the floor, go with it; somebody across the street does not)
const m = r.moves[0], [px, py, pz] = m.pieces[0], with_ = carried(r.moves, px + 0.5, py + 1.2, pz);
assert.deepEqual(with_, [px + 0.5 + m.dx, py + 1.2 + m.dy, pz + m.dz]);
assert.equal(carried([m], px + 40, py, pz), null);
console.log(`  ok  what is in it goes with it. Told: "${toldOf(m)}"`);

// (and laid by the rules in open country, it is not touched)
const good: KeptBase[] = [];
for (let i = 0; good.length < 60 && i < 4000; i++) {
  const x = -3700 + ((i * 7919) % 4300), z = -650 + ((i * 104729) % 1300);
  if (why(x, z)) continue;
  const b = heard(at('bp:house', x, z))!, to = openGround(b, g, []);
  if (!to || Math.hypot(to.dx, to.dz) > 60) continue;
  good.push([b.id, b.ox + to.dx, b.oy + to.dy, b.oz + to.dz, ...said(b, undefined, undefined, true).slice(4)] as unknown as KeptBase);
}
const still = rehome(good, g, 1);
assert.equal(still.moves.length, 0, `${still.moves.length} of ${good.length} standing in the open were moved`);
assert.deepEqual(still.bases, good);
console.log(`  ok  ${good.length} standing in the open were left to the centimetre`);
