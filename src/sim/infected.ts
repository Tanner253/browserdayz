// The infected: the people who lived here, and did not leave.
//
// Rules and data only, shared by the server and the game. Who does what:
//
//   the director (the server; the game itself when playing alone) decides how many there
//     are and where each starts, keeps what each has left, says when one is dead, and names
//     for each the one game that moves it;
//   that game (the nearest living player's) is the only one that knows where the walls,
//     the doors and the trees are, so it is the one that walks the body about, has it see
//     and hear, and says when a blow of its has landed. Every other game is told where the
//     body is and draws it there. (The jeeps are moved the same way: see src/sim/vehicles.ts.)
//
// A game can therefore lie about one it moves, as it can about its own player. What it
// cannot do is hurt anybody from further off than an arm, or faster than an arm swings:
// the director believes a blow only when the two are standing together.

import { MINE, mineSpots } from './mine';
import { ADIT as SHTOLNYA, SHTOLNYA_SPOTS, VALLEY_HOMES } from './valley';
import { ADIT, aditSpots } from './rudnik-works';
import { BUILDING_FOOTPRINT, bunkerPlace, onWorld, heightAt, type World } from '../world/worldgen';

/** how far from the middle one may be said to be: the edge of the ground, and a little */
import { BUNKER, bunkerAt, bunkerPlan, bunkerWays, bunkerWings, levelY } from './bunker';
import { HIDDEN } from './bunker-deep';
import { castleHomes } from './castle';
import { caveLoot } from './pass';
import { waterAt } from './water';
import { passPlan } from '../world/worldgen/west-relief';
import { BLOWS, BLOW_REACH } from './infected-blows';

export const INFECTED = {
  /** as many as are ever alive at once, over the whole map */
  // (63, and the fifteen of the town and the two places built in the east country, 2026-10-10)
  // (93 since 2026-10-13: at 78 the village, the checkpoint, the camp, the works and the bunker took all but ten,
  // and six of the outlying places, Sosnovka and the Motor Pool among them, were left with none at all though
  // each is said to keep its own. One that nobody is near costs nothing: nobody's game moves it.)
  // (The fort on the mountain has its own over and above these, as many as its own file says, `castleHomes`: it
  // was written as 101 here while the fort had eight, and when the fort was given a ninth the valley lost one.)
  max: 93,
  /** what each has to begin with: a rifle round anywhere, a pistol round in the head, three in the chest */
  hp: 90,
  /**
   * How long a body lies there with what was in its pockets, and how long after it went down before another turns up
   * about the same place, seconds. (The body lay 50 s and its things fell on the ground beside it, until the owner,
   * 2026-10-23: "it should be lootable on the zombies dead body, until they are cleaned up. (5 mins)". The next one
   * comes as soon as it did, 260 s after.)
   */
  linger: 300,
  respawn: 260,
  /** none turns up within this of somebody living, metres */
  clear: 75,
  /**
   * Metres a second: drifting about, walking back to where it lives, going to see what a noise
   * was, and after somebody. A person jogs at 4 and sprints at 6.2: whoever keeps moving gets
   * away from them, and whoever stops to fight, to loot or to dress a wound has them to deal with.
   */
  wander: 0.6,
  back: 1.0,
  look: 1.7,
  chase: 3.3,
  /** how far they see a standing person in front of them, a crouched one, and anybody at all whichever way they face */
  sight: 34,
  sightCrouched: 15,
  sightAround: 3.5,
  /** half the angle they see in, radians */
  view: 1.2,
  /** how far off they hear: somebody jogging, sprinting, a jeep, a shot, a shot through a suppressor */
  hearJog: 11,
  hearSprint: 19,
  hearJeep: 45,
  hearShot: 125,
  hearQuiet: 22,
  /**
   * How near the bunker's still ones (see `IN_ROOMS`) let somebody come before they know, whatever is between, metres:
   * standing or on the move, and crouched. Nearer than this from the passages' middles none of them is stood.
   */
  wake: 4,
  wakeCrouched: 2,
  /** how long they go on after somebody they can no longer see, seconds (and how long they then look about where they last saw them) */
  forget: 14,
  search: 9,
  /**
   * How long one goes on looking for somebody it has lost, or beating on a door with nobody to
   * be seen or heard behind it, before it gives up and goes home, seconds. (Shut in a house,
   * keep away from the windows and keep still or crouched, and they go.)
   */
  patience: 32,
  /** further than this from where it lives with nothing to be after, it walks back there, metres */
  stray: 24,
  /**
   * How long from one blow to the next, seconds, and what each does. (How long an arm takes to come down, and from how
   * far off, are each blow's own: src/sim/infected-blows.ts.) `late`: how much further than an arm's reach the server
   * lets the two be when it hears of a blow, for how far they go while the word of it is on its way, metres.
   */
  swing: 1.6,
  damage: 10,
  late: 1.05,
  /** the chance a blow opens a wound */
  bleed: 0.18,
  /**
   * A guard: fists up, or something held in the hand to strike with, and the guard button held.
   * A blow from in front of whoever is on guard (within this of the way they face, radians) does
   * nothing to them, takes this much of their wind, and stops the one that threw it for a moment:
   * the moment to hit back in. With no wind left there is no guard.
   */
  guardArc: 1.35,
  guardCost: 14,
  /**
   * How long one is stopped: by a blow of its that was blocked, by being shot, by being struck,
   * seconds. And how long after being stopped before a shot or a blow can stop it again: it is
   * checked, not held where it stands for as long as somebody goes on hitting it.
   */
  stopBlocked: 0.7,
  stopShot: 0.18,
  stopStruck: 0.28,
  stopAgain: 1.1,
  /**
   * Shot or struck in the legs at a run, it goes down on its hands, this long until it is after them again, seconds; once
   * down it is not brought down again for so long (nobody holds one off for ever with a bullet a second in the knee).
   */
  trip: 1.75,
  tripAgain: 7,
  /** the nearest an infected has to be to whoever it is after for their own game to move it, metres, and the least it stays any one game's */
  hold: 18,
  holdFor: 2,
  /** a game moves the ones within this of its player; past it, with nobody nearer, they stand where they are */
  own: 170,
  /** the chance one has something on it worth picking up when it goes down */
  carries: 0.6,
};

