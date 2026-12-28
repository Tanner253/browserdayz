// Paint for the two guns that came without any (2026-12-27; the owner, on the guns as they came: "make sure to go over
// all weapons"). The short Kalashnikov came with its shading and its shape's fine detail but no colour, its wood one flat
// red whose place on that sheet was dropped on the way out of the maker's program; the double-barrel with one bare grey
// for steel and walnut alike. Each is painted on its own sheet, point by point, by where that point lies on the gun:
// wood from Poly Haven's scans (CC0) with its grain along the piece, steel blued, both worn pale along their outer edges
// and dark in their corners. No shape is changed.
//   node scripts/gun-paint.mjs [aks74u] [db12]      into <assets-src>/incoming/guns/<id>/<id>.glb; then packs.mjs, tier-now, lods, lean, lean-ktx
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const SRC = process.env.ASSETS_SRC ?? path.resolve('assets-src'), OUT = path.join(SRC, 'incoming/guns'), SCANS = path.join(SRC, 'incoming/polyhaven/textures');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), S = 2048;
const { sqrt, abs, min, max, hypot } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** the double-barrel's stock and its action are one piece in the download: how far (in its own points) a point lies in
 *  front of where the steel ends, which is behind the trigger in two scallops, a strap of it run back along the top */
const action = (q, n) => {
  const high = clamp((q[1] - 320) / 455), end = -2800 + 85 * abs(Math.sin(high * 2 * Math.PI)), strap = n[1] < -0.55 ? 62 - hypot(q[0] - 855, max(0, q[2] + 2560)) : -1e9;
  return max(end - q[2], q[2] < -2560 + 62 ? strap : -1e9);
};
const GUNS = {
  // laminated wood under an old varnish, orange as theirs is; its own shading and fine shape kept
  aks74u: { file: 'models/aks74u/scene.gltf', mesh: /^arms_aks74u/, unit: 1, layout: (name) => (/wood/.test(name) ? 'TEXCOORD_1' : 'TEXCOORD_0'), isWood: (name) => /wood/.test(name), wood: { scan: 'walnut_veneer', across: 1.8, turn: true, tint: [0.86, 0.5, 0.29], lift: 0.92, rough: 0.42 }, shade: 'aks74u_metallicRoughness.png', shape: 'aks74u_normal.png' },
  // an old lacquered walnut, and a deep blue
  db12: { file: 'models/shotgun_set/scene.gltf', mesh: /^Shotgun/, unit: 1.15 / 10098, layout: () => 'TEXCOORD_0', isWood: (name, piece) => piece.wood, steel: action, wood: { scan: 'lacquered_cherry_wood', across: 1, turn: false, tint: [1.55, 1.3, 1.1], lift: 1.25, rough: 0.46 } },
};

const scan = async (id, kind, size) => {
  const dir = path.join(SCANS, id), file = path.join(dir, `${kind}_${size}.jpg`);
  try { await fs.access(file); } catch {
    const get = async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'asset-pipeline/0.1' } }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
    const files = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, Buffer.from(await (await get(files[kind][size].jpg.url)).arrayBuffer()));
  }
  const { data, info } = await sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, n = info.channels;
  // (read between its points, wrapping round)
  return (u, v) => {
    const x = (((u % 1) + 1) % 1) * w, y = (((v % 1) + 1) % 1) * h, x0 = Math.floor(x) % w, y0 = Math.floor(y) % h, x1 = (x0 + 1) % w, y1 = (y0 + 1) % h, fx = x - Math.floor(x), fy = y - Math.floor(y), o = [];
    for (let c = 0; c < 3; c++) { const k = min(c, n - 1), at = (X, Y) => data[(Y * w + X) * n + k] / 255; o.push(mix(mix(at(x0, y0), at(x1, y0), fx), mix(at(x0, y1), at(x1, y1), fx), fy)); }
    return o;
  };
};
/** noise with no pattern to it, the same every run: a value for a place, smooth over `size` */
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const noise = (p, size) => {
  const q = p.map((v) => v / size), f = q.map(Math.floor), t = q.map((v, k) => { const d = v - f[k]; return d * d * (3 - 2 * d); }); let o = 0;
  for (let i = 0; i < 8; i++) o += hash(f[0] + (i & 1), f[1] + ((i >> 1) & 1), f[2] + (i >> 2)) * (i & 1 ? t[0] : 1 - t[0]) * ((i >> 1) & 1 ? t[1] : 1 - t[1]) * (i >> 2 ? t[2] : 1 - t[2]);
  return o;
};
const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); };

