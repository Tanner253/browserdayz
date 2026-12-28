// The trousers' middle hung from the hips (2026-12-28): each half of the fly went with its own thigh, and as anybody stood the
// few centimetres between the two were drawn out to a hand's breadth. And the jeans' crotch painted as plain denim: a few of its triangles are drawn wide over the foot of the fly in
// the picture, its white edge and its orange tack, and it showed as a grey patch with a pink smear on everybody in jeans.
//   node scripts/people/fly.mjs      after scripts/people/wardrobe.mjs has made the jeans; then node scripts/lean.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
/** the thighs' share of the middle given to the hips, less and less to each side and down to the crotch */
function hung(d) {
  const p = d.getRoot().listMeshes()[0].listPrimitives()[0], P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), Wt = p.getAttribute('WEIGHTS_0'), names = d.getRoot().listSkins()[0].listJoints().map((j) => j.getName());
  const pelvis = names.indexOf('pelvis'), thigh = names.map((n) => /^thigh/.test(n)), step = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let n = 0;
  for (let i = 0; i < P.getCount(); i++) {
    const [x, y] = P.getElement(i, []), f = (1 - step(Math.abs(x), 0.06, 0.3)) * step(y, 0.36, 0.52);
    if (!(f > 0)) continue;
    const j = J.getElement(i, []), w = Wt.getElement(i, []), got = new Map();
    j.forEach((b, k) => { const give = thigh[b] ? w[k] * f : 0; got.set(b, (got.get(b) ?? 0) + w[k] - give); got.set(pelvis, (got.get(pelvis) ?? 0) + give); });
    const top = [...got].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, [, v]) => a + v, 0);
    J.setElement(i, [0, 1, 2, 3].map((k) => top[k]?.[0] ?? 0));
    Wt.setElement(i, [0, 1, 2, 3].map((k) => (top[k]?.[1] ?? 0) / sum));
    n++;
  }
  return n;
}
for (const who of ['m', 'w']) {
  const file = `public/assets/characters/wear/jeans_${who}.glb`, d = await io.read(file), p = d.getRoot().listMeshes()[0].listPrimitives()[0];
  const P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), k = Math.abs(P.getMax([])[1]) > 2 && !P.getNormalized() ? 32767 : 1;
  const tex = (n) => d.getRoot().listTextures().find((t) => t.getName() === n), cloth = tex('cloth'), folds = tex('folds');
  const read = async (t) => sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data, info: { width: W, height: H } } = await read(cloth), bumps = (await read(folds)).data;
  // each texel under the front of the crotch, and where on the body it falls (x, -1..1 as the shape is kept)
  const where = new Float32Array(W * H).fill(NaN), side = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let t = 0; t < I.getCount(); t += 3) {
    const c = [0, 1, 2].map((j) => I.getScalar(t + j)), q = c.map((i) => P.getElement(i, []).map((x) => x / k)), uv = c.map((i) => U.getElement(i, []));
    const m = [0, 1, 2].map((a) => (q[0][a] + q[1][a] + q[2][a]) / 3);
    if (m[2] < 0 || m[1] < 0.4 || m[1] > 0.66 || Math.abs(m[0]) > 0.26 || uv.some(([, v]) => v > 0.8)) continue;
    const [A, B, C] = uv.map(([a, b]) => [a * W, b * H]), det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    if (Math.abs(det) < 1e-6) continue;
    const near = Math.abs(m[0]) < 0.15;
    for (let y = Math.floor(Math.min(A[1], B[1], C[1])) - 2; y <= Math.max(A[1], B[1], C[1]) + 2; y++) for (let x = Math.floor(Math.min(A[0], B[0], C[0])) - 2; x <= Math.max(A[0], B[0], C[0]) + 2; x++) {
      const l1 = ((B[0] - x) * (C[1] - y) - (C[0] - x) * (B[1] - y)) / det, l2 = ((C[0] - x) * (A[1] - y) - (A[0] - x) * (C[1] - y)) / det, l3 = 1 - l1 - l2;
      const e = -2 / Math.sqrt(Math.abs(det));
      if (l1 < e || l2 < e || l3 < e) continue;
      const i = y * W + x, X = l1 * q[0][0] + l2 * q[1][0] + l3 * q[2][0];
      if (near) where[i] = X;
      else if (data[i * 3 + 2] > data[i * 3] * 1.1 && data[i * 3 + 2] > 40) {
        const s = side[X < 0 ? 0 : 1];
        for (let a = 0; a < 3; a++) s[a] += data[i * 3 + a];
        s[3]++;
      }
    }
  }
  const tone = side.map((s) => s.slice(0, 3).map((x) => x / s[3])), lum = (i) => data[i * 3] * 0.3 + data[i * 3 + 1] * 0.6 + data[i * 3 + 2] * 0.1;
  // (the weave of a clean piece of the thigh, as how much lighter or darker than itself each texel is)
  const x0 = Math.round(0.262 * W), y0 = Math.round(0.405 * H), n = 56, weave = [];
  let mean = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) mean += lum((y0 + y) * W + x0 + x) / n / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) weave.push(Math.min(1.25, Math.max(0.8, lum((y0 + y) * W + x0 + x) / mean)));
  let painted = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, X = where[i];
    if (Number.isNaN(X)) continue;
    // (all of it by the middle, none of it at the edges, and the seam down the middle a shade darker)
    const f = 1 - Math.min(1, Math.max(0, (Math.abs(X) - 0.1) / 0.05)), s = Math.min(1, Math.max(0, X / 0.3 + 0.5)), w = weave[(y % n) * n + (x % n)] * (1 - 0.22 * Math.exp(-((X / 0.008) ** 2)));
    for (let a = 0; a < 3; a++) {
      data[i * 3 + a] = Math.round(data[i * 3 + a] * (1 - f) + (tone[0][a] * (1 - s) + tone[1][a] * s) * w * f);
      bumps[i * 3 + a] = Math.round(bumps[i * 3 + a] * (1 - f) + [128, 128, 255][a] * f);
    }
    painted++;
  }
  const raw = { raw: { width: W, height: H, channels: 3 } };
  console.log(hung(d), 'corners hung from the hips');
  cloth.setImage(new Uint8Array(await sharp(data, raw).webp({ quality: 90 }).toBuffer())).setMimeType('image/webp');
  folds.setImage(new Uint8Array(await sharp(bumps, raw).webp({ quality: 90 }).toBuffer())).setMimeType('image/webp');
  await io.write(file, d);
  console.log(file, painted, 'texels painted;', tone.map((t) => t.map(Math.round).join()).join(' | '));
}
