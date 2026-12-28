// Faces of the buildings that lie in one plane, one over the other, both looking the same way, in two paints: which of
// them is in front changes from frame to frame, and the wall flickers as somebody walks by. Counted from the shapes, so
// no picture and no graphics card is needed (src/dev/flicker.ts counts the same from the plan, with no browser at all). Run in the page:
//   PLAY_NOWAIT=1 PLAY_GL=swiftshader node assets-src/_wf/me/play.mjs scripts/look/flicker.js <out dir> 640 360 "http://127.0.0.1:5173/zona?server=http://127.0.0.1:9&quick"
const NEAR = 0.0025, LEAST = 0.02;
for (let k = 0; k < 1800 && !(window.__game?.s?.world && window.__game.started !== undefined && window.T); k++) await new Promise((r) => setTimeout(r, 200));
const g = window.__game, B = g.s.world.buildings, planes = new Map(), t0 = performance.now();
let read = 0;
const at = (x, y, z) => {
  let best = null, bd = 1e9;
  for (const b of B) { const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }
  return bd < 30 ? best : null;
};
const M = g.s.r.camera.matrixWorld.clone(), V3 = g.s.r.camera.position.constructor;
g.s.r.scene.traverse((m) => {
  if (!m.isMesh || !/^building( parts)?:/.test(m.name) || m.material?.polygonOffset || m.material?.transparent) return;
  const P = m.geometry.getAttribute('position'), I = m.geometry.index;
  if (P.isInterleavedBufferAttribute) return;
  // (a batch: each of its parts where it is stood; anything else as it lies)
  if (m.isBatchedMesh) for (let i = 0; i < m._instanceInfo.length; i++) {
    const one = m._instanceInfo[i]; if (!one.active) continue;
    const r = m._geometryInfo[one.geometryIndex];
    lay(m, P, I, r.start, r.count, m.getMatrixAt(i, M));
  } else if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) (m.getMatrixAt(i, M), lay(m, P, I, 0, I ? I.count : P.count, M.premultiply(m.matrixWorld)));
  else lay(m, P, I, 0, I ? I.count : P.count, m.matrixWorld);
});
function lay(m, P, I, from, count, M) {
  const a = new Float64Array(9), v = new V3();
  for (let i = from; i + 2 < from + count; i += 3) {
    for (let k = 0; k < 3; k++) v.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(M).toArray(a, k * 3);
    const p = 0, q = 3, r = 6;
    const ux = a[q] - a[p], uy = a[q + 1] - a[p + 1], uz = a[q + 2] - a[p + 2], vx = a[r] - a[p], vy = a[r + 1] - a[p + 1], vz = a[r + 2] - a[p + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l / 2 < LEAST / 2) continue;
    nx /= l; ny /= l; nz /= l; read++;
    // (measured from a point close by: a thin face's own way is a hair out, and two kilometres from the map's middle that
    // hair was a metre: half the pairs it named were faces side by side)
    const gx = Math.round(a[p] / 24) * 24, gz = Math.round(a[p + 2] / 24) * 24, x = (a[p] + a[q] + a[r]) / 3, z = (a[p + 2] + a[q + 2] + a[r + 2]) / 3;
    const key = `${Math.round(nx * 200)},${Math.round(ny * 200)},${Math.round(nz * 200)},${gx},${gz}`;
    for (const o of [p, q, r]) (a[o] -= gx), (a[o + 2] -= gz);
    const d = nx * a[p] + ny * a[p + 1] + nz * a[p + 2], w = Math.abs(ny) > 0.7 ? 1 : 0;
    const e1 = w ? [1, 0, 0] : [-nz / Math.hypot(nx, nz), 0, nx / Math.hypot(nx, nz)], e2 = [ny * e1[2] - nz * e1[1], nz * e1[0] - nx * e1[2], nx * e1[1] - ny * e1[0]];
    const flat = [p, q, r].map((o) => [a[o] * e1[0] + a[o + 1] * e1[1] + a[o + 2] * e1[2], a[o] * e2[0] + a[o + 1] * e2[1] + a[o + 2] * e2[2]]);
    let list = planes.get(key); if (!list) planes.set(key, (list = []));
    list.push({ d, flat, paint: m.name.replace(/^building( parts)?:/, ''), x, y: (a[p + 1] + a[q + 1] + a[r + 1]) / 3, z, lo: [Math.min(...flat.map((f) => f[0])), Math.min(...flat.map((f) => f[1]))], hi: [Math.max(...flat.map((f) => f[0])), Math.max(...flat.map((f) => f[1]))] });
  }
}
/** how much of one triangle lies over another, m² */
const over = (A, C) => {
  let poly = A; const s = Math.sign((C[1][0] - C[0][0]) * (C[2][1] - C[0][1]) - (C[1][1] - C[0][1]) * (C[2][0] - C[0][0]));
  for (let i = 0; i < 3 && poly.length; i++) {
    const [x0, y0] = C[i], [x1, y1] = C[(i + 1) % 3], side = ([x, y]) => s * ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)), out = [];
    for (let k = 0; k < poly.length; k++) {
      const u = poly[k], v = poly[(k + 1) % poly.length], a = side(u), b = side(v);
      if (a >= 0) out.push(u);
      if (a * b < 0) { const t = a / (a - b); out.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); }
    }
    poly = out;
  }
  let sum = 0;
  for (let k = 0; k < poly.length; k++) { const u = poly[k], v = poly[(k + 1) % poly.length]; sum += u[0] * v[1] - v[0] * u[1]; }
  return Math.abs(sum) / 2;
};
const found = new Map();
for (const list of planes.values()) {
  list.sort((p, q) => p.d - q.d);
  for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length && list[k].d - list[i].d < NEAR; k++) {
    const p = list[i], q = list[k];
    if (p.paint === q.paint || p.lo[0] >= q.hi[0] || q.lo[0] >= p.hi[0] || p.lo[1] >= q.hi[1] || q.lo[1] >= p.hi[1]) continue;
    const m2 = over(p.flat, q.flat);
    if (m2 < 0.004) continue;
    const b = at(p.x, p.y, p.z), key = `${b?.type ?? 'nowhere'} · ${[p.paint, q.paint].sort().join(' / ')}`;
    const f = found.get(key) ?? { m2: 0, n: 0, in: new Set(), at: null, big: 0 };
    f.m2 += m2; f.n++; if (b) f.in.add(b);
    if (m2 > f.big) { f.big = m2; f.at = [p.x.toFixed(1), (p.y - (b?.floorY ?? 0)).toFixed(2), p.z.toFixed(1)].join(' '); }
    found.set(key, f);
  }
}
const lines = [...found].sort((a, b) => b[1].m2 - a[1].m2).map(([k, f]) => `${f.m2.toFixed(2).padStart(8)} m² in ${String(f.in.size).padStart(3)} houses  ${k}   (at ${f.at}, over its floor)`);
return [`${read} faces of ${B.length} buildings, ${Math.round(performance.now() - t0)} ms; ${lines.length} pairs of paints fight`, ...lines.slice(0, 80)].join('\n');
