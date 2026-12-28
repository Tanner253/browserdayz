// What stands in PRIOZERNY's yards that is no prop (2026-12-28; "between the houses it is lawn: courtyards with
// playgrounds …; the wooden lane needs fences, gates, woodpiles, vegetable beds, wells"): fences that go down with the
// ground picket by picket, the works' wall of cast panels, the children's things bent of pipe, the frames for beating
// carpets, the washing, the board of honour. Where each is: src/sim/priozerny-things.ts.

import * as THREE from 'three';
import { BOARDS, BOATS, CABINS, FENCES, LINES, PLAY, RAILS, RUGS, SHADES, type Fence } from '../../sim/priozerny-things';
import { LAKE } from '../../sim/priozerny-ground';
import type { MatKey } from '../buildings';
import { mark } from './marks';
import { type Stock, die, frame, solid, solidSlab, spot } from './mesher';
import { rail } from './stone';
import { fine, type Height } from './streets';

const PAINT: Record<Fence['kind'], MatKey> = { blue: 'boards_blue', green: 'boards_green', pale: 'boards_pale', boards: 'planks', cast: 'wall_concrete' };

function fence(st: Stock, H: Height, f: Fence) {
  const pts = fine(f.line, f.kind === 'cast' ? 2.5 : 2), gate = (s: number) => f.gates?.find(([a, w]) => s > a - w / 2 && s < a + w / 2), whole = pts[pts.length - 1].s;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, rot = Math.atan2(-(b.z - a.z), b.x - a.x), ya = H(a.x, a.z), yb = H(b.x, b.z), l = st.at(PAINT[f.kind], mx, mz);
    const cut = [a.s, b.s].map((s) => gate(s)), r = die(mx, mz), pitch = Math.atan2(yb - ya, L), mid = frame(mx, (ya + yb) / 2, mz, rot, 0, pitch);
    if (f.kind === 'cast') {
      if (gate((a.s + b.s) / 2) || cut[0] || cut[1]) continue;
      // a panel of the kind every works had, its face pressed in lozenges; here and there one down on its back
      const down = r < 0.07, y = Math.min(ya, yb), p = down ? frame(mx, y + 0.12, mz, rot, -1.5) : frame(mx, y, mz, rot, (die(mx, mz, 2) - 0.5) * 0.07);
      if (down) p.multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.1));
      l.slab(p, -L / 2 + 0.03, L / 2 - 0.03, -0.3, 2.25, -0.06, 0.06, '-y'); solidSlab(p, -L / 2, L / 2, -0.3, 2.25, -0.07, 0.07);
      const u = (L - 0.3) / 4, q = 0.46;
      for (const s of [1, -1]) for (let c = 0; c < 4; c++) for (let d = 0; d < 4; d++) {
        const x = -L / 2 + 0.15 + (c + 0.5) * u, h = 0.2 + (d + 0.5) * q, z = s * 0.06, top = spot(p, x, h, s * 0.115), e = [[x, h - q / 2], [x + (s * u) / 2, h], [x, h + q / 2], [x - (s * u) / 2, h]].map(([ex, ey]) => spot(p, ex, ey, z));
        for (let k = 0; k < 4; k++) { const v = e[k], w = e[(k + 1) % 4], n = l.pos.length / 3, N = new THREE.Vector3().subVectors(w, v).cross(new THREE.Vector3().subVectors(top, v)).normalize(); for (const t of [v, w, top]) l.pos.push(t.x, t.y, t.z), l.norm.push(N.x, N.y, N.z), l.uv.push((t.x + t.z) / l.tile, t.y / l.tile); l.idx.push(n, n + 1, n + 2); }
      }
      const post = frame(a.x, ya, a.z, rot); st.at('concrete', mx, mz).slab(post, -0.09, 0.09, -0.4, 2.4, -0.1, 0.1, '-y');
      if (!down && die(mx, mz, 8) < 0.12) mark(p, -1.1, 1.1, 0.8, 1.6, ['write0', 'write2', 'write4', 'write6'][Math.floor(r * 40) % 4], 0.85, 0.13);
      continue;
    }
    // a wooden one: posts, two rails, and its boards each let into the ground where it stands
    const tall = f.kind === 'boards' ? 1.75 : 1.05, step = f.kind === 'boards' ? 0.168 : 0.142, half = f.kind === 'boards' ? 0.079 : 0.042, n = Math.max(1, Math.round(L / step)), lean = (die(mx, mz, 3) - 0.5) * (r < 0.15 ? 0.5 : 0.1);
    if (!cut[0]) st.at('planks', mx, mz).slab(frame(a.x, ya, a.z, rot, lean * 0.4), -0.05, 0.05, -0.35, tall + 0.04, -0.14, -0.04, '-y');
    const opens = cut[0] || cut[1] || gate((a.s + b.s) / 2);
    if (!opens) {
      for (const h of [0.26, tall - 0.24]) l.slab(mid, -L / 2, L / 2, h - 0.035, h + 0.035, -0.045, -0.012, '-z');
      solid(L / 2, tall / 2, 0.05, frame(mx, (ya + yb) / 2 + tall / 2, mz, rot, 0, pitch), 'wood');
    }
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, s = a.s + L * t, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, d = die(x, z, 4);
      if (gate(s) || d < (f.kind === 'boards' ? 0.03 : 0.06)) continue;
      const h = tall + (die(x, z, 6) - 0.5) * 0.09;
      l.slab(frame(x, H(x, z), z, rot, lean, d > 0.96 ? 0.24 : (d - 0.5) * 0.03), -half, half, -0.12, h, -0.012, 0.012, '-x+x-y');
    }
  }
  if (f.post) { const e = pts[pts.length - 1], q = pts[pts.length - 2], tall = f.kind === 'boards' ? 1.75 : 1.05; st.at('planks', e.x, e.z).slab(frame(e.x, H(e.x, e.z), e.z, Math.atan2(-(e.z - q.z), e.x - q.x)), -0.05, 0.05, -0.35, tall + 0.04, -0.14, -0.04, '-y'); }
  // the gate's leaf, left standing open on its post
  for (const [s, w] of f.gates ?? []) if (f.kind !== 'cast' && s < whole) {
    const i = Math.max(0, pts.findIndex((e) => e.s > s - w / 2) - 1), e = pts[i], g = pts[i + 1] ?? e, t = (s - w / 2 - e.s) / (g.s - e.s || 1), p = { x: e.x + (g.x - e.x) * t, z: e.z + (g.z - e.z) * t, nx: e.nx, nz: e.nz }, rot = Math.atan2(-(g.z - e.z), g.x - e.x) + 1.1 + die(p.x, p.z) * 0.9, y = H(p.x, p.z), m = frame(p.x, y, p.z, rot), l = st.at(PAINT[f.kind], p.x, p.z), tall = f.kind === 'boards' ? 1.7 : 1.05;
    for (let x = 0.06; x < w - 0.1; x += 0.15) l.slab(m, x, x + 0.085, 0.1, tall, -0.012, 0.012);
    for (const h of [0.3, tall - 0.22]) l.slab(m, 0, w - 0.06, h - 0.035, h + 0.035, -0.045, -0.012);
    solidSlab(m, 0, w - 0.06, 0.1, tall, -0.04, 0.02, 'wood');
  }
}

