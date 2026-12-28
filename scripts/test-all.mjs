// node scripts/test-all.mjs [jobs] [name ...]: EVERY TEST (or those named), several at a time (2026-10-14). It was a shell script outside the repo,
// four at a time, with three pairs of tests that started their servers on the same ports and so failed together and
// were run again alone: about fifteen minutes. Each test now has ports of its own (checked here before anything runs),
// and the machine has cores to spare: eight at a time by default. Whatever fails is run once more alone (a test that
// leans on timing can lose a race on a busy machine); only that second result counts. Never test/devnet.test.ts: it
// uses the public Solana devnet faucet and sends transactions. Logs: <tmp>/zona-tests/<name>.log.
import fs from 'node:fs';
import path from 'node:path';
import { LOGS, ROOT, canRun, lastWords, ready, run, tests as all } from './test-run.mjs';

const JOBS = Number(process.argv[2] ?? process.env.TEST_JOBS ?? 8);
await ready('the test suite');
const named = process.argv.slice(3), asked = all().filter((f) => !named.length || named.includes(f.replace('.test.ts', '')));
const tests = asked.filter(canRun), left = asked.filter((f) => !canRun(f));
if (left.length) console.log(`left out here, they need .env.local-server (run them in the main copy): ${left.map((f) => f.replace('.test.ts', '')).join(' ')}`);

// (no two tests may listen on one port: every `NAME = 8nnn` of a test file, by file)
const ports = new Map();
for (const f of fs.readdirSync(path.join(ROOT, 'test')).filter((f) => f.endsWith('.ts'))) {
  for (const m of fs.readFileSync(path.join(ROOT, 'test', f), 'utf8').matchAll(/\b[A-Z][A-Z_]*\s*=\s*(8\d{3})\b/g)) {
    const p = Number(m[1]), had = ports.get(p);
    if (had && had !== f) { console.error(`PORT ${p} is used by both ${had} and ${f}: give one of them another`); process.exit(2); }
    ports.set(p, f);
  }
}

const t0 = Date.now();
const queue = [...tests], results = [];
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
  while (queue.length) {
    const r = await run(queue.shift());
    results.push(r);
    if (!r.ok) console.log(`  failed (to be run again alone): ${r.f}`);
  }
}));
const failing = [];
for (const r of results.filter((x) => !x.ok).sort((a, b) => a.f.localeCompare(b.f))) {
  const again = await run(r.f, '.again');
  if (again.ok) console.log(`  passes alone: ${r.f}`);
  else {
    failing.push(r.f);
    console.log(`FAILS: ${r.f}\n${lastWords(again.tail)}`);
  }
}
const slow = [...results].sort((a, b) => b.s - a.s).slice(0, 3).map((r) => `${r.f.replace('.test.ts', '')} ${Math.round(r.s)} s`).join(', ');
console.log(`SUITE: ${tests.length} files, ${failing.length} failing, ${Math.round((Date.now() - t0) / 1000)} s with ${JOBS} at a time (slowest: ${slow}); logs in ${LOGS}`);
process.exit(failing.length ? 1 : 0);
