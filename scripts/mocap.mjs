// The survivors' movements, motion capture from Higgsfield's rigging library carried onto our skeleton (the owner,
// 2026-10-25: "i want to make use of their body rigging and animations so we can rehaul our body movement"; "we want
// tarkov quality military animations realism"): how each is carried is scripts/mocap-carry.mjs, what is done to each
// once on our body (squared, stood up, its heel first, cut) scripts/mocap-pose.mjs.
//   node scripts/mocap.mjs              public/assets/characters/moves.glb and moves-late.glb, their table src/game/avatar/moves.json
//   (the infected's are their own build: scripts/mocap-infected.mjs)
//   node scripts/mocap.mjs --cands      every movement harvested, on the whole body, for the sandbox (progress/anim-tools/cands.glb)
import * as THREE from 'three';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { heelFirst, leftOf, reshape, trim, wayOf, facing, readClip, goes, stoop, flat, relax, plant, close } from './mocap-pose.mjs';
import { even } from './mocap-even.mjs';
import { SIDE, arm, join, once } from './mocap-wreck.mjs';
import { ROOT, SRC, io, loadBody, carry as carryOnto } from './mocap-carry.mjs';
export { meshyBone } from './mocap-carry.mjs';
import { writeMoves } from './mocap-write.mjs';

/** the infected's harvest: one fall of theirs is a survivor's too */
const ZOMBIES = path.join(SRC, '..', '..', 'zombies', 'anim');

/**
 * The movements kept, by the game's name. `from` the library's; `way` which way a step goes (F B L R and the corners:
 * a loop, stepped by the game in time with the ground); `gait` which set of steps it is one of; `mirror` the library's
 * done the other way about; `square` turned to face ahead, its hips kept turned by that share (see reshape); `stand`
 * a crouched one stood up (to the hips of `stand`, and squared); `head` let down until its head is that high on the
 * whole (metres, as the file stands); `cut` the seconds of it kept;
 * `late` loaded the first time it is wanted, not with the body. The owner, 2026-10-25: "we want tarkov quality military
 * animations realism".
 */
/**
 * The shoulders of the idle and the walks let down and the arms hung at the sides (see mocap-pose.mjs relax): as captured
 * they ride 4 to 10 cm up, a shrug (the owner, 2026-10-25: "their shoulders are all bunched up")
 */
const SHOULDERS = { drop: 0.01, inward: 0.09 };
/** the runs' chests brought up, radians (a stoop backward) */
const UPRIGHT = -0.17;