/**
 * What they had in their pockets: [what, the fewest, the most, how likely beside the others].
 * Rounds more than anything (about one in four of them has some), an injector on one in nine.
 */
const POCKETS: [string, number, number, number][] = [
  ['ammo_9mm', 3, 8, 7], ['ammo_762', 2, 5, 5], ['bandage', 1, 1, 5], ['beans', 1, 1, 2], ['sardines', 1, 1, 2],
  ['apple', 1, 1, 2], ['cigarettes', 1, 1, 2], ['watch', 1, 1, 1], ['compass', 1, 1, 1], ['knife', 1, 1, 1],
];

/** the grid of a body of theirs, to be searched (see server/zbodies.ts): room for whatever a pocket held, and a little more */
export const INFECTED_GRID: [number, number] = [5, 4];

/** What one had on it when it went down, if anything: [item, how many]. */
export function infectedDrop(rnd: () => number = Math.random): [string, number] | null {
  if (rnd() > INFECTED.carries) return null;
  let roll = rnd() * POCKETS.reduce((n, p) => n + p[3], 0);
  for (const [id, lo, hi, w] of POCKETS) {
    if ((roll -= w) < 0) return [id, lo + Math.floor(rnd() * (hi - lo + 1))];
  }
  return null;
}

/** what one is doing: standing, drifting, going to look at a noise, after somebody, striking, dead */
export const I_IDLE = 0, I_WANDER = 1, I_ALERT = 2, I_CHASE = 3, I_ATTACK = 4, I_DEAD = 5;
/**
 * And what of its own it is at while it does: said in the same number, eights over the mode, so that every game draws the
 * same thing at once. Striking: which blow (its number in BLOWS and one). Otherwise: down on its hands, beating on a door.
 */
export const P_TRIP = 1, P_POUND = 2;
export const modeOf = (m: number) => m & 7, partOf = (m: number) => m >> 3, modeWith = (mode: number, part: number) => mode + part * 8;

/** [x, y, z, yaw, what it is doing, who it is after (a player's number, 0 nobody)] */
export type IState = [number, number, number, number, number, number];

/** as near as two of them stand to each other, centre to centre: a body's width */
export const APART = 0.62;

/**
 * How far one of them (`a`, at ax, az) is moved off another (`b`) it stands inside: straight away from it, by half of how
 * far in it is. The other is moved the other half by whichever game moves it, so that every game, moving its own by
 * this, has those at one survivor stand round them, each a body's width from the next (the navigator, 2026-10-25: two
 * nurses clawing at one player stood one inside the other, each moved by another player's game). Two on the very same
 * spot part by their numbers, the same way in every game.
 * @returns the step [dx, dz], or null if they are not inside each other (most pairs: told by the box alone)
 */
export function parting(ax: number, az: number, a: number, bx: number, bz: number, b: number): [number, number] | null {
  const dx = ax - bx, dz = az - bz;
  if (Math.abs(dx) >= APART || Math.abs(dz) >= APART) return null;
  const d = Math.hypot(dx, dz);
  if (d >= APART) return null;
  if (d < 1e-3) {
    const t = (Math.min(a, b) * 2.399963) % (Math.PI * 2), s = a < b ? APART / 2 : -APART / 2;
    return [Math.cos(t) * s, Math.sin(t) * s];
  }
  const push = (APART - d) / 2 / d;
  return [dx * push, dz * push];
}

/** how far from whoever they are upon those at one survivor stand, centre to centre: within reach, round them */
export const ROUND = 0.85;
/** the least angle between two of them round one survivor: a body's width at ROUND */
const ROUND_APART = 2 * Math.asin(APART / 2 / ROUND);

/**
 * Where one of them at x, z, upon a survivor at qx, qz, goes to stand: on a ring round them at arm's length, at the angle
 * it came at them from, turned off the angles of the others upon them until each is a body's width from the next. Every
 * game turns its own so a little each frame, and those at one survivor go round them, left, front, right and at last
 * behind, each in reach (the navigator, 2026-10-25: three nurses queued in a column at one survivor, the back two inside
 * the first, and only she could reach).
 * @param others the others upon the same survivor (two at one angle part by their numbers, the same way in every game)
 */
