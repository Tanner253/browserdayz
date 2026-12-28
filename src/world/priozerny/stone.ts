// PRIOZERNY's stone and iron out of doors (2026-12-28): the embankment's quay with its rail, the flights of steps
// between the city's levels, the walls that hold its banks, the dry fountain and the stele on the square, the shelters
// at the bus stops, the works' chimney. Each is drawn and stops a body where it stands, down into the ground it stands in.

import * as THREE from 'three';
import { physics } from '../../core/physics';
import type { TallStack } from '../../sim/ladders';
import { FOUNTAIN, QUAY, RETAIN, SHELTERS, STACK, STELE } from '../../sim/priozerny';
import { LAKE, STEPS, STREETS, streetAt } from '../../sim/priozerny-ground';
import { gallery, stackSolid } from '../stack-gallery';
import { mark } from './marks';
import { type Laid, type Stock, die, frame, solid, solidSlab, spot } from './mesher';
import { fine, type Height } from './streets';

/** a rail of pipe on posts from one spot to another, at the heights given: two bars; it stops a body, not a shot. Here and there a bar is bent down */
export function rail(iron: Laid, a: THREE.Vector3, b: THREE.Vector3, high = 1.0) {
  const d = b.clone().sub(a), flat = Math.hypot(d.x, d.z), L = d.length(), rot = Math.atan2(d.x, d.z), pitch = -Math.atan2(d.y, flat), n = Math.max(1, Math.round(flat / 2)), up = (t: number, h: number) => ({ x: a.x + d.x * t, y: a.y + d.y * t + h, z: a.z + d.z * t });
  for (let k = 0; k < n; k++) for (const h of [high, high * 0.52]) {
    const r = die(a.x + k, a.z, h);
    if (r < 0.05) iron.pipe(up(k / n, h), up((k + 0.8) / n, h * 0.2), 0.024); else iron.pipe(up(k / n, h), up((k + 1) / n, h), 0.026);
  }
  for (let k = 0; k <= n; k++) iron.pipe(up(k / n, -0.12), up(k / n, high), 0.032);
  solid(0.04, high / 2, L / 2, frame((a.x + b.x) / 2, (a.y + b.y) / 2 + high / 2, (a.z + b.z) / 2, rot, pitch), 'metal');
}

