// What lies strewn over the ground (src/world/strewn.ts): small stones, desert bushes, tufts, dead sticks, all Poly
// Haven's scans (CC0), made ready as one file of shapes and two sheets of pictures:   node scripts/strewn.mjs
//   assets-src/strewn/kits/*.glb   each scan cut into its parts, each part at four sizes (.0 the finest), metres
//   -> public/assets/strewn/kit.bin, stone_c/_n.webp, plant_c/_n.webp, card_c/_a/_n.webp, strewn.json
// The pictures of one sort of thing share a sheet, so that everything of a sort is one material and one drawing.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

const SRC = process.env.ASSETS_SRC ?? 'assets-src', KITS = path.join(SRC, 'strewn/kits'), SCANS = path.join(SRC, 'strewn/tex'), OUT = 'public/assets/strewn';
/** which picture each scan is painted with, and where in its sheet it is: column, row */
const SHEETS = {
  stone: { cell: 1024, cols: 2, rows: 1, of: { namaqualand_stones_01: [0, 0], namaqualand_rocks_01: [1, 0] } },
  plant: { cell: 768, cols: 4, rows: 2, of: { searsia_lucida: [0, 0], wild_rooibos_bush: [1, 0], othonna_cerarioides: [2, 0], grass_medium_01: [0, 1], dry_branches_medium_01: [1, 1], dead_quiver_branch_01: [2, 1], grass_medium_02: [3, 0] } },
};
/** (a scan's leaves and twigs are painted from its one picture, and the second rocks from the first's) */
const PAINTED = (m) => (m === 'namaqualand_rocks_02' ? 'namaqualand_rocks_01' : m.replace(/_(leaves|twigs)$/, ''));
/** the parts that are used, by sort */
const PARTS = {
  pebble: ['namaqualand_stones_01', /stones_01_[a-e]$/],
  rock: ['namaqualand_rocks_01', /rocks_0[12]_[a-d]$/],
  bush: ['searsia_lucida', /lucida_[e-g]$/, 'wild_rooibos_bush', /bush_[a-e]$/, 'othonna_cerarioides', /ides_[d-g]$/],
  tuft: ['grass_tuft', /tuft_(round|open|patch|spray)$/],
  stick: ['dry_branches_medium_01', /_01_[abc]$/, 'dead_quiver_branch_01', /_01$/],
};
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(OUT, { recursive: true });

const index = { parts: [], cards: null }, chunks = [];
let at = 0;
const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = at; chunks.push(b); at += b.length; const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; } return o; };
for (const [sort, list] of Object.entries(PARTS)) for (let k = 0; k < list.length; k += 2) {
  const doc = await io.read(path.join(KITS, `${list[k]}.glb`));
  await doc.transform(dequantize());
  const parts = new Map();
  for (const nd of doc.getRoot().listNodes()) {
    const m = nd.getMesh(), q = /^(.*)\.(\d)$/.exec(nd.getName());
    if (!m || !q || !list[k + 1].test(q[1])) continue;
    // (the finest of each, up to 26,000 triangles, is for a scan held in the hand)
    if (q[2] !== '0') (parts.get(q[1]) ?? parts.set(q[1], []).get(q[1]))[+q[2] - 1] = [m, nd.getWorldMatrix()];
  }
  if (!parts.size) throw new Error(`${list[k]}: none of its parts is called ${list[k + 1]}`);
  for (const [name, lods] of parts) {
    const e = { sort, name, r: 0, h: 0, lods: [] };
    for (const [m, w] of lods) {
      const P = [], N = [], U = [], I = [];
      for (const p of m.listPrimitives()) {
        const mat = PAINTED(p.getMaterial()?.getName() ?? ''), sheet = Object.values(SHEETS).find((s) => s.of[mat]);
        if (!sheet) throw new Error(`${name}: painted with ${mat}, which is on no sheet`);
        const [cx, cy] = sheet.of[mat], base = P.length / 3, a = p.getAttribute('POSITION'), n = p.getAttribute('NORMAL'), u = p.getAttribute('TEXCOORD_0'), v = [0, 0, 0];
        for (let i = 0; i < a.getCount(); i++) {
          a.getElement(i, v);
          const x = w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12], y = w[1] * v[0] + w[5] * v[1] + w[9] * v[2] + w[13], z = w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14];
          P.push(x, y, z);
          n.getElement(i, v);
          N.push(...v);
          u.getElement(i, v);
          // (a hair in from the cell's edge: the smaller copies of a sheet mix what lies side by side)
          const f = (t) => 0.004 + 0.992 * Math.min(1, Math.max(0, t));
          U.push((cx + f(v[0])) / sheet.cols, (cy + f(v[1])) / sheet.rows);
        }
        for (const i of p.getIndices().getArray()) I.push(base + i);
      }
      if (!e.r) for (let i = 0; i < P.length; i += 3) { e.r = Math.max(e.r, Math.abs(P[i]), Math.abs(P[i + 1]), Math.abs(P[i + 2])); e.h = Math.max(e.h, P[i + 1]); }
      const q = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
      e.lods.push({ n: P.length / 3, i: I.length, p: put(Int16Array.from(P, (x) => q(x / (e.r * 1.3)))), m: put(Int8Array.from(N, (x) => Math.round(x * 127))), u: put(Uint16Array.from(U, (x) => Math.round(x * 65535))), x: put(Uint16Array.from(I)) });
    }
    e.r = +e.r.toFixed(4); e.h = +e.h.toFixed(4);
    index.parts.push(e);
  }
}

