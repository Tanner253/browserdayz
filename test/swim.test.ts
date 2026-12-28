// Swimming's figures (src/sim/water.ts, SWIM): who tires, who does not, and what holds a swimmer up for the server.
//   npx tsx test/swim.test.ts
import assert from 'node:assert/strict';
import { MAX_STAMINA } from '../src/net/protocol';
import { FORD, SWIM, WADE, strokeCost, tooDeep } from '../src/sim/water';

assert.ok(tooDeep(1.4) && !tooDeep(1.0) && SWIM.stands < WADE.deep && SWIM.hang > WADE.deep, 'floats deeper than it wades, and stands again in less');
assert.ok(strokeCost(0, false, false) < 0 && strokeCost(12, false, false) < 0, 'lying still with little on, breath comes back');
assert.ok(strokeCost(5, true, false) > 0 && strokeCost(5, true, true) > 4 * strokeCost(5, true, false), 'a quick stroke costs far more');
const across = (kg: number) => (MAX_STAMINA / strokeCost(kg, true, false)) * SWIM.pace;
assert.ok(across(8) > 80 && across(35) < 40, `a light swimmer gets across a lake (${across(8).toFixed(0)} m), a loaded one does not (${across(35).toFixed(0)} m)`);
assert.ok(strokeCost(50, false, false) > 0, 'past a point the load drags its owner under even lying still');
assert.ok(FORD.stalls < 1 && FORD.stalls > FORD.feels, 'a ford is driven and a river is not');
console.log('swim: figures hold');