export const MOVES = {
  // standing still, breathing, the weight shifting a little, its soles laid flat (it stood rocked back on its heels) (the library's 'Idle' turns round to look behind it: a
  // body that is seen to look elsewhere than it aims tells lies in a shooter)
  idle: { from: 'Idle_3', flat: true, soft: 0.21, relax: SHOULDERS },
  // standing, nothing held up: an easy walk
  walkF: { from: 'walking_2', way: 'F', gait: 'walk', relax: SHOULDERS },
  walkB: { from: 'Walk_Backward', way: 'B', gait: 'walk', relax: SHOULDERS },
  // a gun up: the knees soft, the chest still over them (the bow's walk: the arms are the gun's)
  // (raised toward the walk's hips and its chest's lean, as far as the legs let them: the eye does not go down with the
  // knees, and a head drawn under the eye was a head under cover the eye could shoot over)
  aimF: { from: 'Walk_Forward_with_Bow_Aimed', way: 'F', gait: 'aim', square: 0, stand: 'walkF' },
  aimB: { from: 'Walk_Backward_with_Bow_Aimed', way: 'B', gait: 'aim', square: 0, stand: 'walkB' },
  // (no side steps: the library's one standing is a crouched one, and stood up it was a bow-legged cross-step. The walks
  // and the crouch go to a side as the old clips did, ahead with the hips turned: see src/game/avatar/gait.ts GAITS)
  // a jog: ahead (to a side, ahead with the hips turned: see gait.ts GAITS), and the back corners
  // (the chest brought up toward production's run, which leans 9 degrees off rest: as captured these lean 20 to 24, a
  // charge more than a jog (the owner, 2026-10-25, of the run: "also probably third person"); the head and hanging
  // arms kept on their line, see mocap-pose.mjs stoop)
  jogF: { from: 'Run_02', way: 'F', gait: 'jog', stoop: UPRIGHT },
  jogBL: { from: 'BackLeft_run', way: 'BL', gait: 'jog', square: 0.5 },
  jogBR: { from: 'BackRight_Run', way: 'BR', gait: 'jog', square: 0.5 },
  // flat out: empty handed, and with a gun (the arms are the gun's)
  sprint: { from: 'run_fast_2', way: 'F', gait: 'sprint', stoop: UPRIGHT / 2 },
  sprintGun: { from: 'Rifle_Charge', way: 'F', gait: 'sprint', stoop: UPRIGHT },
  // the cautious crouch, ahead and back (to a side it is turned, as the walks are), let down to the old crouch's head
  // (0.92 m as the file stands, under the crouched eye: the library's carries it a third of a metre higher)
  crouchF: { from: 'Cautious_Crouch_Walk_Forward', way: 'F', gait: 'crouch', square: 0.4, head: 0.92 },
  crouchB: { from: 'Cautious_Crouch_Walk_Backward', way: 'B', gait: 'crouch', square: 0.4, head: 0.92 },
  // (and the crouch's arms with nothing in the hands: the walk's, hung from a chest stooped as far as the crouch's
  // leans. The cautious crouch holds both arms out wide, which squared to the front stood out to the sides. Stepped by
  // the crouch's legs, so without a gait of their own: in step with them as every loop is, left heel first; only the
  // arms are kept)
  walkLow: { from: 'walking_2', way: 'F', stoop: 0.5, arms: true, relax: SHOULDERS },
  walkLowB: { from: 'Walk_Backward', way: 'B', stoop: 0.5, arms: true, relax: SHOULDERS },
  // on a broken leg
  limpF: { from: 'Limping_Walk_1', way: 'F', gait: 'limp', square: 0.5 },
  limpB: { from: 'Injured_Walk_Backward', way: 'B', gait: 'limp', square: 0.5 },
  // going down: shot onto the back (the stagger before it cut), pitched onto the face, folded onto the side; where each
  // ends up lying is said (`rest`), for the box searched on the body
  deathB: { from: 'Shot_and_Fall_Backward', cut: [1.3, 3.53] },
  deathF: { from: 'Shot_and_Fall_Forward' },
  deathS: { from: 'Fall_Dead_from_Abdominal_Injury' },
  // shot at a run (the owner, 2026-12-28, of a video of men shot running: "how clean the body movement animations are"):
  // the leg that comes down gives, both knees go into the ground with the chest over them, and it ends on its face as
  // deathF does, on the same last frame, so the body to be searched is the one that lies there
  deathRun: { from: 'sliding_stumble', dir: ZOMBIES, fold: [4.3, 4.9], then: { from: 'Shot_and_Fall_Forward', cut: [1.36, 2.2], over: 0.2 } },
  // a shot taken, in the body and in the head
  hitBody: { from: 'Hit_Reaction', cut: [0, 1.0] },
  hitHead: { from: 'Gunshot_Reaction', cut: [0, 0.9] },
  // the everyday things the hands do: something taken up off the ground, a drink
  pickUp: { from: 'Male_Bend_Over_Pick_Up', cut: [0.7, 2.5] },
  // a blow with what is in the right fist (a hatchet, a knife, a bat): drawn up and back, and brought down across
  slash: { from: 'Right_Hand_Sword_Slash' },
  drink: { from: 'Stand_and_Drink', cut: [1.8, 6.0], mirror: true },
  // and the rarer, fetched the first time any is wanted: a ladder, the water, a bedroll, a hatchet, a sledgehammer, a
  // grenade, a wall to go over, fists
  ladder: { from: 'Ladder_Climb_Loop', still: true, late: true },
  swim: { from: 'Swim_Forward', still: true, late: true },
  tread: { from: 'Swim_Idle', still: true, late: true },
  sleep: { from: 'Sleep_Normally', still: true, late: true },
  chop: { from: 'Charged_Axe_Chop', cut: [2.6, 5.4], late: true },
  hammer: { from: 'Heavy_Hammer_Swing', late: true },
  throw: { from: 'Crouch_Pull_and_Throw', cut: [3.3, 5.3], late: true },
  vault: { from: 'Unarmed_Vault', late: true },
  jabR: { from: 'Right_Jab_from_Guard', cut: [0, 1.0], late: true },
  jabL: { from: 'Left_Jab_from_Guard', cut: [0, 1.0], late: true },
};

const cands = process.argv.includes('--cands');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const body = await loadBody(), { doc, sk } = body;
const report = {};
const carry = async (file, clip, { dir = SRC, ...o } = {}) => (report[clip] = await carryOnto(body, file, clip, { ...o, src: dir }));

