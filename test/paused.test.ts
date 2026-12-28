// Payouts paused (api/_lib/paused.ts): nothing is paid, nothing in the book is settled or lost, the coin's rewards are
// collected all the same, and what waited is paid when they begin again. On the made-up chain of test/fake.ts.
//   npx tsx test/paused.test.ts
import assert from 'node:assert/strict';
import { claimIfDue, glanceBook, handle, sweep, type Entry } from '../api/_lib/payouts';
import { show } from '../api/cashins';
import { wallet, world } from './fake';

const env = { PAYOUT_RULES_FROM: '2026-10-01T00:00:00Z', PAYOUT_RULES2_FROM: '2026-10-02T00:00:00Z', PAYOUT_RULES3_FROM: '2026-10-08T00:00:00Z', PAYOUT_RULES6_FROM: 'never', PAYOUT_MIN_TAGS: '5' };
const w = world(1, env);
let id = 0;
const cash = (n: number) => {
  w.skip(1000);
  const e: Entry = { id: `ps${String(id++).padStart(6, '0')}`, at: new Date(w.now()).toISOString(), name: `P${n}`, owner: `Victim${id}`, wallet: wallet(700 + n) };
  return handle(w, e);
};
for (let i = 0; i < 5; i++) await cash(1);
for (let i = 0; i < 4; i++) await cash(2);
const states = async () => (await glanceBook(w.store)).rows.map((r) => `${r.name} ${r.state}`).sort();
const before = await states(), paid = (await glanceBook(w.store)).paidLamports;
assert.ok(before.filter((s) => s === 'P1 paid').length === 5 && before.filter((s) => s === 'P2 waiting').length === 4, before.join());

w.cfg.paused = true;
const fifth = await cash(2);
assert.notEqual(fifth.state, 'paid');
for (let i = 0; i < 6; i++) await cash(3);
for (let i = 0; i < 3; i++) {
  w.skip(3600_000);
  const s = await sweep(w);
  assert.equal(s.paid, 0);
  assert.equal(s.tried, 0);
}
const during = await states();
assert.equal((await glanceBook(w.store)).paidLamports, paid, 'something was paid');
for (const s of before) assert.ok(during.includes(s));
assert.equal(during.filter((s) => s === 'P2 waiting').length >= 4, true);
assert.notEqual(await claimIfDue(w).catch((e) => String(e)), null, 'the rewards are still looked at');
const status = (await (await show(new Request('http://localhost/x?format=status'), w)).json()) as { on: boolean; paused: boolean };
assert.deepEqual([status.on, status.paused], [false, true]);
const html = await (await show(new Request('http://localhost/payouts'), w)).text();
assert.ok(html.includes('Payouts are paused') && !html.includes('How the money moves') && !html.includes('The rules the machine pays by'));
if (process.argv[2]) (await import('node:fs')).writeFileSync(process.argv[2], html);
console.log('  ok  paused: nothing paid or settled in three sweeps, the book as it stood, the rewards still collected, and the page says so');

w.cfg.paused = false;
w.skip(60_000);
await cash(2);
await sweep(w);
const after = await states();
assert.ok(after.filter((s) => s === 'P2 paid').length >= 5, after.join());
console.log('  ok  begun again: the four that waited are paid with the fifth');
