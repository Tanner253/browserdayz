// The infected in the sandbox as the game draws them (src/dev/sandbox.ts, &infected=): made by the game's own Avatar,
// with their kind's movements and the look their number gives them, and stepped by the game's own pose code, so that
// what is judged here is what is played.
//   &infected=nurse,nurse,nurse&n=3,17,40   three nurses, by those numbers (each its own look and size)
//   &speed=0.6                              metres a second they go at (0 standing, 3.3 after somebody)
//   &travel=1                               over the ground, not on the spot (and the slide of the feet that are down is measured: window.SLIDE)
//   &yaw=-90                               the way they face, degrees (180, the camera of `side`; -90 across it, left to right)
//   &roused=1                               after somebody: &prey=m has them that far off in front (2 by default)
//   &act=eat|scream|pain|trip|hit|hithead|hitside|start    torn at, a scream, a head held, down on its hands, a shot taken
//   &act=blow&blow=zClub                    a blow thrown, by name (none said: the next of its own), carried in as the game carries it
//   &act=fall0|fall1|fall2 &hard=1 &head=1  shot dead from in front (falls back), from behind (forward), from the side
//   &slope=10                               the ground it goes over falls away in front of it by so many degrees (-10: it climbs; the floor is drawn flat)
//   &from=0                                 set off from a stand, gathering pace as they do in the game
//   &when=0.6                               how far into the strip it does it, seconds
//   &far=1 (or 0,1,0,1: one each)           their far copies
//   &round=1                                gathered round the survivor as the game keeps them apart (`gatherRound`)
// With &strip=N the strip runs over `&secs` seconds (2 by default).

import * as THREE from 'three';
import type { Atmosphere } from '../world/atmosphere';
import { Avatar } from '../game/avatar';
import { lookFor } from '../game/look';
import { bodyOf, drawFar, type InfectedKind } from '../game/infected-kinds';
import { infectedMoves, type HuskMove } from '../game/infected-moves';
import { infectedLook, sizeOf } from '../game/infected-look';
import { parting, roundSpot } from '../sim/infected';
import { BLOWS, BLOW_AT, blowOf } from '../sim/infected-blows';

/** what a body needs of the world's light: only that its patch is laid on (the sandbox has no fog, no hour) */
const bare = { register: (mat: THREE.Material, patch?: (s: never) => void) => (patch && (mat.onBeforeCompile = (s) => patch(s as never)), mat) } as unknown as Atmosphere;

export interface StagedInfected {
  root: THREE.Object3D;
  name: string;
  /** where it stands (the sandbox sets it, laying them in a line) */
  pos: THREE.Vector3;
  /** posed `t` seconds into the strip */
  at(t: number): void;
  /** turned to face that way (0 looks down -z) */
  face(yaw: number): void;
}

/** how far a foot that is down slides, centimetres a step, and the most of any: one entry a body (with &travel=1) */
interface Slide { name: string; steps: number; mean: number; most: number; ground: number; /** the most a step ever stayed off the ground at its lowest, metres */ off: number; /** standing or walking, the most its lower sole was ever off the ground, metres */ hung: number; where: string }

const _heel = new THREE.Vector3();

