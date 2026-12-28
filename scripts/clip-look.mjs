// A movement looked at without the game or a browser: drawn as a figure of rods, frame by frame, from the side and from
// in front, with what a blow or a step is judged by (how far each hand is in front, how fast it goes, how high the hips
// are) beside it. A second for a movement, so a source is chosen and a blow's moment is READ, not guessed at by eye.
//   node scripts/clip-look.mjs --raw RunFast,Attack            sources out of assets-src, carried onto the body
//   node scripts/clip-look.mjs --file <moves.glb> zCharge,...  movements as they are built (moves-infected.glb unless said)
//   ... --n 16 (frames a row)  --from 1 --to 2 (seconds)  --out <png>  --num (the numbers, frame by frame)
import * as THREE from 'three';
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, SRC, io, loadBody, carry } from './mocap-carry.mjs';
import { readClip, skeleton } from './mocap-pose.mjs';

const arg = (n, d) => (process.argv.includes('--' + n) ? process.argv[process.argv.indexOf('--' + n) + 1] : d);
const DIRS = SRC ? [path.join(SRC, '..', '..', 'zombies', 'anim'), SRC] : [];
const n = +arg('n', 14), out = arg('out', path.join(ROOT, 'progress', 'clip-look.png'));

const BONES = [
  ['pelvis', 'spine_01', 'm', 9], ['spine_01', 'spine_02', 'm', 10], ['spine_02', 'spine_03', 'm', 11], ['spine_03', 'neck_01', 'm', 8], ['neck_01', 'Head', 'm', 5],
  ...['l', 'r'].flatMap((s) => [
    ['clavicle_' + s, 'upperarm_' + s, s, 5], ['upperarm_' + s, 'lowerarm_' + s, s, 5], ['lowerarm_' + s, 'hand_' + s, s, 4], ['hand_' + s, 'middle_01_' + s, s, 4],
    ['pelvis', 'thigh_' + s, s, 6], ['thigh_' + s, 'calf_' + s, s, 7], ['calf_' + s, 'foot_' + s, s, 5], ['foot_' + s, 'ball_' + s, s, 4],
  ]),
];
const INK = { m: '#555', l: '#d9602b', r: '#2b6fd9' };

/** a movement as it is built (keys left out, turns in 16 bits) made plain frames again, thirty a second, for readClip */
export function unpack(doc, name, fps = 30) {
  const anim = doc.getRoot().listAnimations().find((a) => a.getName() === name);
  const dur = Math.max(...anim.listChannels().map((c) => { const t = c.getSampler().getInput(); return t.getElement(t.getCount() - 1, [])[0]; })), n = Math.round(dur * fps) + 1;
  const times = doc.createAccessor().setType('SCALAR').setArray(Float32Array.from({ length: n }, (_, f) => (f / (n - 1)) * dur));
  for (const c of anim.listChannels()) {
    const s = c.getSampler(), T = s.getInput(), V = s.getOutput(), rot = c.getTargetPath() === 'rotation', w = rot ? 4 : 3, out = new Float32Array(n * w);
    const key = Array.from({ length: T.getCount() }, (_, k) => T.getElement(k, [])[0]);
    for (let f = 0, k = 0; f < n; f++) {
      const t = (f / (n - 1)) * dur;
      while (k < key.length - 2 && key[k + 1] <= t) k++;
      const k1 = Math.min(k + 1, key.length - 1), u = key[k1] > key[k] ? THREE.MathUtils.clamp((t - key[k]) / (key[k1] - key[k]), 0, 1) : 0, a = V.getElement(k, []), b = V.getElement(k1, []);
      if (rot) out.set(new THREE.Quaternion(...a).normalize().slerp(new THREE.Quaternion(...b).normalize(), u).toArray(), f * 4);
      else out.set(a.map((x, i) => x + (b[i] - x) * u), f * 3);
    }
    c.setSampler(doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(rot ? 'VEC4' : 'VEC3').setArray(out)));
  }
}

/** every joint's place, frame by frame */
export function trace(doc, sk, name) {
  const c = readClip(doc, sk, name), at = [];
  for (let f = 0; f <= c.frames; f++) at.push(sk.pose(c.qAt(f), c.tAt(f)).map((m) => new THREE.Vector3().setFromMatrixPosition(m)));
  return { at, dur: c.dur, frames: c.frames, fps: c.frames / c.dur };
}

