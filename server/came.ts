// How far each visitor gets, counted (2026-12-27: "one big pain about the game a sit currently ists is the long loading
// time people hate that", and nobody could say how many left because of it). Five steps from the page to five minutes in
// the world, each counted once a day for each address, and how long the start took them. Only the day's totals are kept:
// the addresses are held hashed, in this process, until the day is over, to tell one visitor from the next.

import { createHash, randomBytes } from 'node:crypto';

/** opened the page; the menu came up; pressed Deploy; stood in the world; was still there five minutes on */
export const STEPS = ['page', 'menu', 'play', 'world', 'stay'] as const;
/** the start's length, seconds: under each of these, or longer than the last */
export const WAITS = [10, 20, 40, 80] as const;
export interface Came { /** the day, as 2026-12-27, by London's clock */ day: string; steps: number[]; waits: number[] }

const DAYS = 60, MOST = 20_000;
const days = new Map<string, Came>(), here = new Set<string>();
let today = '';
// (made afresh each time this server starts, and written nowhere: what is held says nothing of whose it is)
const SALT = randomBytes(16);
const whose = (address: string) => createHash('sha256').update(SALT).update(address).digest('base64').slice(0, 16);

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

export const came = {
  /** somebody at this address got to a step (`secs`: how long the start took, with 'menu'); false if it is no step, or was counted already */
  mark(address: string, step: string, secs = 0, now = Date.now()): boolean {
    const k = STEPS.indexOf(step as (typeof STEPS)[number]), day = dayOf(now);
    if (k < 0) return false;
    if (day !== today) { today = day; here.clear(); }
    const who = `${whose(address)} ${k}`;
    if (here.has(who) || here.size >= MOST) return false;
    here.add(who);
    let d = days.get(day);
    if (!d) {
      days.set(day, (d = { day, steps: STEPS.map(() => 0), waits: [...WAITS, 0].map(() => 0) }));
      while (days.size > DAYS) days.delete([...days.keys()].sort()[0]);
    }
    d.steps[k]++;
    if (step === 'menu' && secs > 0 && secs < 3600) d.waits[(WAITS.findIndex((w) => secs < w) + WAITS.length + 1) % (WAITS.length + 1)]++;
    return true;
  },
  /** the last `n` days added up */
  last(n: number, now = Date.now()): { steps: number[]; waits: number[] } {
    const from = dayOf(now - (n - 1) * 86400_000), of = [...days.values()].filter((d) => d.day >= from), add = (k: 'steps' | 'waits', many: number) => Array.from({ length: many }, (_, i) => of.reduce((s, d) => s + d[k][i], 0));
    return { steps: add('steps', STEPS.length), waits: add('waits', WAITS.length + 1) };
  },
  keep: (): Came[] => [...days.values()],
  /** what was kept: a day known already keeps the larger of its counts */
  restore(list: unknown) {
    if (!Array.isArray(list)) return;
    for (const d of list as Came[]) {
      if (!d || !/^\d{4}-\d\d-\d\d$/.test(d.day) || !Array.isArray(d.steps) || !Array.isArray(d.waits)) continue;
      const was = days.get(d.day), most = (a: unknown[], b: number[] | undefined, n: number) => Array.from({ length: n }, (_, i) => Math.max(Number(a[i]) || 0, b?.[i] ?? 0));
      days.set(d.day, { day: d.day, steps: most(d.steps, was?.steps, STEPS.length), waits: most(d.waits, was?.waits, WAITS.length + 1) });
    }
  },
};
