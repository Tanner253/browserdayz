// The sledgehammer (2026-12-27; the owner: "we need to clean or replace items that dont look liek they fit in our game
// well"; the made one's head was 37 cm across, twice a real one's, on a shaft as thick as a fence post). Two of Poly
// Haven's scans on one sheet of pictures: the head of Sledgehammer 01, whose own shaft is bright yellow plastic, on the
// wooden shaft of Picke Dirty 01, come through its eye as a wooden shaft does.
//   node scripts/ph.mjs sledgehammer_01 picke_dirty_01;  node scripts/sledge.mjs;  node scripts/packs.mjs sledgehammer_wood
import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const DIR = path.join(process.env.ASSETS_SRC ?? path.resolve('assets-src'), 'incoming/polyhaven');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), SIZE = 2048;
// (what is taken of each picture, as shares of it, and where on the sheet it goes, in points)
const FROM = {
  wood: { id: 'picke_dirty_01', of: [0, 0, 0.75, 1], at: [0, 0, 1024, 2048] },
  head: { id: 'sledgehammer_01', of: [0.2, 0.05, 0.8, 0.95], at: [1024, 0, 1024, 1024] },
};
/** the yellow the plastic shaft shows in the eye, made the dark of an old hammer's eye */
const dark = async (img) => {
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) if (data[i] > 90 && data[i + 1] > 70 && data[i + 2] < data[i] * 0.45) { const l = data[i] / 255; data[i] = 58 * l; data[i + 1] = 48 * l; data[i + 2] = 40 * l; }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
};
const sheet = async (kind) => sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#3a3532' } }).composite(await Promise.all(Object.values(FROM).map(async ({ id, of, at }) => ({
  input: await (kind === 'diff' && id === 'sledgehammer_01' ? dark : (x) => x.toBuffer())(sharp(path.join(DIR, id, `textures/${id}_${kind}_2k.jpg`)).extract({ left: Math.round(of[0] * 2048), top: Math.round(of[1] * 2048), width: Math.round(of[2] * 2048), height: Math.round(of[3] * 2048) }).resize(at[2], at[3], { fit: 'fill' })), left: at[0], top: at[1],
})))).png().toBuffer();

const P = [], N = [], UV = [], I = [];
async function add(which, keep, place, turn) {
  const { id, of, at } = FROM[which], doc = await io.read(path.join(DIR, id, `${id}_2k.gltf`)), node = doc.getRoot().listNodes().find((n) => n.getMesh());
  const [p] = node.getMesh().listPrimitives(), pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), idx = p.getIndices().getArray(), to = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    if (!tri.every((i) => keep(pos.getElement(i, [])))) continue;
    for (const i of tri) {
      if (!to.has(i)) {
        to.set(i, P.length / 3);
        P.push(...place(pos.getElement(i, [])));
        const n = turn(nor.getElement(i, [])), l = Math.hypot(...n), w = uv.getElement(i, []);
        N.push(...n.map((v) => v / l));
        UV.push((at[0] + ((w[0] - of[0]) / of[2]) * at[2]) / SIZE, (at[1] + ((w[1] - of[1]) / of[3]) * at[3]) / SIZE);
      }
      I.push(to.get(i));
    }
  }
}
// the head as it came, 21 cm face to face, its foot 80 cm up; the wood pressed to a hammer's shaft, 90 cm, a finger's
// breadth of it out of the eye
const HEAD = 0.8, LONG = 0.905, WOOD = { from: -0.354, to: 0.565 }, sy = LONG / (WOOD.to - WOOD.from), sx = 0.66, sz = 0.92;
await add('head', (v) => v[1] > 0.1685, (v) => [v[0], v[1] - 0.169 + HEAD, v[2]], (n) => n);
const first = P.length / 3;
await add('wood', (v) => v[1] < WOOD.to, (v) => [(v[0] - 0.0) * sx, (v[1] - WOOD.from) * sy, v[2] * sz], (n) => [n[0] / sx, n[1] / sy, n[2] / sz]);
// (where on the sheet the pickaxe's own butt is: end grain)
const END = [0.432, 0.178];
// (the wood's middle under the eye's, by its uppermost hand's breadth; and its cut end closed)
// (what is left of it, whole triangles only, drawn out to its full length)
let mx = 0, mz = 0, k = 0, top = -9, was = -9;
for (let i = first; i < P.length / 3; i++) was = Math.max(was, P[i * 3 + 1]);
for (let i = first; i < P.length / 3; i++) P[i * 3 + 1] *= LONG / was;
for (let i = first; i < P.length / 3; i++) if (P[i * 3 + 1] > HEAD) { mx += P[i * 3]; mz += P[i * 3 + 2]; k++; top = Math.max(top, P[i * 3 + 1]); }
for (let i = first; i < P.length / 3; i++) { P[i * 3] -= mx / k; P[i * 3 + 2] -= mz / k; }
const edge = new Map();
for (let t = 0; t < I.length; t += 3) if (I[t] >= first) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + ((e + 1) % 3)], key = (i) => [0, 1, 2].map((c) => P[i * 3 + c].toFixed(5)).join(); const ka = `${key(a)}|${key(b)}`, kb = `${key(b)}|${key(a)}`; if (edge.has(kb)) edge.delete(kb); else edge.set(ka, [a, b]); }
const open = [...edge.values()].filter(([a, b]) => P[a * 3 + 1] > HEAD && P[b * 3 + 1] > HEAD), mid = P.length / 3;
P.push(0, top, 0); N.push(0, 1, 0); UV.push(...END);
for (const [a, b] of open) { const n = P.length / 3; for (const i of [a, b]) { P.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); N.push(0, 1, 0); UV.push(END[0] + P[i * 3] * 0.9, END[1] + P[i * 3 + 2] * 0.9); } I.push(mid, n + 1, n); }

const doc = new Document(), buffer = doc.createBuffer(), root = doc.getRoot();
const tex = async (name, kind) => doc.createTexture(name).setMimeType('image/png').setImage(await sheet(kind));
const arm = await tex('sledge_arm', 'arm');
const mat = doc.createMaterial('sledge').setBaseColorTexture(await tex('sledge_diff', 'diff')).setNormalTexture(await tex('sledge_nor', 'nor_gl')).setMetallicRoughnessTexture(arm).setOcclusionTexture(arm).setMetallicFactor(1).setRoughnessFactor(1);
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer);
root.setDefaultScene(doc.createScene().addChild(doc.createNode('sledge').setMesh(doc.createMesh('sledge').addPrimitive(doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(I)))
  .setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(UV)))))));
await io.write(path.join(DIR, 'sledgehammer_wood.glb'), doc);
console.log('sledgehammer_wood.glb', I.length / 3, 'triangles, the end closed over', open.length, 'edges');
