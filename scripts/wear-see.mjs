// What scripts/wear.mjs does to a piece, drawn without a browser: SEE=<folder> node scripts/wear.mjs flannel writes
// <folder>/flannel.jpg: the figure Meshy made (top row), what is kept of it, and that on the bare body, from the
// front, the side, behind and above, at the skeleton's rest. A round of cutting is then looked at in a quarter of a minute.
import * as THREE from 'three';
import sharp from 'sharp';

const W = 460, H = 620;
/** @param views each [turn about the height, look down] @param low, high the heights shown, metres */
export async function see(out, layers, low, high) {
  const views = [[0, 0], [Math.PI / 2, 0], [-Math.PI / 2, 0], [Math.PI, 0], [0.5, 0.7]], pics = [];
  for (const [row, layer] of layers.entries()) for (const [col, [yaw, down]] of views.entries()) {
    const buf = Buffer.alloc(W * H * 3, 150), z = new Float32Array(W * H).fill(-1e9), s = H / (high - low), mid = (low + high) / 2;
    const turn = new THREE.Matrix4().makeRotationX(down).multiply(new THREE.Matrix4().makeRotationY(-yaw)).multiply(new THREE.Matrix4().makeTranslation(0, -mid, 0));
    for (const { P, C, tris } of layer) {
      const Q = P.map((p) => p.clone().applyMatrix4(turn)), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
      for (const t of tris) {
        const [a, b, c] = t.map((i) => Q[i]), q = [a, b, c].map((p) => [W / 2 + p.x * s, H / 2 - p.y * s]);
        const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])));
        const y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
        const d = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
        if (Math.abs(d) < 1e-6 || x0 > x1 || y0 > y1) continue;
        const n = e1.copy(b).sub(a).cross(e2.copy(c).sub(a)).normalize(), light = 0.45 + 0.55 * Math.abs(n.z * 0.8 + n.y * 0.4);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const l = ((q[1][0] - x) * (q[2][1] - y) - (q[2][0] - x) * (q[1][1] - y)) / d, m = ((q[2][0] - x) * (q[0][1] - y) - (q[0][0] - x) * (q[2][1] - y)) / d, k = 1 - l - m;
          if (l < -0.001 || m < -0.001 || k < -0.001) continue;
          const at = a.z * l + b.z * m + c.z * k, o = y * W + x;
          if (at <= z[o]) continue;
          z[o] = at;
          for (let ch = 0; ch < 3; ch++) buf[o * 3 + ch] = Math.min(255, 255 * light * (C ? C[t[0]][ch] * l + C[t[1]][ch] * m + C[t[2]][ch] * k : 0.62));
        }
      }
    }
    pics.push({ input: await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer(), left: col * W, top: row * H });
  }
  await sharp({ create: { width: W * views.length, height: H * layers.length, channels: 3, background: '#000' } }).composite(pics).jpeg({ quality: 90 }).toFile(out);
}
