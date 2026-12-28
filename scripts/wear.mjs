// Builds the things a survivor wears, as they are drawn on the body: public/assets/characters/wear/<id>.glb.
//
//   node scripts/wear.mjs            all of them
//   node scripts/wear.mjs m65        only that one
//
// The owner, 2026-10-24: "i like the clothes they have on. but i want to make them items to be looted on the ground
// like dayz". Each piece is drawn in Higgsfield on one of the survivors in their base layer (scripts/survivors.mjs),
// the rest of them left bare, front and back, and made 3D by Meshy, rigged, in the same A-pose. So it is cut to the
// body it was made on, and fits it:
//
//   1. That body and the dressed one are both carried onto the game's skeleton (scripts/meshy.mjs, carry) and stood
//      at the skeleton's rest, where every point of the one can be laid against the other.
//   2. What lies over parts of the body the piece cannot be over is cut away (`parts`: REGION in src/sim/survivor.ts);
//      and at its edges (the parts it does not wholly cover, `covers`) what is as like the body under it in colour as
//      it is like the piece (the skin at a cuff, the shorts below a hem). Over the parts it covers, only what is far
//      more like the body than the piece, where the piece is unlike the body there, and only where the base layer can
//      show (`peeks`: under a red shirt's hem, a T-shirt hem over a waistband; not down a leg, where faded denim is as
//      light as skin). A grey hoodie over the grey base layer was cut to lace by colour alone.
//   3. Where Meshy joined a sleeve to the side (a loose sleeve hanging against it), the skin it made between them is
//      stretched far more than the rest when the arm is raised: those triangles are cut away.
//   What is left is the piece, bound as Meshy bound it.
//
// On the other bodies it is worn as cut; the skin under it is hidden there (src/game/survivors.ts), so nothing pokes
// through. Its colours and camouflages are its one picture made another colour in the game.

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, unpartition, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { see } from './wear-see.mjs';
import { pushOut, setBack } from './wear-fit.mjs';
import { M4, at, carry, legJoints, markRegions, padTexture, plainHands, straightenLegs, suitWeights } from './meshy.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
// (assets-src lives in the main checkout only: a session's worktree reads it from there)
const SRC_ROOT = [path.join(ROOT, 'assets-src'), path.resolve(ROOT, '..', '..', '..', 'assets-src'), path.resolve(ROOT, '..', '..', 'Zona', 'assets-src')].find((p) => existsSync(path.join(p, 'characters', 'plain.glb')));
const SRC = path.join(SRC_ROOT, 'incoming', 'higgsfield', 'survivors');
const TEMPLATE = path.join(SRC_ROOT, 'characters', 'plain.glb');
const OUT = path.join(ROOT, 'public', 'assets', 'characters', 'wear');
const REGION = { scalp: 0, face: 1, neck: 2, chest: 3, belly: 4, hips: 5, shoulder: 6, upperArm: 7, forearm: 8, hand: 9, thigh: 10, aboveKnee: 11, shin: 12, foot: 13 };

/**
 * Each piece: its Meshy file, the body it was made on, the parts of the body it can be over (`parts`) and those it
 * surely covers (`core`: its own colour is learnt there; `covers`: all of it there is the piece, as the item's own
 * `hides` in src/sim/items/wear.ts), and its picture's size. Gloves have fingers (`fingers`: bound to the finger bones
 * as the body is, scripts/meshy.mjs fitHand). A piece of one colour (`plain`) has its picture made that colour all
 * over at its own lightness, Meshy's leftovers painted out (see plainCloth). A piece whose body is grey as the body's
 * undershirt is (`grey`: the tactical shirt) keeps what is of that colour.
 */
const TOP = ['neck', 'face', 'chest', 'belly', 'hips', 'shoulder', 'upperArm', 'forearm', 'hand', 'thigh'];
const LEGS = ['belly', 'hips', 'thigh', 'aboveKnee', 'shin', 'foot'];
const FEET = ['shin', 'foot'];
const HANDS = ['forearm', 'hand'];
const JACKET = { parts: TOP, core: ['chest', 'upperArm'], covers: ['chest', 'belly', 'shoulder', 'upperArm', 'forearm'], peeks: ['chest', 'belly', 'shoulder', 'upperArm', 'forearm'] };
const TROUSERS = { parts: LEGS, core: ['thigh', 'shin'], covers: ['hips', 'thigh', 'aboveKnee', 'shin'], peeks: ['hips'] };
const BOOTS = { parts: FEET, core: ['foot'], covers: ['foot'], even: 8 };
const PIECES = {
  m65: { src: 'wear_m65.glb', body: 0, ...JACKET, plain: true, tex: 2048 },
  // (what Meshy's figure wore below its hem hung under it before and behind as a dark apron: `apron`, the seat cut both
  // sides, 2026-11-14. Tried and taken back: nothing of it over the thighs at all, which left gaps to the air at the waist.)
  telogreika: { src: 'wear_telogreika.glb', body: 1, ...JACKET, plain: true, tex: 2048, seat: 0.2, apron: true },
  // (down over the hips, as the parka: all of it there is the hoodie but what is plainly the body's)
  // (and over the thighs, where its front hangs: grey as the body's base layer there, it was cut by its colour to a
  // ragged hole under the pocket, 2026-11-14; and what the figure wore under its hem behind left out, a pale band.
  // Tried and taken back: what is far darker than it under the hem left out. The dark line left under its front hem is
  // not its own: it is the gap to the jeans' waist, hidden under any top over the belly, src/game/survivors.ts.)
  // (and its cloth kept near one lightness: Meshy's had a hood in splashes of white and black, and a black tongue under its hem)
  hoodie: { src: 'wear_hoodie.glb', body: 1, ...JACKET, covers: [...JACKET.covers, 'hips', 'thigh'], peeks: [...JACKET.peeks, 'hips', 'thigh'], plain: 0.66, most: 1.26, tex: 2048, seat: 0.08, hem: 0.996, hood: 1.25 },
  // (from the figure made of two pictures, 2026-12-27: the one made of three since stood stooped, its sleeves grown to its
  // sides, and what was cut to part them left the left sleeve open behind on every body: this one's are whole)
  flannel: { src: 'wear_flannel_2views.glb', body: 3, ...JACKET, tex: 2048, fit: true, bare: true },
  leather_jacket: { src: 'wear_leather_jacket.glb', body: 3, ...JACKET, plain: true, tex: 2048 },
  parka: { src: 'wear_parka.glb', body: 2, ...JACKET, parts: [...TOP, 'aboveKnee'], covers: [...JACKET.covers, 'hips', 'thigh'], peeks: [...JACKET.peeks, 'hips', 'thigh'], plain: true, tex: 2048, seat: 0.07 },
  field_pants: { src: 'wear_field_pants.glb', body: 0, ...TROUSERS, plain: true, tex: 2048 },
  jeans: { src: 'wear_jeans.glb', body: 1, ...TROUSERS, tex: 2048 },
  cargo_pants: { src: 'wear_cargo_pants.glb', body: 2, ...TROUSERS, plain: true, tex: 2048 },
  work_pants: { src: 'wear_work_pants.glb', body: 3, ...TROUSERS, tex: 2048 },
  combat_boots: { src: 'wear_combat_boots.glb', body: 0, ...BOOTS, tex: 1024 },
  work_boots: { src: 'wear_work_boots.glb', body: 1, ...BOOTS, tex: 1024 },
  hiking_boots: { src: 'wear_hiking_boots.glb', body: 2, ...BOOTS, tex: 1024 },
  // (their hands the skeleton's own, as the bodies' are (plainHands), a few millimetres over the skin, all of one colour;
  // the fingerless only over the palm and the fingers' first joints)
  leather_gloves: { src: 'wear_leather_gloves.glb', body: 2, parts: HANDS, core: ['hand'], covers: ['hand'], tex: 1024, fingers: true, hands: { lift: 0.003 } },
  fingerless: { src: 'wear_fingerless.glb', body: 0, parts: HANDS, core: ['hand'], covers: [], tex: 1024, fingers: true, hands: { lift: 0.003, bones: /^(hand|(thumb|index|middle|ring|pinky)_01)_[lr]$/ } },
  // (the basics every life begins in: src/sim/items.ts, CLOTHES)
  // (all of it over the chest, the belly and the shoulders is the shirt: white over the body's own grey shirt, it was
  // taken for the body there by its colour, and had holes)
  tshirt: { src: 'wear_tshirt.glb', body: 1, parts: TOP, core: ['chest'], covers: ['chest', 'belly', 'shoulder'], plain: 0.85, tex: 2048 },
  tracksuit_pants: { src: 'wear_tracksuit_pants.glb', body: 1, ...TROUSERS, tex: 2048 },
  // (and the skin Meshy left in its collar cut away: a pink sliver at the heel showed under a jeans hem)
  // (and nothing of it over the shin: a low shoe, and a sliver of the figure's calf left in it stretched from the heel up
  // the leg when the knee bent, the owner: "when player is crouched their left leg shows through their pants")
  trainers: { src: 'wear_trainers.glb', body: 1, ...BOOTS, parts: ['foot'], peeks: ['foot'], tex: 1024 },
  smock: { src: 'wear_smock.glb', body: 0, ...JACKET, plain: true, tex: 2048 },
  smock_pants: { src: 'wear_smock_pants.glb', body: 0, ...TROUSERS, plain: true, tex: 2048 },
  // (the more military gear the owner asked for, 2026-10-25, and the jackets and boots beside it)
  tactical_jacket: { src: 'wear_tactical_jacket.glb', body: 0, ...JACKET, plain: true, tex: 2048 },
  // (grey as the body's own undershirt, its hem was cut away by its colour, and the wearer was seen to be hollow at the
  // belly, with the figure's chin in the collar: whole down to the hem, and no skin, 2026-12-27)
  combat_shirt: { src: 'wear_combat_shirt.glb', body: 1, ...JACKET, parts: [...TOP, 'scalp'], covers: [...JACKET.covers, 'hips', 'thigh'], peeks: [...JACKET.peeks, 'hips', 'thigh'], grey: true, tex: 2048, fit: true, hem: 1.034, bare: true },
  tracksuit_jacket: { src: 'wear_tracksuit_jacket.glb', body: 1, ...JACKET, tex: 2048, seat: 0.045 },
  winter_boots: { src: 'wear_winter_boots.glb', body: 0, ...BOOTS, tex: 1024 },
  // (the stab vest that takes the all-black one's place, the owner: "the stab vest I think needs a new model"; its
  // straps over the shoulders. All of it over the chest and the belly is the vest, painted its own colour: Meshy drew a
  // T-shirt at its sides, and cut away by its colour it left a hole from each armhole to the waist)
  stab_vest: { src: 'wear_stab_vest.glb', body: 0, parts: ['neck', 'chest', 'belly', 'hips', 'shoulder', 'upperArm'], core: ['chest', 'belly'], covers: ['chest', 'belly', 'hips'], peeks: ['chest', 'belly', 'hips'], plain: true, tex: 2048, bare: true },
  // (neck to ankle, over everything: there is no base layer to show through it)
  ghillie_suit: { src: 'wear_ghillie_suit.glb', body: 0, parts: [...new Set([...TOP, ...LEGS])], core: ['chest', 'thigh'], covers: [...JACKET.covers, ...TROUSERS.covers], tex: 2048 },
};
/**
 * A shoe's sole set along the sole of the foot in it, heel and toe (the owner, 2026-10-26: "the player looks like he's
 * floating and not standing on the ground, compare to the working legacy model"): Meshy's figure stood in its shoes, and
 * carried onto the skeleton a shoe's heel came 2 to 7 cm under the bare heel in it and tilted heel down, so a body stood
 * on the ground in shoes sank to their collars, a trainer a white sliver at the ground under the leg. Each foot's shoe is
 * moved up, more at the heel than at the toe as it lies between them, to 4 mm under the foot's own sole: a body in shoes
 * stands on them as the old suit stood on its boots. In the piece's rest and in where it was made alike.
 * @returns a line for the build
 */
