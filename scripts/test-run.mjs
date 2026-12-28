// What test-all.mjs and test-changed.mjs share: the list of tests, one of them run, and how long each took last time
// (kept in node_modules/.cache/zona-tests.json, for every copy of the repo).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { takeLock } from './card-lock.mjs';
import { keepWorld } from './kept-world.mjs';
import { ROOT } from './reads.mjs';

export { ROOT };
export const LOGS = path.join(os.tmpdir(), 'zona-tests');
const TIMES = path.join(ROOT, 'node_modules', '.cache', 'zona-tests.json');

/** how many seconds each test took when it last passed, by its file's name */
export const times = () => { try { return JSON.parse(fs.readFileSync(TIMES, 'utf8')); } catch { return {}; } };

/** Every test, but test/devnet.test.ts: it uses the public Solana devnet faucet and sends transactions. */
export const tests = () => fs.readdirSync(path.join(ROOT, 'test')).filter((f) => f.endsWith('.test.ts') && f !== 'devnet.test.ts').sort();

/** These need the local server's settings, which a lane's copy does not have (they are never committed). */
export const canRun = (f) => fs.existsSync(path.join(ROOT, '.env.local-server')) || !fs.readFileSync(path.join(ROOT, 'test', f), 'utf8').includes('--env-file=.env.local-server');

/** one at a time across every copy of the repo (two at once took the same ports and both hung, 2026-10-24) */
export async function ready(label) {
  await takeLock(path.join(os.tmpdir(), 'zona-tests.lock'), ROOT, label);
  fs.rmSync(LOGS, { recursive: true, force: true });
  fs.mkdirSync(LOGS, { recursive: true });
  await keepWorld();
}

const tsx = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
// (the servers they start read no baked walls: 713,000 triangles are 5 to 17 s of the processor and 143 MB each. But for
// a test that asks about the walls itself, whose server is to have them: walls-hit)
const wallsFor = (f) => (fs.readFileSync(path.join(ROOT, 'test', f), 'utf8').includes("'../server/walls'") ? {} : { WALLS: 'off' });
export const run = (f, tag = '') => new Promise((done) => {
  const t0 = Date.now(), log = fs.createWriteStream(path.join(LOGS, f.replace('.test.ts', '') + tag + '.log'));
  const p = spawn(process.execPath, [tsx, path.join('test', f)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...wallsFor(f), ...process.env } });
  let tail = '';
  const keep = (d) => { log.write(d); tail = (tail + d).slice(-1500); };
  p.stdout.on('data', keep);
  p.stderr.on('data', keep);
  p.on('close', (code) => {
    log.end();
    const s = (Date.now() - t0) / 1000;
    if (code === 0) fs.writeFileSync(TIMES, JSON.stringify({ ...times(), [f]: +s.toFixed(1) }, null, 1));
    done({ f, ok: code === 0, s, tail });
  });
});

/** the last few lines a failing test said, its stack left out */
export const lastWords = (tail) => tail.split('\n').filter((l) => l.trim() && !/^\s+at /.test(l)).slice(-6).join('\n');
