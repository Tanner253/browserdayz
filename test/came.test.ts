// How far visitors get, counted (server/came.ts): each step once a day an address, the start's length by its box, a day's
// totals kept and read back, and nobody's address among what is kept.
import { strict as assert } from 'node:assert';
import { came } from '../server/came';

const at = Date.UTC(2026, 11, 27, 12), day = 86400_000;
assert.ok(came.mark('203.0.113.7', 'page', 0, at));
assert.ok(!came.mark('203.0.113.7', 'page', 0, at + 5000), 'a page opened again the same day is the same visitor');
assert.ok(came.mark('203.0.113.8', 'page', 0, at));
assert.ok(came.mark('203.0.113.7', 'menu', 33, at));
assert.ok(came.mark('203.0.113.8', 'menu', 200, at));
assert.ok(!came.mark('203.0.113.8', 'treasury', 0, at), 'no such step');
assert.deepEqual(came.last(7, at), { steps: [2, 2, 0, 0, 0], waits: [0, 0, 1, 0, 1] });
assert.ok(came.mark('203.0.113.7', 'page', 0, at + day), 'the next day they count again');
assert.equal(came.last(1, at + day).steps[0], 1);
assert.equal(came.last(7, at + day).steps[0], 3);
const kept = JSON.stringify(came.keep());
assert.ok(!kept.includes('203.0'), 'no address is kept');
came.restore(JSON.parse(kept));
assert.equal(came.last(7, at + day).steps[0], 3, 'read back over itself: nobody twice');
came.restore([{ day: 'x', steps: [9], waits: [] }, null, { day: '2026-12-26', steps: ['4', 1], waits: [] }]);
assert.equal(came.last(7, at + day).steps[0], 7);
console.log('came ok');
