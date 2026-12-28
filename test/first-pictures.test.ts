// The small copies of the walls' and the ground's pictures (scripts/first-pictures.mjs) are of the pictures as they are
// now. One whose picture has changed since is passed over and the picture itself is waited for at the start: this says
// which, before a deploy.
//   npx tsx test/first-pictures.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('public');
const sets = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8')).textures as Record<string, { diff: string; nor: string; arm: string }>;
const behind: string[] = [];
let n = 0;
for (const rel of Object.values(sets).flatMap((t) => [t.diff, t.nor, t.arm])) {
  const v = createHash('sha1').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex').slice(0, 10);
  n++;
  if (!fs.existsSync(path.join(ROOT, 'assets/first', `${rel.slice('assets/'.length).replace(/\.\w+$/, '')}.${v}.webp`))) behind.push(rel);
}
assert.deepEqual(behind, [], `small copies behind their pictures (node scripts/first-pictures.mjs): ${behind.join(', ')}`);
console.log(`first pictures: ${n} small copies, all of the pictures as they are`);
