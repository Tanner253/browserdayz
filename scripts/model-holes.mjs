// Where the walls of a model stand open (its windows and doorways), so that sashes can be hung in them: everything of it between two depths is
// drawn on a grid, and each hole's rectangle printed with how deep its rim goes. Made for the town house (`whole.sashes` in blueprints/homes.ts).
//   node scripts/model-holes.mjs public/assets/models/<id>.glb <x|z> <from> <to> [grid, 0.1: a picture; finer: the figures alone]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]); const tri = [];
for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const M = n.getWorldMatrix();
  for (const p of m.listPrimitives()) { const A = p.getAttribute('POSITION'), I = p.getIndices(), v = [0, 0, 0], P = [];
    for (let i = 0; i < A.getCount(); i++) { A.getElement(i, v); P.push([M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]]); }
    for (let i = 0; i < I.getCount(); i += 3) tri.push([P[I.getScalar(i)], P[I.getScalar(i + 1)], P[I.getScalar(i + 2)]]); } }
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of tri) for (const p of t) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
console.log('box', lo.map((x) => x.toFixed(2)), hi.map((x) => x.toFixed(2)), 'tris', tri.length);
const [axis, from, to] = [process.argv[3], +process.argv[4], +process.argv[5]]; // rays along axis from..to
const a = axis === 'x' ? 0 : 2, u = axis === 'x' ? 2 : 0, S = +(process.argv[6] ?? 0.1);
const nu = Math.ceil((hi[u] - lo[u]) / S), ny = Math.ceil((hi[1] - lo[1]) / S), G = Array.from({ length: ny }, () => new Uint8Array(nu)), near = G.map(() => new Float32Array(nu).fill(1e9)), deep = G.map(() => new Float32Array(nu).fill(-1e9));
for (const t of tri) { // triangles whose slab touches from..to, rasterised
  const am = Math.min(t[0][a], t[1][a], t[2][a]), aM = Math.max(t[0][a], t[1][a], t[2][a]); if (aM < from || am > to) continue;
  const U = t.map((p) => (p[u] - lo[u]) / S), Y = t.map((p) => (p[1] - lo[1]) / S), D = (U[1] - U[0]) * (Y[2] - Y[0]) - (U[2] - U[0]) * (Y[1] - Y[0]); if (Math.abs(D) < 1e-9) continue;
  for (let j = Math.max(0, Math.floor(Math.min(...Y))); j <= Math.min(ny - 1, Math.max(...Y)); j++) for (let i = Math.max(0, Math.floor(Math.min(...U))); i <= Math.min(nu - 1, Math.max(...U)); i++) {
    const px = i + 0.5, py = j + 0.5, b = ((px - U[0]) * (Y[2] - Y[0]) - (U[2] - U[0]) * (py - Y[0])) / D, c = ((U[1] - U[0]) * (py - Y[0]) - (px - U[0]) * (Y[1] - Y[0])) / D; if (b < 0 || c < 0 || b + c > 1) continue;
    const d = t[0][a] + b * (t[1][a] - t[0][a]) + c * (t[2][a] - t[0][a]); if (d >= from && d <= to) { G[j][i] = 1; near[j][i] = Math.min(near[j][i], d); deep[j][i] = Math.max(deep[j][i], d); } } }
if (S >= 0.1) for (let j = ny - 1; j >= 0; j--) console.log((lo[1] + (j + 0.5) * S).toFixed(1).padStart(5), Array.from(G[j], (v) => (v ? '#' : '.')).join(''));
// rectangles of holes not touching the grid's edge
const seen = Array.from({ length: ny }, () => new Uint8Array(nu));
for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) if (!G[j][i] && !seen[j][i]) { const q = [[j, i]]; seen[j][i] = 1; let j0 = j, j1 = j, i0 = i, i1 = i, n = 0, edge = false; while (q.length) { const [y, x] = q.pop(); n++; j0 = Math.min(j0, y); j1 = Math.max(j1, y); i0 = Math.min(i0, x); i1 = Math.max(i1, x); for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const Y = y + dy, X = x + dx; if (Y < 0 || X < 0 || Y >= ny || X >= nu) { edge = true; continue; } if (!G[Y][X] && !seen[Y][X]) { seen[Y][X] = 1; q.push([Y, X]); } } } if (n * S * S > 0.2 && !edge) { const y = (j0 + j1) >> 1, rim = [i0 - 2, i1 + 2].map((x) => `${near[y][x]?.toFixed(3)}..${deep[y][x]?.toFixed(3)}`); console.log('hole', axis === 'x' ? 'z' : 'x', (lo[u] + i0 * S).toFixed(3), (lo[u] + (i1 + 1) * S).toFixed(3), 'y', (lo[1] + j0 * S).toFixed(3), (lo[1] + (j1 + 1) * S).toFixed(3), 'full', (n / ((j1 - j0 + 1) * (i1 - i0 + 1))).toFixed(2), 'rim', ...rim); } }
