// The server's bandits, alone on the real map with nobody playing: what they get up to in so many minutes, run as fast as
// it will go, said in lines a person can read; and the best stretches of it written down, row for row, for a film to play
// back (the owner, 2026-12-28, of the trailer: "bandits should also be in our trailer and their complex behaviors like
// teaming and looting and fighting eachother or ambushing hotzones and possible crossing paths etc").
//
//   npx tsx scripts/npc-record.ts [--mins 10] [--seed 1] [--out <folder>] [--quiet]
//
// It is server/index.ts itself, with its clock and its dice in this script's hands: none of its own loops runs, nothing
// is asked of any site (SITE_URL is an address where nothing answers), and the same seed gives the same ten minutes.
//
// A stretch is a JSON file:
//   { v: 1, kind, says, seed, at, hz: 10, ms, mid: [x, z],
//     who:    PlayerInfo[]                      each bandit there at its start, as a game is told of one by 'join'
//     frames: [ms, row[]][]                     ten a second; a row is one of 'ps': [id, x, y, z, yaw, pitch, flags, gun, mods, stamp]
//     told:   [ms, S2C][] }                     'shot', 'death', 'join', 'leave' as a game is sent them, at that many ms from its start
// so a game plays one back by handing rows and messages to what it has for the server's own.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { PlayerInfo, S2C } from '../src/net/protocol';

const arg = (name: string, or: string) => { const k = process.argv.indexOf(`--${name}`); return k < 0 ? or : process.argv[k + 1]; };
const MINS = Number(arg('mins', '10')), SEED = Number(arg('seed', '1')), OUT = arg('out', ''), QUIET = process.argv.includes('--quiet'), HZ = 10;

Object.assign(process.env, { SITE_URL: 'http://127.0.0.1:9', PORT: arg('port', '8453'), INFECTED: 'off', NPC_AWAKE: '1', NPC_LOG: '1', DATA_DIR: path.join(process.env.TEMP ?? '/tmp', `zona-npc-record-${process.pid}`) });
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

const index = await import('../server/index');
await index.wallsIn;
const { npcsTick, npcInfos, npcRows } = await import('../server/npcs');
const { npcs } = await import('../server/npc-self');
const { clients } = await import('../server/players');

// (one listener, who is nowhere: told of everything, however far off, and no player to any of them)
const told: [number, S2C][] = [];
clients.set(-1, { id: -1, alive: false, pose: [NaN, NaN, NaN, 0, 0, 0], power: {}, ws: { readyState: 1, send: (s: string) => void told.push([clock - T0, JSON.parse(s) as S2C]) } } as never);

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
    if (a && n.alive) gone.set(n.id, (gone.get(n.id) ?? 0) + Math.hypot(n.pose[0] - a[0], n.pose[2] - a[1]));
    was.set(n.id, [n.pose[0], n.pose[2]]);
  }
}

const sorted = [...cost].sort((a, b) => a - b), of = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(2);
const count = (r: RegExp) => lines.filter((l) => r.test(l)).length;
say(`\n${MINS} minutes, seed ${SEED}: ${infos.size} bandits came, ${npcs.size} there at the end; each walked ${Math.round([...gone.values()].reduce((a, b) => a + b, 0) / Math.max(1, gone.size))} m`);
say(`a tick with all of them awake: ${(cost.reduce((a, b) => a + b, 0) / cost.length).toFixed(2)} ms on the whole, ${of(0.5)} the middle one, ${of(0.99)} one in a hundred, ${of(1)} the longest`);
say(`shots ${told.filter(([, m]) => m.t === 'shot').length}, killed ${told.filter(([, m]) => m.t === 'death').length}, picked up ${count(/picked up/)}, lying by a road ${count(/lying up/)}, ways not found ${count(/a way of none/)}, shut in ${count(/shut in/)}`);
void OUT, writeFileSync;
process.exit(0);
