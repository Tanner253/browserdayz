// More of the yards made ready for intake (2026-12-28): the container that can be gone into, the large crate and the
// fireplace, each made in Higgsfield from one picture of it (Tripo) in place of a download whose ribs, boards and logs
// were painted on. The studio's light is taken off their top faces, as scripts/yard.mjs does for the trader's things.
//   the container  sized to the old shell (2.4 by 2.2 by 6 m, so nothing that stands about moves), a leaf cut loose at
//                  each end (the front one kept, hung on x = 0: see CONTAINER in src/world/buildings.ts), the cut given
//                  edges, the inside a floor; its pictures twice side by side, the left half's blue paint made red.
//   the fireplace  twice: cold, and with embers in the cracks of what is burnt (src/game/fires.ts gives those off).
//   the console, the generating set  of the bunker's rooms, the city's boiler house and the works: two lumps of rust before.
//   the boiler, the lathe  of Priozerny's boiler house and its machine works (a boiler of plain boxes and rounds before), at their raw proportions.
// Writes shell.glb, crate.glb, cold.glb, lit.glb, terminal.glb, machine.glb beside the raw files; then scripts/packs.mjs.
import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const DIR = path.join(process.env.ASSETS_SRC ?? 'assets-src', 'incoming/higgsfield'), SIDE = 2048;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** the raw file as loose triangles, each corner [x, y, z, nx, ny, nz, u, v], its points put through `place` */
async function read(file, place) {
  const doc = await io.read(path.join(DIR, file)), p = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const [P, N, U] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => p.getAttribute(k)), I = p.getIndices(), tris = [];
  const { scale: s, turn } = place(P.getMin([]), P.getMax([])), lift = -P.getMin([])[1] * s[1];
  for (let i = 0; i < I.getCount(); i += 3) tris.push([0, 1, 2].map((k) => {
    const j = I.getScalar(i + k), a = P.getElement(j, []), n = N.getElement(j, []).map((c, q) => c / s[q]), l = Math.hypot(...n), b = [a[0] * s[0], a[1] * s[1] + lift, a[2] * s[2]];
    return (turn ? [-b[2], b[1], b[0], -n[2] / l, n[1] / l, n[0] / l] : [...b, ...n.map((c) => c / l)]).concat(U.getElement(j, []));
  }));
  const m = p.getMaterial(), pic = async (t) => sharp(Buffer.from(t.getImage())).resize(SIDE, SIDE).removeAlpha().raw().toBuffer();
  return { tris, colour: await pic(m.getBaseColorTexture()), normal: await pic(m.getNormalTexture()), orm: await pic(m.getMetallicRoughnessTexture()) };
}

/** for each texel, how far up the face it lies on looks, and where on the thing it is (a texel past each edge is written too) */
function texels(tris) {
  const up = new Float32Array(SIDE * SIDE).fill(-1), at = new Float32Array(SIDE * SIDE * 3);
  for (const t of tris) {
    const q = t.map((c) => [c[6] * SIDE, c[7] * SIDE]), d = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
    if (Math.abs(d) < 1e-6) continue;
    const e = [0, 1, 2].map((k) => t[1][k] - t[0][k]), f = [0, 1, 2].map((k) => t[2][k] - t[0][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], ny = n[1] / (Math.hypot(...n) || 1);
    const span = (k) => [Math.max(0, Math.floor(Math.min(...q.map((c) => c[k])) - 1)), Math.min(SIDE - 1, Math.ceil(Math.max(...q.map((c) => c[k])) + 1))], [x0, x1] = span(0), [y0, y1] = span(1);
    const slack = (1.5 * Math.max(...[0, 1, 2].map((k) => Math.hypot(q[k][0] - q[(k + 1) % 3][0], q[k][1] - q[(k + 1) % 3][1])))) / Math.abs(d);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - q[0][0], py = y + 0.5 - q[0][1], b = (px * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * py) / d, c = ((q[1][0] - q[0][0]) * py - px * (q[1][1] - q[0][1])) / d, i = y * SIDE + x;
      if (b < -slack || c < -slack || b + c > 1 + slack || (up[i] >= 0 && !(b >= 0 && c >= 0 && b + c <= 1))) continue;
      up[i] = Math.max(0, ny);
      for (let k = 0; k < 3; k++) at[i * 3 + k] = t[0][k] + b * e[k] + c * f[k];
    }
  }
  return { up, at };
}
/** `top`: what is kept of the light on a face looking straight up; `all`: of the whole */
async function unlight(colour, up, top, all) {
  const soft = await sharp(Buffer.from(up.map((v) => 255 * smooth(0.35, 0.9, v))), { raw: { width: SIDE, height: SIDE, channels: 1 } }).blur(1.2).extractChannel(0).raw().toBuffer();
  for (let i = 0; i < SIDE * SIDE; i++) for (let k = 0; k < 3; k++) colour[i * 3 + k] *= all * (1 + (top[k] - 1) * (soft[i] / 255));
}

