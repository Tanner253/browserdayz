// Spent cases in the world. One seen leaving the gun was gone in the air half a second later (weapons.ts throws that one,
// in the hands' own scene): this is the one that comes down beside whoever fired, bounces, rolls to a stop and lies
// there with the others for a while. Two draws for all of them; each falls to a floor found once, as it is thrown.

import * as THREE from 'three';
import { SOLID_GROUPS, physics } from '../core/physics';
import type { Atmosphere } from '../world/atmosphere';
import { caseLooks, caseShape, type CaseKind } from './weapon-feel';

const MOST = 56, LIES = 45, FADES = 2;
interface Case { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; spin: number; floor: number; t: number; hits: number; wait: number }
const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _hidden = new THREE.Matrix4().makeScale(0, 0, 0);

const KINDS: CaseKind[] = ['short', 'long', 'hull'];

export class Cases {
  private readonly kinds: { mesh: THREE.InstancedMesh; all: Case[]; next: number; r: number }[] = [];

  constructor(scene: THREE.Scene, atmo: Atmosphere) {
    // (not quite all metal: out here a whole one shows only what little sky there is for it to mirror, and is brown)
    const looks = caseLooks((o) => new THREE.MeshStandardMaterial(o), { name: 'spent brass', color: 0xdca84a, metalness: 0.74, roughness: 0.27 });
    for (const m of looks) atmo.register(m);
    for (const kind of KINDS) {
      const mesh = new THREE.InstancedMesh(caseShape(kind), looks as unknown as THREE.Material, MOST);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.count = 0;
      scene.add(mesh);
      this.kinds.push({ mesh, all: [], next: 0, r: kind === 'hull' ? 0.0111 : kind === 'long' ? 0.0061 : 0.005 });
    }
  }

  /** @param after how long it has been in the air already, in the hands' own scene: it is not shown twice */
  throw(at: THREE.Vector3, v: THREE.Vector3, kind: CaseKind, after = 0) {
    const k = this.kinds[KINDS.indexOf(kind)];
    // (where it will come down, near enough: half a second on)
    const g = physics.raycast({ x: at.x + v.x * 0.5, y: at.y + 0.1, z: at.z + v.z * 0.5 }, { x: 0, y: -1, z: 0 }, 4, SOLID_GROUPS);
    if (!g) return;
    const c = (k.all[k.next] ??= { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, floor: 0, t: 0, hits: 0, wait: 0 });
    k.next = (k.next + 1) % MOST;
    c.p.copy(at);
    c.v.copy(v);
    c.q.setFromEuler(_e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    c.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    c.spin = 18 + Math.random() * 22;
    c.floor = g.point.y + k.r * 0.8;
    c.t = c.hits = 0;
    c.wait = after;
  }

  update(dt: number) {
    for (const k of this.kinds) {
      if (!k.all.length) continue;
      let moved = false;
      for (let i = 0; i < k.all.length; i++) {
        const c = k.all[i];
        if (c.t > LIES + FADES) continue;
        const was = c.t;
        c.t += dt;
        const lies = c.hits > 3;
        if (lies && was > 0.05 && c.t < LIES) continue;
        moved = true;
        if (!lies) {
          // (a slow frame is not a step through the floor)
          const h = Math.min(dt, 0.05);
          c.v.y -= 9.81 * h;
          c.p.addScaledVector(c.v, h);
          c.q.premultiply(_q.setFromAxisAngle(c.axis, c.spin * h));
          if (c.p.y < c.floor) {
            c.p.y = c.floor;
            c.hits++;
            c.v.set(c.v.x * 0.55 + (Math.random() - 0.5) * 0.3, Math.abs(c.v.y) * (0.24 + Math.random() * 0.14), c.v.z * 0.55 + (Math.random() - 0.5) * 0.3);
            c.spin *= 0.6;
            // (come to rest on its side, any way round)
            if (c.hits > 3 || c.v.y < 0.25) {
              c.hits = 4;
              c.q.setFromEuler(_e.set(Math.PI / 2, 0, Math.random() * 6.28, 'YXZ')).premultiply(_q.setFromAxisAngle(_s.set(0, 1, 0), Math.random() * 6.28));
            }
          }
        }
        const left = c.t > LIES ? Math.max(0, 1 - (c.t - LIES) / FADES) : 1;
        k.mesh.setMatrixAt(i, c.t < c.wait || left <= 0 ? _hidden : _m.compose(c.p, c.q, _s.setScalar(left)));
      }
      k.mesh.count = k.all.length;
      if (moved) k.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
