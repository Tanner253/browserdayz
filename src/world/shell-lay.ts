// The town house came as one picture of all of it, 9 mm a dot at its best: its walls, boards and ceilings were a smear
// from across a room ("the buildings textures dont look that good", the owner, 2026-12-27). Its great faces lie in a
// few planes, measured from its file: each is laid again in the paint the houses beside it have, by the metre, and so are
// the casings and cornices between them. The stair and the balcony keep the picture it came with.
import * as THREE from 'three';
import type { MatKey } from './buildings';
import { WEAR_SPAN } from './wear-data';

/** its ground floor over its own foot; the floors and the ceilings over that; the top of its walls */
const LIFT = 0.18, FLOORS = [0, 3.29], CEILINGS = [3.11, 6.41], TOP = 6.99, ROOF = 6.7;
/** the faces outside and those in its rooms, by the way they look: how far out along it each lies */
const OUTER: Record<string, number[]> = { X: [3.93, 5.5], x: [-3.93, -2.36], Z: [0.72, 7.14], z: [-7.14, -5.57] };
const INNER: Record<string, number[]> = { X: [-3.83, -2.26, -2.22, 1.39], x: [1.21, 2.63, 3.82, 5.4], Z: [-7.04, -5.46, -5.44, 4.24], z: [0.58, 0.62, 4.06, 7.04] };
const near = (list: number[] | undefined, v: number) => !!list?.some((q) => Math.abs(q - v) < 0.012);

/** its rooms: the long part, and the wing across it */
const indoors = (x: number, y: number, z: number) => y < CEILINGS[1] && ((x > -2.27 && x < 3.83 && Math.abs(z) < 7.05) || (x > -3.84 && x < 5.41 && z > -5.47 && z < 0.63));
const kept = (x: number, z: number) => x < -4.1 || (x > 1.2 && x < 3.84 && z > 0.55 && z < 4.3);

function paintOf(way: string, off: number): MatKey | null {
  if (way === 'Y') return near(FLOORS, off) ? 'shell_floor' : near([ROOF], off) ? 'bitumen' : null;
  if (way === 'y') return near(CEILINGS, off) ? 'ceiling' : null;
  return near(OUTER[way], off) ? 'brick_red' : near(INNER[way], off) ? 'int_whole' : null;
}

/** @param g the model's one mesh, @param m where it stands in the model @returns what keeps its picture (in the mesh's frame), and what is laid anew (in the model's) */
export function layShell(g: THREE.BufferGeometry, m: THREE.Matrix4, tile: (key: MatKey) => number): { rest: THREE.BufferGeometry; laid: [MatKey, THREE.BufferGeometry][] } {
  const P = g.getAttribute('position'), index = g.index!, rest: number[] = [], made = new Map<MatKey, { pos: number[]; nor: number[]; uv: number[]; wear: number[]; of: number[] }>();
  const c = [0, 1, 2].map(() => new THREE.Vector3()), e1 = new THREE.Vector3(), n = new THREE.Vector3(), put = (v: number) => Math.round(Math.max(-1, Math.min(1, v / WEAR_SPAN)) * 32767);
  for (let t = 0; t < index.count; t += 3) {
    const id = [0, 1, 2].map((k) => index.getX(t + k));
    id.forEach((i, k) => c[k].fromBufferAttribute(P, i).applyMatrix4(m));
    n.subVectors(c[1], c[0]).cross(e1.subVectors(c[2], c[0])).normalize();
    const a = [n.x, n.y, n.z], ax = a.findIndex((v) => Math.abs(v) > 0.985), off = ax < 0 ? 0 : (c[0].getComponent(ax) + c[1].getComponent(ax) + c[2].getComponent(ax)) / 3 - (ax === 1 ? LIFT : 0);
    e1.addVectors(c[0], c[1]).add(c[2]).divideScalar(3);
    const inside = indoors(e1.x, e1.y - LIFT, e1.z), own = kept(e1.x, e1.z), plane = ax < 0 ? null : paintOf(a[ax] > 0 ? 'XYZ'[ax] : 'xyz'[ax], off);
    // (its ground floor runs out under the walls as a ledge: boards within, a plinth without)
    const face = plane === 'shell_floor' && !inside && !own ? null : plane, key: MatKey | null = face ?? (ax < 0 || own ? null : 'limewash');
    if (!key) {
      rest.push(...id);
      continue;
    }
    if (!made.has(key)) made.set(key, { pos: [], nor: [], uv: [], wear: [], of: [] });
    const to = made.get(key)!, k = 1 / tile(key), outer = face ? key === 'brick_red' || key === 'bitumen' : !inside, wall = ax !== 1;
    const up = e1.y - LIFT > CEILINGS[0] ? 1 : 0;
    for (const p of c) {
      const y = p.y - LIFT, along = ax === 0 ? -p.z * a[0] : p.x * (ax === 2 ? a[2] : 1);
      to.pos.push(p.x, p.y, p.z);
      to.nor.push(...a.map((v) => Math.round(v * 127)), 0);
      to.uv.push(along * k, (wall ? p.y : p.z) * k);
      // (the two sets a wall's corners have: see wearPiece)
      to.wear.push(put(outer ? TOP - y : CEILINGS[up] - y), put(outer ? -1 : y - FLOORS[up]), put(along), put(7));
      to.of.push(128, face && outer && wall ? 255 : 0, outer ? 0 : 255, face && !outer && wall ? 255 : 0);
    }
  }
  const left = g.clone();
  left.setIndex(rest);
  left.computeBoundingSphere();
  return {
    rest: left,
    laid: [...made].map(([key, q]) => {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(q.pos, 3));
      b.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(q.nor), 4, true));
      b.setAttribute('uv', new THREE.Float32BufferAttribute(q.uv, 2));
      b.setAttribute('aWear', new THREE.BufferAttribute(new Int16Array(q.wear), 4, true));
      b.setAttribute('aHouse', new THREE.BufferAttribute(new Uint8Array(q.of), 4, true));
      b.setIndex(Array.from({ length: q.pos.length / 3 }, (_, i) => i));
      b.computeBoundingSphere();
      return [key, b];
    }),
  };
}
