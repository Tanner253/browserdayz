// A TypeScript a script can call. The project's own is 7, the native one, which has no compiler to load; the tools that
// read code by its types (cut.ts, methods.ts, dead.ts) need a 5. It is not a dependency of the game, so it is looked for
// where this machine has one: TS_JS=<folder>, the Vercel tool's, or the packages of the repos beside this one. (The one
// path these tools knew went when the Vercel tool was updated, and both stopped working, 2026-12-27.)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

type TS = typeof import('typescript');

const is5 = (dir: string) => {
  try { return /^5\./.test(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version); } catch { return false; }
};
const beside = (dir: string) => {
  try { return fs.readdirSync(dir).map((n) => path.join(dir, n, 'node_modules', 'typescript')); } catch { return []; }
};
const root = path.resolve(import.meta.dirname, '../..');
const places = [
  process.env.TS_JS,
  path.join(process.env.APPDATA ?? '', 'npm/node_modules/vercel/node_modules/typescript'),
  // (a lane's copy is a folder deeper than the repo)
  ...beside(path.join(root, '..')), ...beside(path.join(root, '../..')),
].filter((p): p is string => !!p);
const found = places.find(is5);
if (!found) throw new Error('no TypeScript 5 on this machine: `npm i typescript@5` in an empty folder, and TS_JS=<that folder>/node_modules/typescript');

export const ts = createRequire(import.meta.url)(found) as TS;
