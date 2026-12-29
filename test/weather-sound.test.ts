// The rain as it is heard (src/core/weather-sound.ts): quiet deep in a building, never louder for a higher roof, and nothing
// down in a bunker. npx tsx test/weather-sound.test.ts
import assert from 'node:assert/strict';
import { rainMix } from '../src/core/weather-sound';
import { Shelter } from '../src/game/shelter';

const db = (m: ReturnType<typeof rainMix>) => 20 * Math.log10(Math.sqrt(Object.values(m).reduce((s, [g]) => s + g * g, 0)));
const out = db(rainMix(1, { roof: false, height: 12, open: 0 }, 0)), deep = db(rainMix(1, { roof: true, height: 3, open: 0 }, 0)), door = db(rainMix(1, { roof: true, height: 3, open: 1 }, 0));
assert.ok(out - deep > 9 && door > deep && door < out, `${out} ${door} ${deep}`);
let was = Infinity;
for (const height of [2, 5, 8, 12]) {
  const now = rainMix(1, { roof: true, height, open: 0 }, 0).shelter[0];
  assert.ok(now <= was);
  was = now;
}
for (const roof of [true, false]) assert.ok(Object.values(rainMix(0, { roof, height: 3, open: 0.5 }, 1)).every(([g]) => g === 0));
console.log(`ok   heavy rain: ${out.toFixed(1)} dB outside, ${door.toFixed(1)} at a door, ${deep.toFixed(1)} deep in, before what the walls take off its top`);

// a room six metres by six with a door in its east wall, and the open air beyond
const room = {
  raycast(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, most: number) {
    const inside = Math.abs(o.x) < 3 && Math.abs(o.z) < 3;
    if (d.y > 0) return inside ? { toi: 2 } : null;
    if (d.x > 0.99 && Math.abs(o.z) < 0.6) return null;
    const t = Math.min(...[(3 - o.x) / d.x, (-3 - o.x) / d.x, (3 - o.z) / d.z, (-3 - o.z) / d.z].filter((x) => x > 0));
    return t < most ? { toi: t } : null;
  },
} as unknown as Parameters<Shelter['look']>[0];
const at = (x: number, right = { x: 1, z: 0 }) => {
  const s = new Shelter();
  for (let i = 0; i < 4; i++) s.look(room, { x, y: 1.6, z: 0 }, right);
  return s;
};
assert.ok(at(2.4).open > at(0).open && at(0).open > 0 && at(-2.8).open < 0.35);
assert.ok(at(2.4).side > 0.4 && at(2.4, { x: -1, z: 0 }).side < -0.4);
assert.ok(!at(5).roof && at(5).open === 0);
console.log(`ok   a room with one door: ${at(2.4).open.toFixed(2)} open beside it, ${at(0).open.toFixed(2)} in the middle, ${at(-2.8).open.toFixed(2)} at the far wall`);
