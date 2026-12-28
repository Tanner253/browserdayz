// An admin's word over the hour and the weather (server/sky.ts): what every game is told, and what the clock then says.
//   npx tsx test/sky.test.ts
import assert from 'node:assert/strict';
import { clockAt, phaseAtClock, phaseOf } from '../src/sim/daynight';
import { phaseNow, setTime, setWeather, skyNow } from '../server/sky';

for (let m = 0; m < 1440; m += 7) {
  const said = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, [h, n] = clockAt(phaseAtClock(m / 60) + 1e-6).split(':').map(Number);
  assert.ok(Math.abs(((h * 60 + n - m + 2160) % 1440) - 720) <= 1, `${said} came back as ${h}:${n}`);
}
assert.ok(Math.abs(phaseNow() - phaseOf(Date.now() / 1000)) < 1e-3, 'left alone it is the wall clock');
for (const [w, want] of [['noon', '13:00'], ['21:30', '21:30'], ['midnight', '01:00'], ['7', '07:00']]) {
  assert.ok(setTime(w));
  const got = clockAt(phaseNow() + 1e-5);
  assert.ok(got === want || got === want.replace(/0$/, '1'), `${w}: ${got}`);
}
assert.equal(setTime('stop')?.startsWith('The clock stands at 07:0'), true);
const at = phaseNow(Date.now() + 60_000);
assert.equal(at, phaseNow(), 'stopped, it stands');
assert.equal(skyNow().stop, true);
assert.ok(setTime('night') && skyNow().stop && clockAt(phaseNow() + 1e-6) === '21:30', 'set while stopped, it stands there');
assert.ok(setTime('go') && !skyNow().stop && Math.abs(phaseNow(Date.now() + 192_000) - phaseNow() - 0.1) < 1e-3, 'let go, it runs on from there');
setTime('natural');
assert.ok(Math.abs(phaseNow() - phaseOf(Date.now() / 1000)) < 1e-3);
for (const bad of ['25:00', '12:75', 'lunch', '', '-3']) assert.equal(setTime(bad), null);
assert.ok(setWeather('storm') && skyNow().weather === 'storm');
assert.equal(setWeather('snowballs'), null);
assert.equal(skyNow().weather, 'storm');
assert.ok(setWeather('natural') && skyNow().weather === undefined);
console.log('  ok  the hour set, stopped, let go and put back; a weather held and let go; nonsense changes nothing');
