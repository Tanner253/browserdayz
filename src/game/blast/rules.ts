// What a blast is made of: the kinds, their sizes and times, the dust of each ground, and the pictures' places on the sheet.
// (One part of blast.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import * as THREE from 'three';
import { ART as FLAMES_ART, type Fire } from '../flames';

/**
 * THE FIREBALL'S PICTURES: the one place that says where they come from and how many there are.
 *
 * As it stands they are stills: five of the photographs that came with the campfire (the same sheet the flames of
 * a fire are drawn from, so nothing more is fetched or held), each ball of a blast one of them for its whole life,
 * pushed about from inside so that it boils.
 *
 * To put a FILMED explosion in their place (a flipbook: its frames set out in a grid, read left to right and top
 * to bottom), change this and nothing else:
 *   sheet  – the picture's address
 *   film   – { cols, rows, frames }: every ball then plays the film once over its life, each frame melted into
 *            the next (the shader is handed both and how far between them it is)
 *   many   – a film is a whole explosion to a card where a still is one lick of it: 0.3 of the cards is plenty
 * `stills` is then not read. The colour is made the same way for either (from how hot each point of the picture
 * is: see the shader), so a film need only be bright where it burns and clear where it does not.
 */
export const FIREBALL = {
  sheet: FLAMES_ART.sheet,
  /** stills: where on the sheet each is, as pixels of a sheet `size` a side: left, top, right, bottom */
  size: 1024,
  stills: [
    [784, 123, 1009, 321], // a ball of fire rolling up on its stalk: most of every fireball is this
    [787, 536, 1012, 800], // a round ball of it
    [137, 158, 540, 525], // a hot yellow heart
    [786, 330, 1010, 528], // a net of thin flame: what a ball leaves as it goes
    [550, 328, 775, 526], // red rags of flame: the same
  ] as [number, number, number, number][],
  film: null as null | { cols: number; rows: number; frames: number },
  many: 1,
};

/** the sheet of puffs, clods, streaks and rings: which tile is which (scripts/blast.mjs sets them out in this order, and blast.json says so again) */
export const TILES = ['smoke_04', 'smoke_05', 'smoke_06', 'smoke_07', 'smoke_08', 'smoke_02', 'dirt_01', 'dirt_02', 'dirt_03', 'trace_01', 'fire_01', 'scorch_03', 'scorch_01', 'smoke_10', 'circle_05', 'circle_01'];

export const T = { puffs: [0, 1, 2, 3, 4, 5], clods: [6, 7, 8], streak: 9, embers: 10, burn: 11, rays: 12, ring: 13, dot: 14, hoop: 15 };

export const ART = { sheet: 'assets/fx/blast.webp', figures: 'assets/fx/blast.json', thrown: 'assets/fx/burst.bin' };

type Rect = [number, number, number, number];

export const tile = (i: number): Rect => [(i % 4) / 4, Math.floor(i / 4) / 4, ((i % 4) + 1) / 4, (Math.floor(i / 4) + 1) / 4];

export type BlastKind = 'grenade' | 'frag' | 'drum' | 'vehicle';

/** what a blast can be standing on, as far as what it throws and what dust it raises go */
export type Ground = 'grass' | 'dirt' | 'rock' | 'gravel' | 'asphalt' | 'concrete' | 'snow' | 'wood' | 'metal' | 'other';

/** cards drawn at once, of all blasts together (a car going up is about a hundred) */
export const MOST = 400;

/** blasts throwing ground at once */
export const THROWS = 4;

/** burnt patches kept on the ground: the oldest goes when there are more (six to a blast); and each fades out after its
 * time, as blood does (MARK_LIFE, src/game/effects.ts: "explosive black powder residue left behind needs to be cleaned up") */
export const BURNS = 60;

export const BURN_LIFE = 120, BURN_FADE = 30;

/** the wind smoke leans with, metres a second (the same that a fire's smoke leans with: src/game/effects.ts) */
export const WIND = { x: 0.45, z: 0.28 };

/**
 * How much of a blast is made, by how far off it is: all of it within `full` metres; out to `some`, half the
 * cards, no sparks or spray and a third of the thrown ground (and the same for a third blast while two are going,
 * however near); beyond, the flash, a few balls of fire and its smoke; past `none`, nothing (the air has it).
 */
export const TIER = { full: 70, some: 220, none: 900, thrownTo: 95, atOnce: 2 };

