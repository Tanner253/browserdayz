// The village street lamp (2026-12-27; the owner: "we want everything ti look hyper realistic and consistent across the
// entire game"; the posts were a London lamp): a wooden power pole with a cross-arm of insulators for the wires
// (src/world/wires.ts) and a tin factory lamp on an arm over the road. All of it Poly Haven's scans: Modular Electricity
// Poles and Hanging Industrial Lamp, put together here and laid on one sheet of pictures, so it is drawn at one go.
//   node scripts/lamp-pole.mjs          then   node scripts/packs.mjs lamp_pole
// It stands on y 0 about its own post; -z is over the road, the wires run along x.

import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const DIR = path.join(process.env.ASSETS_SRC ?? path.resolve('assets-src'), 'incoming/poles');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const poles = await io.read(path.join(DIR, 'modular_electricity_poles/modular_electricity_poles_2k.gltf'));
const lamp = await io.read(path.join(DIR, 'hanging_industrial_lamp/hanging_industrial_lamp_1k.gltf'));

// the sheet: the wood down the left half, the ironwork and the lamp one over the other on the right
const SIZE = 2048, CELL = { wood: [0, 0, 1024, 2048], iron: [1024, 0, 1024, 1024], lamp: [1024, 1024, 1024, 1024] };
const FROM = {
  wood: 'modular_electricity_poles/textures/modular_electricity_poles_#_2k.jpg',
  iron: 'modular_electricity_poles/textures/modular_electricity_poles_pieces_#_2k.jpg',
  lamp: 'hanging_industrial_lamp/textures/hanging_industrial_lamp_#_1k.jpg',
};
const sheet = async (kind) => {
  const put = [];
  for (const [k, [left, top, width, height]] of Object.entries(CELL)) put.push({ input: await sharp(path.join(DIR, FROM[k].replace('#', kind))).resize(width, height, { fit: 'fill' }).toBuffer(), left, top });
  return sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#808080' } }).composite(put).png().toBuffer();
};

const P = [], N = [], UV = [], I = [];
/** a part of a set, by its node's name: `at` its place in metres, `s` its size, `keep` which of its loose pieces */
function add(doc, name, cell, at, s, keep) {
  const [cx, cy, cw, ch] = CELL[cell].map((v) => v / SIZE), node = doc.getRoot().listNodes().find((n) => n.getName() === name);
  for (const prim of node.getMesh().listPrimitives()) {
    const p = prim.getAttribute('POSITION'), n = prim.getAttribute('NORMAL'), u = prim.getAttribute('TEXCOORD_0'), idx = [...prim.getIndices().getArray()], count = p.getCount();
    // which loose piece each point is of
    const root = Int32Array.from({ length: count }, (_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    const same = new Map();
    for (let i = 0; i < count; i++) { const k = p.getElement(i, []).map((v) => v.toFixed(4)).join(); if (same.has(k)) root[find(i)] = find(same.get(k)); else same.set(k, i); }
    for (let t = 0; t < idx.length; t += 3) { root[find(idx[t])] = find(idx[t + 1]); root[find(idx[t + 2])] = find(idx[t + 1]); }
    const high = new Map();
    for (let i = 0; i < count; i++) { const r = find(i), y = p.getElement(i, [])[1]; high.set(r, Math.max(high.get(r) ?? -9, y)); }
    const base = P.length / 3;
    for (let i = 0; i < count; i++) {
      const v = p.getElement(i, []), q = n.getElement(i, []), w = u.getElement(i, []);
      // (the sets lie along x: a quarter turn, so the arm's long end is over the road)
      P.push(-(v[2] * s + at[2]), v[1] * s + at[1], v[0] * s + at[0]);
      N.push(-q[2], q[1], q[0]);
      UV.push(cx + w[0] * cw, cy + w[1] * ch);
    }
    for (let t = 0; t < idx.length; t += 3) if (!keep || keep(high.get(find(idx[t])))) I.push(base + idx[t], base + idx[t + 1], base + idx[t + 2]);
  }
}
const S = 1.2;
add(poles, 'pole_large', 'wood', [0, 0, 0], S);
add(poles, 'cap', 'iron', [0, 6.93 * S, 0], S);
add(poles, 'connection_large_02', 'iron', [0, 7.95, 0], S);
add(poles, 'support_large_offset_02', 'iron', [0, 5.75, 0], S);
for (const y of [2.1, 3.4, 4.9]) add(poles, 'ring_small', 'iron', [0, y, 0], S);
// (the lamp without its chain and its cord: whatever of it reaches over the box they come out of)
add(lamp, 'hanging_industrial_lamp', 'lamp', [-0.88, 5.72 + 0.6 * 0.85, 0.1], 0.85, (top) => top < -0.5);

const doc = new Document(), buffer = doc.createBuffer(), root = doc.getRoot();
const tex = async (name, kind) => doc.createTexture(name).setMimeType('image/png').setImage(await sheet(kind));
const arm = await tex('lamp_pole_arm', 'arm');
const mat = doc.createMaterial('lamp_pole').setBaseColorTexture(await tex('lamp_pole_diff', 'diff')).setNormalTexture(await tex('lamp_pole_nor', 'nor_gl')).setMetallicRoughnessTexture(arm).setOcclusionTexture(arm).setMetallicFactor(1).setRoughnessFactor(1);
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer);
const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(I)))
  .setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(UV)));
root.setDefaultScene(doc.createScene().addChild(doc.createNode('lamp_pole').setMesh(doc.createMesh('lamp_pole').addPrimitive(prim))));
await io.write(path.join(DIR, 'lamp_pole.glb'), doc);
const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
for (const i of I) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
console.log('lamp_pole.glb', I.length / 3, 'triangles', lo.map((v) => v.toFixed(2)).join(' '), 'to', hi.map((v) => v.toFixed(2)).join(' '));
