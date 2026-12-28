// How the server's own survivors go, and where somebody killed at a run comes to lie (the owner, 2026-12-28, of a video:
// "We need to make our bandits better ... how clean the body movement animations are"). What has to hold:
//   - every row told of one says when it was true, and between two of them it wins or loses its pace, and turns, no faster
//     than a body can: none stands still in one and runs in the next, or goes round on the spot in one;
//   - they still get about (legs that bend round corners might go round and round a place and never come to it);
//   - somebody killed at a run lies on ahead, on their face, the way they were going; one stood still, where they stood.
// The real server on a port of its own. About a minute.
//   npx tsx test/run-down.test.ts

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { F_GROUND, NPC_FROM, PROTOCOL, type CorpseInfo, type S2C } from '../src/net/protocol';
import { makeItem } from '../src/sim/items';
import { goesOn } from '../src/sim/run-down';
import { generateWorld, heightAt } from '../src/world/worldgen';

const PORT = 8451, SECS = Number(process.env.SECS ?? 40);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const world = generateWorld(), ground = (x: number, z: number) => heightAt(world.heights, x, z);
const dir = mkdtempSync(path.join(os.tmpdir(), 'zona-rundown-'));
const server = spawn(process.execPath, [path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'server/index.ts'], {
  env: { ...process.env, PORT: String(PORT), SITE_URL: 'http://127.0.0.1:9', DATA_DIR: dir, INFECTED: 'off', CHECKS: 'watch', LOCAL_ADMIN: '1', NPCS: '14', NPC_AWAKE: '1', NPC_AIM: '0', NPC_LOG: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logged = '', failed: unknown = null;
server.stdout!.on('data', (d) => (logged += d));
server.stderr!.on('data', (d) => (logged += d));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

async function join(name: string) {
  const got: S2C[] = [], ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  ws.on('message', (d, bin) => !bin && got.push(JSON.parse(String(d)) as S2C));
  await new Promise<void>((done, fail) => (ws.once('open', () => done()), ws.once('error', fail)));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, key: `run-down-test-key-${name}-00000000000000000001`, name }));
  for (let k = 0; k < 200 && !got.some((m) => m.t === 'welcome'); k++) await sleep(50);
  const id = (got.find((m) => m.t === 'welcome') as { you: number } | undefined)?.you ?? -1;
  assert.ok(id >= 0, `${name} was not let in`);
  const say = (x: number, z: number, yaw = 0) => ws.send(JSON.stringify({ t: 's', p: [x, ground(x, z), z, yaw, 0, F_GROUND], w: null, m: [] }));
  return { ws, got, id, say, send: (m: unknown) => ws.send(JSON.stringify(m)) };
}

