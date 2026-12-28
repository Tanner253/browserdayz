// A tool or a blade in one's own hands: how it stands in the picture, the blows struck with it said a moment at a time,
// and how the fists lie round its handle whichever way that points. The lens the hands are drawn through is 48 degrees:
// at arm's length the picture is 40 cm high, and a fist more than 14 cm below the eye's own line is under the foot of it.
import * as THREE from 'three';
import type { HandGrip } from './arms';

type V3 = [number, number, number];
/** where the right fist is (as the eye has it: right, up, back, metres), which way the head points, and which way the edge faces */
export type Stance = { p: V3; tip: V3; edge: V3 };
/** a blow: where it is at each moment of it (0..1); it sets out from, and comes home to, how the thing is held. It lands at 0.35 (see actionTick) */
export type Blow = (Stance & { at: number })[];

const _sm = new THREE.Matrix4(), _sx = new THREE.Vector3(), _sy = new THREE.Vector3(), _sz = new THREE.Vector3();
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion();

export function stanceQuat(s: Stance, out: THREE.Quaternion) {
  _sy.set(...s.tip).normalize();
  _sz.set(...s.edge);
  _sz.addScaledVector(_sy, -_sz.dot(_sy)).normalize().negate();
  _sx.crossVectors(_sy, _sz);
  return out.setFromRotationMatrix(_sm.makeBasis(_sx, _sy, _sz));
}

/*
 * The blows, the owner, 2026-12-27: "really work on animations quality here". The older ones were swung round the elbow
 * by degrees, and with anything long the fists and the head both left the picture on the way back and again on the way
 * through: a blow was an empty picture, a shaft crossing it, and an empty picture. In these the fists stay in it from the
 * first moment to the last; only the head goes out of the top of it, and comes down through the middle.
 */
/** one hand: down from over the right shoulder, and back across from the left */
const CHOP: Blow = [
  { at: 0.2, p: [0.21, 0.015, -0.4], tip: [0.32, 0.86, 0.34], edge: [-0.2, -0.3, -0.9] },
  { at: 0.36, p: [0.04, -0.04, -0.52], tip: [-0.3, 0.34, -0.9], edge: [-0.35, -0.9, -0.1] },
  { at: 0.55, p: [-0.13, -0.145, -0.5], tip: [-0.74, -0.24, -0.62], edge: [-0.5, -0.75, 0.3] },
];
const ACROSS: Blow = [
  { at: 0.21, p: [-0.05, -0.05, -0.43], tip: [-0.82, 0.55, 0.1], edge: [0.2, -0.1, -0.97] },
  { at: 0.36, p: [0.05, -0.055, -0.52], tip: [-0.1, 0.32, -0.94], edge: [0.97, -0.15, -0.1] },
  { at: 0.55, p: [0.2, -0.09, -0.48], tip: [0.78, 0.22, -0.58], edge: [0.55, -0.1, 0.8] },
];
/** both, close together at the foot of it: a bat's, a crowbar's */
const SWING: Blow = [
  { at: 0.2, p: [0.19, -0.03, -0.41], tip: [0.4, 0.82, 0.4], edge: [-0.3, -0.25, -0.9] },
  { at: 0.36, p: [0.04, -0.075, -0.5], tip: [-0.2, 0.24, -0.95], edge: [-0.7, -0.7, -0.05] },
  { at: 0.55, p: [-0.12, -0.13, -0.46], tip: [-0.85, 0.02, -0.52], edge: [-0.5, -0.5, 0.7] },
];
const SWING_BACK: Blow = [
  { at: 0.21, p: [-0.08, -0.08, -0.43], tip: [-0.8, 0.5, 0.33], edge: [0.35, -0.1, -0.93] },
  { at: 0.36, p: [0.05, -0.075, -0.5], tip: [-0.05, 0.22, -0.97], edge: [0.95, -0.25, 0] },
  { at: 0.55, p: [0.18, -0.12, -0.46], tip: [0.85, 0.12, -0.5], edge: [0.5, -0.2, 0.84] },
];
/**
 * both, a shaft's length apart, the right at the foot of it: a spade's, an axe's. The left hand is the upper one, so it
 * is over the left shoulder that the head goes back (over the right, its sleeve lay across the whole picture): down
 * from there, and a flat one across
 */
