// The trader's yard made ready for intake (2026-12-27, the owner: "our trader outpost and recyclers need to be higher
// quality as well or redone"): five pieces made in Higgsfield, each from one picture of it (Tripo). Each came with the
// studio's light painted into its top faces, chalk white from any height: a texel is darkened by how far up the face it
// lies on looks. Nothing of the shapes is changed. Writes <name>.glb beside each raw file; then scripts/packs.mjs.
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const DIR = path.join(process.env.ASSETS_SRC ?? 'assets-src', 'incoming/higgsfield'), SIDE = 2048;
/** the raw file, what is kept of the light on a face looking straight up (red, green, blue), and of the whole */
const PIECES = {
  'kiosk/kiosk': ['kiosk/kiosk_b_raw.glb', [0.5, 0.47, 0.42], 0.86],
  'yard/container': ['yard/container_raw.glb', [0.55, 0.52, 0.48], 0.84],
  'yard/scrap_wall': ['yard/scrap_wall_raw.glb', [0.72, 0.7, 0.66], 0.86],
  'yard/sandbags': ['yard/sandbags_raw.glb', [0.68, 0.66, 0.6], 0.72],
  'yard/drum': ['yard/drum_raw.glb', [0.75, 0.72, 0.7], 0.85],
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

for (const [name, [raw, top, all]] of Object.entries(PIECES)) {
  if (process.argv[2] && !name.includes(process.argv[2])) continue;
  const doc = await io.read(path.join(DIR, raw)), up = new Float32Array(SIDE * SIDE).fill(-1), node = doc.getRoot().listNodes().find((n) => n.getMesh()), M = node.getWorldMatrix();
  for (const p of node.getMesh().listPrimitives()) {
    const P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), a = [], w = (v) => [0, 1, 2].map((k) => M[k] * v[0] + M[4 + k] * v[1] + M[8 + k] * v[2]);
    for (let i = 0; i < I.getCount(); i += 3) {
      const q = [0, 1, 2].map((k) => w(P.getElement(I.getScalar(i + k), a))), t = [0, 1, 2].map((k) => U.getElement(I.getScalar(i + k), []).map((c) => c * SIDE));
      const e = q[1].map((c, k) => c - q[0][k]), f = q[2].map((c, k) => c - q[0][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], ny = n[1] / (Math.hypot(...n) || 1);
      const d = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]);
      if (Math.abs(d) < 1e-6) continue;
      // (a texel past each edge is written too, so that no pale thread is left along a seam)
      const x0 = Math.max(0, Math.floor(Math.min(...t.map((c) => c[0])) - 1)), x1 = Math.min(SIDE - 1, Math.ceil(Math.max(...t.map((c) => c[0])) + 1)), y0 = Math.max(0, Math.floor(Math.min(...t.map((c) => c[1])) - 1)), y1 = Math.min(SIDE - 1, Math.ceil(Math.max(...t.map((c) => c[1])) + 1));
      const slack = 1.5 * Math.max(...[0, 1, 2].map((k) => Math.hypot(t[k][0] - t[(k + 1) % 3][0], t[k][1] - t[(k + 1) % 3][1]))) / Math.abs(d);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - t[0][0], py = y + 0.5 - t[0][1], b = (px * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * py) / d, c = ((t[1][0] - t[0][0]) * py - px * (t[1][1] - t[0][1])) / d;
        if (b < -slack || c < -slack || b + c > 1 + slack) continue;
        const inside = b >= 0 && c >= 0 && b + c <= 1;
        if (inside || up[y * SIDE + x] < 0) up[y * SIDE + x] = Math.max(0, ny);
      }
    }
  }
  const mat = doc.getRoot().listMaterials()[0], tex = mat.getBaseColorTexture(), { data } = await sharp(Buffer.from(tex.getImage())).resize(SIDE, SIDE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // (and the edge between a dark top and the wall under it is a soft one)
  const soft = await sharp(Buffer.from(up.map((v) => 255 * smooth(0.35, 0.9, v))), { raw: { width: SIDE, height: SIDE, channels: 1 } }).blur(1.2).extractChannel(0).raw().toBuffer();
  for (let i = 0; i < SIDE * SIDE; i++) for (let k = 0; k < 3; k++) data[i * 3 + k] *= all * (1 + (top[k] - 1) * (soft[i] / 255));
  tex.setImage(new Uint8Array(await sharp(data, { raw: { width: SIDE, height: SIDE, channels: 3 } }).png().toBuffer())).setMimeType('image/png');
  for (const t of [mat.getNormalTexture(), mat.getMetallicRoughnessTexture()]) if (t) t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).resize(SIDE, SIDE).png().toBuffer())).setMimeType('image/png');
  await io.write(path.join(DIR, `${name}.glb`), doc);
  console.log(name);
}
