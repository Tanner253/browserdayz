// The ladders that are part of the map (src/sim/ladders.ts): the two tall chimneys' (the owner, 2026-12-28: "make this
// ladder usable and climable so you can snipe form the top"). Each can be stepped onto from the ground, keeps clear of what
// it goes up, comes out on a gallery somebody can lie down on, and the server knows whoever is up there stands on something.
// And up walls to roofs ("items on roof but no roof access? is there a ladder here?"): every roof that holds loot has a way up.
//   npx tsx test/ladders.test.ts

import assert from 'node:assert/strict';
import { RNG } from '../src/core/noise';
import { blueprint } from '../src/world/blueprints';
import type { Blueprint } from '../src/world/blueprints/types';
import { buildWorldData } from '../server/world';
import { leant, onStack, roofLadder, tallStacks } from '../src/sim/ladders';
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

/** the kinds of building on the map with a roof that is walked on */
const decks = [...new Set(world.buildings.map((b) => b.type))].filter((t) => t !== 'tower').map((t) => [t, blueprint(t as never, new RNG(1)) as Blueprint] as const).filter(([, bp]) => bp.deck);

ok('every roof that holds loot has a way up', () => {
  // (these have none of their own and are walked onto from a roof beside them, or a window over them, as walked over the baked walls on 2026-12-28)
  const BESIDE = new Set(['hospital_lobby', 'police_cells', 'cells', 'culture_hall', 'tower_fallen']);
  for (const [t, bp] of decks) {
    if (!bp.deck!.loot.length || BESIDE.has(t)) continue;
    const floors = (bp.levels ?? []).length, well = (bp.wells ?? []).some((w) => (w.upTo ?? floors + 1) > floors), stair = (bp.escapes ?? []).some((e) => e.roof);
    assert.ok(well || stair || bp.ladders?.length, `${t}: things on its roof, and no way up`);
  }
});

ok('a stair that comes up through a roof comes up at the door of the room over it', () => {
  for (const [t, bp] of decks) {
    if (!t.startsWith('kam_')) continue;
    for (const w of bp.wells ?? []) for (const wall of bp.deck!.walls) {
      if (wall.side !== 'inner' || !wall.from || !wall.to || Math.abs(wall.from[1] - wall.to[1]) > 0.01 || Math.abs(wall.from[1] - w.land) > 0.2) continue;
      const x0 = (w.x0 + w.x1) / 2, o = wall.openings[0];
      assert.ok(o && o.a >= x0 - 0.05 && o.b <= w.x1 + 0.05, `${t}: the door is at ${o?.a.toFixed(1)} to ${o?.b.toFixed(1)}, the stair comes up at ${x0.toFixed(1)} to ${w.x1.toFixed(1)}`);
    }
  }
});

ok('a ladder up a wall begins on the ground, crosses no window, door or grown thing, and comes out where the wall round the roof is left out', () => {
  let many = 0;
  for (const [t, bp] of decks) for (const l of bp.ladders ?? []) {
    assert.ok(bp.deck!.open?.some((o) => o.side === l.side && o.a <= l.at - 0.45 && o.b >= l.at + 0.45), `${t}: the wall round the roof stands across its head`);
    for (const w of [...bp.walls, ...(bp.levels ?? []).flatMap((v) => v.walls)]) if (w.side === l.side) for (const o of w.openings) assert.ok(o.b < l.at - 0.4 || o.a > l.at + 0.4, `${t}: an opening at ${o.a.toFixed(1)} to ${o.b.toFixed(1)}`);
    for (const b of world.buildings.filter((q) => q.type === t)) {
      const line = roofLadder(b, [bp.w / 2, bp.d / 2], l, b.floorY + bp.h + 0.2, ground);
      many++;
      assert.ok(line.y1 - line.y0 > 2.5 && line.y1 - line.y0 < 8, `${t}: ${(line.y1 - line.y0).toFixed(1)} m of it`);
      const x = line.x + line.nx * 0.44, z = line.z + line.nz * 0.44;
      for (const p of [...world.props, ...world.trees, ...world.rocks]) assert.ok(Math.hypot(p.x - x, p.z - z) > 0.8, `${t}: ${p.kind} stands at its foot`);
      assert.ok(data.supportNear(x, z), `${t}: the server knows of nothing there`);
    }
  }
  assert.ok(many >= 3, `${many} of them on the map`);
});

console.log(`ladders: ${n} passed`);
process.exit(0);
