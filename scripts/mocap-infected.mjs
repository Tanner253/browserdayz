// The infected's own movements, from Higgsfield's rigging library (the owner, 2026-10-25: "our zombies animations and
// rigging is subject to be redone now as well ... higgsfield can give us way better dyanmic zombies"), and made a sick
// body's here (the owner, 2026-12-27: "they run to 'normal' and not like zombies would run, and their hitting animations
// are low quality and delayed it feels lioke"): scripts/mocap-wreck.mjs is what is done to them.
//   node scripts/mocap-infected.mjs       public/assets/characters/moves-infected.glb, its table src/game/infected-moves.json
//   node scripts/clip-look.mjs zRage,...  what came of it, drawn as figures of rods (a second)
// (from a worktree, set ZONA_MAIN to the main checkout: assets-src is only there)
//
// The library's were played by Meshy, 8 credits a movement: on the Villager in 2026-10-25 (assets-src/incoming/higgsfield/
// zombies/anim), the rest on the plain body on 2026-12-27; a few are the survivors' own harvest (SRC).
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { close, heelFirst, leftOf, readClip, reshape, wayOf } from './mocap-pose.mjs';
import { ROOT, SRC, loadBody, carry } from './mocap-carry.mjs';
import { writeMoves } from './mocap-write.mjs';
import { carriage, FWD, SIDE, UP, arm, join, lurched, once, pinned, wreck } from './mocap-wreck.mjs';

const ZOMBIES = path.join(SRC, '..', '..', 'zombies', 'anim');

const HANG = { hang: 0.85, fwd: 0.35, out: 0.16, bend: 0.3, swing: 0.4 };
/**
 * The runs. DayZ's are the rule: the chest thrown out in front and the head leading it, the arms loose and uneven, one
 * foot heavier than the other, a stagger now and then. Each is several strides long, no two of them alike.
 */