/**
 * What each kind of blast is. Lengths are metres and are HALF the width of a card unless said; times are seconds.
 *   flash   – half the width of the glow as it comes and as it goes
 *   fire    – n balls of fire, each from r[0] to r[1], living life[0] to life[1]; thrown `out` and `rise` (m/s),
 *             lifted by `lift` (m/s²); born over the first `over` seconds; `heat` at birth (1 is a flame; over 1, whiter)
 *   smoke   – n puffs, r, life, thrown `out` and `up` (m/s), `lift`; how dark at first and how pale as they thin
 *             (0 black, 1 white); `lit`: how much of the fire's light is on them, dying over `litFor`; born `over`
 *   column  – for fuel: n more puffs fed in over `over` seconds from over the fire, climbing at `up` m/s for `life`
 *   dust    – n puffs rolled out along the ground to `reach`
 *   ring, shock – how far out the ring of dust rolls, and the thin quick ring: [how far, how long]
 *   spray, embers – cards of clods, and of embers; sparks: n, how fast, how long
 *   thrown  – the ground it throws: `size` of the download's own (which throws 4 m up and 2.5 to 8 m out)
 *   burn    – how wide the ground is left burnt (the whole width)
 *   light   – the lamp: `flash` strong at the first, gone in `fast`; then `ball` strong while the fireball lasts (`ballFor`)
 *   shake   – how hard the view is shaken, at the blast itself
 *   flames  – for fuel: little fires left burning on the ground for a few seconds
 */
export const KIND = {
  // (a frag's and a 40 mm round's: their fire half again as big and twice as long, lit while it lasts. At a fifth of a
  // second it was gone before it was seen: the owner, 2026-10-19, "m32 explosion and maybe grenades are missing the fire")
  grenade: {
    flash: [1.5, 2.5],
    fire: { n: 11, r: [0.45, 1.9], life: [0.45, 0.75], out: 5, rise: 3, lift: 1, over: 0.08, heat: 1.7 },
    smoke: { n: 9, r: [0.55, 2.7], life: [3.0, 4.4], out: 3.2, up: [3.5, 7.5], lift: 0.9, dark: 0.11, pale: 0.21, lit: 0.28, litFor: 0.14, over: [0.03, 0.15] },
    column: null as null | { n: number; r: number[]; life: number[]; up: number; over: number[]; from: number },
    dust: { n: 10, reach: 5, r: [0.45, 1.5], life: [1.5, 2.5] },
    ring: 4.2, shock: [4, 0.13],
    spray: 3, embers: 2, sparks: { n: 14, speed: [11, 26], life: [0.22, 0.6] },
    thrown: 0.7, burn: 2.0,
    light: { flash: 260, fast: 0.2, ball: 70, ballFor: 0.5, reach: 30, color: [1, 0.72, 0.4] },
    shake: 0.02, flames: 0,
  },
  // (the frag: the grenade's twice over, every length doubled and more of everything to fill it, as its blast reaches
  // twice as far: the owner, 2026-10-19, "regular grenades t4-5 and do 2x damage and 2x blast radius and 2x explosion size")
  frag: {
    flash: [3.0, 5.0],
    fire: { n: 18, r: [0.9, 3.8], life: [0.55, 0.9], out: 10, rise: 6, lift: 2, over: 0.1, heat: 1.7 },
    smoke: { n: 14, r: [1.1, 5.4], life: [3.6, 5.2], out: 6.4, up: [5, 11], lift: 1.6, dark: 0.11, pale: 0.21, lit: 0.32, litFor: 0.2, over: [0.03, 0.2] },
    column: null as null | { n: number; r: number[]; life: number[]; up: number; over: number[]; from: number },
    dust: { n: 16, reach: 10, r: [0.9, 3.0], life: [1.8, 3.0] },
    ring: 8.4, shock: [8, 0.16],
    spray: 5, embers: 3, sparks: { n: 22, speed: [16, 36], life: [0.3, 0.8] },
    thrown: 1.4, burn: 4.0,
    light: { flash: 420, fast: 0.24, ball: 110, ballFor: 0.7, reach: 60, color: [1, 0.72, 0.4] },
    shake: 0.035, flames: 0,
  },
  drum: {
    flash: [2.0, 3.4],
    fire: { n: 14, r: [0.55, 2.2], life: [0.75, 1.3], out: 3.4, rise: 3.6, lift: 2.2, over: 0.22, heat: 1.6 },
    smoke: { n: 12, r: [0.8, 3.4], life: [3.2, 5.2], out: 2.8, up: [3.2, 6.2], lift: 1.5, dark: 0.022, pale: 0.09, lit: 0.45, litFor: 0.36, over: [0.1, 0.6] },
    column: { n: 12, r: [1.0, 3.9], life: [6.5, 9], up: 2.4, over: [0.5, 3.2], from: 2.2 },
    dust: { n: 12, reach: 6.5, r: [0.5, 1.8], life: [1.6, 2.8] },
    ring: 6, shock: [6, 0.16],
    spray: 4, embers: 3, sparks: { n: 18, speed: [10, 24], life: [0.3, 0.8] },
    thrown: 1.0, burn: 3.2,
    light: { flash: 420, fast: 0.25, ball: 110, ballFor: 1.4, reach: 42, color: [1, 0.62, 0.3] },
    shake: 0.03, flames: 3,
  },
  vehicle: {
    flash: [2.4, 4.0],
    fire: { n: 18, r: [0.7, 2.7], life: [0.85, 1.45], out: 4.0, rise: 4.0, lift: 2.4, over: 0.28, heat: 1.6 },
    smoke: { n: 14, r: [0.9, 3.9], life: [3.6, 5.6], out: 3.2, up: [3.4, 6.6], lift: 1.6, dark: 0.018, pale: 0.08, lit: 0.5, litFor: 0.4, over: [0.1, 0.7] },
    column: { n: 14, r: [1.1, 4.4], life: [7, 10], up: 2.5, over: [0.6, 3.6], from: 2.6 },
    dust: { n: 12, reach: 7.5, r: [0.55, 2.0], life: [1.7, 3.0] },
    ring: 7, shock: [7, 0.18],
    spray: 4, embers: 4, sparks: { n: 26, speed: [10, 28], life: [0.35, 1.0] },
    thrown: 1.1, burn: 4.2,
    light: { flash: 520, fast: 0.28, ball: 140, ballFor: 1.6, reach: 48, color: [1, 0.6, 0.28] },
    shake: 0.036, flames: 0,
  },
};