/** the quay: a wall of cast concrete standing in the lake's edge, a strip of it to walk on, a coping, iron rings and a rail with ways through where the jetties leave it */
export function quay(st: Stock) {
  const cast = st.big('wall_concrete'), iron = st.of('steel', 'upper'), top = LAKE + 1.05, foot = LAKE - 4.5, wide = 3.4;
  QUAY.line.slice(0, -1).forEach(([ax, az], i) => {
    const [bx, bz] = QUAY.line[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, rot = Math.atan2(ux, uz);
    // (inland is to the line's right: it is told from the south)
    const nx = -uz, nz = ux, mx = (ax + bx) / 2, mz = (az + bz) / 2, hy = (top - foot) / 2, long = L / 2 + 0.35;
    const m = frame(mx + (nx * wide) / 2, foot + hy, mz + (nz * wide) / 2, rot), c = frame(mx + nx * 0.18, top + 0.09, mz + nz * 0.18, rot);
    cast.box(wide / 2, hy, long, m, '-y'); solid(wide / 2, hy, long, m);
    cast.box(0.3, 0.09, long, c, '-y'); solid(0.3, 0.09, long, c);
    // piers down the water side where one casting meets the next, a ring to tie up to between them, the lake's own green line
    const face = frame(ax, 0, az, rot + (nx * Math.cos(rot) - nz * Math.sin(rot) > 0 ? -Math.PI / 2 : Math.PI / 2));
    for (let d = 3; d < L; d += 6) {
      cast.box(0.05, hy - 0.1, 0.16, frame(ax + ux * d - nx * 0.05, foot + hy - 0.1, az + uz * d - nz * 0.05, rot), '-y');
      iron.take(new THREE.TorusGeometry(0.16, 0.025, 6, 14), frame(ax + ux * (d + 1.4) - nx * 0.05, top - 0.42, az + uz * (d + 1.4) - nz * 0.05, rot + Math.PI / 2));
      const e = spot(face, d, 0, 0).distanceTo(new THREE.Vector3(ax + ux * d, 0, az + uz * d)) < 0.1 ? 1 : -1;
      mark(face, Math.min(e * (d - 3), e * (d + 3)), Math.max(e * (d - 3), e * (d + 3)), top - 1.5, top - 0.02, die(d, i) < 0.5 ? 'damp0' : 'damp1', 0.9, 0.02);
    }
    let from = 0;
    const gates = QUAY.gates.map(([x, z]) => ({ s: (x - ax) * ux + (z - az) * uz, d: Math.abs((x - ax) * -uz + (z - az) * ux) })).filter((g) => g.s > 0 && g.s < L && g.d < 4).map((g) => g.s).sort((p, q) => p - q);
    for (const g of [...gates, L + 1.5]) {
      const to = Math.min(L, g - 1.5), y = top + 0.18, p = (s: number) => new THREE.Vector3(ax + ux * s + nx * 0.18, y, az + uz * s + nz * 0.18);
      if (to - from > 1) rail(iron, p(from), p(to), 0.92);
      from = g + 1.5;
    }
  });
}

/** the flights of steps: the treads as they are seen, a slope under them a body goes up, a wall either side down to the ground, a rail on it */
export function flights(st: Stock, H: Height) {
  for (const f of STEPS) {
    const ex = f.head[0] - f.foot[0], ez = f.head[1] - f.foot[1], L = Math.hypot(ex, ez), rise = f.head[2] - f.foot[2], n = Math.max(1, Math.round(rise / 0.165)), run = L / n, ux = ex / L, uz = ez / L, rot = Math.atan2(ux, uz), pitch = Math.atan2(rise, L), len = Math.hypot(L, rise);
    const cast = st.at('wall_concrete', f.foot[0], f.foot[1]), iron = st.at('steel', f.foot[0], f.foot[1]), at = (s: number, o: number, y: number) => new THREE.Vector3(f.foot[0] + ux * s + uz * o, y, f.foot[1] + uz * s - ux * o);
    for (let k = 0; k < n; k++) {
      const p = at((k + 0.5) * run, 0, f.foot[2] + ((k + 1) * rise) / n - 0.24), r = die(k, rise);
      // (an edge gone here and there)
      cast.box(f.w / 2, 0.24, run / 2 + 0.015, frame(p.x, p.y, p.z, rot), '-y');
      if (r < 0.2) st.at('concrete', p.x, p.z).box(0.16 + r, 0.05, 0.11, frame(...at((k + 0.1) * run, (r - 0.1) * 8, p.y + 0.02).toArray(), rot + r * 9, 0, 0.1), '-y');
    }
    // (what a body walks on is one slope through the treads' middles, thick enough that nobody falls through it)
    solid(f.w / 2, 0.4, len / 2 + 0.1, frame(f.foot[0] + ex / 2, f.foot[2] + rise / 2 + 0.08 - 0.4 / Math.cos(pitch), f.foot[1] + ez / 2, rot, -pitch));
    if (rise < 1) continue;
    for (const s of [-1, 1]) {
      const o = s * (f.w / 2 + 0.17), q = Math.max(1, Math.round(L / 1.6));
      for (let k = 0; k < q; k++) {
        const p = at(((k + 0.5) * L) / q, o, 0), top = f.foot[2] + ((k + 0.5) * rise) / q + 0.32, foot = Math.min(H(p.x, p.z), top - 0.8) - 0.7, m = frame(p.x, (top + foot) / 2, p.z, rot);
        cast.box(0.17, (top - foot) / 2, L / q / 2 + 0.004, m, '-y'); solid(0.17, (top - foot) / 2, L / q / 2, m);
      }
      if (rise > 2.5) rail(iron, at(0.4, o, f.foot[2] + 0.42), at(L - 0.4, o, f.head[2] + 0.1), 0.78);
    }
    // (a landing's slab at the head and at the foot)
    for (const [s, y] of [[L + 0.9, f.head[2]], [-0.9, f.foot[2]]] as const) {
      const p = at(s, 0, 0), m = frame(p.x, Math.max(y, H(p.x, p.z)) - 0.22, p.z, rot);
      cast.box(f.w / 2 + 0.34, 0.24, 0.95, m, '-y'); solid(f.w / 2 + 0.34, 0.24, 0.95, m);
    }
    // (and where it comes out on more than that: cast down to the ground, a rail along what is open to the drop)
    for (const [x0, z0, x1, z1] of f.landing ?? []) {
      const m = frame(0, 0, 0, 0), y = f.head[2], foot = Math.min(H(x0, z0), H(x1, z0), H(x0, z1), H(x1, z1), y - 0.4) - 0.7;
      cast.slab(m, x0, x1, foot, y, z0, z1, '-y'); solidSlab(m, x0, x1, foot, y, z0, z1);
      const e = 0.1, c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector3(x + (x < (x0 + x1) / 2 ? e : -e), y + 0.02, z + (z < (z0 + z1) / 2 ? e : -e)));
      c.forEach((a, k) => {
        const b = c[(k + 1) % 4], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, ox = Math.sign(Math.round(mx - (x0 + x1) / 2)), oz = Math.sign(Math.round(mz - (z0 + z1) / 2));
        const px = mx + ox * 0.9, pz = mz + oz * 0.9, on = Math.abs((px - f.head[0]) * uz - (pz - f.head[1]) * ux) < f.w / 2 && (px - f.head[0]) * ux + (pz - f.head[1]) * uz < 0.95;
        if (!on && y - H(px, pz) > 0.8 && !f.landing!.some((q) => px > q[0] && px < q[2] && pz > q[1] && pz < q[3])) rail(iron, a, b, 0.9);
      });
    }
  }
}