export async function stageInfected(q: URLSearchParams): Promise<StagedInfected[]> {
  const list = (k: string) => (q.get(k) ?? '').split(',').filter(Boolean);
  const kinds = list('infected') as InfectedKind[], nums = list('n').map(Number);
  const speed = +(q.get('speed') ?? 0), roused = +(q.get('roused') ?? 0), act = q.get('act'), fars = list('far'), travel = q.get('travel') === '1', when = +(q.get('when') ?? 0), prey = +(q.get('prey') ?? 2);
  const blows = list('blow'), runs = list('run') as HuskMove[], walks = list('walk') as HuskMove[], idles = list('idle') as HuskMove[], slides: Slide[] = [];
  (window as unknown as { SLIDE: Slide[] }).SLIDE = slides;
  const fall = Math.tan(THREE.MathUtils.degToRad(+(q.get('slope') ?? 0))), faces = THREE.MathUtils.degToRad(+(q.get('yaw') ?? 180));
  const ground = (x: number, z: number) => fall * (Math.sin(faces) * x + Math.cos(faces) * z);
  if (fall) Avatar.ground = ground;
  const out: StagedInfected[] = [];
  for (const [k, kind] of kinds.entries()) {
    const i = nums[k] ?? k + 1, body = new Avatar(), moves = await infectedMoves(kind, i);
    // (one movement of its gaits looked at: &run=zRage,zLope)
    if (runs.length) moves.run = runs[k % runs.length];
    if (walks.length) moves.walk = walks[k % walks.length];
    if (idles.length) moves.idle = idles[k % idles.length];
    body.zombieMoves = moves;
    body.zombieLook = infectedLook(kind, i);
    await body.load(bare, 0, false, lookFor(''), `zombie_${bodyOf(kind, i).body}`);
    body.sick = { roused, claw: -1, seed: (i * 7.31) % 20 };
    const [across, up] = sizeOf(kind, i), husk = body.husk!;
    body.root.scale.set(across, up, across);
    drawFar(body.root, (fars[k] ?? fars[0]) === '1');
    // (facing the camera that looks at the line of them from in front: the game's bodies face -z)
    let yaw = q.has('yaw') ? THREE.MathUtils.degToRad(+q.get('yaw')!) : Math.PI, t = 0, went = 0, blow = -1, bt = 0, done = false, dead = false, gait = +(q.get('from') ?? speed);
    const pos = new THREE.Vector3(), at = new THREE.Vector3(), vel = new THREE.Vector3(), ahead = new THREE.Vector3();
    // --- the slide of the feet: how far the sole that bears the weight (the lower of the two, and on the ground) goes over it
    // while it does, centimetres a step; not of a foot swung or dragged past the other
    const pads = [new THREE.Vector3(), new THREE.Vector3()], was = [new THREE.Vector3(), new THREE.Vector3()], slide: Slide = { name: moves.run, steps: 0, mean: 0, most: 0, ground: 0, off: 0, hung: 0, where: '' }, raised = [true, true], turn = [-Infinity, -Infinity];
    let on = -1, far = 0;
    slides.push(slide);
    const slid = () => {
      for (const [j, L] of body.legs.entries()) {
        if (!L.pad || !L.heel) return;
        L.foot.updateWorldMatrix(true, false);
        const heel = _heel.copy(L.heel).applyMatrix4(L.foot.matrixWorld), pad = pads[j].copy(L.pad).applyMatrix4(L.foot.matrixWorld);
        // (followed by the one point: from its heel to its toes as it rolls is no slide)
        pad.y = Math.min(heel.y - ground(heel.x, heel.z), pad.y - ground(pad.x, pad.z));
      }
      const low = pads[0].y < pads[1].y ? 0 : 1, h = pads[low].y, bears = h < 0.03 && pads[1 - low].y - pads[low].y > 0.012 ? low : -1;
      if (t > 0.8) {
        slide.ground = Math.min(slide.ground, h);
        if (speed < 1.2) slide.hung = Math.max(slide.hung, h);
        for (const [j, p] of pads.entries()) {
          const y = p.y;
          // (a step: come down 6 cm from the highest it was, and over once it is up as much from the lowest it came)
          if (!raised[j]) y < turn[j] ? (turn[j] = y) : y > turn[j] + 0.06 && ((slide.off = Math.max(slide.off, turn[j])), (raised[j] = true), (turn[j] = y));
          else y > turn[j] ? (turn[j] = y) : y < turn[j] - 0.06 && ((raised[j] = false), (turn[j] = y));
        }
        if (bears >= 0 && bears === on) far += 100 * Math.hypot(pads[on].x - was[on].x, pads[on].z - was[on].z);
        else if (bears !== on) {
          if (on >= 0) (slide.steps++, (slide.mean += far), (slide.most = Math.max(slide.most, far)), far > 12 && (slide.where += ` ${t.toFixed(2)}s:${far.toFixed(0)}`));
          far = 0;
        }
        on = bears;
      }
      for (const j of [0, 1]) was[j].copy(pads[j]);
    };
    const begin = () => {
      done = true;
      ahead.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      if (act === 'blow' || act === 'claw') {
        blow = blows.length ? blowOf(blows[k % blows.length]) : husk.blows[k % husk.blows.length];
        body.claw(blow);
      } else if (act === 'eat') husk.perform('zEat', { loop: true, over: 0.6 });
      else if (act === 'scream') husk.perform('zScream', { from: 0.35, to: 2.3, legs: 'go', over: 0.16 });
      else if (act === 'pain') husk.perform('zPain', { from: 0.3, to: 2.6, legs: 0.4, over: 0.35 });
      else if (act === 'trip') husk.perform('zTrip', { over: 0.14, leave: 0.4 });
      else if (act === 'start') husk.start();
      else if (act === 'hit' || act === 'hithead') body.hit(act === 'hithead', { x: -ahead.x, z: -ahead.z });
      else if (act === 'hitside') body.hit(false, { x: -ahead.z, z: ahead.x });
      else if (/^fall/.test(act ?? '')) {
        dead = true;
        body.setDeath(+act!.slice(4), { going: speed > 1.7, hard: q.get('hard') === '1', head: q.get('head') === '1', roll: 0 });
      }
    };
    const step = (dt: number) => {
      t += dt;
      if (act && !done && t >= when) begin();
      ahead.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      let v = speed;
      if (blow >= 0) {
        // (as the game carries it: src/game/infected/fight.ts `strike`)
        const B = BLOWS[blow], left = B.windup - bt, d = Math.max(0, prey - went), want = left > 0 && d > BLOW_AT ? Math.min(B.lunge, (d - BLOW_AT) / Math.max(0.08, left)) : 0;
        gait += THREE.MathUtils.clamp(want - gait, -7 * dt, 14 * dt);
        bt += dt;
        v = gait;
        went += v * dt;
        if (bt >= B.dur) (blow = -1), (gait = speed);
      } else if (husk.doing === 'zTrip') v = gait = Math.max(0, gait - 3.2 * dt);
      else if (dead) v = gait = Math.max(0, gait - gait * 5 * dt);
      else {
        gait += THREE.MathUtils.clamp(speed - gait, -8 * dt, 3.2 * dt);
        v = roused && speed > 2.5 ? gait * 1.05 * (1 - 0.34 * husk.stumble) : gait;
      }
      vel.copy(ahead).multiplyScalar(v);
      if (travel) at.addScaledVector(vel, dt);
      else at.copy(pos);
      at.y = pos.y + ground(at.x, at.z);
      husk.eyes.copy(at).addScaledVector(ahead, Math.max(0.6, prey - went)).setY(at.y + 1.5);
      husk.look = roused ? 1 : 0;
      body.update(dt, at, vel, yaw, false, dead, false, 0, true, false);
      if (travel && !dead) slid();
    };
    body.update(0, at, vel, yaw, false, false, false, 0, true, false);
    out.push({
      root: body.root,
      name: `${bodyOf(kind, i).body} #${i} ${speed > 2 ? moves.run : speed > 0.1 ? moves.walk : moves.idle}`,
      pos,
      at(want: number) {
        if (travel && t === 0) at.copy(pos);
        while (t < want - 1e-6) step(Math.min(1 / 60, want - t));
        if (slide.steps || speed < 0.1) slide.name = `${speed > 2 || roused ? moves.run : moves.walk}: ${slide.steps} steps, ${(slide.mean / Math.max(1, slide.steps)).toFixed(1)} cm mean, ${slide.most.toFixed(1)} most, ${(slide.ground * 100).toFixed(1)} under, ${(slide.off * 100).toFixed(1)} off, ${(slide.hung * 100).toFixed(1)} hung${slide.where}`;
      },
      face(to: number) {
        yaw = to;
        body.root.rotation.y = to;
      },
    });
  }
  return out;
}