const HEAVE: Blow = [
  { at: 0.2, p: [0.13, -0.13, -0.43], tip: [-0.42, 0.9, 0.12], edge: [0.05, -0.1, -0.99] },
  { at: 0.36, p: [0.1, -0.125, -0.43], tip: [-0.2, 0.32, -0.92], edge: [0.05, -0.95, -0.33] },
  { at: 0.55, p: [0.12, -0.14, -0.41], tip: [-0.38, 0.06, -0.92], edge: [0, -0.99, -0.06] },
];
const HEAVE_BACK: Blow = [
  { at: 0.21, p: [0.15, -0.12, -0.4], tip: [-0.9, 0.36, -0.05], edge: [0.1, -0.1, -0.98] },
  { at: 0.36, p: [0.1, -0.12, -0.43], tip: [-0.16, 0.3, -0.94], edge: [0.9, -0.35, -0.25] },
  { at: 0.55, p: [0.07, -0.13, -0.42], tip: [0.5, 0.22, -0.84], edge: [0.8, -0.35, 0.45] },
];
/** a short blade in the fist, its point ahead: a cut across, the cut back, and a thrust */
const CUT: Blow = [
  { at: 0.2, p: [0.21, -0.03, -0.4], tip: [0.55, 0.62, -0.55], edge: [-0.6, -0.3, -0.75] },
  { at: 0.36, p: [0.04, -0.06, -0.52], tip: [-0.12, 0.34, -0.93], edge: [-0.95, -0.25, 0] },
  { at: 0.55, p: [-0.12, -0.1, -0.46], tip: [-0.84, 0.16, -0.5], edge: [-0.5, -0.3, 0.8] },
];
const CUT_BACK: Blow = [
  { at: 0.21, p: [-0.06, -0.06, -0.41], tip: [-0.72, 0.6, -0.35], edge: [0.5, -0.2, -0.85] },
  { at: 0.36, p: [0.05, -0.06, -0.52], tip: [0, 0.34, -0.94], edge: [0.96, -0.2, 0] },
  { at: 0.55, p: [0.19, -0.1, -0.47], tip: [0.78, 0.2, -0.6], edge: [0.55, -0.2, 0.8] },
];
const THRUST: Blow = [
  { at: 0.2, p: [0.17, -0.09, -0.35], tip: [-0.05, 0.32, -0.94], edge: [0, -0.95, -0.3] },
  { at: 0.36, p: [0.05, -0.06, -0.62], tip: [-0.07, 0.14, -0.99], edge: [0, -0.99, -0.1] },
  { at: 0.52, p: [0.06, -0.07, -0.58], tip: [-0.07, 0.15, -0.98], edge: [0, -0.99, -0.1] },
];
/** and under the fist, a karambit's: the claw drawn across, back, and hooked down and in (`tip` is the ring, over the thumb) */
const CLAW: Blow = [
  { at: 0.2, p: [0.2, 0.01, -0.4], tip: [0.5, 0.84, -0.1], edge: [-0.6, 0.1, -0.8] },
  { at: 0.36, p: [0.03, -0.03, -0.5], tip: [0.05, 0.88, -0.45], edge: [-0.95, -0.1, -0.25] },
  { at: 0.55, p: [-0.12, -0.08, -0.45], tip: [-0.35, 0.82, -0.42], edge: [-0.75, -0.1, 0.6] },
];
const CLAW_BACK: Blow = [
  { at: 0.21, p: [-0.05, -0.03, -0.41], tip: [-0.35, 0.88, -0.3], edge: [0.6, 0, -0.8] },
  { at: 0.36, p: [0.05, -0.04, -0.51], tip: [0.05, 0.88, -0.45], edge: [0.9, -0.1, -0.4] },
  { at: 0.55, p: [0.19, -0.08, -0.46], tip: [0.45, 0.8, -0.4], edge: [0.8, -0.1, 0.55] },
];
const HOOK: Blow = [
  { at: 0.2, p: [0.17, 0.05, -0.4], tip: [0.2, 0.75, 0.6], edge: [-0.2, 0.45, -0.85] },
  { at: 0.36, p: [0.05, -0.02, -0.53], tip: [0.05, 0.95, -0.3], edge: [-0.2, -0.3, -0.93] },
  { at: 0.55, p: [0.02, -0.12, -0.48], tip: [0, 0.7, -0.72], edge: [-0.15, -0.75, -0.6] },
];
/** a rod's cast: up and back over the right shoulder, sent forward, stopped high (the line is let go as it comes through) */
const CAST: Blow = [
  { at: 0.4, p: [0.17, -0.01, -0.4], tip: [0.16, 0.93, 0.32], edge: [-0.1, -0.35, -0.9] },
  { at: 0.6, p: [0.09, -0.07, -0.5], tip: [-0.08, 0.5, -0.86], edge: [-0.05, -0.85, -0.5] },
  { at: 0.8, p: [0.1, -0.1, -0.49], tip: [-0.1, 0.42, -0.9], edge: [-0.06, -0.9, -0.42] },
];
/**
 * Digging, a stroke at a time (the eye is on the ground at one's feet): driven in at 0.3, borne down on, and lifted out at
 * 0.7 with what it has loosened, turned off to the left. (A spade was swung at the ground as an axe is at a tree.) A blade
 * goes in point first, is worked round in the hole and pulled up.
 */
