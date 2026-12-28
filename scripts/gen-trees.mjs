// Bakes procedural trees (EZ-Tree, MIT) into game-ready GLBs with LODs.
//
//   node scripts/gen-trees.mjs
//
// Each variant produces public/assets/trees/<name>.glb (LOD0) and <name>_lod1.glb.
// The GLBs carry two meshes, "bark" and "leaves"; materials are built at runtime so
// the whole forest shares a handful of shader programs.
//
// LOD1 strategy: branches are meshopt-simplified; leaves keep every Nth card and
// scale it up around its attachment point so canopy coverage stays the same.
// Leaf normals are bent away from the crown centre, which gives foliage soft
// volumetric shading instead of flat card lighting.

import { bleed } from './bleed.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

// EZ-Tree eagerly creates textures at import; give three's ImageLoader a stub DOM.
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, setAttribute() {}, style: {} }) };
const { Tree } = await import('@dgreenheck/ez-tree');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const OUT = process.env.TREES_OUT ?? path.join(ROOT, 'public', 'assets', 'trees');
const EZ = path.join(ROOT, 'node_modules', '@dgreenheck', 'ez-tree', 'src', 'lib', 'assets');

/** a leaf's picture: the library's own, but the spruce's, which is put together from it (scripts/pine-spray.mjs) */
const leafFile = (leaf) => (leaf === 'pine' ? path.join(ROOT, 'scripts', 'trees', 'pine_color.png') : path.join(EZ, 'leaves', `${leaf}_color.png`));

// name, preset, seed, target height (m), bark, leaf texture
const VARIANTS = [
  ['pine_a', 'Pine Medium', 101, 19, 'pine', 'pine'],
  ['pine_b', 'Pine Medium', 202, 17, 'pine', 'pine'],
  ['pine_c', 'Pine Large', 303, 24, 'pine', 'pine'],
  ['pine_d', 'Pine Small', 404, 13, 'pine', 'pine'],
  ['birch_a', 'Aspen Medium', 505, 16, 'birch', 'aspen'],
  ['birch_b', 'Aspen Medium', 606, 14, 'birch', 'aspen'],
  ['oak_a', 'Oak Medium', 707, 13, 'oak', 'oak'],
  ['ash_a', 'Ash Medium', 808, 15, 'oak', 'ash'],
  ['bush_a', 'Bush 1', 909, 2.2, 'oak', 'ash'],
  ['bush_b', 'Bush 2', 1010, 1.8, 'oak', 'aspen'],
];

/** more leaf on the same boughs, by kind (see thicken) */
const MORE_LEAF = { birch: 0.95, bush: 0.35 };

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await fs.mkdir(OUT, { recursive: true });

function geomArrays(geo, scale) {
  const pos = Float32Array.from(geo.attributes.position.array, (v) => v * scale);
  const nrm = Float32Array.from(geo.attributes.normal.array);
  const uv = Float32Array.from(geo.attributes.uv.array);
  const idx = Uint32Array.from(geo.index.array);
  return { pos, nrm, uv, idx };
}

// Leaves are emitted as 4-vertex quads (two per leaf for "double" billboards).
function bendLeafNormals(g, center, amount) {
  for (let i = 0; i < g.pos.length; i += 3) {
    let dx = g.pos[i] - center[0], dy = (g.pos[i + 1] - center[1]) * 0.6, dz = g.pos[i + 2] - center[2];
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    let nx = g.nrm[i] * (1 - amount) + dx * amount;
    let ny = g.nrm[i + 1] * (1 - amount) + (dy + 0.25) * amount;
    let nz = g.nrm[i + 2] * (1 - amount) + dz * amount;
    const nl = Math.hypot(nx, ny, nz) || 1;
    g.nrm[i] = nx / nl; g.nrm[i + 1] = ny / nl; g.nrm[i + 2] = nz / nl;
  }
}

