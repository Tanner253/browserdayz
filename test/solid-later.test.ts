// Boulders made solid only when wanted answer every ray as they would made all at once (src/core/solid-later.ts).
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { netMet, SolidLater } from '../src/core/solid-later';

const ok = (is: boolean, what: string) => {
  if (!is) throw new Error(what);
  console.log(`ok   ${what}`);
};
await RAPIER.init();
let seed = 7;
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);

// a lumpy stone, hollow on one side, open underneath as the scans are
const g = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, 2.2), a = g.getAttribute('position');
for (let i = 0; i < a.count; i++) {
  const k = 1 + 0.25 * Math.sin(a.getX(i) * 7) * Math.cos(a.getZ(i) * 5) - (a.getX(i) > 0.4 ? 0.35 : 0);
  a.setXYZ(i, a.getX(i) * k, a.getY(i) * k * 0.8, a.getZ(i) * k);
}
const net = { at: Float64Array.from(a.array), index: g.index!.array };
const reach = 1.4;
const all = new RAPIER.World({ x: 0, y: 0, z: 0 }), wanted = new RAPIER.World({ x: 0, y: 0, z: 0 }), later = new SolidLater();
const N = 260;
for (let n = 0; n < N; n++) {
  const at = { x: (rnd() - 0.5) * 700, y: rnd() * 6, z: (rnd() - 0.5) * 700 }, scale = 0.6 + rnd() * 6, t = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() - 0.5, rnd() * 6.3, rnd() - 0.5)), q = { x: t.x, y: t.y, z: t.z, w: t.w };
  const verts = Float32Array.from(net.at, (v) => v * scale), desc = () => RAPIER.ColliderDesc.trimesh(verts, new Uint32Array(net.index)).setTranslation(at.x, at.y, at.z).setRotation(q);
  all.createCollider(desc());
  later.add(at, reach * scale, () => wanted.createCollider(desc()), (from, dir, len) => netMet(net, at, q, scale, from, dir, len));
}
all.step();
const M = 6000;
let hits = 0, off = 0, most = 0;
for (let k = 0; k < M; k++) {
  const from = { x: (rnd() - 0.5) * 700, y: 1 + rnd() * 3, z: (rnd() - 0.5) * 700 }, to = new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.06, rnd() - 0.5).normalize(), dir = { x: to.x, y: to.y, z: to.z }, len = 20 + rnd() * 500;
  const ray = new RAPIER.Ray(from, dir), want = all.castRay(ray, len, true);
  let toi = wanted.castRay(ray, len, true)?.timeOfImpact ?? Infinity;
  later.met(from, dir, Math.min(len, toi));
  for (const c of later.fresh) {
    const h = c.castRay(ray, Math.min(len, toi), true);
    if (h >= 0 && h < toi) toi = h;
  }
  if (k % 3 === 0) {
    wanted.step();
    later.fresh.length = 0;
  }
  if (want) hits++;
  const apart = Math.abs((want?.timeOfImpact ?? -1) - (toi === Infinity ? -1 : toi));
  most = Math.max(most, apart);
  if (apart > 1e-3) off++;
}
ok(hits > 500, `${hits} of ${M} rays met a boulder`);
ok(off === 0, `each met the same one at the same place (at most ${most.toExponential(1)} m apart)`);

// near the eye: every one within reach of a walk is made before it is reached, and none far off
const spent = new SolidLater();
const made: number[] = [];
for (let n = 0; n < 400; n++) {
  const x = n * 5;
  spent.add({ x, y: 0, z: (n % 7) * 4 }, 2, () => (made.push(x), null as never));
}
let late = 0;
for (let f = 0; f < 3000; f++) {
  const x = (f / 60) * 25;
  spent.tick({ x, y: 1.6, z: 0 });
  spent.fresh.length = 0;
  for (let n = 0; n < 400; n++) if (Math.abs(n * 5 - x) < 24 && f > 60 && !made.includes(n * 5)) late++;
}
ok(late === 0, 'driven past at 25 metres a second, all are solid before they are 24 metres off');
ok(spent.left > 100, `${spent.left} of 400 never wanted, never made`);
