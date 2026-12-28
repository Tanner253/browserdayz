// npx tsx scripts/crowd-check.ts [out dir] [weather]: WHAT OTHER PLAYERS LOOK LIKE ONLINE. Six stand-ins (no pages of their
// own: the lines a game would send, and nothing else) join this tree's server on a port of its own, dressed and armed each
// in their own way, stand, walk, aim, crouch, limp and lie in a row on the village street; one real page joins and takes their pictures. Needs the
// dev page on 5173. It also says how far the page's clock for the weather is from the server's.
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { F_AIM, F_CROUCH, F_GROUND, F_LIMP, F_PRONE, F_SPRINT, PROTOCOL } from '../src/net/protocol';
import { generateWorld, heightAt } from '../src/world/worldgen';

const PORT = 8196, SITE = 'http://127.0.0.1:9', out = process.argv[2] ?? 'progress/up/crowd', weather = process.argv[3] ?? 'clear';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
assert.match(readFileSync('.env.local-server', 'utf8'), /^SITE_URL=http:\/\/127\.0\.0\.1:9\s*$/m, '.env.local-server does not hold SITE_URL=http://127.0.0.1:9: not starting a server');
const world = generateWorld(), ground = (x: number, z: number) => Math.max(heightAt(world.heights, x, z), heightAt(world.surface, x, z));
const dir = mkdtempSync(path.join(os.tmpdir(), 'zona-crowd-'));
const server = spawn(process.execPath, ['--env-file=.env.local-server', path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'server/index.ts'], {
  env: { ...process.env, PORT: String(PORT), SITE_URL: SITE, DATA_DIR: dir, BOTCHECK: 'off', LINGER_S: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
});
const end = (c: ChildProcess | null) => { if (c?.pid && c.exitCode === null) spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }); };
let play: ChildProcess | null = null, logged = '', said = '';
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(sig, () => { end(play); end(server); process.exit(130); });
server.stdout!.on('data', (d) => (logged += d));
server.stderr!.on('data', (d) => (logged += d));

/** who they are: a body, clothes, what they hold and what they do */
const CAST: { body: number; gear: string[]; gun: string | null; does: 'aim' | 'walk' | 'run' | 'crouch' | 'limp' | 'prone' }[] = [
  { body: 0, gear: ['field_jacket', 'field_trousers', 'work_boots', 'patrol_cap', 'chest_rig'], gun: 'ak', does: 'aim' },
  { body: 1, gear: ['hoodie', 'jeans', 'trainers', 'beanie', 'assault_pack'], gun: 'mosin9130', does: 'walk' },
  { body: 2, gear: ['parka', 'cargo_pants', 'winter_boots', 'ushanka', 'camping_pack'], gun: 'benelli', does: 'crouch' },
  { body: 3, gear: ['tactical_jacket', 'combat_trousers', 'hiking_boots', 'helmet_k63', 'armor_vest', 'balaclava'], gun: 'ar15', does: 'run' },
  { body: 0, gear: ['flannel_shirt', 'work_trousers', 'rubber_boots'], gun: 'm9', does: 'limp' },
  { body: 1, gear: ['mountain_smock', 'mountain_trousers', 'hiking_boots', 'boonie_hat', 'soft_vest'], gun: 'sniper50', does: 'prone' },
];
const people: WebSocket[] = [];
let failed: unknown = null;
try {
  for (let k = 0; k < 1800 && !logged.includes('listening'); k++) await sleep(100);
  assert.ok(logged.includes('listening'), 'the server did not start');
  const home = { x: 20, z: 9 };
  const t0 = Date.now();
  for (const [i, who] of CAST.entries()) {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), welcome = new Promise<{ spawn: { x: number; z: number } }>((done, fail) => {
      ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'welcome') done(m); });
      ws.on('close', () => fail(new Error(`stand-in ${i} was put out`)));
      setTimeout(() => fail(new Error(`stand-in ${i} was not let in`)), 30_000);
    });
    await new Promise<void>((done, fail) => { ws.once('open', () => done()); ws.once('error', fail); });
    ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, key: `crowd-check-key-${i}-`.padEnd(40, '0'), name: `Crowd${i}`, bd: who.body }));
    const { spawn: sp } = await welcome;
    people.push(ws);
    ws.send(JSON.stringify({ t: 'gear', g: who.gear }));
    // (everybody on a server of this kind is an admin, and may be set down where they like)
    const to = { x: home.x + (i - 2.5) * 2.2, z: home.z };
    let x = to.x, z = to.z;
    void sp;
    ws.send(JSON.stringify({ t: 'chat', text: `/tp ${x} ${z}` }));
    let was = performance.now();
    setInterval(() => {
      const now = performance.now(), dt = Math.min(0.2, (now - was) / 1000), t = (now - t0 % 1) / 1000;
      was = now;
      const off = Math.hypot(to.x - x, to.z - z), pace = off > 60 ? 5 : { aim: 0, walk: 1.6, run: 5, crouch: 1, limp: 1.1, prone: 0 }[who.does];
      let yaw = Math.PI;
      if (off > 1 && (off > 6 || pace === 0)) { x += ((to.x - x) / off) * Math.min(off, 4.5 * dt); z += ((to.z - z) / off) * Math.min(off, 4.5 * dt); yaw = Math.atan2(-(to.x - x), -(to.z - z)); }
      else if (pace) { const go = Math.sin(t * (pace > 3 ? 1.4 : 0.8)) > 0 ? 1 : -1; z += go * pace * dt; yaw = go > 0 ? Math.PI : 0; }
      const flags = F_GROUND | (off < 7 ? { aim: F_AIM, walk: 0, run: F_SPRINT, crouch: F_CROUCH | F_AIM, limp: F_LIMP, prone: F_PRONE | F_AIM }[who.does] : 0);
      if (ws.readyState === 1) ws.send(JSON.stringify({ t: 's', p: [x, ground(x, z), z, yaw + 0.02 * Math.sin(t), 0.02 * Math.cos(t * 0.7), flags], w: who.gun, m: [], n: Math.round(now) }));
    }, 50).unref();
  }
  console.log('home', JSON.stringify(home), 'in', people.length);
  play = spawn(process.execPath, ['assets-src/_wf/me/play.mjs', 'scripts/crowd-look.js', out, '1600', '900', `${process.env.PAGE ?? "http://localhost:5173"}/zona?quick&server=http://127.0.0.1:${PORT}&at=${home.x},${home.z}&weather=${weather}`], {
    env: { ...process.env, PLAY_PORT: process.env.PLAY_PORT ?? '9411', PLAY_PRE: 'assets-src/_wf/me/still.js', PLAY_LOCK: '0', PLAY_LIMIT: '260' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  play.stdout!.on('data', (d) => (said += d));
  play.stderr!.on('data', (d) => (said += d));
  await new Promise<void>((r) => { play!.on('exit', () => r()); setTimeout(() => { end(play); r(); }, 330_000); });
  console.log(said.trim().slice(-1800));
  assert.match(said, /^CROWD /m, 'the page did not come up online');
} catch (e) { failed = e; }
finally {
  for (const p of people) p.removeAllListeners('close'), p.close();
  end(play);
  end(server);
  await sleep(300);
  rmSync(dir, { recursive: true, force: true });
}
if (failed) { console.error('CROWD CHECK FAILED:', failed instanceof Error ? failed.message : failed, '\n--- server log tail ---\n' + logged.slice(-1500)); process.exit(1); }
process.exit(0);
