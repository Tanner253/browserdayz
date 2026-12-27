// ONE LOOK OVER THE WHOLE GAME, measured (2026-12-27; the owner: "we want everything ti look hyper realistic and
// consistent across the entire game"). Every ground and wall picture and every model is held against what real things
// measure, and what is furthest out comes first:   node scripts/look-audit.mjs [--all] [name ...]
//   light   the mean share of light it gives back (its albedo, linear). Nothing outdoors is under 0.03 (coal, wet bark)
//           or over 0.62 (whitewash, dry paint) but snow; soil 0.08-0.22, leaves 0.05-0.14, brick 0.12-0.3, concrete 0.2-0.45
//   colour  its strength, 0 grey to 1 pure: real weathered things are under 0.6, and most under 0.4
//   shine   its mean roughness: nothing weathered is under 0.35 but glass, wet things and polished steel
//   grain   points of its picture to a metre of it, as it is drawn close to: a thing in the hand 1500, loot 700, furniture
//           and doors 350, cars and rocks 200, walls and ground 340 (a 1024 picture over 3 m)
// Written to progress/up/look-audit.json; the page of worst ones to progress/up/look-audit.jpg.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const ALL = process.argv.includes('--all'), only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const m = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8'));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** a picture's mean light, its strength of colour and its unevenness; what is cut out of it left aside */
async function picture(buf, tint = [1, 1, 1]) {
  const { data, info } = await sharp(buf).resize(96, 96, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0, L = 0, L2 = 0, r = 0, g = 0, b = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i + 3] < 128) continue;
    const R = lin[data[i]] * tint[0], G = lin[data[i + 1]] * tint[1], B = lin[data[i + 2]] * tint[2], l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    n++; L += l; L2 += l * l; r += R; g += G; b += B;
  }
  n ||= 1;
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  return { light: L / n, colour: hi ? 1 - lo / hi : 0, uneven: Math.sqrt(Math.max(0, L2 / n - (L / n) ** 2)) / (L / n || 1) };
}
const shineOf = async (buf, k = 1) => { const { data, info } = await sharp(buf).resize(48, 48, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let s = 0; for (let i = 1; i < data.length; i += info.channels) s += data[i]; return (k * s) / (data.length / info.channels) / 255; };
const out = [];
const faults = (e) => {
  const f = [], snow = /snow|ice/.test(e.name), leaf = e.kind === 'plant';
  if (e.light < (leaf ? 0.02 : 0.03)) f.push([`dark ${e.light.toFixed(3)}`, Math.log2(0.03 / Math.max(e.light, 0.001))]);
  if (e.light > (snow ? 0.92 : 0.62)) f.push([`bright ${e.light.toFixed(2)}`, 3 * Math.log2(e.light / 0.62)]);
  if (e.colour > (leaf ? 0.92 : 0.8)) f.push([`strong colour ${e.colour.toFixed(2)}`, (e.colour - 0.75) * 5]);
  if (e.shine !== undefined && e.shine < 0.32) f.push([`shiny ${e.shine.toFixed(2)}`, (0.4 - e.shine) * 5]);
  if (e.uneven < 0.06) f.push([`flat (${e.uneven.toFixed(3)})`, 1]);
  if (e.flatShare > 0.25) f.push([`${Math.round(e.flatShare * 100)}% bare colour, no picture`, 1 + e.flatShare]);
  if (e.grain && e.grain < e.want * 0.6) f.push([`soft: ${Math.round(e.grain)} points a metre of ${e.want}`, Math.log2(e.want / e.grain)]);
  return f;
};
const textures = Object.entries(m.textures).filter(([n]) => !only.length || only.includes(n));
for (const [name, t] of textures) {
  const file = (f) => fs.readFileSync(path.join('public', f));
  out.push({ kind: 'picture', name, file: t.diff, ...(await picture(file(t.diff))), shine: t.arm ? await shineOf(file(t.arm)) : undefined });
}
const wants = (tags = [], size) => (tags.includes('weapon') || tags.includes('gun') ? 1500 : tags.includes('loot') || size < 0.5 ? 700 : size < 2.5 ? 350 : 200);
for (const [name, e] of Object.entries(m.models).filter(([n]) => !only.length || only.includes(n))) {
  let doc;
  try { doc = await io.read(path.join('public', e.url)); } catch (err) { console.log(`${name}: ${err.message.slice(0, 80)}`); continue; }
  const size = Math.max(...e.max.map((v, i) => v - e.min[i])), prims = [];
  for (const node of doc.getRoot().listNodes()) { const mesh = node.getMesh(); if (mesh) for (const p of mesh.listPrimitives()) prims.push([p, node.getWorldMatrix()]); }
  let area = 0, bare = 0, light = 0, colour = 0, uneven = 0, shine = 0, dots = 0, grained = 0, pics = 0, leafy = false;
  const seen = new Map();
  for (const [p, w] of prims) {
    const a = p.getAttribute('POSITION'), u = p.getAttribute('TEXCOORD_0'), ix = p.getIndices(), mat = p.getMaterial(), t = mat?.getBaseColorTexture(), fac = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
    const P = [[], [], []], U = [[0, 0], [0, 0], [0, 0]], n = ix ? ix.getCount() : a.getCount(), step = Math.max(3, Math.floor(n / 3 / 3000) * 3);
    let A = 0, UA = 0;
    for (let i = 0; i + 2 < n; i += step) {
      for (let k = 0; k < 3; k++) { const j = ix ? ix.getScalar(i + k) : i + k, v = a.getElement(j, []); P[k] = [w[0] * v[0] + w[4] * v[1] + w[8] * v[2], w[1] * v[0] + w[5] * v[1] + w[9] * v[2], w[2] * v[0] + w[6] * v[1] + w[10] * v[2]]; if (u) U[k] = u.getElement(j, []); }
      const e1 = P[1].map((v, k) => v - P[0][k]), e2 = P[2].map((v, k) => v - P[0][k]);
      A += Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2;
      UA += Math.abs((U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1])) / 2;
    }
    A *= step / 3; UA *= step / 3;
    if (!A) continue;
    leafy ||= mat?.getAlphaMode() !== 'OPAQUE' && e.tags?.some((x) => /tree|plant|foliage|bush/.test(x));
    area += A;
    const img = t?.getImage();
    let q;
    if (img && t.getMimeType() !== 'image/ktx2') {
      const key = t.getName() + img.length + fac.join();
      q = seen.get(key);
      if (!q) { const meta = await sharp(Buffer.from(img)).metadata(); seen.set(key, (q = { ...(await picture(Buffer.from(img), fac)), px: Math.sqrt(meta.width * meta.height) })); }
      dots += q.px * Math.sqrt(UA / A) * A; grained += A; pics = Math.max(pics, q.px);
    } else {
      const l = 0.2126 * fac[0] + 0.7152 * fac[1] + 0.0722 * fac[2], hi = Math.max(fac[0], fac[1], fac[2]);
      q = { light: l, colour: hi ? 1 - Math.min(fac[0], fac[1], fac[2]) / hi : 0, uneven: 0 };
      if (!img) bare += A;
    }
    light += q.light * A; colour += q.colour * A; uneven += q.uneven * A;
    const mr = mat?.getMetallicRoughnessTexture()?.getImage(), rf = mat?.getRoughnessFactor() ?? 1;
    shine += A * (mr ? await shineOf(Buffer.from(mr), rf).catch(() => rf) : rf);
  }
  if (!area) continue;
  out.push({ kind: leafy ? 'plant' : 'model', name, file: e.url, tags: e.tags, size: +size.toFixed(2), light: light / area, colour: colour / area, uneven: uneven / area, shine: shine / area, flatShare: bare / area, grain: grained ? dots / grained : 0, want: wants(e.tags, size), px: pics });
}
for (const e of out) { e.faults = faults(e); e.score = e.faults.reduce((s, [, k]) => s + Math.max(0.2, k), 0); }
out.sort((a, b) => b.score - a.score);
fs.mkdirSync('progress/up', { recursive: true });
fs.writeFileSync('progress/up/look-audit.json', JSON.stringify(out, null, 1));
const bad = out.filter((e) => e.score > 0);
console.log(`${out.length} looked at, ${bad.length} out of line`);
for (const e of ALL ? bad : bad.slice(0, 70)) console.log(`${e.score.toFixed(1).padStart(5)}  ${e.kind.padEnd(7)} ${e.name.padEnd(34)} ${e.faults.map(([t]) => t).join('; ')}`);
