// Scripts typed into the page (assets-src/_wf/me, progress/) speak of Game's fields by name and no type-check reads
// them. When fields move into classes of their own (scripts/split/state.ts), this gives those scripts the new names.
//   node scripts/old-names.mjs <folder…>
import fs from 'node:fs';
import path from 'node:path';
const MOVED = {
  sight: ['freecam', 'nightSight', 'tint', 'watching'],
  down: ['oldMine', 'underground', 'kupol', 'pumps', 'trainCar', 'tunnel', 'lift', 'bolt', 'escape', 'halls', 'stationGate'],
  gesture: ['danced', 'wheelOn', 'wheelAt', 'wheelSince', 'lastCall', 'calledAt', 'armsUntil'],
  faces: ['gearOf', 'gearKey', 'heads', 'backKey', 'portraitN'],
  about: ['vicinity', 'peekT', 'peekedAt', 'lying', 'lyingSent'],
  supply: ['drops', 'nextDrop', 'airdrops', 'radio', 'calls'],
};
for (const dir of process.argv.slice(2)) for (const f of fs.readdirSync(dir)) {
  if (!/\.m?js$/.test(f)) continue;
  const p = path.join(dir, f), was = fs.readFileSync(p, 'utf8');
  let s = was;
  for (const [home, names] of Object.entries(MOVED)) s = s.replace(new RegExp(`\\b(g|game)\\.(${names.join('|')})\\b(?!\\s*:)`, 'g'), `$1.${home}.$2`);
  if (s !== was) (fs.writeFileSync(p, s), console.log(p));
}
