// Fishing (src/sim/fishing.ts, server/fishing.ts, src/game/fishing.ts), of 2026-12-27.
//   npx tsx test/fishing.test.ts            the rules, the things and the map's waters
//   npx tsx test/fishing.test.ts --server   and a real server on a port of its own (8397), played over its socket: under a minute
//
// What was asked: "we need fishing and a fishing rod etc."; and DayZ is the rule for anything not said.
//
// What is held to here: a line goes only on water deep enough and within the rod's throw, with a rod and a worm; nothing
// bites sooner than the least wait; struck while the float is under a fish comes and the worm is used, struck early the
// worm is kept, late the fish is gone; the lakes and the river have carp, and the river's mouth, where a player can
// stand, mackerel; a fish is cooked on a fire and raw is worth little; a rod is made of a stick and rope, and worms are
// dug. On the server: no bite before its time, one line at a time, nothing for a game that says it struck early or that
// has walked off, and the fish and the worm counted by the server.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { FISHING, RODS, cast, fishOf, stillThere, strike, type Line } from '../src/sim/fishing';
import { waterAt, type Waters } from '../src/sim/water';
import { ITEMS, makeItem, type ItemInstance } from '../src/sim/items';
import { COOKS, mealOf } from '../src/sim/cooking';
import { RECIPE, onSoil } from '../src/sim/craft/recipes';
import { plan, pocketsOf } from '../src/sim/craft/plan';
import { PROTOCOL, type S2C } from '../src/net/protocol';
import { SEA_LEVEL } from '../src/world/worldgen/places';
import { PLAN } from '../src/world/worldgen';
import { buildWorldData } from '../server/world';

let n = 0;
const failed: string[] = [];
const ok = (name: string, fn: () => void) => {
  try {
    fn();
    n++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`  NOT OK  ${name}\n          ${(e as Error).message}`);
  }
};
const data = buildWorldData(process.cwd()), W = data.water as Waters, ground = data.groundAt;

/** a dry place to stand near water of a kind of fish, and the water a few metres off it */
function bank(fish: string): { px: number; pz: number; x: number; z: number } {
  const mouth = fish === 'fish_mackerel';
  for (const [cx, cz] of mouth ? W.rivers[0].pts.map((p) => [p[0], p[1]]) : [...W.rivers[0].pts.map((p) => [p[0], p[1]])])
    for (let a = 0; a < 6.28; a += 0.4) {
      const w = waterAt(W, cx, cz, ground), px = cx + Math.cos(a) * 7, pz = cz + Math.sin(a) * 7;
      if (!w || w.depth < FISHING.deep || fishOf(w, SEA_LEVEL) !== fish || px < PLAN.barrier + 4 || waterAt(W, px, pz, ground) || Math.abs(ground(px, pz) - w.surface) > 2.5) continue;
      return { px, pz, x: cx, z: cz };
    }
  throw new Error(`nowhere to stand and catch ${fish}`);
}
const from = (b: ReturnType<typeof bank>, o: object = {}) => ({ rod: 'fishing_rod', uid: 'u', x: b.x, z: b.z, px: b.px, py: ground(b.px, b.pz), pz: b.pz, bait: 1, ...o });

console.log('Fishing: the rules');
const carp = bank('fish_carp'), sea = bank('fish_mackerel');

ok('a line goes out from a bank of the river; no rod, no worm, dry ground or too long a throw, and it does not', () => {
  assert.equal(typeof cast(from(carp), W, ground, SEA_LEVEL, 0), 'object');
  assert.equal(typeof cast(from(carp, { rod: 'shovel' }), W, ground, SEA_LEVEL, 0), 'string');
  assert.equal(typeof cast(from(carp, { bait: 0 }), W, ground, SEA_LEVEL, 0), 'string');
  assert.equal(typeof cast(from(carp, { x: carp.px, z: carp.pz }), W, ground, SEA_LEVEL, 0), 'string');
  assert.equal(typeof cast(from(carp, { px: carp.px + RODS.fishing_rod.reach + 9 }), W, ground, SEA_LEVEL, 0), 'string');
  assert.ok(RODS.stick_rod.reach < RODS.fishing_rod.reach && RODS.stick_rod.lands < 1);
});

ok('carp in the river; mackerel at its mouth, where somebody can stand', () => {
  assert.equal((cast(from(carp), W, ground, SEA_LEVEL, 0) as Line).fish, 'fish_carp');
  assert.equal((cast(from(sea), W, ground, SEA_LEVEL, 0) as Line).fish, 'fish_mackerel');
  assert.equal(fishOf({ kind: 'lake', surface: SEA_LEVEL }, SEA_LEVEL), 'fish_carp');
});