function soleOn(bodyNode, node, B, D) {
  const skin = node.getSkin(), joints = skin.listJoints(), ibm = skin.getInverseBindMatrices();
  const names = joints.map((j) => j.getName()), M = joints.map((j, k) => M4(j.getWorldMatrix()).multiply(M4(ibm.getElement(k, []))));
  const prim = D.prim, pos = prim.getAttribute('POSITION'), ji = prim.getAttribute('JOINTS_0'), jw = prim.getAttribute('WEIGHTS_0');
  const breg = bodyNode.getMesh().listPrimitives()[0].getAttribute('_REGION');
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(M4(joints[names.indexOf(n)].getWorldMatrix()));
  const told = [];
  for (const s of ['_l', '_r']) {
    const foot = at(`foot${s}`), ball = at(`ball${s}`), other = at(`foot${s === '_l' ? '_r' : '_l'}`);
    const d = ball.clone().sub(foot).setY(0), len = d.length();
    d.normalize();
    const mine = (p) => p.distanceTo(foot) < 0.3 && Math.hypot(p.x - foot.x, p.z - foot.z) < Math.hypot(p.x - other.x, p.z - other.z);
    const t = (p) => p.clone().sub(foot).setY(0).dot(d) / len;
    const lows = (P, keep) => {
      let heel = Infinity, toe = Infinity;
      P.forEach((p, i) => {
        if (!keep(i) || !mine(p)) return;
        const k = t(p);
        if (k < 0) heel = Math.min(heel, p.y);
        if (k > 1) toe = Math.min(toe, p.y);
      });
      return [heel, toe];
    };
    const [bh, bt] = lows(B.P, (i) => breg.getScalar(i) === 13), [sh, st] = lows(D.P, () => true);
    if (![bh, bt, sh, st].every(Number.isFinite)) continue;
    const up = [bh - 0.004 - sh, bt - 0.004 - st];
    const a = [], w = [], m = new THREE.Matrix4();
    D.P.forEach((p, i) => {
      if (!mine(p)) return;
      const dy = THREE.MathUtils.lerp(up[0], up[1], THREE.MathUtils.clamp(t(p), 0, 1));
      // (where it was made: the same rise undone through what carries it there)
      ji.getElement(i, a), jw.getElement(i, w);
      m.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      for (let c = 0; c < 4; c++) if (w[c] > 0) m.elements.forEach((v, k) => (m.elements[k] += M[a[c]].elements[k] * w[c]));
      const delta = new THREE.Vector3(0, dy, 0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(m.invert()));
      pos.setElement(i, new THREE.Vector3().fromArray(pos.getElement(i, [])).add(delta).toArray());
      p.y += dy;
    });
    told.push(`${s === '_l' ? 'left' : 'right'} heel ${(up[0] * 100).toFixed(1)}, toe ${(up[1] * 100).toFixed(1)} cm`);
  }
  return `soles on the feet: ${told.join(', ')}`;
}

/** the bodies as Meshy made them (scripts/survivors.mjs) */
const BODIES = ['body0_rigged.glb', 'body1_rigged.glb', 'body2_rigged.glb', 'body3_rigged.glb'];
const ONLY = process.argv.slice(2);

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const SUIT = await io.read(path.join(ROOT, 'public', 'assets', 'characters', 'survivor.glb'));

/** a carried shape's points as its skeleton stands at rest, each with its colour off its picture (0..1) */
async function laid(node) {
  const skin = node.getSkin(), joints = skin.listJoints(), ibm = skin.getInverseBindMatrices();
  const M = joints.map((j, k) => M4(j.getWorldMatrix()).multiply(M4(ibm.getElement(k, []))));
  const prim = node.getMesh().listPrimitives()[0];
  const pos = prim.getAttribute('POSITION'), ji = prim.getAttribute('JOINTS_0'), jw = prim.getAttribute('WEIGHTS_0'), uv = prim.getAttribute('TEXCOORD_0');
  const tex = prim.getMaterial().getBaseColorTexture();
  const { data, info } = await sharp(Buffer.from(tex.getImage())).raw().toBuffer({ resolveWithObject: true });
  const P = [], C = [], v = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < pos.getCount(); i++) {
    v.fromArray(pos.getElement(i, []));
    const a = ji.getElement(i, []), w = jw.getElement(i, []);
    out.set(0, 0, 0);
    for (let c = 0; c < 4; c++) if (w[c] > 0) out.addScaledVector(v.clone().applyMatrix4(M[a[c]]), w[c]);
    P.push(out.clone());
    const [s, t] = uv.getElement(i, []);
    const x = Math.min(info.width - 1, Math.max(0, Math.round(s * (info.width - 1)))), y = Math.min(info.height - 1, Math.max(0, Math.round(t * (info.height - 1))));
    const o = (y * info.width + x) * info.channels;
    C.push([data[o] / 255, data[o + 1] / 255, data[o + 2] / 255]);
  }
  return { P, C, prim };
}