const RUNS = {
  // bent nearly double and flat out, both arms trailing and thrown about by its own steps
  zRage: { from: 'RunFast', dir: ZOMBIES, sick: { n: 5, seed: 11, stride: 0.72, hip: -0.12, pitch: -0.12, neck: 1.2, look: -0.34, heavy: [0.05, 0.03], lurch: 0.12, list: 0.08, twist: 0.12, roll: 0.07, loll: 0.12, trips: { 3: 0.6 }, L: { ...HANG, fwd: 0.75, out: 0.3, swing: 0.55 }, R: { ...HANG, fwd: 0.35, out: 0.34, swing: 0.7, bend: 0.5 } } },
  // one arm out at them, the other dragged behind it, and lurching off its bad side
  zGrasp: { from: 'Female_Throwing_Stance_Charge', dir: ZOMBIES, square: 0.35, sick: { n: 4, seed: 23, stride: 0.66, hip: 0.06, pitch: 0.02, neck: 1.1, look: -0.12, heavy: [0.075, 0.03], lurch: 0.14, list: -0.1, twist: 0.08, roll: 0.09, loll: -0.2, lift: [0.75, 1], trips: { 2: 0.45 }, L: { hang: 0.8, fwd: 1.25, out: 0.12, bend: 0.25, swing: 0.16, droop: 0.5, jolt: 0.16 }, R: { hang: 0.55, fwd: -0.45, out: 0.4, bend: 0.3, swing: 0.25 } } },
  // the arms hung in front of it like dead weight, the head swung from side to side over them
  zLope: { clear: 0.11, from: 'run_fast_8_id536', dir: ZOMBIES, sick: { n: 4, seed: 31, stride: 1.08, hip: 0.12, pitch: 0.22, neck: 1.05, heavy: [0.035, 0.07], lurch: 0.13, list: 0.05, twist: 0.2, roll: 0.08, loll: 0.24, lift: [1, 0.8], trips: { 1: 0.7 }, L: { ...HANG, hang: 0.95, fwd: 0.62, swing: 0.32, bend: 0.12 }, R: { ...HANG, hang: 0.95, fwd: 0.55, swing: 0.38, bend: 0.1, off: 0.12 } } },
  // one leg stiff: thrown forward off the good one, the body pitched over it, an arm across its belly
  zHobble: { from: 'run_fast_10', dir: ZOMBIES, sick: { n: 4, seed: 47, stride: 1.18, hip: 0.1, pitch: 0.36, neck: 0.95, heavy: [0.025, 0.1], lurch: 0.16, list: -0.14, twist: 0.1, roll: 0.14, loll: -0.16, lift: [1.1, 0.45], sway: 0.04, trips: { 2: 0.5 }, L: { ...HANG, fwd: 0.2, out: 0.42, swing: 0.6, bend: 0.5 }, R: { hang: 0.85, fwd: 0.35, out: 0.05, bend: 1.35, across: 0.7, swing: 0.1 } } },
  // the heavy ones: head down, arms held out from the body, each foot stamped
  zStampede: { from: 'Male_Head_Down_Charge', dir: ZOMBIES, sick: { n: 4, seed: 59, stride: 0.72, low: 0.05, hip: 0.1, pitch: 0.24, neck: 0.8, heavy: [0.075, 0.09], lurch: 0.12, twist: 0.26, roll: 0.12, loll: 0.1, wide: 0.05, sway: 0.045, trips: { 3: 0.35 }, L: { hang: 0.75, fwd: 0.5, out: 0.5, bend: 0.7, swing: 0.4, across: 0.35 }, R: { hang: 0.75, fwd: 0.42, out: 0.55, bend: 0.75, swing: 0.45, across: 0.35 } } },
  // both arms out after them, never level, clutching at every step
  zClutch: { from: 'Run_03', dir: SRC, sick: { n: 4, seed: 71, stride: 0.7, hip: 0.08, pitch: 0.1, neck: 1.0, heavy: [0.05, 0.06], lurch: 0.1, list: 0.07, twist: 0.12, roll: 0.07, loll: 0.18, trips: { 1: 0.55 }, L: { hang: 0.85, fwd: 1.42, out: 0.16, bend: 0.12, swing: 0.2, droop: 0.55, jolt: 0.14 }, R: { hang: 0.85, fwd: 1.0, out: 0.2, bend: 0.4, swing: 0.3, droop: 0.4, jolt: 0.18, off: 0.2 } } },
  // the thin quick ones: up on its toes, all elbows, the arms flung about over a body that does not keep up with its legs
  zScuttle: { from: 'Lean_Forward_Sprint', dir: SRC, sick: { n: 5, seed: 83, stride: 0.8, low: 0.06, hip: 0.12, pitch: 0.36, neck: 1.0, heavy: [0.03, 0.045], lurch: 0.12, list: -0.06, twist: 0.3, roll: 0.09, loll: -0.24, trips: { 2: 0.4 }, L: { hang: 0.8, fwd: 0.95, out: 0.34, bend: 0.85, swing: 0.6 }, R: { hang: 0.8, fwd: 0.5, out: 0.5, bend: 1.05, swing: 0.7, off: 0.15 } } },
  // going to see what a noise was: too fast for its walk, half falling into every step
  zHurry: { from: 'Limping_Walk_3', dir: ZOMBIES, square: 0.4, sick: { n: 2, seed: 97, stride: 1.25, hip: 0.08, pitch: 0.2, neck: 0.9, heavy: [0.02, 0.05], lurch: 0.08, list: 0.06, twist: 0.05, roll: 0.05, loll: 0.18, L: { ...HANG, fwd: 0.3, swing: 0.35 }, R: { ...HANG, fwd: 0.22, swing: 0.25 } } },
};

