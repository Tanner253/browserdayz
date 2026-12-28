// A healthy body's movement made a sick one's (the owner, 2026-12-27: the infected "run to 'normal' and not like zombies
// would run"). There is no zombie's run in the library: every one of its runs is an athlete's, both arms pumping, the
// same stride for ever. So a run is taken for its legs, and the rest is done to it here, on the skeleton, once: the
// chest thrown out ahead of the hips with the head leading, one arm hanging dead or held out, one foot heavier than the
// other, a list to one side; and not one stride but several, no two alike, one of them a stumble. The feet are put back
// where they were stepped, so nothing of it slides.
import * as THREE from 'three';
import { readClip, writeClip } from './mocap-pose.mjs';

const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0), FWD = new THREE.Vector3(0, 0, 1), TAU = Math.PI * 2;
const posOf = (m) => new THREE.Vector3().setFromMatrixPosition(m);
const _p = new THREE.Vector3(), _s = new THREE.Vector3();
const rotOf = (m) => { const q = new THREE.Quaternion(); m.decompose(_p, q, _s); return q; };
const about = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const smooth = (x, a, b) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** numbers that are the same every build */
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

/** the hips' place is kept in their parent's own measure: a way in the world put into it, and back */
export function hipSpace(sk) {
  const W = sk.pose([], null)[sk.parent[sk.index('pelvis')]], r = rotOf(W), k = new THREE.Vector3().setFromMatrixScale(W), back = r.clone().invert();
  return { into: (v) => v.clone().applyQuaternion(back).divide(k), out: (t) => t.clone().multiply(k).applyQuaternion(r) };
}

/** a movement's frames at a rate of our own, from `a` to `b` seconds (`at(s)`: the pose at a second of it) */
export function sampler(clip) {
  const fps = clip.frames / clip.dur, Q = [], T = [];
  for (let f = 0; f <= clip.frames; f++) Q.push(clip.qAt(f)), T.push(clip.tAt(f));
  return (s) => {
    const x = Math.max(0, Math.min(clip.frames, s * fps)), f = Math.min(clip.frames - 1, Math.floor(x)), k = x - f;
    return { q: Q[f].map((q, i) => (q ? q.clone().slerp(Q[f + 1][i], k) : null)), t: T[f].clone().lerp(T[f + 1], k) };
  };
}

/**
 * The hands on the pose: everything done to a frame, in the world's own directions (the file: +z ahead, +x its left).
 * What is asked of the feet is done last (`land`), once the hips are where they are going to be.
 */
