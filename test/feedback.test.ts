// What players send from the menu's Feedback, as the server keeps it (server/feedback.ts).
import assert from 'node:assert/strict';
import { feedback } from '../server/feedback';
import { FEEDBACK } from '../src/sim/feedback';

const t0 = Date.now(), one = feedback.take({ kind: 'An idea', text: '  more\n\nboats \u0007 ', name: 'Tester', reach: 'a@b.c', on: 'x' }, '1.1.1.1', t0);
assert.ok(one.ok && one.said.text === 'more boats' && one.said.kind === 'An idea' && one.said.from === 'Tester' && one.said.reach === 'a@b.c');
assert.ok(!feedback.take({ text: ' ' }, '1.1.1.1', t0).ok, 'nothing written is not kept');
const odd = feedback.take({ kind: '<b>', text: 'y'.repeat(5000) }, '2.2.2.2', t0);
assert.ok(odd.ok && odd.said.kind === FEEDBACK.kinds.at(-1) && odd.said.text.length === FEEDBACK.text && odd.said.from === 'Somebody');
for (let i = 1; i < FEEDBACK.hourly; i++) assert.ok(feedback.take({ text: `again ${i}` }, '1.1.1.1', t0 + i).ok);
assert.ok(!feedback.take({ text: 'one too many' }, '1.1.1.1', t0 + 60_000).ok, 'no more than so many an hour');
assert.ok(feedback.take({ text: 'an hour on' }, '1.1.1.1', t0 + 3601_000).ok);
const kept = JSON.parse(JSON.stringify(feedback.keep(t0))), before = feedback.latest(100).length;
feedback.restore(kept);
assert.equal(feedback.latest(100).length, before, 'what is kept already is not kept twice');
feedback.restore([{ n: 1, at: t0 - 5, from: 'Old', kind: 'An idea', text: 'from before' }, null, { at: 'x' }]);
assert.equal(feedback.latest(100).at(-1)!.text, 'from before');
console.log('FEEDBACK TEST PASSED');