const main = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(ROOT, 'scripts', 'clip-look.mjs');
if (main) {
  const raw = arg('raw', null), rows = [];
  let doc, sk, names;
  if (raw) {
    const body = await loadBody();
    ({ doc, sk } = body);
    names = [];
    for (const f of raw.split(',')) {
      const dir = DIRS.find((d) => existsSync(path.join(d, f + '.glb')));
      if (!dir) { console.error('no source', f); continue; }
      await carry(body, f, 'x_' + f, { src: dir, still: false });
      names.push('x_' + f);
    }
  } else {
    // (a file of movements alone has no skin to read the joints from: the body has)
    const file = arg('file', path.join(ROOT, 'public', 'assets', 'characters', 'moves-infected.glb'));
    doc = await io.read(file);
    const J = doc.getRoot().listNodes().filter((x) => /^(pelvis|spine|neck|Head|clavicle|upperarm|lowerarm|hand|thigh|calf|foot|ball|thumb|index|middle|ring|pinky)/.test(x.getName()));
    if (!doc.getRoot().listSkins().length) { const s = doc.createSkin(); for (const j of J) s.addJoint(j); }
    sk = skeleton(doc);
    names = process.argv.slice(2).find((a, i, all) => !a.startsWith('--') && !(all[i - 1] ?? '').startsWith('--'))?.split(',') ?? doc.getRoot().listAnimations().map((a) => a.getName());
  }
  if (!raw) for (const n of names) unpack(doc, n);
  const W = 110, H = 150, S = 62;
  for (const name of names) {
    const t = trace(doc, sk, name), a = Math.round(+arg('from', 0) * t.fps), b = Math.min(t.frames, Math.round(+arg('to', 99) * t.fps));
    const I = (x) => sk.index(x), P = I('pelvis'), o = t.at[a][P];
    // (which way a hand is ahead: +z, the way the file faces, from the hips)
    const ahead = ['l', 'r'].map((s) => t.at.map((w) => w[I('hand_' + s)].z - w[P].z)), speed = ['l', 'r'].map((s) => t.at.map((w, f) => (f ? w[I('hand_' + s)].distanceTo(t.at[f - 1][I('hand_' + s)]) * t.fps : 0)));
    const far = ahead.map((v) => { let k = a; for (let f = a; f <= b; f++) if (v[f] > v[k]) k = f; return k; });
    const fast = speed.map((v) => { let k = a; for (let f = a; f <= b; f++) if (v[f] > v[k]) k = f; return k; });
    const lean = t.at.slice(a, b + 1).map((w) => Math.atan2(w[I('neck_01')].z - w[P].z, w[I('neck_01')].y - w[P].y) * 57.3);
    const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length;
    console.log(`${name.padEnd(34)} ${t.dur.toFixed(2)} s  farthest ahead L ${ahead[0][far[0]].toFixed(2)} m at ${(far[0] / t.fps).toFixed(2)} s, R ${ahead[1][far[1]].toFixed(2)} m at ${(far[1] / t.fps).toFixed(2)} s; fastest L ${speed[0][fast[0]].toFixed(1)} m/s at ${(fast[0] / t.fps).toFixed(2)}, R ${speed[1][fast[1]].toFixed(1)} at ${(fast[1] / t.fps).toFixed(2)}; lean ${mean(lean).toFixed(0)} deg (${Math.min(...lean).toFixed(0)}..${Math.max(...lean).toFixed(0)}); hips go ${(t.at[b][P].z - o.z).toFixed(2)} ahead, ${(t.at[b][P].x - o.x).toFixed(2)} left`);
    if (process.argv.includes('--num')) for (let f = a; f <= b; f++) console.log(`  ${(f / t.fps).toFixed(3)}  hips ${(t.at[f][P].z - o.z).toFixed(2)} y ${t.at[f][P].y.toFixed(2)}  L ${ahead[0][f].toFixed(2)} y ${t.at[f][I('hand_l')].y.toFixed(2)} v ${speed[0][f].toFixed(1)}  R ${ahead[1][f].toFixed(2)} y ${t.at[f][I('hand_r')].y.toFixed(2)} v ${speed[1][f].toFixed(1)}  lean ${lean[f - a].toFixed(0)}`);
    for (const view of ['side', 'front']) {
      let svg = '';
      for (let k = 0; k < n; k++) {
        const f = Math.round(a + ((b - a) * k) / (n - 1)), w = t.at[f], cx = k * W + W / 2 + 20, gy = H - 14;
        // (from the side the body faces right; the hips kept in the middle of their cell across, and the ground where it is)
        const px = (v) => (view === 'side' ? cx + (v.z - w[P].z) * S : cx + (v.x - w[P].x) * S), py = (v) => gy - v.y * S;
        const order = view === 'side' ? ['r', 'm', 'l'] : ['l', 'm', 'r'];
        svg += `<line x1="${cx - W / 2 + 4}" x2="${cx + W / 2 - 4}" y1="${gy}" y2="${gy}" stroke="#999"/>`;
        for (const side of order) for (const [p, q, s, wd] of BONES) {
          if (s !== side) continue;
          const A = w[I(p)], B = w[I(q)];
          svg += `<line x1="${px(A).toFixed(1)}" y1="${py(A).toFixed(1)}" x2="${px(B).toFixed(1)}" y2="${py(B).toFixed(1)}" stroke="${INK[s]}" stroke-width="${wd}" stroke-linecap="round"/>`;
        }
        const hd = w[I('Head')];
        svg += `<circle cx="${px(hd).toFixed(1)}" cy="${(py(hd) - 6).toFixed(1)}" r="8" fill="#333"/><text x="${cx}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#333">${(f / t.fps).toFixed(2)}</text>`;
      }
      rows.push(`<g transform="translate(0 ${rows.length * H})"><text x="4" y="12" font-size="12" fill="#000">${view === 'side' ? name : ''}</text>${svg}</g>`);
    }
  }
  const w = n * W + 40, h = rows.length * H;
  mkdirSync(path.dirname(out), { recursive: true });
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Arial"><rect width="100%" height="100%" fill="#f3f1ec"/>${rows.join('')}</svg>`)).png().toFile(out);
  console.log('wrote', out);
}