if (!cands) {
  const left = leftOf(sk), table = {}, ALL = MOVES;
  const setOf = (name) => (MOVES[name]?.late ? 'late' : MOVES[name] ? 'moves' : null);
  // (in an order that has each one a crouch is stood up to already made)
  const names = Object.keys(ALL).sort((a, b) => !!ALL[a].stand - !!ALL[b].stand);
  for (const name of names) {
    const m = ALL[name];
    await carry(m.from, name, { mirror: !!m.mirror, still: m.still ?? !!m.way, dir: m.dir ?? SRC });
    const said = {};
    // (a loop whose end is more than a frame and a half from its beginning is brought round: it jerked there every time.
    // Before anything else is done to it: its join is moved into the middle of it by heelFirst)
    if (report[name].open > 1.5) close(doc, sk, name), (said.closed = report[name].open);
    said.was = facing(doc, sk, name);
    if (m.square !== undefined || m.stand || m.head) Object.assign(said, reshape(doc, sk, name, { keep: m.square ?? 0, ref: m.stand ?? null, head: m.head ?? null }));
    if (m.stoop) stoop(doc, sk, name, m.stoop);
    if (m.relax) relax(doc, sk, name, m.relax);
    if (m.flat) flat(doc, sk, name, { soft: m.soft ?? null });
    // (the planted feet of the walking loops laid flat: see mocap-pose.mjs plant)
    if (m.way && /^(walk|aim|crouch|limp)/.test(name) && !m.arms) plant(doc, sk, name);
    if (m.way) said.start = +heelFirst(doc, sk, name, wayOf(m.way, left)).toFixed(3);
    // (left and right the same step, whatever goes straight ahead or back on two good legs)
    if ((m.way === 'F' || m.way === 'B') && !m.arms && !/^(aim|limp)/.test(name)) said.reach = even(doc, sk, name);
    if (m.cut) trim(doc, sk, name, m.cut[0], m.cut[1]);
    if (m.fold) {
      // (the man captured slid on his knees for show, his back straight and his arms flung out: the chest goes over them,
      // and the arms are where a gun was, and drop)
      once(doc, sk, name, {
        from: m.fold[0], to: m.fold[1], dur: m.fold[1] - m.fold[0],
        more: (p, s) => {
          const k = 1 - THREE.MathUtils.smoothstep(s, 0.2, 0.55), g = 1 - THREE.MathUtils.smoothstep(s, 0.42, 0.6);
          for (const [b, a] of [['spine_01', 0.26], ['spine_02', 0.24], ['spine_03', 0.16], ['neck_01', -0.12]]) p.turn(b, SIDE, a * k);
          arm(p, 'l', { hang: 0.9 * g, fwd: 0.75, out: 0.12, bend: 1.0, droop: 0.2 });
          arm(p, 'r', { hang: 0.9 * g, fwd: 0.45, out: 0.16, bend: 1.1, droop: 0.2 });
        },
      });
      await carry(m.then.from, name + '_b', { still: false });
      trim(doc, sk, name + '_b', m.then.cut[0], m.then.cut[1]);
      join(doc, sk, name, name + '_b', m.then.over);
    }
    if (m.arms) {
      const anim = doc.getRoot().listAnimations().find((a) => a.getName() === name);
      for (const c of anim.listChannels()) {
        if (/^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/.test(c.getTargetNode().getName())) continue;
        c.getSampler().dispose();
        c.dispose();
      }
    }
    const r = report[name], got = readClip(doc, sk, name);
    // (its pace: by the hips where it travels, by the feet where it was drawn on the spot; and a loop that goes another
    // way than it is said to stops the build: the library's 'Walk_Left_with_Gun' steps to the right, and was laid in
    // as a step to the left, its feet sliding along with the body)
    if (m.way && !m.arms) {
      const went = goes(doc, sk, name), want = { F: 0, FL: 45, L: 90, BL: 135, B: 180, BR: -135, R: -90, FR: -45 }[m.way];
      if (Math.abs(((went.deg - want + 540) % 360) - 180) > 40) throw new Error(`${name} goes ${went.deg} degrees to the left of its front, not ${m.way}`);
    }
    table[name] = { ...(m.way ? { way: m.way, gait: m.gait, pace: m.pace ?? (r.hips > 0.3 ? r.hips : r.pace) } : {}), dur: +got.dur.toFixed(3), ...(m.late ? { late: true } : {}) };
    // (a fall: where the hips end up lying from where it stood, metres ahead and to the left)
    if (/^death/.test(name) && table[name]) {
      const P = sk.index('pelvis'), a = sk.pose(got.qAt(0), got.tAt(0))[P], b = sk.pose(got.qAt(got.frames), got.tAt(got.frames))[P];
      const d = new THREE.Vector3().setFromMatrixPosition(b).sub(new THREE.Vector3().setFromMatrixPosition(a));
      table[name].rest = [+d.z.toFixed(2), +(d.x * left).toFixed(2)];
    }
    // (a climb: how far the hips rise a second, as captured)
    if (name === 'ladder') table[name].rise = +(r.along[1] / r.dur).toFixed(3);
    if (Object.keys(said).length) console.log(' ', name, JSON.stringify(said));
  }
  // (and as they are on the body, beside its old clips: for the sandbox)
  await io.write(path.join(ROOT, 'progress', 'anim-tools', 'moves-body.glb'), doc);
  // the body's own file of them, and the late one: the skeleton and the movements, nothing of the body
  for (const [set, name] of [['moves', 'moves.glb'], ['late', 'moves-late.glb']]) {
    const file = path.join(ROOT, 'public', 'assets', 'characters', name);
    await writeMoves(doc, (n) => setOf(n) === set, file);
    console.log('wrote', path.relative(ROOT, file));
  }
  writeFileSync(path.join(ROOT, 'src', 'game', 'avatar', 'moves.json'), JSON.stringify(table, null, 1) + '\n');
  // Where the hands go in the movements the first-person arms are moved by (src/game/held-mocap.ts): each hand's
  // place and turn from the head, frame by frame, in the eye's own measure (x to the right, y up, z back), and for a
  // drink how near the right hand is to the mouth. What is seen from the eye is then what everybody else sees.
  const hands = {}, H = sk.index('Head'), HR = sk.index('hand_r'), HL = sk.index('hand_l');
  const eye = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), left > 0 ? Math.PI : 0);
  const round = (x) => +x.toFixed(4);
  for (const name of ['drink', 'throw', 'jabR', 'jabL', 'slash', 'chop', 'hammer', 'pickUp', 'ladder', 'swim']) {
    const c = readClip(doc, sk, name), r = [], l = [], mouth = [];
    for (let f = 0; f <= c.frames; f++) {
      const W = sk.pose(c.qAt(f), c.tAt(f)), head = new THREE.Vector3().setFromMatrixPosition(W[H]);
      const of = (i, to) => {
        const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
        W[i].decompose(p, q, s);
        p.sub(head).applyQuaternion(eye);
        q.premultiply(eye);
        to.push([p.x, p.y, p.z, q.x, q.y, q.z, q.w].map(round));
        return p;
      };
      const pr = of(HR, r);
      of(HL, l);
      // (the mouth: a hand's breadth down from the head joint and a little ahead of it)
      mouth.push(round(pr.distanceTo(new THREE.Vector3(0, -0.06, -0.1))));
    }
    const near = Math.min(...mouth), far = Math.max(...mouth);
    hands[name] = { dur: +c.dur.toFixed(3), r, l, ...(name === 'drink' ? { mouth: mouth.map((d) => round(1 - (d - near) / Math.max(1e-3, far - near))) } : {}) };
  }
  writeFileSync(path.join(ROOT, 'src', 'game', 'avatar', 'hands.json'), JSON.stringify(hands) + '\n');
  console.log('wrote src/game/avatar/hands.json', (JSON.stringify(hands).length / 1024).toFixed(0), 'KB');
}

if (cands) {
  // every movement harvested, as it came, beside the old clips: for judging in the sandbox
  const files = readdirSync(SRC).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).filter((f) => !only || only.includes(f));
  const once = /Fall|Knock|Reaction|Pick_Up|Drink|Chop|Swing|Throw|Vault|Jab/;
  for (const f of files) {
    await carry(f, 'mc_' + f, { still: !once.test(f) });
    if (/Left/.test(f) && !files.includes(f.replace('Left', 'Right'))) await carry(f, 'mc_' + f.replace('Left', 'Right') + '_M', { mirror: true });
  }
  const out = path.join(ROOT, 'progress', 'anim-tools', 'cands.glb');
  await io.write(out, doc);
  writeFileSync(path.join(ROOT, 'progress', 'anim-tools', 'cands.json'), JSON.stringify(report, null, 1));
  console.log('wrote', path.relative(ROOT, out));
}