/** a length of something laid along a line: its section at either end, four corners of each going round, and the box they make stops a body */
function prism(l: Laid, a: THREE.Vector3[], b: THREE.Vector3[], ends: [boolean, boolean], stops = true) {
  // (which way round the corners go is found, not asked: whatever faces inward is laid the other way)
  const mid = [...a, ...b].reduce((m, p) => m.add(p), new THREE.Vector3()).multiplyScalar(1 / 8), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const face = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, t: THREE.Vector3) => {
    const out = e1.subVectors(q, p).cross(e2.subVectors(t, p)).dot(p.clone().sub(mid)) > 0, u = (p.x * 0.37 + p.z * 0.71) % 1;
    if (out) l.quad(p, q, r, t, u, 0); else l.quad(q, p, t, r, u, 0);
  };
  for (let k = 0; k < 4; k++) face(a[k], b[k], b[(k + 1) % 4], a[(k + 1) % 4]);
  if (ends[0]) face(a[0], a[1], a[2], a[3]);
  if (ends[1]) face(b[0], b[1], b[2], b[3]);
  if (stops) physics.addStatic(physics.R.ColliderDesc.convexHull(new Float32Array([...a, ...b].flatMap((p) => [p.x, p.y, p.z])))!, 'concrete', { x: 0, y: 0, z: 0 }, 0);
}

/**
 * The walls that hold a cut bank: cast concrete falling with the bank it holds, a pier at every joint, a coping, and a
 * walk of slabs behind it out to the bank. Its foot is in the ground before it and its top is the ground's behind.
 * (It was cast in level lengths, a step from each to the next, and their slabs stood out over the grass like the leaves
 * of a book: the owner's notes, 2026-12-28, "gaps and not smooth". Now it is one ribbon, its corners mitred, its outer
 * edge on the ground, and its underside carried down into it.)
 */
