// What stands proud of a building's plain walls and roof: the laid tiles, the frames, sills, gutters, pipes and boards
// (2026-12-27, the owner: "buildings can and should be redone they not look realistic enough"). A BatchedMesh to a
// paint, the paint the walls' own, so no shader more. Houses of one type and paint are alike, so all that is fixed on
// one (its boards, its casings, its sashes) is one shape for each paint and distance, kept once however many such houses
// stand; what falls differently on each (a plate of plaster gone, a broken pane) is a small shape of its own. So a house
// close by is a dozen ranges to draw and not a hundred. Nothing here stops a body or a shot, and nothing here throws a
// shade: what does is laid as a plain box by the building itself (`solid`).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MatKey } from '../buildings';
import { TOUCH } from '../../core/device';
import { cullBatch } from '../batch-cull';

/** A shape shared by every building that asks for it by the same name. */
export interface HousePart {
  paint: MatKey;
  /** its name: the same name is the same shape (say in it all that the shape depends on: sizes, which of its variants) */
  shape: string;
  /** made once for each name, in its own frame: metres, `uv` in metres over the paint's tile, triangles facing out, position + normal + uv only */
  make: () => THREE.BufferGeometry;
  /** where it stands, in the building's frame (its front +z, its floor y = 0) */
  at: THREE.Matrix4;
  /** drawn within so many metres of the eye (taken up to the next of SEEN) */
  far: number;
  /** it falls differently on each house: kept as a shape by itself, not made one with the rest of its house's */
  own?: true;
}
/** the distances a part is drawn within, metres: the few there are, so that a house's parts go together */
const SEEN = [45, 80, 150, 320];

interface Placed { shape: number; at: THREE.Matrix4; far: number }

export class HouseParts {
  private paints = new Map<MatKey, { shapes: THREE.BufferGeometry[]; of: Map<string, number>; placed: Placed[] }>();

