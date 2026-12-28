// Feet held to the ground (the owner, 2026-12-27: "the animations ... need polishing still"; before it, of the demo: "the
// idle animation loops weird"). Movements are laid over a body that goes where the game puts it: a blend of two of them,
// a start, a stop or a turn on the spot has the feet sliding under it, and one standing still had them creep 5 cm a second.
// So one thing for every body, laid on its legs after all of its movements: a foot that is down stays where it came down
// until its movement lifts it; one left somewhere else than it would stand is lifted and put there, one at a time; and
// each foot is on the ground where IT is, tipped to it, up a slope or down one. The hips are let down as far as the legs
// need to reach. The movements are only bent to it, never replaced.

import * as THREE from 'three';

/** a leg, hip to ankle, and its sole: the points under the heel and under the ball, in the foot's own space */
export interface Leg { thigh: THREE.Object3D; calf: THREE.Object3D; foot: THREE.Object3D; heel?: THREE.Vector3; pad?: THREE.Vector3; /** which way is up off it as it was made standing */ up?: THREE.Vector3; /** its toes' joint, and the lowest of the toes in that joint's space */ ball?: THREE.Object3D; tip?: THREE.Vector3; /** the same three of the suit's own foot */ made?: { heel?: THREE.Vector3; pad?: THREE.Vector3; up?: THREE.Vector3; tip?: THREE.Vector3 } }

const HOLD = {
  /** a sole this near the ground is down, and once down, until it is this far off it, metres */
  down: 0.02, up: 0.045,
  /** the furthest a foot may be left behind by where its movement has it, going (then it slides) and standing (then it steps) */
  going: 0.34, standing: 0.15,
  /** standing: the furthest a foot may be turned from where it would point before it steps, radians */
  turned: 0.55,
  /** and just after the body has come to a stand, from so long to so long after, seconds: the least it is put right for,
   *  metres and radians (not for ever after: at ease, the weight goes from foot to foot and the feet stay where they are) */
  after: 0.25, until: 1.4, least: 0.05, leastTurn: 0.18,
  /** a step on the spot: how long it takes, how high it goes, and how much higher for each metre, */
  takes: 0.3, high: 0.035, higher: 0.14,
  /** the most the hips are let down for a leg to reach, metres: in a stride, and on a slope */
  drop: 0.12, slope: 0.15,
  /** as near straight as a leg is stretched (of its length): from here it gives less and less, never all of it, so that a knee does not snap straight */
  straight: 0.965, give: 0.03,
  /** how long a foot let go of takes to be its movement's again, seconds */
  leaves: 0.08,
  /** at ease: as straight as a leg is stood on (of its length: the knee bent eight degrees), how far ahead of the ankles the
   *  hips are, and the most they are raised and brought back for it, metres */
  ease: 0.9976, over: 0.03, rise: 0.05, back: 0.07,
  /** past this from its own height the ground under a foot is another floor's, metres */
  reach: 0.45,
};

interface Foot {
  /** held where it came down; `slip`: it could not be, and is let go of until it is next lifted */
  on: boolean;
  slip: boolean;
  /** how much of its hold is left since it was let go of, 1 to 0 */
  kept: number;
  /** how far it is from where its movement has it: over the ground, and turned */
  x: number;
  z: number;
  turn: number;
  /** a step on the spot: how far through it (-1 none), and what was to be made up when it began */
  step: number;
  takes: number;
  from: [number, number, number];
  /** which of its points it stands on: 0 heel, 1 ball; where both were, and how it was turned, at the last update */
  at: 0 | 1;
  was: [number, number, number, number, number];
  /** how high the ground under it is (eased; against the body's own: `g`), and how it is tipped, heel to ball, radians */
  land: number;
  g: number;
  tip: number;
}