function thinLeaves(g, quadsPerLeaf, keepEvery, grow) {
  const vertsPerLeaf = 4 * quadsPerLeaf;
  const leafCount = g.pos.length / 3 / vertsPerLeaf;
  const kept = [];
  for (let l = 0; l < leafCount; l += keepEvery) kept.push(l);
  const pos = new Float32Array(kept.length * vertsPerLeaf * 3);
  const nrm = new Float32Array(pos.length);
  const uv = new Float32Array(kept.length * vertsPerLeaf * 2);
  const idx = new Uint32Array(kept.length * quadsPerLeaf * 6);
  kept.forEach((l, k) => {
    const v0 = l * vertsPerLeaf;
    // attachment point = midpoint of the quad's bottom edge (verts 1 and 2)
    const ox = (g.pos[(v0 + 1) * 3] + g.pos[(v0 + 2) * 3]) / 2;
    const oy = (g.pos[(v0 + 1) * 3 + 1] + g.pos[(v0 + 2) * 3 + 1]) / 2;
    const oz = (g.pos[(v0 + 1) * 3 + 2] + g.pos[(v0 + 2) * 3 + 2]) / 2;
    for (let v = 0; v < vertsPerLeaf; v++) {
      const s = (v0 + v) * 3, d = (k * vertsPerLeaf + v) * 3;
      pos[d] = ox + (g.pos[s] - ox) * grow;
      pos[d + 1] = oy + (g.pos[s + 1] - oy) * grow;
      pos[d + 2] = oz + (g.pos[s + 2] - oz) * grow;
      nrm[d] = g.nrm[s]; nrm[d + 1] = g.nrm[s + 1]; nrm[d + 2] = g.nrm[s + 2];
      uv[(k * vertsPerLeaf + v) * 2] = g.uv[(v0 + v) * 2];
      uv[(k * vertsPerLeaf + v) * 2 + 1] = g.uv[(v0 + v) * 2 + 1];
    }
    for (let q = 0; q < quadsPerLeaf; q++) {
      const b = k * vertsPerLeaf + q * 4, o = (k * quadsPerLeaf + q) * 6;
      idx.set([b, b + 1, b + 2, b, b + 2, b + 3], o);
    }
  });
  return { pos, nrm, uv, idx };
}

/**
 * A broadleaf's leaves for the middle distance, `most` cards of them. Every third spray used to be kept, both its crossed
 * cards half as large again, and from 30 m the crown was lumps with sky between them. Here a spray is one card, so that
 * twice as many keep their place: at the crown's rim, which is its outline, all there is room for at near their own size,
 * within, where one hides behind the next, every few and larger. Of a spray's two cards the one that stands is kept.
 */
function middleLeaves(g, quadsPerLeaf, center, most, grow) {
  const n = 4 * quadsPerLeaf, count = g.pos.length / 3 / n, foot = (l) => [0, 1, 2].map((q) => (g.pos[(l * n + 1) * 3 + q] + g.pos[(l * n + 2) * 3 + q]) / 2);
  const feet = Array.from({ length: count }, (_, l) => foot(l));
  // how far out a spray is on its own side of the crown: 1 where nothing is farther that way
  const way = (p) => { const d = p.map((v, q) => v - center[q]), L = Math.hypot(...d) || 1; return { L, d: d.map((v) => v / L) }; }, ways = feet.map(way);
  const rim = ways.map((a) => a.L / ways.reduce((m, b) => (a.d[0] * b.d[0] + a.d[1] * b.d[1] + a.d[2] * b.d[2] > 0.94 ? Math.max(m, b.L) : m), a.L));
  const order = [...rim.keys()].sort((a, b) => rim[b] - rim[a]), outer = order.slice(0, Math.min(count, Math.round(most * 0.72))), inner = order.slice(outer.length), room = most - outer.length;
  // (how flat a card lies: seen from the ground at 30 to 70 m, one that lies flat is a line)
  const flat = (l, q) => { const v0 = (l * n + q * 4) * 3, e = [0, 1, 2].map((k) => g.pos[v0 + 3 + k] - g.pos[v0 + k]), f = [0, 1, 2].map((k) => g.pos[v0 + 6 + k] - g.pos[v0 + k]), m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; return Math.abs(m[1]) / (Math.hypot(...m) || 1); };
  const keep = [...outer.map((l) => [l, grow]), ...inner.filter((_, i) => Math.floor(((i + 1) * room) / inner.length) > Math.floor((i * room) / inner.length)).map((l) => [l, grow * 1.18])];
  const out = { pos: new Float32Array(keep.length * 12), nrm: new Float32Array(keep.length * 12), uv: new Float32Array(keep.length * 8), idx: new Uint32Array(keep.length * 6) };
  keep.forEach(([l, k], i) => {
    let card = 0;
    for (let q = 1; q < quadsPerLeaf; q++) if (flat(l, q) < flat(l, card)) card = q;
    const v0 = l * n + 4 * card;
    for (let v = 0; v < 4; v++) {
      for (let q = 0; q < 3; q++) out.pos[(i * 4 + v) * 3 + q] = feet[l][q] + (g.pos[(v0 + v) * 3 + q] - feet[l][q]) * k;
      out.nrm.set(g.nrm.subarray((v0 + v) * 3, (v0 + v) * 3 + 3), (i * 4 + v) * 3);
      out.uv.set(g.uv.subarray((v0 + v) * 2, (v0 + v) * 2 + 2), (i * 4 + v) * 2);
    }
    out.idx.set([0, 1, 2, 0, 2, 3].map((q) => i * 4 + q), i * 6);
  });
  return out;
}