export function roundSpot(qx: number, qz: number, x: number, z: number, i: number, others: Iterable<{ x: number; z: number; i: number }>): [number, number] {
  let a = Math.atan2(z - qz, x - qx), turn = 0;
  for (const o of others) {
    if (o.i === i) continue;
    const at = Math.atan2(o.z - qz, o.x - qx) - a, d = Math.atan2(Math.sin(at), Math.cos(at));
    if (Math.abs(d) >= ROUND_APART) continue;
    turn += (d > 0 || (d === 0 && i < o.i) ? -1 : 1) * ((ROUND_APART - Math.abs(d)) / 2);
  }
  a += turn;
  return [qx + Math.cos(a) * ROUND, qz + Math.sin(a) * ROUND];
}

export interface InfectedInfo {
  i: number;
  s: IState;
  hp: number;
  /** the player whose game moves it (null: nobody is near enough, it stands where it is) */
  own: number | null;
  /** where it lives: it turned up there, and goes back there when it has nobody to be after */
  h: [number, number];
  /** 1: one of the bunker's still ones (see `IN_ROOMS`): deaf, it stands where it is until it sees somebody or they come near */
  w?: 1 | 2;
}

/**
 * Whether a blow from `fx, fz` is stopped by somebody standing at `x, z` and facing `yaw`
 * (0 looks down -z) with their guard up: only from in front of them.
 */
export function guarded(x: number, z: number, yaw: number, fx: number, fz: number): boolean {
  const to = Math.atan2(-(fx - x), -(fz - z));
  return Math.abs(Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw))) < INFECTED.guardArc;
}

/** a spot one turns up at: where, and (in the bunker) the number of the room or passage it is in */
export type Spot = [number, number, number, number?];

/** somewhere they live: the middle of it, how far out they are found, and how many */
/**
 * How long after one goes down the bunker puts another back, seconds, by level: the surface's 260 was a whole level full again before anybody had got through it, and those who come by the train
 * come a long way (the owner, 2026-11-02: "zombies respawning in bunker way too fast escpecially bunker lvl 3").
 */
export const BUNKER_BACK = { 1: 600, 2: 900, 3: 1500 };

export interface Home {
  x: number;
  z: number;
  r: number;
  n: number;
  /** a place that is not open ground (the bunker): the spots they turn up at, and no others (and in the bunker, which of its rooms or passages each is in) */
  inside?: Spot[];
  /** the bunker's: none comes back while its door is open, or anybody is down there */
  bunker?: boolean;
  /** how long after one of its goes down another is owed, seconds (none: INFECTED.respawn) */
  back?: number;
  /** its ones are still ones (`InfectedInfo.w`) */
  still?: boolean;
}

// (the outlying places are where somebody new finds a first weapon: one or two there, the crowd in the village)
// (none at the trading post: it is the one place they keep away from)
const ABOUT: Record<string, number> = { market: 0, hamlet: 4, depot: 4, post: 3, yard: 2, farm: 2, lodge: 1, dacha: 1, works: 0, bunker: 0 };
/**
 * And at the places of the east country (the town, and the two far out): theirs are over and above what the
 * old map holds, so that nothing there goes short for them. (The old places are filled in list order from a
 * fixed number, and the last of them already went short.)
 */
const EAST: Record<string, [n: number, r: number]> = { town: [10, 60], squat: [2, 30], camp: [3, 34] };
const EAST_ALL = Object.values(EAST).reduce((a, [n]) => a + n, 0);
/**
 * The west's own, by the name its place goes by on the map, over and above `max` as the fort's are (the owner,
 * 2026-10-19: "the new part of the map are missing zombies, the coast and desert missing zombies, should be zombies in
 * the caves and around church and stuff all the new pois missing ozmbies"). The map three times over had none at all.
 * One that nobody is near costs nothing. Most where the loot is best, the coast's hamlets two or three.
 */
export const WEST_HOMES: Record<string, [n: number, r: number]> = {
  Pokrov: [7, 70], Kalat: [6, 110], Lipki: [4, 55], Ozerki: [4, 55], Zastava: [4, 45], Zavod: [4, 50], Mokroye: [3, 50],
  // (the city's, 2026-12-28: about its streets; those on its square and in its lower town are said below, CITY_HOMES)
  Priozerny: [7, 105],
  Peski: [3, 45], Karavan: [3, 40], Blokpost: [3, 35], Bereg: [2, 40], Mys: [2, 40],
  // (the mining town on the canyon: fewer about its houses than about its mine, and four more asleep in the adit)
  Rudnogorsk: [5, 55], Rudnik: [7, 50],
  // (the fellers, about their camp in the wood)
  Delyanka: [4, 32],
};
/** where Priozerny's are thickest: the square before its House of Culture; and the works and the school under the cliff, the wooden houses (x, z, how far about, how many) */
export const CITY_HOMES: [number, number, number, number][] = [[-1083, -217, 24, 7], [-966, -190, 48, 5], [-1048, 10, 60, 3]];
/** and in the pass's caves, where their loot is: stood at the caves' own places, as the bunker's are at its */
export const IN_CAVES = 5;
/** how many keep to the works (said apart from the small places: it comes high in the list, so it is never the one that goes short) */
// (half as many again as the six there were: the gas is where the best of everything is kept, and it was thinly guarded)
const AT_WORKS = 9;
/**
 * And how many are shut in the bunker, in the dark: half by its passages, who come for the door when it opens and
 * out of it, and half still about its rooms (the owner, 2026-10-19: "half of the zombies should be scattered around
 * inside the bunker and they dont run at the player until line of sight or proximity requirementsd are met, so players
 * haveto actuaklly clear the bunker"). Twelve in all, as before.
 */
