// What the relief on the buildings comes to, without a browser: npx tsx src/dev/parts-count.ts [type]
// Shapes and triangles kept, places stood, and faults (a NaN, a face turned inside out against its normals, an empty shape).
import fs from 'node:fs';
import * as THREE from 'three';
import { assets } from '../core/assets';
import { physics } from '../core/physics';
import { Buildings } from '../world/buildings';
import { hungThings } from '../world/house/hung';
import { generateWorld } from '../world/worldgen';

assets.manifest = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8'));
await physics.init();
const world = generateWorld(), b = new Buildings(world, null as never);
const t0 = performance.now();
b.plan();
const parts = (b as unknown as { parts: { paints: Map<string, { shapes: THREE.BufferGeometry[]; of: Map<string, number>; placed: { shape: number; at: THREE.Matrix4; far: number }[] }> } }).parts;
let shapes = 0, tris = 0, verts = 0, placed = 0, near = 0;
const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3(), n = new THREE.Vector3(), at = new THREE.Vector3(), only = process.argv[2] && world.buildings.find((k) => k.type === process.argv[2]);
for (const [paint, P] of parts.paints) {
  const names = [...P.of.keys()];
  let t = 0, v = 0;
  P.shapes.forEach((g, i) => {
    const A = g.getAttribute('position'), N = g.getAttribute('normal'), I = g.index!;
    t += I.count / 3; v += A.count;
    for (let k = 0; k < A.count; k++) if (!Number.isFinite(A.getX(k) + A.getY(k) + A.getZ(k) + g.getAttribute('uv').getX(k) + g.getAttribute('uv').getY(k))) { console.log('NaN', paint, names[i].slice(0, 100)); break; }
    let back = 0;
    for (let k = 0; k < I.count; k += 3) {
      const [a, c, d] = [I.getX(k), I.getX(k + 1), I.getX(k + 2)];
      p.fromBufferAttribute(A, a); q.fromBufferAttribute(A, c).sub(p); r.fromBufferAttribute(A, d).sub(p); n.crossVectors(q, r);
      if (n.lengthSq() > 1e-12 && n.dot(at.fromBufferAttribute(N, a)) < 0) back++;
    }
    if (back) console.log('inside out', back, 'of', I.count / 3, paint, names[i].slice(0, 90));
  });
  if (only) for (const s of P.placed) { at.setFromMatrixPosition(s.at); if (Math.hypot(at.x - only.x, at.z - only.z) < 12) { near += P.shapes[s.shape].index!.count / 3; console.log(paint, s.far, P.shapes[s.shape].index!.count / 3, names[s.shape].slice(0, 70)); } }
  shapes += P.shapes.length; tris += t; verts += v; placed += P.placed.length;
  console.log(paint.padEnd(16), 'shapes', P.shapes.length, 'placed', P.placed.length, 'triangles', t);
}
// (by how far off they are drawn: a shape counts at the furthest it is asked for)
const reach = new Map<number, number>();
for (const P of parts.paints.values()) P.shapes.forEach((g, i) => { const far = Math.max(...P.placed.filter((s) => s.shape === i).map((s) => s.far)); reach.set(far, (reach.get(far) ?? 0) + (g.getAttribute('position').count * 24 + g.index!.count * 4) / 1e6); });
console.log([...reach].sort((a, c) => a[0] - c[0]).map(([d, mb]) => `${d} m: ${mb.toFixed(1)} MB`).join(', '));
console.log({ shapes, placed, tris, verts, MB: +((verts * 24 + tris * 12) / 1e6).toFixed(1), near, hung: hungThings.length, planMs: Math.round(performance.now() - t0) });
process.exit(0);
