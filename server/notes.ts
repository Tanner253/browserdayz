// The pictures that come with players' F9 notes (src/ui/note.ts). The words of a note are feedback like any other
// (server/feedback.ts) and are kept with the world; a picture is too large for that. It is held here while this run of the
// server lasts and handed to the site, sealed, to keep in a file of its own (api/keep.ts, 'pic'): so many a day, as the store
// allows so many writings a month, and in so many files, the oldest written over. An admin alone is shown one.
import { randomBytes } from 'node:crypto';
import { FEEDBACK } from '../src/sim/feedback';
import { feedback, type Said } from './feedback';

export const NOTES = { held: 40, daily: 30, slots: 120, ticketMs: 120_000 };

/** where they last: the site, once the server says so (keep.ts). Given and not imported, as importing keep.ts starts a server */
let site: { put(pic: { id: string; slot: number }, jpg: Buffer): void; get(pic: { id: string; slot: number }): Promise<Buffer | null> } | null = null;

const held = new Map<string, Buffer>();
/** notes whose picture is on its way, by the word their page was given to send it with */
const tickets = new Map<string, { said: Said; at: number }>();
let day = 0, sent = 0;

const hold = (id: string, jpg: Buffer) => {
  held.delete(id);
  held.set(id, jpg);
  for (const old of held.keys()) if (held.size > NOTES.held) held.delete(old);
};

export const notes = {
  lastAt(s: NonNullable<typeof site>) {
    site = s;
  },
  /** the word a note's page sends its picture with: once, and soon */
  ticket(said: Said, now = Date.now()): string {
    for (const [k, t] of tickets) if (now - t.at > NOTES.ticketMs) tickets.delete(k);
    const id = randomBytes(12).toString('hex');
    tickets.set(id, { said, at: now });
    return id;
  },
  /** a picture has come: is it one, and is it waited for? */
  take(id: string, jpg: Buffer, now = Date.now()): boolean {
    const t = tickets.get(id);
    if (!t || now - t.at > NOTES.ticketMs || jpg.length > FEEDBACK.pic || jpg.length < 100 || jpg[0] !== 0xff || jpg[1] !== 0xd8) return false;
    tickets.delete(id);
    hold(id, jpg);
    t.said.pic = { id, slot: feedback.nextSlot(NOTES.slots) };
    const today = Math.floor(now / 86_400_000);
    if (today !== day) (day = today), (sent = 0);
    if (site && sent++ < NOTES.daily) site.put(t.said.pic, jpg);
    return true;
  },
  /** the picture of note `n`, or null when it is no longer kept */
  async of(n: number): Promise<Buffer | null> {
    const pic = feedback.latest(500).find((s) => s.n === n)?.pic;
    if (!pic) return null;
    const here = held.get(pic.id);
    if (here || !site) return here ?? null;
    const kept = await site.get(pic).catch(() => null);
    if (kept) hold(pic.id, kept);
    return kept;
  },
};
