// What players say from the menu's Feedback (src/sim/feedback.ts): kept with the world (keep.ts), told to every admin on
// as it comes, and listed in the admin panel above the reports.
import { FEEDBACK } from '../src/sim/feedback';

export interface Said {
  n: number;
  at: number;
  from: string;
  kind: string;
  text: string;
  /** how to answer them, if they gave it: an email or a Discord name */
  reach?: string;
  /** what they play on: the browser, the screen, the frame rate, as their page tells it */
  on?: string;
  /** a note pinned with F9 to what they saw (src/ui/note.ts): the eye, what the view needs besides, and the facts of it */
  pin?: Pin;
  /** its picture: the name of it and the file it is kept in (server/notes.ts) */
  pic?: { id: string; slot: number };
}

export interface Pin { when: string; view: { x: number; y: number; z: number; yaw: number; pitch: number; fov: number }; also: { hour: number; weather: string }; about: Record<string, string> }

/** a pin as a page sent it, made safe to keep: numbers that are numbers, and a few short facts. Null: not one */
function pinOf(v: unknown): Pin | null {
  const p = v as Partial<Pin> | null | undefined;
  if (!p || typeof p !== 'object' || !p.view || typeof p.view !== 'object') return null;
  const view = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0 };
  for (const k of Object.keys(view) as (keyof typeof view)[]) {
    const n = Number(p.view[k]);
    if (!Number.isFinite(n) || Math.abs(n) > 10_000) return null;
    view[k] = +n.toFixed(4);
  }
  const about: Record<string, string> = {};
  for (const [k, t] of Object.entries(p.about ?? {}).slice(0, 8)) about[line(k, 16)] = line(t, 160);
  return { when: line(p.when, 30), view, also: { hour: +(Number(p.also?.hour) || 0).toFixed(4), weather: line(p.also?.weather, 12) }, about };
}

/** the most kept (the latest), and how long */
const MOST = 500, KEEP_MS = 120 * 24 * 3600_000;
const list: Said[] = [];
const asked = new Map<string, number[]>();

const line = (v: unknown, most: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, most);

export const feedback = {
  /** what somebody has sent: kept, or why not */
  take(m: Record<string, unknown>, address: string, now = Date.now(), most = FEEDBACK.hourly): { ok: true; said: Said } | { ok: false; why: string } {
    const text = line(m.text, FEEDBACK.text);
    if (text.length < 3) return { ok: false, why: 'Write a few words first.' };
    if (asked.size > 5000) asked.clear();
    const lately = (asked.get(address) ?? []).filter((t) => now - t < 3600_000);
    if (lately.length >= most) return { ok: false, why: 'That is a lot for one hour. Try again later.' };
    asked.set(address, [...lately, now]);
    const reach = line(m.reach, FEEDBACK.reach), on = line(m.on, 240), pin = pinOf(m.pin);
    const said: Said = { n: (list.at(-1)?.n ?? 0) + 1, at: now, from: line(m.name, 16) || 'Somebody', kind: FEEDBACK.kinds.includes(String(m.kind)) ? String(m.kind) : FEEDBACK.kinds.at(-1)!, text, ...(reach ? { reach } : {}), ...(on ? { on } : {}), ...(pin ? { pin } : {}) };
    list.push(said);
    if (list.length > MOST) list.splice(0, list.length - MOST);
    return { ok: true, said };
  },
  /** the file the next picture goes into: the one after the last, and round again */
  nextSlot: (slots: number) => ((list.filter((s) => s.pic).at(-1)?.pic!.slot ?? -1) + 1) % slots,
  /** the latest `most`, the newest first */
  latest: (most = 30) => list.slice(-most).reverse(),
  keep: (now = Date.now()) => list.filter((s) => now - s.at < KEEP_MS),
  restore(kept: unknown) {
    if (!Array.isArray(kept)) return;
    const have = new Set(list.map((s) => `${s.at}|${s.text}`));
    for (const s of kept as Said[]) if (s && typeof s.at === 'number' && typeof s.text === 'string' && !have.has(`${s.at}|${s.text}`)) list.push(s);
    list.sort((a, b) => a.at - b.at);
    list.forEach((s, i) => (s.n = i + 1));
  },
};