export function posed(sk, q, t) {
  let W = sk.pose(q, t);
  const I = sk.index, P = I('pelvis');
  const legs = ['l', 'r'].map((s) => ['thigh', 'calf', 'foot', 'ball'].map((b) => I(`${b}_${s}`)));
  const feet = legs.map(([a, b, c]) => ({ at: posOf(W[c]), turn: rotOf(W[c]), bend: posOf(W[b]).sub(posOf(W[a]).add(posOf(W[c])).multiplyScalar(0.5)) }));
  const parentQ = (i) => rotOf(W[sk.parent[i]]);
  const o = {
    q, t, feet,
    at: (n) => posOf(W[I(n)]),
    /** a joint turned about a direction of the world */
    turn(n, axis, a) {
      const i = I(n);
      q[i] = parentQ(i).invert().multiply(about(axis, a).multiply(rotOf(W[i]))).normalize();
      W = sk.pose(q, t);
    },
    /** a joint swung so that its next (`kid`) lies that way from it, so much of the way */
    aim(n, kid, dir, k = 1) {
      const i = I(n), now = posOf(W[I(kid)]).sub(posOf(W[i])).normalize();
      const by = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize()), k);
      q[i] = parentQ(i).invert().multiply(by.multiply(rotOf(W[i]))).normalize();
      W = sk.pose(q, t);
    },
    dir: (n, kid) => posOf(W[I(kid)]).sub(posOf(W[I(n)])).normalize(),
    /** the hips moved, metres */
    move(v) {
      const i = sk.parent[P];
      t.add(v.clone().applyQuaternion(rotOf(W[i]).invert()).divide(new THREE.Vector3().setFromMatrixScale(W[i])));
      W = sk.pose(q, t);
    },
    /** the whole of it turned about the up, where it stands */
    about(a) {
      const turn = about(UP, a), P0 = posOf(W[P]), i = sk.parent[P];
      for (const F of feet) F.at.applyQuaternion(turn), F.turn.premultiply(turn), F.bend.applyQuaternion(turn);
      q[P] = parentQ(P).invert().multiply(turn.clone().multiply(rotOf(W[P]))).normalize();
      t.add(P0.clone().applyQuaternion(turn).sub(P0).applyQuaternion(rotOf(W[i]).invert()).divide(new THREE.Vector3().setFromMatrixScale(W[i])));
      W = sk.pose(q, t);
    },
    /** as far over the ground as `k` of what it went */
    shorten(k) {
      const by = posOf(W[P]).setY(0).multiplyScalar(k - 1);
      for (const F of feet) F.at.add(by);
      o.move(by);
    },
    /** each leg worked out again to its foot, the knee bent the way it was */
    land() {
      legs.forEach(([a, b, c], k) => {
        const hip = posOf(W[a]), F = feet[k], la = posOf(W[b]).distanceTo(hip), lb = posOf(W[c]).distanceTo(posOf(W[b]));
        const d = Math.min(hip.distanceTo(F.at), (la + lb) * 0.997), along = F.at.clone().sub(hip).normalize();
        const side = F.bend.clone().addScaledVector(along, -F.bend.dot(along)).normalize();
        const x = (la * la - lb * lb + d * d) / (2 * d), knee = hip.clone().addScaledVector(along, x).addScaledVector(side, Math.sqrt(Math.max(0, la * la - x * x)));
        const set = (i, kid, to) => {
          const from = posOf(W[i]), by = new THREE.Quaternion().setFromUnitVectors(posOf(W[kid]).sub(from).normalize(), to.clone().sub(from).normalize());
          q[i] = parentQ(i).invert().multiply(by.multiply(rotOf(W[i]))).normalize();
          W = sk.pose(q, t);
        };
        set(a, b, knee);
        set(b, c, F.at);
        q[c] = parentQ(c).invert().multiply(F.turn).normalize();
        W = sk.pose(q, t);
      });
    },
  };
  return o;
}

/** the chest pitched ahead of the hips and the face kept up, radians: all of it in one place for a run, a blow and an idle */
function carriage(p, { hip = 0, pitch = 0, list = 0, twist = 0, neck = 0.75, loll = 0, look = 0 }) {
  p.turn('pelvis', SIDE, hip);
  if (list) p.turn('pelvis', FWD, list * 0.35);
  for (const [b, k] of [['spine_01', 0.3], ['spine_02', 0.38], ['spine_03', 0.32]]) {
    p.turn(b, SIDE, pitch * k);
    if (list) p.turn(b, FWD, list * 0.4 * k);
    if (twist) p.turn(b, UP, twist * k);
  }
  // (the head: brought back up to look ahead by `neck` of all that it was tipped, then hung over to its side)
  const up = -(hip + pitch) * neck + look;
  p.turn('neck_01', SIDE, up * 0.35);
  p.turn('Head', SIDE, up * 0.65);
  if (twist) p.turn('Head', UP, -twist * 0.8);
  if (loll) p.turn('neck_01', FWD, loll * 0.4), p.turn('Head', FWD, loll * 0.6);
}

/**
 * An arm of a sick body. `hang` how much of its own movement is let go of; hung, it lies `fwd` ahead of straight down
 * (radians: 1.4 is held out in front) and `out` from the body, bent `bend` at the elbow, and swings by `sw` (radians, given)
 * with the forearm and the hand coming after.
 */