const _h = new THREE.Vector3(), _k = new THREE.Vector3(), _f = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _p = [new THREE.Vector3(), new THREE.Vector3()], _side = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const _to = [new THREE.Vector3(), new THREE.Vector3()], _turn = [new THREE.Quaternion(), new THREE.Quaternion()];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** a bone turned (in the world) so that what lies `from` it lies `to` */
function swing(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  _q.setFromUnitVectors(_a.copy(from).normalize(), _b.copy(to).normalize());
  bone.getWorldQuaternion(_q2).premultiply(_q);
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(_q3).invert().multiply(_q2));
  bone.updateWorldMatrix(false, false);
}

/** what the body is doing, for its feet */
export interface Going {
  dt: number;
  /** where the body stands (its own ground), and how much further back it is drawn than that (the player's own: see FP_BACK) */
  pos: THREE.Vector3;
  backX: number;
  backZ: number;
  /** which way it is turned, radians */
  yaw: number;
  /** over the ground, m/s, and which way (level, a unit) */
  speed: number;
  way: THREE.Vector3;
  /** each step made this many times as long along the way (see Gait's warp) */
  warp: number;
  /** its movements have it this far over the ground, metres, and its toes this far up, radians (see `Floors`) */
  over: number;
  toes: number;
  /** how much of it is stood at ease, 0..1 */
  ease: number;
  /** its feet are to be held (none: only its steps stretched) */
  hold: boolean;
  /** the ground's height, where the body is on the ground and not on a floor */
  ground: ((x: number, z: number) => number) | null;
}

export class Feet {
  /** how much of all this the legs are given, eased */
  k = 0;
  private drop = 0;
  private low = 0;
  private toes = 0;
  private rise = 0;
  private aft = 0;
  private still = 0;
  private yaw = 0;
  private fresh = true;
  private born = false;
  private last = new THREE.Vector3();
  private feet: Foot[] = [0, 1].map(() => ({ on: false, slip: false, kept: 0, x: 0, z: 0, turn: 0, step: -1, takes: HOLD.takes, from: [0, 0, 0], at: 1, was: [0, 0, 0, 0, 0], land: 0, g: 0, tip: 0 }));

  /** begun afresh: the body is somewhere else, or was doing something its feet had no part in */
  reset() {
    this.fresh = true;
    this.k = this.drop = this.low = this.toes = this.still = this.rise = this.aft = 0;
    for (const f of this.feet) (f.on = f.slip = false), (f.x = f.z = f.turn = f.g = f.tip = f.kept = 0), (f.step = -1);
  }