export function retaining(st: Stock, H: Height) {
  const cast = st.big('wall_concrete');
  for (const { line, high, walk } of RETAIN) {
    const P = fine(line, 2), n = P.length;
    // each spot's way in, toward the bank, as long as makes the walk as wide round a corner as along it
    const side = P.map((p, i) => {
      const q = P[Math.min(n - 1, i + 1)], o = i + 1 < n ? p : P[i - 1], L = Math.hypot(q.x - o.x, q.z - o.z), nx = p.nx * high, nz = p.nz * high;
      const cos = Math.abs((-(q.z - o.z) / L) * p.nx + ((q.x - o.x) / L) * p.nz);
      return { x: nx / Math.max(0.6, cos), z: nz / Math.max(0.6, cos) };
    });
    const at = (i: number, o: number, y: number) => new THREE.Vector3(P[i].x + side[i].x * o, y, P[i].z + side[i].z * o);
    const land = (i: number, o: number) => { const v = at(i, o, 0); return H(v.x, v.z); };
    // (the walk clears the ground under all of it, and is a line without a step: the mean of the ground about, lifted by as much as any of it stands over that)
    const three = (q: number[], f: (...v: number[]) => number) => q.map((_, i) => f(q[Math.max(0, i - 1)], q[i], q[Math.min(n - 1, i + 1)])), mean = (...v: number[]) => (v[0] + v[1] + v[2]) / 3;
    const over = (q: number[]) => { const m = three(q, mean), lift = three(three(q.map((y, i) => Math.max(0, y - m[i])), Math.max), mean); return m.map((y, i) => y + lift[i]); };
    // (how wide it is: its edge just under the back of a street's pavement, or as far over it as the cut's own slope
    // reaches under it, to the kerb at most, so that nothing of the cut is seen between them; and beside a street as high as the street, whatever the cut has left of the ground there)
    const by = (i: number, o: number) => { const v = at(i, o, 0); return streetAt(v.x, v.z, 6); };
    const reach = (i: number, kerb: boolean) => { let o = 1.4; for (; o < walk + 1.2; o += 0.15) { const s = by(i, o + 0.15); if (s ? s.d < (kerb || !STREETS[s.k].walk ? 0.2 : 1.8) && (kerb || land(i, o) > s.y - 0.15) || s.d < 0.2 : o >= walk) break; } return o; };
    const most = P.map((_, i) => reach(i, true)), wide = three(three(P.map((_, i) => reach(i, false)), Math.max), mean).map((o, i) => Math.min(o, Math.max(1.4, most[i])));
    const level = (i: number, o: number) => by(i, o)?.y ?? land(i, o);
    const out = over(P.map((_, i) => level(i, wide[i]))).map((y) => y + 0.05), top = over(P.map((_, i) => level(i, wide[i] - 0.7))).map((y, i) => Math.min(Math.max(y + 0.06, out[i] - 0.35), out[i] + 0.12));
    const foot = P.map((_, i) => Math.min(land(i, -0.5), land(i, 0)) - 0.9), low = P.map((_, i) => Math.min(land(i, wide[i]), land(i, wide[i] + 0.6)) - 0.35), stands = (i: number) => i >= 0 && i + 1 < n && Math.max(top[i] - foot[i], top[i + 1] - foot[i + 1]) >= 1.2;
    for (let i = 0; i + 1 < n; i++) {
      if (!stands(i)) continue;
      const j = i + 1, a = P[i], b = P[j], L = Math.hypot(b.x - a.x, b.z - a.z), rot = Math.atan2(b.x - a.x, b.z - a.z), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, tall = (top[i] + top[j]) / 2 - Math.max(foot[i], foot[j]), ends: [boolean, boolean] = [!stands(i - 1), !stands(j)];
      const ring = (k: number, o0: number, o1: number, lo0: number, lo1: number, hi0: number, hi1: number) => [at(k, o0, lo0), at(k, o1, lo1), at(k, o1, hi1), at(k, o0, hi0)];
      prism(cast, ring(i, -0.24, 0.24, foot[i], foot[i], top[i], top[i]), ring(j, -0.24, 0.24, foot[j], foot[j], top[j], top[j]), ends);
      prism(cast, ring(i, -0.33, 0.33, top[i], top[i], top[i] + 0.14, top[i] + 0.14), ring(j, -0.33, 0.33, top[j], top[j], top[j] + 0.14, top[j] + 0.14), ends, false);
      const under = (k: number) => Math.min(top[k] - 0.3, out[k] - 0.3);
      prism(cast, ring(i, 0.2, wide[i], under(i), Math.min(low[i], under(i)), top[i], out[i]), ring(j, 0.2, wide[j], under(j), Math.min(low[j], under(j)), top[j], out[j]), ends);
      // a pier where one casting meets the next
      if (i % 2 === 0) cast.box(0.34, (top[i] - foot[i]) / 2 - 0.03, 0.2, frame(a.x, (top[i] + foot[i]) / 2 - 0.03, a.z, rot), '-y');
      const s = side[i], face = frame(mx, 0, mz, Math.atan2(-s.x, -s.z)), lowTop = Math.min(top[i], top[j]);
      if (Math.abs(top[i] - top[j]) < 0.25) mark(face, -L / 2, L / 2, Math.max(foot[i] + 0.8, lowTop - 2.2), lowTop, die(mx, mz) < 0.5 ? 'damp0' : 'damp1', 0.95, 0.25);
      if (die(mx, mz, 5) < 0.11 && tall > 2.6) mark(face, -0.95, 0.95, foot[i] + 1.5, foot[i] + 2.1, ['write0', 'write5', 'write3', 'write6'][Math.floor(die(mx, mz, 6) * 4)], 0.85, 0.252);
      if (tall > 2.2) rail(st.at('steel', mx, mz), at(i, 0, top[i] + 0.14), at(j, 0, top[j] + 0.14), 0.9);
    }
  }
}