function arm(p, s, { hang = 1, fwd = 0.15, out = 0.18, bend = 0.35, across = 0, droop = 0.25 }, sw = 0, lag = 0) {
  if (hang <= 0) return;
  const k = s === 'l' ? 1 : -1;
  const way = (a, o) => new THREE.Vector3(Math.sin(o) * k, -Math.cos(a) * Math.cos(o), Math.sin(a) * Math.cos(o));
  p.aim('upperarm_' + s, 'lowerarm_' + s, way(fwd + sw, out), hang);
  p.aim('lowerarm_' + s, 'hand_' + s, way(fwd + bend + lag, out - across), hang);
  p.aim('hand_' + s, 'middle_01_' + s, way(fwd + bend + lag * 1.5 - droop, out - across), hang * 0.8);
}

/**
 * A run (or a walk) made a sick body's: `n` strides of it, no two alike.
 *   stride, lift [l, r]  how long the steps are of what they were, and how high each foot is picked up
 *   low, heavy [l, r]    the hips let down, and dropped again at each foot's coming down, metres
 *   hip, pitch, list, twist, neck, loll   see `carriage`; `lurch` how much further the chest goes at each footfall, radians
 *   L, R                 the arms (see `arm`), each with `swing` radians
 *   trips                which strides it stumbles in, and how hard (1: a hand's breadth down and the chest thrown ahead)
 * @returns how much slower over the ground it goes than what it was made of (the same steps, shorter)
 */