/**
 * A plain piece's picture made its own colour (the owner, 2026-10-25: "polish high quality consistency"): Meshy left
 * skin in a crease and blocks of shadow on the cloth (a grey patch stood on a T-shirt's back). What is far from the
 * piece's own colour, in hue or in lightness, is painted from the cloth about it; then every texel takes the piece's
 * own hue at its own lightness, so the folds and seams stay and nothing else does.
 * @param own the piece's colour, 0..1; @param least the darkest a fold of it is, against it (a white T-shirt's are
 * light: a grey patch on one's back was Meshy's paint, at two thirds of the shirt's lightness)
 */
async function plainCloth(prim, own, least = 0.45, most = 1.6) {
  const tex = prim.getMaterial().getBaseColorTexture();
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H, luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  const lo = Math.max(0.04, luma(...own)), hue = own.map((c) => c / lo);
  const good = Buffer.alloc(N), held = Buffer.alloc(N * 3);
  let bad = 0;
  for (let i = 0; i < N; i++) {
    const r = data[i * 3] / 255, g = data[i * 3 + 1] / 255, b = data[i * 3 + 2] / 255, L = Math.max(0.02, luma(r, g, b));
    // (how far it is from the piece's colour at its own lightness, in the picture's own units: a dark cloth's hue is
    // too unsteady to judge it by)
    const k = L / lo, off = Math.hypot(r - own[0] * k, g - own[1] * k, b - own[2] * k);
    // (a fold's shadow is half as light as the cloth, its top lit half again: kept)
    const ok = k > least && k < most && off < 0.12;
    if (!ok) bad++;
    good[i] = ok ? 255 : 0;
    if (ok) data.copy(held, i * 3, i * 3, i * 3 + 3);
  }
  // (what is around each texel, of the cloth only: the cloth blurred over the blurred share of it that is cloth)
  const raw = async (buf, channels, by) => {
    const p = sharp(buf, { raw: { width: W, height: H, channels } }).blur(by);
    // (one channel is given back as three unless it is asked for: the shares were read a third of the way across)
    return (channels === 1 ? p.extractChannel(0) : p).raw().toBuffer();
  };
  const [sum, share, farSum, farShare] = await Promise.all([raw(held, 3, 12), raw(good, 1, 12), raw(held, 3, 60), raw(good, 1, 60)]);
  // (In the middle of a patch too wide for that, the cloth further round it, and failing that its own colour: such patches were
  // left as Meshy drew them, and a grey hoodie had a hood in splashes of white and black and a black tongue under its hem, 2026-12-27.)
  const paint = (i) => (share[i] > 2 ? [0, 1, 2].map((c) => (sum[i * 3 + c] * 255) / share[i]) : farShare[i] > 6 ? [0, 1, 2].map((c) => (farSum[i * 3 + c] * 255) / farShare[i]) : own.map((c) => c * 255));
  const out = Buffer.alloc(N * 3);
  for (let i = 0; i < N; i++) {
    let r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    if (!good[i]) [r, g, b] = paint(i);
    const k = Math.min(most, Math.max(least, luma(r, g, b) / 255 / lo));
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.max(0, Math.min(255, Math.round(own[c] * k * 255)));
  }
  tex.setImage(new Uint8Array(await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer())).setMimeType('image/png');
  return `plain: ${((bad / N) * 100).toFixed(1)}% of its picture painted from the cloth`;
}

/** each texel under a triangle, and a texel round it, by its index in the picture */
function eachTexel(t, uv, W, H, fn) {
  const q = t.map((i) => uv.getElement(i, [])).map(([s, v]) => [s * (W - 1), v * (H - 1)]);
  const x0 = Math.max(0, Math.floor(Math.min(...q.map((p) => p[0])) - 1)), x1 = Math.min(W - 1, Math.ceil(Math.max(...q.map((p) => p[0])) + 1));
  const y0 = Math.max(0, Math.floor(Math.min(...q.map((p) => p[1])) - 1)), y1 = Math.min(H - 1, Math.ceil(Math.max(...q.map((p) => p[1])) + 1));
  const [[ax, ay], [bx, by], [cx, cy]] = q, d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (Math.abs(d) < 1e-9) return;
  const e = -1.5 / Math.sqrt(Math.abs(d));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const l1 = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / d, l2 = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / d;
    if (l1 > e && l2 > e && 1 - l1 - l2 > e) fn(y * W + x);
  }
}

/** the texels under the triangles `pick` chooses, and a texel round each */
function texelsUnder(tris, uv, W, H, pick) {
  const bad = new Uint8Array(W * H);
  for (const t of tris) if (pick(t)) eachTexel(t, uv, W, H, (k) => (bad[k] = 1));
  return bad;
}

