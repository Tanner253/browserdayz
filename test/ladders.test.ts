// The ladders that are part of the map (src/sim/ladders.ts): the two tall chimneys' (the owner, 2026-12-28: "make this
// ladder usable and climable so you can snipe form the top"). Each can be stepped onto from the ground, keeps clear of what
// it goes up, comes out on a gallery somebody can lie down on, and the server knows whoever is up there stands on something.
//   npx tsx test/ladders.test.ts

import assert from 'node:assert/strict';
import { buildWorldData } from '../server/world';
import { leant, onStack, tallStacks } from '../src/sim/ladders';
import { generateWorld, heightAt } from '../src/world/worldgen';

let n = 0;
const ok = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log(`  ok  ${name}`);
};

const world = generateWorld(), data = buildWorldData(process.cwd()), ground = (x: number, z: number) => heightAt(world.heights, x, z);
const stacks = tallStacks(world, ground);
/** metres over the ground at which somebody is in the air (CHECK.high in server/checks.ts, which starts a server when it is asked for) */
const HIGH = 30;

ok('both tall chimneys have a ladder, from the ground to a gallery', () => {
  assert.equal(stacks.length, 2);
  for (const s of stacks) {
    const l = s.ladder;
    assert.ok(Math.abs(l.y0 - ground(l.x, l.z)) < 0.01 && l.y1 === s.deck && l.y1 - l.y0 > 30, 'from the ground to the boards');
    for (let y = l.y0; y <= l.y1; y += 0.25) {
      const out = (l.x - s.x) * l.nx + (l.z - s.z) * l.nz - leant(l, y), over = s.y + s.footH;
      const brick = y < over ? s.foot : y > s.deck - 1.1 ? s.lip : s.r0 + ((s.r1 - s.r0) * (y - over)) / (s.y + s.h - over);
      assert.ok(out - brick > 0.05, `${(out - brick).toFixed(2)} m clear of it at ${(y - l.y0).toFixed(1)} m up`);
    }
    // (a body lying down is 1.8 m long: along the rail beside the mouth, and across it)
    assert.ok(s.r - s.lip > 1 && s.r * 2 > 4, 'room to lie at the top');
  }
});

ok('the server knows them for something to stand on, on the ladder and all round the gallery, and nothing beside them', () => {
  for (const s of stacks) {
    const l = s.ladder;
    for (let y = l.y0; y <= l.y1; y += 0.5) {
      const d = 0.44 - leant(l, y), x = l.x + l.nx * d, z = l.z + l.nz * d;
      assert.ok(y - data.standAt(x, y, z) < HIGH && data.supportNear(x, z), `on the ladder, ${(y - l.y0).toFixed(1)} m up`);
    }
    for (let k = 0; k < 12; k++) for (const r of [0, 1, s.r - 0.4]) {
      const x = s.x + Math.sin(k) * r, z = s.z + Math.cos(k) * r;
      assert.ok(Math.abs(data.standAt(x, s.deck, z) - s.deck) < 0.01 && data.supportNear(x, z), 'on the gallery');
    }
    assert.equal(onStack(stacks, s.x + 5, s.deck, s.z), null, 'in the air beside it');
    assert.equal(onStack(stacks, s.x - l.nx * 3, s.y + 20, s.z - l.nz * 3), null, 'in the air behind it');
  }
});

console.log(`ladders: ${n} passed`);
process.exit(0);