export const DIG: Record<'spade' | 'blade', Blow> = {
  spade: [
    { at: 0.17, p: [0.16, -0.1, -0.33], tip: [-0.24, 0.02, -0.97], edge: [-0.1, -0.98, -0.1] },
    { at: 0.3, p: [0.11, -0.13, -0.47], tip: [-0.16, -0.12, -0.98], edge: [-0.1, -0.98, 0.1] },
    { at: 0.5, p: [0.14, -0.23, -0.4], tip: [-0.18, 0.13, -0.97], edge: [-0.12, -0.98, -0.12] },
    { at: 0.74, p: [0.1, -0.13, -0.39], tip: [-0.6, 0.2, -0.77], edge: [-0.65, -0.72, 0.1] },
  ],
  blade: [
    { at: 0.17, p: [0.14, -0.03, -0.38], tip: [-0.12, 0.12, -0.98], edge: [-0.1, -0.98, -0.1] },
    { at: 0.3, p: [0.06, -0.08, -0.55], tip: [-0.08, -0.22, -0.97], edge: [-0.1, -0.96, 0.2] },
    { at: 0.5, p: [0.08, -0.12, -0.53], tip: [-0.34, 0.02, -0.94], edge: [-0.8, -0.6, 0.2] },
    { at: 0.74, p: [0.07, -0.08, -0.45], tip: [0.12, 0.2, -0.97], edge: [0.6, -0.78, 0] },
  ],
};
/**
 * The hand after a grenade has left it, added to where it held it: out over the top to the end of the arm, the wrist
 * snapping down after it, then falling on across the body. [share of it, right, up, back, pitch, yaw, roll]
 */