const IN_PASSAGES = 6;
const IN_ROOMS = 6;
/** and how many walk the ground over it, in its gas */
const OVER_BUNKER = 9;
/** how far from the middle of the works one that turned up there may have done so */
const WORKS_REACH = 62;

/**
 * Where the infected of the bunker turn up, clear of everything that stands there: those that come for the door, in
 * its two passages this side of the far rooms (the door is a run of seconds away); the still ones (`rooms`), in every
 * room, out of its doorways and where they can be, further from the passages' middles than they wake at, and down the
 * passages' far ends: the back of the main one by the sealed door, and the two ends of the one across (the owner,
 * 2026-10-19: "i want the zombies to be all throughout the bunker not just sitting by the front door or in the center
 * halls"). The levels under the first are sealed: there is nowhere below to stand one.
 */
export function wingSpots(world: World, level = 0): Spot[] {
  const P = bunkerPlace(world), plan = level ? bunkerPlan(level) : bunkerWings(), W = bunkerWays(), Y = levelY(level || 1), out: Spot[] = [];
  if (!P) return out;
  const clear = (r: number, f: number) => !plan.stood.some((s) => Math.hypot(s.r - r, s.f - f) < 1.4) && !plan.made.some((m) => m.solid !== false && Math.hypot(m.r - r, m.f - f) < 1 + Math.max(m.w, m.d) / 2);
  for (const q of plan.rooms) {
    if ((!level && q.bare) || q.name === 'Cellar' || HIDDEN.has(q.name)) continue;
    const cr = (q.r0 + q.r1) / 2, cf = (q.f0 + q.f1) / 2, w = (q.r1 - q.r0) / 4, d = (q.f1 - q.f0) / 4, y = Y + (q.y ?? 0);
    for (const [r, f] of [[cr, cf], [cr + w, cf + d], [cr - w, cf - d]]) if (clear(r, f)) out.push([...bunkerAt(P, r, f, y), W.part(r, f, y + 1)]);
  }
  return out;
}

export function bunkerSpots(world: World, rooms = false, level = 1): Spot[] {
  const P = bunkerPlace(world);
  if (!P) return [];
  if (level > 1) return wingSpots(world, level);
  const plan = bunkerPlan(level), Y = levelY(level), H = BUNKER.hall, W = bunkerWays(), out: Spot[] = [];
  const clear = (r: number, f: number) => Math.abs(r) < H.r - 0.8 && f > H.back + 0.8 && f < H.front - 0.8
    && !plan.stood.some((s) => Math.hypot(s.r - r, s.f - f) < 1.4)
    && !plan.made.some((m) => m.solid !== false && Math.hypot(m.r - r, m.f - f) < 1.0 + Math.max(m.w, m.d) / 2);
  const put = (r: number, f: number) => void (clear(r, f) && out.push([...bunkerAt(P, r, f, Y), W.part(r, f, Y + 1)]));
  if (!rooms) {
    for (let f = H.front - 6; f >= plan.cross - 2; f -= 4) put(0, f);
    for (let r = -9; r <= 9; r += 4) if (Math.abs(r) > BUNKER.passage + 1.5) put(r, plan.cross);
    return out;
  }
  // (in each room the clear spot nearest its middle, and two more as far from that and each other as the room allows:
  // so that every room has one, the big ones no more than the small. A room hard by both passages has nowhere out of
  // waking reach of them: there it is any clear spot, and whoever goes by close wakes it.)
  const far = INFECTED.wake + 0.3;
  for (const q of plan.rooms) {
    const cr = (q.r0 + q.r1) / 2, cf = (q.f0 + q.f1) / 2;
    const grid = (keepOff: boolean) => {
      const may: [number, number][] = [];
      for (let r = q.r0 + 0.8; r <= q.r1 - 0.8; r += 0.5) {
        for (let f = q.f0 + 0.8; f <= q.f1 - 0.8; f += 0.5) {
          if ((keepOff && (Math.abs(r) < far || Math.abs(f - plan.cross) < far)) || q.doors.some(([a, b]) => Math.hypot(a - r, b - f) < 1.6) || !clear(r, f)) continue;
          may.push([r, f]);
        }
      }
      return may;
    };
    let may = grid(true);
    if (!may.length) may = grid(false);
    may.sort((a, b) => Math.hypot(a[0] - cr, a[1] - cf) - Math.hypot(b[0] - cr, b[1] - cf));
    const took = may.slice(0, 1);
    while (took.length < 3) {
      let best: [number, number] | null = null, bd = 2.5;
      for (const m of may) {
        const d = Math.min(...took.map((t) => Math.hypot(t[0] - m[0], t[1] - m[1])));
        if (d > bd) [best, bd] = [m, d];
      }
      if (!best) break;
      took.push(best);
    }
    for (const [r, f] of took) put(r, f);
  }
  // the passages' far ends, a little to one side: by the sealed door, part way back to it, and at the ends of the one across
  for (const f of [H.back + 1.4, H.back + 6.5]) put(0.7, f);
  for (const side of [-1, 1]) for (const r of [H.r - 1.4, H.r - 6]) put(side * r, plan.cross + 0.5);
  return out;
}

