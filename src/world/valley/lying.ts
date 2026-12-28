// Models of the valley's that lie as nothing off a shelf does: the plane on its slope and its wing at the wood's edge,
// a cart on its side at the foot of the tip, panels of the pasture's fence knocked flat, a ladder against a wall. Each
// is set to the ground it lies on and turned on it; what is big is solid by its own light copy.

import * as THREE from 'three';
import { assets } from '../../core/assets';
import { physics, type Surface } from '../../core/physics';
import { CRASH, LOOKOUT, TOWER } from '../../sim/valley';
import { turnOf } from '../lod-set';
import { LAID, SEAT, footFor, seat, seatKind } from '../seat';

export interface Lying {
  kind: string;
  x: number;
  z: number;
  /** its turn about the upright, then how it is tipped (radians: about its own x, its own z), over the lie of the ground */
  rot: number;
  tip?: [number, number];
  /** metres over the ground (let into it, less than nothing) */
  up?: number;
  scale?: number;
  /** how far each way the ground it lies to is read */
  span?: number;
  solid?: Surface;
  /** solid by its own faces and not by the hull round it */
  exact?: boolean;
}

const A = CRASH.at, T = TOWER.level, UP = LOOKOUT.deck + 0.03;
export const LYING: Lying[] = [
  { kind: 'an2_wreck', x: A.x, z: A.z, rot: A.rot, up: -1.15, span: 4.5, tip: [0.11, 0.13], solid: 'metal', exact: true },
  { kind: 'an2_wing', x: -654.5, z: 346.5, rot: 1.15, up: -0.12, span: 2.5, tip: [0, 0.06], solid: 'metal' },
  // (the pasture's fence, the panels it carried away)
  { kind: 'fence_grey', x: -641.6, z: 372.6, rot: 0.9, up: 0.06, tip: [-1.45, 0] }, { kind: 'fence_grey', x: -636, z: 372, rot: 0.2, up: 0.05, tip: [-1.5, 0.05] }, { kind: 'fence_grey', x: -633.4, z: 379.6, rot: 2.2, up: 0.07, tip: [-1.42, 0] },
  { kind: 'fence_grey', x: -646.2, z: 373.4, rot: 0.62, up: 0.02, tip: [-0.5, 0] }, { kind: 'fence_grey', x: -632.6, z: 364.6, rot: 0.7, up: 0, tip: [-0.35, 0.06] },
  // (the tops it took off the wood)
  { kind: 'dead_tree_trunk_02', x: -664.6, z: 342.4, rot: 0.9, scale: 1.25, solid: 'wood' }, { kind: 'dead_tree_trunk_02', x: -673, z: 333, rot: 2.3, solid: 'wood' }, { kind: 'dead_tree_trunk_02', x: -683.4, z: 314, rot: 1.4, scale: 1.1, solid: 'wood' },
  { kind: 'dry_branches_medium_01', x: -661, z: 345.4, rot: 0.4, scale: 1.5 }, { kind: 'dry_branches_medium_01', x: -668.6, z: 336.4, rot: 2.4, scale: 1.7 }, { kind: 'dry_branches_medium_01', x: -656.2, z: 351.4, rot: 1.2, scale: 1.4 }, { kind: 'dry_branches_medium_01', x: -676.4, z: 324.8, rot: 3.4, scale: 1.6 },
  // (the watch's own, up in the tower's cab: a table with the wireless on it, a stool, a roll to sleep in)
  { kind: 'WoodenTable_01', x: T.x + 2.1, z: T.z - 1.5, rot: Math.PI / 2, up: UP, solid: 'wood' }, { kind: 'vintage_radio_transceiver', x: T.x + 2.15, z: T.z - 1.8, rot: -1.3, up: UP + 0.52 }, { kind: 'painted_wooden_stool', x: T.x + 1.3, z: T.z - 1.6, rot: 0.4, up: UP }, { kind: 'binoculars', x: T.x + 2, z: T.z - 1.1, rot: 0.9, up: UP + 0.52 },
  { kind: 'sleeping_bag', x: T.x - 0.6, z: T.z + 2.2, rot: 0.1, up: UP }, { kind: 'metal_jerrycan_green', x: T.x + 2.3, z: T.z + 2.2, rot: 0.5, up: UP },
  // (off the end of the tip)
  { kind: 'ore_cart', x: -783.4, z: 404.4, rot: 0.7, up: 0.42, tip: [1.7, 0.12], solid: 'metal' },
  { kind: 'mine_timber', x: -799.4, z: 428.4, rot: 0.2, up: 0.15, tip: [0, 1.36], scale: 0.9 },
];