/** a blow's carriage: the chest and the head after the arm */
const over = (pitch, more = {}) => ({ hip: 0.06, pitch, neck: 0.9, ...more });
/**
 * The blows: `at` [from, lands, to] seconds of the source, played so that it lands `windup` seconds in and is over at
 * `dur`. The moments they land are where the hand is furthest out in front (scripts/clip-look.mjs reads it), and the
 * game's own (src/sim/infected-blows.ts) are the same: test/infected.test.ts holds the two together. (Before 2026-12-27
 * they were read off strips by eye: two of the three never reached past the body's own chest, and the third had its arms
 * out a third of a second before anything was felt.)
 */
const BLOWS = {
  // one arm: coiled right down to one side, and all of it flung through
  zSwipeL: { from: 'Shield_Push_Left', dir: ZOMBIES, at: [0.5, 1.1, 2.05], windup: 0.5, dur: 1.25, sick: over(0.1, { hip: 0 }), ease: 0.35 },
  zSwipeR: { from: 'Shield_Push_Left', dir: ZOMBIES, mirror: true, at: [0.5, 1.1, 2.05], windup: 0.5, dur: 1.25, sick: over(0.1, { hip: 0 }), ease: 0.35 },
  // the same arm short and quick, for somebody against its chest
  zCuffL: { from: 'Left_Hook_from_Guard', dir: ZOMBIES, at: [0.0, 0.3, 0.95], windup: 0.36, dur: 1.0, sick: over(0.42, { list: 0.08 }), ease: 0.4 },
  zCuffR: { from: 'Left_Hook_from_Guard', dir: ZOMBIES, mirror: true, at: [0.0, 0.3, 0.95], windup: 0.36, dur: 1.0, sick: over(0.42, { list: -0.08 }), ease: 0.4 },
  // both arms up over the head and brought down together, the whole body under them
  zClub: { from: 'Attack', dir: SRC, at: [0.42, 1.09, 2.3], windup: 0.58, dur: 1.45, sick: over(0.12, { hip: 0 }), ease: 0.3 },
  // an arm thrown right over the shoulder, a leg off the ground behind it (the library's pitches to its left)
  zFling: { from: 'baseball_pitching', dir: ZOMBIES, yaw: -1.35, at: [1.12, 1.64, 2.6], windup: 0.5, dur: 1.35, sick: over(0.16, { hip: 0 }), ease: 0.3 },
  // takes hold with both hands, and its teeth go in: the head thrown at them again and again while it holds on
  zBite: { from: 'Step_Forward_and_Push', dir: ZOMBIES, spot: true, at: [0.18, 0.64, 2.1], windup: 0.42, dur: 1.6, sick: over(0.14, { neck: 0.7 }), bite: true },
  // from a run: both arms thrown wide, and the whole of it launched, one arm coming over and across as it lands
  zTackle: { from: 'Triple_Combo_Attack', dir: SRC, spot: true, at: [1.02, 1.54, 2.12], windup: 0.46, dur: 1.3, sick: over(0.3), ease: 0.2 },
};