/** the bunker's house and the walled yard before it, up top, as a body keeps clear of them (the bunker's measure: either side, back, front) */
export const HOUSE = { r: 3.3, f0: 10.2, f1: 19.3 };

/** whether a straight line between two spots (the bunker's measure) goes through a box */
export function crosses(r0: number, f0: number, r1: number, f1: number, b: { r: number; f0: number; f1: number } = HOUSE): boolean {
  // (the line cut down to the box, one pair of sides at a time: whatever is left of it is inside)
  let lo = 0, hi = 1;
  for (const [p, d, min, max] of [[r0, r1 - r0, -b.r, b.r], [f0, f1 - f0, b.f0, b.f1]]) {
    if (Math.abs(d) < 1e-9) {
      if (p <= min || p >= max) return false;
      continue;
    }
    let t0 = (min - p) / d, t1 = (max - p) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    lo = Math.max(lo, t0);
    hi = Math.min(hi, t1);
    if (lo >= hi) return false;
  }
  return true;
}

/**
 * From a spot up top to another (the bunker's measure), with its house and yard in the way: the corner of them to go
 * by first, the least far round; null when the way is clear. (Straight at it, they walked into its walls and slid
 * along them, or stood there.)
 */
export function roundHouse(r: number, f: number, tr: number, tf: number): [number, number] | null {
  if (!crosses(r, f, tr, tf)) return null;
  // (the whole way round, by one corner or two: by the next corner alone, one just past a corner on its way to the next
  // found the one behind it the nearer, went back, and stood between the two)
  let best: [number, number] | null = null, bd = Infinity;
  for (const c of CORNERS) {
    const d0 = Math.hypot(c[0] - r, c[1] - f);
    if (d0 < 0.5 || crosses(r, f, c[0], c[1])) continue;
    let rest = crosses(c[0], c[1], tr, tf) ? Infinity : Math.hypot(tr - c[0], tf - c[1]);
    for (const c2 of CORNERS) if (c2 !== c && !crosses(c[0], c[1], c2[0], c2[1]) && !crosses(c2[0], c2[1], tr, tf)) rest = Math.min(rest, Math.hypot(c2[0] - c[0], c2[1] - c[1]) + Math.hypot(tr - c2[0], tf - c2[1]));
    if (d0 + rest < bd) [best, bd] = [c, d0 + rest];
  }
  return best;
}
const CORNERS: [number, number][] = [[-HOUSE.r - 0.9, HOUSE.f0 - 0.9], [HOUSE.r + 0.9, HOUSE.f0 - 0.9], [-HOUSE.r - 0.9, HOUSE.f1 + 0.9], [HOUSE.r + 0.9, HOUSE.f1 + 0.9]];

/**
 * Whether one that turned up at a spot is one of the gas or of the bunker: those wear the
 * orange suit. (Every game says the same of each: it goes by where it turned up.)
 */
export function suited(world: World, x: number, z: number): boolean {
  const works = world.sites.find((s) => s.kind === 'works');
  if (works && Math.hypot(x - works.x, z - works.z) < WORKS_REACH + 2) return true;
  // (and every one within the bunker's gas, above ground or below)
  const bunker = world.sites.find((q) => q.kind === 'bunker');
  return !!bunker && Math.hypot(x - bunker.x, z - bunker.z) < 56;
}