/** how a thing lies on the ground under it: its middle's height, and the ground's own fall there */
export function lie(q: Lying, ground: (x: number, z: number) => number): THREE.Matrix4 {
  const s = q.span ?? 0.9, h = (dx: number, dz: number) => ground(q.x + dx, q.z + dz), k = q.scale ?? 1;
  const up = new THREE.Vector3(h(-s, 0) - h(s, 0), 2 * s, h(0, -s) - h(0, s)).normalize(), y = (h(0, 0) * 2 + h(-s, 0) + h(s, 0) + h(0, -s) + h(0, s)) / 6;
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(q.tip?.[0] ?? 0, q.rot, q.tip?.[1] ?? 0, 'YXZ')));
  return new THREE.Matrix4().compose(new THREE.Vector3(q.x, y + (q.up ?? 0), q.z), turn, new THREE.Vector3(k, k, k));
}

/**
 * A trunk or a bough is laid as every other on the map is (src/world/seat.ts) and not by hand: how each of a kind lies,
 * its model's points told as they come. (Set by its middle on the ground's fall, a bent one had its ends in the air.)
 */
function felled(kind: string, model: THREE.Object3D, ground: (x: number, z: number) => number): ((q: Lying) => THREE.Matrix4) | null {
  const how = seatKind(kind);
  if (!how) return null;
  const [over, end] = LAID[kind] ?? [0, 0], laid = new THREE.Matrix4().makeRotationZ(end).multiply(new THREE.Matrix4().makeRotationX(over)), v = new THREE.Vector3(), box = new THREE.Box3(), pts: number[] = [];
  model.traverse((o) => {
    const p = (o as THREE.Mesh).geometry?.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (p) for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(laid)), pts.push(v.x, v.y, v.z);
  });
  const mid = box.getCenter(new THREE.Vector3());
  for (let i = 0; i < pts.length; i += 3) (pts[i] -= mid.x), (pts[i + 1] -= box.min.y), (pts[i + 2] -= mid.z);
  const foot = footFor(kind, pts, 0), set = new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z).multiply(laid);
  return (q) => {
    const it = { kind, x: q.x, y: ground(q.x, q.z), z: q.z, rot: q.rot, scale: q.scale ?? 1 }, lean = seat(ground, it, foot, SEAT[how])!;
    return new THREE.Matrix4().compose(new THREE.Vector3(q.x, lean[2], q.z), turnOf({ ...it, lean }), new THREE.Vector3().setScalar(it.scale)).multiply(set);
  };
}

export async function layLying(list: Lying[], ground: (x: number, z: number) => number, ready: (o: THREE.Object3D) => Promise<unknown>): Promise<THREE.Group> {
  const group = new THREE.Group(), byKind = new Map<string, Lying[]>();
  group.name = 'valley lying';
  for (const q of list) if (assets.manifest.models[q.kind]) (byKind.get(q.kind) ?? byKind.set(q.kind, []).get(q.kind)!).push(q);
  await Promise.all([...byKind].map(async ([kind, all]) => {
    const near = await assets.model(kind), last = assets.manifest.models[kind].lods.length, light = last ? await assets.model(kind, last) : near;
    near.updateMatrixWorld(true);
    light.updateMatrixWorld(true);
    const lies = felled(kind, near, ground) ?? ((q: Lying) => lie(q, ground));
    // (each of a kind drawn as one list, a model's every part of it)
    near.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mesh = new THREE.InstancedMesh(m.geometry, m.material, all.length);
      all.forEach((q, i) => mesh.setMatrixAt(i, lies(q).multiply(m.matrixWorld)));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    });
    if (!physics.world) return;
    for (const q of all) {
      if (!q.solid) continue;
      const M = lies(q), pos: number[] = [], index: number[] = [], v = new THREE.Vector3();
      light.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const p = m.geometry.getAttribute('position'), from = pos.length / 3, to = M.clone().multiply(m.matrixWorld);
        for (let i = 0; i < p.count; i++) pos.push(...v.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(to).toArray());
        const ix = m.geometry.index;
        for (let i = 0; i < (ix ? ix.count : p.count); i++) index.push(from + (ix ? ix.getX(i) : i));
      });
      const d = q.exact ? physics.R.ColliderDesc.trimesh(new Float32Array(pos), new Uint32Array(index)) : physics.R.ColliderDesc.convexHull(new Float32Array(pos));
      if (d) physics.addStatic(d, q.solid, { x: 0, y: 0, z: 0 });
    }
  }));
  await ready(group).catch(() => {});
  return group;
}
