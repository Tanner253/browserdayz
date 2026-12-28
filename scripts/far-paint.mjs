// The infected's far copies painted afresh (called by scripts/infected.mjs; `node scripts/infected.mjs --far` mends the
// files as they are). A far body keeps a fifth of the near one's triangles, and Meshy's picture is cut into hundreds of
// islands: two thirds of the big triangles ran from one island over what lies between to another, and from 28 m on every
// infected wore stripes and splinters (seen through a scope; to the bare eye, a shimmer), 2026-12-27. So a triangle whose
// place on the picture is not all cloth of one island is given a small patch of its own, painted from the near body
// where the triangle lies on it; the patches are in a band under the picture, which is drawn that much lower for it.
import * as THREE from 'three';
import sharp from 'sharp';

/** the far picture's side, and the most of it the patches take */
const SIDE = 512, MOST = 232;

export async function paintFar(doc) {
  const node = (n) => doc.getRoot().listNodes().find((x) => x.getName() === n);
  const near = node('body').getMesh().listPrimitives()[0], far = node('body_far').getMesh().listPrimitives()[0];
  // (a packed file has each body on a scale of its own, taken out again by its skin: the near one brought to the far one's)
  const bind = (name) => new THREE.Matrix4().fromArray(node(name).getSkin().getInverseBindMatrices().getElement(0, []));
  const scale = bind('body_far').invert().multiply(bind('body'));
  const pos = near.getAttribute('POSITION'), uv = near.getAttribute('TEXCOORD_0'), n = pos.getCount();
  const I = near.getIndices().getArray(), F = far.getIndices().getArray();
  const P = Array.from({ length: n }, (_, i) => new THREE.Vector3().fromArray(pos.getElement(i, [])).applyMatrix4(scale));
  const UV = Array.from({ length: n }, (_, i) => uv.getElement(i, []));
  const fp = far.getAttribute('POSITION'), fn = far.getAttribute('NORMAL'), fu = far.getAttribute('TEXCOORD_0'), m = fp.getCount();
  const FP = Array.from({ length: m }, (_, i) => new THREE.Vector3().fromArray(fp.getElement(i, []))), FN = Array.from({ length: m }, (_, i) => new THREE.Vector3().fromArray(fn.getElement(i, []))), FUV = Array.from({ length: m }, (_, i) => fu.getElement(i, []));
  const { data, info } = await sharp(Buffer.from(near.getMaterial().getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;

  // ---- the picture's islands (points joined by the near body's triangles), and which of them each dot is
  const up = Int32Array.from({ length: n }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < I.length; t += 3) (up[root(I[t])] = root(I[t + 1])), (up[root(I[t + 1])] = root(I[t + 2]));
  const spot = ([x, y]) => `${Math.round(x * 16384)},${Math.round(y * 16384)}`, at0 = new Map();
  // (two points at one place of the picture are one: many are there twice)
  UV.forEach((c, i) => (at0.has(spot(c)) ? (up[root(i)] = root(at0.get(spot(c)))) : at0.set(spot(c), i)));
  const isle = FUV.map((c) => (at0.has(spot(c)) ? root(at0.get(spot(c))) : -1));
  const M = 1024, own = new Int32Array(M * M).fill(-1);
  const bary = (x, y, a, b, c) => {
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
    return [u, v, 1 - u - v];
  };
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map((i) => [UV[i][0] * M - 0.5, UV[i][1] * M - 0.5]), xs = [a[0], b[0], c[0]], ys = [a[1], b[1], c[1]];
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(M - 1, Math.ceil(Math.max(...ys))); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(M - 1, Math.ceil(Math.max(...xs))); x++) {
      if (Math.min(...bary(x, y, a, b, c)) > -0.7) own[y * M + x] = root(I[t]);
    }
  }
  const torn = [];
  for (let t = 0; t < F.length; t += 3) {
    const v = [F[t], F[t + 1], F[t + 2]], of = isle[v[0]];
    let bad = of < 0 || v.some((i) => isle[i] !== of) ? 9 : 0;
    for (let i = 0; i <= 6 && bad < 2; i++) for (let j = 0; i + j <= 6; j++) {
      const w = [i / 6, j / 6, 1 - (i + j) / 6], x = w.reduce((s, k, e) => s + k * FUV[v[e]][0], 0) * M, y = w.reduce((s, k, e) => s + k * FUV[v[e]][1], 0) * M;
      if (own[Math.min(M - 1, Math.floor(y)) * M + Math.min(M - 1, Math.floor(x))] !== of) bad++;
    }
    if (bad > 1) torn.push(t);
  }

  // (a patch's leg in dots, and the room round two of them: a far triangle is 3 cm across, and from there a dot of the
  // screen is as much)
  const band = (leg) => Math.ceil(torn.length / 2 / Math.floor(SIDE / (leg + 3))) * (leg + 3);
  let LEG = 7;
  while (LEG > 3 && band(LEG) > MOST) LEG--;
  const CELL = LEG + 3, tall = SIDE - band(LEG);

  // ---- the near body's paint at a place: its nearest triangle that faces the same way
  const box = new THREE.Box3().setFromPoints(P), step = box.max.y - box.min.y > 0 ? (box.max.y - box.min.y) / 60 : 1, grid = new Map(), key = (x, y, z) => x + y * 512 + z * 262144;
  const cell = (p) => [p.x, p.y, p.z].map((v, e) => Math.floor((v - box.min.getComponent(e)) / step));
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [P[I[t]], P[I[t + 1]], P[I[t + 2]]], lo = cell(a.clone().min(b).min(c)), hi = cell(a.clone().max(b).max(c));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) (grid.get(key(x, y, z)) ?? grid.set(key(x, y, z), []).get(key(x, y, z))).push(t);
  }
  const tri = new THREE.Triangle(), q = new THREE.Vector3(), w = new THREE.Vector3(), g = new THREE.Vector3();
  const paintAt = (p, facing) => {
    const [cx, cy, cz] = cell(p);
    let best = -1, bd = Infinity;
    const bw = new THREE.Vector3();
    for (let r = 1; r <= 3 && best < 0; r++) for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) for (const t of grid.get(key(x, y, z)) ?? []) {
      tri.set(P[I[t]], P[I[t + 1]], P[I[t + 2]]);
      if (tri.getNormal(g).dot(facing) < 0.2) continue;
      tri.closestPointToPoint(p, q);
      const d = q.distanceToSquared(p);
      if (d < bd && tri.getBarycoord(q, w)) (bd = d), (best = t), bw.copy(w);
    }
    if (best < 0) return null;
    const s = [0, 1].map((e) => bw.x * UV[I[best]][e] + bw.y * UV[I[best + 1]][e] + bw.z * UV[I[best + 2]][e]);
    return [s[0] * W, s[1] * H];
  };
  /** the picture's mean over the few dots a far dot stands for */
  const mean = ([x, y], half = Math.max(1, Math.round(W / SIDE / 2))) => {
    const m = [0, 0, 0];
    let k = 0;
    for (let v = Math.floor(y) - half; v < Math.floor(y) + half; v++) for (let u = Math.floor(x) - half; u < Math.floor(x) + half; u++) {
      if (u < 0 || v < 0 || u >= W || v >= H) continue;
      for (let e = 0; e < 3; e++) m[e] += data[(v * W + u) * 3 + e];
      k++;
    }
    return m.map((s) => s / Math.max(1, k));
  };

  // ---- each torn triangle's patch: a half of a square, its widest corner in the square's own corner. Those alike in
  // lightness lie side by side, so that drawn smaller they run into their like.
  const patches = torn.map((t) => {
    const v = [F[t], F[t + 1], F[t + 2]], len = (a, b) => FP[a].distanceToSquared(FP[b]);
    const e = [len(v[1], v[2]), len(v[2], v[0]), len(v[0], v[1])], first = e.indexOf(Math.max(...e)), c = [v[first], v[(first + 1) % 3], v[(first + 2) % 3]];
    const facing = new THREE.Triangle(FP[v[0]], FP[v[1]], FP[v[2]]).getNormal(new THREE.Vector3()), smooth = FN[v[0]].clone().add(FN[v[1]]).add(FN[v[2]]);
    if (facing.dot(smooth) < 0) facing.negate();
    const dots = [];
    for (let y = 0; y <= LEG; y++) for (let x = 0; x + y <= LEG; x++) {
      const p = new THREE.Vector3().addScaledVector(FP[c[0]], 1 - (x + y) / LEG).addScaledVector(FP[c[1]], x / LEG).addScaledVector(FP[c[2]], y / LEG), at = paintAt(p, facing);
      dots.push(at ? mean(at) : null);
    }
    const some = dots.filter(Boolean), mid = some.length ? [0, 1, 2].map((k) => some.reduce((s, d) => s + d[k], 0) / some.length) : mean([FUV[c[0]][0] * W, FUV[c[0]][1] * H]);
    return { t, v, c, dots: dots.map((d) => d ?? mid), light: mid[0] * 0.3 + mid[1] * 0.59 + mid[2] * 0.11 };
  }).sort((a, b) => a.light - b.light);
  const across = Math.floor(SIDE / CELL);

  const out = Buffer.alloc(SIDE * SIDE * 3);
  (await sharp(data, { raw: { width: W, height: H, channels: 3 } }).resize(SIDE, tall, { fit: 'fill' }).raw().toBuffer()).copy(out, 0);
  const index = (x, y) => y * (LEG + 1) - (y * (y - 1)) / 2 + x, own3 = [], coords = [], from = [], faces = new Uint16Array(F.length);
  patches.forEach((p, k) => {
    const flip = k % 2, c = k >> 1, row = Math.floor(c / across), col = row % 2 ? across - 1 - (c % across) : c % across, x0 = col * CELL, y0 = tall + row * CELL;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      if (x + y > LEG + 2) continue;
      const over = Math.max(0, x + y - LEG), sx = Math.min(LEG, Math.max(0, x - (over && x >= y ? over : 0))), sy = Math.min(LEG - sx, Math.max(0, y - (over && x < y ? over : 0)));
      const dot = p.dots[index(sx, sy)], at = ((flip ? y0 + CELL - 1 - y : y0 + y) * SIDE + (flip ? x0 + CELL - 1 - x : x0 + x)) * 3;
      for (let e = 0; e < 3; e++) out[at + e] = Math.round(dot[e]);
    }
    const spots = [[0, 0], [LEG, 0], [0, LEG]].map(([x, y]) => (flip ? [x0 + CELL - 1 - x, y0 + CELL - 1 - y] : [x0 + x, y0 + y]).map((s) => (s + 0.5) / SIDE));
    p.v.forEach((i, e) => (own3[p.t + e] = spots[p.c.indexOf(i)]));
  });

  // ---- the far body's points: those its whole triangles use, on the picture drawn lower, and a torn one's three its own
  // (in the order the triangles come, as neighbours on the body pack best together)
  const kept = new Map();
  F.forEach((i, k) => {
    if (!own3[k] && kept.has(i)) return void (faces[k] = kept.get(i));
    if (!own3[k]) kept.set(i, from.length);
    faces[k] = from.length;
    from.push(i);
    coords.push(own3[k] ?? [FUV[i][0], (FUV[i][1] * tall) / SIDE]);
  });
  const give = (type, array, normalized) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(fp.getBuffer());
  for (const name of far.listSemantics()) {
    if (name === 'TEXCOORD_0') continue;
    const a = far.getAttribute(name), was = a.getArray(), size = a.getElementSize(), now = new was.constructor(from.length * size);
    from.forEach((i, k) => now.set(was.subarray(i * size, (i + 1) * size), k * size));
    far.setAttribute(name, give(a.getType(), now, a.getNormalized()));
  }
  far.setAttribute('TEXCOORD_0', give('VEC2', new Uint16Array(coords.flatMap((x) => x.map((y) => Math.round(Math.min(1, Math.max(0, y)) * 65535)))), true));
  far.setIndices(give('SCALAR', faces, false));
  far.getMaterial().getBaseColorTexture().setImage(new Uint8Array(await sharp(out, { raw: { width: SIDE, height: SIDE, channels: 3 } }).webp({ quality: 92 }).toBuffer())).setMimeType('image/webp');
  return `far painted: ${torn.length} of ${F.length / 3} triangles were torn, their patches ${SIDE - tall} dots of ${SIDE}, ${LEG} a side`;
}
