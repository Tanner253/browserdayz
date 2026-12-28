// The army's tent as the years left it (2026-12-28, the camps laid out by their ground): the same model, let down.
//   node scripts/tents-down.mjs    writes tent_down, tent_flat and tent_burnt into assets-src/incoming/made/tents
// (then scripts/packs.mjs, tier-now, lods, lean, as any model comes in). Its cloth is cut finer first, so that it can
// lie in folds, and laid over what stood in it:
//   tent_down   its back frames gone, its doorway still up
//   tent_flat   all of it down over its cots
//   tent_burnt  the cloth gone but for charred rags at its foot and along its hoops, the hoops themselves standing
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const OUT = 'assets-src/incoming/made/tents', io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(OUT, { recursive: true });
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const hash = (i, j, k = 0) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z, k = 0) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(hash(i, j, k), hash(i + 1, j, k), a), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), a), b); };
/** creases: sharp ridges, broad hollows, running down off the ridge pole and across it */
const folds = (x, z, k) => (1 - Math.abs(2 * noise(x * 0.9 + 0.4 * z, z * 1.7, k) - 1)) ** 2 * 0.75 + (1 - Math.abs(2 * noise(x * 2.3, z * 2.1 - 0.6 * x, k + 3) - 1)) ** 2 * 0.35;
/** what the cloth lies on: the cots down one side, the table, and nothing in the gangway (src/world/blueprints/army.ts) */
const over = (x, z) => { let y = 0.05; for (const [cx, cz, w, d, h] of [[-1.55, -2.9, 0.6, 1.1, 0.95], [-1.55, -0.5, 0.6, 1.1, 0.62], [1.55, -2.9, 0.6, 1.1, 0.8], [1.75, 0.3, 0.5, 1, 0.6]]) y = Math.max(y, h * smooth(1, 0, Math.max(0, Math.hypot(Math.max(0, Math.abs(x - cx) - w), Math.max(0, Math.abs(z - cz) - d))) / 0.9)); return y; };
const DOWN = {
  tent_down: ([x, y, z]) => {
    const up = smooth(-1.6, 3, z + 0.5 * noise(x, 2)), h = y / 3.92, lies = over(x * 1.05, z) + 0.2 * folds(x, z, 1) + 0.12 * h, sag = 0.5 * Math.sin(Math.PI * up) * h;
    return [x * mix(1.12, 1, up) + (1 - up) * (0.5 * h + 0.2 * (noise(z * 1.3, y) - 0.5)) - 0.12 * up * h, y < 0.05 ? y : mix(Math.min(y, lies), y * 0.93 - sag, up), z + (1 - up) * 0.7 * h];
  },
  tent_flat: ([x, y, z]) => {
    const h = y / 3.92, lies = over(x, z) * 0.9 + 0.24 * folds(x, z, 5) + 0.1 * h;
    return [x * 1.1 + 0.9 * h + 0.25 * (noise(z * 1.1, y, 7) - 0.5), y < 0.05 ? y : Math.min(y, lies), z * 1.03 - 0.5 * h * (x > 0 ? 1 : -0.4) + 0.2 * (noise(x, y, 9) - 0.5)];
  },
};

/** triangles cut at the middle of every side longer than `long`, both sides of a side alike, until none is */
function finer(P, UV, I, long) {
  for (let go = 0; go < 5; go++) {
    const mids = new Map(), out = [];
    const mid = (a, b) => {
      if (Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) <= long) return -1;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let m = mids.get(key);
      if (m === undefined) { m = P.length / 3; for (let q = 0; q < 3; q++) P.push((P[a * 3 + q] + P[b * 3 + q]) / 2); for (let q = 0; q < 2; q++) UV.push((UV[a * 2 + q] + UV[b * 2 + q]) / 2); mids.set(key, m); }
      return m;
    };
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a), n = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (!n) out.push(a, b, c);
      else if (n === 3) out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else if (n === 1) { if (ab >= 0) out.push(a, ab, c, ab, b, c); else if (bc >= 0) out.push(a, b, bc, a, bc, c); else out.push(a, b, ca, ca, b, c); }
      else if (ab < 0) out.push(a, b, bc, a, bc, ca, ca, bc, c);
      else if (bc < 0) out.push(b, c, ca, b, ca, ab, ab, ca, a);
      else out.push(c, a, ab, c, ab, bc, bc, ab, b);
    }
    if (out.length === I.length) return out;
    I = out;
  }
  return I;
}