/** a children's playground of the sort bent up out of water pipe and painted every May: what of it is still up */
function playground(st: Stock, H: Height, x: number, z: number, rot: number) {
  const zone = st.at('steel', x, z), red = st.at('roof_iron_red', x, z), blue = st.at('boards_blue', x, z), green = st.at('roof_iron_green', x, z), wood = st.at('planks', x, z), cast = st.at('concrete', x, z);
  const at = (ox: number, oz: number, r = 0) => { const p = spot(frame(x, 0, z, rot), ox, 0, oz); return frame(p.x, H(p.x, p.z), p.z, rot + r); }, P = (m: THREE.Matrix4, a: number, b: number, c: number) => spot(m, a, b, c);
  // the swings: a frame of two legs each end, one seat hanging by one chain
  { const m = at(-5.2, 1.4, 0.2); for (const s of [-1.7, 1.7]) { for (const q of [-0.9, 0.9]) red.pipe(P(m, s, -0.2, q), P(m, s, 2.35, 0), 0.04); red.pipe(P(m, s, 1.0, -0.52), P(m, s, 1.0, 0.52), 0.025); solidSlab(m, s - 0.05, s + 0.05, 0, 2.3, -0.5, 0.5, 'metal'); }
    red.pipe(P(m, -1.75, 2.35, 0), P(m, 1.75, 2.35, 0), 0.045); for (const q of [-1.1, -0.6]) zone.pipe(P(m, q, 2.33, 0), P(m, q, 0.52, 0.06), 0.012, 4); wood.slab(m, -1.14, -0.56, 0.49, 0.53, -0.08, 0.2); zone.pipe(P(m, 0.6, 2.33, 0), P(m, 0.62, 0.5, 0), 0.012, 4); wood.box(0.29, 0.02, 0.13, m.clone().multiply(frame(0.68, 0.34, 0.1, 0.3, 0, -1.2))); zone.pipe(P(m, 1.12, 2.33, 0), P(m, 1.13, 1.2, 0.1), 0.012, 4); }
  // the slide: a stair up, a trough down with its zinc worn bright
  { const m = at(0.4, -2.6, -0.5); for (const s of [-0.28, 0.28]) { blue.slab(m, s - 0.02, s + 0.02, 0, 0, 0, 0); red.pipe(P(m, s, -0.15, -1.5), P(m, s, 2.0, -0.35), 0.03); red.pipe(P(m, s, 0, 0.25), P(m, s, 2.75, 0.25), 0.03); red.pipe(P(m, s, 0, -0.35), P(m, s, 2.75, -0.35), 0.03); red.pipe(P(m, s, 2.75, -0.35), P(m, s, 2.75, 0.25), 0.025); }
    for (let k = 1; k < 8; k++) red.pipe(P(m, -0.28, k * 0.25, -1.5 + k * 0.144), P(m, 0.28, k * 0.25, -1.5 + k * 0.144), 0.016, 5); wood.slab(m, -0.3, 0.3, 1.95, 2.0, -0.38, 0.28);
    const t = m.clone().multiply(frame(0, 1.12, 1.62, 0, 0.62)); st.at('roof_iron_clean', x, z).box(0.27, 0.012, 1.68, t); for (const s of [-0.29, 0.29]) blue.box(0.018, 0.11, 1.68, t.clone().multiply(frame(s, 0.09, 0))); solid(0.3, 0.06, 1.68, t, 'metal'); solidSlab(m, -0.3, 0.3, 0, 2.0, -0.38, 0.28, 'metal'); }
  // the rocket: hoops and bars to its nose, a boy's height through
  { const m = at(5.0, 1.2), R = (h: number) => (h < 2.2 ? 0.95 : 0.95 * Math.sqrt(Math.max(0, 1 - ((h - 2.2) / 2.3) ** 2))), n = 10; for (const h of [0.35, 0.95, 1.55, 2.2, 2.9, 3.6, 4.15]) for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832; if (die(h, k) > 0.05) (h > 2 ? red : blue).pipe(P(m, Math.cos(a) * R(h), h, Math.sin(a) * R(h)), P(m, Math.cos(b) * R(h), h, Math.sin(b) * R(h)), 0.018, 5); }
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832; let q = P(m, Math.cos(a) * 0.95, -0.2, Math.sin(a) * 0.95); for (const h of [1.0, 2.2, 2.9, 3.6, 4.15, 4.5]) { const e = P(m, Math.cos(a) * R(h), h, Math.sin(a) * R(h)); (h > 2.3 ? red : blue).pipe(q, e, 0.02, 5); q = e; } }
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3; green.slab(m.clone().multiply(frame(0, 0, 0, a)), 0.95, 1.55, 0, 0.9 - 0.1 * k, -0.015, 0.015); } solidSlab(m, -0.7, 0.7, 0, 4.0, -0.7, 0.7, 'metal'); }
  // the sandpit with its boards, the roundabout off its level, the see-saw
  { const m = at(-1.6, 4.2, 0.1); for (const [a, b, c, d] of [[-1.5, 1.5, -1.5, -1.35], [-1.5, 1.5, 1.35, 1.5], [-1.5, -1.35, -1.35, 1.35], [1.35, 1.5, -1.35, 1.35]]) blue.slab(m, a, b, -0.2, 0.28, c, d, '-y'), solidSlab(m, a, b, -0.2, 0.28, c, d, 'wood'); st.at('floor_earth', x, z).slab(m, -1.36, 1.36, -0.1, 0.1, -1.36, 1.36, '-y'); }
  { const m = at(3.1, -4.0).multiply(frame(0, 0, 0, 0, 0.06, 0.05)); wood.take(new THREE.CylinderGeometry(1.15, 1.15, 0.06, 18), m.clone().multiply(frame(0, 0.36, 0)), [2, 2]); zone.pipe(P(m, 0, -0.2, 0), P(m, 0, 0.9, 0), 0.06); for (let k = 0; k < 4; k++) { const a = k * 1.5708; green.pipe(P(m, Math.cos(a) * 1.05, 0.38, Math.sin(a) * 1.05), P(m, Math.cos(a) * 1.05, 0.95, Math.sin(a) * 1.05), 0.022, 5); green.pipe(P(m, Math.cos(a) * 1.05, 0.95, Math.sin(a) * 1.05), P(m, 0, 0.88, 0), 0.022, 5); } solidSlab(m, -0.95, 0.95, 0, 0.42, -0.95, 0.95, 'wood'); }
  { const m = at(-3.8, -3.6, 0.9); cast.slab(m, -0.12, 0.12, -0.2, 0.5, -0.2, 0.2, '-y'); const q = m.clone().multiply(frame(0, 0.56, 0, 0, 0, 0.21)); green.box(1.55, 0.025, 0.13, q); solid(1.55, 0.04, 0.14, q, 'wood'); for (const s of [-1.15, 1.15]) zone.pipe(P(q, s, 0, -0.16), P(q, s, 0.32, -0.16), 0.014, 5), zone.pipe(P(q, s, 0, 0.16), P(q, s, 0.32, 0.16), 0.014, 5), zone.pipe(P(q, s, 0.32, -0.16), P(q, s, 0.32, 0.16), 0.014, 5); }
}

