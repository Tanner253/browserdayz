// The weather (src/sim/weather.ts): the same for everybody at a moment of the server's clock, two thirds of it fair, coming
// on without a jump, no rain without a cloud, and every bolt's thunder in its turn.   npx tsx test/weather.test.ts

import assert from 'node:assert/strict';
import { KINDS, WEATHER, boltAt, kindOf, weatherAt } from '../src/sim/weather';

const START = 1_798_000_000, share: Record<string, number> = {}, spells = 20000;
for (let i = 0; i < spells; i++) { const k = kindOf(Math.floor(START / WEATHER.spell) + i); share[k] = (share[k] ?? 0) + 1 / spells; }
for (const [kind, odd] of WEATHER.odds) assert.ok(Math.abs(share[kind] - odd) < 0.02, `${kind}: ${share[kind]} of the time, meant ${odd}`);
assert.ok(Math.abs(WEATHER.odds.reduce((s, o) => s + o[1], 0) - 1) < 1e-9, 'the odds come to one');

let was = weatherAt(START), rained = 0;
for (let t = START; t < START + 6 * 3600; t++) {
  const w = weatherAt(t);
  for (const k of ['grey', 'mist', 'rain', 'storm'] as const) {
    assert.ok(w[k] >= 0 && w[k] <= 1, `${k} ${w[k]}`);
    assert.ok(Math.abs(w[k] - was[k]) < 0.04, `${k} jumps at ${t - START} s: ${was[k]} to ${w[k]}`);
  }
  if (w.rain > 0.05) { rained++; assert.ok(w.grey > 0.3, `rain out of a clear sky at ${t - START} s`); }
  was = w;
}
assert.deepEqual(weatherAt(START + 1234.5), weatherAt(START + 1234.5));
assert.equal(KINDS.clear.grey, 0);

let last = boltAt(START).n, seen = 0;
for (let t = START; t < START + 600; t += 0.05) {
  const b = boltAt(t);
  assert.ok(b.since >= 0 && b.flash >= 0 && b.flash <= 1 && b.far >= 500 && b.far <= 3100, JSON.stringify(b));
  assert.ok(b.n === last || b.n === last + 1, 'no bolt is skipped');
  if (b.n !== last) seen++;
  last = b.n;
}
assert.ok(seen > 30, `${seen} bolts in ten minutes`);
console.log(`weather: ok (rain in ${(rained / 216).toFixed(0)}% of six hours, ${seen} bolts in ten minutes of storm)`);