ok(`a bite comes ${FISHING.wait[0]} to ${FISHING.wait[1]} s after the float lands; struck in time it is a fish, early nothing is lost, late it is gone`, () => {
  for (const r of [0, 0.5, 1]) {
    const l = cast(from(carp), W, ground, SEA_LEVEL, 0, () => r) as Line, after = l.bite / 1000 - FISHING.flight;
    assert.ok(after >= FISHING.wait[0] - 1e-6 && after <= FISHING.wait[1] + 1e-6, `${after} s`);
    assert.deepEqual(strike(l, l.bite - 1), { fish: null, bait: 0, early: true });
    assert.deepEqual(strike(l, l.bite + 200), { fish: 'fish_carp', bait: 1 });
    assert.equal(strike(l, l.gone + 1).fish, null);
    assert.equal(strike(l, l.gone + 100, () => 0, FISHING.late).fish, 'fish_carp', 'no allowance for the way to the server');
    assert.equal(strike(l, l.gone + 1, () => 0).bait, 1);
    assert.equal(strike(l, l.gone + 1, () => 0.99).bait, 0);
    assert.ok(stillThere(l, carp.px + 2, carp.pz) && !stillThere(l, carp.px + 5, carp.pz));
  }
  const l = cast(from(carp, { rod: 'stick_rod', px: carp.x + 6, pz: carp.z }), W, ground, SEA_LEVEL, 0) as Line;
  assert.equal(strike(l, l.bite + 1, () => 0.99).fish, null, 'the made rod never loses one');
});

ok('a fish is cooked as meat is, is worth more cooked than raw, and is found nowhere; the rod is, by odds of its own', () => {
  for (const id of ['fish_carp', 'fish_mackerel']) {
    const it = makeItem(id, 1), raw = mealOf(it, 0, 1);
    it.cook = COOKS[id].takes;
    const done = mealOf(it, 0, 1);
    assert.ok(done.energy > raw.energy * 2 && raw.sick! > 0 && !done.sick, JSON.stringify([raw, done]));
    assert.equal(ITEMS[id].loot, undefined);
  }
  assert.ok(ITEMS.fishing_rod.loot && !ITEMS.stick_rod.loot && !ITEMS.worms.loot);
});

ok('a rod is made of a stick out of firewood, a rope and a blade, which is kept; worms are dug with a shovel or a knife, on open ground', () => {
  const made = (r: string, ids: string[]) => plan(RECIPE[r], 1, pocketsOf({ slots: {}, active: null, containers: [{ id: 'gear', items: ids.map((id, i) => ({ ...makeItem(id, 1), x: i, y: 0, rot: false })) }] } as never));
  const rod = made('stick_rod', ['firewood', 'rope', 'knife']);
  assert.ok(typeof rod === 'object' && rod.makes === 1 && !('knife' in rod.pay), JSON.stringify(rod));
  assert.equal(typeof made('stick_rod', ['firewood']), 'string');
  for (const tool of ['shovel', 'knife']) assert.ok(typeof made('worms', [tool]) === 'object', `none dug with a ${tool}: ${JSON.stringify(made('worms', [tool]))}`);
  assert.equal(typeof made('worms', ['rope']), 'string');
  assert.ok(onSoil(10.1, 10, false) && !onSoil(12, 10, false) && !onSoil(10, 10, true));
});

if (process.argv.includes('--server')) await serverTest();
if (failed.length) {
  console.error(`FISHING TEST FAILED: ${failed.length} of ${n + failed.length}: ${failed.join('; ')}`);
  process.exit(1);
}
console.log(`FISHING TEST PASSED (${n})`);
process.exit(0);

