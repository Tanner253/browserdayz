// How the infected strike (the owner, 2026-12-27: "their hitting animations are low quality and delayed it feels lioke
// sometimes"). Each blow is one movement (scripts/mocap-infected.mjs BLOWS) and the moment in it at which the hand is
// furthest out in front: that moment, and no other, is when it hurts. The two are held together by test/infected.test.ts.
// (Until 2026-12-27 every blow hurt 0.55 s in, whatever was drawn: one had its arms out a third of a second before that,
// and two never reached past the body's own chest.)

export interface Blow {
  /** its movement (src/game/infected-moves.json) */
  clip: string;
  /** which of them are the same thing done with the other arm: never one after another */
  like: string;
  /** seconds from its start to its landing, and to its end */
  windup: number;
  dur: number;
  /** begun with whoever it is for this far off, centre to centre, metres */
  near: number;
  far: number;
  /** the fastest it is carried in on, metres a second */
  lunge: number;
  /** begun only at a run */
  run?: boolean;
}

export const BLOWS: readonly Blow[] = [
  { clip: 'zSwipeL', like: 'swipe', windup: 0.5, dur: 1.25, near: 0.8, far: 1.95, lunge: 3.2 },
  { clip: 'zSwipeR', like: 'swipe', windup: 0.5, dur: 1.25, near: 0.8, far: 1.95, lunge: 3.2 },
  { clip: 'zCuffL', like: 'cuff', windup: 0.36, dur: 1, near: 0, far: 1.35, lunge: 2.4 },
  { clip: 'zCuffR', like: 'cuff', windup: 0.36, dur: 1, near: 0, far: 1.35, lunge: 2.4 },
  { clip: 'zClub', like: 'club', windup: 0.58, dur: 1.45, near: 0.85, far: 2, lunge: 3 },
  { clip: 'zFling', like: 'fling', windup: 0.5, dur: 1.35, near: 0.95, far: 2, lunge: 3.2 },
  { clip: 'zBite', like: 'bite', windup: 0.42, dur: 1.6, near: 0, far: 1.6, lunge: 2.8 },
  { clip: 'zTackle', like: 'tackle', windup: 0.46, dur: 1.3, near: 1.9, far: 2.7, lunge: 4.4, run: true },
];

export const blowOf = (clip: string) => BLOWS.findIndex((b) => b.clip === clip);

/** how far from whoever it is for a blow is brought in to, centre to centre: the hand's reach and a chest's depth */
export const BLOW_AT = 0.95;
/** and the furthest off they may be when it lands, metres, and how far round to a side, radians: past it they have got away */
export const BLOW_REACH = 1.55;
export const BLOW_ARC = 1.05;

/**
 * Which of `of` (numbers in BLOWS, one its body does often written more than once) to throw at somebody `d` metres off,
 * going at `pace`; -1 none is to be thrown from there. Not the last one again, nor that one with the other arm, while
 * there is any other.
 */
export function pickBlow(of: readonly number[], d: number, pace: number, last: number, rnd: () => number): number {
  const can = of.filter((k) => d >= BLOWS[k].near && d <= BLOWS[k].far && (!BLOWS[k].run || pace > 2.3));
  if (!can.length) return -1;
  const other = can.filter((k) => last < 0 || BLOWS[k].like !== BLOWS[last].like), from = other.length ? other : can;
  return from[Math.floor(rnd() * from.length)];
}

/** the blow one means to throw next, before it is near enough for any: not the last one again */
export function nextBlow(of: readonly number[], last: number, rnd: () => number): number {
  const other = of.filter((k) => last < 0 || BLOWS[k].like !== BLOWS[last].like), from = other.length ? other : of;
  return from[Math.floor(rnd() * from.length)];
}

/** whether a blow landing now lands on somebody `dx, dz` from the one throwing it, who faces `yaw` (0 looks down -z) */
export function lands(dx: number, dz: number, yaw: number, reach = BLOW_REACH): boolean {
  const d = Math.hypot(dx, dz);
  if (d > reach) return false;
  const off = Math.atan2(-dx, -dz) - yaw;
  return d < 0.5 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < BLOW_ARC;
}