/** the fountain, dry these many years: a round basin with a broad rim to sit on, a foot, two bowls, one over the other */
export function fountain(st: Stock, H: Height) {
  const cast = st.of('trim_white', 'upper'), [x, z] = FOUNTAIN, y = H(x, z) + 0.02, R = 4.4, n = 20, turn = (Math.PI * 2) / n;
  const lathe = (l: Laid, pts: [number, number][], seg = 28) => l.take(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg), frame(x, y, z), [Math.PI * 4, 2]);
  lathe(cast, [[R - 0.02, -0.4], [R - 0.02, 0.46], [R + 0.06, 0.5], [R + 0.06, 0.62], [R - 0.56, 0.62], [R - 0.56, 0.52], [R - 0.5, 0.5], [R - 0.5, -0.1]], 40);
  lathe(st.of('concrete', 'upper'), [[R - 0.4, 0.09], [0.01, 0.12]], 40);
  lathe(cast, [[0.95, -0.1], [0.95, 0.32], [0.7, 0.4], [0.42, 0.62], [0.34, 1.1], [0.5, 1.28], [1.5, 1.52], [1.62, 1.66], [1.55, 1.72], [1.3, 1.6], [0.3, 1.42], [0.24, 1.5], [0.2, 2.1], [0.3, 2.2], [0.78, 2.36], [0.84, 2.46], [0.78, 2.5], [0.2, 2.38], [0.14, 2.7], [0.2, 2.84], [0.01, 2.98]]);
  for (let k = 0; k < n; k++) { const a = k * turn; solid(R * Math.tan(turn / 2) + 0.02, 0.36, 0.3, frame(x + Math.sin(a) * (R - 0.26), y + 0.26, z + Math.cos(a) * (R - 0.26), a)); }
  solid(0.7, 0.3, 0.7, frame(x, y + 0.2, z)); solid(0.32, 1.3, 0.32, frame(x, y + 1.4, z)); solid(1.1, 0.14, 1.1, frame(x, y + 1.58, z, 0.4));
  // the leaves of forty autumns and what the mortars threw in
  for (let k = 0; k < 26; k++) { const a = die(k, 1) * 6.28, r = 1.2 + die(k, 2) * 2.5, s = 0.05 + die(k, 3) * 0.13; st.of(k % 3 ? 'concrete' : 'brick_bared', 'upper').box(s * 1.4, s * 0.7, s, frame(x + Math.cos(a) * r, y + 0.1 + s * 0.4, z + Math.sin(a) * r, a * 3, die(k, 4) * 0.7, die(k, 5) * 0.7)); }
}

