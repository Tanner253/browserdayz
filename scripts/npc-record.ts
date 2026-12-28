// The server's bandits, alone on the real map with nobody playing: what they get up to in so many minutes, run as fast as
// it will go, said in lines a person can read; and the best stretches of it written down, row for row, for a film to play
// back (the owner, 2026-12-28, of the trailer: "bandits should also be in our trailer and their complex behaviors like
// teaming and looting and fighting eachother or ambushing hotzones and possible crossing paths etc").
//
//   npx tsx scripts/npc-record.ts [--mins 10] [--seed 1] [--film <folder>] [--quiet]
//
// It is server/index.ts itself, with its clock and its dice in this script's hands: none of its own loops runs, nothing
// is asked of any site (SITE_URL is an address where nothing answers), and the same seed gives the same ten minutes.
//
// A stretch is a JSON file:
//   { v: 1, kind, says, seed, at, hz: 10, ms, mid: [x, z],       kind: 'crossing' | 'ambush' | 'third' | 'search'; mid: where to look
//     bands:  number[][]                      which of them go about together, whoever leads first
//     who:    PlayerInfo[]                      each bandit there at its start, as a game is told of one by 'join'
//     frames: [ms, row[]][]                     ten a second; a row is one of 'ps': [id, x, y, z, yaw, pitch, flags, gun, mods, stamp]
//     told:   [ms, S2C][] }                     'shot', 'death', 'join', 'leave' as a game is sent them, at that many ms from its start
// so a game plays one back by handing rows and messages to what it has for the server's own.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { PlayerInfo, S2C } from '../src/net/protocol';

const arg = (name: string, or: string) => { const k = process.argv.indexOf(`--${name}`); return k < 0 ? or : process.argv[k + 1]; };
const MINS = Number(arg('mins', '10')), SEED = Number(arg('seed', '1')), FILM = arg('film', ''), QUIET = process.argv.includes('--quiet'), HZ = 10;

Object.assign(process.env, { SITE_URL: 'http://127.0.0.1:9', PORT: arg('port', '8453'), INFECTED: 'off', NPC_LOG: '1', DATA_DIR: path.join(process.env.TEMP ?? '/tmp', `zona-npc-record-${process.pid}`) });
mkdirSync(process.env.DATA_DIR!, { recursive: true });