/**
 * How far across its card each leaf picture reaches, near its stalk and near its tip: the least four-cornered shape that
 * leaves all of it inside. A card is mostly air (a sixth to a quarter of it is leaf), every bit of that air is a pixel
 * worked out to be thrown away, and a wood is ten such cards deep: cut to this, pine draws 0.72 of what it did, birch
 * 0.46, oak 0.61, ash 0.55, and nothing seen is different.
 */
async function outline(leaf) {
  const S = 256, data = await sharp(leafFile(leaf)).resize(S, S).ensureAlpha().raw().toBuffer();
  const left = [], right = [];
  let y0 = S, y1 = 0;
  for (let y = 0; y < S; y++) {
    let l = Infinity, r = -Infinity;
    for (let x = 0; x < S; x++) if (data[(y * S + x) * 4 + 3] > 60) { l = Math.min(l, x); r = Math.max(r, x + 1); }
    left.push(S / 2 - l + 2);
    right.push(r - S / 2 + 2);
    if (r > 0) { y0 = Math.min(y0, y); y1 = y + 1; }
  }
  const side = (reach) => {
    let best = null;
    for (let top = 0; top <= S / 2; top += 2) for (let foot = 0; foot <= S / 2; foot += 2) {
      if (best && top + foot >= best[0] + best[1]) continue;
      let ok = true;
      for (let y = y0; y < y1 && ok; y++) ok = reach[y] === -Infinity || top + ((foot - top) * (y + 0.5 - y0)) / (y1 - y0) >= reach[y];
      if (ok) best = [top, foot];
    }
    return best.map((v) => v / S);
  };
  const l = side(left), r = side(right);
  // (as the cards are laid: across from 0 to 1, up from the stalk at 0 to the tip at 1)
  return { foot: 1 - y1 / S, tip: 1 - y0 / S, l: [0.5 - l[1], 0.5 - l[0]], r: [0.5 + r[1], 0.5 + r[0]] };
}
const OUTLINE = {};
for (const leaf of ['pine', 'aspen', 'oak', 'ash']) OUTLINE[leaf] = await outline(leaf);

