/**
 * Work that nobody is waiting on this very frame (a model being made ready for the ground, a body for one of the
 * infected who has come near, pictures sent on ahead to the graphics card) is done a few milliseconds at a time,
 * one helping to a frame (2026-10-12).
 *
 * The first rifle to come within ninety metres was fifty milliseconds of arithmetic in one go: every point of it
 * unpacked, turned, measured, moved, measured again, its pieces made one. A body was thirty. Nothing was drawn the
 * while, and that was the catch in the step on walking into a village. The same work is done now, in the same
 * order; between its parts this is asked, and when the frame has had its share it says wait, and the rest goes on
 * in the next.
 *
 *   await breathe();   // before each piece of the work
 *
 * However many pieces of work are going at once, a frame gives them this much between them and no more (and what
 * the last piece begun runs over by): they take turns.
 */

/**
 * What a frame gives to work of this kind: this many milliseconds, or this share of the frame where frames are
 * long. (A fixed three milliseconds is a fifth of a frame at sixty a second and a seventieth of one at five: on a
 * slow computer the infected would have stood about bodiless for a minute.)
 */
const SHARE_MS = 3, SHARE_OF_FRAME = 0.12, SHARE_MOST = 40;
let share = SHARE_MS;
/** how long frames are, as far as this has seen: quick to believe a short one, slow to believe a long one */
let frame = 16;
let began = 0;
let armed = false;
/** (`gun`: the building of one, which goes before all the rest while one is asked for in the hands and is not there: `breathe(false, true)`) */
const waiting: { go: () => void; gun: boolean }[] = [];

/**
 * Somebody has pressed Deploy and waits to be let in: until they are, the work gets all of a frame this long that the rest
 * of the frame leaves, and never less or more of it than this. (Not all of the page's time, as under the loading screen: the
 * menu is still in front of them, and it stood still for a tenth of a second and more, forty times over, 2026-12-28.) What the
 * rest of a frame takes is known from the one before the last: every second frame draws the menu (src/game/game/drops.ts).
 */
const HASTE_FRAME = 60, HASTE_LEAST = 14, HASTE_MOST = 48, LAST_MS = 6;
let hasty = false, spent = 0, letIn = false, bare = 0;
const rests = [30, 30];
/** what they do not wait for (`breathe(true)`: the fort, the corner map): a little of a frame nothing else is asked of, and as the rest is once they are in */
const last: (() => void)[] = [];
/** when a piece of one was last begun: while it is at it, nothing else is let go on in between (one held up by a download is not at it) */
let gunAt = -1e9;
const GUN_AT_IT = 50;
export function haste(on: boolean) {
  letIn = on;
  hurried();
}
/**
 * The same for as long as this takes: a gun is asked for in the hands and is not built. A share of a few milliseconds of a
 * frame built it in ten seconds and more, with nothing in the hands (2026-12-28): a second of longer frames costs whoever
 * holds nothing less.
 */
export async function pressing<T>(work: Promise<T>): Promise<T> {
  bare++;
  hurried();
  try {
    return await work;
  } finally {
    bare--;
    hurried();
  }
}
function hurried() {
  const on = letIn || bare > 0;
  if (on === hasty) return;
  hasty = on;
  share = on ? HASTE_LEAST : SHARE_MS;
  if (!on) waiting.push(...last.splice(0).map((go) => ({ go, gun: false })));
  if (waiting.length) arm();
}

/** one of those waiting is let go on, and when its piece is done (it asks again, or is finished) the next, while the frame's share lasts */
function pass() {
  // (development: how long the piece let go on last ran before it waited again, or was done)
  if (resumed) {
    resumed = false;
    const ms = performance.now() - resumedAt;
    if (ms > 8) LONG_PIECES.push({ ms: Math.round(ms), from: resumedFrom });
  }
  spent = performance.now() - began;
  if (!waiting.length && !last.length) return;
  if (spent >= (hasty && !waiting.length ? LAST_MS : share)) return arm();
  const gun = bare ? waiting.findIndex((w) => w.gun) : -1;
  if (bare && gun < 0 && performance.now() - gunAt < GUN_AT_IT) return arm();
  if (gun >= 0) gunAt = performance.now();
  (waiting.splice(Math.max(0, gun), 1)[0]?.go ?? last.shift()!)();
  queueMicrotask(pass);
}