export function wreck(doc, sk, name, o) {
  const clip = readClip(doc, sk, name), n = o.n ?? 4, at = sampler(clip), frames = Math.max(10, Math.round(clip.dur * 30)), rnd = seeded(o.seed ?? 7);
  const { stride = 1, lift = [1, 1], low = 0, heavy = [0.03, 0.05], lurch = 0.1, uneven = 0.35, trips = {} } = o;
  // when in the stride each foot comes down: the first moment it is as low as it goes
  const probe = Array.from({ length: frames }, (_, f) => { const s = at((f / frames) * clip.dur), W = sk.pose(s.q, s.t); return { f: ['ball_l', 'ball_r'].map((b) => posOf(W[sk.index(b)])), a: ['foot_l', 'foot_r'].map((b) => posOf(W[sk.index(b)])), p: posOf(W[sk.index('pelvis')]) }; });
  const ground = [0, 1].map((k) => Math.min(...probe.map((w) => w.f[k].y))), down = [0, 1].map((k) => {
    const on = probe.map((w) => w.f[k].y < ground[k] + 0.03);
    const f = on.findIndex((x, i) => x && !on[(i + frames - 1) % frames]);
    return Math.max(0, f) / frames;
  });
  const pz = probe.reduce((a, w) => a + w.p.z, 0) / frames;
  // each stride's own: how hard it lands, how far it lists, how far each arm goes
  const own = Array.from({ length: n }, () => [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()].map((x) => 1 + (x * 2 - 1) * uneven));
  const wave = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
  const Q = [], T = [], total = frames * n;
  for (let f = 0; f < total; f++) {
    const g = f / total, x = g * n, c = Math.floor(x), u = x - c, src = at(u * clip.dur), p = posed(sk, src.q, src.t);
    // (what a stride has of its own comes in over the one before's end, so that nothing jumps where they meet)
    const mine = (j) => own[c][j] + (own[(c + 1) % n][j] - own[c][j]) * smooth(u, 0.7, 1);
    const trip = Object.entries(trips).reduce((a, [k, w]) => { const d = ((x - +k + n) % n); return a + w * smooth(d, 0.05, 0.35) * (1 - smooth(d, 0.55, 1.25)); }, 0);
    // (a foot's landing goes through the body for a third of a stride after it)
    const thud = [0, 1].map((k) => { const d = (u - down[k] + 1) % 1; return Math.sin(Math.PI * Math.min(1, d / 0.38)) * mine(k) * (d < 0.38 ? 1 : 0); });
    const slow = Math.sin(TAU * g + wave[0]) * 0.6 + Math.sin(TAU * 2 * g + wave[1]) * 0.4;
    // the feet: shorter steps, one of them dragged
    p.feet.forEach((F, k) => {
      F.at.z = pz + (F.at.z - pz) * stride + (o.set?.[k] ?? 0);
      F.at.x += (k ? -1 : 1) * (o.wide ?? 0);
      const low_ = probe.reduce((a, w) => Math.min(a, w.a[k].y), 9);
      F.at.y = low_ + (F.at.y - low_) * lift[k];
    });
    p.move(new THREE.Vector3((thud[0] - thud[1]) * (o.sway ?? 0.02), -(low + thud[0] * heavy[0] + thud[1] * heavy[1] + trip * 0.09), trip * 0.05));
    const land = thud[0] * (heavy[0] / 0.05) + thud[1] * (heavy[1] / 0.05);
    carriage(p, {
      hip: (o.hip ?? 0.08) + trip * 0.12,
      pitch: (o.pitch ?? 0.2) + lurch * land * 0.6 + slow * 0.05 + trip * 0.42,
      list: (o.list ?? 0) * mine(2) + (thud[1] - thud[0]) * (o.roll ?? 0.05) + slow * 0.04,
      twist: Math.sin(TAU * u + (o.twistAt ?? 0)) * (o.twist ?? 0) * mine(3),
      neck: (o.neck ?? 0.75) - trip * 0.25, look: o.look ?? 0,
      loll: (o.loll ?? 0) * mine(4) + Math.sin(TAU * (g * 3) + wave[2]) * 0.07 - (thud[1] - thud[0]) * 0.05,
    });
    for (const [k, s] of ['l', 'r'].entries()) {
      const A = k ? o.R : o.L;
      if (!A) continue;
      // (it swings against its own leg, a little late, the forearm later: nothing holds it. A stumble throws it out)
      const w = TAU * (u + (A.off ?? 0)) + (k ? 0 : Math.PI), amp = (A.swing ?? 0.3) * mine(k ? 5 : 3), jolt = land * (A.jolt ?? 0.08);
      arm(p, s, { ...A, fwd: (A.fwd ?? 0.15) + trip * 0.7, out: (A.out ?? 0.18) + trip * 0.35, bend: (A.bend ?? 0.35) - trip * 0.1 }, Math.sin(w) * amp - jolt, Math.sin(w - 0.7) * amp * 1.25 - jolt * 1.4);
    }
    p.land();
    Q.push(p.q);
    T.push(p.t);
  }
  Q.push(Q[0].map((q) => q?.clone() ?? null));
  T.push(T[0].clone());
  writeClip(doc, clip, Q, T, clip.dur * n);
  return stride;
}

/**
 * A movement done once, put on a sick body and on the game's clock: `from`, `lands`, `to` seconds of the source, played so
 * that it lands `windup` seconds in and is over at `dur` (gone through evenly either side but for a hang before the blow,
 * `hang` of the windup held at `held` of the way: the arm drawn back, then all of it at once). `sick`: `carriage`'s, by how
 * far through it is; `more(p, s, w)`: anything else done to a frame, `s` seconds into it as played, w its weight.
 */