/** normals off the faces as they now lie: smoothed over what meets at a point, but not round a sharp edge or through to the cloth's other side */
function normals(P, I) {
  const n = P.length / 3, own = new Float32Array(n * 3), key = (i) => `${Math.round(P[i * 3] * 400)},${Math.round(P[i * 3 + 1] * 400)},${Math.round(P[i * 3 + 2] * 400)}`, at = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [0, 1, 2].map((q) => P[b + q] - P[a + q]), v = [0, 1, 2].map((q) => P[c + q] - P[a + q]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const o of [a, b, c]) for (let q = 0; q < 3; q++) own[o + q] += f[q];
  }
  const len = (v, o) => Math.hypot(v[o], v[o + 1], v[o + 2]) || 1, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = key(i); (at.get(k) ?? at.set(k, []).get(k)).push(i); }
  for (const list of at.values()) for (const i of list) {
    const s = [0, 0, 0], li = len(own, i * 3);
    for (const j of list) { const lj = len(own, j * 3); if ((own[i * 3] * own[j * 3] + own[i * 3 + 1] * own[j * 3 + 1] + own[i * 3 + 2] * own[j * 3 + 2]) / (li * lj) > 0.4) for (let q = 0; q < 3; q++) s[q] += own[j * 3 + q]; }
    const l = Math.hypot(...s) || 1;
    for (let q = 0; q < 3; q++) out[i * 3 + q] = s[q] / l;
  }
  return out;
}

const src = await io.read('public/assets/models/hi/tent_military.glb');
await src.transform(dequantize());
const prim = src.getRoot().listNodes().find((n) => n.getName() === 'tent_military_0').getMesh().listPrimitives()[0], mat = prim.getMaterial(), of = (s) => Array.from(prim.getAttribute(s).getArray()), I0 = Array.from(prim.getIndices().getArray());
const node = src.getRoot().listNodes().find((n) => n.getName() === 'tent_military_0'), M = node.getWorldMatrix();
const P0 = of('POSITION'), UV0 = of('TEXCOORD_0');
for (let i = 0; i < P0.length; i += 3) { const [x, y, z] = [P0[i], P0[i + 1], P0[i + 2]]; for (let q = 0; q < 3; q++) P0[i + q] = M[q] * x + M[4 + q] * y + M[8 + q] * z + M[12 + q]; }

async function write(name, parts) {
  const d = new Document(), buf = d.createBuffer(), scene = d.createScene(), mesh = d.createMesh(name);
  const tex = (t, k) => t && d.createTexture(k).setImage(t.getImage()).setMimeType(t.getMimeType());
  for (const { P: allP, UV: allUV, I: allI, factor, plain } of parts) {
    // (only the points its triangles use)
    const to = new Map(), P = [], UV = [], I = allI.map((i) => { let k = to.get(i); if (k === undefined) { k = to.size; to.set(i, k); P.push(allP[i * 3], allP[i * 3 + 1], allP[i * 3 + 2]); UV.push(allUV[i * 2], allUV[i * 2 + 1]); } return k; });
    const m = d.createMaterial(plain ? 'hoops' : 'cloth').setDoubleSided(!plain).setRoughnessFactor(plain ? 0.85 : 1).setMetallicFactor(plain ? 0.3 : 0).setBaseColorFactor([...factor, 1]);
    if (!plain) { m.setBaseColorTexture(tex(mat.getBaseColorTexture(), 'cloth')); m.setNormalTexture(tex(mat.getNormalTexture(), 'cloth_n')); }
    mesh.addPrimitive(d.createPrimitive().setMaterial(m).setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buf))
      .setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf)).setAttribute('NORMAL', d.createAccessor().setType('VEC3').setArray(normals(P, I)).setBuffer(buf))
      .setAttribute('TEXCOORD_0', d.createAccessor().setType('VEC2').setArray(new Float32Array(UV)).setBuffer(buf)));
  }
  scene.addChild(d.createNode(name).setMesh(mesh));
  await io.write(`${OUT}/${name}.glb`, d);
  console.log(name, parts.map((p) => p.I.length / 3).join(' + '), 'triangles');
}

