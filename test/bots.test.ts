// Connections made by a program, and what honest players paid for them (2026-10-12: "someone is attacking the
// server with bot accounts"; "people swear they only have 1 window open but then get blocked"). What has to hold:
//   - a connection whose game never says where it stands is put out, and leaves no body;
//   - a life new to the world that goes within its first minute leaves no body;
//   - a body left behind does not count as somebody playing from its address, nor hold a place on a full server;
//     somebody awake at an address still does;
//   - more hellos from one address in a minute than a game sends are turned away;
//   - where it is asked, a connection not asked for by the game's own page is not taken;
//   - where the bot check is on: nobody is in the world until they have shot its range; somebody who plays it is
//     let in, and is not asked again; a browser that says a program is driving it is not, whatever it shot;
//   - where the check that somebody is a person is set up: nobody is let in without a good slip from it, a good
//     one is asked for every time, and with the check down nobody comes in.
// The real server on ports of its own, connections over the wire. About twenty-five seconds.
//   npx tsx test/bots.test.ts

import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { PROTOCOL, type S2C } from '../src/net/protocol';
import type { Sighting } from '../src/sim/course';
import { playCourse } from './course-player';
import { blocksOf, moverAt } from '../src/sim/course';
import type { RangeLayout } from '../src/net/protocol';
import { generateWorld, heightAt } from '../src/world/worldgen';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const world = generateWorld();
let n = 0;