export function once(doc, sk, name, { from, lands = null, to, windup = 0, dur, sick = null, more = null, ease = 0, spot = false }) {
  const clip = readClip(doc, sk, name), at = sampler(clip), n = Math.round(dur * 30), Q = [], T = [], H = hipSpace(sk);
  const flatAt = (x) => H.out(at(x).t).setY(0), o = flatAt(from);
  // (on the spot: the ground it covers is the game's to give it, so all of that but its sway is taken out)
  const gone = (x) => {
    if (!spot) return o;
    const v = new THREE.Vector3();
    let w = 0;
    for (let k = -6; k <= 6; k++) { const c = Math.exp(-((k / 3) ** 2)); v.addScaledVector(flatAt(Math.max(from, Math.min(to, x + k * 0.05))), c), (w += c); }
    return v.divideScalar(w);
  };
  for (let f = 0; f <= n; f++) {
    const s = (f / n) * dur;
    // (`ease` above 0: slow into the draw and fast through the blow, as a body throws one)
    const u = lands === null ? 0 : Math.min(1, s / windup), v = u + ease * (u * u - u);
    const x = lands === null ? from + ((to - from) * s) / dur : s < windup ? from + (lands - from) * v : lands + ((to - lands) * (s - windup)) / (dur - windup);
    const g = at(x);
    g.t.sub(H.into(gone(x)));
    const p = posed(sk, g.q, g.t);
    if (sick) carriage(p, sick);
    if (more) more(p, s, x);
    p.land();
    Q.push(p.q);
    T.push(p.t);
  }
  writeClip(doc, clip, Q, T, dur);
}

/** `b` put on the end of `a`, crossfaded over `over` seconds, the hips carried on from where they had got to: one movement */
export function join(doc, sk, a, b, over) {
  const A = readClip(doc, sk, a), B = readClip(doc, sk, b), pa = sampler(A), pb = sampler(B), dur = A.dur + B.dur - over, n = Math.round(dur * 30), Q = [], T = [];
  const H = hipSpace(sk), off = H.into(H.out(pa(A.dur - over).t).sub(H.out(pb(0).t)).setY(0));
  for (let f = 0; f <= n; f++) {
    const s = (f / n) * dur, k = smooth(s, A.dur - over, A.dur);
    if (k <= 0) { const g = pa(s); Q.push(g.q), T.push(g.t); continue; }
    const g = pb(s - (A.dur - over));
    g.t.add(off);
    if (k < 1) { const h = pa(s); g.q = g.q.map((q, i) => (q ? h.q[i].clone().slerp(q, k) : null)), (g.t = h.t.clone().lerp(g.t, k)); }
    Q.push(g.q);
    T.push(g.t);
  }
  writeClip(doc, A, Q, T, dur);
}

/**
 * The body carried on over its feet as unevenly as they go. A gait drawn on the spot has its hips held still, and the foot
 * that is down goes back under them now fast and now slow; the game carries the body at one pace, and the foot slid by the
 * difference. The difference is given to the hips: they hang back over a slow foot and lurch on over a quick one, which is
 * how something falls from step to step. `clear`: and a foot on its way forward is carried at least so high, metres, till it
 * is let down: shortened, some came in flat along the ground for half a metre. @returns the pace at which the feet that are down stand still, metres a second
 */
