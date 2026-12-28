// A buried stash the new map has put something on is moved to open ground beside it, and no other is touched
// (server/stash-spot.ts), on this map with its own baked walls. No server is started.
//   npx tsx test/stash-spot.test.ts
import assert from 'node:assert/strict';
import path from 'node:path';
import { canDig, digSpot, settleStashes } from '../server/stash-spot';
import { WALLS, loadWalls } from '../server/walls';
import { buildWorldData } from '../server/world';
import { plansPrint } from '../src/world/plans-print';
import { wallsPrint } from '../src/sim/walls-print';

const world = buildWorldData(process.cwd());
await loadWalls(path.join('server', 'solids.bin.gz'), wallsPrint(world.buildings, plansPrint(world.buildings, true)), () => {});
assert.ok(WALLS.on, `no walls: ${WALLS.why}`);

// (under every house there is: none may stay under one, and none be lost)
const under = world.buildings.map((b, i) => ({ kind: 'stash', buried: true, cid: `s${i}`, x: b.x, y: world.groundAt(b.x, b.z), z: b.z }));
const was = under.map((b) => ({ ...b })), t0 = Date.now(), got = settleStashes(under, world), ms = Date.now() - t0;
assert.equal(got.looked, under.length);
assert.equal(got.stuck, 0, `${got.stuck} under a house could not be moved`);
for (const b of under) assert.ok(canDig(world, b.x, b.z), `${b.cid} cannot be dug up at ${b.x}, ${b.z}`);
const far = under.map((b, i) => Math.hypot(b.x - was[i].x, b.z - was[i].z));
console.log(`  ok  ${got.moved} of ${under.length} laid under houses were moved, the furthest ${Math.max(...far).toFixed(0)} m, in ${ms} ms`);

// (and out in the country, where stashes are: nearly every place is left as it is)
let n = 0, kept = 0;
for (let i = 0; i < 4000; i++) {
  const x = -3700 + ((i * 7919) % 4300), z = -650 + ((i * 104729) % 1300);
  if (world.places.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius)) continue;
  n++;
  const at = digSpot(world, x, z);
  if (at && at.x === x && at.z === z) kept++;
}
console.log(`  ok  ${kept} of ${n} places out in the country are left exactly as they are`);
assert.ok(kept / n > 0.8);