/** what is done once, or stood in: `cut` seconds of the source, played over `dur` */
const DEEDS = {
  // shot dead: over backwards; its legs run out from under it (going when it was hit in front); thrown back by a charge of
  // shot; its knees gone, straight down; onto its face; onto its side
  zFallBack: { from: 'Shot_and_Fall_Backward', dir: SRC, cut: [1.4, 3.4], lands: 2.1, windup: 0.42, dur: 1.6 },
  zFallSwept: { from: 'Knock_Down_1', dir: ZOMBIES, cut: [0.62, 2.6], dur: 1.7 },
  zFallBlown: { from: 'Shot_and_Blown_Back', dir: ZOMBIES, cut: [0.74, 2.2], dur: 1.3, travel: 0.28 },
  zFallSack: { from: 'falling_down', dir: ZOMBIES, cut: [0.2, 1.75], dur: 1.25 },
  zFallFront: { from: 'Shot_and_Fall_Forward', dir: SRC, cut: [0.75, 2.2], dur: 1.3 },
  zFallSide: { from: 'Fall_Dead_from_Abdominal_Injury', dir: SRC, cut: [0.45, 2.75], dur: 1.3 },
  // killed at a run from behind, or in the head: headlong, hands out too late, and its face in the ground
  zFallRun: { from: 'sliding_stumble', dir: ZOMBIES, headlong: true, cut: [4.3, 4.98], then: { from: 'Dead', dir: SRC, cut: [2.02, 2.8], over: 0.22 } },
  // struck: in the face, in the belly; shot through a leg at a run: down on its hands, and up off them again
  zHitHead: { from: 'Face_Punch_Reaction', dir: ZOMBIES, spot: true, cut: [0.43, 2.3], dur: 0.95, loose: 'head' },
  zHitBody: { from: 'Hit_Reaction_to_Waist', dir: ZOMBIES, spot: true, cut: [0.2, 1.5], dur: 0.8, loose: 'body' },
  zTrip: { from: 'sliding_stumble', dir: ZOMBIES, spot: true, headlong: true, cut: [4.3, 5.2], dur: 0.8, then: { from: 'sliding_stumble', dir: ZOMBIES, spot: true, cut: [6.7, 8.7], dur: 1.15, over: 0.18 } },
  // tears at what lies on the ground, screams on seeing somebody, holds its head
  zEat: { from: 'Pull_Radish', dir: ZOMBIES, still: true },
  zScream: { from: 'Zombie_Scream', dir: ZOMBIES },
  zPain: { from: 'Head_Hold_in_Pain', dir: ZOMBIES, square: 0.3 },
  zFury: { from: 'Angry_Ground_Stomp', dir: ZOMBIES },
};

/** shambling about: every kind has its own few (src/game/infected-moves.ts says whose is whose) */
// (`droop`: the men captured looked where they were going. One that is after nobody has its head hung and its back slack)
const WALKS = {
  zUnsteady: { from: 'Unsteady_Walk', dir: ZOMBIES, droop: { hip: 0.05, pitch: 0.3, neck: -0.3, list: 0.08, loll: 0.28 } },
  zDrag: { from: 'Slow_Orc_Walk', dir: ZOMBIES, droop: { pitch: 0.12, neck: -0.6, loll: 0.18 } },
  zMummy: { from: 'Mummy_Stagger', dir: ZOMBIES, droop: { pitch: 0.14, neck: -0.8, loll: -0.35 } },
  zMonster: { from: 'Monster_Walk', dir: ZOMBIES, droop: { pitch: 0.18, neck: -0.7, loll: 0.25 } },
  zInjured: { from: 'Injured_Walk', dir: SRC, square: 0.5, droop: { pitch: 0.2, neck: -0.6, loll: 0.3, twist: 0.1 } },
  zLimp: { from: 'Limping_Walk', dir: SRC, droop: { hip: 0.04, pitch: 0.32, neck: -0.2, list: 0.12, loll: -0.24 } },
  zLimp2: { from: 'Limping_Walk_2', dir: SRC, droop: { hip: 0.04, pitch: 0.38, neck: 0, list: -0.1, loll: 0.32 } },
};

/** standing: never at attention. Slack in the back, the head hung, one shoulder down, the weight going from foot to foot */
const IDLES = {
  zSlump: { from: 'Idle_3', dir: SRC, dur: 9, sick: { hip: 0.05, pitch: 0.42, neck: -0.25, list: 0.09, loll: 0.3 }, L: { hang: 0.85, fwd: 0.4, out: 0.1, bend: 0.12 }, R: { hang: 0.85, fwd: 0.3, out: 0.08, bend: 0.1 }, sway: [0.05, 0.05] },
  zLean: { from: 'Alert', dir: ZOMBIES, dur: 7, sick: { hip: 0.06, pitch: 0.26, neck: 0.2, list: -0.14, loll: -0.34, twist: 0.12 }, L: { hang: 0.8, fwd: 0.3, out: 0.12, bend: 0.2 }, R: { hang: 0.8, fwd: 0.1, out: 0.2, bend: 0.5 }, sway: [0.06, 0.04] },
  zBowed: { from: 'Idle_3', dir: SRC, dur: 8, sick: { hip: 0.12, pitch: 0.66, neck: 0.15, list: -0.06, loll: 0.18 }, L: { hang: 0.95, fwd: 0.55, out: 0.12, bend: 0.05 }, R: { hang: 0.95, fwd: 0.6, out: 0.1, bend: 0.05 }, sway: [0.04, 0.07] },
};