/** a file of named shapes, each { name, tris, mat } */
async function write(file, shapes, mats) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), made = {};
  for (const [name, m] of Object.entries(mats)) {
    const tex = (k) => (m[k] ? doc.createTexture(`${name}_${k}`).setImage(new Uint8Array(m[k])).setMimeType('image/png') : null);
    made[name] = doc.createMaterial(name).setBaseColorTexture(tex('colour')).setNormalTexture(tex('normal')).setMetallicRoughnessTexture(tex('orm')).setRoughnessFactor(m.orm ? 1 : 0.92).setMetallicFactor(m.orm ? 1 : 0).setDoubleSided(!!m.both);
  }
  for (const { name, tris, mat } of shapes) {
    const seen = new Map(), v = [], ix = [];
    for (const t of tris) for (const c of t) { const k = c.map((x) => x.toFixed(5)).join(); let i = seen.get(k); if (i === undefined) { seen.set(k, (i = v.length)); v.push(c); } ix.push(i); }
    const acc = (type, a, b) => doc.createAccessor().setType(type).setArray(new Float32Array(v.flatMap((c) => c.slice(a, b)))).setBuffer(buf);
    const p = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', 0, 3)).setAttribute('NORMAL', acc('VEC3', 3, 6)).setAttribute('TEXCOORD_0', acc('VEC2', 6, 8)).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ix)).setBuffer(buf)).setMaterial(made[mat]);
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(p)));
  }
  await io.write(path.join(DIR, file), doc);
  console.log(file, shapes.map((s) => `${s.name} ${s.tris.length}`).join(', '));
}
const png = (data, w = SIDE, h = SIDE) => sharp(data, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();

// ---- cutting: the triangles either side of a plane (axis k at `at`), those across it cut in two
function halves(tris, k, at) {
  const under = [], over = [], mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
  for (const t of tris) {
    const lo = [], hi = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3], x = a[k] - at, y = b[k] - at;
      (x <= 0 ? lo : hi).push(a);
      if ((x < 0 && y > 0) || (x > 0 && y < 0)) { const m = mix(a, b, x / (x - y)); lo.push(m); hi.push(m); }
    }
    for (const [poly, out] of [[lo, under], [hi, over]]) for (let i = 2; i < poly.length; i++) out.push([poly[0], poly[i - 1], poly[i]]);
  }
  return [under, over];
}
/** what of it lies in a box, and the rest */
function box(tris, lo, hi) {
  let inside = tris;
  const rest = [];
  for (let k = 0; k < 3; k++) {
    let [a, b] = halves(inside, k, lo[k]);
    rest.push(...a);
    [inside, a] = halves(b, k, hi[k]);
    rest.push(...a);
  }
  return [inside, rest];
}

