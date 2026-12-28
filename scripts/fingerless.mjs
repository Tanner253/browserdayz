// The fingerless gloves (2026-12-28): the tactical pair with the fingertips cut off, which is what the item's own words say
// they are. Until now the item was that pair whole, in another colour: "fingerless" gloves with ten fingers.
//   node scripts/fingerless.mjs     then     node scripts/lods.mjs fingerless_gloves     and     node scripts/lean.mjs fingerless_gloves
// The pair lies as scripts/gloves.mjs laid it: fingers toward -z, y up, metres. Each finger is cut square across its own
// line, past its second joint, the triangles the cut goes through cut with it; and the cloth is given its thickness there:
// turned in at the lip and back down the finger, as a hem is.
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, getBounds, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

/** each finger from above, x and z: where it leaves the hand, its tip, and how far along that it is cut */
const FINGERS = {
  over: [
    [[-0.1, -0.03], [-0.112, -0.079], 0.5], [[-0.08, -0.035], [-0.093, -0.11], 0.45], [[-0.058, -0.04], [-0.067, -0.124], 0.42],
    [[-0.028, -0.04], [-0.038, -0.12], 0.42], [[0.003, 0.005], [0.001, -0.061], 0.55],
  ],
  under: [
    [[0.018, -0.03], [0.013, -0.085], 0.5], [[0.036, -0.035], [0.043, -0.108], 0.45], [[0.059, -0.035], [0.071, -0.112], 0.42],
    [[0.084, -0.03], [0.097, -0.1], 0.42], [[0.104, 0.022], [0.115, -0.029], 0.55],
  ],
};
/** the hem: how thick the cloth is, and how far it goes back inside, metres */
const HEM = { thick: 0.0016, deep: 0.011 };

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