const body = await loadBody(), { doc, sk } = body, left = leftOf(sk), table = {}, keep = new Set();
const got = {};
const fetch = async (from, clip, dir, o) => (got[clip] = await carry(body, from, clip, { src: dir, ...o }));
/** the hand that is furthest in front of the hips, and when: what a blow is judged by */
const furthest = (name) => {
  const c = readClip(doc, sk, name), P = sk.index('pelvis'), H = ['hand_l', 'hand_r'].map(sk.index), at = (m) => new THREE.Vector3().setFromMatrixPosition(m);
  let best = -9, when = 0;
  const all = [];
  for (let f = 0; f <= c.frames; f++) {
    const W = sk.pose(c.qAt(f), c.tAt(f)), p = at(W[P]), d = Math.max(...H.map((h) => at(W[h]).z - p.z));
    all.push(d);
    if (d > best) (best = d), (when = (f / c.frames) * c.dur);
  }
  return { reach: +best.toFixed(2), when: +when.toFixed(2), of: (s) => all[Math.round((s / c.dur) * c.frames)] };
};
const row = (name, more) => {
  keep.add(name);
  table[name] = { ...more, dur: +readClip(doc, sk, name).dur.toFixed(3) };
};

for (const [set, gait] of [[WALKS, 'walk'], [RUNS, 'run']]) for (const [name, m] of Object.entries(set)) {
  await fetch(m.from, name, m.dir, { still: true });
  if (got[name].open > 1.5) close(doc, sk, name);
  if (m.square !== undefined) reshape(doc, sk, name, { keep: m.square });
  heelFirst(doc, sk, name, wayOf('F', left));
  const r = got[name];
  // (one drawn on the spot says its pace by its feet; RunFast's are on the ground for two frames of a stride and say
  // nothing: a sprinter's, by how far the foot goes back under it while it is down)
  let pace = r.hips > 0.3 ? r.hips : r.pace > 0.15 ? r.pace : 6.2;
  if (m.sick) pace *= wreck(doc, sk, name, m.sick);
  if (m.droop) (({ dur }) => once(doc, sk, name, { from: 0, to: dur, dur, more: (p) => carriage(p, m.droop) }))(readClip(doc, sk, name));
  // (its hips over its feet as they go, and the pace at which those stand still: what was said of the whole clip was out by up to a third once its steps were made its own)
  const evened = lurched(doc, sk, name, { clear: gait === 'run' ? m.clear ?? 0.07 : 0 });
  console.log(`  ${name}: ${pace.toFixed(2)} m/s as it came, ${evened.pace.toFixed(2)} by its feet; the hips ${(evened.far * 100).toFixed(0)} cm before and behind`);
  pace = evened.pace;
  const held = pinned(doc, sk, name, pace, { strides: m.sick?.n, clear: gait === 'run' ? 0.1 : 0 });
  console.log(`    its worst step went ${(held.worst * 100).toFixed(0)} cm over the ground, its highest was ${(held.high * 100).toFixed(0)} cm off it`);
  row(name, { way: 'F', gait, pace: +pace.toFixed(3), ...(m.sick ? { strides: m.sick.n, trips: Object.entries(m.sick.trips ?? {}).map(([k, v]) => [+k, v]) } : {}) });
}

