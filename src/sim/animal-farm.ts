// The farm's animals (2026-12-27): a cow's quiet life in its yard (src/sim/animal-mind.ts calls this for its own). The
// owner, of the cows at a barn: "cows dont move or have any behavior they just sit there?". They graze, go on a few
// steps and graze again, look about them, lie down now and then by day and most of the night, and follow each other
// to another part of the yard every few minutes. They know people: one who comes up is looked at, one who comes too
// near is walked away from. A shot, a wolf, a car in the yard or somebody running at them, and all of them bolt.

import { ANIMALS, A_ALERT, A_GRAZE, A_IDLE, A_REST, HERDS, type Kind } from './animals';
import { fit, room, slotFor } from './animal-places';
import type { Beast, Group, Herd, Seen } from './animal-mind';

const PI2 = Math.PI * 2;
/** the way a turn faces: nose to -z (as animal-mind.ts has it) */
const fwd = (yaw: number): [number, number] => [-Math.sin(yaw), -Math.cos(yaw)];

export const TAME = {
  /** somebody this near is looked at, this near walked away from, metres; somebody running, a car, a helicopter this near sends them off */
  look: 9, shy: 3.2, rushed: 5.5, car: 14, rotor: 60,
  /** milliseconds it takes to get up: it stands before it goes anywhere */
  rise: 1500,
  /** milliseconds they run from a fright, and how far is far enough, metres */
  bolt: 6000, clear: 45,
  /** how far from the herd's spot one strays as it grazes, metres */
  stray: 13,
};

/** what a person is to something tame: nothing, but run at it, driven at it or flown over it */
export function startle(q: Seen, d: number): number {
  return d < (q.ride === 'air' ? TAME.rotor : q.ride ? (q.speed > 2 ? TAME.car : 0) : q.speed > 5.4 ? TAME.rushed : 0) ? 1 : 0;
}

/** on its feet? one lying down gets up first, and stands a moment */
function risen(b: Beast, now: number) {
  if (b.mode === A_REST) {
    b.restUntil = now + TAME.rise;
    b.act = A_IDLE;
    b.next = b.restUntil + 2000;
  }
  if (now >= b.restUntil) return true;
  b.speed = 0;
  b.mode = A_IDLE;
  return false;
}