try {
  for (let k = 0; k < 1800 && !logged.includes('listening'); k++) await sleep(100);
  assert.ok(logged.includes('listening'), `the server did not start:\n${logged.slice(-600)}`);
  const ann = await join('Ann'), vic = await join('Vic');

  // ---- somebody killed at a run, and stood still
  // (on open sand in the west: near anything that stands, the server lets nobody go on through it)
  const lies = async (speed: number) => {
    const X = -2523.6, Z = -487.3, t0 = performance.now();
    let x = X;
    // (something on them, or there is no body; and an admin, as everybody is here, says that they leave it)
    vic.send({ t: 'chat', ch: 'global', text: '/voidinv off' });
    vic.send({ t: 'me', inv: { slots: { primary: makeItem('ak') }, active: null, containers: [] }, vitals: { health: 100, energy: 80, water: 80, stamina: 300, bleeding: false } });
    // (where they have got to by now, as a timer is late by what it likes)
    for (let k = 0; k <= 8; k++) (x = X - (speed * (performance.now() - t0)) / 1000), vic.say(x, Z, Math.PI / 2), ann.say(X + 6, Z + 6), await sleep(66);
    const was = ann.got.length;
    vic.send({ t: 'died', cause: 'injuries', v: 0 });
    await sleep(400);
    const d = ann.got.slice(was).find((m) => m.t === 'death') as { k: { v: number }; corpse: CorpseInfo } | undefined;
    assert.ok(d?.corpse, 'no body was told of');
    vic.send({ t: 'respawn' });
    await sleep(500);
    return { v: d.k.v, ahead: +(x - d.corpse.x).toFixed(3), aside: +(d.corpse.z - Z).toFixed(3), bv: d.corpse.v };
  };
  const still = await lies(0), run = await lies(5);
  console.log('  stood still:', JSON.stringify(still), ' at 5 m/s:', JSON.stringify(run));
  assert.ok(Math.abs(still.ahead) < 0.02 && still.v === 0, 'one who stood still was moved');
  assert.ok(run.v === 1 && run.bv === 1 && Math.abs(run.ahead - goesOn(5)) < 0.35 && Math.abs(run.aside) < 0.05, 'one killed at a run does not lie on ahead');

  // ---- the server's own survivors, going about
  const from = ann.got.length;
  for (let k = 0; k < SECS * 5; k++) ann.say(60, 60), vic.say(64, 60), await sleep(200);
  const by = new Map<number, { t: number; x: number; z: number; yaw: number }[]>();
  for (const m of ann.got.slice(from)) if (m.t === 'ps') for (const s of m.s) {
    if (s[0] < NPC_FROM) continue;
    const l = by.get(s[0]) ?? by.set(s[0], []).get(s[0])!, t = s[9];
    assert.equal(typeof t, 'number', 'a row of theirs does not say when it was true');
    if (!l.length || l[l.length - 1].t !== t) l.push({ t: t as number, x: s[1], z: s[3], yaw: s[4] });
  }
  let win = 0, spin = 0, top = 0, gone = 0, moved = 0;
  const wins: number[] = [], sharp: number[] = [];
  for (const l of by.values()) {
    let v0: [number, number] | null = null, way = 0;
    for (let k = 1; k < l.length; k++) {
      const a = l[k - 1], b = l[k], dt = (b.t - a.t) / 1000, v: [number, number] = [(b.x - a.x) / dt, (b.z - a.z) / dt], s = Math.hypot(...v);
      if (dt > 0.2 || dt < 0.05) { v0 = null; continue; }
      if (s > 12) { v0 = null; continue; }
      top = Math.max(top, s);
      way += s * dt;
      spin = Math.max(spin, Math.abs(wrap(b.yaw - a.yaw)) / dt);
      if (v0) wins.push(Math.abs(s - Math.hypot(...v0)) / dt), (win = Math.max(win, wins[wins.length - 1]));
      if (v0 && s > 1 && Math.hypot(...v0) > 1) sharp.push(Math.abs(wrap(Math.atan2(v[0], v[1]) - Math.atan2(v0[0], v0[1]))));
      v0 = v;
    }
    gone += way;
    if (way > 5) moved++;
  }
  wins.sort((a, b) => a - b);
  sharp.sort((a, b) => a - b);
  const at = (l: number[], k: number) => +(l[Math.floor(l.length * k)] ?? 0).toFixed(2);
  console.log(`  ${by.size} of them, ${moved} got about, ${Math.round(gone)} m in all; top ${top.toFixed(1)} m/s; pace won or lost: ${at(wins, 0.99)} m/s2 (99 in 100), ${win.toFixed(0)} at most; turned ${spin.toFixed(1)} rad/s at most; the way gone bent in a tick ${at(sharp, 0.99)} rad (99 in 100), ${at(sharp, 0.9999)} at most`);
  const say = logged.split('\n').filter((s) => /\[npc /.test(s));
  console.log(`  said: ${say.length} lines, ${say.filter((s) => /none to/.test(s)).length} ways not found, ${say.filter((s) => /shut in/.test(s)).length} shut in`);
  assert.ok(moved >= by.size * 0.5, 'they do not get about');
  assert.ok(at(wins, 0.99) < 18, 'a pace is won or lost in a tick');
  assert.ok(spin < 11, 'one goes round on the spot in a tick');
  console.log('run-down: ok');
} catch (e) {
  failed = e;
} finally {
  server.kill();
  await sleep(300);
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* the server may still hold it */ }
}
if (failed) {
  console.error(failed, logged.slice(-800));
  process.exit(1);
}
process.exit(0);
