// What the hands and the gun do when nothing is asked of them, and the few things seen beside them: a breath that never
// comes round the same, the sun's shadow of the gun on the hands, a spent case with the shape of one.
// Looks only: nothing here is read by a shot. What moves the aim is in weapons.ts, and is left as it was.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** a number for a whole number, the same every time, -1..1 */
const at = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};
/** a slow wander, -1..1, about one turn a unit of `t`, that never comes round again */
export function wander(t: number, which: number): number {
  const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10), n = which * 57;
  return at(i + n) * (1 - u) + at(i + 1 + n) * u;
}

/**
 * Standing still with a gun up. It was one sine on the height of the gun and another on the pack's own drawing, 4.4 s
 * long: "the idle animation loops weird" (the owner, 2026-12-27). A breath is in quicker than it is out, no two are as
 * long or as deep, and between them the hands wander by a few hundredths of an inch, each way by itself.
 */
export class Breath {
  /** how full the chest is, 0..1 */
  full = 0;
  readonly pos = new THREE.Vector3();
  readonly rot = new THREE.Vector3();
  private phase = 0;
  private t = 0;

  /** `hard` 0..1: how blown whoever holds it is */
  step(dt: number, hard = 0) {
    this.t += dt;
    const t = this.t;
    this.phase = (this.phase + dt * (0.235 + 0.05 * wander(t * 0.17, 1) + 0.3 * hard)) % 1;
    // (in over two fifths of it, out over the rest, and a rest at the bottom)
    const k = this.phase, x = k < 0.4 ? THREE.MathUtils.smootherstep(k, 0, 0.4) : 1 - THREE.MathUtils.smootherstep(k, 0.4, 0.92);
    const deep = 0.85 + 0.25 * wander(t * 0.11, 2) + 0.7 * hard;
    this.full = x * deep;
    this.pos.set(0.0011 * wander(t * 0.43, 3) + 0.0004 * wander(t * 1.9, 4), 0.0036 * (this.full - 0.4) + 0.0007 * wander(t * 0.61, 5), 0.0012 * (this.full - 0.4) + 0.0008 * wander(t * 0.37, 6));
    this.rot.set(0.0052 * (this.full - 0.4) + 0.003 * wander(t * 0.52, 7) + 0.0006 * wander(t * 3.1, 8), 0.0045 * wander(t * 0.4, 9) + 0.0006 * wander(t * 2.7, 10), 0.0065 * wander(t * 0.31, 11));
  }
}

/**
 * The sun's shadow of the gun and the hands on one another: they were the one thing in the picture with none, so a hand
 * was laid beside a gun and not round it. One small map, fitted to what is held (a texel is a millimetre and a half).
 */
export function handShadow(sun: THREE.DirectionalLight, scene: THREE.Scene) {
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const c = sun.shadow.camera;
  c.left = c.bottom = -0.78;
  c.right = c.top = 0.78;
  c.near = 0.2;
  c.far = 4;
  c.updateProjectionMatrix();
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.0022;
  sun.shadow.radius = 1.6;
  scene.add(sun.target);
}
const HELD_AT = new THREE.Vector3(0.05, -0.14, -0.5);
/** the map kept on what is held as the head turns: the hands' scene stands still and the eye turns in it */
export function aimHandShadow(sun: THREE.DirectionalLight, toSun: THREE.Vector3, eye: THREE.Quaternion) {
  sun.target.position.copy(HELD_AT).applyQuaternion(eye);
  sun.position.copy(toSun).multiplyScalar(2).add(sun.target.position);
}
/** everything solid in the hands' scene in that shadow (glass, marks and flames are not) */
export function shadeEachOther(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const std = (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial;
    m.receiveShadow = std;
    m.castShadow = std && !m.material.transparent;
  });
}

/** Spent brass, turned on a lathe from the outline of one: rim, the groove cut before it, the wall, and a rifle's shoulder and neck, open at the mouth. */
export type CaseKind = 'short' | 'long' | 'hull';
/** the brass, and the plastic of a shotgun's hull (its second group of triangles) */
export const caseLooks = (of: (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial, brass: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial[] => [
  of(brass), of({ name: 'spent hull', color: 0x7d1812, metalness: 0, roughness: 0.42 }),
];
export function caseShape(kind: CaseKind): THREE.BufferGeometry {
  if (kind === 'hull') return hullShape();
  const long = kind === 'long', line = long
    ? [[0, 0], [0.0058, 0], [0.0061, 0.0004], [0.0061, 0.0014], [0.0051, 0.0019], [0.0051, 0.0027], [0.006, 0.0034], [0.0057, 0.04], [0.0041, 0.045], [0.0041, 0.053], [0.0037, 0.053], [0.0037, 0.046], [0, 0.04]]
    : [[0, 0], [0.0047, 0], [0.005, 0.0003], [0.005, 0.0012], [0.0042, 0.0016], [0.0042, 0.0022], [0.0049, 0.0028], [0.0048, 0.019], [0.0044, 0.019], [0.0043, 0.012], [0, 0.009]];
  const g = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(x, y - (long ? 0.0265 : 0.0095))), 14);
  // (all of it the first material's: the hull has two)
  g.addGroup(0, g.index!.count, 0);
  return g;
}

/** A twelve gauge shell as it is thrown out: a brass head, a red hull opened out at the mouth where its crimp was. */
function hullShape() {
  const lathe = (line: number[][]) => new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(x, y - 0.033)), 14);
  const g = mergeGeometries([
    lathe([[0, 0], [0.0108, 0], [0.0111, 0.0006], [0.0111, 0.0016], [0.0102, 0.0022], [0.0103, 0.016], [0.0099, 0.0164]]),
    lathe([[0.0099, 0.016], [0.0101, 0.018], [0.01, 0.06], [0.0104, 0.066], [0.0097, 0.066], [0.0093, 0.06], [0.0093, 0.02], [0, 0.018]]),
  ], true);
  return g;
}

/** how much of what falls on each kind of ground comes back up, and in what colour (less than the ground's own: whoever holds the gun stands in half of it) */
const BOUNCE: Record<string, [number, number, number]> = { sand: [0.31, 0.255, 0.185], grass: [0.09, 0.11, 0.05], dirt: [0.15, 0.12, 0.085], gravel: [0.2, 0.18, 0.155], rock: [0.2, 0.175, 0.15], snow: [0.6, 0.63, 0.68] };
const PLAIN: [number, number, number] = [0.18, 0.168, 0.15];
const _g = new THREE.Color();
/** the light that comes up off the ground onto the underside of a gun: warm over sand in the sun, green over grass, next to none under a roof; it changes as one walks, not at a line */
export function groundGlow(to: THREE.Color, kind: string | null, sun: THREE.DirectionalLight, high: number, sky: number, dt: number) {
  const b = BOUNCE[kind ?? ''] ?? PLAIN, on = (sun.intensity * Math.max(0.05, high)) / Math.PI;
  _g.setRGB(b[0] * (sun.color.r * on + sky * 0.32), b[1] * (sun.color.g * on + sky * 0.35), b[2] * (sun.color.b * on + sky * 0.4));
  to.lerp(_g, 1 - Math.exp(-5 * dt));
}