/** Where the infected live: the village most of all, the checkpoint, and a few about every outlying place. */
export function infectedHomes(world: World): Home[] {
  const homes: Home[] = [];
  const village = world.pois[0];
  if (village) homes.push({ x: village.x, z: village.z, r: Math.max(70, village.radius), n: 13 });
  const camp = world.pois.find((p) => p.name === 'Military Checkpoint');
  if (camp) homes.push({ x: camp.x, z: camp.z, r: 38, n: 5 });
  const works = world.sites.find((s) => s.kind === 'works');
  if (works) homes.push({ x: works.x, z: works.z, r: WORKS_REACH, n: AT_WORKS });
  const below = bunkerSpots(world), rooms = bunkerSpots(world, true), bunker = world.sites.find((s) => s.kind === 'bunker');
  if (bunker && below.length) homes.push({ x: bunker.x, z: bunker.z, r: 30, n: IN_PASSAGES, inside: below, bunker: true, back: BUNKER_BACK[1] });
  if (bunker && rooms.length) homes.push({ x: bunker.x, z: bunker.z, r: 30, n: IN_ROOMS, inside: rooms, bunker: true, still: true, back: BUNKER_BACK[1] });
  if (bunker) homes.push({ x: bunker.x, z: bunker.z, r: 40, n: OVER_BUNKER });
  for (const s of world.sites) if (!EAST[s.kind]) homes.push({ x: s.x, z: s.z, r: 34, n: ABOUT[s.kind] ?? 1 });
  // (never more than the map is meant to hold: the places furthest down the list go short)
  // (nor the fort's, which are its own: see below)
  // (each of the fort's is stood at a place its own plan says is clear of its walls, on ground this world calls open:
  // the world does not know the fort's stone, and by a round about a house one in four was stood in a wall. See `castleHomes`.)
  const fort = world.castle ? castleHomes(world.castle, undefined, (x, z) => heightAt(world.surface, x, z), (x, z) => openGround(world, x, z)) : [];
  let left = INFECTED.max - EAST_ALL;
  for (const h of homes) {
    h.n = Math.min(h.n, left);
    left -= h.n;
  }
  for (const s of world.sites) if (EAST[s.kind]) homes.push({ x: s.x, z: s.z, r: EAST[s.kind][1], n: EAST[s.kind][0] });
  // (the west's, its own: see WEST_HOMES)
  for (const q of world.pois) if (WEST_HOMES[q.name]) homes.push({ x: q.x, z: q.z, r: WEST_HOMES[q.name][1], n: WEST_HOMES[q.name][0] });
  if (world.pois.some((q) => q.name === 'Priozerny')) for (const [x, z, r, n] of CITY_HOMES) homes.push({ x, z, r, n });
  const caves = world.towns ? caveLoot(passPlan).map((c): [number, number, number] => [c.x, c.y, c.z]) : [];
  if (caves.length) {
    const cx = caves.reduce((a, c) => a + c[0], 0) / caves.length, cz = caves.reduce((a, c) => a + c[2], 0) / caves.length;
    homes.push({ x: cx, z: cz, r: 400, n: IN_CAVES, inside: caves });
  }
  // (and the fort's, last: about its ruined village, and in the dark under its terrace)
  for (const h of fort) homes.push(h);
  // (and the levels under the first: asleep in their rooms, and more of them the deeper it goes)
  // (and the empty valley's: src/sim/valley.ts)
  for (const q of world.pois) if (VALLEY_HOMES[q.name]) homes.push({ x: q.x, z: q.z, r: VALLEY_HOMES[q.name][1], n: VALLEY_HOMES[q.name][0] });
  if (world.towns) homes.push({ x: SHTOLNYA.x, z: 460, r: 60, n: SHTOLNYA_SPOTS.length, inside: SHTOLNYA_SPOTS, still: true });
  if (world.towns) homes.push({ x: MINE.hall.x, z: MINE.z, r: 120, n: mineSpots().length, inside: mineSpots(), still: true });
  if (world.towns) homes.push({ x: ADIT.x, z: -528, r: 30, n: aditSpots().length, inside: aditSpots(), still: true });
  if (bunker) for (const [level, n] of [[2, 14], [3, 15]] as const) homes.push({ x: bunker.x, z: bunker.z, r: 30, n, inside: bunkerSpots(world, true, level), bunker: true, still: true, back: BUNKER_BACK[level] });
  // (and Level 1's wings: in their own rooms, and put back only with the door shut, as the rest of the bunker's are)
  if (bunker && wingSpots(world).length) homes.push({ x: bunker.x, z: bunker.z, r: 30, n: 16, inside: wingSpots(world), bunker: true, still: true, back: BUNKER_BACK[1] });
  return homes.filter((h) => h.n > 0);
}

/** Open ground: not in a building, a tree, a rock or a prop, and not on a slope. */
export function openGround(world: World, x: number, z: number) {
  // (the ground as it is seen: over the bunker that is its roof, not the bottom of the hole under it)
  const h0 = heightAt(world.surface, x, z);
  for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (Math.abs(heightAt(world.surface, x + dx, z + dz) - h0) > 0.9) return false;
  for (const b of world.buildings) {
    const c = Math.cos(b.rot), s = Math.sin(b.rot);
    const dx = x - b.x, dz = z - b.z;
    const [w, d] = BUILDING_FOOTPRINT[b.type];
    if (Math.abs(dx * c - dz * s) < w / 2 + 1.6 && Math.abs(dx * s + dz * c) < d / 2 + 1.6) return false;
  }
  const near = (list: { x: number; z: number }[], r: number) => list.some((t) => Math.abs(t.x - x) < r && Math.abs(t.z - z) < r && Math.hypot(t.x - x, t.z - z) < r);
  if (world.solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 1.6)) return false;
  if ((world.posts ?? []).some((p) => Math.hypot(p.x - x, p.z - z) < 7)) return false;
  // (nor in the water: a lake's, the swamp's, the sea's, since the west's places have homes beside them)
  if (world.water && waterAt(world.water, x, z, (wx, wz) => heightAt(world.surface, wx, wz))) return false;
  return !near(world.trees, 1.8) && !near(world.rocks, 2.2) && !near(world.props, 1.6);
}

/** A place to stand one about a home, or null if a dozen tries found none. */
export function homeSpot(world: World, home: Home, rnd: () => number): { x: number; y: number; z: number } | null {
  if (home.inside) {
    const at = home.inside[Math.floor(rnd() * home.inside.length)];
    return at ? { x: at[0], y: at[1], z: at[2] } : null;
  }
  for (let k = 0; k < 14; k++) {
    const a = rnd() * Math.PI * 2, r = home.r * (0.25 + 0.75 * Math.sqrt(rnd()));
    const x = home.x + Math.cos(a) * r, z = home.z + Math.sin(a) * r;
    if (openGround(world, x, z)) return { x, y: heightAt(world.surface, x, z), z };
  }
  return null;
}

