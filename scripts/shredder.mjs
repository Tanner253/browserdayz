// The recycler's shredder made ready (2026-12-27, the owner: "our trader outpost and recyclers need to be higher quality
// as well or redone"). It came from Higgsfield as one closed shape, a plate across the throat of its hopper: the plate is
// cut away here, the hopper's own steel carried down as the walls of the cutting box, and its two cutter shafts come as a
// model of their own, which the game lays in the throat and turns (src/game/craft-recyclers.ts). The lamp on its control
// box is given a stuff of its own, `beacon`, so that it can be lit.
//   node scripts/shredder.mjs      incoming/higgsfield/shredder/{body_paint,shaft_raw}.glb -> {machine,shaft}.glb; then packs.mjs scrap_shredder scrap_shredder_shaft, tier-now, lods, lean, lean-ktx
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const DIR = path.join(process.env.ASSETS_SRC ?? path.resolve('assets-src'), 'incoming/higgsfield/shredder'), io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
/** the machine's length on the ground, m, and what one unit of the shape as it came is of that */
const LONG = 2.1;
/** as it came: the plate's height, the hole cut in it (x, z: the hopper's own foot), the box under it (within the block's side plates, which stand in behind its ribs), and how far down that goes */
const PLATE = 0.137, HOLE = { x0: -0.1715, x1: 0.0955, z0: -0.1105, z1: 0.1025 }, BOX = { x0: -0.187, x1: 0.117, z0: -0.137, z1: 0.134 }, FOOT = -0.043;
/** the shafts: their middle, how far each lies from the machine's own middle line, and their size (1 long as they came; `long`, along the axis, to stand between the side plates) */
const SHAFT = { x: -0.035, y: 0.04, mid: -0.0015, z: 0.058, size: 0.48, long: 0.41 };

const doc = await io.read(path.join(DIR, 'body_paint.glb')), root = doc.getRoot(), mesh = root.listMeshes()[0], [prim] = mesh.listPrimitives();
const K = LONG / 0.9306, low = -0.298;
const P = prim.getAttribute('POSITION').getArray(), N = prim.getAttribute('NORMAL').getArray(), U = prim.getAttribute('TEXCOORD_0').getArray(), I = prim.getIndices().getArray();
const at = (i) => ({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], u: [U[i * 2], U[i * 2 + 1]] });
const mix = (a, b, t) => ({ p: a.p.map((v, k) => v + (b.p[k] - v) * t), n: a.n.map((v, k) => v + (b.n[k] - v) * t), u: a.u.map((v, k) => v + (b.u[k] - v) * t) });
/** a flat many-sided piece cut by a line: the part on this side of it, and the part beyond */
const cut = (poly, axis, w, sign) => {
  const inn = [], out = [], d = (v) => (v.p[axis] - w) * sign;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], da = d(a), db = d(b);
    (da >= 0 ? inn : out).push(a);
    if (da >= 0 !== db >= 0) {
      const m = mix(a, b, da / (da - db));
      inn.push(m);
      out.push(m);
    }
  });
  return [inn, out];
};
const cross = (a, b, c) => { const e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]); return [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; };

