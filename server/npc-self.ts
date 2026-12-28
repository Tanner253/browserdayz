// What one of the server's survivors is, how many there are and where, and the small questions every part of its mind asks
// (server/npcs.ts is their coming, their ten ticks a second and their end; npc-fight.ts the fight; npc-plans.ts what they are about).

import { F_CROUCH, F_PRONE, NPC_FROM, type Pose } from '../src/net/protocol';
import type { ItemInstance } from '../src/sim/items';
import type { Ground } from '../src/sim/animal-ground';
import type { Legs } from '../src/sim/legs';
import type { Vec3 } from '../src/sim/grenades';
import { clients, type Client } from './players';
import { away } from './gate';
import { safe } from './camp';
import { floorsAt, walkOn, type Seek, type Spot } from './npc-walk';
import { sightOn } from './npc-sight';
import type { Style } from './npc-mind';
import type { Trip } from './npc-plans';
import type { Road } from './npc-roads';

/** how many there are (NPCS=0 for none), and the numbers they go by */
export const NPC = {
  count: process.env.NPCS === undefined ? -1 : Math.max(0, Number(process.env.NPCS) || 0),
  /**
   * how many live where, west to east (the owner, 2026-11-15: "too many of them are in the desert where players spawn,
   * we should add more the more east we go, maybe 3 in the desert zone, 8 in the middle and 12 in the far east"): the
   * desert to the ridge's crest, the green land to the old square's edge, the square. NPCS=n: n of them, anywhere.
   */
  // (halved, 2026-11-15, the owner: "can we reduce the amount of bandits its too many")
  zones: [{ to: -2250, n: 2 }, { to: -768, n: 4 }, { to: Infinity, n: 6 }],
  /** how often three, and how often two, come together and keep together ("maybe some of the ai stick together so theres duos") */
  three: 0.25,
  duo: 0.4,
  /** a player's own paces, so that the legs a game draws fit the ground covered (the owner, 2026-11-15: "the bandits
   * movement animations dont always look natural"): a walk, the jog a player goes about at, a sprint */
  walk: 1.7,
  jog: 4.0,
  run: 6.0,
  hp: 100,
  /** seconds its body lies before it is gone, and before another comes to the map in its place */
  lies: 300,
  back: [150, 330] as [number, number],
  /** no nearer a player than this where it comes to the map, metres */
  apart: 140,
  /** and nobody is seen or shot at this soon after they come into the world, ms: one may be standing where they wake */
  grace: Number(process.env.NPC_GRACE ?? 30000),
  /** NPC_AIM=0: never a hit (a test). And how much of a round's harm theirs does: a quarter of a player's (the owner,
   * 2026-11-15: "the bandits should do 25% normal damage"), as one meets them alone and they are many */
  aim: Number(process.env.NPC_AIM ?? 1),
  harm: 0.25,
};

/**
 * What one carries and wears: a gun (and how many rounds a burst is), what is on it, and which of NPC.zones it is met
 * in (the owner, 2026-11-15: "ai weapons should be scaled from west to east matching loot tiers so desert has pistols
 * npc and far east has ak npc"): pistols in the desert, pistols and the short guns in the green land, rifles in the east.
 */
export const KITS: { w: string; burst: [number, number]; g: string[]; in: number[] }[] = [
  { w: 'ak', burst: [2, 4], g: ['field_jacket', 'cargo_pants', 'hiking_boots', 'sack_pack'], in: [2] },
  { w: 'ak', burst: [2, 3], g: ['quilted_jacket', 'combat_trousers', 'hiking_boots', 'beanie'], in: [2] },
  { w: 'ar15', burst: [2, 3], g: ['tactical_jacket', 'combat_trousers', 'hiking_boots', 'sack_pack'], in: [2] },
  { w: 'aks74u', burst: [2, 5], g: ['tracksuit_jacket', 'tracksuit_pants', 'trainers'], in: [1, 2] },
  { w: 'mpa', burst: [3, 5], g: ['leather_jacket', 'jeans', 'work_boots', 'beanie'], in: [1] },
  { w: 'm9', burst: [1, 3], g: ['hoodie', 'jeans', 'trainers'], in: [0, 1] },
  { w: 'colt', burst: [1, 2], g: ['hoodie', 'work_trousers', 'work_boots'], in: [0, 1] },
  { w: 'm9', burst: [1, 2], g: ['quilted_jacket', 'combat_trousers', 'hiking_boots', 'beanie'], in: [0] },
];

