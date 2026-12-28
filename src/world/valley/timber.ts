// Plain timber: boards, beams and poles, each a stick from one point to another, all of one stuff merged into one mesh.
// The valley's fire tower, foot bridge, privy, wash line and crosses are built of it, and the camps' duckboards
// (what is a made thing comes as a model; a plank is a plank). A board wears one board of the planks' own picture,
// picked by its number, and is a shade lighter or darker than the next. What is said to be solid is made so.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { assets } from '../../core/assets';
import { physics, type Surface } from '../../core/physics';
import type { Atmosphere } from '../atmosphere';
import { weathered } from '../weathered';

export type V3 = [number, number, number];
/** the stuffs: sawn wood gone grey, the same darker (old, tarred), bark, sheet iron, painted iron, cloth */
export type Stuff = 'grey' | 'dark' | 'bark' | 'tin' | 'iron' | 'cloth' | 'rope';
const STUFF: Record<Stuff, { tex?: string; colour: number; by?: number; rough?: number; metal?: number; tile: number }> = {
  grey: { tex: 'weathered_brown_planks', colour: 0xc9ccca, by: 1.25, tile: 2.2 },
  dark: { tex: 'weathered_brown_planks', colour: 0x8c8880, by: 1, tile: 2.2 },
  bark: { tex: 'pine_bark', colour: 0xb8b2a8, by: 1, tile: 1.4 },
  tin: { tex: 'rusty_corrugated_iron', colour: 0xffffff, by: 2.2, tile: 2, metal: 0.2 },
  iron: { colour: 0x4d6470, rough: 0.75, metal: 0.25, tile: 1 },
  cloth: { colour: 0xb9b4a6, rough: 0.95, tile: 1 },
  rope: { colour: 0x7d7058, rough: 1, tile: 1 },
};
/** the boards in the planks' picture, one over another */
const ROWS = 13;
const mats = new Map<string, THREE.MeshStandardMaterial>();
const matOf = (atmo: Atmosphere, k: Stuff) => {
  let m = mats.get(k);
  if (!m) {
    const s = STUFF[k], t = s.tex ? assets.pbr(s.tex) : null;
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color(s.colour).multiplyScalar(s.by ?? 1), vertexColors: true, roughness: s.rough ?? 1, metalness: s.metal ?? 0, ...(t ? { map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, aoMap: t.armMap } : {}), ...(k === 'cloth' ? { side: THREE.DoubleSide } : {}) });
    if (s.tex) weathered(atmo, m, s.tex);
    else atmo.register(m);
    mats.set(k, m);
  }
  return m;
};

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
export class Timber {
  private parts = new Map<Stuff, THREE.BufferGeometry[]>();
  private n = 0;
  /** where its frame stands in the world: every point given is in it (x, y up, z), turned by `rot` */
  constructor(private at: V3 = [0, 0, 0], private rot = 0, private seed = 1) {}
  private rand(k: number) { const s = Math.sin((this.n + this.seed * 17.3) * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }
  world([x, y, z]: V3): THREE.Vector3 { const c = Math.cos(this.rot), s = Math.sin(this.rot); return new THREE.Vector3(this.at[0] + x * c + z * s, this.at[1] + y, this.at[2] - x * s + z * c); }
  private push(k: Stuff, g: THREE.BufferGeometry) {
    const shade = 0.78 + 0.34 * this.rand(3), c = new Float32Array(g.getAttribute('position').count * 3).fill(shade);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    (this.parts.get(k) ?? this.parts.set(k, []).get(k)!).push(g);
  }
  /**
   * A sawn piece from a to b, `w` across and `h` deep, its broad side facing `up` as near as may be.
   * `solid`: what it is to walk on or into.
   */
  board(a: V3, b: V3, w: number, h: number, k: Stuff = 'grey', o: { up?: V3; solid?: Surface } = {}) {
    this.n++;
    const p = this.world(a), q = this.world(b), L = p.distanceTo(q), up = o.up ? this.turned(o.up) : new THREE.Vector3(0, 1, 0);
    X.subVectors(q, p).normalize();
    if (Math.abs(X.dot(up)) > 0.98) up.copy(this.turned([1, 0, 0]));
    Z.crossVectors(X, up).normalize();
    Y.crossVectors(Z, X).normalize();
    const g = new THREE.BoxGeometry(L, h, w), uv = g.getAttribute('uv') as THREE.BufferAttribute, pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute;
    const row = Math.floor(this.rand(1) * ROWS), off = this.rand(2), tile = STUFF[k].tile;
    for (let i = 0; i < uv.count; i++) {
      // (its length along the grain; its width within one board of the picture, its edge a sliver of the same)
      const end = Math.abs(nor.getX(i)) > 0.5, across = end ? pos.getZ(i) / w + 0.5 : Math.abs(nor.getY(i)) > 0.5 ? pos.getZ(i) / w + 0.5 : (pos.getY(i) / h + 0.5) * Math.min(1, h / w);
      const along = end ? pos.getY(i) : pos.getX(i);
      if (k === 'tin') uv.setXY(i, (pos.getZ(i) + off * 3) / tile, (pos.getX(i) + off) / tile);
      else uv.setXY(i, along / tile + off, (row + 0.08 + 0.84 * Math.min(1, across * Math.max(1, Math.round(w / 0.22)))) / ROWS + (w > 0.3 ? (across * w) / tile : 0));
    }
    M.makeBasis(X, Y, Z).setPosition(p.x + (q.x - p.x) / 2, p.y + (q.y - p.y) / 2, p.z + (q.z - p.z) / 2);
    this.push(k, g.applyMatrix4(M));
    if (o.solid && physics.world) {
      const r = new THREE.Quaternion().setFromRotationMatrix(M);
      physics.addStaticQuat(physics.R.ColliderDesc.cuboid(L / 2, h / 2, w / 2), o.solid, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 }, { x: r.x, y: r.y, z: r.z, w: r.w });
    }
  }
  private turned([x, y, z]: V3) { const c = Math.cos(this.rot), s = Math.sin(this.rot); return new THREE.Vector3(x * c + z * s, y, -x * s + z * c); }
  /** a round pole from a (r0 thick there) to b (r1), as it was cut: a little out of true */
  pole(a: V3, b: V3, r0: number, r1 = r0, k: Stuff = 'dark', o: { sides?: number; solid?: Surface; bow?: number } = {}) {
    this.n++;
    const p = this.world(a), q = this.world(b), L = p.distanceTo(q), sides = o.sides ?? 7, rows = Math.max(1, Math.round(L / 2.5)), g = new THREE.CylinderGeometry(r1, r0, L, sides, rows);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute, pos = g.getAttribute('position') as THREE.BufferAttribute, off = this.rand(2), tile = STUFF[k].tile, bow = (o.bow ?? 0.006 * L) * (this.rand(5) - 0.5) * 2;
    for (let i = 0; i < uv.count; i++) {
      const y = pos.getY(i) / L;
      pos.setX(i, pos.getX(i) + bow * (1 - 4 * y * y));
      const round = uv.getX(i) * Math.max(1, Math.round((r0 * 6.28) / (k === 'bark' ? tile : tile / 4))) * (k === 'bark' ? 1 : 1 / 4);
      if (k === 'bark') uv.setXY(i, round, (y * L) / tile + off);
      else uv.setXY(i, (y * L) / tile + off, round + off);
    }
    Y.subVectors(q, p).normalize();
    X.set(Math.abs(Y.x) > 0.9 ? 0 : 1, 0, Math.abs(Y.x) > 0.9 ? 1 : 0).cross(Y).normalize();
    Z.crossVectors(X, Y).normalize();
    M.makeBasis(X, Y, Z).setPosition((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    g.applyMatrix4(M);
    this.push(k, g);
    if (o.solid && physics.world) {
      const r = new THREE.Quaternion().setFromRotationMatrix(M), m = (r0 + r1) / 2;
      physics.addStaticQuat(physics.R.ColliderDesc.cylinder(L / 2, m), o.solid, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 }, { x: r.x, y: r.y, z: r.z, w: r.w });
    }
  }
  /** a shape of its own (a cloth, a mound), given in the frame */
  shape(k: Stuff, g: THREE.BufferGeometry) {
    this.n++;
    const m = new THREE.Matrix4().makeRotationY(this.rot).setPosition(...this.at);
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    this.push(k, g.applyMatrix4(m));
  }
  /** a solid slope or slab given by its corners in the frame, not drawn */
  hull(points: V3[], surface: Surface) {
    if (!physics.world) return;
    const d = physics.R.ColliderDesc.convexHull(new Float32Array(points.flatMap((p) => this.world(p).toArray())));
    if (d) physics.addStatic(d, surface, { x: 0, y: 0, z: 0 });
  }
  /** everything laid so far, a mesh for each stuff */
  build(atmo: Atmosphere, name: string): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    for (const [k, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, matOf(atmo, k));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = `${name} ${k}`;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}