  /** Everything one building wears. @param B its frame in the world */
  house(B: THREE.Matrix4, list: HousePart[]) {
    const groups = new Map<string, HousePart[]>();
    for (const p of list) {
      const far = SEEN.find((d) => d >= p.far) ?? p.far;
      // (a phone has not the memory for what is seen from inside a room alone: its rooms are as they were)
      if (TOUCH && far <= SEEN[0]) continue;
      if (p.own) {
        this.stand(p.paint, p.shape, p.make, B.clone().multiply(p.at), far);
        continue;
      }
      const k = `${p.paint}|${far}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(p);
    }
    for (const [k, g] of groups) {
      // (its name is all that is in it and where: two houses with the same are the same)
      const name = g.map((p) => `${p.shape}@${p.at.elements.map((e) => Math.round(e * 500)).join()}`).join(' ');
      this.stand(g[0].paint, name, () => mergeGeometries(g.map((p) => packed(this.once(p)).applyMatrix4(p.at)), false)!, B, Number(k.slice(k.lastIndexOf('|') + 1)));
    }
  }
  /** the small shapes, made once each */
  private made = new Map<string, THREE.BufferGeometry>();
  private once(p: HousePart) {
    const k = `${p.paint}|${p.shape}`;
    if (!this.made.has(k)) this.made.set(k, p.make());
    return this.made.get(k)!;
  }
  private stand(key: MatKey, name: string, make: () => THREE.BufferGeometry, at: THREE.Matrix4, far: number) {
    let paint = this.paints.get(key);
    if (!paint) this.paints.set(key, (paint = { shapes: [], of: new Map(), placed: [] }));
    let shape = paint.of.get(name);
    if (shape === undefined) {
      const g = make();
      if (!g?.getAttribute('position')?.count) return;
      paint.of.set(name, (shape = paint.shapes.push(packed(g)) - 1));
    }
    paint.placed.push({ shape, at, far });
  }

  /** The parts put in the world. @param keep told of each: how it is shown and hidden, where it is, how big, and how far it is drawn */
  build(group: THREE.Group, material: (key: MatKey) => THREE.Material, order: number, keep: (show: (on: boolean) => void, x: number, z: number, r: number, far: number) => void) {
    const s = new THREE.Sphere();
    for (const [key, p] of this.paints) {
      const verts = p.shapes.reduce((n, g) => n + g.getAttribute('position').count, 0), idx = p.shapes.reduce((n, g) => n + g.index!.count, 0);
      const mesh = new THREE.BatchedMesh(p.placed.length, verts, idx, material(key));
      const ids = p.shapes.map((g) => (g.computeBoundingSphere(), mesh.addGeometry(g)));
      for (const it of p.placed) {
        const id = mesh.addInstance(ids[it.shape]);
        mesh.setMatrixAt(id, it.at);
        s.copy(p.shapes[it.shape].boundingSphere!).applyMatrix4(it.at);
        keep((on) => mesh.setVisibleAt(id, on), s.center.x, s.center.z, s.radius, it.far);
      }
      mesh.sortObjects = false;
      mesh.perObjectFrustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = key === 'glass' ? 2 : order;
      mesh.name = `building parts:${key}`;
      cullBatch(mesh);
      group.add(mesh);
      this.count.placed += p.placed.length;
      this.count.shapes += p.shapes.length;
      this.count.triangles += idx / 3;
      for (const g of p.shapes) g.dispose();
    }
    this.paints.clear();
    this.made.clear();
  }

  count = { shapes: 0, placed: 0, triangles: 0 };
}

/** a shape as the card keeps it: indexed, its normals in four bytes, nothing else but where and which way */
function packed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.getAttribute('position').count, N = g.getAttribute('normal'), out = new THREE.BufferGeometry(), facing = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) facing[i * 4 + k] = Math.round(N.getComponent(i, k) * 127);
  out.setAttribute('position', g.getAttribute('position').clone());
  out.setAttribute('normal', new THREE.BufferAttribute(facing, 4, true));
  out.setAttribute('uv', g.getAttribute('uv'));
  out.setIndex(g.index ? new THREE.BufferAttribute(new Uint32Array(g.index.array), 1) : new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
  return out;
}

/** An opening in one of the outside walls, in the building's frame: `a`..`b` along x (front, back) or z (left, right). */
export interface Hole { side: 'front' | 'back' | 'left' | 'right'; a: number; b: number; bottom: number; top: number; kind: 'door' | 'window' | 'gap' | 'grille' | /** another part of the same building stands against it here */ 'join'; storey: number }

/** What the maker of a building's outside is told of it. x runs along the front, z out of it (front +z), y up from the floor. */
export interface HouseJob {
  /** the building's type (`house_small`, `barn`, `izba`, ...: BuildingType in src/world/worldgen/layout.ts) */
  type: string;
  /** its own number: every choice made of dice seeded by it, so that a house is the same each time */
  seed: number;
  ext: MatKey;
  roof: MatKey;
  roofType: 'gable' | 'shed' | 'flat';
  /** the outside of its walls: x from -w/2 to w/2, z from -d/2 to d/2 */
  w: number;
  d: number;
  /** the top of its walls, and how high its ridge (gable) or its high edge (shed) is over that */
  H: number;
  rise: number;
  /** the roof's lean, radians; how long a slope is from the ridge to its edge; how far it goes out past the gable ends (-x, +x) */
  ang: number;
  slope: number;
  over: [number, number];
  /** a gable end that stands against a neighbour's: nothing may stand out of it */
  against: [boolean, boolean];
  /** a flat roof that is walked on: its height, and that of the wall round it */
  deck: number | null;
  holes: Hole[];
  /** the foot of each storey's outside walls, from the ground up, over the floor (their picture is laid anew from each) */
  storeys: number[];
  /** the sides it has walls of its own on (a building of several boxes stood together has none where two meet) */
  sides: Hole['side'][];
  /** a public building with a face of its own drawn for it: bands, piers, surrounds, a painted foot */
  dressed: boolean;
  /** what its window and door frames, corner boards and casings are painted */
  frames: MatKey;
  /** somebody lived in it: a stove, a chimney */
  lived: boolean;
  /** how high the ground is at a place in the building's frame, over its floor */
  ground: (x: number, z: number) => number;
  /** metres one picture of a paint covers */
  tile: (key: MatKey) => number;
  /** a plain box seen from any distance, that throws a shade; 36 corners of the world's memory for each: for what makes the outline */
  solid: (key: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, frame?: THREE.Matrix4) => void;
  /** any other shape */
  part: (p: HousePart) => void;
}

/** A box with its picture laid by the metre, the way the walls' are; the grain of boards along its longest side. */
export function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile: number, wood = false): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), P = g.getAttribute('position'), U = g.getAttribute('uv');
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, across = [dz > dy, dx > dz, dx > dy];
  for (let i = 0; i < 24; i++) {
    const f = i >> 3, u = f === 0 ? P.getZ(i) : P.getX(i), v = f === 1 ? P.getZ(i) : P.getY(i);
    if (wood && across[f]) U.setXY(i, v / tile, u / tile);
    else U.setXY(i, u / tile, v / tile);
  }
  return g;
}

/** several shapes as one */
export const joined = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;

const _m = new THREE.Matrix4();
/** moved to a place */
export const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
/** turned about y, then moved */
export const turned = (x: number, y: number, z: number, rot: number) => new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
/** a side's own frame: x along the wall (to the right, seen from outside), y up, z out of it from its outer face */
export function sideFrame(side: Hole['side'], w: number, d: number): THREE.Matrix4 {
  const rot = side === 'front' ? 0 : side === 'back' ? Math.PI : side === 'left' ? -Math.PI / 2 : Math.PI / 2;
  const o = side === 'front' || side === 'back' ? d / 2 : w / 2;
  return new THREE.Matrix4().makeRotationY(rot).multiply(_m.makeTranslation(0, 0, o));
}
