// The boards over the shops and offices hang clear of their walls: nothing of the building goes through a board, lies in one
// plane with it or stands before it (a casing, a band, a balcony, a porch), and each has a wall close behind it, by the
// triangles the game draws. The owner, 2026-12-28: "the building ssigns clip into the buildings as well like texture
// glitches". About twenty seconds.   npx tsx test/boards.test.ts [all: every board, and what is about it]

import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { assets } from '../src/core/assets';
import { physics } from '../src/core/physics';
import { Buildings } from '../src/world/buildings';
import type { SignBoard } from '../src/world/house/boards';
import { generateWorld } from '../src/world/worldgen';

/** a board's half width, height and thickness as it is made (house/boards.ts); how far clear its back is of what is behind it, and how far before it nothing of the house is, metres */
const HX = 1.3, HY = 0.325, HZ = 0.02, CLEAR = 0.012, BEFORE = 1.2, HELD = 0.16;
const all = process.argv[2] === 'all';
assets.manifest = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8'));
await physics.init();
const world = generateWorld(), b = new Buildings(world, null as never);
b.plan();
const kept = b as unknown as { signs: SignBoard[]; geoms: Map<string, { g: THREE.BufferGeometry }[]>; parts: { paints: Map<string, { shapes: THREE.BufferGeometry[]; placed: { shape: number; at: THREE.Matrix4 }[] }> } };

interface Near { paint: string; z0: number; z1: number; m2: number; x0: number; x1: number; y0: number; y1: number }
const boards = kept.signs.map((s) => ({ s, inv: s.m.clone().invert(), at: new THREE.Vector3().setFromMatrixPosition(s.m), hx: HX * (s.size ?? 1), hy: HY * (s.size ?? 1), near: new Map<string, Near>(), stands: false }));
const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], sphere = new THREE.Sphere();
/** what of a triangle is within a board's own outline, seen from the front: its corners there, cut by the four sides */
function within(t: THREE.Vector3[], hx: number, hy: number): number[][] {
  let poly = t.map((p) => [p.x, p.y, p.z]);
  for (const [k, s, h] of [[0, 1, hx], [0, -1, hx], [1, 1, hy], [1, -1, hy]] as const) {
    const out: number[][] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], dp = h - s * p[k], dq = h - s * q[k];
      if (dp >= 0) out.push(p);
      if (dp * dq < 0) { const f = dp / (dp - dq); out.push([0, 1, 2].map((a) => p[a] + (q[a] - p[a]) * f)); }
    }
    poly = out;
  }
  return poly;
}
function look(paint: string, g: THREE.BufferGeometry, M: THREE.Matrix4 | null) {
  if (!g.boundingSphere) g.computeBoundingSphere();
  sphere.copy(g.boundingSphere!);
  if (M) sphere.applyMatrix4(M);
  for (const q of boards) {
    if (sphere.center.distanceTo(q.at) > sphere.radius + q.hx + 2) continue;
    const P = g.getAttribute('position'), I = g.index, T = M ? q.inv.clone().multiply(M) : q.inv, n = I ? I.count : P.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(T);
      if (Math.min(v[0].z, v[1].z, v[2].z) > BEFORE || Math.max(v[0].z, v[1].z, v[2].z) < -0.5) continue;
      // (what is just under its lower edge: a board stands on a slab or a roof's edge)
      if (!q.stands && within(v, q.hx, q.hy + 0.06).some((p) => p[1] < -q.hy && Math.abs(p[2]) < 0.12)) q.stands = true;
      const poly = within(v, q.hx + 0.01, q.hy + 0.01);
      if (!poly.length) continue;
      const z = poly.map((p) => p[2]), z0 = Math.min(...z), z1 = Math.max(...z), key = `${paint} ${Math.round(z1 * 50)}`, was = q.near.get(key) ?? { paint, z0, z1, m2: 0, x0: 9, x1: -9, y0: 9, y1: -9 };
      if (z0 > BEFORE) continue;
      q.near.set(key, was);
      was.z0 = Math.min(was.z0, z0);
      was.z1 = Math.max(was.z1, z1);
      for (const p of poly) (was.x0 = Math.min(was.x0, p[0])), (was.x1 = Math.max(was.x1, p[0])), (was.y0 = Math.min(was.y0, p[1])), (was.y1 = Math.max(was.y1, p[1]));
    }
  }
}
for (const [key, list] of kept.geoms) if (key !== 'glass') for (const { g } of list) look(key, g, null);
for (const [key, p] of kept.parts.paints) if (key !== 'glass') for (const s of p.placed) look(key, p.shapes[s.shape], s.at);

const wrong: string[] = [];
for (const q of boards) {
  const near = [...q.near.values()], bad = near.filter((n) => n.z1 > -HZ - CLEAR + 1e-4), behind = Math.max(...near.map((n) => n.z1).filter((z) => z <= -HZ - CLEAR + 1e-4), -Infinity);
  const house = world.buildings.reduce((m, p) => (Math.hypot(p.x - q.at.x, p.z - q.at.z) < Math.hypot(m.x - q.at.x, m.z - q.at.z) ? p : m)), name = `${q.s.text} (${house.type} ${house.id}, ${q.at.x.toFixed(1)}, ${q.at.y.toFixed(2)}, ${q.at.z.toFixed(1)}, size ${q.s.size ?? 1})`;
  const say = (n: Near) => `${n.paint} from ${n.z0.toFixed(3)} to ${n.z1.toFixed(3)}, x ${n.x0.toFixed(2)}..${n.x1.toFixed(2)} y ${n.y0.toFixed(2)}..${n.y1.toFixed(2)}`;
  // (the hospital's gateway has its board on a beam, the open air behind it)
  const free = q.s.text !== 'ГОРБОЛЬНИЦА' && !q.stands && behind < -HELD;
  if (bad.length) wrong.push(`${name} is met by ${bad.map(say).join('; ')}`);
  else if (free) wrong.push(`${name} hangs ${(-HZ - behind).toFixed(2)} m off the wall`);
  if (all) console.log(`${bad.length ? 'MET ' : free ? 'FREE' : 'ok  '} ${name}\n${near.sort((m, n) => n.z1 - m.z1).slice(0, 9).map((n) => `        ${say(n)}`).join('\n')}`);
}
console.log(`${boards.length} boards, ${wrong.length} wrong`);
assert.ok(boards.length > 40, `only ${boards.length} boards hang`);
assert.equal(wrong.length, 0, `\n${wrong.join('\n')}`);
process.exit(0);
