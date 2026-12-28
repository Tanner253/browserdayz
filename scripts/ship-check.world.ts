// What ship-check.mjs holds one tree's map against another's by, printed as one line of JSON (run in the tree asked about).
import { createHash } from 'node:crypto';
import { buildWorldData } from '../server/world';
import { generateWorld } from '../src/world/worldgen';

const h = createHash('sha1');
const of = (v: unknown) => createHash('sha1').update(JSON.stringify(v, (_, n) => (typeof n === 'number' ? Math.round(n * 1000) / 1000 : n)) ?? '').digest('hex').slice(0, 12);
const cm = (n: number) => Math.round(n * 100) / 100;
const world = generateWorld(), data = buildWorldData(process.cwd());
h.update(new Uint8Array(world.heights.buffer, world.heights.byteOffset, world.heights.byteLength));
// (what the server holds its baked walls to: not to be had in a tree from before 2026-12-27, whose print had no plans in it)
const walls = await Promise.all([import('../src/sim/walls-print'), import('../src/world/plans-print')]).then(([w, p]) => w.wallsPrint(world.buildings, p.plansPrint(world.buildings, true)), () => '');
console.log(`PRINT ${JSON.stringify({
  loot: data.lootPoints.map((p) => [p.building ?? 'open ground', cm(p.x), cm(p.y), cm(p.z)]),
  searched: data.crates.map((c) => [c.kind, cm(c.x), cm(c.y), cm(c.z)]),
  ground: h.digest('hex').slice(0, 12),
  walls,
  // (what is kept by its number, or stood by where the rocks and the trees are: each thing's own print, in order)
  lists: Object.fromEntries((['trees', 'rocks', 'barrels', 'salvage', 'fires', 'recyclers', 'doorSpecs', 'spawns', 'jeeps', 'cars', 'helis', 'west'] as const).map((k) => [k, (data[k] as unknown[]).map((v) => of(v).slice(0, 5))])),
  buildings: of(world.buildings),
  things: of([world.rocks, world.props, world.walls, world.solids, world.posts, world.towns, world.kalat]),
})}`);