/** every card of leaves cut to its picture's own outline: the same four corners brought in, picture and place together */
function trim(g, o) {
  const at = (v0, u, v, src, size, out, d) => {
    // (the corners by their place in the picture, whichever way round the card was laid)
    let sum = 0;
    const w = [];
    for (let c = 0; c < 4; c++) { const cu = g.uv[(v0 + c) * 2], cv = g.uv[(v0 + c) * 2 + 1], k = (cu > 0.5 ? u : 1 - u) * (cv > 0.5 ? v : 1 - v); w.push(k); sum += k; }
    for (let k = 0; k < size; k++) out[d + k] = w.reduce((n, q, c) => n + q * src[(v0 + c) * size + k], 0) / sum;
  };
  const pos = new Float32Array(g.pos.length), nrm = new Float32Array(g.nrm.length), uv = new Float32Array(g.uv.length);
  for (let v0 = 0; v0 < g.pos.length / 3; v0 += 4) for (let c = 0; c < 4; c++) {
    const across = g.uv[(v0 + c) * 2] > 0.5 ? 1 : 0, up = g.uv[(v0 + c) * 2 + 1] > 0.5 ? 1 : 0;
    const v = up ? o.tip : o.foot, u = (across ? o.r : o.l)[up];
    at(v0, u, v, g.pos, 3, pos, (v0 + c) * 3);
    at(v0, u, v, g.nrm, 3, nrm, (v0 + c) * 3);
    uv[(v0 + c) * 2] = u;
    uv[(v0 + c) * 2 + 1] = v;
  }
  return { pos, nrm, uv, idx: g.idx };
}

/**
 * More leaf on the same boughs: `share` of the cards (0 to 1) laid a second time from their own stalk, turned about the
 * upright and a little smaller, so that the crown fills and its outline stays. (The birches stood as poles with yellow
 * specks on them: a leaf picture is a sixth of its card, and there were 528 cards to a tree.)
 */
function thicken(g, quadsPerLeaf, share) {
  const n = 4 * quadsPerLeaf, leaves = g.pos.length / 3 / n, more = [];
  for (let l = 0; l < leaves; l++) if ((Math.sin(l * 12.9898) * 43758.5453) % 1 + 1 > 2 - share || ((Math.sin(l * 12.9898) * 43758.5453) % 1 + 1) % 1 < share) more.push(l);
  const total = leaves + more.length, pos = new Float32Array(total * n * 3), nrm = new Float32Array(pos.length), uv = new Float32Array(total * n * 2), idx = new Uint32Array(total * quadsPerLeaf * 6);
  pos.set(g.pos); nrm.set(g.nrm); uv.set(g.uv);
  more.forEach((l, k) => {
    const s0 = l * n, d0 = (leaves + k) * n, a = 1.2 + 1.9 * Math.abs(Math.sin(l * 7.31)), c = Math.cos(a) * 0.92, s = Math.sin(a) * 0.92;
    const o = [0, 1, 2].map((q) => (g.pos[(s0 + 1) * 3 + q] + g.pos[(s0 + 2) * 3 + q]) / 2);
    for (let v = 0; v < n; v++) {
      const i = (s0 + v) * 3, d = (d0 + v) * 3, x = g.pos[i] - o[0], z = g.pos[i + 2] - o[2];
      pos[d] = o[0] + x * c + z * s; pos[d + 1] = o[1] + (g.pos[i + 1] - o[1]) * 0.92; pos[d + 2] = o[2] - x * s + z * c;
      nrm.set(g.nrm.subarray(i, i + 3), d);
      uv.set(g.uv.subarray((s0 + v) * 2, (s0 + v) * 2 + 2), (d0 + v) * 2);
    }
  });
  for (let q = 0; q < total * quadsPerLeaf; q++) idx.set([0, 1, 2, 0, 2, 3].map((k) => q * 4 + k), q * 6);
  return { pos, nrm, uv, idx };
}

/**
 * A SPRUCE ENDS IN A POINT. As the library grows them the last two metres were as wide as they were high, and with the
 * trunk's own sprays standing out all round its top every spruce wore a ball on its head, which is all that is seen of a
 * wood from afar (2026-12-28). From two thirds up the boughs are drawn in to a spire, concave as a spruce's is, their
 * sprays growing smaller with them, and the trunk ends in a leader. The trunk is brought upright too: they swayed by two
 * metres in seventeen, and a spruce stands straight.
 */
