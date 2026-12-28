// THE BEDS, fitted (2026-12-27, the owner: "why dont we have custom bed models? ugly furniture"). They were made for ZONA
// in Higgsfield, a picture first and then Tripo H3.1 image to 3D, and come in a box about a metre long, lying any way round.
// Here each is laid head to -z, made its real size, and let up or down so that what is kept on a bed (0.593 over the
// floor since the beds had a slab for a mattress) lies on the cloth and neither in it nor over it. The two ward ones are
// bedding alone: they lie on the springs of the iron bed we have (Poly Haven's `old_bed_frame`).
//
//   ASSETS_SRC=<...>/assets-src node scripts/beds-fit.mjs [--measure]     (--measure: the heights for src/world/beds.ts) then packs.mjs, tier-now.mjs, lods.mjs, lean.mjs, lean-ktx.mjs
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, simplify, transformMesh, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const DIR = path.join(process.env.ASSETS_SRC ?? 'assets-src', 'incoming/higgsfield/beds'), measure = process.argv.includes('--measure');
/** wool: what is painted darker than the first of these is lifted to the cloth's own colour, and all of it under the second (0..255). x: half its width; z: head and foot; lie: the height its cloth is brought to where things lie; foot: its lowest point */
const BEDS = {
  ward_a: { tris: 5600, x: 0.425, z: [-0.93, 0.94], foot: 0.485, lie: 0.59, wool: [66, 34] },
  ward_b: { tris: 5600, x: 0.425, z: [-0.93, 0.94], foot: 0.485, lie: 0.59, wool: [40, 20] },
  wood: { tris: 6500, x: 0.46, z: [-1.0, 1.0], foot: 0, lie: 0.59 },
  cot: { tris: 6500, x: 0.43, z: [-0.99, 0.99], foot: 0, lie: 0.585, wool: [60, 28] },
};
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [name, want] of Object.entries(BEDS)) {
  const doc = await io.read(path.join(DIR, `${name}.glb`));
  await doc.transform(dequantize());
  const node = doc.getRoot().listNodes().find((n) => n.getMesh()), mesh = node.getMesh(), prim = mesh.listPrimitives()[0];
  transformMesh(mesh, node.getWorldMatrix());
  node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  prim.setAttribute('TANGENT', null);
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), n = P.getCount(), p = Array.from({ length: n }, (_, i) => P.getElement(i, [])), nn = Array.from({ length: n }, (_, i) => N.getElement(i, []));
  const box = () => [0, 1, 2].map((k) => [Math.min(...p.map((v) => v[k])), Math.max(...p.map((v) => v[k]))]);
  let b = box();
  // (its length along z)
  if (b[0][1] - b[0][0] > b[2][1] - b[2][0]) for (const a of [p, nn]) for (const v of a) [v[0], v[2]] = [-v[2], v[0]];
  b = box();
  // (its head, the higher end, to -z)
  const L = b[2][1] - b[2][0], end = (s) => Math.max(...p.filter((v) => (s < 0 ? v[2] < b[2][0] + L * 0.2 : v[2] > b[2][1] - L * 0.2)).map((v) => v[1]));
  if (end(1) > end(-1)) for (const a of [p, nn]) for (const v of a) { v[0] = -v[0]; v[2] = -v[2]; }
  b = box();
  const kx = (2 * want.x) / (b[0][1] - b[0][0]), kz = (want.z[1] - want.z[0]) / (b[2][1] - b[2][0]);
  // the top of the cloth on a grid, read off its triangles from above
  const I = prim.getIndices().getArray(), X = 24, Z = 40, top = () => {
    const h = new Float32Array(X * Z).fill(-1);
    for (let t = 0; t < I.length; t += 3) {
      const [a, q, c] = [p[I[t]], p[I[t + 1]], p[I[t + 2]]], u = (v) => [((v[0] / want.x + 1) / 2) * X, ((v[2] - want.z[0]) / (want.z[1] - want.z[0])) * Z], [A, B, C] = [u(a), u(q), u(c)];
      const d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      if (Math.abs(d) < 1e-9) continue;
      for (let j = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))); j <= Math.min(Z - 1, Math.max(A[1], B[1], C[1])); j++) for (let i = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))); i <= Math.min(X - 1, Math.max(A[0], B[0], C[0])); i++) {
        const x = i + 0.5, y = j + 0.5, s = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / d, r = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / d;
        if (s >= 0 && r >= 0 && s + r <= 1) h[j * X + i] = Math.max(h[j * X + i], a[1] + s * (q[1] - a[1]) + r * (c[1] - a[1]));
      }
    }
    return h;
  };
  const mx = (b[0][0] + b[0][1]) / 2, y0 = b[1][0], k = (kx + kz) / 2;
  for (const v of p) { v[0] = (v[0] - mx) * kx; v[1] = (v[1] - y0) * k; v[2] = (v[2] - b[2][0]) * kz + want.z[0]; }
  let h = top();
  // (where things lie: its middle, clear of the pillow and the edges)
  const lying = [];
  for (let j = Math.round(Z * 0.3); j < Z * 0.72; j++) for (let i = 6; i < X - 6; i++) if (h[j * X + i] > 0) lying.push(h[j * X + i]);
  const flat = lying.sort((a, c) => a - c)[Math.floor(lying.length / 2)], ky = (want.lie - want.foot) / flat;
  console.log(`${name}: scale ${kx.toFixed(3)} ${kz.toFixed(3)}, cloth at ${flat.toFixed(3)} of ${((b[1][1] - y0) * k).toFixed(3)} before, tall x${(ky * k).toFixed(3)}`);
  for (const v of p) v[1] = v[1] * ky + want.foot;
  // (the foot of what would be crushed or drawn out by that is left as it is told: a bed's legs may be, by a tenth)
  for (let i = 0; i < n; i++) {
    const q = [nn[i][0] / kx, nn[i][1] / (ky * k), nn[i][2] / kz], l = Math.hypot(...q) || 1;
    P.setElement(i, p[i]);
    N.setElement(i, q.map((c) => c / l));
  }
  h = top();
  // (for src/world/beds.ts: centimetres over the height things are kept at, 5 across from its left and 14 along from its head)
  if (measure) console.log(`  ${name}: [${Array.from({ length: 14 }, (_, r) => Array.from({ length: 5 }, (_, c) => {
    const z = want.z[0] + 0.07 + r * ((want.z[1] - want.z[0] - 0.14) / 13), x = -0.24 + c * 0.12;
    const i = Math.min(X - 1, Math.max(0, Math.floor(((x / want.x + 1) / 2) * X))), j = Math.min(Z - 1, Math.max(0, Math.floor(((z - want.z[0]) / (want.z[1] - want.z[0])) * Z)));
    return h[j * X + i] < 0 ? 0 : Math.max(-9, Math.min(15, Math.round((h[j * X + i] - 0.59) * 100)));
  }).join(', ')).join(", ")}],`);
  // thinned, and then every corner lit as the face it is on lies: thinning left a few under the folds lit from behind, black
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: want.tris / (I.length / 3), error: 0.02 }));
  {
    const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), I = [...prim.getIndices().getArray()], pos = [...P.getArray()], nor = [...N.getArray()], uv = [...U.getArray()];
    let turned = 0;
    for (let t = 0; t < I.length; t += 3) {
      const at = (k) => pos.slice(I[t + k] * 3, I[t + k] * 3 + 3), [a, q, c] = [at(0), at(1), at(2)], e = q.map((v, k) => v - a[k]), g = c.map((v, k) => v - a[k]);
      const f = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...f);
      if (l < 1e-10) continue;
      for (let k = 0; k < 3; k++) {
        const i = I[t + k], m = nor.slice(i * 3, i * 3 + 3), d = (m[0] * f[0] + m[1] * f[1] + m[2] * f[2]) / l;
        if (d > 0.25) continue;
        const w = m.map((v, j) => v + (f[j] / l) * (0.7 - d)), wl = Math.hypot(...w);
        pos.push(...pos.slice(i * 3, i * 3 + 3)); nor.push(...w.map((v) => v / wl)); uv.push(...uv.slice(i * 2, i * 2 + 2));
        I[t + k] = pos.length / 3 - 1;
        turned++;
      }
    }
    P.setArray(new Float32Array(pos)); N.setArray(new Float32Array(nor)); U.setArray(new Float32Array(uv));
    prim.getIndices().setArray(new Uint32Array(I));
    console.log(`  ${I.length / 3} triangles, ${turned} corners lit the right way round`);
  }
  // (The hollows under a fold were painted black, as no light had reached them in the picture it was made from: seen from
  // the side they were holes burnt in the blanket. They are given the cloth's colour, and the game's light shades them.)
  if (want.wool) {
    const tex = prim.getMaterial().getBaseColorTexture(), { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const bins = new Uint32Array(256), max = (o) => Math.max(data[o], data[o + 1], data[o + 2]);
    for (let o = 0; o < data.length; o += 3) bins[max(o)]++;
    let lo = want.wool[0], sum = 0, count = 0;
    const cloth = [0, 0, 0], dark = bins.slice(0, lo).reduce((a, c) => a + c, 0), all = data.length / 3 - dark;
    let hi = lo;
    while (sum < all * 0.4) sum += bins[hi++];
    for (let o = 0; o < data.length; o += 3 * 7) if (max(o) >= lo && max(o) < hi) { count++; for (let k = 0; k < 3; k++) cloth[k] += data[o + k]; }
    for (let o = 0; o < data.length; o += 3) {
      const t = Math.min(1, Math.max(0, (want.wool[0] - max(o)) / (want.wool[0] - want.wool[1])));
      if (t > 0) { const g = 0.72 + 0.2 * (((o * 7919) % 101) / 101); for (let k = 0; k < 3; k++) data[o + k] += ((cloth[k] / count) * g - data[o + k]) * t; }
    }
    tex.setImage(await sharp(data, { raw: info }).jpeg({ quality: 95 }).toBuffer()).setMimeType('image/jpeg');
    console.log(`  ${((dark / (all + dark)) * 100).toFixed(1)}% of its picture was black hollows`);
  }
  prim.setMaterial(prim.getMaterial().setMetallicFactor(0));
  await io.write(path.join(DIR, `${name}_fit.glb`), doc);
}
