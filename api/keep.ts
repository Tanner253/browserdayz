// What the game server must not forget between its restarts: everybody's character, and every stash (2026-10-12).
//
// The game server keeps nothing itself (it has no disk that outlasts it), so what it must not forget it hands to
// this, which puts it in one file beside the payout book (Vercel Blob). What is handed over is sealed by the game
// server before it leaves it: this function could not read it if it tried, and neither can anybody who comes by
// the file. It says only when it was written, by which run of the server, and whether that was the run's last word.
//
// Called by the game server only. It is known for the game server by a secret the two share: the one drawn from
// the admin password (see api/admin.ts), which the game server was given when it first proved itself there. Every
// call is signed with it, over what is sent and the minute it is sent in. (Not proved by calling the game server
// back, as a cash-in is: at a deploy there are two game servers alive for a moment, and a call back reaches only
// the new one, while it is the old one that has the last word to hand over.)
//
// Written when a server with players on it starts keeping, every few hours while it runs, and as it stops: a few
// writes a day. (The store allows two thousand a month, and the payouts need them: see _lib/store.ts.)
//
// What went wrong on 2026-10-13 at 01:44 UTC, and is why two things below are as they are. The old game server
// wrote its last word. For the hundred seconds after that the store would not be read at all: it knew a newer
// copy had been written and its cache was still serving the one before, so every reading failed (as it is meant
// to: an old copy is never handed out as the current one). The new game server took those failures for no answer,
// gave up waiting, went on with the copy it had read BEFORE the last word was written, 68 minutes old, and then
// wrote that over the last word.
//   - A reading that fails that way is answered as what it is: `stale`, a newer copy is on its way. The game
//     server waits for it.
//   - Nothing is written over a copy its writer has not seen: a save says the newest copy its server knows of
//     (`seen`), and when what is held is another server's and newer than that, it is handed back instead of
//     written over (`newer`), for the game server to take in first.
//   - A server's own next writing does not wait on the store's cache. Every writing is answered with the store's
//     mark for it, and the server says that mark with its next: when the store cannot be read but the file is
//     still the very one this server wrote (the mark says so, and the store itself checks it as it writes), the
//     server knows what it is writing over, and is written. (Without this, a save made as a deploy began left the
//     store unreadable for the hundred seconds in which the same server then had to say its last word.)

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { pepperOf } from './admin.js';
import { blobStore, type Store } from './_lib/store.js';

const FILE = 'zona/world.json';
/**
 * What was kept of the map before, set aside once as the first save of a new one comes (the owner, 2026-12-28: "player
 * inventories bases and stashes will be preserved across updates right"). There is one file of what is kept, and a
 * server on a new map writes it anew as it understood it: should it have understood it wrongly, this is how it was.
 */
export const ASIDE = (rev: number) => `zona/world-before-${rev}.json`;

export interface Kept {
  /** when it was written, and by which run of the game server */
  at: string;
  boot: string;
  /** that run's last word: it has stopped, and nothing newer is coming from it */
  final: boolean;
  /** what is kept, sealed */
  z: string;
  /** the map it is of (WORLD_REV, server/index.ts); none: written before 2026-12-28 */
  rev?: number;
}

/** the signature a call carries: over the moment it was made and what it says */
export const keepAuth = (pepper: string, at: string, body: string) => createHmac('sha256', `zona keep ${pepper}`).update(`${at}.${createHash('sha256').update(body).digest('hex')}`).digest('hex');

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, max);
const none = { headers: { 'cache-control': 'no-store' } };