export const LET_GO = 0.52;
const _dq = new THREE.Quaternion(), _de = new THREE.Euler();
const AFTER = [
  [0, 0, 0, 0, 0, 0, 0], [0.16, -0.05, 0.05, -0.15, -0.25, 0.1, 0.35], [0.36, -0.13, 0.01, -0.22, -0.6, 0.25, 0.8],
  [0.66, -0.25, -0.15, -0.14, -0.85, 0.5, 1.05], [1, -0.34, -0.5, 0, -1, 0.7, 1.15],
];
export function afterThrow(k: number, p: THREE.Vector3, r: THREE.Euler) {
  let i = 0;
  while (i < AFTER.length - 2 && k > AFTER[i + 1][0]) i++;
  const a = AFTER[i], b = AFTER[i + 1], before = AFTER[Math.max(0, i - 1)], next = AFTER[Math.min(AFTER.length - 1, i + 2)];
  const span = b[0] - a[0], t = THREE.MathUtils.clamp((k - a[0]) / span, 0, 1), t2 = t * t, t3 = t2 * t;
  // (a curve through them whose pace is the same on both sides of each: no corner where one ends)
  const on = (c: number) => {
    const out = i === 0 ? ((b[c] - a[c]) / span) * 1.5 : (b[c] - before[c]) / (b[0] - before[0]), into = i === AFTER.length - 2 ? 0 : (next[c] - a[c]) / (next[0] - a[0]);
    return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * span * out + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * span * into;
  };
  p.set(p.x + on(1), p.y + on(2), p.z + on(3));
  // (turned about the eye's own ways, whichever way round the thing was held: a stick's hand showed its palm, a frag's its back)
  _q.setFromEuler(r);
  r.setFromQuaternion(_dq.setFromEuler(_de.set(on(4), on(5), on(6))).multiply(_q));
}
/** the same for a knife in its own pack's hands: how far the whole of it is moved, and how turned */
export function digAt(k: number, p: THREE.Vector3, r: THREE.Euler) {
  const s = THREE.MathUtils.smoothstep, up = s(k, 0, 0.17) * (1 - s(k, 0.17, 0.28)), t = THREE.MathUtils.clamp((k - 0.17) / 0.13, 0, 1), into = t * t * (1 - s(k, 0.62, 0.9));
  const work = s(k, 0.34, 0.62) * (1 - s(k, 0.68, 0.95)) * Math.sin((k - 0.34) * 24);
  p.set(-0.05 * into, 0.05 * up - 0.02 * into, 0.05 * up - 0.17 * into);
  r.set(0.12 * up - 0.42 * into, 0.12 * work, 0.3 * work);
}
export const BLOWS = { one: [CHOP, ACROSS], close: [SWING, SWING_BACK], wide: [HEAVE, HEAVE_BACK], knife: [CUT, CUT_BACK, THRUST], claw: [CLAW, CLAW_BACK, HOOK], cast: [CAST] };

/** where a thing is, `k` of the way through a blow: `p` and `q` come in as it is held and go out as it is then */
export function blowAt(blow: Blow, k: number, p: THREE.Vector3, q: THREE.Quaternion) {
  let i = 0;
  while (i < blow.length && k >= blow[i].at) i++;
  const from = i ? blow[i - 1] : null, to = i < blow.length ? blow[i] : null;
  const u = THREE.MathUtils.clamp((k - (from?.at ?? 0)) / ((to?.at ?? 1) - (from?.at ?? 0)), 0, 1);
  // (drawn back easing in and out; brought through gathering speed; carried on losing it; and brought home)
  const e = i === 0 || i === blow.length ? THREE.MathUtils.smootherstep(u, 0, 1) : i === 1 ? u * u * (1.35 - 0.35 * u) : 1 - (1 - u) * (1 - u);
  const p0 = _v.copy(p), q0 = _q.copy(q);
  if (from) p0.set(...from.p), stanceQuat(from, q0);
  if (to) p.set(...to.p), stanceQuat(to, q);
  p.lerpVectors(p0, p, e);
  q.copy(q0.slerp(q, e));
}

/**
 * A blow that has met something at `met` of its way: it goes no further. (Whatever it struck, the head went on through it
 * and round, as in air.) Off stone or iron it springs back up the way it came; in wood, earth or a body it is held for a
 * tenth of a second and pulled out; and then it is brought home from there. `p` and `q` as in `blowAt`.
 */
