// What the server's bandits are about, held to its rules (the owner, 2026-12-28: "complex behaviors like teaming and looting
// and fighting eachother or ambushing hotzones and possible crossing paths etc... not just stupid ai bots that patrol 1
// area and have aimbot"; server/npc-plans.ts):
//   - they go to places, lie in wait, go through houses, and in parties of three at most, no more of them than there were;
//   - none goes to the traders', onto a player's base, or near where a player has just come in;
//   - those lying in wait hold their fire until whoever it is is well inside their reach, and then fire together;
//   - what is taken off a body was in its bag, is no dog tag, and nothing is made or lost by it;
//   - a party's plans are thought of once a second at most.
// Without the map's walls: none of this is about them, and with them it is four minutes long.
// The server itself with its clock in this test's hands: no loop of its own runs, and no site is asked for anything.
//   npx tsx test/npc-plans.test.ts

import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { SITE_URL: 'http://127.0.0.1:9', PORT: '8455', INFECTED: 'off', WALLS: 'off', DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'zona-plans-')) });
let dice = 7, clock = 1_800_000_000_000;
Math.random = () => {
  dice = (dice + 0x6d2b79f5) >>> 0;
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
Date.now = () => clock;
const still = { unref: () => still, ref: () => still, hasRef: () => false, refresh: () => still };
globalThis.setInterval = (() => still) as never;
const say = console.log.bind(console);
console.log = () => {};

// (by name at run time: the server is type-checked by its own rules, not a test's)
const load = (p: string) => import(p);
const { wallsIn, boxes, world } = await load('../server/index');
await wallsIn;
const { npcsTick, faults } = await load('../server/npcs');
const { npcs, reachOf } = await load('../server/npc-self');
const { NOTES, PLANS, barred, takeFrom } = await load('../server/npc-plans');
const { clients } = await load('../server/players');
const { safe } = await load('../server/camp');
const { BODY_GRID, Container } = await import('../src/sim/inventory');
const { makeItem, stockGun } = await import('../src/sim/items');
let checks = 0;
const ok = (s: string) => (checks++, say(`  ok  ${s}`));
const told: { t: string; id?: number; ms: number }[] = [];
const nobody = { id: -1, alive: false, pose: [NaN, NaN, NaN, 0, 0, 0], power: {}, ws: { readyState: 1, send: (s: string) => void told.push({ ...JSON.parse(s), ms: clock }) } };
clients.set(-1, nobody as never);
const run = (secs: number, each?: () => void) => { for (let k = 0; k < secs * 10; k++) (clock += 100), npcsTick(clock, 0.1), each?.(); };

// ---- half an hour of them
const kinds = new Map<string, number>(), sprung: { ms: number; ids: number[]; ds: number[]; reach: number[] }[] = [];
type N = { id: number; alive: boolean; w: string; bandages: number; pose: number[]; band: { all: N[] } };
const all = () => [...(npcs as Map<number, N>).values()];
NOTES.to = (kind: string, b: { all: N[] }, x: number, z: number) => {
  kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
  const l = b.all.filter((n) => n.alive);
  if (kind === 'sprung') sprung.push({ ms: clock, ids: l.map((n) => n.id), ds: l.map((n) => Math.hypot(n.pose[0] - x, n.pose[2] - z)), reach: l.map((n) => reachOf(n) as number) });
};
let most = 0, threes = 0, party = 0, inSafe = 0;
const t0 = NOTES.thought;
const look = () => {
  const alive = all().filter((n) => n.alive);
  most = Math.max(most, alive.length);
  for (const n of alive) {
    party = Math.max(party, n.band.all.length);
    if (n.band.all.length === 3) threes++;
    if (safe(n.pose[0], n.pose[2])) inSafe++;
  }
};
run(1800, look);
say(`  half an hour: ${[...kinds].map(([k, n]) => `${k} ${n}`).join(', ')}`);
// (and on until there has been a three: what comes of chance is waited for, four hours at most)
while (!threes && clock < 1_800_000_000_000 + 4 * 3600_000) run(600, look);
assert.ok(most <= 12 && party <= 3 && threes > 0, `${most} of them, ${party} in a party`);
for (const k of ['go', 'look', 'lie', 'in']) assert.ok((kinds.get(k) ?? 0) > 2, `no party was ever at '${k}'`);
ok('they go to places, look them over, lie in wait and go in; threes among them, and no more than twelve in all');
assert.equal(inSafe, 0, 'one of them stood at the traders\'');
ok('none of them sets foot at the traders\'');
assert.ok(NOTES.thought - t0 <= ((clock - 1_800_000_000_000) / 1000) * 12, 'a party thinks oftener than once a second');
ok('a party\'s plans are thought of once a second at most');

// ---- an ambush: a player comes down the way in. Held till well inside the reach of each, or on top of one of them; and fired together
const player = (id: number, x: number, z: number, power = {}) => ({ id, name: 'Vic', key: 'k', alive: true, lifeAt: clock - 3600_000, heardAt: clock, pose: [x, world.groundAt(x, z), z, 0, 0, 8], trail: [], power, ws: nobody.ws });
type Lying = N & { band: { trip: { kind: string; stage: string; mark: number[]; nests: Map<number, { x: number; z: number }> } | null } };
(await load('../server/npc-self')).NPC.aim = 0;
let tries = 0;
while (sprung.length < 3 && tries++ < 12) {
  const lying = () => (all() as Lying[]).find((n) => n.alive && n.band.trip?.stage === 'lie' && n.band.all.filter((m) => m.alive).length > 1
    && n.band.all.every((m) => !m.alive || ((q) => q && Math.hypot(q.x - m.pose[0], q.z - m.pose[2]) < 1.3)(n.band.trip!.nests.get(m.id))));
  for (let k = 0; k < 7200 && !lying(); k += 5) run(5);
  const l = lying();
  if (!l) break;
  // (from the side of it they do not lie on, at a jog, down to the mark and on past it)
  const m = l.band.trip!.mark, a = Math.atan2(m[0] - l.pose[0], m[2] - l.pose[2]), had = sprung.length, c = player(6, m[0] + Math.sin(a) * 90, m[2] + Math.cos(a) * 90);
  clients.set(6, c as never);
  for (let d = 90; d > -20 && sprung.length === had; d -= 0.35) {
    const x = m[0] + Math.sin(a) * d, z = m[2] + Math.cos(a) * d;
    c.pose = [x, world.groundAt(x, z), z, a, 0, 8];
    c.heardAt = clock;
    c.trail = [...(c.trail as object[]).slice(-6), { t: clock, p: c.pose }] as never[];
    run(0.1);
  }
  run(4);
  clients.delete(6);
  run(60);
}
assert.ok(sprung.length > 0, 'no ambush was ever sprung');
for (const s of sprung) {
  assert.ok(s.ds.every((d, k) => d < s.reach[k] * 0.6 + 9) || s.ds.some((d) => d < 14), `sprung at ${s.ds.map(Math.round).join(', ')} m of ${s.reach.map(Math.round).join(', ')}`);
  const shots = told.filter((m) => m.t === 'shot' && s.ids.includes(m.id!) && m.ms > s.ms - 15000 && m.ms <= s.ms + 4000);
  assert.ok(shots.every((m) => m.ms >= s.ms + 600), 'one of them fired before it was sprung');
}
ok(`${sprung.length} sprung on whoever came by, at ${sprung.map((s) => s.ds.map(Math.round).join(' and ')).join('; ')} m, each well inside the reach of all of them, and not a round before`);

// ---- where a player has just come in, and a player's base
const [x, z] = [-2523.6, -487.3], c = { id: 5, alive: true, lifeAt: clock, pose: [x, world.groundAt(x, z), z, 0, 0, 8], power: { god: true }, ws: nobody.ws };
assert.ok(!barred(x, z), 'open sand is barred to them');
clients.set(5, c as never);
run(2);
assert.ok(barred(x, z) && barred(x + PLANS.entered - 5, z) && !barred(x + PLANS.entered + 30, z), 'where a player has just come in is not kept clear');
assert.ok(!barred(x + 60, z, { x: x + 50, z }) && barred(x + 50, z, { x: x + 60, z }), 'one that is near them already may not go, or may come nearer');
run(PLANS.enteredMs / 1000 + 3);
assert.ok(!barred(x, z), 'it is kept clear for ever');
clients.delete(5);
ok('nowhere within ninety metres of where a player has just come in, for two minutes; from there they may only go away');
const { bases } = await load('../server/build');
const b = { id: 1, ox: x, oy: world.groundAt(x, z), oz: z, yaw: 0, owner: '', next: 2, pieces: new Map([[1, { id: 1, k: 'foundation', t: 0, x: 0, y: 0, z: 0, r: 0, hp: 100, at: 0, by: '' }]]) };
bases().bases.set(1, b as never);
run(17);
assert.ok(barred(x, z) && barred(x + PLANS.base - 5, z) && !barred(x + PLANS.base + 80, z), 'a player\'s base is not kept clear of');
bases().bases.delete(1);
ok('nor within fifty of a piece of a player\'s base');

// ---- a body gone through
while (!all().some((n) => n.alive && n.w === 'm9')) run(60);
const n = all().find((q) => q.alive && q.w === 'm9')!;
const better = stockGun(makeItem('colt'), 0), had = [better, makeItem('dogtag'), makeItem('beans'), makeItem('bandage'), makeItem('ammo_45', 20)].filter(Boolean);
const bag = new Container('t', 'Body', BODY_GRID[0], BODY_GRID[1], [], true);
bag.tagsHere = true;
for (const it of had) assert.equal(bag.add(it), null, `${it.id} did not go into the bag`);
boxes.set('t', { cid: 't', kind: 'corpse', w: BODY_GRID[0], h: BODY_GRID[1], items: bag.serialize().items, x: n.pose[0], y: n.pose[1], z: n.pose[2], rot: 0, emptiedAt: -1 } as never);
const own = n.w, dressings = n.bandages = 1, took: string[] = takeFrom(n, 't'), left: string[] = boxes.get('t').items.map((i: { id: string }) => i.id);
assert.ok(left.includes('dogtag') && !took.includes('dogtag'), 'a dog tag was taken');
assert.ok(left.includes('beans') && n.bandages === dressings + 1 && !left.includes('bandage'), 'the dressing was not taken, or the beans were');
assert.ok(took.includes('colt') && n.w === 'colt' && left.includes(own), 'the better gun was not taken, or its own not left for it');
const again = took.filter((id) => !had.some((h) => h.id === id));
assert.equal(again.length, 0, `it took what was not there: ${again.join(', ')}`);
const gone = had.map((h) => h.id).filter((id) => !took.includes(id) && !left.includes(id));
assert.equal(gone.length, 0, `lost in the searching: ${gone.join(', ')}`);
ok(`off a body: ${took.join(', ')}; its own ${own} left there, and the dog tag`);
assert.equal(faults.n, 0, `their thinking failed ${faults.n} times: ${faults.last}`);
ok('and in all that time nothing went wrong in their heads');
say(`npc-plans: ${checks} checks passed`);
process.exit(0);
