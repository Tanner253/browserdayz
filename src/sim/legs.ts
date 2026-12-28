// The legs of somebody the server walks about (server/npcs.ts), so that they go as a player's do (the owner, 2026-12-28:
// "We need to make our bandits better ... how clean the body movement animations are"). They were at their whole pace in
// one tick, stood still in the next, and went round a corner on the spot. Now a pace is come up to and let off, a way is
// turned into, slower the sharper it is, and a turn begins and ends.

export const LEGS = {
  /** m/s won and lost in a second: a jog in under a third of one */
  up: 14, down: 12,
  /** how fast the way gone is turned while going, radians a second; below this pace any way is set off in, m/s */
  bend: 5.5, free: 0.7,
  /** how fast a turn on the spot is taken up and let off, radians a second in a second, and how it closes on where it is going */
  spin: 45, close: 8,
};

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (v: number, to: number, most: number) => v + Math.max(-most, Math.min(most, to - v));

export interface Legs {
  /** the pace it is at, m/s, the way it goes (radians, as atan2(x, z)), and how fast it is turning, radians a second */
  v: number;
  bear: number;
  spin: number;
}

/**
 * The pace and the way of its next step: `want` the way there, `pace` what it would go at, `left` how far there is to go
 * before it stops, `near` whether the place it makes for is a step off (then straight at it).
 */
export function stride(l: Legs, want: number, pace: number, left: number, near: boolean, dt: number) {
  if (l.v < LEGS.free || near) l.bear = want;
  else l.bear = wrap(l.bear + Math.max(-LEGS.bend * dt, Math.min(LEGS.bend * dt, wrap(want - l.bear))));
  // (a sharp corner is slowed into; and it pulls up over the last of the way)
  const off = Math.min(1.2, Math.abs(wrap(want - l.bear))), to = Math.min(pace, Math.sqrt(2 * LEGS.down * Math.max(0, left - 0.35)) + 0.7) * Math.cos(off);
  l.v = toward(l.v, to, (to > l.v ? LEGS.up : LEGS.down) * dt);
}

/** the way it faces brought round to `to`, no faster than `rate`: @returns the new one */
export function turned(l: Legs, yaw: number, to: number, rate: number, dt: number): number {
  const d = wrap(to - yaw);
  l.spin = toward(l.spin, Math.max(-rate, Math.min(rate, d * LEGS.close)), LEGS.spin * dt);
  // (there, and not past it: ten times a second is too seldom to swing back)
  if (Math.abs(l.spin * dt) >= Math.abs(d) && l.spin * d > 0) l.spin = d / dt;
  return wrap(yaw + l.spin * dt);
}