// the lamp is told by its paint: amber, on the control box's top
const paint = prim.getMaterial().getBaseColorTexture(), { data, info } = await sharp(Buffer.from(paint.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const colour = (u) => { const o = (Math.floor((((u[1] % 1) + 1) % 1) * info.height) * info.width + Math.floor((((u[0] % 1) + 1) % 1) * info.width)) * 3; return [data[o], data[o + 1], data[o + 2]]; };

const body = [], pit = [], lamp = [], lampAt = [0, 0, 0], steel = [[], [], [], []];
const push = (list, poly) => { for (let i = 1; i + 1 < poly.length; i++) list.push(poly[0], poly[i], poly[i + 1]); };
for (let t = 0; t < I.length; t += 3) {
  const v = [at(I[t]), at(I[t + 1]), at(I[t + 2])], c = [0, 1, 2].map((k) => (v[0].p[k] + v[1].p[k] + v[2].p[k]) / 3), g = cross(v[0].p, v[1].p, v[2].p), area = Math.hypot(...g), up = g[1] / (area || 1);
  if (v.every((q) => Math.abs(q.p[1] - PLATE) < 0.008) && up > 0.8 && Math.abs(c[0] + 0.035) < 0.18 && Math.abs(c[2]) < 0.17) {
    // the plate: what lies outside the hole stays, as the ledge a comb sits on; the rest goes
    let rest = v;
    for (const [axis, w, sign] of [[0, HOLE.x0, 1], [0, HOLE.x1, -1], [2, HOLE.z0, 1], [2, HOLE.z1, -1]]) {
      const [inn, out] = cut(rest, axis, w, sign);
      if (out.length > 2) push(body, out);
      rest = inn;
      if (rest.length < 3) break;
    }
    continue;
  }
  const mid = [0, 1].map((k) => (v[0].u[k] + v[1].u[k] + v[2].u[k]) / 3), [r, gr, b] = colour(mid);
  if (c[0] > 0.2 && c[1] > 0.155 && c[1] < 0.24 && c[2] > 0.3 && r > 130 && r > b * 1.6 && r > gr * 1.1) {
    push(lamp, v);
    lampAt.forEach((_, k) => (lampAt[k] += c[k]));
    lamp.count = (lamp.count ?? 0) + 1;
    continue;
  }
  push(body, v);
  // (the hopper's four inner faces, a wall's paint taken from the one above it)
  if (c[1] > PLATE + 0.012 && c[1] < 0.285 && c[0] > -0.26 && c[0] < 0.17 && Math.abs(c[2]) < 0.22 && up > 0.15 && up < 0.85 && area > 1e-5) {
    const nx = g[0] / area, nz = g[2] / area, side = Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 0 : 1) : nz > 0 ? 2 : 3;
    steel[side].push({ v, area });
  }
}

/** a wall's paint: where along it and how high says where in the picture, by the largest piece of the hopper's face above it */
const paintOf = (faces, along) => {
  const big = [...faces].sort((a, b) => b.area - a.area)[0];
  if (!big) throw new Error('no face of the hopper over a wall');
  const [a, b, c] = big.v, x = (q) => q.p[along], y = (q) => q.p[1], s = (x(b) - x(a)) * (y(c) - y(a)) - (x(c) - x(a)) * (y(b) - y(a));
  const cx = (x(a) + x(b) + x(c)) / 3, cy = (y(a) + y(b) + y(c)) / 3;
  const uv = (px, py) => { const k = ((px - x(a)) * (y(c) - y(a)) - (x(c) - x(a)) * (py - y(a))) / s, w = ((x(b) - x(a)) * (py - y(a)) - (px - x(a)) * (y(b) - y(a))) / s; return a.u.map((v, i) => v + k * (b.u[i] - v) + w * (c.u[i] - v)); };
  // (kept within the triangle: its paint laid over the wall about its middle, a third of its size either way)
  const span = Math.min(...[a, b, c].map((q) => Math.abs(x(q) - cx))) || 0.01, tall = Math.min(...[a, b, c].map((q) => Math.abs(y(q) - cy))) || 0.01;
  return { uv: (f, d) => uv(cx + (f - 0.5) * span * 0.9, cy + (0.5 - d) * tall * 0.9), area: big.area, span, tall };
};
const wall = (side, along, w, axis, a, b, n) => {
  const pen = paintOf(steel[side], along), q = (f, d) => ({ p: axis === 0 ? [w, PLATE + (FOOT - PLATE) * d, a + (b - a) * f] : [a + (b - a) * f, PLATE + (FOOT - PLATE) * d, w], n, u: pen.uv(f, d) });
  const quad = [q(0, 0), q(0, 1), q(1, 1), q(1, 0)], g = cross(quad[0].p, quad[1].p, quad[2].p);
  push(pit, g[0] * n[0] + g[2] * n[2] > 0 ? quad : quad.reverse());
  return pen;
};
wall(0, 2, BOX.x0, 0, BOX.z0, BOX.z1, [1, 0, 0]);
wall(1, 2, BOX.x1, 0, BOX.z0, BOX.z1, [-1, 0, 0]);
wall(2, 0, BOX.z0, 2, BOX.x0, BOX.x1, [0, 0, 1]);
const pen = wall(3, 0, BOX.z1, 2, BOX.x0, BOX.x1, [0, 0, -1]);
{
  const q = (x, z) => ({ p: [x, FOOT, z], n: [0, 1, 0], u: pen.uv((x - BOX.x0) / (BOX.x1 - BOX.x0), (z - BOX.z0) / (BOX.z1 - BOX.z0)) });
  push(pit, [q(BOX.x0, BOX.z0), q(BOX.x0, BOX.z1), q(BOX.x1, BOX.z1), q(BOX.x1, BOX.z0)]);
}

// Written at its real size, its chute and control box to +x (the way the layer faces it: src/sim/camp.ts FACE_TURN), its foot at nought.
const turned = ([x, y, z]) => [z, y, -x], place = ([x, y, z]) => turned([x * K, (y - low) * K, z * K]);
const buffer = root.listBuffers()[0], acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
const primOf = (list, mat) => {
  const idx = new Map(), v = [], ix = [];
  for (const q of list) {
    const key = [...q.p, ...q.n, ...q.u].map((x) => x.toFixed(5)).join();
    if (!idx.has(key)) (idx.set(key, v.length), v.push(q));
    ix.push(idx.get(key));
  }
  const unit = (n) => { const l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
  return doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(ix)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(v.flatMap((q) => place(q.p)))))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array(v.flatMap((q) => unit(turned(q.n))))))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(v.flatMap((q) => q.u))));
};
const steelOf = prim.getMaterial().setName('shredder');
// (no light finds its way down there, and nothing in the game works that out: the box is painted the darker)
const dark = steelOf.clone().setName('pit').setBaseColorFactor([0.3, 0.29, 0.28, 1]), glow = steelOf.clone().setName('beacon');
mesh.removePrimitive(prim);
mesh.addPrimitive(primOf(body, steelOf)).addPrimitive(primOf(pit, dark)).addPrimitive(primOf(lamp, glow));
await io.write(path.join(DIR, 'machine.glb'), doc);