// (its dice, and its clock: a moment is what this script says it is)
let dice = SEED >>> 0;
Math.random = () => {
  dice = (dice + 0x6d2b79f5) >>> 0;
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const T0 = 1_800_000_000_000;
let clock = T0;
Date.now = () => clock;
const held = { unref: () => held, ref: () => held, hasRef: () => false, refresh: () => held };
globalThis.setInterval = (() => held) as never;

// (what it says of them, by the clock of the ten minutes; the rest of what a server says is not wanted here)
const lines: string[] = [], say = console.log.bind(console);
const stamp = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const put = (s: string) => { lines.push(`${stamp(clock - T0)} ${s}`); if (!QUIET) say(lines[lines.length - 1]); };
console.log = (...a: unknown[]) => { const s = a.slice(1).join(' '); if (/^\[(npc|party) |^an? Bandit killed/.test(s)) put(s); };

/** what the plans say of themselves as they go: a moment, and which party's */
interface Moment { ms: number; kind: string; ids: number[]; x: number; z: number; says: string }
const moments: Moment[] = [];
const index = await import('../server/index');
await index.wallsIn;
const { npcsTick, npcInfos, npcRows, faults } = await import('../server/npcs');
const { npcs } = await import('../server/npc-self');
const { NOTES } = await import('../server/npc-plans');
const { clients } = await import('../server/players');

// (one listener, who is nowhere: told of everything, however far off, and no player to any of them)
const told: [number, S2C][] = [];
clients.set(-1, { id: -1, alive: false, pose: [NaN, NaN, NaN, 0, 0, 0], power: {}, ws: { readyState: 1, send: (s: string) => void told.push([clock - T0, JSON.parse(s) as S2C]) } } as never);

NOTES.to = (kind, b, x, z, says) => void moments.push({ ms: clock - T0, kind, ids: b.all.filter((n) => n.alive).map((n) => n.id), x, z, says });
const bandOf = new Map<number, number[]>(), whole = new Map<number, number[]>();

const frames: [number, unknown[][]][] = [], infos = new Map<number, PlayerInfo>(), cost: number[] = [], gone = new Map<number, number>(), was = new Map<number, [number, number]>();
dice = SEED >>> 0;
for (let k = 0; k < MINS * 60 * HZ; k++) {
  clock += 1000 / HZ;
  const t = performance.now();
  npcsTick(clock, 1 / HZ);
  cost.push(performance.now() - t);
  for (const p of npcInfos()) if (!infos.has(p.id)) infos.set(p.id, structuredClone(p));
  frames.push([clock - T0, npcRows().map((r) => JSON.parse(r.json) as unknown[])]);
  for (const n of npcs.values()) {
    const a = was.get(n.id);
    // (all it ever was: a body cleared away is taken off the party's own list)
    const all = whole.get(n.band.id) ?? whole.set(n.band.id, []).get(n.band.id)!;
    if (!all.includes(n.id)) all.push(n.id);
    bandOf.set(n.id, all);
    if (a && n.alive) gone.set(n.id, (gone.get(n.id) ?? 0) + Math.hypot(n.pose[0] - a[0], n.pose[2] - a[1]));
    was.set(n.id, [n.pose[0], n.pose[2]]);
  }
}

const sorted = [...cost].sort((a, b) => a - b), of = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(2);
const count = (r: RegExp) => lines.filter((l) => r.test(l)).length;
say(`\n${MINS} minutes, seed ${SEED}: ${infos.size} bandits came, ${npcs.size} there at the end; each walked ${Math.round([...gone.values()].reduce((a, b) => a + b, 0) / Math.max(1, gone.size))} m`);
say(`a tick with all of them awake: ${(cost.reduce((a, b) => a + b, 0) / cost.length).toFixed(2)} ms on the whole, ${of(0.5)} the middle one, ${of(0.99)} one in a hundred, ${of(1)} the longest (at ${stamp((cost.indexOf(Math.max(...cost)) + 1) * (1000 / HZ))}; over 50 ms: ${cost.filter((c) => c > 50).length})`);
say(`shots ${told.filter(([, m]) => m.t === 'shot').length}, killed ${told.filter(([, m]) => m.t === 'death').length}, picked up ${count(/picked up/)}, lying by a road ${count(/lying up/)}, plans thought of ${NOTES.thought}, ways not found ${count(/a way of none/)}, shut in ${count(/shut in/)}`);

// ------------------------------------------------------------------ the best of it, for a film

type Row = [number, number, number, number, number, number, number, string | null, string[], number];
const places = index.world.places as { x: number; z: number; radius: number; name: string }[];
const rowsAt = (ms: number) => (frames[Math.max(0, Math.min(frames.length - 1, Math.round(ms / (1000 / HZ)) - 1))][1] as Row[]);
function cut(kind: string, from: number, to: number, x: number, z: number, says: string) {
  const a = Math.max(0, from), f = frames.filter(([ms]) => ms >= a && ms <= to) as [number, Row[]][], near = new Set<number>();
  for (const [, l] of f) for (const r of l) if (Math.hypot(r[1] - x, r[3] - z) < 160) near.add(r[0]);
  const first = rowsAt(a), who = [...near].map((id) => { const i = infos.get(id)!, r = first.find((q) => q[0] === id); return r ? { ...i, pose: r.slice(1, 7), w: r[7] ?? i.w, m: r[8], alive: !((r[6] as number) & 16) } : i; });
  // (nobody goes from one place to another in a tick on a film: a party that was shut in and set down afresh is no stretch)
  const last = new Map<number, Row>();
  for (const [, l] of f) for (const r of l) {
    const p = last.get(r[0]);
    if (p && Math.hypot(r[1] - p[1], r[3] - p[3]) > 1.5) return false;
    last.set(r[0], r);
  }
  const about = (m: S2C) => m.t === 'shot' || m.t === 'leave' ? near.has(m.id) : m.t === 'death' ? near.has(m.k.id) : m.t === 'join' ? near.has(m.p.id) && !first.some((r) => r[0] === m.p.id) : false;
  const it = {
    v: 1, kind, says, seed: SEED, at: stamp(a), hz: HZ, ms: to - a, mid: [Math.round(x), Math.round(z)],
    bands: [...new Set([...near].map((id) => JSON.stringify(bandOf.get(id))))].map((s) => JSON.parse(s) as number[]), who,
    frames: f.map(([ms, l]) => [ms - a, l.filter((r) => near.has(r[0]))]), told: told.filter(([ms, m]) => ms >= a && ms <= to && about(m)).map(([ms, m]) => [ms - a, m]),
  };
  const name = path.join(FILM, `${kind}-s${SEED}-${stamp(a).replace(':', '')}.json`);
  writeFileSync(name, JSON.stringify(it));
  say(`film: ${name} (${(to - a) / 1000} s, ${near.size} bandits, ${it.told.filter(([, m]) => (m as S2C).t === 'shot').length} shots, ${it.told.filter(([, m]) => (m as S2C).t === 'death').length} killed): ${says}`);
  return true;
}
// (without the map's walls they see and shoot through houses: no film of that)
const { WALLS } = await import('../server/walls');
if (faults.n) say(`THEIR THINKING FAILED ${faults.n} times: ${faults.last}`);
say(WALLS.on ? `walls: ${WALLS.pieces} pieces` : `NO WALLS: ${WALLS.why}${FILM ? '; no film is cut' : ''}`);
if (FILM && WALLS.on) {
  mkdirSync(FILM, { recursive: true });
  const shots = (a: number, b: number) => told.filter(([ms, m]) => m.t === 'shot' && ms >= a && ms <= b).length, two = (m: Moment) => m.ids.length > 1;
  // (two of them or more on the move, at a jog and together, for half a minute by one of the desert's places)
  const l0: { ms: number; ids: number[]; x: number; z: number; far: number; name: string }[] = [];
  for (let ms = 30000; ms < frames.length * 100 - 1000; ms += 5000) for (const ids of new Set([...bandOf.values()].map((l) => JSON.stringify(l)))) {
    const l = JSON.parse(ids) as number[], a = rowsAt(ms - 28000), b = rowsAt(ms), mid = rowsAt(ms - 14000), of = (r: Row[], id: number) => r.find((q) => q[0] === id && !(q[6] & 16)), p = of(a, l[0]), q = of(b, l[0]), r = of(mid, l[0]), s = l[1] ? of(mid, l[1]) : undefined;
    if (!p || !q || !r || !s || Math.hypot(r[1] - s[1], r[3] - s[3]) > 7) continue;
    const at = places.filter((o) => ['Karavan', 'Peski'].includes(o.name)).find((o) => Math.hypot(o.x - r[1], o.z - r[3]) < o.radius + 130), far = Math.hypot(q[1] - p[1], q[3] - p[3]);
    if (at && far > 70 && far < 150) l0.push({ ms, ids: l, x: r[1], z: r[3], far, name: at.name });
  }
  l0.sort((p, q) => q.far - p.far).some((b) => cut('crossing', b.ms - 28000, b.ms, b.x, b.z, `${b.ids.length} of them cross the desert by ${b.name}, ${Math.round(b.far)} m in 28 s`));
  const top = (l: Moment[], score: (m: Moment) => number) => l.map((m) => ({ m, s: score(m) })).sort((p, q) => q.s - p.s).map((q) => q.m);
  const sprung = top(moments.filter((m) => m.kind === 'sprung' && two(m)), (m) => shots(m.ms, m.ms + 30000) + (/party \d+ \([23]\)/.test(m.says) ? 20 : 0));
  sprung.some((m) => cut('ambush', m.ms - 25000, m.ms + 40000, m.x, m.z, m.says));
  const town = (m: Moment) => places.find((o) => o.radius >= 35 && Math.hypot(o.x - m.x, o.z - m.z) < o.radius + 40)?.name;
  const third = top(moments.filter((m) => m.kind === 'third' && town(m)), (m) => shots(m.ms - 60000, m.ms) + shots(m.ms, m.ms + 40000) * 2 + (places.some((o) => o.radius >= 60 && Math.hypot(o.x - m.x, o.z - m.z) < o.radius) ? 1000 : 0));
  third.some((m) => cut('third', m.ms - 60000, m.ms + 40000, m.x, m.z, `by ${town(m)}: ${m.says}`));
  const over = top(moments.filter((m) => m.kind === 'search' && /watch/.test(m.says) && moments.some((o) => o.kind === 'searched' && /took/.test(o.says) && o.ms > m.ms && o.ms < m.ms + 10000 && Math.hypot(o.x - m.x, o.z - m.z) < 1)), (m) => m.ids.length * 5 - shots(m.ms, m.ms + 12000));
  over.some((m) => cut('search', m.ms - 9000, m.ms + 13000, m.x, m.z, `${m.says}; ${moments.find((o) => o.kind === 'searched' && o.ms > m.ms)!.says}`));
}
process.exit(0);