export function lurched(doc, sk, name, { most = 0.17, clear = 0 } = {}) {
  const clip = readClip(doc, sk, name), n = clip.frames, dt = clip.dur / n, H = hipSpace(sk), Q = [], T = [], feet = [];
  for (let f = 0; f <= n; f++) {
    const q = clip.qAt(f), t = clip.tAt(f), W = sk.pose(q, t);
    Q.push(q), T.push(t.clone());
    feet.push(['l', 'r'].map((s) => [posOf(W[sk.index(`ball_${s}`)]), posOf(W[sk.index(`foot_${s}`)])]));
  }
  const low = [0, 1].map((k) => [0, 1].map((j) => Math.min(...feet.map((F) => F[k][j].y))));
  // how fast the ground goes by under it, frame by frame: by each foot, as much as it is down (off its heel, by its ball)
  const v = [], w = [];
  for (let f = 0; f < n; f++) {
    let s = 0, sw = 0;
    for (const k of [0, 1]) for (const j of [0, 1]) {
      const a = feet[f][k][j], b = feet[f + 1][k][j], up = Math.max(a.y, b.y) - low[k][j], back = (a.z - b.z) / dt, down = (1 - smooth(up, 0.012, 0.045)) * (back > 0 ? 1 : 0.02);
      s += back * down;
      sw += down;
    }
    v.push(sw > 0.05 ? s / sw : 0), w.push(Math.min(1, sw));
  }
  // (evened over a tenth of a second, round the loop, by what is known of each frame)
  const even = (r) => v.map((_, f) => { let s = 0, sw = 0; for (let d = -r; d <= r; d++) { const g = (f + d + n) % n, k = Math.exp(-0.5 * (d / (r / 2)) ** 2) * (w[g] + 1e-4); s += v[g] * k; sw += k; } return s / sw; });
  const by = even(Math.max(2, Math.round(0.07 / dt))), pace = by.reduce((a, b) => a + b, 0) / n;
  const x = [0];
  for (let f = 0; f < n; f++) x.push(x[f] + (by[f] - pace) * dt);
  const mid = x.reduce((a, b) => a + b, 0) / x.length, far = Math.max(...x.map((q) => Math.abs(q - mid))), k = far > most ? most / far : 1;
  // the whole of it, feet too, goes on: what the game adds at one pace, less this, is the foot standing still
  for (let f = 0; f <= n; f++) T[f].add(H.into(new THREE.Vector3(0, 0, (x[f] - mid) * k)));
  if (clear) {
    const over = [0, 1].map((s) => {
      const raw = Array.from({ length: n }, (_, f) => {
        const a = feet[f][s][0], b = feet[f + 1][s][0], on = (b.z - a.z) / dt + by[f];
        return smooth(on, pace * 0.35, pace * 0.9) * clear;
      });
      // (up at once, and let down over the last of its way)
      return raw.map((_, f) => { let m = 0; for (let d = -1; d <= 1; d++) m += raw[(f + d + n) % n]; return Math.max(0, m / 3 - Math.min(feet[f][s][0].y - low[s][0], feet[f][s][1].y - low[s][1])); });
    });
    for (let f = 0; f <= n; f++) {
      const p = posed(sk, Q[f], T[f]);
      p.feet.forEach((F, s) => (F.at.y += over[s][f % n]));
      p.land();
      Q[f] = p.q;
    }
  }
  writeClip(doc, clip, Q, T, clip.dur);
  return { pace, far };
}

/**
 * Each foot that bears held to the one place on the ground while it does, the ground going by at `pace`; what that moved
 * it by is given back while it swings. (`lurched` finds the pace that suits all of a gait's steps best: once a run was made
 * a sick body's no two of its steps were alike, and the worst went 11 to 23 cm over the ground.)
 * `strides`: how many the clip has. `clear`: how high a foot swings at least, metres (none for a walk: some drag theirs).
 * @returns how far the worst step went before, and how far off the ground the highest of them stayed, metres
 */