  step(legs: Leg[], pelvis: THREE.Object3D, o: Going) {
    const { dt, pos, speed } = o;
    if (this.last.distanceToSquared(pos) > 1.5) this.reset();
    this.last.copy(pos);
    this.k += ((o.hold ? 1 : 0) - this.k) * (1 - Math.exp(-12 * dt));
    if (!this.born && o.hold) (this.k = 1), (this.born = true);
    const k = this.k, warp = o.warp;
    if (k < 0.01) {
      if (!this.fresh) this.reset();
      if (Math.abs(warp - 1) < 0.03) return;
    }
    const going = speed > 0.35;
    this.still = going || Math.abs(wrap(o.yaw - this.yaw)) > 0.4 * dt ? 0 : this.still + dt;
    this.yaw = o.yaw;
    pelvis.updateWorldMatrix(true, false);
    const up = _n.setFromMatrixScale(pelvis.parent!.matrixWorld).y || 1;
    // the body brought down (or up) to the ground its movements were taken off
    this.low += (o.over - this.low) * (this.fresh ? 1 : 1 - Math.exp(-14 * dt));
    this.toes += (o.toes - this.toes) * (this.fresh ? 1 : 1 - Math.exp(-14 * dt));
    const base = -this.low * k, toes = this.toes * k;
    const stepping = this.feet.some((f) => f.step >= 0 && f.step < 0.75);
    for (let i = 0; i < 2; i++) {
      const L = legs[i], F = this.feet[i], to = _to[i], turn = _turn[i];
      L.thigh.updateWorldMatrix(false, false);
      L.calf.updateWorldMatrix(false, false);
      L.foot.updateWorldMatrix(false, false);
      _h.setFromMatrixPosition(L.thigh.matrixWorld);
      _f.setFromMatrixPosition(L.foot.matrixWorld);
      L.foot.getWorldQuaternion(turn);
      // (stretched from under its own hip, not the middle of the hips: stepping sideways, the width of the hips is not a
      // step, and stretched it bowed the legs and crossed them the more)
      const far = _n.copy(_f).sub(_h).dot(o.way) * (warp - 1), dx = o.way.x * far, dz = o.way.z * far;
      to.set(_f.x + dx, _f.y + base, _f.z + dz);
      if (k < 0.01 || !L.heel || !L.pad) continue;
      for (let j = 0; j < 2; j++) _p[j].copy(j ? L.pad : L.heel).applyMatrix4(L.foot.matrixWorld);
      const faced = Math.atan2(_p[1].x - _p[0].x, _p[1].z - _p[0].z);
      // (its toes let down, about the ankle)
      _q.setFromAxisAngle(_side.set(-Math.cos(faced), 0, Math.sin(faced)), -toes);
      turn.premultiply(_q);
      // (and its sole level from side to side as it comes to the ground: captured on other feet, it stood on their edges)
      const flat = 1 - THREE.MathUtils.smoothstep(Math.min(_p[0].y, _p[1].y) + base - pos.y, 0.02, 0.09);
      if (L.up && flat > 0.01) {
        _a.copy(L.up).applyQuaternion(turn);
        _b.set(Math.sin(faced), 0, Math.cos(faced));
        const roll = Math.atan2(_a.dot(_side.crossVectors(UP, _b)), _a.y);
        turn.premultiply(_q2.setFromAxisAngle(_b, THREE.MathUtils.clamp(roll, -0.5, 0.5) * flat * k));
      }
      for (const p of _p) p.sub(_f).applyQuaternion(_q).add(_f), (p.x += dx + o.backX), (p.z += dz + o.backZ), (p.y += base - pos.y);
      // (the point it stands on: the lower of the two, held on to until the other is lower by a centimetre)
      const at = (_p[1 - F.at].y < _p[F.at].y - 0.01 ? 1 - F.at : F.at) as 0 | 1;
      if (at !== F.at) {
        // (what it is off by is said of the point it stands on: said afresh of the other, the foot left where it is)
        const c = Math.cos(F.turn) - 1, s = Math.sin(F.turn), rx = _p[at].x - _p[F.at].x, rz = _p[at].z - _p[F.at].z;
        F.x += rx * c + rz * s;
        F.z += rz * c - rx * s;
        F.at = at;
      }
      const P = _p[at], off = Math.min(_p[0].y, _p[1].y), mx = P.x - F.was[at * 2], mz = P.z - F.was[at * 2 + 1], mt = wrap(faced - F.was[4]);
      F.was = [_p[0].x, _p[0].z, _p[1].x, _p[1].z, faced];
      if (this.fresh) F.on = off < HOLD.down;
      else if (F.step >= 0 && !going) {
        F.step = Math.min(1, F.step + dt / F.takes);
        const left = 1 - THREE.MathUtils.smootherstep(F.step, 0, 1);
        [F.x, F.z, F.turn] = [F.from[0] * left, F.from[1] * left, F.from[2] * left];
        if (F.step >= 1) (F.step = -1), (F.on = true);
      } else {
        F.step = -1;
        const pace = dt > 0 ? Math.hypot(mx, mz) / dt : 0, near = off < (F.on ? HOLD.up : HOLD.down);
        if (!near) F.slip = false;
        // (a foot swinging forward low over the ground is not one standing on it: it goes faster than the body does)
        if (!F.on && near && !F.slip && (!going || pace < 0.6 * speed + 0.35)) F.on = true;
        // (nor is one its movement is swinging on, however low: setting off, it was held until it was half a metre behind)
        else if (F.on && (!near || (going && pace > 1.1 * speed + 0.8))) F.on = false;
        if (F.on) {
          F.kept = 1;
          F.x -= mx;
          F.z -= mz;
          F.turn = THREE.MathUtils.clamp(wrap(F.turn - mt), -1.2, 1.2);
          const away = Math.hypot(F.x, F.z);
          if (going && away > HOLD.going) (F.on = false), (F.slip = true);
          else if (!going && !stepping && this.feet[1 - i].step < 0) {
            const rested = this.still > HOLD.after && this.still < HOLD.until, mine = away + Math.abs(F.turn) * 0.25, other = this.feet[1 - i], theirs = Math.hypot(other.x, other.z) + Math.abs(other.turn) * 0.25;
            if (mine >= theirs && (away > HOLD.standing || Math.abs(F.turn) > HOLD.turned || (rested && (away > HOLD.least || Math.abs(F.turn) > HOLD.leastTurn)))) {
              F.step = 0;
              // (hurried if the body is turning on under it)
              F.takes = HOLD.takes * (rested ? 1 : 0.8);
              F.from = [F.x, F.z, F.turn];
              F.on = false;
            }
          }
        } else {
          // (let go of over a moment: it comes up to the pace its movement has it at, and only then is brought back to it)
          F.kept = Math.max(0, F.kept - dt / HOLD.leaves);
          const ease = Math.exp(-(9 + 1.2 * speed) * (1 - F.kept) * dt);
          F.x = (F.x - mx * F.kept) * ease;
          F.z = (F.z - mz * F.kept) * ease;
          F.turn = (F.turn - mt * F.kept) * ease;
        }
      }
      // where the foot goes: the point it stands on where it is held, the rest of the foot about that
      const c = Math.cos(F.turn), s = Math.sin(F.turn), cx = P.x - o.backX + F.x, cz = P.z - o.backZ + F.z;
      const rx = to.x + o.backX - P.x, rz = to.z + o.backZ - P.z;
      const lift = F.step >= 0 ? Math.sin(Math.PI * F.step) * Math.min(0.1, HOLD.high + HOLD.higher * Math.hypot(F.from[0], F.from[1])) : 0;
      // the ground under it, and how it is tipped along the foot
      let g = 0, tip = 0;
      if (o.ground) {
        const len = Math.hypot(_p[1].x - _p[0].x, _p[1].z - _p[0].z), ux = Math.sin(faced + F.turn), uz = Math.cos(faced + F.turn), a = at ? len : 0;
        const gh = o.ground(cx - ux * a, cz - uz * a) - pos.y, gp = o.ground(cx + ux * (len - a), cz + uz * (len - a)) - pos.y;
        g = THREE.MathUtils.clamp(at ? gp : gh, -HOLD.reach, HOLD.reach);
        tip = THREE.MathUtils.clamp(Math.atan2(gp - gh, len), -0.6, 0.6) * (1 - THREE.MathUtils.smoothstep(off, 0.03, 0.2));
      }
      const ease = this.fresh ? 1 : 1 - Math.exp(-20 * dt);
      // (eased where it is, not against the body: that goes up a slope past a foot that stands still on it)
      F.land += (pos.y + g - F.land) * ease;
      F.g = THREE.MathUtils.clamp(F.land - pos.y, -HOLD.reach, HOLD.reach);
      F.tip += (tip - F.tip) * ease;
      _side.set(-Math.cos(faced + F.turn), 0, Math.sin(faced + F.turn));
      _d.set(rx * c + rz * s, to.y - pos.y - P.y, rz * c - rx * s).applyAxisAngle(_side, F.tip);
      _d.set(cx + _d.x, pos.y + P.y + _d.y + F.g + lift, cz + _d.z);
      // (nor under it: halfway between a crouch and standing, soles that are on the ground in both are 7 cm down)
      // (and at ease on it: the sway of a body standing had now one sole and now the other a centimetre or two up)
      _d.y += off < 0 ? -off : F.step >= 0 ? 0 : -off * o.ease * (1 - THREE.MathUtils.smoothstep(off, 0.03, 0.06));
      to.lerp(_d, k);
      turn.premultiply(_q.setFromAxisAngle(UP, F.turn * k));
      if (Math.abs(F.tip) > 0.003) turn.premultiply(_q.setFromAxisAngle(_side, F.tip * k));
    }
    // the hips: with the ground (down with both feet, up with both), and down as far as a leg needs to reach its foot
    // (held at the height they were captured at, a walk stretched to the game's pace had both feet a hand off the ground at
    // every step's ends, the owner, 2026-10-26: "the player looks like he's floating and not standing on the ground")
    const [g0, g1] = [this.feet[0].g, this.feet[1].g], both = g0 > 0 === g1 > 0 ? (g0 > 0 ? Math.min(g0, g1) : Math.max(g0, g1)) : 0;
    const moved = base + both * k;
    let need = 0;
    for (let i = 0; i < 2; i++) {
      const L = legs[i], T = _to[i];
      _h.setFromMatrixPosition(L.thigh.matrixWorld);
      _k.setFromMatrixPosition(L.calf.matrixWorld);
      _f.setFromMatrixPosition(L.foot.matrixWorld);
      // (no straighter than it was, or than a leg just short of straight: a stride the movement already had is left be)
      const long = _k.distanceTo(_h) + _f.distanceTo(_k), reach = Math.min(long * 0.99, Math.max(long * 0.98, _f.distanceTo(_h))), r = Math.hypot(T.x - _h.x, T.z - _h.z);
      need = Math.max(need, _h.y + moved - T.y - Math.sqrt(Math.max(0, reach * reach - Math.min(r, reach) ** 2)));
    }
    need = Math.min(need, o.ground ? HOLD.slope : HOLD.drop);
    this.drop += (need - this.drop) * (this.fresh ? 1 : 1 - Math.exp(-30 * dt));
    // At ease, a body stands on its bones: the hips up until the leg that bends least is all but straight, and brought back
    // over the feet. (The coordinator, 2026-12-27: "heels should be down and the knees nearly straight". Captured on longer
    // feet, it stood with its shins leant fourteen degrees and its knees bent twenty.)
    let rise = 0, aft = 0;
    if (o.ease > 0.01) {
      let ahead = 0;
      for (let i = 0; i < 2; i++) ahead += (_h.setFromMatrixPosition(legs[i].thigh.matrixWorld).x - _to[i].x) * -Math.sin(o.yaw) * 0.5 + (_h.z - _to[i].z) * -Math.cos(o.yaw) * 0.5;
      aft = THREE.MathUtils.clamp(ahead - HOLD.over, 0, HOLD.back) * o.ease;
      rise = HOLD.rise;
      for (let i = 0; i < 2; i++) {
        const L = legs[i], T = _to[i];
        _h.setFromMatrixPosition(L.thigh.matrixWorld);
        const long = (_k.setFromMatrixPosition(L.calf.matrixWorld).distanceTo(_h) + _f.setFromMatrixPosition(L.foot.matrixWorld).distanceTo(_k)) * HOLD.ease;
        const r = Math.hypot(T.x - _h.x - Math.sin(o.yaw) * this.aft, T.z - _h.z - Math.cos(o.yaw) * this.aft);
        rise = Math.min(rise, T.y + Math.sqrt(Math.max(0, long * long - r * r)) - _h.y - moved);
      }
      rise = Math.max(0, rise) * o.ease;
    }
    const slowly = this.fresh ? 1 : 1 - Math.exp(-9 * dt);
    this.rise += (rise * k - this.rise) * slowly;
    this.aft += (aft * k - this.aft) * slowly;
    const by = moved - this.drop * (1 - o.ease) + this.rise;
    if (Math.abs(by) > 1e-4 || this.aft > 1e-4) {
      pelvis.position.add(_n.set((Math.sin(o.yaw) * this.aft) / up, by / up, (Math.cos(o.yaw) * this.aft) / up).applyQuaternion(pelvis.parent!.getWorldQuaternion(_q2).invert()));
      pelvis.updateWorldMatrix(false, false);
    }
    for (let i = 0; i < 2; i++) {
      reachTo(legs[i], _to[i], _turn[i], HOLD.ease * o.ease);
      if (k > 0.01) bendToes(legs[i], pos.y + this.feet[i].g, k);
    }
    this.fresh = false;
  }
}

