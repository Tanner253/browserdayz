// The iron on a tall chimney that somebody goes up by: the ladder in its hoops from the ground to the head, the gallery round
// the head, its boards, its brackets and its rail (the owner, 2026-12-28: "make this ladder usable and climable so you can
// snipe form the top"). Where it all is: src/sim/ladders.ts. And a plain ladder up a wall, which is the same ladder without
// its chimney. Laid as pipes and boards into whatever stuff the asker has; what stops a body is made with it.

import * as THREE from 'three';
import { GLASS_GROUPS, physics } from '../core/physics';
import { leant, type Rungs, type TallStack } from '../sim/ladders';
import { die, frame, solid, spot, type Laid } from './priozerny/mesher';

/** from rung to rung: `LADDER.apart` (src/game/rungs.ts), where hands and feet are put */
const APART = 0.3, HALF = 0.22;

/**
 * A ladder on its line: two stiles, a rung every hand's breadth and a half, hoops round whoever is on it from over a
 * man's height, and brackets to what it goes up. `wall`: how far behind its rungs that is at a height (less than nothing: no
 * bracket there). Its stiles go on a pace over its top and out to the sides, to hold on to stepping off.
 */
export function ladder(iron: Laid, l: Rungs, wall: (y: number) => number, o: { hoops?: boolean; splay?: number } = {}) {
  const proud = l.proud ?? 0, sx = l.nz, sz = -l.nx;
  /** a spot by the ladder: so far to its side, so far out from its rungs, at a height */
  const at = (side: number, out: number, y: number) => { const d = proud + out - leant(l, y); return new THREE.Vector3(l.x + l.nx * d + sx * side, y, l.z + l.nz * d + sz * side); };
  const splay = o.splay ?? HALF;
  for (const s of [-1, 1]) {
    iron.pipe(at(s * HALF, 0, l.y0 - 0.25), at(s * HALF, 0, l.y1), 0.022, 5);
    iron.pipe(at(s * HALF, 0, l.y1), at(s * splay, 0, l.y1 + 0.35), 0.022, 5).pipe(at(s * splay, 0, l.y1 + 0.35), at(s * splay, 0, l.y1 + 1.05), 0.022, 5);
  }
  for (let k = 1; l.y0 + k * APART <= l.y1 - 0.02; k++) iron.pipe(at(-HALF, 0, l.y0 + k * APART), at(HALF, 0, l.y0 + k * APART), 0.013, 5);
  for (let y = l.y0 + 1.2; y < l.y1 - 0.2; y += 2.4) { const w = wall(y); if (w > 0.03) for (const s of [-1, 1]) iron.pipe(at(s * HALF, 0, y), at(s * HALF, -w - 0.05, y), 0.016, 4); }
  if (!o.hoops) return;
  const foot = l.y0 + 2.6, top = l.y1 - 0.25, n = Math.max(1, Math.round((top - foot) / 0.95)), ring = (k: number, y: number) => { const a = (k / 8) * Math.PI; return at(-Math.cos(a) * (HALF + 0.15 * Math.sin(a)), Math.sin(a) * 0.86, y); };
  for (let i = 0; i <= n; i++) for (let k = 0, y = foot + ((top - foot) * i) / n; k < 8; k++) iron.pipe(ring(k, y), ring(k + 1, y), 0.014, 4);
  for (const k of [1.4, 2.8, 4, 5.2, 6.6]) iron.pipe(ring(k, foot), ring(k, top), 0.012, 4);
}

/** a round shaft to a body and a shot: narrower the higher, as it is drawn (it was one straight drum as wide as its foot) */
function shaftSolid(x: number, z: number, y0: number, y1: number, r0: number, r1: number) {
  const pts: number[] = [];
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; pts.push(x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0, x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1); }
  physics.addStatic(physics.R.ColliderDesc.convexHull(new Float32Array(pts))!, 'concrete', { x: 0, y: 0, z: 0 });
}