export interface Body extends InfectedInfo {
  home: number;
  /** when it died (0: alive), and when its owner last said where it was */
  diedAt: number;
  heard: number;
  /** when a blow of its was last believed */
  struck: number;
  /** when the game that moves it was last changed */
  since?: number;
}

export interface Somebody {
  id: number;
  x: number;
  z: number;
}

/** What the director's clock turned up: new ones, ones cleared away, and ones whose game has changed. */
export interface Turn {
  added: Body[];
  gone: number[];
  owned: [number, number | null][];
}

export class Director {
  readonly bodies = new Map<number, Body>();
  private next = 1;
  /** homes owed one: which, and when */
  private due: { home: number; at: number }[] = [];

  constructor(private homes: Home[], private spot: (home: Home) => { x: number; y: number; z: number } | null, private rnd: () => number = Math.random) {
    homes.forEach((h, k) => {
      for (let n = 0; n < h.n; n++) this.due.push({ home: k, at: 0 });
    });
  }

  /**
   * A spot for one more of the bunker's still ones: in a room or passage none of the others of its home lives in, and
   * of those, one among the furthest from where they live, so that they are through the whole of it (picked at random
   * from the spots at least seven tenths as far off as the furthest).
   */
  private apart(k: number): { x: number; y: number; z: number } | null {
    const spots = this.homes[k].inside ?? [], mates = [...this.bodies.values()].filter((b) => !b.diedAt && b.home === k);
    if (!spots.length) return null;
    const room = (x: number, z: number) => spots.find((s) => Math.abs(s[0] - x) < 0.2 && Math.abs(s[2] - z) < 0.2)?.[3];
    const taken = new Set(mates.map((b) => room(b.h[0], b.h[1])));
    const far = (s: Spot) => mates.reduce((d, b) => Math.min(d, Math.hypot(b.h[0] - s[0], b.h[1] - s[2])), 1e9);
    let off = spots.map((s) => (s[3] !== undefined && taken.has(s[3]) ? 0 : far(s)));
    // (every room taken: then only how far)
    if (Math.max(...off) <= 0) off = spots.map(far);
    const most = Math.max(...off), pick = spots.filter((_, n) => off[n] >= most * 0.7);
    const s = pick[Math.floor(this.rnd() * pick.length)];
    return { x: s[0], y: s[1], z: s[2] };
  }