/**
 * A drum's blast and a car's are drawn so much bigger than the figures above (2026-10-13: "exploding barrels should
 * have larger explosion SFX ... Cars should also have larger explosion SFX size (maybe 15% for each)"): everything
 * that is a size or a reach, and how fast it throws itself out, so that it is the same blast, larger.
 */
const BIGGER = 1.15;

for (const k of [KIND.drum, KIND.vehicle]) {
  const by = (a: number[]) => a.forEach((v, i) => (a[i] = v * BIGGER));
  by(k.flash);
  by(k.fire.r);
  k.fire.out *= BIGGER; k.fire.rise *= BIGGER; k.fire.lift *= BIGGER;
  by(k.smoke.r); by(k.smoke.up);
  k.smoke.out *= BIGGER; k.smoke.lift *= BIGGER;
  if (k.column) { by(k.column.r); k.column.up *= BIGGER; k.column.from *= BIGGER; }
  k.dust.reach *= BIGGER; by(k.dust.r);
  k.ring *= BIGGER; k.shock[0] *= BIGGER;
  k.thrown *= BIGGER; k.burn *= BIGGER;
  k.light.reach *= BIGGER;
}

/** the dust a blast raises off each kind of ground, and what its spray of clods is the colour of (as light sent back: 1 is white) */
export const DUST: Record<Ground, [number, number]> = {
  grass: [0x6f6448, 0x2a2318], dirt: [0x6a5a44, 0x2a2016], rock: [0x8d877c, 0x4a4640], gravel: [0x8a8070, 0x46413a], asphalt: [0x5a5856, 0x1c1b1a],
  concrete: [0xa09a90, 0x56524c], snow: [0xcfd5dc, 0xb8bec6], wood: [0x8a6a48, 0x3a2a1a], metal: [0x707070, 0x1a1a1a], other: [0x777060, 0x2c2a26],
};

/**
 * What the thrown ground is painted with: pictures the game has already, by their names in the manifest, a
 * layer each (the last is plain white, for snow). The first four are the ground's own four, with the tints the
 * ground gives them (src/world/terrain.ts): a clod thrown out of the grass is that grass.
 */
export const PAINTS = ['leafy_grass', 'brown_mud_leaves_01', 'aerial_rocks_02', 'rocks_ground_02', 'asphalt_02', 'concrete_floor_worn_001', 'rusty_corrugated_iron'];

export const PAINT_PX = 512;