/** a scan's own pictures: colour (with its cut-out, if it has one) and relief */
const find = (id, what) => { const d = path.join(SCANS, id), f = fs.readdirSync(d).find((x) => x.includes(what)); return f && path.join(d, f); };
for (const [name, s] of Object.entries(SHEETS)) {
  const C = [], N = [];
  for (const [id, [cx, cy]] of Object.entries(s.of)) {
    const alpha = find(id, '_alpha'), size = s.cell;
    let c = await sharp(find(id, '_diff')).resize(size, size).removeAlpha().raw().toBuffer();
    const a = alpha ? await sharp(alpha).resize(size, size).greyscale().raw().toBuffer() : Buffer.alloc(size * size, 255);
    if (alpha) c = spread(c, a, size); // (what is cut away takes the colour of the leaf beside it, or every edge is drawn with a dark rim)
    const rgba = Buffer.alloc(size * size * 4);
    for (let i = 0; i < size * size; i++) { rgba[i * 4] = c[i * 3]; rgba[i * 4 + 1] = c[i * 3 + 1]; rgba[i * 4 + 2] = c[i * 3 + 2]; rgba[i * 4 + 3] = a[i]; }
    C.push({ input: rgba, raw: { width: size, height: size, channels: 4 }, left: cx * size, top: cy * size });
    N.push({ input: await sharp(find(id, '_nor')).resize(size / 2, size / 2).removeAlpha().raw().toBuffer(), raw: { width: size / 2, height: size / 2, channels: 3 }, left: (cx * size) / 2, top: (cy * size) / 2 });
  }
  const w = s.cols * s.cell, h = s.rows * s.cell, leafy = name === 'plant';
  // (laid in by hand: sharp's own way of putting a picture in place, holes and all, empties the rest of the sheet)
  const sheet = Buffer.alloc(w * h * 3);
  for (const { input, left, top } of C) for (let y = 0; y < s.cell; y++) for (let x = 0; x < s.cell; x++) for (let k = 0; k < 3; k++) sheet[((top + y) * w + left + x) * 3 + k] = input[(y * s.cell + x) * 4 + k];
  await sharp(sheet, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 84 }).toFile(`${OUT}/${name}_c.webp`);
  if (leafy) {
    // (its cut-outs a sheet of their own: a picture with holes loses its colour where the page takes it apart)
    const cut = Buffer.alloc(w * h);
    for (const { input, left, top } of C) for (let y = 0; y < s.cell; y++) for (let x = 0; x < s.cell; x++) cut[(top + y) * w + left + x] = input[(y * s.cell + x) * 4 + 3];
    await sharp(cut, { raw: { width: w, height: h, channels: 1 } }).webp({ quality: 80 }).toFile(`${OUT}/${name}_a.webp`);
  }
  // (leaves have none: their own turning is relief enough)
  if (!leafy) await sharp({ create: { width: w / 2, height: h / 2, channels: 3, background: { r: 128, g: 128, b: 255 } } }).composite(N).webp({ quality: 84 }).toFile(`${OUT}/${name}_n.webp`);
}
function spread(c, a, size) {
  const out = Buffer.from(c), done = Uint8Array.from(a, (v) => (v > 100 ? 1 : 0));
  let edge = [];
  for (let i = 0; i < done.length; i++) if (done[i]) edge.push(i);
  while (edge.length) {
    const next = [];
    for (const i of edge) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i % size) + dx, y = ((i / size) | 0) + dy, j = y * size + x;
      if (x < 0 || y < 0 || x >= size || y >= size || done[j]) continue;
      done[j] = 1; out[j * 3] = out[i * 3]; out[j * 3 + 1] = out[i * 3 + 1]; out[j * 3 + 2] = out[i * 3 + 2];
      next.push(j);
    }
    edge = next;
  }
  return out;
}

// the bushes and tufts far off: a photograph of each from four sides, a row of a sheet (as the demo's tools/cards.mjs took them)
{
  const sheet = JSON.parse(fs.readFileSync(path.join(SRC, 'strewn/cards.json'), 'utf8')), CELL = 128, used = index.parts.filter((p) => p.sort !== 'pebble' && p.sort !== 'rock');
  const rows = used.map((p) => sheet.list.findIndex(([, part]) => part === p.name));
  const COLS = 16, R = Math.ceil(used.length / 4);
  index.cards = { cols: COLS, rows: R };
  used.forEach((p, i) => { if (rows[i] >= 0) p.card = [i, sheet.list[rows[i]][2], sheet.list[rows[i]][3]]; });
  for (const k of ['c', 'a', 'n']) {
    const src = path.join(SRC, `strewn/cards.${k}.webp`), { width } = await sharp(src).metadata(), cell = width / sheet.cols;
    const bits = [];
    for (let i = 0; i < used.length; i++) if (rows[i] >= 0) bits.push({ input: await sharp(src).extract({ left: (rows[i] % 4) * 4 * cell, top: Math.floor(rows[i] / 4) * cell, width: 4 * cell, height: cell }).png().toBuffer(), left: (i % 4) * 4 * cell, top: Math.floor(i / 4) * cell });
    await sharp({ create: { width: COLS * cell, height: R * cell, channels: 3, background: k === 'n' ? { r: 128, g: 128, b: 255 } : { r: 0, g: 0, b: 0 } } }).composite(bits).webp({ quality: 84 }).toFile(`${OUT}/card_${k}.webp`);
  }
}
fs.writeFileSync(`${OUT}/kit.bin`, Buffer.concat(chunks));
fs.writeFileSync(`${OUT}/strewn.json`, JSON.stringify(index));
for (const f of fs.readdirSync(OUT)) console.log(f, Math.round(fs.statSync(path.join(OUT, f)).size / 1024), 'KB');
console.log(index.parts.map((p) => `${p.sort} ${p.name} r ${p.r} h ${p.h} ${p.lods.map((l) => l.i / 3).join('/')}${p.card ? ' card' : ''}`).join('\n'));