/** the toes bent up by the ground they would be in: flat under a foot stood on, bent back under a heel that is leaving it */
export function bendToes(L: Leg, floor: number, k: number) {
  if (L.ball && L.tip) bendUp(L.ball, L.tip, floor, k);
}

/** a joint bent up by as much as brings a point that hangs on it (in the joint's own space) out of the ground */
export function bendUp(joint: THREE.Object3D, tip: THREE.Vector3, floor: number, k: number) {
  joint.updateWorldMatrix(false, false);
  _f.setFromMatrixPosition(joint.matrixWorld);
  _d.copy(tip).applyMatrix4(joint.matrixWorld);
  if (_d.y >= floor) return;
  const r = _d.sub(_f).length(), now = Math.asin(THREE.MathUtils.clamp(_d.y / r, -1, 1)), want = Math.asin(THREE.MathUtils.clamp((floor - _f.y) / r, -1, 1));
  _side.crossVectors(_d.setY(0), UP);
  if (_side.lengthSq() < 1e-10) return;
  joint.getWorldQuaternion(_q).premultiply(_q2.setFromAxisAngle(_side.normalize(), Math.min(1, want - now) * k));
  joint.quaternion.copy(joint.parent!.getWorldQuaternion(_q3).invert().multiply(_q));
  joint.updateWorldMatrix(false, true);
}