/** for each ground: the layer and tint of the top of a piece, the layer and tint of what was under it, and how many metres a picture is laid over */
export const THROWN: Partial<Record<Ground, { top: number; tint: number[]; side: number; under: number[]; lay: number }>> = {
  grass: { top: 0, tint: [0.74, 0.97, 0.53], side: 1, under: [0.5, 0.44, 0.36], lay: 1.6 },
  dirt: { top: 1, tint: [0.85, 0.93, 0.73], side: 1, under: [0.5, 0.44, 0.36], lay: 1.5 },
  rock: { top: 2, tint: [0.9, 0.98, 0.8], side: 3, under: [0.7, 0.69, 0.66], lay: 3.0 },
  gravel: { top: 3, tint: [0.82, 0.85, 0.69], side: 3, under: [0.6, 0.58, 0.54], lay: 1.3 },
  asphalt: { top: 4, tint: [1, 1, 1], side: 3, under: [0.55, 0.53, 0.5], lay: 2.0 },
  concrete: { top: 5, tint: [1, 1, 1], side: 3, under: [0.75, 0.74, 0.72], lay: 2.0 },
  snow: { top: 7, tint: [0.8, 0.83, 0.88], side: 7, under: [0.62, 0.65, 0.7], lay: 2.0 },
  // (a car throws itself: plate and panel, burnt black)
  metal: { top: 6, tint: [0.1, 0.085, 0.075], side: 6, under: [0.05, 0.045, 0.04], lay: 1.2 },
};

/** the thrown ground: seconds it lies where it fell, seconds it then takes to sink into the ground, and how far it sinks (of the size it is thrown at) */
export const LIES = { for: 4, sinks: 2.5, by: 0.3 };

/**
 * Where the thrown ground comes down. The download lands every piece on one level floor; the game's ground is
 * not one. Round each blast the ground is looked for at `n` by `n` places, out to `out` of the furthest the pieces
 * go, and how far each stands over or under the blast's own slope is kept: a piece comes down by as much as the
 * ground does where it is bound for (read between the four places nearest).
 */
export const LAND = { n: 9, out: 0.75 };

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export const pick = <X>(a: X[]) => a[Math.floor(Math.random() * a.length)];

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const _DOWN = { x: 0, y: -1, z: 0 };

/** one card of a blast */
export interface Card {
  live: boolean;
  of: Blast | null;
  /** seconds yet before it is there at all; how long it has been; how long it lasts */
  wait: number;
  age: number;
  life: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
  /** how fast it is slowed; how fast it falls (less than nothing: it rises); how much of the wind it takes */
  drag: number;
  fall: number;
  wind: number;
  /** half its width as it comes and as it goes, how soon it is nearly as big as it gets (1 evenly; 3 at once, then slowly), and its height over its width */
  r0: number;
  r1: number;
  swell: number;
  tall: number;
  turn: number;
  spin: number;
  /** 0 faces the eye; 1 a streak along the way it flies (`long`: seconds of its flight it is as long as); 2 lies flat on ground that faces `n` */
  lies: 0 | 1 | 2;
  long: number;
  n: THREE.Vector3;
  rect: Rect;
  /** it is one of the fireball's pictures (and which, where they are stills) */
  fire: boolean;
  /** its colour as it comes and as it goes, how much of it there is at its most, the seconds it comes in over, and the share of its life from which it goes */
  c0: number[];
  c1: number[];
  a: number;
  in: number;
  out: number;
  /** how much of it is light and not body (a spark is all light) */
  glow: number;
  /** how thick its picture is read (1 as it is; more, and its thin parts are solid: a clod) and how dark its heart is against its edge */
  thick: number;
  heart: number;
  /** fire: its heat as it comes and as it goes. Smoke: how much of the fire's light is on it, and the seconds that takes to die */
  h0: number;
  h1: number;
  /** nothing of it is drawn under this height, and it comes in over this much above it */
  floor: number;
  soft: number;
  own: number;
  /** how far from the eye it is, squared: what the cards are put in order by */
  far: number;
}

export interface Blast {
  kind: BlastKind;
  /** where it went off, the ground under it (if any is near), and the way that ground faces */
  at: THREE.Vector3;
  foot: THREE.Vector3;
  up: THREE.Vector3;
  grounded: boolean;
  ground: Ground;
  age: number;
  tier: 0 | 1 | 2;
  /**
   * What stands round it: each wall near it as a place on the wall and the way the wall faces (toward the blast).
   * Nothing of the blast is let through one. `roofed`: there is a roof over it, at `top`. `room`: the most a card
   * of it may be, half its width: half the narrowest way between two walls, or half the height of the room.
   */
  walls: { q: THREE.Vector3; n: THREE.Vector3 }[];
  roofed: boolean;
  top: number;
  room: number;
  /** seconds until its sound reaches the eye, and the view is shaken */
  heard: number;
  shake: number;
  /** the little fires it left: each with when it catches, burns and dies */
  fires: { fire: Fire; from: number; to: number; most: number }[];
  /** which of the throws is its (-1: none) */
  throw: number;
  /** when nothing of it is left */
  over: number;
}
