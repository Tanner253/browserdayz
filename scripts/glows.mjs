// A model whose file says it gives light of its own with no picture of where (emissiveFactor and no emissiveTexture) is
// drawn white all over, whatever the sun does: the exporters of some sites write it so (the van among the wrecks stood
// as a white cut-out by the Chemical Works, 2026-12-27).
// And one whose file says nothing of metal, which the format reads as all metal, is drawn nearly black: the same van.
//   node scripts/glows.mjs                  the list
//   node scripts/glows.mjs --mend <model>   put right, in its own files (painted, not metal); then node scripts/lean.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = 'public/assets', at = process.argv.indexOf('--mend'), mend = at > 0 ? process.argv[at + 1] : '';
const files = fs.readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.glb'));
// (things that do give light: their own code says how much)
const lit = /lamp|light|bulb|flare|glow|screen|monitor|lantern/i;
let n = 0;
for (const f of files) {
  const p = path.join(root, f), b = fs.readFileSync(p), len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
  const bare = (m) => m.pbrMetallicRoughness?.baseColorTexture && !m.pbrMetallicRoughness.metallicRoughnessTexture && m.pbrMetallicRoughness.metallicFactor === undefined;
  const bad = (j.materials ?? []).filter((m) => (!m.emissiveTexture && m.emissiveFactor?.some((v) => v > 0.02)) || bare(m));
  if (!bad.length) continue;
  const known = lit.test(f) || bad.every((m) => lit.test(m.name ?? ''));
  console.log(`${known ? 'gives light ' : bad.some(bare) ? 'BLACK       ' : 'WHITE       '} ${f}: ${bad.map((m) => `${m.name} ${m.emissiveFactor?.map((v) => +v.toFixed(2)) ?? 'all metal'}`).join('; ')}`);
  if (known) continue;
  n++;
  if (!mend || path.basename(f) !== `${mend}.glb`) continue;
  for (const m of bad) {
    delete m.emissiveFactor;
    if (bare(m)) Object.assign(m.pbrMetallicRoughness, { metallicFactor: 0, roughnessFactor: 0.72 });
  }
  let text = Buffer.from(JSON.stringify(j), 'utf8');
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.from(b.subarray(0, 20));
  head.writeUInt32LE(20 + text.length + b.length - 20 - len, 8);
  head.writeUInt32LE(text.length, 12);
  fs.writeFileSync(p, Buffer.concat([head, text, b.subarray(20 + len)]));
}
console.log(`${files.length} models, ${n} drawn white or black by what their files say`);