export function blowMet(blow: Blow, k: number, met: number, hard: boolean, p: THREE.Vector3, q: THREE.Quaternion) {
  const s = THREE.MathUtils.smoothstep, u = k - met, back = hard ? 0.11 * s(u, 0, 0.1) : 0.035 * s(u, 0.12, 0.24);
  const home = hard ? s(u, 0.08, 1 - met) : s(u, 0.16, 1 - met);
  const p0 = _hp.copy(p), q0 = _hq.copy(q);
  blowAt(blow, Math.max(0.2, Math.min(met, 0.36) - back), p, q);
  // (and the shock of it, over in a twentieth of a second)
  if (u < 0.09) p.y += 0.008 * Math.sin(u * 140) * (1 - u / 0.09);
  p.lerp(p0, home);
  q.slerp(q0, home);
}
const _hp = new THREE.Vector3(), _hq = new THREE.Quaternion();

/**
 * A long fork driven straight in, both hands on its shaft: drawn back a hand's breadth, sent forward an arm's length to
 * arrive as the blow does (0.35), and pulled out. Every other one goes in low and is lifted. (Its pack threw it back past
 * the eye: two empty frames, and the points in the picture again a sixth of a second after the blow had been heard.)
 * @returns through `p` how far the whole of it is moved, and through `r` how it is turned (the eye's space)
 */
export function forkAt(k: number, met: number | undefined, second: boolean, p: THREE.Vector3, r: THREE.Euler) {
  const s = THREE.MathUtils.smoothstep, back = s(k, 0, 0.19) * (1 - s(k, 0.19, 0.3));
  const sent = THREE.MathUtils.clamp((k - 0.2) / 0.16, 0, 1), far = sent * sent * (1.4 - 0.4 * sent);
  const home = met ? s(k, met + 0.2, 1) : s(k, 0.46, 1), out = (met ? 0.27 : 0.27 + 0.05 * s(k, 0.36, 0.46)) * far * (1 - home);
  const lift = second ? s(k, 0.36, 0.62) * (1 - home) : 0, low = second ? s(k, 0.02, 0.2) * (1 - s(k, 0.3, 0.6)) : 0;
  p.set(-0.12 * out + 0.03 * back, 0.1 * out - 0.03 * back - 0.05 * low + 0.03 * lift, 0.13 * back - out);
  r.set(-0.06 * back + 0.05 * far * (1 - home) - 0.1 * low + 0.16 * lift, 0.05 * back, (second ? 0.22 : -0.16) * far * (1 - home));
  if (met && k - met < 0.1) p.z += 0.008 * Math.sin((k - met) * 120) * (1 - (k - met) / 0.1);
}

/**
 * A fist round a handle, laid on it as the forearm comes to it: a shaft is round, and whichever way it points the hand
 * can be rolled about it until its fingers run on from the forearm. (Said once in the tool's own space, as they were, the
 * hands were right for a tool stood upright and broken at the wrist for one held out ahead.)
 * @param at the middle of the handle there, in the space of what is held (up its y is the way of the handle)
 * @param elbow where the forearm comes from, in the same space
 * @param side 1 the right hand, -1 the left
 */
export function roundHandle(g: HandGrip, at: THREE.Vector3, elbow: THREE.Vector3, side: 1 | -1, off: V3) {
  _f.copy(at).sub(elbow).setY(0);
  // (a forearm that runs along the handle says nothing of which side of it the hand is on: the fist is laid as on a tool held upright)
  const sure = THREE.MathUtils.smoothstep(_f.length(), 0.04, 0.14);
  _f.normalize().lerp(_n.set(-0.2 * side, 0, -1).normalize(), 1 - sure).normalize();
  _n.set(0, side, 0).cross(_f);
  g.pos.copy(at).addScaledVector(_f, -off[2]).addScaledVector(_n, -off[0]);
  g.pos.y += off[1];
  g.fingers.copy(_f).setY(-0.3);
  g.palm.copy(_n);
}