function arm() {
  if (armed) return;
  armed = true;
  let gone = false;
  const on = () => {
    if (gone) return;
    gone = true;
    clearTimeout(late);
    armed = false;
    const now = performance.now();
    // (How long frames are, from the last time this was let go on: only while it is being let go on frame after
    // frame. One long frame is not taken for the pace of the computer: given a bigger share after it, this made a
    // second long frame out of the first.)
    if (hasty) {
      rests.push(Math.max(0, now - began - spent));
      rests.shift();
      share = Math.min(HASTE_MOST, Math.max(HASTE_LEAST, HASTE_FRAME - rests[0]));
    } else if (began && now - began < 400) {
      frame = steady(frame, now - began);
      share = Math.min(SHARE_MOST, Math.max(SHARE_MS, frame * SHARE_OF_FRAME));
    }
    began = now;
    pass();
  };
  // (a page with no frames coming, or coming slower than this, goes on without them)
  // (in haste a good while slower: it came between two frames, and each frame then had two shares of work in it)
  const late = setTimeout(on, hasty ? 250 : 34);
  requestAnimationFrame(on);
}

/** A frame's length as it is believed to be, given one more frame: down at once, up a twentieth of the way. */
export function steady(believed: number, seen: number) {
  return seen < believed ? seen : believed + (seen - believed) * 0.05;
}

/** (development, with `__breatheWatch` set: every piece of work let go on that ran over 8 ms, with where it was let go on from) */
export const LONG_PIECES: { ms: number; from: string }[] = [];
let resumed = false, resumedAt = 0, resumedFrom = '';

/** under the loading screen this much is done before the page is let answer, milliseconds */
const RUSH_MS = 30;
let rushed = false, answered = 0;
/** the loading screen is up, or it is gone (src/main.ts): with no frames to keep, what breathes is not held to a frame's share */
export function rush(on: boolean) {
  rushed = on;
}

/**
 * @param behind nobody waiting to go in waits for this: whatever else is waiting goes before it until they are in
 * @param gun it is a gun being built: while one is wanted in the hands and is not there, that goes before everything (it took its
 * turn among the bodies, the crates and the map, and somebody stood in the open with empty hands for seven seconds, 2026-12-28)
 */
export function breathe(behind = false, gun = false): Promise<void> | void {
  // (a page nobody is looking at has no frame to keep: the work is done as fast as it can be, as it was. The game
  // loads so in a tab left in the background.)
  if (typeof document !== 'undefined' && document.hidden) return;
  // (nor has one under the loading screen: the page is let answer now and then, and the work goes on)
  if (rushed) {
    if (performance.now() - answered < RUSH_MS) return;
    return new Promise<void>((go) => {
      const c = new MessageChannel();
      c.port1.onmessage = () => ((answered = performance.now()), go());
      c.port2.postMessage(0);
    });
  }
  const now = gun && bare > 0;
  if (now) gunAt = performance.now();
  if (now && performance.now() - began < share) return;
  if (!waiting.length && (!last.length || !behind) && performance.now() - began < (behind && hasty ? LAST_MS : share)) return;
  const from = (globalThis as { __breatheWatch?: boolean }).__breatheWatch ? (new Error().stack ?? '') : '';
  return new Promise<void>((go) => {
    const on = from ? () => ((resumed = true), (resumedAt = performance.now()), (resumedFrom = from), go()) : go;
    if (behind && hasty) last.push(on);
    else waiting.push({ go: on, gun });
    arm();
  });
}

/**
 * One piece of such work at a time: what is marked `first` (it is near, or somebody has just done something) before what is not.
 * (`first` as a question is asked when the next is picked, the highest answer going: what has come to matter more since it
 * joined the line is let forward.)
 */
export class Line {
  private busy = false;
  private waiting: { first: boolean | (() => number); go: () => void }[] = [];

  async take<T>(first: boolean | (() => number), work: () => Promise<T>): Promise<T> {
    if (this.busy) await new Promise<void>((go) => void this.waiting.push({ first, go }));
    this.busy = true;
    try {
      return await work();
    } finally {
      const rank = this.waiting.map((w) => (typeof w.first === 'function' ? w.first() : +w.first));
      const [next] = this.waiting.splice(rank.indexOf(Math.max(...rank)), 1);
      // (handed straight on: nobody who comes between the two finds the line free)
      if (next) next.go();
      else this.busy = false;
    }
  }
}
