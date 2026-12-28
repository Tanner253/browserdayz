// The list of what the menu needs (src/core/first-files.json, read by Assets.ahead), from what a start was seen to ask
// for: a run's files, [{u: address, a: when it was asked for, ms}], and the moment its menu was up.
//   node scripts/first-files.mjs <files.json> <menu up, ms>
// Made again when a good deal of what the menu shows has changed. A file listed and gone is passed over; one that is
// missing here is only fetched when it is wanted, as all of them were.
import fs from 'node:fs';

const [from, until] = process.argv.slice(2);
if (!from || !until) throw new Error('node scripts/first-files.mjs <files.json> <menu up, ms>');
const out = new Set();
for (const f of JSON.parse(fs.readFileSync(from, 'utf8')).filter((x) => x.a < +until).sort((x, y) => x.a - y.a)) {
  const rel = decodeURIComponent(new URL(f.u, 'http://x').pathname).slice(1), lean = rel.match(/^assets\/lean\/[^/]+\/(.+)\.[0-9a-f]{10}\.glb$/);
  if (!/^assets\/.+\.(glb|webp|bin|jpg|png)$/.test(rel)) continue;
  if (lean) out.add(`assets/${lean[1]}.glb`);
  // (nor the pictures of things and the map, which the start sends for first of all)
  else if (!/assets\/(icons|world\.worker)-/.test(rel)) out.add(rel.endsWith('.glb') ? `!${rel}` : rel);
}
fs.writeFileSync('src/core/first-files.json', `${JSON.stringify([...out], null, 0).replaceAll('","', '",\n"')}\n`);
console.log(`${out.size} files`);