for (const [name, m] of Object.entries(BLOWS)) {
  await fetch(m.from, name, m.dir, { still: false, mirror: !!m.mirror });
  if (m.yaw) once(doc, sk, name, { from: 0, to: got[name].dur, dur: got[name].dur, more: (p) => p.about(m.yaw) });
  once(doc, sk, name, {
    from: m.at[0], lands: m.at[1], to: m.at[2], windup: m.windup, dur: m.dur, sick: m.sick, ease: m.ease ?? 0, spot: !!m.spot,
    more: m.bite ? (p, s) => {
      // (its hands on them, the head goes in: three times, each shorter, wrenched to one side as it comes away)
      const k = THREE.MathUtils.smoothstep(s, m.windup - 0.1, m.windup + 0.08) * (1 - THREE.MathUtils.smoothstep(s, m.dur - 0.35, m.dur)), beat = Math.max(0, Math.sin((s - m.windup) * 11 + 1.2));
      p.turn('spine_01', SIDE, 0.14 * k);
      p.turn('spine_03', SIDE, 0.2 * k + 0.2 * k * beat);
      p.turn('neck_01', SIDE, 0.42 * k * beat);
      p.turn('Head', SIDE, 0.24 * k * beat - 0.16 * k);
      p.turn('Head', FWD, 0.32 * k * Math.sin((s - m.windup) * 5.5));
      p.turn('spine_02', UP, 0.12 * k * Math.sin((s - m.windup) * 5.5 + 0.8));
      p.move(new THREE.Vector3(0, -0.05 * k, 0.04 * k * beat));
      // (its hands at the shoulders, not the belt: out straight as they come to them, then dragging them in to its mouth)
      const g = THREE.MathUtils.smoothstep(s, 0.04, m.windup - 0.06) * (1 - THREE.MathUtils.smoothstep(s, m.dur - 0.4, m.dur)), pull = THREE.MathUtils.smoothstep(s, m.windup + 0.04, m.windup + 0.3);
      arm(p, 'l', { hang: 0.92 * g, fwd: 1.62 - 0.75 * pull, out: 0.16, bend: 0.12 + 0.85 * pull, droop: 0.35 }, 0.06 * k * beat, 0.05 * k * beat);
      arm(p, 'r', { hang: 0.92 * g, fwd: 1.5 - 0.6 * pull, out: 0.2, bend: 0.2 + 0.65 * pull, droop: 0.35 }, -0.05 * k * beat, 0.06 * k * beat);
    } : null,
  });
  const f = furthest(name);
  row(name, { lands: m.windup, reach: f.reach, out: f.when });
  console.log(`  ${name}: the hand furthest out ${f.reach} m at ${f.when} s; it lands at ${m.windup} s, ${f.of(m.windup).toFixed(2)} m out`);
}

