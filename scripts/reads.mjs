// Which files a file reads, by its own words: for whoever asks what a change can touch (test-changed.mjs, ship-check.mjs)
// or what a thing is made from (kept-world.mjs). By pattern, not by compiler: the whole tree in under a second.
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
const known = new Map();

/** the files `f` (from the repo's root) imports (a type alone changes nothing that runs), and, in a test, the ones it names */
export function reads(f) {
  if (known.has(f)) return known.get(f);
  const out = new Set();
  known.set(f, out);
  if (!/\.(ts|mts|mjs|js)$/.test(f) || !fs.existsSync(path.join(ROOT, f))) return out;
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^(import|export) type [^;]*;/gm, '');
  const add = (p) => { const q = [p, `${p}.ts`, p.replace(/\.js$/, '.ts'), `${p}/index.ts`].find((q) => fs.statSync(path.join(ROOT, q), { throwIfNoEntry: false })?.isFile()); if (q) out.add(q); };
  for (const m of text.matchAll(/(?:from\s*|import\s*\(?\s*|new URL\(\s*)['"`](\.{1,2}\/[^'"`?]+)/g)) add(path.posix.join(path.posix.dirname(f), m[1]));
  if (f.startsWith('test/')) for (const m of text.matchAll(/['"`]((?:src|server|api|arena|scripts|public|test)\/[\w./-]+\.\w+)['"`]/g)) add(m[1]);
  return out;
}

/** everything these files are made from, themselves included */
export function closure(...files) {
  const all = new Set(files);
  for (const f of all) for (const g of reads(f)) all.add(g);
  return all;
}