async function serverTest() {
  // (SITE_URL: an address where nothing answers. Without one a server talks to the live site.)
  const PORT = 8397, SITE = 'http://127.0.0.1:9', sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  console.log(`Fishing: on a server (port ${PORT})`);
  const dir = mkdtempSync(path.join(os.tmpdir(), 'zona-fishing-'));
  const server = spawn(process.execPath, [path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'server/index.ts'], {
    env: { ...process.env, PORT: String(PORT), SITE_URL: SITE, DATA_DIR: dir, BOTCHECK: 'off', LINGER_S: '0', LOCAL_ADMIN: '1', INFECTED: 'off', ANIMALS: 'off' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logged = '';
  server.stdout!.on('data', (d) => (logged += d));
  server.stderr!.on('data', (d) => (logged += d));
  class Player {
    ws!: WebSocket;
    got: S2C[] = [];
    pos: [number, number, number] = [0, 0, 0];
    held: string | null = null;
    pockets: ItemInstance[] = [];
    constructor(public name: string) {}
    async join() {
      this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
      this.ws.on('message', (d) => this.got.push(JSON.parse(String(d)) as S2C));
      await new Promise<void>((done, fail) => (this.ws.once('open', () => done()), this.ws.once('error', fail)));
      this.send({ t: 'hello', v: PROTOCOL, key: `fishing-test-key-${this.name}-`.padEnd(40, '0'), name: this.name, fp: `fp-${this.name}`.padEnd(64, 'b') });
      assert.ok(await this.until('welcome', undefined, 15000), `${this.name} was not let in: ${JSON.stringify(this.got).slice(0, 300)}`);
    }
    send(m: unknown) {
      this.ws.send(JSON.stringify(m));
    }
    of<T extends S2C['t']>(t: T) {
      return this.got.filter((m) => m.t === t) as Extract<S2C, { t: T }>[];
    }
    async until<T extends S2C['t']>(t: T, test: (m: Extract<S2C, { t: T }>) => boolean = () => true, ms = 4000) {
      for (let k = 0; k < ms / 20; k++) {
        const m = this.of(t).find(test);
        if (m) return m;
        await sleep(20);
      }
      return null;
    }
    async give(id: string, many = 1) {
      const had = this.of('kit').length;
      this.send({ t: 'chat', text: `/give ${id}${many > 1 ? ` ${many}` : ''}` });
      for (let k = 0; k < 160 && this.of('kit').length === had; k++) await sleep(25);
      const it = this.of('kit')[had]?.items[0];
      assert.ok(it?.id === id, `/give ${id} gave ${JSON.stringify(it)}`);
      this.pockets.push(it);
      this.me();
      return it;
    }
    me() {
      this.send({ t: 'me', inv: { slots: {}, active: null, containers: [{ id: 'gear', items: this.pockets.map((it, i) => ({ ...it, x: i * 3, y: 0, rot: false })) }] }, vitals: { health: 100, energy: 80, water: 80, stamina: 100, bleeding: false, blood: 5000, bleed: 0 } });
    }
    async go(x: number, z: number) {
      const had = this.of('put').length;
      this.send({ t: 'chat', text: `/tp ${x.toFixed(2)} ${z.toFixed(2)}` });
      for (let k = 0; k < 160 && this.of('put').length === had; k++) await sleep(25);
      this.pos = [x, data.groundAt(x, z), z];
      this.pose();
      await sleep(80);
    }
    pose() {
      this.send({ t: 's', p: [...this.pos, 0, 0, 0], w: this.held, m: [] });
    }
  }
  let fail: unknown = null;
  try {
    for (let k = 0; k < 1000 && !logged.includes('listening'); k++) await sleep(100);
    assert.ok(logged.includes('listening'), `the server did not start:\n${logged.slice(-800)}`);
    const a = new Player('Angler'), b = new Player('Watcher');
    await a.join();
    await b.join();
    await a.go(carp.px, carp.pz);
    await b.go(carp.px + 3, carp.pz);
    const rod = await a.give('fishing_rod'), lines = () => a.of('line').filter((m) => m.by === a.of('welcome')[0].you), throwIt = () => a.send({ t: 'cast', u: rod.uid, x: carp.x, z: carp.z });
    // refused: the rod not in the hands, then no worm
    throwIt();
    await sleep(250);
    assert.ok(lines().at(-1)?.why && lines().every((m) => m.k === 'in'), `thrown with empty hands: ${JSON.stringify(lines())}`);
    a.held = 'fishing_rod';
    a.pose();
    await sleep(80);
    throwIt();
    await sleep(250);
    assert.match(lines().at(-1)!.why!, /hook/);
    const bait = await a.give(FISHING.bait);
    const had = bait.qty;
    console.log('  ok  no line without the rod in the hands, nor without a worm');

    // out, and struck at once: nothing, and the worm kept; those near see it
    throwIt();
    assert.ok(await b.until('line', (m) => m.k === 'out'), 'nobody near was told of the line');
    a.send({ t: 'reel' });
    await sleep(300);
    assert.ok(lines().at(-1)!.k === 'in' && !lines().at(-1)!.fish && !a.of('spent').length, JSON.stringify(lines()));
    // out again, and waited for
    await sleep(FISHING.flight * 1000);
    const t0 = Date.now(), bites = lines().filter((m) => m.k === 'bite').length;
    assert.equal(bites, 0);
    throwIt();
    assert.ok(await a.until('line', (m) => m.k === 'bite', (FISHING.wait[1] + 3) * 1000), 'nothing bit');
    const waited = (Date.now() - t0) / 1000;
    assert.ok(waited >= FISHING.wait[0], `it bit after ${waited} s`);
    a.send({ t: 'reel' });
    const got = await a.until('kit', (m) => m.items[0]?.id === 'fish_carp');
    assert.ok(got, `no fish: ${JSON.stringify(lines().slice(-2))}`);
    assert.deepEqual(a.of('spent').map((m) => m.items), [[[FISHING.bait, 1]]], 'the worm');
    assert.ok(a.of('wear').some((m) => m.u === rod.uid && m.c < 1), 'the rod did not wear');
    assert.ok(await b.until('line', (m) => m.k === 'in' && m.fish === 'fish_carp'), 'nobody near saw the fish');
    a.send({ t: 'reel' });
    await sleep(200);
    assert.equal(a.of('kit').filter((m) => m.items[0]?.id === 'fish_carp').length, 1, 'struck twice, two fish');
    console.log(`  ok  it bit after ${waited.toFixed(1)} s; the fish came, one worm of ${had} went, and the watcher saw both`);
  } catch (e) {
    fail = e;
  }
  server.kill();
  await sleep(300);
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {}
  if (fail) {
    failed.push('the server');
    console.log(`  NOT OK  ${(fail as Error).message}`);
  } else n++;
}