export function tame(h: Herd, b: Beast, g: Group, k: Kind, now: number, dt: number, people: Seen[]) {
  const farm = h.farmOf(g), yard = farm ? { x: farm.x, z: farm.z, r: farm.r * 0.85 } : { ...g.mid, r: HERDS[g.herd].range };
  /** it can stand there, its nose too, in its own yard */
  const free = (x: number, z: number, yaw: number) => {
    const [fx, fz] = fwd(yaw);
    return Math.hypot(x - yard.x, z - yard.z) < yard.r && fit(h, x, z, k.steep, 'walk', true, k.lives) && h.ground.open(x + fx * k.len * 0.55, z + fz * k.len * 0.55, k.steep);
  };
  /** the best way off from a place: away from it, not turning more than it must, and open that far */
  const wayFrom = (x: number, z: number, far: number) => {
    const off = Math.atan2(-(b.x - x), -(b.z - z));
    let best = NaN, most = -Infinity;
    for (let n = 0; n < 16; n++) {
      const yaw = (n / 16) * PI2, [fx, fz] = fwd(yaw), score = Math.cos(yaw - off) + 0.6 * Math.cos(yaw - b.yaw);
      if (score > most && free(b.x + fx * far, b.z + fz * far, yaw) && free(b.x + fx * far * 0.5, b.z + fz * far * 0.5, yaw)) [best, most] = [yaw, score];
    }
    return best;
  };
  /** its place in the herd is there from now on: it goes to it */
  const send = (x: number, z: number) => {
    b.slot = [x - g.at.x, z - g.at.z];
    b.towardD = Infinity;
    b.towardAt = now;
  };

  // a fright: all of them at once, off across the yard, and stood looking back once it is behind them
  if (b.aware >= ANIMALS.fleeAt && !g.flee) {
    g.flee = { x: b.fearX, z: b.fearZ, until: now + TAME.bolt };
    for (const i of g.members) {
      const o = h.beasts.get(i)!;
      if (!o.diedAt) [o.aware, o.fearX, o.fearZ] = [1, b.fearX, b.fearZ];
    }
  }
  if (g.flee && Math.hypot(b.x - g.flee.x, b.z - g.flee.z) < TAME.clear) {
    if (!risen(b, now)) return;
    const yaw = wayFrom(g.flee.x, g.flee.z, 7), [fx, fz] = fwd(yaw);
    b.ranFor += dt;
    // (and it stands looking a few seconds after, not at once back at the grass)
    b.aware = Math.max(b.aware, ANIMALS.fleeAt - 0.02);
    b.act = A_IDLE;
    b.next = now + 7000 + h.rnd() * 4000;
    if (Number.isNaN(yaw)) h.go(b, k, yard.x, yard.z, k.trot, dt);
    else h.go(b, k, b.x + fx * 9, b.z + fz * 9, (b.ranFor > k.wind ? k.trot : k.run) * (b.bleeds ? 0.75 : 1), dt);
    // (where it comes to a stop is its place: it does not walk straight back to what frightened it)
    send(b.x, b.z);
    return;
  }
  b.ranFor = Math.max(0, b.ranFor - dt * 0.5);
  if (b.aware >= ANIMALS.alert) {
    if (!risen(b, now)) return;
    b.speed = 0;
    b.mode = A_ALERT;
    return;
  }

  // whoever is on foot beside it
  let who: Seen | null = null, near = TAME.look;
  for (const q of people) {
    const d = Math.hypot(q.x - b.x, q.z - b.z);
    if (!q.ride && !q.sheltered && d < near && Math.abs(q.y - h.ground.height(b.x, b.z)) < 3) [who, near] = [q, d];
  }
  if (who) {
    if (near < TAME.shy && now >= b.towardAt) {
      if (!risen(b, now)) return;
      const yaw = wayFrom(who.x, who.z, 5), [fx, fz] = fwd(yaw);
      if (!Number.isNaN(yaw)) {
        send(b.x + fx * 5, b.z + fz * 5);
        b.act = A_IDLE;
        b.next = now + 6000 + h.rnd() * 4000;
      }
    } else if (now - b.sensedAt > 8000 && b.act !== A_REST) {
      b.act = A_IDLE;
      b.next = now + 3000 + h.rnd() * 3000;
    }
    b.sensedAt = now;
  }

  // the herd has moved on: each after the others in its own time, to a place there it can stand on
  if (b.toward !== g.at) {
    b.toward = g.at;
    if (!free(g.at.x + b.slot[0], g.at.z + b.slot[1], b.yaw) || Math.hypot(...b.slot) > TAME.stray) b.slot = slotFor(h, g, b.k, (x, z) => free(x, z, b.yaw));
    b.towardD = Infinity;
    b.towardAt = now + h.rnd() * 9000;
  }
  const tx = g.at.x + b.slot[0], tz = g.at.z + b.slot[1], d = Math.hypot(tx - b.x, tz - b.z);
  if (d > 0.9 && now >= b.towardAt) {
    if (!risen(b, now)) return;
    if (d < b.towardD - 0.5) [b.towardD, b.towardAt] = [d, now];
    // (it comes no nearer: something is between. Where it is will do)
    else if (now - b.towardAt > 6000) send(b.x, b.z);
    h.go(b, k, tx, tz, k.walk * (who && near < TAME.shy * 2 ? 1.5 : d > 15 ? 1.25 : 1), dt);
    return;
  }

  if (now > b.next) {
    const night = g.spot === 'rest', r = h.rnd();
    if (r < (night ? 0.8 : 0.08)) {
      b.act = A_REST;
      b.next = now + (night ? 120_000 : 50_000) + h.rnd() * 90_000;
    } else if (b.act === A_REST) {
      // (up again, and stood a moment)
      if (!risen(b, now)) return;
      b.act = A_IDLE;
    } else if (r < (night ? 0.88 : 0.42)) {
      // a few steps on, ahead of it, never onto a mate's place; and its head down again
      b.act = A_GRAZE;
      b.next = now + 9000 + h.rnd() * 14_000;
      const mates = g.members.map((i) => h.beasts.get(i)!).filter((o) => o !== b && !o.diedAt);
      for (let n = 0; n < 8; n++) {
        const yaw = b.yaw + (h.rnd() - 0.5) * (1.6 + n * 0.5), far = 1.8 + h.rnd() * 3.5, [fx, fz] = fwd(yaw), x = b.x + fx * far, z = b.z + fz * far;
        if (Math.hypot(x - g.at.x, z - g.at.z) > TAME.stray || !free(x, z, yaw)) continue;
        if (mates.some((o) => Math.min(Math.hypot(o.x - x, o.z - z), Math.hypot(g.at.x + o.slot[0] - x, g.at.z + o.slot[1] - z)) < room(o.k, b.k, true))) continue;
        send(x, z);
        break;
      }
    } else {
      b.act = r < 0.56 ? A_IDLE : A_GRAZE;
      b.next = now + (b.act === A_IDLE ? 4000 : 9000) + h.rnd() * 8000;
    }
  }
  b.speed = 0;
  b.mode = b.act;
}