/** a leg worked out again to reach its foot, the knee bent to the side it was bent to, the foot turned as said */
export function reachTo(L: Leg, to: THREE.Vector3, turn: THREE.Quaternion, straight = 0) {
  L.thigh.updateWorldMatrix(false, false);
  L.calf.updateWorldMatrix(false, false);
  L.foot.updateWorldMatrix(false, false);
  _h.setFromMatrixPosition(L.thigh.matrixWorld);
  _k.setFromMatrixPosition(L.calf.matrixWorld);
  _f.setFromMatrixPosition(L.foot.matrixWorld);
  const la = _k.distanceTo(_h), lb = _f.distanceTo(_k), long = la + lb;
  // (as straight as its movement had it, or giving less and less as it straightens)
  const from = Math.max(HOLD.straight, straight, Math.min(0.996, _f.distanceTo(_h) / long)), give = Math.min(HOLD.give, 0.999 - from);
  let r = Math.max(0.05, to.distanceTo(_h) / long);
  if (r > from) r = from + give * (1 - Math.exp(-(r - from) / give));
  const d = Math.min(r, 0.999) * long;
  // (which side it bends to: the side its movement has it bent to, carried round with the leg. Read off the line to where
  // the foot is going instead, a leg nearly straight bent whichever way the foot had been moved, and its knee spun round.
  // One straight in its movement too bends ahead, the way its foot points)
  _d.copy(_f).sub(_h).normalize();
  _s.copy(_k).sub(_h).addScaledVector(_side.copy(L.pad ?? _side.set(0, 0, 0)).sub(L.heel ?? _side).transformDirection(L.foot.matrixWorld), 0.03);
  _s.addScaledVector(_d, -_s.dot(_d));
  _q.setFromUnitVectors(_d, _a.copy(to).sub(_h).normalize());
  _d.copy(_a);
  _s.applyQuaternion(_q);
  if (_s.lengthSq() < 1e-8) return;
  _s.normalize();
  // (the whole leg swung to where the foot goes, as it is, and only then bent more or less at the knee: turned bone by
  // bone, the knee was twisted off its hinge)
  _k.sub(_h).applyQuaternion(_q).add(_h);
  L.thigh.getWorldQuaternion(_q2).premultiply(_q);
  L.thigh.quaternion.copy(L.thigh.parent!.getWorldQuaternion(_q3).invert().multiply(_q2));
  L.thigh.updateWorldMatrix(false, false);
  const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
  const knee = _n.copy(_h).addScaledVector(_d, x).addScaledVector(_s, h);
  swing(L.thigh, _side.copy(_k).sub(_h), knee.sub(_h));
  L.calf.updateWorldMatrix(false, false);
  L.foot.updateWorldMatrix(false, false);
  _k.setFromMatrixPosition(L.calf.matrixWorld);
  _f.setFromMatrixPosition(L.foot.matrixWorld);
  swing(L.calf, _side.copy(_f).sub(_k), _n.copy(_h).addScaledVector(_d, d).sub(_k));
  L.foot.quaternion.copy(L.foot.parent!.getWorldQuaternion(_q2).invert().multiply(turn));
  L.foot.updateWorldMatrix(false, true);
}