/** a five-pointed star in relief, its points up to `r`, in the plane of a frame's x and y */
export function star(l: Laid, m: THREE.Matrix4, r: number, deep: number) {
  const p = (k: number) => { const a = (k * Math.PI) / 5 + Math.PI / 2, q = k % 2 ? r * 0.4 : r; return spot(m, Math.cos(a) * q, Math.sin(a) * q, 0); }, c = spot(m, 0, 0, deep);
  for (let k = 0; k < 10; k++) { const a = p(k), b = p(k + 1), n = l.pos.length / 3, N = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize(); for (const v of [a, b, c]) l.pos.push(v.x, v.y, v.z), l.norm.push(N.x, N.y, N.z), l.uv.push(v.x / l.tile, v.y / l.tile); l.idx.push(n, n + 1, n + 2); }
}

/** the stele to the war's dead: a split shaft of concrete with a star, on steps of stone, a plaque; one of its slabs shot away */
export function stele(st: Stock, H: Height) {
  const [x, z, rot] = STELE, y = H(x, z), m = frame(x, y, z, rot), cast = st.big('wall_concrete'), white = st.big('trim_white');
  for (const [k, w, d] of [[0, 3.2, 2.6], [1, 2.5, 2.0], [2, 1.7, 1.35]] as const) { cast.slab(m, -w, w, -0.5, 0.18 * (k + 1), -d, d, '-y'); solidSlab(m, -w, w, -0.5, 0.18 * (k + 1), -d, d); }
  // two blades of the shaft leaning in on each other, and what is left of the third
  for (const [ox, w, h, t] of [[-0.62, 0.34, 9.4, -0.03], [0.32, 0.3, 11.2, 0.025]] as const) {
    const g = new THREE.BoxGeometry(w * 2, h, 1.1), P = g.getAttribute('position');
    for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) P.setZ(i, P.getZ(i) * 0.42), P.setX(i, P.getX(i) * 0.8);
    g.computeVertexNormals();
    white.take(g.toNonIndexed(), m.clone().multiply(frame(ox, h / 2 + 0.4, 0, 0, 0, t)), [h, h]);
  }
  solidSlab(m, -1.0, 0.65, 0.5, 9.5, -0.5, 0.5);
  star(st.big('roof_iron_red'), m.clone().multiply(frame(0.32, 9.1, 0.36, 0, -0.02)), 0.62, 0.16);
  cast.slab(m, 1.0, 1.42, 0.5, 2.1, -0.42, 0.42); solidSlab(m, 1.0, 1.42, 0.5, 2.1, -0.42, 0.42);
  for (const [a, b] of [[-0.2, 0.5], [0.15, 0.36], [0.05, 0.62]]) st.of('steel', 'upper').pipe(spot(m, 1.2 + a * 0.6, 2.0, a), spot(m, 1.2 + a, 2.0 + b, a * 1.6), 0.012, 5);
  mark(m, -1.35, 1.35, 0.62, 1.42, 'plaque', 1, 1.12); white.slab(m, -1.42, 1.42, 0.5, 1.5, 0.95, 1.1); solidSlab(m, -1.42, 1.42, 0.5, 1.5, 0.95, 1.1);
}