class Conn {
  ws!: WebSocket;
  got: S2C[] = [];
  open = false;
  closed = false;
  /** the slip the check that this is a person gave, if it is to say one */
  proof = '';
  /** what its hello says the graphics card is ('': nothing said) */
  gl = '';
  constructor(public port: number, public name: string, public ip = '', public origin = '', public key = `bots-test-key-${name}-${String(++n).padStart(20, '0')}`) {}
  /** @returns welcomed, refused (with the reason given), or not taken at all */
  async hello(): Promise<'in' | 'refused' | 'waiting' | 'range' | 'no'> {
    const headers: Record<string, string> = {};
    if (this.ip) headers['x-forwarded-for'] = this.ip;
    if (this.origin) headers.origin = this.origin;
    this.ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws`, { headers });
    this.ws.on('message', (d, bin) => !bin && this.got.push(JSON.parse(String(d)) as S2C));
    this.ws.on('close', () => (this.closed = true));
    const up = await new Promise<boolean>((done) => {
      this.ws.once('open', () => done(true));
      this.ws.once('error', () => done(false));
    });
    if (!up) return 'no';
    this.open = true;
    this.got = [];
    this.closed = false;
    this.ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, key: this.key, name: this.name, ...(this.proof ? { proof: this.proof } : {}), ...(this.gl ? { gl: this.gl } : {}) }));
    for (let k = 0; k < 100; k++) {
      if (this.got.some((m) => m.t === 'welcome')) return 'in';
      if (this.got.some((m) => m.t === 'kick')) return 'refused';
      if (this.got.some((m) => m.t === 'queue')) return 'waiting';
      if (this.got.some((m) => m.t === 'range')) return 'range';
      await sleep(50);
    }
    return 'no';
  }
  why() {
    return (this.got.find((m) => m.t === 'kick') as { reason?: string } | undefined)?.reason ?? '';
  }
  /** the key it was told to ask the check with, when it was turned away for want of it */
  asked() {
    return (this.got.find((m) => m.t === 'kick') as { captcha?: string } | undefined)?.captcha ?? '';
  }
  say(x = 20, z = 0, y = heightAt(world.heights, x, z)) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 's', p: [x, y, z, 0, 0, 8], w: null, m: [], n: Math.round(performance.now()) }));
  }
  /**
   * Plays the course it has been dealt, as somebody honest does (test/course-player.ts), in real time over the
   * wire: shown the figures only as the server shows them.
   * @param browser what its browser says of itself @returns whether it was welcomed into the world
   */
  async shoot(browser: { wd: boolean; gl: string } = { wd: false, gl: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Ti (0x00002482) Direct3D11 vs_5_0 ps_5_0, D3D11)' }): Promise<boolean> {
    const dealt = [...this.got].reverse().find((m) => m.t === 'range') as { turn: number; go: number; secs: number; lay?: RangeLayout } | undefined;
    if (!dealt) return false;
    const g = dealt.go, send = (m: unknown) => this.ws.readyState === 1 && this.ws.send(JSON.stringify(m));
    send({ t: 'renv', ...browser });
    send({ t: 'rgo', g });
    const t0 = Date.now(), r3 = (v: number) => +v.toFixed(4);
    /** the last the server showed, and when it came */
    let shown: Sighting[] = [], shownAt = 0, read = 0;
    const sightings = () => {
      for (; read < this.got.length; read++) {
        const m = this.got[read];
        if (m.t === 'rfig') {
          shown = m.f as Sighting[];
          shownAt = Date.now();
        }
      }
      return Date.now() - shownAt < 300 ? shown : [];
    };
    await playCourse(dealt.turn, dealt.secs, {
      seen: (ms, x, y, z, yaw, pitch) => send({ t: 'r', p: [r3(x), r3(y), r3(z), r3(yaw), r3(pitch)], n: ms, g }),
      shot: (ms, o, d) => send({ t: 'rs', o, d, n: ms, g }),
      shown: () => sightings(),
      down: () => new Set(this.got.flatMap((m) => (m.t === 'rhit' ? [m.i] : []))),
      done: () => this.closed || this.got.some((m) => m.t === 'rpass' || m.t === 'welcome' || m.t === 'kick'),
      until: async (ms) => {
        await sleep(Math.max(0, t0 + ms - Date.now()));
      },
    }, { layout: dealt.lay && { flip: dealt.lay.flip, blocks: blocksOf(dealt.lay.shift), civ: dealt.lay.civ, mover: (ms) => moverAt({ mover: dealt.lay!.mover }, ms) } });
    for (let k = 0; k < 40 && !this.closed && !this.got.some((m) => m.t === 'welcome' || m.t === 'kick'); k++) await sleep(50);
    return this.got.some((m) => m.t === 'welcome');
  }
  /** says where it is for a while, as a game does */
  async play(ms: number, x = 20, z = 0) {
    for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
      this.say(x, z);
      await sleep(100);
    }
  }
  leave() {
    this.ws.terminate();
  }
}

const dirs: string[] = [], servers: ChildProcess[] = [];
async function server(port: number, env: Record<string, string>) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'zona-bots-'));
  dirs.push(dir);
  // (the site it would report a cash-in to is nowhere: nothing in this test is paid, and nothing may be)
  const s = spawn(process.execPath, [path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'server/index.ts'], {
    env: { ...process.env, PORT: String(port), SITE_URL: 'http://127.0.0.1:9', DATA_DIR: dir, INFECTED: 'off', CHECKS: 'watch', RENDER: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  servers.push(s);
  let logged = '';
  s.stdout!.on('data', (d) => (logged += d));
  s.stderr!.on('data', (d) => (logged += d));
  for (let k = 0; k < 1800 && !logged.includes('listening'); k++) await sleep(100);
  assert.ok(logged.includes('listening'), `the server did not start:\n${logged.slice(-600)}`);
  return { health: async () => (await (await fetch(`http://127.0.0.1:${port}/healthz`)).json()) as { players: number; asleep: number; unspoken: number; turned: Record<string, number> }, log: () => logged };
}

let checks = 0, failed: unknown = null;
const ok = (what: string) => {
  checks++;
  console.log(`  ok  ${what}`);
};
try {
  // ---- a body is left after two seconds in the world here, and a game that says nothing goes after three
  const A = 8161;
  // (one to an address, said here: a server lets in any number since 2026-11-06, the owner's word for a gaming café)
  const a = await server(A, { FRESH_S: '2', NEVER_SPOKE_S: '3', MAX_PLAYERS: '2', HELLOS_A_MINUTE: '6', PER_ADDRESS: '1' });

  // a connection that never says where it stands: put out, and no body
  {
    const bot = new Conn(A, 'Mute', '8.8.4.1');
    assert.equal(await bot.hello(), 'in');
    assert.equal((await a.health()).unspoken, 1, 'somebody who has said nothing is not counted as such');
    await sleep(5000);
    assert.ok(bot.closed, 'a connection that never said where it stood was left in the world');
    assert.match(bot.why(), /did not start/, 'it was not told why');
    const h = await a.health();
    assert.deepEqual([h.players, h.asleep], [0, 0], `it left something behind: ${JSON.stringify(h)}`);
    assert.equal(h.turned.silent, 1);
    ok('a connection whose game never says where it stands is put out, and leaves no body');
  }

  // new to the world and gone at once: no body
  {
    const quick = new Conn(A, 'Quick', '8.8.4.2');
    assert.equal(await quick.hello(), 'in');
    await quick.play(600);
    quick.leave();
    await sleep(700);
    const h = await a.health();
    assert.deepEqual([h.players, h.asleep], [0, 0], `somebody new who went at once left a body: ${JSON.stringify(h)}`);
    ok('a life new to the world that goes within its first while leaves no body');
  }

  // somebody who played leaves a body; it does not hold their address against another key, nor a place on a full server
  {
    const ann = new Conn(A, 'Ann', '8.8.4.3');
    assert.equal(await ann.hello(), 'in');
    const twin = new Conn(A, 'Twin', '8.8.4.3');
    void ann.play(1200);
    assert.equal(await twin.hello(), 'refused', 'two awake at one address were both let in');
    assert.match(twin.why(), /already playing from your connection/);
    await ann.play(2600);
    ann.leave();
    await sleep(700);
    let h = await a.health();
    assert.deepEqual([h.players, h.asleep], [0, 1], `somebody who had played left no body: ${JSON.stringify(h)}`);
    // (the same person, as far as the server can tell, in another browser: let in)
    const again = new Conn(A, 'AnnAgain', '8.8.4.3');
    assert.equal(await again.hello(), 'in', `kept out by a body left behind at their own address: ${again.why()}`);
    void again.play(4000);
    // (a server of two places: one awake, one body. The second place is free.)
    const other = new Conn(A, 'Other', '8.8.4.9');
    assert.equal(await other.hello(), 'in', 'a body left behind held a place on a full server');
    void other.play(3000);
    await sleep(300);
    h = await a.health();
    assert.deepEqual([h.players, h.asleep], [2, 1], JSON.stringify(h));
    // (and now it IS full: the next waits in line)
    const third = new Conn(A, 'Third', '8.8.4.10');
    assert.equal(await third.hello(), 'waiting', 'a third was let into a server of two places');
    third.leave();
    again.leave();
    other.leave();
    ok('a body left behind holds neither its address nor a place; somebody awake holds both');
  }

  // hellos by the dozen from one address
  {
    const out: string[] = [];
    for (let k = 0; k < 9; k++) {
      const c = new Conn(A, `Flood${k}`, '8.8.4.20', '', `bots-test-key-flood-00000000000000000000`);
      out.push(await c.hello());
      c.leave();
      await sleep(60);
    }
    assert.ok(out.slice(0, 6).every((r) => r === 'in'), `an honest few were turned away: ${out.join(' ')}`);
    assert.ok(out.slice(6).every((r) => r === 'refused'), `the flood was let in: ${out.join(' ')}`);
    assert.ok((await a.health()).turned.flood >= 3);
    ok('more hellos from one address in a minute than a game sends are turned away');
  }

  // ---- where it is asked whose page a connection is asked for from
  const B = 8162;
  const b = await server(B, { ORIGINS: 'game.example' });
  {
    assert.equal(await new Conn(B, 'NoPage', '8.8.5.1').hello(), 'no', 'a connection from no page at all was taken');
    assert.equal(await new Conn(B, 'Elsewhere', '8.8.5.2', 'https://evil.example').hello(), 'no', 'a connection from another page was taken');
    const real = new Conn(B, 'Real', '8.8.5.3', 'https://www.game.example');
    assert.equal(await real.hello(), 'in', 'the game\'s own page was turned away');
    real.leave();
    assert.equal((await b.health()).turned.origin, 2);
    ok('a connection not asked for by the game\'s own page is not taken');
  }

  // ---- enforcing: flagged so many times, and out
  const C = 8163;
  const c = await server(C, { CHECKS: 'enforce', FLAGS_OUT: '5' });
  {
    const leaper = new Conn(C, 'Leaper', '8.8.6.1');
    assert.equal(await leaper.hello(), 'in');
    await leaper.play(3200);
    // (across the map in one step, said eight times: each is refused and written down)
    for (let k = 0; k < 8 && !leaper.closed; k++) {
      leaper.say(320, 0);
      await sleep(120);
    }
    await sleep(400);
    assert.ok(leaper.closed, `somebody flagged five times and more was left in:\n${c.log().slice(-400)}`);
    assert.match(leaper.why(), /could not make sense of what your game told it/);
    assert.equal((await c.health()).turned.flags, 1);
    // (back in, and at it again: the second time within the hour they are kept off)
    assert.equal(await leaper.hello(), 'in', 'somebody put out once could not come back');
    await leaper.play(3200);
    for (let k = 0; k < 8 && !leaper.closed; k++) {
      leaper.say(320, 0);
      await sleep(120);
    }
    await sleep(400);
    assert.ok(leaper.closed, 'flagged five times again, and left in');
    assert.equal(await leaper.hello(), 'refused', 'somebody put out twice in an hour was let straight back in');
    assert.match(leaper.why(), /kept off/);
    ok('enforcing, somebody the checks have flagged so many times is put out; twice in an hour, and they are kept off');
  }

  // ---- the bot check: nobody in the world until its range is shot
  const E = 8166;
  const e = await server(E, { BOTCHECK: 'on' });
  {
    const health = async () => (await e.health()) as unknown as { players: number; botcheck: boolean; ranges: { dealt: number; passed: number; on: number } };
    assert.equal((await health()).botcheck, true);
    // (what the programs of 2026-10-12 did: say hello, and stand there)
    const idle = new Conn(E, 'JoinsAndStands', '8.8.8.1');
    assert.equal(await idle.hello(), 'range', 'somebody was let in, or turned away, without being dealt a range');
    await sleep(2500);
    let h = await health();
    assert.deepEqual([h.players, h.ranges.on], [0, 1], `somebody on the range is in the world: ${JSON.stringify(h)}`);
    assert.ok(!idle.got.some((m) => m.t === 'welcome'), 'somebody who shot nothing was welcomed');
    idle.leave();
    // somebody who plays it
    const ann = new Conn(E, 'Ann', '8.8.8.2');
    assert.equal(await ann.hello(), 'range');
    assert.ok(await ann.shoot(), `somebody who played the range honestly was not let in: ${ann.why()}\n${e.log().slice(-500)}`);
    await ann.play(400);
    h = await health();
    assert.equal(h.players, 1);
    assert.equal(h.ranges.passed, 1);
    ann.leave();
    await sleep(400);
    // (and is not asked again, coming back from the same place)
    assert.equal(await ann.hello(), 'in', 'somebody who had passed was dealt the range again');
    ann.leave();
    // (but under another name from the same game and place, it is the course again: 2026-10-18, "ksm3595872", "ksm3595873" ...)
    await sleep(400);
    const renamed = new Conn(E, 'Ann2', '8.8.8.2', '', ann.key);
    assert.equal(await renamed.hello(), 'range', 'a pass held for a new name');
    renamed.leave();
    // a graphics name no browser gives is turned away at the door (2026-10-18: "NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0")
    const fake = new Conn(E, 'Fake', '8.8.8.7');
    fake.gl = 'NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0';
    assert.equal(await fake.hello(), 'refused', 'a graphics name no browser gives was let at the course');
    assert.match(e.log(), /Fake is not let in: a graphics name no browser gives/);
    fake.gl = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)';
    const real = new Conn(E, 'Real', '8.8.8.8');
    real.gl = fake.gl;
    assert.equal(await real.hello(), 'range', "a real browser's graphics name was turned away");
    real.leave();
    // the same shooting, in a browser that says a program is driving it
    const driven = new Conn(E, 'Driven', '8.8.8.3');
    assert.equal(await driven.hello(), 'range');
    assert.ok(!(await driven.shoot({ wd: true, gl: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Ti (0x00002482) Direct3D11 vs_5_0 ps_5_0, D3D11)' })), 'a browser driven by a program was let in');
    assert.match(driven.why(), /driven by a program/);
    // and one that names a Windows card without its id, as every one of the swarm of 2026-10-16 did (a real Chrome
    // on Windows always names it: "RTX 3060 (0x00002504) Direct3D11")
    const typed = new Conn(E, 'Typed', '8.8.8.6');
    assert.equal(await typed.hello(), 'range');
    assert.ok(!(await typed.shoot({ wd: false, gl: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' })), 'a browser naming a card without its id was let in');
    assert.match(typed.why(), /names one that is not there/);
    assert.match(e.log(), /Typed shot the course, in a browser that draws with "[^"]*", a Windows card named without its id: turned away/);
    // and one that draws with no graphics card, as a browser on a rented server does
    const blind = new Conn(E, 'Blind', '8.8.8.4');
    assert.equal(await blind.hello(), 'range');
    assert.ok(!(await blind.shoot({ wd: false, gl: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)' })), 'a browser with no graphics card was let in');
    // and a phone, eighteen seconds building the range before it says it stands (2026-10-14: "Mobile users are
    // unable to play and pass the bot check we made"; past fifteen it was judged from the dealing, and failed)
    const phone = new Conn(E, 'Phone', '8.8.8.5');
    assert.equal(await phone.hello(), 'range');
    await sleep(18_000);
    assert.ok(await phone.shoot(), `a phone slow to build the range was not let in: ${phone.why()}\n${e.log().slice(-600)}`);
    phone.leave();
    ok('the bot check: nobody in the world until its range is shot; who shoots it is in, and not asked again; not a browser a program drives; a phone slow to build it is in');
  }

  // ---- and whoever has just passed it is not put off for still being where the range was (2026-10-13: "this person
  // was wrongfully banned". The range is four hundred metres up, and a game went on saying it was there while it put
  // its world together: held in the air twelve seconds, put off, the range again, the same again, kept off six hours.)
  {
    const F = 8168;
    const f = await server(F, { BOTCHECK: 'on', CHECKS: 'enforce' });
    const zoe = new Conn(F, 'Zoe', '8.8.9.1');
    assert.equal(await zoe.hello(), 'range');
    assert.ok(await zoe.shoot(), `somebody who played the range honestly was not let in: ${zoe.why()}`);
    // sixteen seconds of saying she is where the range was: longer than the twelve that put somebody off
    for (const t0 = Date.now(); Date.now() - t0 < 16_000; ) {
      zoe.say(0, 0, 410);
      await sleep(100);
    }
    await sleep(300);
    assert.ok(!zoe.closed && !zoe.got.some((m) => m.t === 'kick'), `somebody who had just passed the range was put off for being where it was: ${zoe.why()}`);
    assert.ok(!/\[check[^\n]*Zoe/.test(f.log()), `she was written down for it:\n${f.log().split('\n').filter((l) => l.includes('Zoe')).join('\n')}`);
    zoe.leave();
    ok('whoever has just passed the range is not written down, or put off, for saying they are still where it stood: sixteen seconds of it');
  }

  // ---- where the check that somebody is a person is set up (the one asked is a stand-in here, and says yes to one slip)
  const D = 8164, CHECK = 8165;
  const asked: string[] = [];
  const standIn = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const q = new URLSearchParams(body);
      asked.push(q.get('response') ?? '');
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ success: q.get('secret') === 'not-a-real-secret' && q.get('response') === 'good-slip' }));
    });
  });
  await new Promise<void>((done) => standIn.listen(CHECK, '127.0.0.1', done));
  const d = await server(D, { TURNSTILE_SITEKEY: 'site-key-for-the-test', TURNSTILE_SECRET: 'not-a-real-secret', TURNSTILE_VERIFY_URL: `http://127.0.0.1:${CHECK}/siteverify` });
  try {
    assert.equal(((await d.health()) as unknown as { captcha: boolean }).captcha, true);
    const pat = new Conn(D, 'Pat', '8.8.7.1');
    assert.equal(await pat.hello(), 'refused', 'somebody with no slip was let in');
    assert.equal(pat.asked(), 'site-key-for-the-test', 'they were not told what to ask the check with');
    assert.equal(asked.length, 0, 'the check was asked about nothing');
    pat.proof = 'made-up';
    assert.equal(await pat.hello(), 'refused', 'a slip that is not good was taken');
    assert.match(pat.why(), /did not pass/);
    pat.proof = 'good-slip';
    assert.equal(await pat.hello(), 'in', `a good slip was not taken: ${pat.why()}`);
    await pat.play(400);
    pat.leave();
    await sleep(300);
    // (the same game at the same address a moment later, with no slip: asked again, every time)
    pat.proof = '';
    assert.equal(await pat.hello(), 'refused', 'somebody who had passed once was let in again with no slip');
    assert.equal(pat.asked(), 'site-key-for-the-test');
    assert.deepEqual(asked, ['made-up', 'good-slip'], 'the check was asked about no slip at all');
    assert.equal(((await d.health()) as unknown as { captchaKey: string }).captchaKey, 'site-key-for-the-test', 'the key to ask the check with is not said');
    const says = ((await d.health()) as unknown as { captchaSays: { passed: number; failed: number; unreachable: number } }).captchaSays;
    assert.deepEqual([says.passed, says.failed, says.unreachable], [1, 1, 0], JSON.stringify(says));
    // (the check cannot be reached: nobody new comes in, and they are told to try again)
    await new Promise<void>((done) => standIn.close(() => done()));
    const quinn = new Conn(D, 'Quinn', '8.8.7.3');
    quinn.proof = 'whatever';
    assert.equal(await quinn.hello(), 'refused', 'somebody came in with the check down');
    assert.match(quinn.why(), /could not be confirmed/);
    assert.equal(quinn.asked(), 'site-key-for-the-test');
    ok('with the check set up: no way in without a good slip, every time; and nobody in with the check down');
  } finally {
    standIn.close();
  }
} catch (e) {
  failed = e;
} finally {
  for (const s of servers) s.kill();
  await sleep(300);
  for (const d of dirs) try { rmSync(d, { recursive: true, force: true }); } catch { /* still letting go */ }
}
if (failed) {
  console.error(failed);
  process.exit(1);
}
console.log(`\n${checks} checks passed`);
process.exit(0);