const SPIRE = { from: 0.62, pow: 1.3, straight: 0.7 };
function spire(tree, bark, leaves, quadsPerLeaf, height) {
  const o = tree.options.branch, rings = o.sections[0] + 1, round = o.segments[0] + 1, P = bark.pos, axis = [];
  for (let r = 0; r < rings; r++) {
    const c = [0, 0, 0];
    for (let g = 0; g < round - 1; g++) for (let q = 0; q < 3; q++) c[q] += P[(r * round + g) * 3 + q] / (round - 1);
    axis.push(c);
  }
  const middle = (y) => {
    let i = 0;
    while (i < rings - 2 && axis[i + 1][1] < y) i++;
    const f = Math.max(0, Math.min(1, (y - axis[i][1]) / (axis[i + 1][1] - axis[i][1] || 1)));
    return [axis[i][0] + (axis[i + 1][0] - axis[i][0]) * f, axis[i][2] + (axis[i + 1][2] - axis[i][2]) * f];
  };
  const n = 4 * quadsPerLeaf, L = leaves.pos, count = L.length / 3 / n;
  const foot = (l) => [0, 1, 2].map((q) => (L[(l * n + 1) * 3 + q] + L[(l * n + 2) * 3 + q]) / 2);
  // how far the boughs reach where the spire begins: what it narrows from
  let reach = 0;
  for (let l = 0; l < count; l++) { const p = foot(l), a = middle(p[1]), d = Math.hypot(p[0] - a[0], p[2] - a[1]); if (Math.abs(p[1] / height - SPIRE.from) < 0.05) reach = Math.max(reach, d); }
  const wide = Array(41).fill(0);
  for (let l = 0; l < count; l++) { const p = foot(l), a = middle(p[1]), b = Math.min(40, Math.round((p[1] / height) * 40)); wide[b] = Math.max(wide[b], Math.hypot(p[0] - a[0], p[2] - a[1])); }
  const inBy = (y) => {
    const t = y / height;
    if (t <= SPIRE.from) return 1;
    const b = Math.min(39.99, t * 40), i = Math.floor(b), was = Math.max(0.05, Math.max(wide[i], wide[i + 1]));
    const now = reach * ((1 - Math.min(1, t)) / (1 - SPIRE.from)) ** SPIRE.pow;
    return Math.min(1, now / was);
  };
  const size = (y) => { const t = y / height; return t <= SPIRE.from ? 1 : 1 - 0.6 * ((t - SPIRE.from) / (1 - SPIRE.from)) ** 1.4; };
  const move = (p) => { const a = middle(p[1]), k = inBy(p[1]); return [a[0] * (1 - SPIRE.straight) + (p[0] - a[0]) * k, p[1], a[1] * (1 - SPIRE.straight) + (p[2] - a[1]) * k]; };
  const top = axis.at(-1), head = [top[0] * (1 - SPIRE.straight), top[1], top[2] * (1 - SPIRE.straight)];
  for (let i = 0; i < P.length; i += 3) {
    const a = middle(P[i + 1]), k = i / 3 < rings * round ? 1 : inBy(P[i + 1]);
    P[i] = a[0] * (1 - SPIRE.straight) + (P[i] - a[0]) * k;
    P[i + 2] = a[1] * (1 - SPIRE.straight) + (P[i + 2] - a[1]) * k;
  }
  for (let l = 0; l < count; l++) {
    const p = foot(l), at = move(p), k = size(p[1]);
    for (let v = 0; v < n; v++) for (let q = 0; q < 3; q++) L[(l * n + v) * 3 + q] = at[q] + (L[(l * n + v) * 3 + q] - p[q]) * k;
  }
  /** the leader: two crossed sprays standing on the trunk's end, long and narrow, up to the tree's own height */
  return (g, wideBy = 1) => {
    const y0 = head[1] - 0.25, h = (height - y0) / 0.94, w = h * 0.24 * wideBy, k = g.pos.length / 3, add = 8;
    const out = { pos: new Float32Array(g.pos.length + add * 3), nrm: new Float32Array(g.nrm.length + add * 3), uv: new Float32Array(g.uv.length + add * 2), idx: new Uint32Array(g.idx.length + 12) };
    for (const q of ['pos', 'nrm', 'uv', 'idx']) out[q].set(g[q]);
    for (let c = 0; c < 2; c++) {
      const dir = c ? [0.34, 0.94] : [0.94, -0.34];
      [[-1, 1], [-1, 0], [1, 0], [1, 1]].forEach(([x, y], v) => {
        const i = k + c * 4 + v;
        out.pos.set([head[0] + dir[0] * x * w, y0 + y * h, head[2] + dir[1] * x * w], i * 3);
        out.nrm.set([-dir[1] * 0.5, 0.7, dir[0] * 0.5], i * 3);
        out.uv.set([x > 0 ? 1 : 0, y], i * 2);
      });
      out.idx.set([0, 1, 2, 0, 2, 3].map((q) => k + c * 4 + q), g.idx.length + c * 6);
    }
    return out;
  };
}