  /** one more about a home, somewhere nobody living is near enough to watch it appear (null: no such spot this time) */
  private stand(home: number, now: number, living: Somebody[]): Body | null {
    const at = this.homes[home].still ? this.apart(home) : this.spot(this.homes[home]);
    if (!at || living.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < INFECTED.clear)) return null;
    // (and not where another of them is standing: two in one place can neither of them move)
    for (const o of this.bodies.values()) if (!o.diedAt && Math.hypot(o.s[0] - at.x, o.s[2] - at.z) < 1.5 && Math.abs(o.s[1] - at.y) < 2) return null;
    const b: Body = { i: this.next++, s: [at.x, at.y, at.z, this.rnd() * Math.PI * 2, I_IDLE, 0], hp: INFECTED.hp, own: null, h: [Math.round(at.x * 10) / 10, Math.round(at.z * 10) / 10], home, diedAt: 0, heard: now, struck: 0 };
    if (this.homes[home].still) b.w = 1;
    this.bodies.set(b.i, b);
    return b;
  }

  /**
   * One stood where it is asked for, by an admin (`/spawn infected`), whoever is watching. It lives nowhere (its
   * home is -1): where it was put is where it goes back to, and when it is dead nothing is owed in its place (see `hurt`).
   */
  place(x: number, y: number, z: number, now: number): Body {
    const b: Body = { i: this.next++, s: [x, y, z, this.rnd() * Math.PI * 2, I_IDLE, 0], hp: INFECTED.hp, own: null, h: [Math.round(x * 10) / 10, Math.round(z * 10) / 10], home: -1, diedAt: 0, heard: now, struck: 0 };
    this.bodies.set(b.i, b);
    return b;
  }

  /** a body cleared away before its time, by an admin: false if there is no such body lying (one alive is not cleared) */
  clear(i: number): boolean {
    if (!this.bodies.get(i)?.diedAt) return false;
    this.bodies.delete(i);
    return true;
  }

  /**
   * Once a second or so. `living` is everybody alive, with where they stand.
   * @param now milliseconds
   * @param wait a home whose dead are not to be put back yet, however long they have been owed (the bunker's,
   *   while its door stands open: 2026-10-13, "the zombies should not respawn at bunker until the door is shut
   *   again". Whoever has fought their way down has the place cleared for as long as they hold it.)
   */
  tick(now: number, living: Somebody[], wait?: (home: Home) => boolean): Turn {
    const turn: Turn = { added: [], gone: [], owned: [] };
    for (const b of [...this.bodies.values()]) {
      if (b.diedAt && now - b.diedAt > INFECTED.linger * 1000) {
        this.bodies.delete(b.i);
        turn.gone.push(b.i);
      }
    }
    // The ones that are owed. (It is the spot that has to be clear of the living, not the
    // whole place: somebody is nearly always somewhere in the village, and it would never
    // fill again.)
    for (const d of [...this.due]) {
      if (now < d.at || wait?.(this.homes[d.home])) continue;
      const b = this.stand(d.home, now, living);
      if (!b) continue;
      this.due.splice(this.due.indexOf(d), 1);
      turn.added.push(b);
    }
    // whose game moves each: the nearest living player's, kept until they are well out of range or somebody is much nearer
    for (const b of this.bodies.values()) {
      if (b.diedAt) continue;
      let best: Somebody | null = null, bd = INFECTED.own;
      for (const p of living) {
        const d = Math.hypot(p.x - b.s[0], p.z - b.s[2]);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      const cur = b.own === null ? undefined : living.find((p) => p.id === b.own);
      const curD = cur ? Math.hypot(cur.x - b.s[0], cur.z - b.s[2]) : Infinity;
      // Upon somebody, it is their own game that moves it: they see its arm where it is and are hurt as it lands, with
      // no word of either to wait for. (Moved by a third player's game, they were hurt a fifth of a second and more
      // before the arm that did it came down, by a body drawn a metre behind where it was, 2026-12-27.)
      const prey = b.s[5] ? living.find((p) => p.id === b.s[5]) : undefined;
      if (prey && Math.hypot(prey.x - b.s[0], prey.z - b.s[2]) < INFECTED.hold) {
        // (not in the middle of a blow, nor back and forth between two of them)
        if (prey.id === b.own || modeOf(b.s[4]) === I_ATTACK || (cur && now - (b.since ?? 0) < INFECTED.holdFor * 1000)) continue;
        best = prey;
      } else if (cur && curD < INFECTED.own * 1.2 && (!best || best.id === cur.id || bd > curD * 0.6)) continue;
      const to = best?.id ?? null;
      if (to === b.own) continue;
      b.own = to;
      b.heard = b.since = now;
      if (to === null) {
        b.s[4] = I_IDLE;
        b.s[5] = 0;
      }
      turn.owned.push([b.i, to]);
    }
    return turn;
  }

  /** Where the game that moves some of them says they are. What is believed is kept and returned, to be passed on. */
  report(by: number, rows: unknown, now: number): [number, ...IState][] {
    const out: [number, ...IState][] = [];
    if (!Array.isArray(rows)) return out;
    // (as many as one game may be given to move: an admin's horde stood about them, over and above the map's own)
    for (const r of rows.slice(0, 200)) {
      if (!Array.isArray(r) || r.length !== 7 || !r.every((v) => typeof v === 'number' && Number.isFinite(v))) continue;
      const b = this.bodies.get(r[0]);
      if (!b || b.diedAt || b.own !== by) continue;
      const [x, y, z, yaw, mode, after] = r.slice(1) as IState;
      if (!onWorld(x, z, -8) || Math.abs(y) > 500 || mode < I_IDLE || modeOf(mode) > I_ATTACK || partOf(mode) > BLOWS.length) continue;
      // no further than it could have run since it was last heard of (with room for a late message)
      const dt = Math.min(3, (now - b.heard) / 1000);
      if (Math.hypot(x - b.s[0], z - b.s[2]) > INFECTED.chase * 1.5 * dt + 2.5) continue;
      b.s = [x, y, z, yaw, Math.round(mode), Math.round(after)];
      b.heard = now;
      out.push([b.i, ...b.s]);
    }
    return out;
  }

  /**
   * A blow: believed when it is that game's to move, it is standing by whoever it hit, and
   * its arm has had time to come round again.
   */
  strikes(i: number, by: number, at: Somebody | undefined, now: number): boolean {
    const b = this.bodies.get(i);
    if (!b || b.diedAt || b.own !== by || !at) return false;
    if (Math.hypot(at.x - b.s[0], at.z - b.s[2]) > BLOW_REACH + INFECTED.late) return false;
    if (now - b.struck < INFECTED.swing * 800) return false;
    b.struck = now;
    return true;
  }

  /** It was hit. What it has left, and whether that was the end of it; null if there is no such body standing. */
  hurt(i: number, amount: number, now: number): { hp: number; dead: boolean } | null {
    const b = this.bodies.get(i);
    if (!b || b.diedAt || !(amount > 0)) return null;
    b.hp = Math.max(0, b.hp - amount);
    if (b.hp <= 0) {
      b.diedAt = now;
      b.s[4] = I_DEAD;
      b.s[5] = 0;
      b.own = null;
      // (owed from when it went down, not from when its body is cleared away; one an admin stood lived nowhere, and nothing is owed for it)
      if (b.home >= 0) this.due.push({ home: b.home, at: now + (this.homes[b.home].back ?? INFECTED.respawn) * 1000 });
    }
    return { hp: b.hp, dead: b.hp <= 0 };
  }

  /** everything standing or lying, for somebody who has just arrived */
  list(): InfectedInfo[] {
    // (where each is, to the centimetre, and which way it faces to the thousandth: told to the double's last digit, as
    // the games report it, the list for somebody arriving was twice what it needed to be, and with bodies lying five
    // minutes it holds six times as many of the dead, 2026-10-23)
    const c = (v: number) => Math.round(v * 100) / 100;
    return [...this.bodies.values()].map((b) => ({ i: b.i, s: [c(b.s[0]), c(b.s[1]), c(b.s[2]), Math.round(b.s[3] * 1000) / 1000, b.s[4], b.s[5]] as IState, hp: Math.round(b.hp * 10) / 10, own: b.own, h: b.h, ...(b.w ? { w: b.w } : {}) }));
  }
}
