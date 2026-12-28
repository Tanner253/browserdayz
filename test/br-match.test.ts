// The battle royale's server (arena/br/match.ts, in arena/server.ts): four players find a duo lobby, vote it to start,
// are flown over the map and jump, one takes a gun off the ground, a foe is knocked and got up again by their teammate,
// then both foes fall and the match is won. The real server is started on a port of its own.   npx tsx test/br-match.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import WebSocket from 'ws';
import { ARCADE } from '../src/core/arcade';
import { PROTOCOL } from '../src/net/protocol';
import { generateWorld, heightAt } from '../src/world/worldgen';
import { MAPS, kindOf, type Ground } from '../arena/br/rules';

// (put away with the Arena, 2026-12-27, and its Kamenka is the town as it stood before it was rebuilt: run again when they are brought back)
if (!ARCADE) {
  console.log('br-match: the battle royale is put away (src/core/arcade.ts), not run');
  process.exit(0);
}

const PORT = 8303;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const world = generateWorld();
const g = (x: number, z: number) => heightAt(world.surface, x, z);

type M = Record<string, unknown> & { t: string; k?: string };
class Player {
  ws!: WebSocket;
  got: M[] = [];
  id = 0;
  pose: number[] = [0, 0, 0, 0, 0, 0];
  constructor(public name: string) {}
  async open(q: string) {
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/${q}`);
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as M;
      if (m.t === 'welcome') this.id = m.you as number;
      this.got.push(m);
    });
    await new Promise<void>((done, fail) => { this.ws.once('open', () => done()); this.ws.once('error', fail); });
    this.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, key: `br-test-${this.name}`.padEnd(40, '0'), name: this.name }));
  }
  async until(t: string, k: string | null, ms = 8000, also: (m: M) => boolean = () => true) {
    for (let n = 0; n < ms / 50; n++) {
      const m = [...this.got].reverse().find((x) => x.t === t && (!k || x.k === k) && also(x));
      if (m) return m;
      await sleep(50);
    }
    throw new Error(`${this.name} never heard ${t}${k ? '/' + k : ''}`);
  }
  br(m: Record<string, unknown>) { this.ws.send(JSON.stringify({ t: 'br', ...m })); }
  /** down out of the sky onto (x, z): a pose high over it first, then on the ground */
  async land(x: number, z: number) {
    this.ws.send(JSON.stringify({ t: 's', p: [x, g(x, z) + 60, z, 0, 0, 0], w: null, m: [] }));
    await sleep(80);
    this.pose = [x, g(x, z), z, 0, 0, 8];
    this.ws.send(JSON.stringify({ t: 's', p: this.pose, w: null, m: [] }));
    await sleep(80);
  }
  shootAt(o: Player, w: string) {
    const eye = [this.pose[0], this.pose[1] + 1.6, this.pose[2]], chest = [o.pose[0], o.pose[1] + 1.25, o.pose[2]];
    this.ws.send(JSON.stringify({ t: 'shot', o: eye, d: chest.map((v, i) => v - eye[i]), w, sup: false }));
  }
}

const server = spawn(process.execPath, [path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'arena/server.ts'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
let logged = '';
server.stdout!.on('data', (d) => (logged += d));
server.stderr!.on('data', (d) => (logged += d));
let n = 0;
const ok = (name: string) => { n++; console.log('  ok  ' + name); };
try {
  for (let k = 0; k < 1500 && !logged.includes('listening'); k++) await sleep(100);
  assert.ok(logged.includes("battle royale's ground is ready"), `the battle royale did not start:\n${logged.slice(-1200)}`);

  const [a1, a2, b1, b2] = ['Ann', 'Abe', 'Bea', 'Bob'].map((s) => new Player(s));
  // (three come in at /battleroyale, one where pages from before asked: /arena?w=br)
  for (const p of [a1, a2, b1, b2]) {
    await p.open(p === b2 ? 'arena?w=br&size=2&kills=2&loadout=find' : 'battleroyale?size=2&kills=2&loadout=find');
    await p.until('welcome', null);
  }
  const lob = await b2.until('br', 'lobby', 4000, (m) => m.have === 4);
  assert.equal(lob.need, 3);
  ok(logged.match(/\[br\] Kamenka ready in .*/)![0]);
  const list = (await (await fetch(`http://127.0.0.1:${PORT}/battleroyale/lobbies`)).json()) as { lobbies: { have: number }[] };
  assert.equal(list.lobbies[0].have, 4);
  ok('four in one duo lobby, listed; three votes of four needed');

  for (const p of [a1, a2, b1]) p.br({ k: 'vote', yes: true });
  await a1.until('br', 'lobby', 3000, (m) => (m.at as number) > 0);
  ok('the vote passed: the count is on');
  const plane = await a1.until('br', 'plane', 15000);
  await a1.until('br', 'zone', 2000);
  const loot = (await a1.until('br', 'loot', 2000, (m) => !!m.all)).add as Ground[];
  assert.ok(loot.length > 200, `only ${loot.length} things on the ground`);
  await sleep(300);
  const jeeps = a2.got.filter((m) => m.t === 'v+').map((m) => m.v as { i: number; s: number[] });
  assert.ok(jeeps.length > 0, 'no jeeps on the map');
  await a2.land(jeeps[0].s[0] + 1.5, jeeps[0].s[2]);
  a2.ws.send(JSON.stringify({ t: 'vin', i: jeeps[0].i, seat: 0 }));
  const seat = await b1.until('vseat', null, 3000);
  assert.equal((seat.seats as number[])[0], a2.id);
  a2.ws.send(JSON.stringify({ t: 'vout' }));
  ok(`${jeeps.length} jeeps stand on the map; ${a2.name} got in at the wheel and out again`);
  ok(`the plane flies (${(plane.a as number[]).map(Math.round)} to ${(plane.b as number[]).map(Math.round)}), the circle is set, ${loot.length} things lie on the map`);

  // a gun in the open, and everybody down beside it
  const gun = loot.find((x) => x.item && kindOf(x.item.id) === 'gun' && Math.abs(x.y - g(x.x, x.z)) < 0.2 && Math.abs(g(x.x + 9, x.z) - g(x.x, x.z)) < 1.5)!;
  assert.ok(gun, 'no gun lies in the open');
  // (out of the plane once it is over the map, and not before: the server refuses a jump over the gas)
  const pl = plane as unknown as { a: number[]; b: number[]; t0: number; speed: number; now: number }, off = pl.now - Date.now();
  const over = () => {
    const L = Math.hypot(pl.b[0] - pl.a[0], pl.b[1] - pl.a[1]), s = Math.max(0, ((Date.now() + off - pl.t0) / 1000) * pl.speed);
    const x = pl.a[0] + ((pl.b[0] - pl.a[0]) / L) * s, z = pl.a[1] + ((pl.b[1] - pl.a[1]) / L) * s, m = MAPS[2];
    return x > m.x0 + 20 && x < m.x1 - 20 && z > m.z0 + 20 && z < m.z1 - 20;
  };
  a1.br({ k: 'jump' });
  for (let k = 0; k < 400 && !over(); k++) await sleep(100);
  assert.ok(over(), 'the plane never came over the map');
  for (const p of [a1, a2, b1, b2]) p.br({ k: 'jump' });
  ok('out of the plane once it is over the map (a jump before that is refused)');
  await a1.land(gun.x, gun.z);
  await a2.land(gun.x - 5, gun.z);
  await b1.land(gun.x + 8, gun.z);
  await b2.land(gun.x + 9.5, gun.z);
  a1.br({ k: 'take', id: gun.id, slot: 1 });
  const mine = await a1.until('br', 'me', 3000, (m) => (m.slots as ({ id: string } | null)[]).some((s) => s?.id === gun.item!.id));
  ok(`${a1.name} took the ${gun.item!.id} off the ground: slots ${(mine.slots as ({ id: string } | null)[]).map((s) => s?.id ?? '-').join(' ')}`);

  // (the fight is held 40 m up, clear of every wall, rock and trunk the server now has: a body in the air is taken at its word)
  for (const p of [a1, b1, b2]) {
    p.pose = [p.pose[0], p.pose[1] + 40, p.pose[2], 0, 0, 8];
    p.ws.send(JSON.stringify({ t: 's', p: p.pose, w: null, m: [] }));
  }
  await sleep(150);
  const w = gun.item!.id;
  const fire = async (at: Player, until: () => boolean, most = 60) => {
    for (let k = 0; k < most && !until(); k++) { a1.shootAt(at, w); await sleep(900); }
  };
  const knocked = () => b1.got.some((m) => m.t === 'br' && m.k === 'me' && m.knocked);
  await fire(b1, knocked);
  assert.ok(knocked(), `${b1.name} was never knocked`);
  ok(`${b1.name} is knocked (a teammate still stands)`);

  b2.pose = [b1.pose[0] + 1.2, b1.pose[1], b1.pose[2], 0, 0, 8];
  b2.ws.send(JSON.stringify({ t: 's', p: b2.pose, w: null, m: [] }));
  b2.br({ k: 'rev', id: b1.id, on: true });
  const keep = setInterval(() => b2.ws.send(JSON.stringify({ t: 's', p: b2.pose, w: null, m: [] })), 200);
  await b1.until('hp', null, 14000, (m) => m.health === 30);
  clearInterval(keep);
  ok(`${b2.name} stood over ${b1.name} for 10 s and got them up with 30`);

  const dead = (p: Player) => () => p.got.some((m) => m.t === 'kill' && m.who === p.name);
  await fire(b1, dead(b1), 80);
  await fire(b2, dead(b2), 80);
  const won = await a1.until('br', 'over', 5000).catch((e) => {
    const last = (p: Player) => JSON.stringify([...p.got].reverse().find((m) => m.t === 'br' && m.k === 'me'))?.slice(0, 300);
    throw new Error(`${e.message}; ${a1.name} landed ${a1.got.filter((m) => m.t === 'hitok').length} hits; kills heard: ${a1.got.filter((m) => m.t === 'kill').map((m) => m.who).join(', ')}; ${b1.name}: ${last(b1)}; ${b2.name}: ${last(b2)}`);
  });
  assert.deepEqual([...(won.winners as string[])].sort(), ['Abe', 'Ann']);
  const place = (await b1.until('br', 'out', 1000)).place;
  assert.equal(place, 2);
  ok(`both foes out (placed ${place}); won by ${(won.winners as string[]).join(' & ')}`);

  const board = (await (await fetch(`http://127.0.0.1:${PORT}/battleroyale/board`)).json()) as { players: { name: string; wins: number; kills: number }[] };
  const ann = board.players.find((s) => s.name === 'Ann')!;
  assert.ok(ann.wins === 1 && ann.kills === 2, JSON.stringify(ann));
  ok(`the board: Ann 1 win, ${ann.kills} kills`);
  // the walls the server has (boxes made of the game's own: arena/br/solids.ts): a ray at chest height through the middle
  // of every house of Kamenka's map is stopped
  const RAPIER = (await import('@dimforge/rapier3d-compat')).default;
  await RAPIER.init();
  const { readFileSync } = await import('node:fs');
  const { addSolids, readSolids } = await import('../arena/br/solids');
  const pw = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addSolids(RAPIER, pw, readSolids(readFileSync('arena/br/solids/village.bin.gz')));
  pw.step();
  const houses = world.buildings.filter((h) => h.x > -700 && h.x < 720 && h.z > -700 && h.z < 720);
  const stopped = houses.filter((h) => {
    const y = g(h.x, h.z) + 1.5, hit = pw.castRay(new RAPIER.Ray({ x: h.x - 40, y, z: h.z }, { x: 1, y: 0, z: 0 }), 40, true);
    return !!hit;
  }).length;
  assert.ok(stopped / houses.length > 0.85, `${stopped} of ${houses.length}`);
  ok(`the server's walls: a shot through the middle of ${stopped} of ${houses.length} buildings of Kamenka's map is stopped`);
  console.log(`br-match: ${n} checks passed`);
} catch (e) {
  console.error(e, '\n--- server ---\n' + logged.slice(-2000));
  process.exitCode = 1;
} finally {
  server.kill();
  process.exit();
}
