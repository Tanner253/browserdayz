// The list of models and pictures (public/assets/manifest.json) after a merge that git could not make line by line: two
// lanes that each bring in a model both add to the end of one long file. Joined here by name, not by line.
//   node scripts/merge-manifest.mjs      in the middle of such a merge; it writes the file and marks it settled
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const FILE = 'public/assets/manifest.json';
const at = (n) => JSON.parse(execFileSync('git', ['show', `:${n}:${FILE}`], { maxBuffer: 1 << 28, encoding: 'utf8' }));
const [base, ours, theirs] = [1, 2, 3].map(at);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), thing = (v) => v && typeof v === 'object' && !Array.isArray(v);
const clashes = [];
function join(b, o, t, path) {
  if (same(o, t) || same(b, t)) return o;
  if (same(b, o)) return t;
  if (!thing(o) || !thing(t)) {
    clashes.push(path);
    return o;
  }
  const out = {};
  for (const k of [...Object.keys(o), ...Object.keys(t).filter((k) => !(k in o))]) {
    const v = join(b?.[k], o[k], t[k], `${path}.${k}`);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const out = join(base, ours, theirs, '');
// (the version every address is given: later than either)
out.generated = new Date().toISOString();
const left = clashes.filter((c) => c !== '.generated');
fs.writeFileSync(FILE, JSON.stringify(out, null, 1));
execFileSync('git', ['add', FILE]);
console.log(`${Object.keys(out.models).length} models, ${Object.keys(out.textures).length} textures`);
if (left.length) {
  console.log(`changed on both sides, ours kept: ${left.join(' ')}`);
  process.exitCode = 1;
}