// The shaft: its axis along z as it came. Its ends drawn in, to stay within the bearing covers.
const sd = await io.read(path.join(DIR, 'shaft_raw.glb')), sp = sd.getRoot().listMeshes()[0].listPrimitives()[0], sa = sp.getAttribute('POSITION'), S = sa.getArray().slice(), sk = SHAFT.size * K, sl = SHAFT.long * K;
for (let i = 0; i < S.length; i += 3) {
  const z = S[i + 2], far = Math.abs(z) - 0.4;
  if (far > 0) S[i + 2] = Math.sign(z) * (0.4 + far * 0.3);
  for (let k = 0; k < 3; k++) S[i + k] *= k === 2 ? sl : sk;
}
sa.setArray(S);
await io.write(path.join(DIR, 'shaft.glb'), sd);

const say = (v) => v.map((x) => +x.toFixed(4)).join(', ');
console.log(body.length / 3, 'triangles of body,', pit.length / 3, 'of the box under it,', lamp.length / 3, 'of the lamp at', say(place(lampAt.map((v) => v / lamp.count))));
console.log('shafts: at', say(place([SHAFT.x, SHAFT.y, SHAFT.mid + SHAFT.z])), 'and', say(place([SHAFT.x, SHAFT.y, SHAFT.mid - SHAFT.z])), '; radius', (0.155 * sk).toFixed(4), '; a disc to the next', (0.0914 * sl).toFixed(4));
console.log('hopper rim', say(place([0, 0.298, 0])), '; throat', say(place([HOLE.x0, PLATE, HOLE.z0])), 'to', say(place([HOLE.x1, PLATE, HOLE.z1])));
for (const [i, s] of steel.entries()) console.log('wall', i, 'faces over it', s.length, 'largest', Math.max(...s.map((f) => f.area)).toFixed(4));