async function cut(from, to) {
  const doc = await io.read(from);
  await doc.transform(dequantize());
  const node = doc.getRoot().listNodes().find((n) => n.getMesh()), prim = node.getMesh().listPrimitives()[0];
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices().getArray();
  // (in metres where they lie: the file keeps them small, and the node says how big)
  const W = node.getWorldMatrix(), whole = (q, w) => [0, 1, 2].map((k) => W[k] * q[0] + W[k + 4] * q[1] + W[k + 8] * q[2] + W[k + 12] * w);
  const unit = (q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); };
  const v = Array.from({ length: P.getCount() }, (_, i) => ({ p: whole(P.getElement(i, []), 1), n: unit(whole(N.getElement(i, []), 0)), uv: U.getElement(i, []) }));
  // which glove each corner is of: the bits that hang together by their points
  const g = v.map((_, i) => i), same = new Map();
  const root = (i) => { while (g[i] !== i) i = g[i] = g[g[i]]; return i; };
  v.forEach((q, i) => {
    const key = q.p.map((c) => Math.round(c * 2e4)).join();
    if (same.has(key)) g[root(i)] = root(same.get(key));
    else same.set(key, i);
  });
  for (let i = 0; i < I.length; i += 3) for (const j of [1, 2]) g[root(I[i + j])] = root(I[i]);
  const low = new Map();
  v.forEach((q, i) => low.set(root(i), Math.min(low.get(root(i)) ?? 9, q.p[0])));
  const planes = (list) => list.map(([a, b, at]) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return { a, d, l, at: l * at, ring: [] };
  });
  const cuts = { over: planes(FINGERS.over), under: planes(FINGERS.under) };
  const past = (c, p) => (p[0] - c.a[0]) * c.d[0] + (p[2] - c.a[1]) * c.d[1] - c.at;
  const away = (c, p) => {
    const t = Math.max(0, Math.min(c.l, (p[0] - c.a[0]) * c.d[0] + (p[2] - c.a[1]) * c.d[1]));
    return Math.hypot(p[0] - c.a[0] - c.d[0] * t, p[2] - c.a[1] - c.d[1] * t);
  };
  const mix = (a, b, t) => ({ p: a.p.map((x, k) => x + (b.p[k] - x) * t), n: a.n.map((x, k) => x + (b.n[k] - x) * t), uv: a.uv.map((x, k) => x + (b.uv[k] - x) * t) });
  const out = [];
  for (let i = 0; i < I.length; i += 3) {
    const t = [v[I[i]], v[I[i + 1]], v[I[i + 2]]];
    // (the strap of each cuff is a bit by itself, and nowhere near a finger)
    const mine = low.get(root(I[i])) < -0.05 ? cuts.over : cuts.under;
    const mid = [0, 1, 2].map((k) => (t[0].p[k] + t[1].p[k] + t[2].p[k]) / 3);
    const c = mine.reduce((a, b) => (away(b, mid) < away(a, mid) ? b : a)), s = t.map((q) => past(c, q.p));
    if (s.every((x) => x <= 0)) { out.push(...t); continue; }
    if (s.every((x) => x > 0)) continue;
    const kept = [], lip = [];
    for (let j = 0; j < 3; j++) {
      const a = t[j], b = t[(j + 1) % 3], sa = s[j], sb = s[(j + 1) % 3];
      if (sa <= 0) kept.push(a);
      if (sa <= 0 !== sb <= 0) { const m = mix(a, b, sa / (sa - sb)); kept.push(m); lip.push([m, sa <= 0]); }
    }
    for (let j = 1; j + 1 < kept.length; j++) out.push(kept[0], kept[j], kept[j + 1]);
    // (the edge the cut left, the way round its triangle goes: from where the outline goes out to where it comes back)
    if (lip.length === 2) c.ring.push(lip[0][1] ? [lip[0][0], lip[1][0]] : [lip[1][0], lip[0][0]]);
  }
  for (const c of [...cuts.over, ...cuts.under]) {
    if (!c.ring.length) throw new Error('a finger the cut went past');
    const all = c.ring.flat(), mid = [0, 1, 2].map((k) => (Math.min(...all.map((q) => q.p[k])) + Math.max(...all.map((q) => q.p[k]))) / 2);
    const back = [-c.d[0], 0, -c.d[1]];
    const turn = (q) => {
      const r = q.p.map((x, k) => mid[k] - x), l = Math.hypot(...r) || 1, inn = r.map((x) => x / l), face = [c.d[0], 0, c.d[1]];
      const lipIn = q.p.map((x, k) => x + inn[k] * HEM.thick);
      return { edge: { ...q, n: face }, lip: { ...q, p: lipIn, n: face }, top: { ...q, p: lipIn, n: inn }, deep: { ...q, p: lipIn.map((x, k) => x + back[k] * HEM.deep + inn[k] * 0.0006), n: inn } };
    };
    for (const [a, b] of c.ring) {
      const A = turn(a), B = turn(b);
      out.push(B.edge, A.edge, A.lip, B.edge, A.lip, B.lip, B.top, A.top, A.deep, B.top, A.deep, B.deep);
    }
  }
  const buffer = doc.getRoot().listBuffers()[0], arr = (k, type) => doc.createAccessor().setType(type).setArray(new Float32Array(out.flatMap((q) => q[k]))).setBuffer(buffer);
  prim.setAttribute('POSITION', arr('p', 'VEC3')).setAttribute('NORMAL', arr('n', 'VEC3')).setAttribute('TEXCOORD_0', arr('uv', 'VEC2')).setAttribute('TANGENT', null);
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(out.length).map((_, i) => i)).setBuffer(buffer));
  prim.getMaterial().setName('Material_fingerless').setDoubleSided(true);
  node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).setName('fingerless_gloves').getMesh().setName('fingerless_gloves');
  const b = getBounds(doc.getRoot().listScenes()[0]);
  await doc.transform(prune(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(to, doc);
  return { tris: out.length / 3, b, bytes: fs.statSync(to).size, rings: [...cuts.over, ...cuts.under].map((c) => c.ring.length) };
}

const list = 'public/assets/manifest.json', M = (hi) => `assets/models/${hi ? 'hi/' : ''}fingerless_gloves.glb`;
const base = await cut('public/assets/models/tactical_gloves.glb', `public/${M(false)}`), hi = await cut('public/assets/models/hi/tactical_gloves.glb', `public/${M(true)}`);
const manifest = JSON.parse(fs.readFileSync(list, 'utf8')), four = (q) => q.map((c) => +c.toFixed(4)), was = manifest.models.tactical_gloves;
manifest.models.fingerless_gloves = { url: M(false), tags: was.tags, bytes: base.bytes, srcTris: base.tris, tris: base.tris, min: four(base.b.min), max: four(base.b.max), lods: [], hi: M(true), hiBytes: hi.bytes, hiCard: was.hiCard };
fs.writeFileSync(list, JSON.stringify(manifest, null, 1));
console.log('triangles', base.tris, hi.tris, 'bytes', base.bytes, hi.bytes, 'edges cut on each finger', base.rings.join(' '), 'size', four(base.b.min), four(base.b.max));