export async function keep(request: Request, store: Store = blobStore, env: Record<string, string | undefined> = process.env): Promise<Response> {
  const secret = env.ADMIN_PASSWORD ?? '';
  if (!secret) return Response.json({ error: 'nothing is kept: no admin password is set' }, { status: 503 });
  const body = await request.text();
  if (body.length > 4_000_000) return Response.json({ error: 'too much to keep' }, { status: 413 });
  const at = request.headers.get('x-zona-at') ?? '', sig = request.headers.get('x-zona-auth') ?? '';
  if (!/^\d{13}$/.test(at) || Math.abs(Date.now() - Number(at)) > 5 * 60_000 || !same(sig, keepAuth(pepperOf(secret), at, body))) return Response.json({ error: 'not the game server' }, { status: 403 });
  let op: { op?: string; slot?: number; id?: string; at?: string; boot?: string; final?: boolean; z?: string; seen?: string; mark?: string; rev?: number };
  try {
    op = JSON.parse(body);
  } catch {
    return Response.json({ error: 'not understood' }, { status: 400 });
  }
  // (a picture of a player's F9 note, sealed as all of it is: server/notes.ts. A file for each of so many, written over in turn)
  if (op.op === 'pic' || op.op === 'pic-get') {
    if (!Number.isInteger(op.slot) || op.slot! < 0 || op.slot! >= 200 || !/^[0-9a-f]{24}$/.test(op.id ?? '')) return Response.json({ error: 'no such picture' }, { status: 400 });
    const path = `zona/notes/${op.slot}.json`, had = await store.read<{ id: string; z: string }>(path);
    if (op.op === 'pic-get') return Response.json(had?.data.id === op.id ? { ok: true, z: had!.data.z } : { ok: false, why: 'it is no longer kept' }, none);
    if (typeof op.z !== 'string' || op.z.length > 1_500_000 || !/^[A-Za-z0-9+/=]+$/.test(op.z)) return Response.json({ error: 'nothing to keep' }, { status: 400 });
    return Response.json({ ok: (await store.swap(path, { id: op.id, z: op.z }, had?.mark ?? null)) !== false }, none);
  }
  const STALE = { ok: false, stale: true, why: 'a newer copy has been written and the store is not serving it yet: ask again' };
  let held: { data: Kept; mark: string } | null = null, unread = false;
  try {
    held = await store.read<Kept>(FILE);
  } catch (e) {
    // (a newer copy has been written, and the store is not serving it yet)
    if (!/old copy/.test(e instanceof Error ? e.message : '')) throw e;
    unread = true;
  }
  if (op.op === 'load') return Response.json(unread ? STALE : { ok: true, save: held?.data ?? null }, none);
  if (op.op === 'save') {
    if (typeof op.z !== 'string' || !op.z || !/^[A-Za-z0-9+/=]+$/.test(op.z)) return Response.json({ error: 'nothing to keep' }, { status: 400 });
    const next: Kept = { at: text(op.at, 30), boot: text(op.boot, 32), final: !!op.final, z: op.z, ...(Number.isInteger(op.rev) ? { rev: op.rev } : {}) };
    if (unread) {
      // (It cannot be read: but if it is still the very file this server last wrote, the server knows what is
      // there. The store checks the mark as it writes: somebody else's writing since, and this is refused.)
      const own = typeof op.mark === 'string' && op.mark ? await store.swap(FILE, next, op.mark) : false;
      return Response.json(own === false ? STALE : { ok: true, mark: own }, none);
    }
    // (never over a copy its writer has not seen. A server from before this rule says nothing of what it has
    // seen, and is written as it always was.)
    if (typeof op.seen === 'string' && held && held.data.boot !== next.boot && held.data.at > op.seen) return Response.json({ ok: false, newer: true, save: held.data, why: 'what is kept is newer than anything this server has read: take it in first' }, none);
    // (made once and never written over; a store that will not take it does not stop the save itself)
    if (held && next.rev !== undefined && held.data.rev !== next.rev) await store.swap(ASIDE(next.rev), held.data, null).catch(() => false);
    const mark = await store.swap(FILE, next, held?.mark ?? null);
    if (mark === false) return Response.json({ ok: false, why: 'it was being written by something else: try again' }, none);
    return Response.json({ ok: true, mark }, none);
  }
  return Response.json({ error: 'no such thing to do' }, { status: 400 });
}

export const POST = (request: Request) => keep(request);