for (const [name, m] of Object.entries(DEEDS)) {
  await fetch(m.from, name, m.dir, { still: !!m.still });
  if (m.square !== undefined) reshape(doc, sk, name, { keep: m.square });
  // (one brought down at a run is bent over its feet already, both hands going out for the ground: the man captured slid
  // onto his knees with his back straight and an arm in the air)
  const headlong = (p, s) => {
    const k = 1 - THREE.MathUtils.smoothstep(s, 0.18, 0.52), g = 1 - THREE.MathUtils.smoothstep(s, 0.4, 0.6);
    for (const [b, a] of [['spine_01', 0.3], ['spine_02', 0.28], ['spine_03', 0.2], ['neck_01', -0.3]]) p.turn(b, SIDE, a * k);
    arm(p, 'l', { hang: 0.95 * g, fwd: 1.25, out: 0.18, bend: 0.25, droop: -0.4 });
    arm(p, 'r', { hang: 0.95 * g, fwd: 1.0, out: 0.24, bend: 0.4, droop: -0.4 });
  };
  // (both men struck were boxers, and came back to their guard: a dead man's arms are flung by the blow and hang after it)
  const loose = (of) => (p, s) => {
    const f = THREE.MathUtils.smoothstep(s, 0.02, 0.16) * (1 - THREE.MathUtils.smoothstep(s, 0.22, 0.6)), h = of === 'head';
    arm(p, 'l', { hang: 0.94, fwd: 0.2 + (h ? 0.75 : 0.5) * f, out: 0.22 + 0.3 * f, bend: 0.3 + (h ? 0.35 : 0.9) * f, droop: 0.45 });
    arm(p, 'r', { hang: 0.94, fwd: 0.12 + (h ? 0.4 : 0.7) * f, out: 0.2 + 0.45 * f, bend: 0.4 + (h ? 0.5 : 0.7) * f, droop: 0.5 });
  };
  const cut = (clip, c) => c.cut && once(doc, sk, clip, { from: c.cut[0], to: c.cut[1], lands: c.lands ?? null, windup: c.windup, dur: c.dur ?? c.cut[1] - c.cut[0], spot: !!c.spot, more: c.travel ? (p) => p.shorten(c.travel) : c.headlong ? headlong : c.loose ? loose(c.loose) : null });
  cut(name, m);
  if (m.then) {
    await fetch(m.then.from, name + '_b', m.then.dir, { still: false });
    cut(name + '_b', m.then);
    join(doc, sk, name, name + '_b', m.then.over);
  }
  // (a fall: where the hips end up lying from where it stood, metres ahead and to the left)
  const c = readClip(doc, sk, name), P = sk.index('pelvis'), at = (f) => new THREE.Vector3().setFromMatrixPosition(sk.pose(c.qAt(f), c.tAt(f))[P]), d = at(c.frames).sub(at(0));
  row(name, /^zFall/.test(name) ? { rest: [+d.z.toFixed(2), +(d.x * left).toFixed(2)] } : {});
}

for (const [name, m] of Object.entries(IDLES)) {
  await fetch(m.from, name, m.dir, { still: true });
  if (got[name].open > 1.5) close(doc, sk, name);
  const D = m.dur, T = Math.PI * 2, wave = (s, k, a = 0) => Math.sin((T * k * s) / D + a);
  once(doc, sk, name, {
    from: 0, to: got[name].dur, dur: D, sick: m.sick,
    more: (p, s) => {
      // (breathing through the mouth, the shoulders going with it; the weight going over to one side and back)
      const breath = wave(s, Math.round(D / 2.6)), over = wave(s, 1) * 0.6 + wave(s, 2, 1.3) * 0.4;
      p.move(new THREE.Vector3(over * m.sway[0], -0.012 * Math.abs(over), wave(s, 2, 0.4) * m.sway[1] * 0.5));
      p.turn('spine_01', FWD, -over * 0.05);
      p.turn('spine_02', SIDE, breath * 0.022 + wave(s, 2, 0.4) * 0.05);
      p.turn('neck_01', SIDE, -breath * 0.03 + wave(s, 1, 2.1) * 0.07);
      p.turn('Head', FWD, wave(s, 2, 0.7) * 0.08);
      arm(p, 'l', m.L, wave(s, 2, 0.1) * 0.05 + breath * 0.015, wave(s, 2, -0.6) * 0.06);
      arm(p, 'r', m.R, wave(s, 2, 0.5) * 0.05 + breath * 0.015, wave(s, 2, -0.2) * 0.06);
    },
  });
  row(name, {});
}

const file = path.join(ROOT, 'public', 'assets', 'characters', 'moves-infected.glb');
await writeMoves(doc, (n) => keep.has(n), file);
writeFileSync(path.join(ROOT, 'src', 'game', 'infected-moves.json'), JSON.stringify(table, null, 1) + '\n');
console.log('wrote', path.relative(ROOT, file), 'and src/game/infected-moves.json:', keep.size, 'movements');