/** what of the sky each corner of the gun sees, by rays from it against the whole of it (a grid keeps it to seconds) */
function skyOf(P, N, T, reach) {
  const cell = reach / 3, G = new Map(), key = (a, b, c) => a * 73856093 ^ b * 19349663 ^ c * 83492791;
  T.forEach((t, i) => {
    const lo = [0, 1, 2].map((k) => Math.floor(min(...t.map((v) => P[v][k])) / cell)), hi = [0, 1, 2].map((k) => Math.floor(max(...t.map((v) => P[v][k])) / cell));
    for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const k = key(a, b, c); if (!G.has(k)) G.set(k, []); G.get(k).push(i); }
  });
  const E = T.map((t) => [P[t[0]], sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])]), RAYS = 40;
  const meets = (o, d) => {
    const seen = new Set();
    for (let s = 0; s <= reach; s += cell * 0.6) {
      const list = G.get(key(...[0, 1, 2].map((k) => Math.floor((o[k] + d[k] * s) / cell))));
      if (list) for (const i of list) {
        if (seen.has(i)) continue;
        seen.add(i);
        const [a, e1, e2] = E[i], h = cross(d, e2), det = dot(e1, h);
        if (abs(det) < 1e-14) continue;
        const q = sub(o, a), u = dot(q, h) / det;
        if (u < 0 || u > 1) continue;
        const r = cross(q, e1), v = dot(d, r) / det;
        if (v < 0 || u + v > 1) continue;
        const l = dot(e2, r) / det;
        if (l > reach * 0.004 && l < reach) return l / reach;
      }
    }
    return 1;
  };
  return P.map((p, i) => {
    const n = N[i], side = unit(cross(n, abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), other = cross(n, side), o = p.map((v, k) => v + n[k] * reach * 0.012);
    let open = 0;
    for (let r = 0; r < RAYS; r++) { const u = (r + 0.5) / RAYS, a = r * 2.39996, z = sqrt(1 - u), q = sqrt(u); open += meets(o, [0, 1, 2].map((k) => n[k] * z + side[k] * q * Math.cos(a) + other[k] * q * Math.sin(a))); }
    return open / RAYS;
  });
}

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(GUNS)) {
  const g = GUNS[id], doc = await io.read(path.join(SRC, g.file)), root = doc.getRoot(), picture = (name) => path.join(SRC, path.dirname(g.file), 'textures', name);
  const [wood, woodRough] = await Promise.all([scan(g.wood.scan, 'Diffuse', '4k'), scan(g.wood.scan, 'Rough', '2k')]);
  // the whole gun as one list of corners and triangles, in metres
  const P = [], N = [], UV = [], T = [], woody = [], prims = [];
  for (const m of root.listMeshes()) if (g.mesh.test(m.getName())) for (const p of m.listPrimitives()) {
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute(g.layout(m.getName())), I = p.getIndices().getArray(), at = P.length;
    // (the double-barrel's triangles are all wound against its own normals: drawn from both sides, as it is, its sunny side
    // was lit as its shaded one and the other way about)
    const [q0, q1, q2] = [0, 1, 2].map((k) => pos.getElement(I[k], []));
    if (dot(cross(sub(q1, q0), sub(q2, q0)), nor.getElement(I[0], [])) < 0) for (let t = 0; t < I.length; t += 3) [I[t + 1], I[t + 2]] = [I[t + 2], I[t + 1]];
    for (let i = 0; i < pos.getCount(); i++) { P.push(pos.getElement(i, []).map((v) => v * g.unit)); N.push(unit(nor.getElement(i, []))); UV.push(uv.getElement(i, [])); }
    const first = T.length;
    for (let t = 0; t < I.length; t += 3) T.push([at + I[t], at + I[t + 1], at + I[t + 2]]);
    prims.push({ name: m.getName(), p, uv, first, last: T.length });
  }
  // its loose pieces: what is one piece is of one stuff
  const weld = new Map(), W = P.map((p) => { const k = p.map((v) => Math.round(v * 2e5)).join(); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); }), up = [...Array(weld.size).keys()], top = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (const [a, b, c] of T) { up[top(W[b])] = top(W[a]); up[top(W[c])] = top(W[a]); }
  const pieces = new Map();
  T.forEach((t) => { const k = top(W[t[0]]), q = pieces.get(k) ?? { n: 0, lo: [9e9, 9e9, 9e9], hi: [-9e9, -9e9, -9e9] }; q.n++; for (const v of t) P[v].forEach((x, i) => { q.lo[i] = min(q.lo[i], x); q.hi[i] = max(q.hi[i], x); }); pieces.set(k, q); });
  if (id === 'db12') for (const q of pieces.values()) q.wood = q.n === 625 || q.n === 220;
  for (const pr of prims) for (let t = pr.first; t < pr.last; t++) woody[t] = g.isWood(pr.name, pieces.get(top(W[T[t][0]])));
  // the edges that stick out, which are what wears: each triangle's three sides, how sharp the fold over each is
  const face = T.map((t) => unit(cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])))), side = new Map();
  T.forEach((t, i) => [0, 1, 2].forEach((k) => { const a = W[t[k]], b = W[t[(k + 1) % 3]], e = a < b ? `${a}_${b}` : `${b}_${a}`; if (!side.has(e)) side.set(e, []); side.get(e).push(i); }));
  const out = T.map((t, i) => [0, 1, 2].map((k) => { const a = W[t[k]], b = W[t[(k + 1) % 3]], o = side.get(a < b ? `${a}_${b}` : `${b}_${a}`).find((x) => x !== i); if (o === undefined) return 0; const far = T[o].find((v) => W[v] !== a && W[v] !== b); if (far === undefined) return 0; const bend = 1 - dot(face[i], face[o]); return bend > 0.24 && dot(sub(P[far], P[t[k]]), face[i]) < 0 ? clamp(bend * 1.1) : 0; }));
  const sky = g.shade ? null : skyOf(P, N, T, 0.03);
  const shade = g.shade && (await sharp(picture(g.shade)).resize(S, S).removeAlpha().raw().toBuffer());
  const col = Buffer.alloc(S * S * 3), orm = Buffer.alloc(S * S * 3), done = new Uint8Array(S * S);
  // which way the grain of each wooden piece runs: along its longest side
  const grain = new Map([...pieces].map(([k, q]) => { const d = q.hi.map((v, i) => v - q.lo[i]); return [k, d.indexOf(max(...d))]; }));
  T.forEach((t, i) => {
    const [a, b, c] = t.map((v) => [(((UV[v][0] % 1) + 1) % 1 || (UV[v][0] > 0 && UV[v][0] % 1 === 0 ? 1 : 0)) * S, UV[v][1] * S]), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    // (a triangle laid over the sheet's edge by the wrap is one the sheet holds at its other side)
    if (abs(det) < 1e-9 || max(a[0], b[0], c[0]) - min(a[0], b[0], c[0]) > S * 0.6) return;
    const len = [0, 1, 2].map((k) => hypot(...sub(P[t[(k + 1) % 3]], P[t[k]]))), area = hypot(...cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]))), g3 = grain.get(top(W[t[0]]));
    for (let y = max(0, Math.floor(min(a[1], b[1], c[1])) - 1); y <= min(S - 1, Math.ceil(max(a[1], b[1], c[1])) + 1); y++) for (let x = max(0, Math.floor(min(a[0], b[0], c[0])) - 1); x <= min(S - 1, Math.ceil(max(a[0], b[0], c[0])) + 1); x++) {
      let v = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / det, w = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / det, u = 1 - v - w;
      const inside = u >= 0 && v >= 0 && w >= 0, slack = 1.5 / (sqrt(abs(det)) + 1), at = y * S + x;
      if (!inside && (min(u, v, w) < -slack || done[at])) continue;
      if (inside) done[at] = 2; else done[at] = 1;
      u = clamp(u); v = clamp(v); w = clamp(w);
      const p = [0, 1, 2].map((k) => P[t[0]][k] * u + P[t[1]][k] * v + P[t[2]][k] * w), n = unit([0, 1, 2].map((k) => N[t[0]][k] * u + N[t[1]][k] * v + N[t[2]][k] * w));
      // (how far this point is from each side of its triangle, metres: the side over from the corner whose share is nought)
      let edge = 0;
      [w, u, v].forEach((share, k) => { if (out[i][k]) edge = max(edge, out[i][k] * smooth(0.0011, 0, (share * area) / (len[k] || 1) - 0.0006 * noise(p, 0.004))); });
      const open = shade ? shade[at * 3] / 255 : sky[t[0]] * u + sky[t[1]] * v + sky[t[2]] * w, big = noise(p, 0.045), mid = noise(p, 0.009), fine = noise(p, 0.0016), ao = mix(0.5, 1, smooth(0.25, 0.95, open));
      const infront = woody[i] && g.steel && pieces.get(top(W[t[0]])).n === 625 ? g.steel(p.map((v2) => v2 / g.unit), n) : -1e9, seam = smooth(11, 3, abs(infront));
      let rgb, rough, metal;
      if (woody[i] && infront < 0) {
        const along = g3, rest = [0, 1, 2].filter((k) => k !== along), W2 = rest.map((k) => abs(n[k]) ** 3 + 1e-6), sum = W2[0] + W2[1];
        const read = (f) => rest.reduce((o, k, q) => { const l = p[along] / g.wood.across, s = (p[rest[1 - q]] + 0.37 * q) / g.wood.across, r = g.wood.turn ? f(s, l) : f(l, s); return o.map((x2, z) => x2 + (r[z] * W2[q]) / sum); }, [0, 0, 0]);
        // (handled dark where hands go, rubbed pale along the edges, a dent here and there)
        const base = read(wood), hand = mix(0.72, 1.06, big), dent = fine > 0.9 && mid > 0.62 ? 0.7 : 1, rub = edge * mix(0.35, 1, mid);
        rgb = base.map((v2, k) => mix(clamp(v2 * g.wood.tint[k] * g.wood.lift * hand * dent), [0.62, 0.45, 0.29][k], rub * 0.55) * ao);
        rough = clamp(mix(g.wood.rough, read(woodRough)[0], 0.35) + (1 - big) * 0.14 + rub * 0.25);
        metal = 0;
      } else {
        // blued steel, gone brown and thin where it is handled, bare along its edges
        const thin = smooth(0.58, 0.86, big) * 0.35, scratch = fine > 0.86 ? (fine - 0.86) * 2.2 * mid : 0, bare = clamp(edge * smooth(0.18, 0.75, mid) + scratch), blue = [0.155, 0.162, 0.178], brown = [0.235, 0.215, 0.195];
        rgb = blue.map((v2, k) => mix(mix(v2, brown[k], thin) * mix(0.94, 1.06, mid), [0.56, 0.55, 0.53][k], bare * 0.55) * mix(0.72, 1, ao));
        rough = clamp(mix(0.39, 0.46, mid) + thin * 0.08 - bare * 0.08);
        metal = 1;
      }
      // (the hair of shadow where wood is let in to steel)
      for (let k = 0; k < 3; k++) col[at * 3 + k] = Math.round(clamp(rgb[k] * (1 - 0.8 * seam)) * 255);
      orm[at * 3] = Math.round(ao * 255); orm[at * 3 + 1] = Math.round(rough * 255); orm[at * 3 + 2] = metal * 255;
    }
  });
  // (what lies between the pieces of the sheet takes the colour beside it, or the smaller copies draw it in as seams)
  const fill = async (buf) => { let live = Uint8Array.from(done, (v) => (v ? 1 : 0)); for (let r = 0; r < 12; r++) { const next = live.slice(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const at = y * S + x; if (live[at]) continue; const from = [at - 1, at + 1, at - S, at + S].find((q, k) => (k > 1 || (k ? x < S - 1 : x > 0)) && q >= 0 && q < S * S && live[q]); if (from === undefined) continue; for (let k = 0; k < 3; k++) buf[at * 3 + k] = buf[from * 3 + k]; next[at] = 1; } live = next; } return sharp(buf, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer(); };
  const tex = async (name, buf) => doc.createTexture(name).setImage(await buf).setMimeType('image/png');
  const colour = await tex(`${id}_paint`, fill(col)), stuff = await tex(`${id}_stuff`, fill(orm)), mat = doc.createMaterial(id).setDoubleSided(true).setBaseColorTexture(colour).setMetallicRoughnessTexture(stuff).setOcclusionTexture(stuff).setMetallicFactor(1).setRoughnessFactor(1);
  if (g.shape) mat.setNormalTexture(await tex(`${id}_shape`, sharp(picture(g.shape)).resize({ width: S, withoutEnlargement: true }).png().toBuffer()));
  for (const { p, uv } of prims) {
    p.setMaterial(mat).setAttribute('TEXCOORD_0', uv);
    if (p.getAttribute('TEXCOORD_1')) p.setAttribute('TEXCOORD_1', null);
  }
  // (a folder each: the pack step keeps its notes on a gun by the folder)
  await fs.mkdir(path.join(OUT, id), { recursive: true });
  await io.write(path.join(OUT, id, `${id}.glb`), doc);
  await fs.writeFile(path.join(OUT, id, `${id}_paint.png`), Buffer.from(colour.getImage()));
  console.log(id, T.length, 'triangles painted,', woody.filter(Boolean).length, 'of wood; pieces', pieces.size);
}