/** the washing: posts with an arm across, four wires, what was never taken in */
function washing(st: Stock, H: Height, a: [number, number], b: [number, number]) {
  const iron = st.at('steel', a[0], a[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), A = frame(a[0], H(...a), a[1], rot), B = frame(b[0], H(...b), b[1], rot);
  for (const m of [A, B]) { iron.pipe(spot(m, 0, -0.2, 0), spot(m, 0, 2.05, 0), 0.04); iron.pipe(spot(m, 0, 2.0, -0.75), spot(m, 0, 2.0, 0.75), 0.028, 6); solidSlab(m, -0.05, 0.05, 0, 2.05, -0.05, 0.05, 'metal'); }
  for (const z of [-0.7, -0.24, 0.24, 0.7]) {
    const p = spot(A, 0, 2.02, z), q = spot(B, 0, 2.02, z), c = p.clone().lerp(q, 0.5); c.y -= 0.14; iron.pipe(p, c, 0.004, 3); iron.pipe(c, q, 0.004, 3);
    for (let s = 0.7; s < L - 1; ) { const w = 0.5 + die(s, z) * 0.55, h = 0.6 + die(s, z, 2) * 0.75, t = (s + w / 2) / L, y = p.y + (q.y - p.y) * t - 0.28 * Math.min(t, 1 - t); if (die(s, z, 3) < 0.38) mark(A.clone().setPosition(A.elements[12] , y, A.elements[14]), s, s + w, -h, 0, ['sheet', 'shirt', 'trousers', 'towel', 'sheet2', 'shirt2'][Math.floor(die(s, z, 4) * 5.99)], 1, z, true); s += w + 0.15 + die(s, z, 5); }
  }
}

/** the frame carpets were beaten on */
function rug(st: Stock, H: Height, x: number, z: number, rot: number) {
  const m = frame(x, H(x, z), z, rot), iron = st.at('steel', x, z), P = (a: number, b: number, c: number) => spot(m, a, b, c);
  for (const s of [-1.4, 1.4]) iron.pipe(P(s, -0.2, 0), P(s, 1.85, 0), 0.036), solidSlab(m, s - 0.04, s + 0.04, 0, 1.85, -0.04, 0.04, 'metal');
  for (const [h, d] of [[1.85, 0], [1.6, 0.34]] as const) iron.pipe(P(-1.4, h, d), P(1.4, h, d), 0.03);
  for (const s of [-1.4, 1.4]) iron.pipe(P(s, 1.85, 0), P(s, 1.6, 0.34), 0.026);
  if (die(x, z) < 0.6) mark(m, -0.9, 0.5, 0.5, 1.87, 'sheet2', 1, -0.045, true);
}

/** the board of honour on the square: a low wall, a row of faces in frames, the glass gone from most, a red head to it */
function honour(st: Stock, H: Height, x: number, z: number, rot: number) {
  const m = frame(x, H(x, z), z, rot), cast = st.at('wall_concrete', x, z), red = st.at('roof_iron_red', x, z);
  cast.slab(m, -3.6, 3.6, -0.4, 0.45, -0.22, 0.22, '-y'); for (const s of [-3.4, 0, 3.4]) cast.slab(m, s - 0.1, s + 0.1, 0.45, 2.75, -0.1, 0.1);
  st.at('int_painted', x, z).slab(m, -3.5, 3.5, 0.75, 2.35, -0.05, 0.03); red.slab(m, -3.65, 3.65, 2.42, 2.98, -0.06, 0.06); solidSlab(m, -3.6, 3.6, -0.4, 2.98, -0.12, 0.12);
  mark(m, -2.9, 2.9, 2.46, 2.94, 'labour', 1, 0.075);
  for (let k = 0; k < 10; k++) { const a = -3.1 + (k % 5) * 0.62 + (k % 5 > 2 ? 0.7 : 0) + (k % 5 === 2 ? 0.0 : 0), y = k < 5 ? 1.62 : 0.86; if (die(k, 3) > 0.18) st.at('trim_white', x, z).slab(m, a - 0.24, a + 0.24, y - 0.04, y + 0.66, 0.03, 0.045, '-z'), mark(m, a - 0.2, a + 0.2, y, y + 0.62, k % 3 ? 'notice' : 'poster2', 0.95, 0.05); }
}

/** a lamp's steel mast knocked flat across the pavement, its head broken off it */
function fallen(st: Stock, H: Height, x: number, z: number, rot: number) {
  const iron = st.at('steel', x, z), at = (d: number) => { const px = x + Math.sin(rot) * d, pz = z + Math.cos(rot) * d; return new THREE.Vector3(px, H(px, pz) + 0.14, pz); };
  for (const [a, b, r] of [[0.3, 2.6, 0.085], [2.6, 4.8, 0.07], [4.8, 6.6, 0.055]]) iron.pipe(at(a), at(b), r, 8);
  iron.pipe(at(0).setY(at(0).y - 0.4), at(0).setY(at(0).y + 0.5), 0.1, 8); iron.pipe(at(6.6), at(7.3).add(new THREE.Vector3(0, 0.28, 0)), 0.03, 6); const h = at(7.7); st.at('roof_iron_clean', x, z).box(0.13, 0.07, 0.34, frame(h.x, h.y, h.z, rot + 0.5, 0.1, 0.5));
}

/** a twelfth of a sunshade's tin, and its underside (one looks up at it) */
function leaf(a: number) {
  const top = new THREE.CylinderGeometry(0.06, 1.35, 0.55, 2, 1, true, a, 6.2832 / 12), under = top.clone(), N = under.getAttribute('normal');
  under.setIndex(Array.from(top.index!.array).reverse());
  for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
  return [top, under];
}

/** the beach: sunshades of iron painted as mushrooms, cabins to change in, a rag of either left */
function beach(st: Stock, H: Height) {
  SHADES.forEach(([x, z], k) => {
    const m = frame(x, H(x, z), z, k, k === 2 ? 0.2 : 0.02, k === 1 ? 0.12 : 0), iron = st.at('steel', x, z), red = st.at(k % 2 ? 'roof_iron_green' : 'roof_iron_red', x, z), white = st.at('trim_white', x, z);
    iron.pipe(spot(m, 0, -0.4, 0), spot(m, 0, 2.3, 0), 0.05, 8); solidSlab(m, -0.05, 0.05, 0, 2.3, -0.05, 0.05, 'metal');
    for (let q = 0; q < 12; q++) { if (k === 3 && q > 7) continue; for (const g of leaf((q / 12) * 6.2832)) (q % 3 ? red : white).take(g, m.clone().multiply(frame(0, 2.32, 0)), [0.7, 1.4]); }
    for (let q = 0; q < 12; q += 2) { const a = (q / 12) * 6.2832; iron.pipe(spot(m, 0, 2.1, 0), spot(m, Math.sin(a) * 1.3, 2.06, Math.cos(a) * 1.3), 0.012, 4); }
    st.at('planks', x, z).take(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 12), m.clone().multiply(frame(0, 0.5, 0)), [1.5, 1]);
  });
  for (const [x, z, rot] of CABINS) {
    const m = frame(x, H(x, z), z, rot), blue = st.at('boards_blue', x, z), iron = st.at('steel', x, z);
    // (a wall bent into a hook either side of one down the middle: in at the end, round, and nobody sees)
    for (const [x0, x1, z0, z1] of [[-1.5, 1.5, -0.02, 0.02], [-1.5, -1.46, 0, 1.2], [-1.5, 0.4, 1.18, 1.22], [1.46, 1.5, -1.2, 0], [-0.4, 1.5, -1.22, -1.18]]) { blue.slab(m, x0, x1, 0.32, 1.95, z0, z1); solidSlab(m, x0, x1, 0.32, 1.95, z0, z1, 'metal'); }
    for (const [a, b] of [[-1.48, 0], [1.48, 0], [-1.48, 1.2], [0.38, 1.2], [1.48, -1.2], [-0.38, -1.2]]) iron.pipe(spot(m, a, -0.3, b), spot(m, a, 2.0, b), 0.028, 6);
  }
}