/** the ladder and the gallery of a chimney */
export function gallery(iron: Laid, boards: Laid, s: TallStack) {
  const l = s.ladder, m = frame(s.x, s.deck, s.z, s.rot), N = 12, NOTCH = 0.47, over = s.y + s.footH;
  // (the brick behind the ladder at a height, and the foot's side under that)
  const face = (y: number) => (y < over ? s.foot : s.r0 + ((s.r1 - s.r0) * (y - over)) / (s.y + s.h - over)), out = (y: number) => (l.x - s.x) * l.nx + (l.z - s.z) * l.nz + (l.proud ?? 0) - leant(l, y);
  ladder(iron, l, (y) => out(y) - face(y), { hoops: true, splay: NOTCH });

  // ---- the boards, laid across the way the ladder faces, cut out where it comes up through them
  const corner = (k: number, r = s.r) => { const a = ((k + 0.5) / N) * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r] as const; };
  /** how far to either side the gallery reaches at a distance from its middle */
  const reach = (z: number) => { let w = 0; for (let k = 0; k < N; k++) { const [ax, az] = corner(k), [bx, bz] = corner(k + 1); if ((az - z) * (bz - z) <= 0 && az !== bz) w = Math.max(w, Math.abs(ax + ((bx - ax) * (z - az)) / (bz - az))); } return w; };
  // (each made in a frame a quarter turned: the picture's grain runs along a piece's z, and laid across it a board was cut in short lengths)
  const edge = Math.cos(Math.PI / N) * s.r, wide = 0.235, grain = m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  for (let z = -edge; z < edge - 0.03; z += wide + 0.012) {
    const z1 = Math.min(z + wide, edge), w = Math.min(reach(z + 0.01), reach(z1 - 0.01)) - 0.02, dy = 0.008 * (die(z, s.x) - 0.5), cut = z1 > s.notch;
    for (const [a, b] of cut ? [[-w, -NOTCH], [NOTCH, w]] : [[-w, w]]) if (b - a > 0.08) boards.slab(grain, -z1, -z, -0.05 + dy, dy, a, b);
  }
  // (three shapes to stand on, not a board each: a body catches its foot where one ends and the next begins)
  const slab = (pts: (readonly [number, number])[]) => physics.addStatic(physics.R.ColliderDesc.convexHull(new Float32Array(pts.flatMap(([x, z]) => [-0.1, 0].flatMap((y) => spot(m, x, y, z).toArray()))))!, 'wood', { x: 0, y: 0, z: 0 });
  const round = Array.from({ length: N }, (_, k) => corner(k)), w = reach(s.notch);
  slab([...round.filter(([, z]) => z < s.notch), [-w, s.notch], [w, s.notch]]);
  for (const q of [-1, 1]) slab([[q * NOTCH, s.notch], [q * w, s.notch], [q * NOTCH, edge], ...round.filter(([x, z]) => z > s.notch && x * q > NOTCH)]);

  // ---- the iron under them: a ring at the edge and one against the brick, a bracket from the brick to each corner
  const p = (x: number, y: number, z: number) => spot(m, x, y, z);
  for (let k = 0; k < N; k++) {
    const [ax, az] = corner(k), [bx, bz] = corner(k + 1), [ix, iz] = corner(k, s.lip + 0.04), r = (s.r1 + 0.07) / s.r, front = k === N - 1;
    if (!front) iron.pipe(p(ax, -0.1, az), p(bx, -0.1, bz), 0.045, 6);
    else for (const [x, z] of [[ax, az], [bx, bz]]) iron.pipe(p(x, -0.1, z), p(Math.sign(x) * NOTCH, -0.1, edge), 0.045, 6);
    iron.pipe(p(ix, -0.09, iz), p(ax, -0.1, az), 0.035, 5).pipe(p(ax * r, -1.75, az * r), p(ax * 0.97, -0.13, az * 0.97), 0.032, 5).pipe(p(ax * r, -1.85, az * r), p(ax * r, -1.1, az * r), 0.03, 5);
  }
  for (const q of [-1, 1]) iron.pipe(p(q * NOTCH, -0.1, s.notch - 0.1), p(q * NOTCH, -0.1, edge), 0.035, 5);
  iron.pipe(p(-w, -0.09, s.notch - 0.06), p(w, -0.09, s.notch - 0.06), 0.035, 5);

  // ---- the rail round it and down both sides of the notch: a bar to the hand, one to the knee, a board to the foot. It
  // stops a body and nothing else: whoever lies behind it shoots between the bars, and is shot at
  const rail = (a: readonly [number, number], b: readonly [number, number]) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.1)), t = (k: number) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] as const;
    for (const y of [1.05, 0.55]) iron.pipe(p(a[0], y, a[1]), p(b[0], y, b[1]), y > 1 ? 0.024 : 0.018, 6);
    for (let k = 0; k <= n; k++) { const [x, z] = t(k); iron.pipe(p(x, -0.1, z), p(x, 1.05, z), 0.024, 5); }
    const turn = Math.atan2(b[0] - a[0], b[1] - a[1]), mid = frame((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, turn);
    iron.box(0.012, 0.055, L / 2, m.clone().multiply(mid).multiply(new THREE.Matrix4().makeTranslation(0, 0.055, 0)));
    const c = m.clone().multiply(mid).multiply(new THREE.Matrix4().makeTranslation(0, 0.55, 0)), at = new THREE.Vector3(), q = new THREE.Quaternion();
    c.decompose(at, q, new THREE.Vector3());
    physics.addStaticQuat(physics.R.ColliderDesc.cuboid(0.03, 0.6, L / 2), 'metal', at, q, undefined, GLASS_GROUPS);
  };
  const r = (s.r - 0.05) / s.r, inset = round.map(([x, z]) => [x * r, z * r] as const), e = edge * r;
  for (let k = 0; k < N - 1; k++) rail(inset[k], inset[k + 1]);
  for (const q of [-1, 1]) { rail(q > 0 ? inset[0] : inset[N - 1], [q * NOTCH, e]); rail([q * NOTCH, e], [q * NOTCH, s.notch + 0.02]); }
}

/** what stops a body and a shot in one: its square foot, turned as it is drawn and `under` the ground, its brick, its lip */
export function stackSolid(s: TallStack, turn: number, under: number) {
  const top = s.y + s.h;
  solid(s.foot, (s.footH + under) / 2, s.foot, frame(s.x, s.y + (s.footH - under) / 2, s.z, turn));
  shaftSolid(s.x, s.z, s.y + s.footH - 0.2, top, s.r0, s.r1);
  physics.addStatic(physics.R.ColliderDesc.cylinder(0.45, s.lip - 0.06), 'concrete', { x: s.x, y: top - 0.45, z: s.z });
}