/** the skeleton's own body, for the gloves' hands (see plainHands) */
const PLAIN = await io.read(TEMPLATE);
for (const [id, piece] of Object.entries(PIECES)) {
  if (ONLY.length && !ONLY.includes(id)) continue;
  const body = await carry({ io, template: TEMPLATE, src: await io.read(path.join(SRC, BODIES[piece.body])), fingers: true });
  markRegions(body.doc, body.node);
  // (the body's legs stood as the skeleton stands them, and the piece's alike: see straightenLegs)
  const legs = legJoints(body.node);
  straightenLegs(body.node, legs);
  // (weighted as the built body is, the old suit's, so the piece takes the same: see suitWeights)
  suitWeights(body.node, SUIT);
  // (on the skeleton made the shape of the body it was made on, as that body is: see fitProportions in scripts/meshy.mjs)
  const dressed = await carry({ io, template: TEMPLATE, src: await io.read(path.join(SRC, piece.src)), fingers: !!piece.fingers, fit: await io.read(path.join(SRC, BODIES[piece.body])) });
  straightenLegs(dressed.node, legs);
  const B = await laid(body.node), D = await laid(dressed.node);
  if (piece.core.includes('foot')) console.log(`  ${soleOn(body.node, dressed.node, B, D)}`);
  const region = body.node.getMesh().listPrimitives()[0].getAttribute('_REGION');

  if (piece.fit) {
    const trunk = new Set([REGION.chest, REGION.belly, REGION.hips]);
    console.log(`  ${setBack(B, D, dressed.node, region, trunk)}\n  ${pushOut(B, D, dressed.node, region, new Set([...trunk, REGION.neck]))}`);
  }

  // ---- the body's points by where they are, to find the nearest of them to each point of the dressed one
  const CELL = 0.03, grid = new Map();
  const key = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
  B.P.forEach((p, i) => {
    const k = key(p.x, p.y, p.z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  const nearest = (p) => {
    const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL), cz = Math.floor(p.z / CELL);
    let best = -1, bd = Infinity;
    for (let r = 1; r <= 4 && (best < 0 || r <= 2); r++) {
      for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) {
        for (const i of grid.get(`${x},${y},${z}`) ?? []) {
          const d = B.P[i].distanceToSquared(p);
          if (d < bd) [best, bd] = [i, d];
        }
      }
    }
    return [best, Math.sqrt(bd)];
  };
  // ---- what colour the piece is: the middle of the colours of what lies over the parts it surely covers
  const parts = new Set(piece.parts.map((p) => REGION[p])), core = new Set(piece.core.map((p) => REGION[p])), covers = new Set(piece.covers.map((p) => REGION[p])), peeks = new Set((piece.peeks ?? []).map((p) => REGION[p]));
  const near = D.P.map((p) => nearest(p)[0]);
  const own = [0, 1, 2].map((ch) => {
    const v = near.flatMap((n, i) => (n >= 0 && core.has(region.getScalar(n)) ? [D.C[i][ch]] : [])).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  });
  // a point is the piece where it is nearer the piece's colour than the colour of the body under it (the skin at a cuff or
  // a collar, the shorts below a hem), and over a part the piece can be over
  const off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const why = { part: new Array(14).fill(0), body: 0, shirt: 0, kept: 0, stretched: 0 };
  // (and not the body's own grey undershirt, which Meshy dressed every piece over: under a jacket's hem and over a pair
  // of trousers' waist it came with the piece, a white band at the hips under every top (the navigator, 2026-10-25).
  // Its colour is the body's over the chest; a piece of about that colour keeps it, as the T-shirt itself does.)
  const shirt = [0, 1, 2].map((ch) => {
    const v = B.C.flatMap((c, n) => (region.getScalar(n) === REGION.chest ? [c[ch]] : [])).sort((x, y) => x - y);
    return v[Math.floor(v.length / 2)];
  });
  // (only for what reaches the waist, where the undershirt was: a shoe's shadowed white is as grey as it)
  const notShirt = piece.grey || off(own, shirt) < 0.25 || !(parts.has(REGION.belly) || parts.has(REGION.hips));
  const skinny = ([r, g, b]) => r > 0.18 && r > g * 1.18 && g > b && r - b > 0.06 && b / r > 0.35;
  let keep = D.P.map((p, i) => {
    const n = near[i];
    if (n < 0 || !parts.has(region.getScalar(n))) return (why.part[n < 0 ? 0 : region.getScalar(n)]++, false);
    // (`bare`: no skin over the neck, the hands and the face: the figure's own chin and nape stood in a collar in shreds)
    if (piece.bare && [REGION.scalp, REGION.face, REGION.neck, REGION.hand].includes(region.getScalar(n)) && skinny(D.C[i])) return (why.body++, false);
    if (!notShirt && off(D.C[i], shirt) < 0.2 && off(D.C[i], own) > 0.2) return (why.shirt++, false);
    if (covers.has(region.getScalar(n)) ? peeks.has(region.getScalar(n)) && off(own, B.C[n]) > 0.3 && off(D.C[i], B.C[n]) * 2 < off(D.C[i], own) : off(D.C[i], own) >= off(D.C[i], B.C[n])) return (why.body++, false);
    return (why.kept++, true);
  });

  // ---- evened out over the surface (a point's neighbours outvote it, twice), then the triangles all of whose points are kept.
  // (The surface as one: Meshy cuts it apart along every seam of its picture, a few hundred islands, so the points at
  // one place are taken as one point for which is next to which.)
  const idx = D.prim.getIndices(), T = [];
  for (let t = 0; t < idx.getCount(); t += 3) T.push([idx.getScalar(t), idx.getScalar(t + 1), idx.getScalar(t + 2)]);
  const first = new Map(), one = D.P.map((p, i) => {
    const k = `${Math.round(p.x * 5000)},${Math.round(p.y * 5000)},${Math.round(p.z * 5000)}`;
    if (!first.has(k)) first.set(k, i);
    return first.get(k);
  });
  const next = D.P.map(() => new Set());
  for (const t of T) {
    const [a, b, c] = t.map((i) => one[i]);
    next[a].add(b).add(c), next[b].add(a).add(c), next[c].add(a).add(b);
  }
  // (a place is kept if its first point is: the points at one place decide together)
  keep = keep.map((k, i) => keep[one[i]]);
  for (let pass = 0; pass < 2; pass++) {
    const was = keep;
    keep = keep.map((k, i) => {
      const n = next[one[i]];
      return n.size ? [...n].filter((j) => was[j]).length * 2 > n.size : k;
    });
  }
  // (and closed, three rings out and three back: a notch or a hole in it, where the cloth was in shadow as dark as the
  // shorts under it, is filled, and its edge stays where it was. The M65's hem was torn so, 2026-10-25.)
  {
    const CLOSE = 3, inPart = near.map((n) => n >= 0 && parts.has(region.getScalar(n)));
    let shut = keep.slice();
    for (let r = 0; r < CLOSE; r++) {
      const was = shut;
      shut = shut.map((k, i) => k || (inPart[i] && [...next[one[i]]].some((j) => was[j])));
    }
    for (let r = 0; r < CLOSE; r++) {
      const was = shut;
      shut = shut.map((k, i) => k && [...next[one[i]]].every((j) => was[j]));
    }
    keep = keep.map((k, i) => k || shut[i]);
  }
  // (and a hole in it filled, however wide: a patch of fewer than four hundred places left out with the piece all round
  // it, where Meshy shaded the cloth as dark as the body under it. A T-shirt's back had one a hand across, 2026-10-25.
  // Over the trunk and the limbs only: the lips, the nails and the eyes are shells of their own, and were filled too.)
  {
    const seen = new Uint8Array(D.P.length), skin = new Set([REGION.scalp, REGION.face, REGION.neck, REGION.hand, REGION.foot]);
    const trunk = (i) => near[i] >= 0 && parts.has(region.getScalar(near[i])) && !skin.has(region.getScalar(near[i]));
    for (let s = 0; s < D.P.length; s++) {
      if (seen[s] || keep[s] || one[s] !== s || !trunk(s)) continue;
      const lot = [s];
      seen[s] = 1;
      let open = false;
      for (let h = 0; h < lot.length && lot.length < 400; h++) for (const j of next[lot[h]]) if (!seen[j] && !keep[j]) (trunk(j) ? ((seen[j] = 1), lot.push(j)) : (open = true));
      if (lot.length < 400 && !open) for (const p of lot) keep[p] = true;
    }
    keep = keep.map((k, i) => keep[one[i]]);
  }
  // (and the seat of the trousers Meshy dressed a top's figure in, under its hem behind, left out: the lowest `seat`
  // metres of it over the thighs behind the hips. Dark navy, it was kept as the tracksuit jacket's own, and hung under
  // its hem over the trousers' waist as dark lumps, 2026-11-11, the owner: "looks like theres a gap between torso and legs")
  if (piece.seat) {
    const hips = B.P.filter((p, n) => region.getScalar(n) === REGION.hips), mid = hips.reduce((s, p) => s + p.z, 0) / hips.length;
    const seat = (i) => keep[i] && near[i] >= 0 && region.getScalar(near[i]) === REGION.thigh && (piece.apron || D.P[i].z < mid);
    const low = Math.min(...D.P.flatMap((p, i) => (seat(i) ? [p.y] : [])));
    let n = 0;
    keep = keep.map((k, i) => (seat(i) && D.P[i].y < low + piece.seat ? (n++, false) : k));
    keep = keep.map((k, i) => keep[one[i]]);
    console.log(`  the seat under the hem left out: ${n} points below ${(low + piece.seat).toFixed(3)} m`);
  }
  // (A top whose hem goes level round the figure, `hem` metres up: over the trunk all that is above it and light is the
  // top, and nothing below it is. By its colour beside the shorts' a grey hoodie had a bite two hands wide out of its hem
  // in front, through which the wearer was seen to be hollow, 2026-12-27.)
  if (piece.hem) {
    const trunk = new Set([REGION.belly, REGION.hips, REGION.thigh]), was = keep;
    keep = keep.map((k, i) => (near[i] < 0 || !trunk.has(region.getScalar(near[i])) ? k : D.P[i].y > piece.hem && (k || D.P[i].y > piece.hem + 0.025 || (D.C[i][0] + D.C[i][1] + D.C[i][2]) / 3 > 0.45)));
    keep = keep.map((k, i) => keep[one[i]]);
    console.log(`  the hem made whole: ${keep.filter((k, i) => k && !was[i]).length} points more, ${keep.filter((k, i) => !k && was[i]).length} fewer`);
  }
  let tris = T.filter((t) => t.every((i) => keep[i]));
  // (the skin Meshy made between a sleeve and the side: how much longer a triangle's longest edge is at rest, arms out,
  // than as it was made, arms down, against how much longer they are on the whole; four times is no cloth's)
  {
    const pos = D.prim.getAttribute('POSITION'), a = new THREE.Vector3(), b = new THREE.Vector3();
    const made = (i, j) => a.fromArray(pos.getElement(i, [])).distanceTo(b.fromArray(pos.getElement(j, [])));
    const long = (t, d) => Math.max(d(t[0], t[1]), d(t[1], t[2]), d(t[2], t[0]));
    const ratio = tris.map((t) => long(t, (i, j) => D.P[i].distanceTo(D.P[j])) / Math.max(1e-9, long(t, made)));
    const usual = [...ratio].sort((x, y) => x - y)[Math.floor(ratio.length / 2)];
    const was = tris.length;
    tris = tris.filter((t, k) => ratio[k] < usual * +(process.env.STRETCH ?? 4));
    why.stretched = was - tris.length;
  }
  // (And a sleeve joined to the side lower down, where the arm hangs against the hip: there the arm as made is nearly
  // where it rests, nothing is stretched, and the join was kept, a dark strap from each cuff to the waist and a flap at
  // each elbow behind the flannel's arms on every body, 2026-11-14. No cloth is held by the forearm or the hand and by
  // the hips, the low back or a thigh at once: a triangle that is, among its three corners, by as much as `bridge` of
  // each, is such a join.)
  if (piece.bridge) {
    const names = dressed.node.getSkin().listJoints().map((j) => j.getName());
    const ji = D.prim.getAttribute('JOINTS_0'), jw = D.prim.getAttribute('WEIGHTS_0');
    const held = (re) => D.P.map((_, i) => {
      const a = ji.getElement(i, []), w = jw.getElement(i, []);
      return a.reduce((s, j, c) => s + (re.test(names[j]) ? w[c] : 0), 0);
    });
    const fore = held(/^(lowerarm|hand|thumb|index|middle|ring|pinky)/), trunk = held(/^(pelvis|spine_01|spine_02|thigh)/);
    const most = (t, of) => Math.max(...t.map((i) => of[i]));
    const was = tris.length, wasTris = tris;
    tris = tris.filter((t) => !(most(t, fore) >= piece.bridge && most(t, trunk) >= piece.bridge));
    why.bridged = was - tris.length;
    // (Tried and taken back: the upper arm with the hips as well, which cut the armpits to tatters, the two being held
    // together there in whole cloth; and whatever stands far off the upper arm, which took the loose sleeve's own outside.)
    // (and the join's end on the arm's side, a rag hung from the forearm that swung out behind an arm raised to aim: what
    // the forearm holds stands within 6 cm of the body in nearly all of it, the rag 7 to 13)
    if (piece.rag) {
      const far = new Map();
      const isFar = (i) => {
        if (!far.has(i)) {
          const [n, d] = fore[i] > 0.5 ? nearest(D.P[i]) : [0, 0];
          far.set(i, n < 0 || d > piece.rag);
        }
        return far.get(i);
      };
      const had = tris.length;
      tris = tris.filter((t) => !t.some(isFar));
      console.log(`  a rag left on the forearm left out: ${had - tris.length} triangles`);
    }
    // (and its end on the body's side, a rag from the armpit to the waist that hung in the air beside the ribs when the
    // arm was raised to aim: what the hips and the low back hold lies within the body's width at its height but for the
    // shirt's own side, 5 to 6 cm out, and the rag is 7 to 17 cm out)
    if (piece.flap) {
      const TRUNK = new Set([REGION.chest, REGION.belly, REGION.hips, REGION.thigh]), wide = new Map();
      B.P.forEach((p, n) => {
        if (!TRUNK.has(region.getScalar(n))) return;
        const k = Math.floor(p.y / 0.03);
        wide.set(k, Math.max(wide.get(k) ?? 0, Math.abs(p.x)));
      });
      const out = (i) => trunk[i] > 0.3 && Math.abs(D.P[i].x) - (wide.get(Math.floor(D.P[i].y / 0.03)) ?? Infinity) > piece.flap;
      const had = tris.length;
      tris = tris.filter((t) => !t.some(out));
      console.log(`  a rag left at the side left out: ${had - tris.length} triangles`);
    }
    // (and the slivers those cuts leave: round where something was cut, a triangle joined to the rest by one side or
    // none is taken, and then what that leaves so, until none is. They hung at the cuffs and the waist as black shards.)
    {
      const kept = new Set(tris);
      const cut = new Set(wasTris.filter((t) => !kept.has(t)).flat().map((i) => one[i]));
      const nextTo = new Map();
      wasTris.forEach((t) => t.forEach((i) => t.forEach((j) => i !== j && (nextTo.get(one[i]) ?? nextTo.set(one[i], new Set()).get(one[i])).add(one[j]))));
      let rim = new Set(cut);
      for (let r = 0; r < 4; r++) rim = new Set([...rim].flatMap((i) => [i, ...(nextTo.get(i) ?? [])]));
      const had = tris.length;
      for (let round = 0; round < 40; round++) {
        const sides = new Map();
        const side = (a, b) => (one[a] < one[b] ? `${one[a]},${one[b]}` : `${one[b]},${one[a]}`);
        for (const t of tris) for (let e = 0; e < 3; e++) sides.set(side(t[e], t[(e + 1) % 3]), (sides.get(side(t[e], t[(e + 1) % 3])) ?? 0) + 1);
        const left = tris.filter((t) => !(t.every((i) => rim.has(one[i])) && [0, 1, 2].filter((e) => sides.get(side(t[e], t[(e + 1) % 3])) > 1).length <= 1));
        if (left.length === tris.length) break;
        tris = left;
      }
      console.log(`  slivers left by those cuts left out: ${had - tris.length} triangles`);
    }
    console.log(`  a sleeve's join to the side left out: ${why.bridged} triangles`);
  }
  if (process.env.WHY) console.log(JSON.stringify({ own: own.map((c) => +c.toFixed(3)), ...why }));
  // (and no crumbs: a piece of it apart from the rest, of fewer than fifty triangles, is cut away too)
  {
    const of = new Map();
    tris.forEach((t, k) => t.forEach((i) => (of.has(one[i]) ? of.get(one[i]).push(k) : of.set(one[i], [k]))));
    const seen = new Uint8Array(tris.length), lots = [];
    for (let s = 0; s < tris.length; s++) {
      if (seen[s]) continue;
      const lot = [s];
      seen[s] = 1;
      for (let h = 0; h < lot.length; h++) for (const i of tris[lot[h]]) for (const k of of.get(one[i])) if (!seen[k]) (seen[k] = 1), lot.push(k);
      lots.push(lot);
    }
    if (process.env.WHY) console.log(`  pieces apart: ${lots.map((l) => l.length).sort((x, y) => y - x).slice(0, 12).join(' ')}`);
    // (`crumbs`: a piece cut about more than most leaves bigger ones, the flannel a shard of some hundreds at the hip)
    tris = lots.filter((l) => l.length >= (piece.crumbs ?? 50)).flat().map((k) => tris[k]);
  }

  if (process.env.SEE) {
    const t = D.P.flatMap((p, i) => (Math.abs(p.x) < 0.12 && p.y > 0.85 && p.y < 1.25 && (D.C[i][0] + D.C[i][1] + D.C[i][2]) / 3 > 0.3 ? [p.y] : [])).sort((a, b) => a - b);
    console.log(`  light cloth at the waist from ${t[Math.floor(t.length * 0.02)]?.toFixed(3)} m`);
    const bodyTris = [], bi = B.prim.getIndices();
    for (let t = 0; t < bi.getCount(); t += 3) bodyTris.push([bi.getScalar(t), bi.getScalar(t + 1), bi.getScalar(t + 2)]);
    const ys = D.P.filter((p, i) => keep[i]).map((p) => p.y).sort((a, b) => a - b), bare = { P: B.P, tris: bodyTris };
    await see(path.join(process.env.SEE, `${id}.jpg`), [[{ P: D.P, C: D.C, tris: T }], [{ P: D.P, C: D.C, tris }], [bare, { P: D.P, C: D.C, tris }]], ys[0] - 0.12, ys[ys.length - 1] + 0.12);
  }

  // ---- a clean hem (the navigator, 2026-10-25: the M65's hem and the flannel's collar showed "a ragged, light,
  // torn-looking rim"): Meshy painted skin and shirt on the piece's edges, and the cut kept a sliver of it. The two
  // rings of points nearest the cut take their place on the picture from the ring inside them (the rim is drawn with the
  // cloth beside it), and are shaded a little darker, as a turned hem is.
  const HEM = 2;
  const ring = new Map();
  {
    // (an edge of the cut is one that is open now and was not in the whole model: Meshy's model is open along many of
    // its picture's seams, a hair apart, and those are not the cut)
    const count = (list) => {
      const edges = new Map();
      for (const t of list) for (let e = 0; e < 3; e++) {
        const a = one[t[e]], b = one[t[(e + 1) % 3]], k = a < b ? `${a},${b}` : `${b},${a}`;
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
      return edges;
    };
    const was = count(T), edges = count(tris);
    let front = [];
    for (const [k, n] of edges) if (n === 1 && was.get(k) > 1) for (const p of k.split(',').map(Number)) if (!ring.has(p)) (ring.set(p, 0), front.push(p));
    // (the cut runs along the triangles, a saw's edge: each of its points is drawn halfway to the middle of its two
    // neighbours along it, three times, as it is made and as it rests alike)
    {
      const along = new Map();
      for (const [k, n] of edges) {
        if (n !== 1 || !(was.get(k) > 1)) continue;
        const [a, b] = k.split(',').map(Number);
        (along.get(a) ?? along.set(a, []).get(a)).push(b);
        (along.get(b) ?? along.set(b, []).get(b)).push(a);
      }
      const pos = D.prim.getAttribute('POSITION'), same = new Map();
      one.forEach((o, i) => (same.get(o) ?? same.set(o, []).get(o)).push(i));
      for (let r = 0; r < 3; r++) {
        const move = [];
        for (const [p, ns] of along) {
          if (ns.length !== 2) continue;
          const [a, b] = ns, made = pos.getElement(p, []), ma = pos.getElement(a, []), mb = pos.getElement(b, []);
          move.push([p, made.map((v, c) => v * 0.5 + (ma[c] + mb[c]) * 0.25), D.P[p].clone().multiplyScalar(0.5).addScaledVector(D.P[a], 0.25).addScaledVector(D.P[b], 0.25)]);
        }
        for (const [p, m, rest] of move) for (const i of same.get(p)) (pos.setElement(i, m), D.P[i].copy(rest));
      }
    }
    const near = new Map();
    for (const t of tris) for (const i of t) for (const j of t) if (one[i] !== one[j]) (near.get(one[i]) ?? near.set(one[i], new Set()).get(one[i])).add(one[j]);
    for (let d = 1; d <= HEM; d++) {
      const next = [];
      for (const p of front) for (const q of near.get(p) ?? []) if (!ring.has(q)) (ring.set(q, d), next.push(q));
      front = next;
    }
  }
  {
    const uv = D.prim.getAttribute('TEXCOORD_0'), by = new Map();
    for (const t of tris) for (const i of t) for (const j of t) if (i !== j) (by.get(i) ?? by.set(i, new Set()).get(i)).add(j);
    const depth = (i) => ring.get(one[i]) ?? HEM + 1;
    for (let d = HEM - 1; d >= 0; d--) {
      for (const [i, js] of by) {
        if (depth(i) !== d) continue;
        const inner = [...js].filter((j) => depth(j) > d);
        if (!inner.length) continue;
        const m = [0, 0];
        for (const j of inner) {
          const [s, t] = uv.getElement(j, []);
          m[0] += s / inner.length;
          m[1] += t / inner.length;
        }
        uv.setElement(i, m);
      }
    }
    const shade = process.env.NOHEM ? [1, 1] : [0.8, 0.92], col = new Float32Array(uv.getCount() * 3).fill(1);
    for (let i = 0; i < uv.getCount(); i++) {
      const d = depth(i);
      if (d < shade.length) col.fill(shade[d], i * 3, i * 3 + 3);
    }
    D.prim.setAttribute('COLOR_0', dressed.doc.createAccessor().setType('VEC3').setArray(col));
  }
  // ---- which part of the body each of its points lies over (REGION): what is worn over it draws it in there (a
  // jacket's chest under a vest: Worn.under in src/game/survivors.ts)
  const over = near.map((n) => (n >= 0 ? region.getScalar(n) : 0));
  // (A hood hanging down the back and its strings are over the chest, but on the cloth, not under the vest: drawn in with
  // it, each along its own normal, the hood's two sides went through one another in splashes and the strings to shreds,
  // 2026-12-27. What stands off the body or faces it there is the neck's, which no vest draws in.)
  if (piece.hood) {
    const loose = over.map((r, i) => {
      if (r !== REGION.chest || D.P[i].y < piece.hood) return false;
      const [n, d] = nearest(D.P[i]);
      return n >= 0 && d > 0.02;
    });
    let n = 0;
    const lift = loose.map((l, i) => l || (over[i] === REGION.chest && D.P[i].y >= piece.hood && [...next[one[i]]].filter((j) => loose[j]).length > 1));
    lift.forEach((l, i) => l && (n++, (over[i] = REGION.neck)));
    console.log(`  the hood and its strings left over a vest: ${n} points`);
  }
  D.prim.setAttribute('_REGION', dressed.doc.createAccessor().setType('SCALAR').setArray(new Uint8Array(over)));
  // ---- each point's height over the ankle's joint nearest it (the body's own units): a trouser leg's (`_HEM`) goes in
  // below the top of what is worn on the foot with it, and a boot says how high its shaft comes (its material's `top`;
  // src/game/survivors.ts Worn.tuck). Tucked by the parts of the body under it, a hem went in in a sawtooth, torn along
  // it, and a boot's shaft drawn in under the trouser leg opened into strips as the ankle bent (the owner, 2026-10-26:
  // "the player models' feet do not look right where the legs meet the shoes"): now a trouser leg goes smoothly into the
  // shoe or the boot, as trousers are worn in boots. (A low shoe has a top too, 2026-11-11: the trainers, only what is
  // over the foot, said none, and a jeans hem tucked to the ankle's joint over them, above their collar, pinched at the
  // heel into dark spikes out through it, the owner: "maybe between foot and shoes")
  let top = null;
  if (piece.parts.includes('shin') || piece.core.includes('foot')) {
    const feet = ['foot_l', 'foot_r'].map((n) => at(M4(body.node.getSkin().listJoints().find((j) => j.getName() === n).getWorldMatrix())));
    const over = D.P.map((p) => p.y - feet.reduce((m, f) => (Math.hypot(f.x - p.x, f.z - p.z) < Math.hypot(m.x - p.x, m.z - p.z) ? f : m)).y);
    if (piece.parts.includes('thigh')) D.prim.setAttribute('_HEM', dressed.doc.createAccessor().setType('SCALAR').setArray(new Float32Array(over)));
    else {
      // (a boot's top: as high as nine in ten of its points over the ankle that are kept)
      const kept = [...new Set(tris.flat())].map((i) => over[i]).sort((a, b) => a - b);
      top = +kept[Math.floor(kept.length * 0.9)].toFixed(4);
    }
  }
  // ---- the picture padded from the piece's own cloth: what lies between its islands on the picture was the body's
  // (skin, the shirt), and came in at every island's edge as pink and light slivers, nearer at a distance as the
  // picture is drawn smaller. Everything of the picture the piece does not cover takes the colour of the nearest cloth.
  await padTexture(D.prim, tris);
  const plain = piece.plain ? await plainCloth(D.prim, own, piece.plain === true ? undefined : piece.plain, piece.most) : '';

  // ---- weighted as the skin under it is (the owner, 2026-10-25: "the player models are super buggy especially during
  // animations ... our previous player model was better with no stretching textures or distortions"). Meshy rigged the
  // dressed figure on its own: a sleeve weighted to the chest hung off a raised arm like a wing, and a shirt's back
  // stood off a bent spine. Each point takes the weights of the body's points nearest it (the body it was made on, by
  // distance), evened out over the cloth twice, so the cloth goes wherever the skin under it goes.
  {
    const bp = body.node.getMesh().listPrimitives()[0], bj = bp.getAttribute('JOINTS_0'), bw = bp.getAttribute('WEIGHTS_0');
    const names = dressed.node.getSkin().listJoints().map((j) => j.getName());
    const to = body.node.getSkin().listJoints().map((j) => names.indexOf(j.getName()));
    if (to.some((k) => k < 0)) throw new Error(`${id}: the body has a joint the piece has not`);
    const K = 6, ja = [], wa = [];
    /** the body's points nearest p, K of them, nearest first */
    const nearK = (p) => {
      const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL), cz = Math.floor(p.z / CELL), got = [];
      for (let r = 1; r <= 5 && got.length < K; r++) {
        got.length = 0;
        for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) for (const i of grid.get(`${x},${y},${z}`) ?? []) got.push([i, B.P[i].distanceTo(p)]);
      }
      return got.sort((a, b) => a[1] - b[1]).slice(0, K);
    };
    const mine = [...new Set(tris.flat().map((i) => one[i]))], W = new Map();
    for (const i of mine) {
      const w = new Map();
      for (const [n, d] of nearK(D.P[i])) {
        const k = 1 / (d + 0.005) ** 2;
        bj.getElement(n, ja), bw.getElement(n, wa);
        for (let c = 0; c < 4; c++) if (wa[c] > 0) w.set(to[ja[c]], (w.get(to[ja[c]]) ?? 0) + wa[c] * k);
      }
      W.set(i, w);
    }
    // (a boot evened more: its shaft and its foot bent apart at the ankle and the leather between folded over itself, in dark
    // slashes, when the foot was pointed back crouching, the owner, 2026-10-26: "crouch walk animatiosn the anlkles are fucked")
    for (let pass = 0; pass < (piece.even ?? 2); pass++) {
      const was = new Map(W);
      for (const i of mine) {
        const ns = [...next[i]].filter((j) => was.has(j));
        if (!ns.length) continue;
        const w = new Map();
        const put = (m, f) => {
          const sum = [...m.values()].reduce((a, b) => a + b, 0) || 1;
          for (const [j, v] of m) w.set(j, (w.get(j) ?? 0) + (v / sum) * f);
        };
        put(was.get(i), 0.5);
        for (const j of ns) put(was.get(j), 0.5 / ns.length);
        W.set(i, w);
      }
    }
    const n = D.P.length, J = new Uint16Array(n * 4), V = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const w = W.get(one[i]);
      if (!w) continue;
      const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, [, v]) => a + v, 0) || 1;
      top.forEach(([j, v], c) => ((J[i * 4 + c] = j), (V[i * 4 + c] = v / sum)));
    }
    D.prim.setAttribute('JOINTS_0', dressed.doc.createAccessor().setType('VEC4').setArray(J));
    D.prim.setAttribute('WEIGHTS_0', dressed.doc.createAccessor().setType('VEC4').setArray(V));
  }

  // ---- every triangle wound as its points face (Meshy turned a few dozen of them inside out: drawn from both sides, the
  // cloth lit them as its own inside, a grey patch on a T-shirt's back and grey teeth at its sleeves)
  // (each triangle wound as its neighbours are, across every edge they share; each piece of cloth so wound turned to
  // face away from the body by the vote of all its triangles; and the normals made again from them. Meshy's own
  // normals pointed in under a work jacket's hem, and the cloth there shone white, 2026-10-25.)
  {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), out = new THREE.Vector3(), e = [];
    const edges = new Map();
    tris.forEach((t, k) => {
      for (let s = 0; s < 3; s++) {
        const u = one[t[s]], v = one[t[(s + 1) % 3]], key = u < v ? `${u},${v}` : `${v},${u}`;
        (edges.get(key) ?? edges.set(key, []).get(key)).push(k);
      }
    });
    const runs = (t, u, v) => t.some((x, s) => one[x] === u && one[t[(s + 1) % 3]] === v);
    const done = new Uint8Array(tris.length);
    let turned = 0;
    for (let seed = 0; seed < tris.length; seed++) {
      if (done[seed]) continue;
      const lot = [seed];
      done[seed] = 1;
      for (let h = 0; h < lot.length; h++) {
        const t = tris[lot[h]];
        for (let s = 0; s < 3; s++) {
          const u = one[t[s]], v = one[t[(s + 1) % 3]];
          for (const k of edges.get(u < v ? `${u},${v}` : `${v},${u}`)) {
            if (done[k]) continue;
            // (a neighbour wound the same way runs the shared edge the other way)
            if (runs(tris[k], u, v)) tris[k] = [tris[k][0], tris[k][2], tris[k][1]];
            done[k] = 1;
            lot.push(k);
          }
        }
      }
      let vote = 0;
      for (const k of lot) {
        const t = tris[k];
        a.copy(D.P[t[0]]);
        b.copy(D.P[t[1]]).sub(a);
        c.copy(D.P[t[2]]).sub(a);
        out.set(0, 0, 0);
        for (const i of t) if (near[i] >= 0) out.add(D.P[i]).sub(B.P[near[i]]);
        vote += Math.sign(b.cross(c).dot(out));
      }
      if (vote < 0) for (const k of lot) (tris[k] = [tris[k][0], tris[k][2], tris[k][1]]), turned++;
    }
    why.turned = turned;
    const pos = D.prim.getAttribute('POSITION'), sum = new Float64Array(D.P.length * 3);
    for (const t of tris) {
      a.fromArray(pos.getElement(t[0], e));
      b.fromArray(pos.getElement(t[1], e)).sub(a);
      c.fromArray(pos.getElement(t[2], e)).sub(a);
      b.cross(c);
      for (const i of t) for (let k = 0; k < 3; k++) sum[one[i] * 3 + k] += b.getComponent(k);
    }
    const N = new Float32Array(D.P.length * 3);
    for (let i = 0; i < D.P.length; i++) {
      const o = one[i] * 3, l = Math.hypot(sum[o], sum[o + 1], sum[o + 2]) || 1;
      for (let k = 0; k < 3; k++) N[i * 3 + k] = sum[o + k] / l;
    }
    D.prim.setAttribute('NORMAL', dressed.doc.createAccessor().setType('VEC3').setArray(N));
    D.prim.setAttribute('TANGENT', null);
  }

  // ---- how far it stands off the body over the chest and over the waist, front, back and each side, metres (at rest,
  // the body facing +z): what is hung over it is hung that much further out (hangFit in src/game/avatar/gear.ts). A
  // flannel shirt swallowed a chest rig hung at the skin, 2026-10-25 (the owner: "my body equipment and armor is
  // clipping through my body").
  let bulk = null;
  {
    const sk = body.node.getSkin().listJoints(), y = (n) => new THREE.Vector3().setFromMatrixPosition(M4(sk.find((j) => j.getName() === n).getWorldMatrix())).y;
    const mine = [...new Set(tris.flat())].map((i) => D.P[i]);
    const band = (h, pts) => pts.filter((p) => Math.abs(p.y - h) < 0.04 && Math.abs(p.x) < 0.21);
    const measure = (h, under) => {
      const g = band(h, mine), b = band(h, B.P.filter((p, n) => under(region.getScalar(n))));
      if (g.length < 20 || b.length < 20) return null;
      const G = new THREE.Box3().setFromPoints(g), S = new THREE.Box3().setFromPoints(b);
      return [G.max.z - S.max.z, S.min.z - G.min.z, (G.max.x - G.min.x - (S.max.x - S.min.x)) / 2].map((v) => +Math.max(0, v).toFixed(4));
    };
    // (the chest's skin at the chest; at the waist, all but the arms that hang there)
    const arms = [REGION.shoulder, REGION.upperArm, REGION.forearm, REGION.hand];
    const chest = measure(y('spine_03'), (r) => r === REGION.chest), waist = measure(y('pelvis'), (r) => !arms.includes(r));
    if (chest || waist) bulk = { ...(chest ? { chest } : {}), ...(waist ? { waist } : {}) };
  }

  // ---- the figure's own shirt where its hem lies over a pair of trousers' waist, painted as the trousers, 2026-11-11.
  // Meshy made the figure one skin, shirt and trousers together, so the hem is part of the trousers' shape: pale over
  // a pair of jeans, it showed as a torn grey band under whatever shirt was worn (the owner: "theres tering and
  // sdtratching all over"). Cut away, the trousers ended a hand lower and a body in them and no top was open at the
  // waist; drawn as the shirt worn, crouching it was a shirt's tail over the whole seat, in blotches. So it stays, and
  // is painted over from the trousers round it: crouched, as the worn shirt rides up, what shows is the trousers. It is
  // what is of no colour and well lighter than the trousers at the waist, evened over its neighbours twice. (A piece
  // of one colour, `plain`, is that colour there already: see plainCloth.)
  if (!piece.plain) {
    const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], hue = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(1e-3, Math.max(...c));
    if (!notShirt && piece.core.includes('thigh') && (lum(own) < lum(shirt) * 0.75 || hue(own) > 0.12)) {
      const hipY = Math.max(...body.node.getSkin().listJoints().filter((j) => /^thigh_[lr]$/.test(j.getName())).map((j) => at(M4(j.getWorldMatrix())).y));
      const least = lum(own) + 0.35 * (lum(shirt) - lum(own));
      const mine = [...new Set(tris.flat().map((i) => one[i]))], kept = new Set(mine);
      let mark = new Uint8Array(D.P.length);
      for (const i of mine) {
        const r = near[i] < 0 ? -1 : region.getScalar(near[i]);
        const waist = r === REGION.hips || r === REGION.belly || (r === REGION.thigh && D.P[i].y > hipY);
        if (waist && hue(D.C[i]) < 0.1 && lum(D.C[i]) > least) mark[i] = 1;
      }
      for (let pass = 0; pass < 2; pass++) {
        const was = mark.slice();
        for (const i of mine) {
          const ns = [...next[i]].filter((j) => kept.has(j)), yes = ns.filter((j) => was[j]).length;
          if (ns.length && yes * 2 !== ns.length) mark[i] = yes * 2 > ns.length ? 1 : 0;
        }
      }
      // (and each point said to be of it, `_BAND`: under a shirt worn over the body's own the trousers are cut along it,
      // and the hem there is the shirt's, src/game/survivors.ts Worn.band: painted as the trousers it stood out over the
      // T-shirt's tail from behind, a pale ragged band of denim with the shirt through it in white blots)
      D.prim.setAttribute('_BAND', dressed.doc.createAccessor().setType('SCALAR').setArray(Float32Array.from(D.P, (_, i) => mark[one[i]])));
      // (the picture under what is marked, a triangle at a time, and a texel round it)
      const tex = D.prim.getMaterial().getBaseColorTexture(), uv = D.prim.getAttribute('TEXCOORD_0');
      const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const W = info.width, H = info.height, marked = (t) => t.filter((i) => mark[one[i]]).length >= 2;
      const hem = tris.filter(marked).length, bad = texelsUnder(tris, uv, W, H, marked);
      // (each marked texel the trousers' own colour, as light against it as the hem was against the shirt: its folds kept)
      let painted = 0;
      const shirtLum = Math.max(0.05, lum(shirt));
      for (let k = 0; k < W * H; k++) {
        if (!bad[k]) continue;
        // (never lighter than the trousers: at 1.3 the band stood pale over the jeans' waistband)
        const L = (0.299 * data[k * 3] + 0.587 * data[k * 3 + 1] + 0.114 * data[k * 3 + 2]) / 255, f = Math.min(1, Math.max(0.55, L / shirtLum));
        for (let c = 0; c < 3; c++) data[k * 3 + c] = Math.max(0, Math.min(255, Math.round(own[c] * f * 255)));
        painted++;
      }
      tex.setImage(new Uint8Array(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer())).setMimeType('image/png');
      console.log(`  the figure's shirt hem at the waist, ${hem} triangles: ${painted} texels painted as the trousers`);
    }
    // (Meshy's skin left on the cloth painted as the cloth, 2026-11-11: a skin-coloured triangle at the jeans' fly, the
    // owner: "theres tering and sdtratching all over". What is skin's own hue (red over green over blue as skin has them:
    // not a red check, brown leather or copper stitching), two points of a triangle or more, the piece's colour at its
    // lightness against the skin's.)
    const skinHue = ([r, g, b]) => r > 0.3 && g / r > 0.6 && g / r < 0.85 && b / r > 0.45 && b / r < 0.78;
    // (not on cloth that is reddish itself: the work trousers' brown is skin's hue texel by texel)
    if ((piece.core.includes('thigh') || piece.core.includes('chest')) && !(own[0] > own[1] && own[1] > own[2])) {
      const tex = D.prim.getMaterial().getBaseColorTexture(), uv = D.prim.getAttribute('TEXCOORD_0');
      const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const W = info.width, H = info.height, texel = (k) => [data[k * 3] / 255, data[k * 3 + 1] / 255, data[k * 3 + 2] / 255];
      const reddish = ([r, g, b]) => r > g && g > b && r - b > 0.06;
      // (by its points, or by its texels: the fly's triangle is skin over two fifths of it, and denim at its corners)
      const skinny = (t) => {
        if (t.filter((i) => skinHue(D.C[one[i]])).length >= 2) return true;
        const red = [0, 0, 0];
        let n = 0, m = 0;
        eachTexel(t, uv, W, H, (k) => {
          n++;
          const c = texel(k);
          if (reddish(c)) m++, c.forEach((x, j) => (red[j] += x));
        });
        return m > 0.3 * n && skinHue(red.map((x) => x / m));
      };
      const found = new Set(tris.filter(skinny)), bad = texelsUnder(tris, uv, W, H, (t) => found.has(t));
      const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b, skin = 0.55;
      let painted = 0;
      for (let k = 0; k < W * H; k++) {
        // (only what is reddish under them: the denim beside the skin in the fly's triangle kept as it is)
        if (!bad[k] || !reddish(texel(k))) continue;
        const f = Math.min(1.3, Math.max(0.55, lum(data[k * 3], data[k * 3 + 1], data[k * 3 + 2]) / 255 / Math.max(0.05, skin)));
        for (let c = 0; c < 3; c++) data[k * 3 + c] = Math.max(0, Math.min(255, Math.round(own[c] * f * 255)));
        painted++;
      }
      if (painted) tex.setImage(new Uint8Array(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer())).setMimeType('image/png');
      console.log(`  skin left on the cloth, ${found.size} triangles: ${painted} texels painted as the piece`);
    }
  }

  // ---- the piece: only its own points, in the order they are first used
  const prim = D.prim, used = new Map();
  for (const t of tris) for (const i of t) if (!used.has(i)) used.set(i, used.size);
  for (const s of prim.listSemantics()) {
    const a = prim.getAttribute(s), n = a.getElementSize(), Kind = a.getArray().constructor, out = new Kind(used.size * n), e = [];
    for (const [i, j] of used) out.set(a.getElement(i, e), j * n);
    prim.setAttribute(s, dressed.doc.createAccessor().setType(a.getType()).setNormalized(a.getNormalized()).setArray(out));
  }
  prim.setIndices(dressed.doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(tris.flat().map((i) => used.get(i)))));
  dressed.node.setName('wear').getMesh().setName('wear');
  // (a glove's hand all of its own colour: at the place on its picture of the point most like the colour it is, see own)
  if (piece.hands) {
    let at = 0, near = Infinity;
    for (const [i, j] of used) {
      const c = D.C[i], d = Math.hypot(c[0] - own[0], c[1] - own[1], c[2] - own[2]);
      if (d < near) (near = d), (at = j);
    }
    const flat = D.prim.getAttribute('TEXCOORD_0').getElement(at, []);
    console.log(`  ${plainHands(dressed.node, PLAIN, { ...piece.hands, flat })}`);
  }
  const mat = prim.getMaterial().setName(`wear_${id}`).setDoubleSided(true);
  // (how light its picture is where it is drawn, on average: a colour put on it is laid on in proportion to this, so that
  // its folds and wear stay as they are; see src/game/survivors.ts)
  {
    const { data, info } = await sharp(Buffer.from(mat.getBaseColorTexture().getImage())).raw().toBuffer({ resolveWithObject: true });
    const uv = prim.getAttribute('TEXCOORD_0'), e = [];
    let sum = 0;
    for (let i = 0; i < uv.getCount(); i++) {
      const [s, t] = uv.getElement(i, e), o = (Math.round(t * (info.height - 1)) * info.width + Math.round(s * (info.width - 1))) * info.channels;
      sum += 0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2];
    }
    mat.setExtras({ light: +(sum / uv.getCount() / 255).toFixed(4), ...(bulk ? { bulk } : {}), ...(top !== null ? { top } : {}) });
  }
  await dressed.doc.transform(
    unpartition(),
    dedup(),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^baseColorTexture$/, resize: [piece.tex, piece.tex], quality: 88 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await fs.mkdir(OUT, { recursive: true });
  const dest = path.join(OUT, `${id}.glb`);
  await io.write(dest, dressed.doc);
  const st = await fs.stat(dest);
  console.log(`${id}.glb  ${(st.size / 1048576).toFixed(2)} MB  ${tris.length} triangles of ${T.length}, ${used.size} points, light ${mat.getExtras().light}${bulk ? `, off the body ${JSON.stringify(bulk)}` : ''}${plain ? `, ${plain}` : ''}`);
}