/** the bark with `ratio` of its triangles */
async function lighterBark(bark, ratio, error) {
  const d = new Document();
  addMesh(d, d.createBuffer(), d.createScene(), 'bark', bark);
  await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error }));
  const p = d.getRoot().listMeshes()[0].listPrimitives()[0];
  return { pos: p.getAttribute('POSITION').getArray(), nrm: p.getAttribute('NORMAL').getArray(), uv: p.getAttribute('TEXCOORD_0').getArray(), idx: Uint32Array.from(p.getIndices().getArray()) };
}

function addMesh(doc, buffer, scene, name, g) {
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', acc('VEC3', g.pos))
    .setAttribute('NORMAL', acc('VEC3', g.nrm))
    .setAttribute('TEXCOORD_0', acc('VEC2', g.uv))
    .setIndices(acc('SCALAR', g.idx));
  const mesh = doc.createMesh(name).addPrimitive(prim);
  scene.addChild(doc.createNode(name).setMesh(mesh));
}

/** @param parts the meshes by name: what a tree is drawn with at one distance (and, with the lighter copy, what its shadow is drawn with) */
async function writeTree(file, parts) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
  for (const [name, g] of Object.entries(parts)) addMesh(doc, buffer, scene, name, g);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, doc);
}

const meta = {};
for (const [name, preset, seed, height, barkType, leafType] of VARIANTS) {
  const tree = new Tree();
  tree.loadPreset(preset);
  tree.options.seed = seed;
  tree.generate();
  const lg = tree.leavesMesh.geometry;
  lg.computeBoundingBox();
  const bb = lg.boundingBox;
  const scale = height / bb.max.y;
  const bark = geomArrays(tree.branchesMesh.geometry, scale);
  let leaves = geomArrays(lg, scale);
  const quadsPerLeaf = tree.options.leaves.billboard === 'double' ? 2 : 1;
  const leader = leafType === 'pine' ? spire(tree, bark, leaves, quadsPerLeaf, height) : (g) => g;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  leaves.pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  const center = [0, 1, 2].map((q) => (lo[q] + hi[q]) / 2);
  bendLeafNormals(leaves, center, 0.75);

  const more = MORE_LEAF[name.split('_')[0]] ?? 0;
  if (more) leaves = thicken(leaves, quadsPerLeaf, more);
  const cut = (g) => trim(g, OUTLINE[leafType]);
  // (thinned and grown before they are cut: both go by the card's own stalk edge)
  const leaves0 = cut(leader(leaves)), thinned = thinLeaves(leaves, quadsPerLeaf, 3, 1.55);
  // THE SHADOW'S OWN TREE: a shadow is drawn up to three times over, once for each of the sun's maps, and on the ground
  // a bough's outline is lost in the next one's. An eighth of the leaves, grown to cover for the rest, and the trunk and
  // main boughs.
  const shadeLeaves = cut(leader(thinLeaves(leaves, quadsPerLeaf, 7, 2.2), 1.2)), was1 = await lighterBark(bark, 0.18, 0.01), shadeBark = await lighterBark(bark, 0.05, 0.03);
  // (a pine's boughs are what it is seen by, and stay; a broadleaf's inner branches are behind its leaves, and a third of
  // the middle copy went on them: they go into leaf, card for triangle)
  const broad = leafType !== 'pine', bark1 = broad ? await lighterBark(bark, 0.08, 0.02) : was1;
  const leaves1 = cut(broad ? middleLeaves(leaves, quadsPerLeaf, center, Math.floor((was1.idx.length + thinned.idx.length - bark1.idx.length) / 6), 1.15) : leader(thinned, 1.1));
  await writeTree(path.join(OUT, `${name}.glb`), { bark, leaves: leaves0 });
  await writeTree(path.join(OUT, `${name}_lod1.glb`), { bark: bark1, leaves: leaves1, shade_bark: shadeBark, shade_leaves: shadeLeaves });
  const lod0Bark = bark.idx.length / 3, lod1Bark = bark1.idx.length / 3, shade = (shadeBark.idx.length + shadeLeaves.idx.length) / 3;

  const radius = Math.max(hi[0] - lo[0], hi[2] - lo[2]) * 0.5;
  // trunk radius at the base, for the physics collider
  let trunk = 0;
  for (let i = 0; i < bark.pos.length; i += 3) {
    if (bark.pos[i + 1] < 0.3) trunk = Math.max(trunk, Math.hypot(bark.pos[i], bark.pos[i + 2]));
  }
  meta[name] = {
    url: `assets/trees/${name}.glb`,
    lod1: `assets/trees/${name}_lod1.glb`,
    height,
    radius: +radius.toFixed(2),
    trunkRadius: +trunk.toFixed(3),
    center: center.map((v) => +v.toFixed(2)),
    bark: barkType,
    leaf: leafType,
    alphaTest: tree.options.leaves.alphaTest,
    tris: { lod0: lod0Bark + leaves0.idx.length / 3, lod1: lod1Bark + leaves1.idx.length / 3, shade },
  };
  console.log(`${name.padEnd(8)} ${preset.padEnd(13)} h=${height}m r=${radius.toFixed(1)}m trunk=${trunk.toFixed(2)}m tris lod0=${meta[name].tris.lod0} lod1=${meta[name].tris.lod1} shade=${shade}`);
}