export function pinned(doc, sk, name, pace, { strides = 1, clear = 0 } = {}) {
  const near = 0.035, clip = readClip(doc, sk, name), n = clip.frames, dt = clip.dur / n, Q = [], T = [], feet = [];
  for (let f = 0; f <= n; f++) {
    const q = clip.qAt(f), t = clip.tAt(f), W = sk.pose(q, t);
    Q.push(q), T.push(t.clone());
    feet.push(['l', 'r'].map((s) => ['ball_', 'foot_'].map((b) => posOf(W[sk.index(b + s)]))));
  }
  // Every step of both feet down to the one floor first: leant over to a side, a body has one foot's lowest a hand over the
  // other's, and it ran on air on that side. (By the lowest it has been about each frame, evened over as long: that is never
  // more than the foot is up, so none goes under.)
  const low = [0, 1].map((j) => Math.min(...feet.flatMap((F) => F.map((k) => k[j].y)))), w = Math.max(1, Math.round((n / strides) * 0.3)), round = (f) => ((f % n) + n) % n, about = (f) => Array.from({ length: 2 * w + 1 }, (_, i) => round(f + i - w));
  let worst = 0, high = 0;
  const drop = [0, 1].map((k) => {
    const least = Array.from({ length: n }, (_, f) => Math.min(...about(f).map((g) => Math.min(feet[g][k][0].y - low[0], feet[g][k][1].y - low[1]))));
    high = Math.max(high, ...least);
    return least.map((_, f) => about(f).reduce((s, g) => s + least[g], 0) / (2 * w + 1));
  });
  feet.forEach((F, f) => F.forEach((ends, k) => ends.forEach((p) => (p.y -= drop[k][f % n]))));
  const off = [0, 1].map((k) => {
    const up = (f, j) => feet[f][k][j].y - low[j];
    // what the sole does over the ground from each frame to the next, by whichever end of it is down
    const go = Array.from({ length: n }, (_, f) => {
      const j = up(f, 0) + up(f + 1, 0) <= up(f, 1) + up(f + 1, 1) ? 0 : 1, a = feet[f][k][j], b = feet[f + 1][k][j];
      return { z: b.z - a.z + pace * dt, x: b.x - a.x, high: Math.min(up(f, 0), up(f, 1)), down: Math.max(up(f, j), up(f + 1, j)) < near && (b.z - a.z) / dt < -pace * 0.25 };
    });
    const out = Array.from({ length: n }, () => null), free = go.findIndex((g) => !g.down);
    if (free < 0) return out.map(() => ({ x: 0, y: 0, z: 0 }));
    // each step: held where the middle of it is
    for (let i = 0; i < n; i++) {
      const a = (free + i) % n;
      if (!go[a].down || go[(a + n - 1) % n].down) continue;
      const way = [{ x: 0, z: 0 }];
      for (let f = a; go[f].down && way.length < n; f = (f + 1) % n) way.push({ x: way.at(-1).x + go[f].x, z: way.at(-1).z + go[f].z });
      const mid = way[way.length >> 1];
      worst = Math.max(worst, ...way.map((w) => Math.abs(w.z - way[0].z)));
      way.forEach((w, j) => (out[(a + j) % n] = { x: mid.x - w.x, y: -Math.max(0, go[(a + j) % n].high - 0.012), z: mid.z - w.z }));
    }
    // and between two of them, from where the one left it to where the next will have it
    const held = out.map((o, f) => (o ? f : -1)).filter((f) => f >= 0);
    if (!held.length) return out.map(() => ({ x: 0, y: 0, z: 0 }));
    return out.map((o, f) => {
      if (o) return o;
      const next = held.find((h) => h > f) ?? held[0] + n, last = held.findLast((h) => h < f) ?? held.at(-1) - n, a = out[(last + n) % n], b = out[next % n], u = smooth((f - last) / (next - last), 0, 1);
      // (and it comes down on its place from above: some skimmed the ground for their last 40 cm, a scuff at every step)
      const y = a.y * (1 - smooth(f - last, 0, 3)) + b.y * (1 - smooth(next - f, 0, 3)), over = clear * smooth(Math.min(next - f, (f - last) * 0.7), 0, 2);
      return { x: a.x + (b.x - a.x) * u, y: Math.max(y, over - Math.min(up(f, 0), up(f, 1))), z: a.z + (b.z - a.z) * u };
    });
  });
  for (let f = 0; f <= n; f++) {
    const p = posed(sk, Q[f], T[f]);
    p.feet.forEach((F, k) => F.at.add(new THREE.Vector3(off[k][f % n].x, off[k][f % n].y - drop[k][f % n], off[k][f % n].z)));
    p.land();
    Q[f] = p.q;
  }
  writeClip(doc, clip, Q, T, clip.dur);
  return { worst, high };
}

export { carriage, arm, SIDE, FWD, UP };