for (const [name, lay] of Object.entries(DOWN)) {
  const P = [...P0], UV = [...UV0], I = finer(P, UV, [...I0], 0.24), N = normals(P, I);
  for (let i = 0; i < P.length; i += 3) {
    // (its outside kept over its lining, which is a cloth of its own a finger under it)
    const [x, y, z] = [P[i], P[i + 1], P[i + 2]], out = N[i] * Math.sign(x) + N[i + 1] * 0.8 + (Math.abs(z) > 3.8 ? N[i + 2] * Math.sign(z) : 0), q = lay([x, y, z]);
    P[i] = q[0]; P[i + 1] = q[1] + (y - q[1] > 0.2 ? (out > 0 ? 0.035 : -0.03) : 0); P[i + 2] = q[2];
  }
  await write(name, [{ P, UV, I, factor: [0.72, 0.7, 0.62] }]);
}
{
  // (the rags: what is left low down, and strips that hang on the hoops; each hoop the tent's own section)
  const P = [...P0], UV = [...UV0], I = finer(P, UV, [...I0], 0.16), HOOPS = [-4, -2, 0, 2, 4], keep = [];
  for (let t = 0; t < I.length; t += 3) {
    const c = [0, 1, 2].map((q) => (P[I[t] * 3 + q] + P[I[t + 1] * 3 + q] + P[I[t + 2] * 3 + q]) / 3), near = Math.min(...HOOPS.map((h) => Math.abs(h - c[2]))), n = noise(c[2] * 1.9, c[0] * 1.9 + c[1], 4) + 0.35 * noise(c[2] * 6, c[0] * 5 + c[1] * 4, 6);
    if (c[1] < 0.15 + 0.75 * n * (c[0] > 0 ? 1 : 0.55) || (near < 0.12 + 0.2 * (n - 0.6) && n > 0.62)) keep.push(I[t], I[t + 1], I[t + 2]);
  }
  for (let i = 0; i < P.length; i += 3) { const y = P[i + 1]; P[i] += 0.1 * (noise(P[i + 2] * 2, y * 2, 8) - 0.5) * Math.min(1, y); P[i + 1] = Math.max(y < 0.02 ? y : 0.01, y - 0.18 * noise(P[i] * 2, P[i + 2] * 2, 9) * Math.min(1, y)); }
  const hp = [], hu = [], hi = [], tube = (a, b, r) => {
    const d = b.map((v, q) => v - a[q]), l = Math.hypot(...d), w = d.map((v) => v / l), s = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]], ul = Math.hypot(...u), U = u.map((v) => v / ul), V = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]], base = hp.length / 3;
    for (const e of [a, b]) for (let k = 0; k < 7; k++) { const g = (k / 6) * Math.PI * 2; for (let q = 0; q < 3; q++) hp.push(e[q] + (U[q] * Math.cos(g) + V[q] * Math.sin(g)) * r); hu.push(k / 6, 0); }
    for (let k = 0; k < 6; k++) hi.push(base + k, base + k + 1, base + k + 7, base + k + 1, base + k + 8, base + k + 7);
  };
  const section = [[-3.05, 0], [-1.98, 2.52], [0, 3.8], [1.98, 2.52], [3.05, 0]], bent = (z, k) => section.map(([x, y]) => [x + (k === 1 ? 0.35 * y * 0.35 : k === 3 ? -0.09 * y : 0), y * (k === 1 ? 0.86 : 1), z + (k === 1 ? 0.18 * y : 0.03 * y * (k - 2))]);
  const hoops = HOOPS.map((z, k) => bent(z, k));
  for (const h of hoops) for (let k = 0; k < 4; k++) tube(h[k], h[k + 1], 0.028);
  for (let k = 0; k + 1 < hoops.length; k++) for (const j of [1, 2, 3]) if (!(k === 1 && j === 3) && !(k === 0 && j === 1)) tube(hoops[k][j], hoops[k + 1][j], 0.022);
  tube([-1.2, 0.05, 1.6], [1.7, 0.4, 3.1], 0.022);
  await write('tent_burnt', [{ P, UV, I: keep, factor: [0.16, 0.145, 0.13] }, { P: hp, UV: hu, I: hi, factor: [0.2, 0.13, 0.095], plain: true }]);
}