async function container() {
  const { tris, colour, normal, orm } = await read('container/raw.glb', (a, b) => ({ scale: [6 / (b[0] - a[0]), 2.2 / (b[1] - a[1]), 2.4 / (b[2] - a[2])], turn: true }));
  await unlight(colour, texels(tris).up, [0.62, 0.6, 0.57], 0.86);
  // The leaf: from the post to the edge of the lock box, from the floor to the head of the door. (The keepers its rods
  // run up into stay on the head.)
  const L = { x0: -1.085, x1: -0.072, y0: 0.022, y1: 2.025, face: 2.72 };
  const flip = (list) => list.map((t) => t.map((c) => [-c[0], c[1], -c[2], -c[3], c[4], -c[5], c[6], c[7]]));
  const [leaf, a] = box(tris, [L.x0, L.y0, L.face], [L.x1, L.y1, 9]);
  const [, b] = box(flip(a), [L.x0, L.y0, L.face], [L.x1, L.y1, 9]);
  const shell = flip(b);
  // (the paint of an edge: the darkest of the strip between the two leaves, its rubber seal)
  const dark = (c) => { const i = (Math.floor(c[7] * SIDE) * SIDE + Math.floor(c[6] * SIDE)) * 3; return colour[i] + colour[i + 1] + colour[i + 2]; };
  const plain = tris.flat().filter((c) => c[2] > 2.8 && Math.abs(c[0]) < 0.1).sort((p, q) => dark(p) - dark(q))[0];
  const quad = (p, q, r, s, n) => { const c = [p, q, r, s].map((v) => [...v, ...n, plain[6], plain[7]]); return [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]; };
  /** the four edges of a sheet x0..x1, y0..y1, from z0 to z1, looking out of it (`out` 1) or into it (-1) */
  const rim = (x0, x1, y0, y1, z0, z1, out) => [
    ...quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-out, 0, 0]), ...quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [out, 0, 0]),
    ...quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, out, 0]), ...quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -out, 0]),
  ];
  const jamb = rim(L.x0, L.x1, L.y0, L.y1, 2.86, 2.95, -1);
  shell.push(...jamb, ...flip(jamb));
  const hung = [...leaf, ...rim(L.x0 + 0.004, L.x1 - 0.004, L.y0 + 0.006, L.y1 - 0.006, 2.88, 2.94, 1)].map((t) => t.map((c) => [c[0] + 1.2, c[1], c[2] - 2.985, ...c.slice(3)]));
  // its pictures side by side: the paint red on the left, as it came on the right (rust, posts and rods keep their own)
  const both = async (src, dye) => {
    const half = await sharp(src, { raw: { width: SIDE, height: SIDE, channels: 3 } }).resize(SIDE / 2, SIDE, { fit: 'fill' }).raw().toBuffer(), left = Buffer.from(half);
    if (dye) for (let i = 0; i < left.length; i += 3) {
      const [r, g, bl] = [left[i], left[i + 1], left[i + 2]], m = smooth(0.06, 0.28, (bl - r) / Math.max(24, bl)), l = 0.3 * r + 0.59 * g + 0.11 * bl;
      [1.36, 0.74, 0.54].forEach((c, k) => (left[i + k] = Math.min(255, left[i + k] * (1 - m) + l * c * m)));
    }
    const raw = { width: SIDE / 2, height: SIDE, channels: 3 };
    return sharp({ create: { width: SIDE, height: SIDE, channels: 3, background: '#000' } }).composite([{ input: left, raw, left: 0, top: 0 }, { input: half, raw, left: SIDE / 2, top: 0 }]).png().toBuffer();
  };
  const squeeze = (list) => list.map((t) => t.map((c) => [...c.slice(0, 6), c[6] / 2, c[7]]));
  // (the floor: boards across it, two metres of them to the picture)
  const y = 0.02, f = [[-1.17, -2.95], [-1.17, 2.95], [1.17, 2.95], [1.17, -2.95]].map(([x, z]) => [x, y, z, 0, 1, 0, z / 2, x / 2]);
  const planks = await sharp('public/assets/tex/weathered_brown_planks_diff.webp').resize(512, 512).modulate({ brightness: 0.62, saturation: 0.6 }).png().toBuffer();
  await write('container/shell.glb', [{ name: 'Shell', tris: squeeze(shell), mat: 'paint' }, { name: 'Leaf', tris: squeeze(hung), mat: 'paint' }, { name: 'Floor', tris: [[f[0], f[1], f[2]], [f[0], f[2], f[3]]], mat: 'boards' }],
    { paint: { colour: await both(colour, true), normal: await both(normal), orm: await both(orm), both: true }, boards: { colour: planks } });
}

