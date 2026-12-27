// node scripts/test-changed.mjs [commit] [--all] [--list]: THE TESTS A CHANGE TOUCHES, AND NO OTHERS (2026-12-27).
// What changed since the commit (HEAD when none is said, so the work not committed yet; `battle-royale` for a lane's
// whole work) is looked for in what each test reads: its imports, and theirs, and any file it names (a server it
// starts, a source it reads). Run, one at a time: the tests that import a changed file themselves or share its name
// (server/custody.ts: tag-custody), and, when the change is in what a server is made of, the quickest test that starts
// one. The rest that could reach it, mostly the sixty that start a whole server, are counted and left: --all runs them
// too, and any that took over two minutes when it last passed. --list only says which, how near and how long each took.
// test-all.mjs, before a release, runs everything.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, canRun, lastWords, ready, run, tests, times } from './test-run.mjs';

const args = process.argv.slice(2), since = args.find((a) => !a.startsWith('--')) ?? 'HEAD';
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
// (since the two parted: what the other branch has done meanwhile is not this one's change)
const base = since === 'HEAD' ? 'HEAD' : git('merge-base', since, 'HEAD')[0];
const changed = new Set([...git('diff', '--name-only', base), ...git('ls-files', '--others', '--exclude-standard')].filter((f) => !/\.(md|html|png|jpg|webp)$/.test(f)));
if (!changed.size) { console.log(`nothing changed since ${since}`); process.exit(0); }

const known = new Map();
/** the files a file reads: imported (a type alone changes nothing that runs), or named from the repo's root */
function reads(f) {
  if (known.has(f)) return known.get(f);
  const out = new Set();
  known.set(f, out);
  if (!/\.(ts|mts|mjs|js)$/.test(f) || !fs.existsSync(path.join(ROOT, f))) return out;
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^import type [^;]*;/gm, '');
  const add = (p) => { const q = [p, `${p}.ts`, p.replace(/\.js$/, '.ts'), `${p}/index.ts`].find((q) => fs.statSync(path.join(ROOT, q), { throwIfNoEntry: false })?.isFile()); if (q) out.add(q); };
  for (const m of text.matchAll(/(?:from\s*|import\s*\(?\s*|new URL\(\s*)['"`](\.{1,2}\/[^'"`?]+)/g)) add(path.posix.join(path.posix.dirname(f), m[1]));
  for (const m of text.matchAll(/['"`]((?:src|server|api|arena|scripts|public|test)\/[\w./-]+\.\w+)['"`]/g)) if (f.startsWith('test/')) add(m[1]);
  return out;
}
/** how many steps from a test to the nearest changed file, and which that is */
function near(test) {
  let ring = [test];
  const seen = new Set(ring);
  for (let step = 0; ring.length; step++) {
    const hit = ring.find((f) => changed.has(f));
    if (hit) return { step, hit };
    ring = ring.flatMap((f) => [...reads(f)]).filter((f) => !seen.has(f) && seen.add(f));
  }
  return null;
}

const took = times();
const found = tests().map((f) => ({ f, ...near(`test/${f}`) })).filter((t) => t.hit).sort((a, b) => a.step - b.step || (took[a.f] ?? 60) - (took[b.f] ?? 60));
const words = (f) => path.basename(f).replace(/\..*$/, '').split('-').filter((w) => w.length > 3 && w !== 'index');
const named = new Set([...changed].filter((f) => !f.startsWith('scripts/')).flatMap(words));
const mine = found.filter((t) => args.includes('--all') || t.step <= 1 || words(t.f).some((w) => named.has(w)));
const boots = (t) => [...reads(`test/${t.f}`)].includes('server/index.ts');
const first = found.filter((t) => boots(t) && canRun(t.f)).sort((a, b) => (took[a.f] ?? 60) - (took[b.f] ?? 60))[0];
if (first && !mine.some((t) => boots(t) && canRun(t.f))) mine.push(first);
const say = (t) => `${t.f.replace('.test.ts', '').padEnd(22)} ${took[t.f] ? `${took[t.f]} s`.padStart(8) : '       ?'}  ${t.step} from ${t.hit}`;
console.log(`${changed.size} files changed since ${since}; ${mine.length} tests in reach${found.length > mine.length ? `, ${found.length - mine.length} further off left out (--all)` : ''}`);
if (args.includes('--list')) { for (const t of found) console.log(`${mine.includes(t) ? ' ' : '-'} ${say(t)}`); process.exit(0); }
if (!mine.length) process.exit(0);

await ready('these tests');
let bad = 0;
for (const t of mine) {
  if (took[t.f] > 120 && !args.includes('--all')) { console.log(`long  ${say(t)}  (--all runs it)`); continue; }
  if (!canRun(t.f)) { console.log(`skip  ${say(t)}  (needs .env.local-server: run it in the main copy)`); continue; }
  const r = await run(t.f);
  console.log(`${r.ok ? 'ok   ' : 'FAIL '} ${say(t)}`);
  if (!r.ok) { bad++; console.log(lastWords(r.tail)); }
}
process.exit(bad ? 1 : 0);