/**
 * The points a body stands on, under its heel and under the ball of its foot, measured on its own skin as it was made, in
 * the foot's own space. They were taken off the old suit's for every body, one height for both: the survivors' feet are
 * made pointed (their heels 13 cm under the ankle, the balls 16, the toes 17), so with the "heel" on the ground the toes
 * were five centimetres in it and the ankle rolled to bring them there (the coordinator, 2026-12-27).
 */
type Under = Pick<Leg, 'heel' | 'pad' | 'up' | 'tip'> | null;
const UNDER = new WeakMap<THREE.BufferGeometry, Record<string, Under>>();
export function underFoot(skin: THREE.SkinnedMesh, side: string) {
  let known = UNDER.get(skin.geometry);
  if (!known) UNDER.set(skin.geometry, (known = {}));
  return (known[side] ??= measured(skin, side));
}
function measured(skin: THREE.SkinnedMesh, side: string): Under {
  const names = skin.skeleton.bones.map((b) => b.name), fi = names.indexOf(`foot_${side}`), bi = names.indexOf(`ball_${side}`);
  if (fi < 0 || bi < 0) return null;
  const toFoot = skin.skeleton.boneInverses[fi], made = toFoot.clone().invert(), f = new THREE.Vector3().setFromMatrixPosition(made), b = new THREE.Vector3().setFromMatrixPosition(skin.skeleton.boneInverses[bi].clone().invert());
  const way = b.clone().sub(f).setY(0), long = way.length();
  if (long < 1e-6) return null;
  way.divideScalar(long);
  const mine = names.map((n) => n === `foot_${side}` || (n.startsWith('ball_') && n.endsWith(`_${side}`)));
  const P = skin.geometry.getAttribute('position'), J = skin.geometry.getAttribute('skinIndex'), W = skin.geometry.getAttribute('skinWeight'), v = new THREE.Vector3();
  let heel = Infinity, pad = Infinity;
  const tip = new THREE.Vector3(0, Infinity, 0);
  for (let i = 0; i < P.count; i++) {
    let w = 0;
    for (let c = 0; c < 4; c++) if (mine[J.getComponent(i, c)]) w += W.getComponent(i, c);
    if (w < 0.6) continue;
    v.fromBufferAttribute(P, i).applyMatrix4(skin.bindMatrix);
    const d = ((v.x - f.x) * way.x + (v.z - f.z) * way.z) / long;
    if (d > -0.8 && d < 0.2) heel = Math.min(heel, v.y);
    if (d > 0.8 && d < 1.4) pad = Math.min(pad, v.y);
    if (d > 1.5 && v.y < tip.y) tip.copy(v);
  }
  if (!Number.isFinite(heel) || !Number.isFinite(pad)) return null;
  return {
    heel: new THREE.Vector3(f.x - way.x * long * 0.3, heel, f.z - way.z * long * 0.3).applyMatrix4(toFoot),
    pad: new THREE.Vector3(f.x + way.x * long * 1.1, pad, f.z + way.z * long * 1.1).applyMatrix4(toFoot),
    up: new THREE.Vector3(0, 1, 0).transformDirection(toFoot),
    tip: Number.isFinite(tip.y) ? tip.applyMatrix4(skin.skeleton.boneInverses[bi]) : undefined,
  };
}