/**
 * How far off each gun is fired from, metres (the owner, 2026-11-15: "the ai are shooting players from WAY too far
 * away"): past it one does not fire, it works nearer. A pistol is a gun for across a yard, a rifle for across a field.
 */
export const REACH: Record<string, number> = { m9: 35, colt: 35, mpa: 50, aks74u: 70, ak: 100, ar15: 110 };

export const reachOf = (n: Npc) => (REACH[n.w] ?? 60) * (n.style === 'marksman' ? 1.3 : 1);

export type State = 'roam' | 'alert' | 'fight' | 'hunt';

/** One, two or three that keep together: the first of them left alive leads, and what they are about is the party's (npc-plans.ts). */
export interface Band {
  id: number;
  all: Npc[];
  /** how many they mean to be: whoever comes next to their land joins a party that is short */
  want: number;
  trip: Trip | null;
  /** and the way they are going there by (npc-roads.ts) */
  road: Road | null;
  /** how many times running no way was found to where they were bound */
  lost: number;
  /** the last place they were bound for; when whoever leads next thinks, and until when they are about no plan at all */
  was: string;
  thinkAt: number;
  restUntil: number;
  /** when they may next be drawn to a fight that is not theirs */
  heardAt: number;
  /** the parties they have let by, and when; the one before them now; and the one they are giving room */
  met: Map<number, number>;
  greet: { of: Band; until: number } | null;
  shy: { of: Band; until: number } | null;
}

export interface Npc extends Legs {
  id: number;
  /** which of NPC.zones it lives in, and those it goes about with */
  zone: number;
  band: Band;
  name: string;
  pose: Pose;
  w: string;
  m: string[];
  g: string[];
  bd: number;
  vo: number;
  burst: [number, number];
  hp: number;
  alive: boolean;
  diedAt: number;
  home: { x: number; z: number; r: number };
  state: State;
  /** where it is going, and how fast */
  to: { x: number; z: number; y?: number } | null;
  /** the way there round what stands between, once walking straight at it has failed: which `to` it is for, when it
   * may next be looked for, and how near the end it has got and when (it gives up what it gets no nearer) */
  way: Spot[];
  wayFor: object | null;
  wayAt: number;
  /** a way it is looking for */
  search: Seek | null;
  tries: number;
  /** how many times running it has not got where it was going */
  fails: number;
  progD: number;
  progAt: number;
  pace: number;
  /** it has taken a step this tick (one that has not pulls up: see `eased`), and how far up or down it is seen to look */
  went: boolean;
  looks: number;
  waitUntil: number;
  vx: number;
  vz: number;
  /** who it is fighting, where it last saw them, which way they were going, and when */
  foe: number;
  last: Vec3;
  lastV: [number, number];
  sawAt: number;
  /** how nearly it knows of each it has had in view (1: it does), and the way to one it half knows of (it stops and looks) */
  aware: Map<number, number>;
  wary: number;
  /** the way it looks while it stands about: out of a window, down a street */
  gaze: number;
  gazeAt: number;
  /** whether it has gone round for another line since it lost them; the places it has yet to look for one lost, and when it goes on */
  flanked: boolean;
  seek: number;
  seekAt: number;
  /** the fight: its cover (and whether it only has to stand up there to fire), where it fires from, and what it is at */
  cover: (Spot & { low: boolean }) | null;
  peek: Spot | null;
  act: 'hide' | 'out' | 'fire' | 'back' | 'open';
  until: number;
  left: number;
  nextShot: number;
  mag: number;
  /** when it may next look for cover, and when it was last hit */
  coverAt: number;
  /** when it next leaves the cover it has for cover nearer them */
  pushAt: number;
  hitAt: number;
  /** its sights: how far off their chest they are, across and up, metres where they stand; how many rounds of climb
   * are in the gun; and how good a shot it is (1: middling) */
  ax: number;
  ay: number;
  kick: number;
  skill: number;
  /** the kind of fighter it is and how much nerve it has, 0 to 1 (server/npc-mind.ts); whether it opens by going round;
   * whether it has broken off once already; and whether it fires on where they went out of sight */
  style: Style;
  nerve: number;
  goRound: boolean;
  broke: boolean;
  pin: boolean;
  /** what it has: what a magazine holds and the rounds beside those in the gun (none left: `dry`, and it runs),
   * dressings and when the one going on is on, and what it has picked up */
  cap: number;
  rounds: number;
  dry: boolean;
  bandages: number;
  healAt: number;
  pack: ItemInstance[];
  /** what it is about with nobody to fight: a walk, lying up by a road (`lie`: down there), or gone to pick something up */
  plan: 'walk' | 'lie' | 'loot';
  lie: boolean;
  lootUid: string;
  lootAt: number;
}