const whole = (size) => (a, b) => { const s = size / Math.max(...b.map((v, k) => v - a[k])); return { scale: [s, s, s] }; };
async function crate() {
  // (a metre each way to a hair: they are stacked, and the bunker's stand on shelves cut for them)
  const { tris, colour, normal, orm } = await read('crate/raw.glb', (a, b) => ({ scale: a.map((v, k) => 1 / (b[k] - v)) }));
  await unlight(colour, texels(tris).up, [0.66, 0.65, 0.63], 0.78);
  await write('crate/crate.glb', [{ name: 'Crate', tris, mat: 'wood' }], { wood: { colour: await png(colour), normal: await png(normal), orm: await png(orm) } });
}

/** (a cheap noise that does not repeat over a fireplace) */
const noise = (x, y, z) => { const s = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); }, [i, j, k] = [x, y, z].map(Math.floor), [u, v, w] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t)); let n = 0; for (let a = 0; a < 8; a++) n += s(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2)) * (a & 1 ? u : 1 - u) * ((a >> 1) & 1 ? v : 1 - v) * (a >> 2 ? w : 1 - w); return n; };
async function campfire() {
  const { tris, colour, normal, orm } = await read('campfire/raw.glb', whole(1.45)), { up, at } = texels(tris);
  await unlight(colour, up, [0.74, 0.72, 0.69], 0.76);
  const maps = { normal: await png(normal), orm: await png(orm) };
  await write('campfire/cold.glb', [{ name: 'Campfire', tris, mat: 'fire' }], { fire: { colour: await png(colour), ...maps } });
  // Alight: what is burnt (dark and without a colour) glows in its cracks, the more the nearer the middle of the ring;
  // the rest of it is dulled, so that nothing but an ember is as red as an ember (BURNS.hot reads it so).
  const lit = Buffer.from(colour);
  for (let i = 0; i < SIDE * SIDE; i++) {
    const c = [0, 1, 2].map((k) => colour[i * 3 + k]), l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255, [x, y, z] = at.subarray(i * 3, i * 3 + 3), r = Math.hypot(x, z);
    const burnt = 1 - smooth(0.16, 0.3, l), near = 1 - smooth(0.2, 0.42, r), n = noise(x * 34, y * 34, z * 34) * 0.65 + noise(x * 90, y * 90, z * 90) * 0.35;
    const glow = up[i] < 0 ? 0 : burnt * near * smooth(0.44, 0.7, n);
    for (let k = 0; k < 3; k++) { const dull = l * 255 * 0.55 + c[k] * 0.45; lit[i * 3 + k] = Math.min(255, dull + ([255, 104, 20][k] - dull) * glow); }
  }
  await write('campfire/lit.glb', [{ name: 'Campfire', tris, mat: 'fire' }], { fire: { colour: await png(lit), ...maps } });
}

/** the bunker's console and its generating set, to the sizes of what stood there before them, so nothing about them moves; the console a little less deep */
const steel = (dir, size, name) => async () => {
  const { tris, colour, normal, orm } = await read(`${dir}/raw.glb`, (a, b) => ({ scale: [size[2] / (b[0] - a[0]), size[1] / (b[1] - a[1]), size[0] / (b[2] - a[2])], turn: true }));
  await unlight(colour, texels(tris).up, [0.7, 0.7, 0.68], 0.66);
  await write(`${dir}/${dir}.glb`, [{ name, tris, mat: 'steel' }], { steel: { colour: await png(colour), normal: await png(normal), orm: await png(orm) } });
};
const jobs = { container, crate, campfire, terminal: steel('terminal', [1.5, 1.2, 0.98], 'Console'), machine: steel('machine', [3.6, 2.2, 1.6], 'Generator'),
  boiler: steel('boiler', [2.05,2.71,4.2], 'Boiler'), lathe: steel('lathe', [3,1.55,1.3], 'Lathe') };
for (const [name, job] of Object.entries(jobs)) if (!process.argv[2] || process.argv[2] === name) await job();