/** a movement's soles: how far over the ground their lowest is in the whole of it, metres, and how far up its toes are, radians */
interface Floor { low: number; toes: number }

/**
 * How each movement stands, played alone. How far over the ground (a jog was captured 3.5 cm up, the jog to a side 7, a
 * crouch 4 cm under); and how far its toes point up: the library's all do, a run's 14 degrees, so that the ball of the
 * foot came down nowhere in the stride (the owner, 2026-10-25: "players feet still dont sit flat on the ground it seems
 * they like to make the toes point up"): by as much as brings the ball as low as the heel comes. Found the first time a
 * movement is played, on bones of its own, and the same for every survivor (their skeletons are one, scaled).
 */
export class Floors {
  private static known = new Map<string, Floor>();
  private rig: { mixer: THREE.AnimationMixer; root: THREE.Object3D; legs: Leg[]; names: Set<string> } | null = null;
  constructor(private body: THREE.Object3D, private legs: Leg[], /** whose feet: what is known of a movement is known of it on those */ private whose = '') {}

  /** so much (`k`) of a movement added to what a body is doing */
  add(sum: Floor, clip: THREE.AnimationClip, k: number) {
    const f = this.of(clip);
    sum.low += k * f.low;
    sum.toes += k * f.toes;
  }

  private of(clip: THREE.AnimationClip): Floor {
    const name = clip.name.replace(/\.(legs|body)$/, ''), key = `${this.whose}:${name}`, known = Floors.known.get(key);
    if (known !== undefined) return known;
    const rig = (this.rig ??= this.make()), D = clip.duration, lone = new THREE.AnimationClip(name, D, clip.tracks.filter((t) => rig.names.has(t.name.split('.')[0]))), act = rig.mixer.clipAction(lone).play();
    // (each foot, each time: its ankle's height, and the two points' ahead of it and over it)
    const at: number[][] = [];
    for (let i = 0; i < 24; i++) {
      act.time = (i / 24) * D;
      rig.mixer.update(0);
      rig.root.updateMatrixWorld(true);
      for (const L of rig.legs) {
        _f.setFromMatrixPosition(L.foot.matrixWorld);
        _h.copy(L.heel!).applyMatrix4(L.foot.matrixWorld).sub(_f);
        _k.copy(L.pad!).applyMatrix4(L.foot.matrixWorld).sub(_f);
        const ux = _k.x - _h.x, uz = _k.z - _h.z, l = Math.hypot(ux, uz) || 1;
        at.push([_f.y, (_h.x * ux + _h.z * uz) / l, _h.y, (_k.x * ux + _k.z * uz) / l, _k.y]);
      }
    }
    act.stop();
    rig.mixer.uncacheClip(lone);
    // the lowest the heel (1) or the ball (3) comes with the toes let down so far
    const lowest = (j: 1 | 3, down: number) => at.reduce((s, a) => Math.min(s, a[0] + a[j + 1] * Math.cos(down) - a[j] * Math.sin(down)), Infinity);
    let toes = 0;
    for (let i = 0; i < 6; i++) toes = THREE.MathUtils.clamp(toes + (lowest(3, toes) - lowest(1, toes)) * 5, -0.45, 0.45);
    const floor = { low: THREE.MathUtils.clamp(Math.min(lowest(1, toes), lowest(3, toes)), -0.12, 0.12), toes };
    Floors.known.set(key, floor);
    return floor;
  }

  /** the bones between the body and its feet, copied bare as they rest */
  private make() {
    const names = new Set<string>(), made = new Map<THREE.Object3D, THREE.Object3D>(), root = new THREE.Group();
    const copy = (o: THREE.Object3D): THREE.Object3D => {
      if (o === this.body) return root;
      let c = made.get(o);
      if (!c) {
        made.set(o, (c = new THREE.Object3D()));
        c.name = o.name;
        c.position.copy(o.position);
        c.quaternion.copy(o.quaternion);
        c.scale.copy(o.scale);
        names.add(o.name);
        copy(o.parent!).add(c);
      }
      return c;
    };
    const legs = this.legs.map((L) => ({ thigh: copy(L.thigh), calf: copy(L.calf), foot: copy(L.foot), heel: L.heel, pad: L.pad }));
    return { mixer: new THREE.AnimationMixer(root), root, legs, names };
  }
}