/**
 * &round=1: they come at the survivor (at the middle of the floor) from its left, a little behind, all from nearly one
 * spot, as the game moves them: each to a place of its own round the survivor at arm's length (`roundSpot`), every two
 * kept a body's width apart (`parting`, both src/sim/infected.ts). Then each faces the survivor.
 */
export function gatherRound(staged: StagedInfected[]) {
  const at = staged.map((_, k) => ({ x: -2.2 - k * 0.05, z: -0.9 + (k - (staged.length - 1) / 2) * 0.1, i: k }));
  for (let f = 0; f < 600; f++) {
    for (const p of at) {
      const [sx, sz] = roundSpot(0, 0, p.x, p.z, p.i, at), dx = sx - p.x, dz = sz - p.z, d = Math.hypot(dx, dz);
      if (d > 0.02) (p.x += (dx / d) * 0.02), (p.z += (dz / d) * 0.02);
    }
    for (let a = 0; a < at.length; a++)
      for (let b = a + 1; b < at.length; b++) {
        const s = parting(at[a].x, at[a].z, a, at[b].x, at[b].z, b);
        if (!s) continue;
        at[a].x += s[0];
        at[a].z += s[1];
        at[b].x -= s[0];
        at[b].z -= s[1];
      }
  }
  for (const [k, s] of staged.entries()) {
    s.root.position.set(at[k].x, 0, at[k].z);
    s.pos.copy(s.root.position);
    s.face(Math.atan2(at[k].x, at[k].z));
  }
}