/** a bus stop's shelter as every road there had: a bent slab of concrete over a wall set with coloured tile, a bench of planks */
export function shelters(st: Stock, H: Height) {
  for (const [x, z, rot] of SHELTERS) {
    const m = frame(x, H(x, z), z, rot), cast = st.at('wall_concrete', x, z), wood = st.at('planks', x, z), tile = st.at('tile_dado', x, z), blue = st.at('cell_dado', x, z);
    cast.slab(m, -2.6, 2.6, -0.5, 0.12, -1.3, 1.2, '-y'); solidSlab(m, -2.6, 2.6, -0.5, 0.12, -1.3, 1.2);
    for (const [x0, x1, z0, z1] of [[-2.5, 2.5, -1.25, -1.07], [-2.5, -2.32, -1.07, 0.5]] as const) { cast.slab(m, x0, x1, 0.12, 2.45, z0, z1, '-y'); solidSlab(m, x0, x1, 0.12, 2.45, z0, z1); }
    for (let k = 0; k < 12; k++) (k % 3 === 1 ? blue : tile).slab(m, -2.3 + k * 0.39, -1.92 + k * 0.39, 0.72, 2.1 - (die(k, x) < 0.2 ? 0.55 : 0), -1.07, -1.055, '-y-z');
    cast.box(2.85, 0.09, 1.55, m.clone().multiply(frame(0, 2.62, 0.12, 0, 0.11))); solid(2.85, 0.09, 1.55, m.clone().multiply(frame(0, 2.62, 0.12, 0, 0.11)));
    st.at('steel', x, z).pipe(spot(m, 2.3, 0.1, 1.0), spot(m, 2.3, 2.5, 1.0), 0.05); solidSlab(m, 2.24, 2.36, 0.1, 2.5, 0.94, 1.06, 'metal');
    for (let k = 0; k < 3; k++) wood.slab(m, -1.9, 1.7, 0.55, 0.6, -0.95 + k * 0.15, -0.83 + k * 0.15); solidSlab(m, -1.9, 1.7, 0.12, 0.6, -0.95, -0.5, 'wood');
    for (const q of [-1.6, 0, 1.4]) cast.slab(m, q - 0.08, q + 0.08, 0.1, 0.55, -0.92, -0.55, '-y');
    mark(m, -1.5, 1.5, 2.42, 2.98, 'busstop', 1, 1.72); mark(m, 0.4, 1.0, 1.0, 1.8, 'notice', 0.95, -1.045);
    st.at('roof_iron_clean', x, z).slab(m, -1.52, 1.52, 2.4, 3.0, 1.66, 1.71);
  }
}

/** the works' chimney: brick, banded with iron, a square foot, its lip broken on one side; the smoke went north, and the soot with it. Its ladder and gallery are gone up to: `s` (src/sim/ladders.ts) */
export function chimney(st: Stock, H: Height, s: TallStack) {
  const [x, z, h, r] = STACK, y = H(x, z), brick = st.big('brick_red'), cast = st.big('wall_concrete'), iron = st.big('steel'), foot = 4.4, m = frame(x, y, z, 0.2);
  brick.slab(m, -r * 1.35, r * 1.35, -0.8, foot, -r * 1.35, r * 1.35, '-y'); cast.slab(m, -r * 1.45, r * 1.45, foot, foot + 0.25, -r * 1.45, r * 1.45); cast.slab(m, -r * 1.42, r * 1.42, -0.8, 0.7, -r * 1.42, r * 1.42, '-y');
  stackSolid(s, 0.2, 0.8);
  const at = (t: number) => r * (1.05 - 0.42 * t), rows = 16;
  for (let k = 0; k < rows; k++) { const a = k / rows, b = (k + 1) / rows, q = (h - foot) / rows; brick.take(new THREE.CylinderGeometry(at(b), at(a), q, 24, 1, true), frame(x, y + foot + (k + 0.5) * q, z), [2 * Math.PI * r, q]); }
  for (let k = 1; k < 9; k++) { const t = k / 9; iron.take(new THREE.CylinderGeometry(at(t) + 0.025, at(t) + 0.025, 0.12, 24, 1, true), frame(x, y + foot + (h - foot) * t, z), [6, 0.12]); }
  // the lip, its courses set out one over the other, a bite gone from it
  for (const [o, dy, t] of [[0.1, -0.9, 0.3], [0.2, -0.6, 0.3], [0.3, -0.3, 0.34]] as const) brick.take(new THREE.CylinderGeometry(at(1) + o, at(1) + o, t, 24, 1, false, 0, dy > -0.4 ? 5.1 : 6.2832), frame(x, y + h + dy + t / 2, z), [2 * Math.PI * r, t]);
  st.big('bitumen').take(new THREE.CylinderGeometry(at(1) - 0.05, at(1) - 0.05, 0.05, 20), frame(x, y + h + 0.02, z), [1, 1]);
  gallery(iron, st.big('planks'), s);
  for (const s of [0, 1]) mark(frame(x, y, z, s * 2.4 + 0.5), -r * 0.7, r * 0.7, h - 9, h - 1, s ? 'damp0' : 'damp1', 0.9, at(0.8) + 0.03);
}