/** the rowing boats' solid parts (the model is a thing of src/sim/priozerny-things.ts): a floor to stand on and sides to step over, not a block; and the painter each is made fast by */
function boats(st: Stock) {
  for (const b of BOATS) {
    // (as Instance.lean lays the model: turned, then heeled along its length)
    const m = frame(b.x, b.keel, b.z, b.rot, b.heel);
    for (const [x0, x1, y0, y1, z0, z1] of [[-1.35, 1.7, 0.02, 0.21, -0.5, 0.5], [-1.2, 1.75, 0.15, 0.66, 0.6, 0.72], [-1.2, 1.75, 0.15, 0.66, -0.72, -0.6], [1.7, 1.85, 0.2, 0.72, -0.5, 0.5], [-1.9, -1.35, 0.2, 0.9, -0.28, 0.28]]) solidSlab(m, x0, x1, y0, y1, z0, z1, 'wood');
    if (!b.tied) continue;
    const from = spot(m, -1.86, 0.98, 0), to = { x: b.tied[0], y: LAKE + 0.87, z: b.tied[1] }, rope = st.at('floor_earth', b.x, b.z);
    for (let k = 0, p: { x: number; y: number; z: number } = from; k < 6; k++) { const u = (k + 1) / 6, q = { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u - 0.22 * Math.sin(u * Math.PI), z: from.z + (to.z - from.z) * u }; rope.pipe(p, q, 0.013, 5); p = q; }
  }
}

export function cityYards(st: Stock, H: Height) {
  for (const f of FENCES) fence(st, H, f);
  beach(st, H); boats(st);
  for (const [x, z, rot] of PLAY) playground(st, H, x, z, rot);
  for (const [a, b] of LINES) washing(st, H, a, b);
  for (const [x, z, rot] of RUGS) rug(st, H, x, z, rot);
  for (const line of RAILS) { const p = fine(line, 4).map((e) => new THREE.Vector3(e.x, H(e.x, e.z), e.z)); for (let i = 0; i + 1 < p.length; i++) if (die(p[i].x, p[i].z) > 0.08) rail(st.at('steel', p[i].x, p[i].z), p[i], p[i + 1], 1.05); }
  for (const [kind, x, z, rot] of BOARDS) (kind === 'honour' ? honour : fallen)(st, H, x, z, rot);
}
