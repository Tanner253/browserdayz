// What ship-check.mjs holds one tree's map against another's by, printed as one line of JSON (run in the tree asked about).
import { createHash } from 'node:crypto';
import { buildWorldData } from '../server/world';
import { generateWorld } from '../src/world/worldgen';

const h = createHash('sha1');
const of = (v: unknown) => createHash('sha1').update(JSON.stringify(v, (_, n) => (typeof n === 'number' ? Math.round(n * 1000) / 1000 : n)) ?? '').digest('hex').slice(0, 12);
const world = generateWorld(), data = buildWorldData(process.cwd());
h.update(new Uint8Array(world.heights.buffer, world.heights.byteOffset, world.heights.byteLength));
console.log(`PRINT ${JSON.stringify({ loot: of(data.lootPoints), lootN: data.lootPoints.length, crates: of(data.crates), cratesN: data.crates.length, ground: h.digest('hex').slice(0, 12), buildings: of(world.buildings), things: of([world.rocks, world.props, world.walls, world.solids, world.posts, world.towns, world.kalat]) })}`);
