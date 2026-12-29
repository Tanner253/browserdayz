// What players send from the menu's Feedback, as the server keeps it (server/feedback.ts).
import assert from 'node:assert/strict';
import { feedback } from '../server/feedback';
import { FEEDBACK } from '../src/sim/feedback';
import { notes, NOTES } from '../server/notes';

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
// A note pinned with F9 (src/ui/note.ts): its place is kept as numbers and its picture is taken once, from whoever sent the words.
const pin = { when: 'now', view: { x: 1, y: 2, z: 3, yaw: 0.5, pitch: -0.1, fov: 70 }, also: { hour: 0.5, weather: 'clear' }, about: { hand: 'ak', page: 'z'.repeat(999) }, more: 'left out' };
const note = feedback.take({ text: 'a wall', pin }, '3.3.3.3', t0);
assert.ok(note.ok && note.said.pin!.view.x === 1 && note.said.pin!.about.hand === 'ak' && note.said.pin!.about.page.length === 160 && !('more' in note.said.pin!));
const bad = feedback.take({ text: 'no place', pin: { view: { x: 'here' } } }, '3.3.3.3', t0);
assert.ok(bad.ok && !bad.said.pin, 'a place that is not numbers is left out');
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(500)]), word = notes.ticket(note.said, t0);
assert.ok(!notes.take('ffff', jpg, t0) && !notes.take(word, Buffer.alloc(500), t0) && !notes.take(word, Buffer.concat([jpg, Buffer.alloc(FEEDBACK.pic)]), t0));
assert.ok(notes.take(word, jpg, t0) && !notes.take(word, jpg, t0), 'one picture to a note');
assert.ok(jpg.equals((await notes.of(note.said.n))!) && !(await notes.of(bad.said.n)));
const late = notes.ticket(bad.said, t0);
assert.ok(!notes.take(late, jpg, t0 + NOTES.ticketMs + 1), 'and soon');
console.log('FEEDBACK TEST PASSED');