// Leaf cards (RGBA) and birch bark, re-encoded as webp.
/** the aspen's leaves were photographed in October: brought back to the end of summer, green going gold at the edges of a spray, the yellowest still gold */
async function lateSummer(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), sat = hi ? (hi - lo) / hi : 0;
    if (sat < 0.25) continue;
    // (how far from yellow toward orange it was says how far from green toward gold it goes; brown twigs, dark and orange, stay)
    const hue = hi === r ? (60 * (g - b)) / (hi - lo) : 60 * (2 + (b - r) / (hi - lo)), leaf = Math.min(1, Math.max(0, (hi - 0.38) / 0.25));
    const h = hue + leaf * (Math.min(1, Math.max(0, (hue - 27) / 16)) * 30 + 16), v = hi * (1 - 0.3 * leaf), s = sat * (1 - 0.22 * leaf), f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    data[i] = f(5) * 255; data[i + 1] = f(3) * 255; data[i + 2] = f(1) * 255;
  }
  return sharp(data, { raw: info });
}
for (const leaf of ['pine', 'aspen', 'oak', 'ash']) {
  const file = leafFile(leaf);
  const { data, info } = await (leaf === 'aspen' ? await lateSummer(file) : sharp(file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // (aspen and oak were photographed on white, and each leaf kept a white rim of it: a birch far off was a cloud of pale
  // specks. A needle is hardly a pixel wide and never quite solid, so a pine keeps more of its own)
  bleed(data, info.width, leaf === 'pine' ? 130 : 235);
  await sharp(data, { raw: info }).webp({ quality: 90, alphaQuality: 100, exact: true }).toFile(path.join(OUT, `leaf_${leaf}.webp`));
}
for (const map of ['color', 'normal', 'roughness', 'ao']) {
  await sharp(path.join(EZ, 'bark', `birch_${map}_1k.jpg`)).webp({ quality: map === 'color' ? 88 : 76 }).toFile(path.join(OUT, `birch_${map}.webp`));
}

await fs.writeFile(path.join(OUT, 'trees.json'), JSON.stringify(meta, null, 1));
console.log('trees written to', OUT);