/** NPC_LOG=1: what each is at said in the server's log, for a test */
export const SAY = !!process.env.NPC_LOG;

/** the ground as the animals have it, once it is made (npcs.ts startNpcs) */
export let ground: Ground;
export const groundIs = (g: Ground) => {
  ground = g;
  walkOn(g);
  sightOn(g);
};

export const npcs = new Map<number, Npc>();

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export const pick = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];

/** a player one may know of and shoot at: alive, there, not an admin unseen or unhurt, not at the traders' */
export const fair = (c: Client | undefined): c is Client => !!c && c.alive && !c.power.hidden && !c.power.god && !away(c) && !safe(c.pose[0], c.pose[2]) && Date.now() - (c.lifeAt ?? 0) > NPC.grace;

/** whoever one may fight: a player, or another of them */
export type Foe = Client | Npc;

export const isNpc = (f: Foe): f is Npc => f.id >= NPC_FROM;

export const foeOf = (id: number): Foe | undefined => (id >= NPC_FROM ? npcs.get(id) : clients.get(id));

export const okFoe = (f: Foe | undefined): f is Foe => !!f && (isNpc(f) ? f.alive : fair(f));

/**
 * The floors above a place that it may make for: none in a building where the stairs were looked for and not found (a
 * loft up a ladder, a roof), by 6 m squares, so that a way which is not there is looked for once.
 */
export const noStairs = new Set<number>();

export const sq = (x: number, z: number) => Math.floor(x / 6) * 65536 + Math.floor(z / 6);

export const upper = (x: number, z: number) => (noStairs.has(sq(x, z)) ? [] : floorsAt(x, z).filter((y) => y < ground.height(x, z) + 7.5));

/** those of a party who are left, whoever leads it first; who that is; and the number two parties know each other by (npc-mind.ts) */
export const those = (b: Band) => b.all.filter((n) => n.alive);
export const leadOf = (b: Band): Npc | undefined => b.all.find((n) => n.alive);
export const partyOf = (n: Npc) => n.band.id;

export const spotOf = (n: Npc): Spot => ({ x: n.pose[0], y: n.pose[1], z: n.pose[2] });

/** how fast they are going, across the ground, from the last two places their game told of */
export function going(c: Foe): [number, number] {
  if (isNpc(c)) return [c.vx, c.vz];
  const tr = c.trail, a = tr && tr.length > 1 ? tr[tr.length - 2] : null, b = tr?.[tr.length - 1];
  if (!a || !b) return [0, 0];
  const dt = Math.max(0.05, (b.t - a.t) / 1000);
  return [(b.p[0] - a.p[0]) / dt, (b.p[2] - a.p[2]) / dt];
}

/** where on them it aims: the chest as they stand, crouch or lie */
export const chestOf = (p: Pose): Vec3 => [p[0], p[1] + (p[5] & F_PRONE ? 0.3 : p[5] & F_CROUCH ? 0.8 : 1.15), p[2]];
