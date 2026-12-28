// How our own hands close on a gun whose pack was drawn round another gun (2026-12-28, the owner: "all hand placement
// needs to look like the hand is holding the gun"). ./hands-on.ts lays our hand on the pack's; where the pack's hand
// holds something this gun does not have there (the launcher and the VSSK are played on the .50's hands, the double
// barrel's own maker held it with open hands), it is given a hold of its own here: where the wrist is on the gun, which way
// the hand lies, how far each finger is closed and where the pad of the thumb is. The figures are worked out on the gun's
// own skin by src/dev/fp-close.ts (`B.close` on the bench) and written down, so that nothing is searched for in the game.
// The hold is let go as the pack's own movement takes its hand off the gun, and taken again as it comes back.
import * as THREE from 'three';
import { bent } from './arms';

export type HoldSide = 'L' | 'R';
export interface FpHold {
  /** the piece it holds, when that is not the gun's body: what tips or slides takes the hand with it */
  on?: string;
  /** the wrist, in the gun's own space (x to the muzzle, y up, z to its right; metres) */
  at: [number, number, number];
  /** which way the hand lies, wrist to knuckles, and which way its palm looks */
  fingers: [number, number, number];
  palm: [number, number, number];
  /** first finger to little one: how far each joint is turned in from straight, radians */
  curl: [number, number, number][];
  /** the pad of the thumb from the wrist: along the hand, out of the palm, toward the first finger (metres) */
  thumb?: [number, number, number];
  /** which way the thumb's middle stands out, in the same three */
  bow?: [number, number, number];
}

export const FP_HOLDS: Record<string, Partial<Record<HoldSide, FpHold>>> = {
  // (the AK's own maker held its fore-end on an open palm, and the two other rifles played on it stood in the same hands: the
  // first finger was on the AK's trigger, not on theirs)
  ak: {
    L: { at: [0.047, 0.028, -0.046], fingers: [0.661, 0.02, 0.751], palm: [-0.066, 0.997, 0.032], curl: [[0.57, 1.23, 0.84], [0.8, 1.23, 0.84], [0.89, 1.36, 0.93], [0.94, 1.41, 0.98]], thumb: [0.069, 0.046, 0.058], bow: [-0.843, 0.105, 0.527] },
    R: { at: [-0.308, -0.034, 0.031], fingers: [1, 0, 0.03], palm: [0.03, 0.099, -0.995], curl: [[0.15, 0.55, 0.27], [0.44, 0.75, 1.02], [0.48, 0.79, 0.96], [0.35, 0.62, 1.02]], thumb: [0.089, 0.056, 0.036], bow: [-0.508, 0.609, 0.609] },
  },
  a91: {
    L: { at: [-0.008, 0.025, -0.046], fingers: [0.661, 0.02, 0.751], palm: [-0.066, 0.997, 0.032], curl: [[0.73, 1.14, 0.78], [0.83, 1.28, 0.87], [0.89, 1.36, 0.93], [0.94, 1.41, 0.98]], thumb: [0.077, 0.046, 0.058], bow: [-0.843, 0.105, 0.527] },
    R: { at: [-0.282, -0.026, 0.03], fingers: [1, 0, 0.03], palm: [0.03, 0.099, -0.995], curl: [[0.12, 0.6, 0.3], [0.67, 1.06, 0.96], [0.7, 1.1, 0.84], [0.6, 1.01, 0.69]], thumb: [0.097, 0.055, 0.016], bow: [-0.508, 0.609, 0.609] },
  },
  ar15: {
    L: { at: [0.056, 0.038, -0.041], fingers: [0.661, 0.02, 0.751], palm: [-0.066, 0.997, 0.032], curl: [[0.73, 1.14, 0.78], [0.86, 1.32, 0.9], [0.96, 1.45, 0.99], [1.01, 1.5, 1.04]], thumb: [0.069, 0.046, 0.058], bow: [-0.843, 0.105, 0.527] },
    R: { at: [-0.286, -0.031, 0.032], fingers: [1, 0, 0.03], palm: [0.03, 0.099, -0.995], curl: [[-0.05, 0.8, 0.4], [0.67, 1.06, 0.72], [0.76, 1.19, 0.84], [0.67, 1.06, 0.72]], thumb: [0.097, 0.057, 0.026], bow: [-0.508, 0.609, 0.609] },
  },
  mpa: {
    L: { at: [0.102, 0.005, -0.048], fingers: [0.661, 0.02, 0.751], palm: [-0.066, 0.997, 0.032], curl: [[0.6, 0.97, 0.66], [0.7, 1.1, 0.75], [0.76, 1.19, 0.81], [0.81, 1.24, 0.86]], thumb: [0.069, 0.054, 0.069], bow: [-0.843, 0.105, 0.527] },
    R: { at: [-0.094, -0.027, 0.026], fingers: [1, 0, 0.03], palm: [0.03, 0.099, -0.995], curl: [[-0.1, 0.95, 0.48], [0.25, 0.48, 1.15], [0.22, 0.44, 1.15], [0.06, 0.22, 0.93]], thumb: [0.089, 0.057, 0.036], bow: [-0.508, 0.609, 0.609] },
  },
  // (the double barrel: its own maker held it with open hands, seven centimetres under it. The forward hand rides on the barrels, which tip)
  db12: {
    L: { on: 'barrels', at: [0.379, 0.031, -0.061], fingers: [0.622, 0.05, 0.782], palm: [-0.086, 0.996, 0.004], curl: [[0.09, 0.26, 0.75], [0.64, 1.01, 0.69], [0.67, 1.06, 0.72], [0.73, 1.14, 0.78]], thumb: [0.069, 0.054, 0.059], bow: [-0.843, 0.105, 0.527] },
    R: { at: [0.043, 0.017, 0.066], fingers: [0.906, -0.262, -0.332], palm: [-0.217, 0.387, -0.896], curl: [[-0.05, 1, 0.5], [0.45, 0.7, 0.5], [0.67, 1.06, 1.05], [0.72, 1.11, 1.05]], thumb: [0.065, 0.091, 0.046], bow: [-0.508, 0.609, 0.609] },
  },
  // (the launcher, on the .50's hands: one round its foregrip, one on its pistol grip and not behind its cylinder)
  m32: {
    L: { at: [0.307, -0.091, -0.059], fingers: [0.931, 0.1, 0.35], palm: [-0.356, 0.05, 0.933], curl: [[0.73, 1.14, 0.78], [0.76, 1.19, 0.81], [0.73, 1.14, 0.78], [0.7, 1.1, 0.75]], thumb: [0.089, 0.064, 0.026], bow: [-0.508, 0.609, 0.609] },
    R: { at: [-0.161, -0.072, 0.035], fingers: [1, 0, 0.03], palm: [0.03, 0.099, -0.995], curl: [[0.05, 0.8, 0.4], [0.7, 1.1, 0.75], [0.73, 1.14, 0.78], [0.73, 1.14, 0.78]], thumb: [0.089, 0.062, 0.016], bow: [-0.508, 0.609, 0.609] },
  },
  // (its folding foregrip closed on, not laid along with the fingers spread)
  mp7a1: {
    L: { at: [0.099, 0.015, -0.052], fingers: [0.931, 0.1, 0.35], palm: [-0.356, 0.05, 0.933], curl: [[0.99, 1.5, 1.02], [0.92, 1.41, 0.96], [0.92, 1.41, 0.96], [0.89, 1.36, 0.93]], thumb: [0.094, 0.045, -0.002], bow: [-0.508, 0.609, 0.609] },
  },
  // (the pistol grip, which the rifle these hands were drawn round has not: the hand was over the stock's strut)
  benelli: {
    L: { at: [0.118, -0.048, -0.054], fingers: [0.622, 0.05, 0.782], palm: [-0.086, 0.996, 0.004], curl: [[0.48, 1.14, 0.78], [0.7, 1.1, 0.75], [0.73, 1.14, 0.78], [0.78, 1.19, 0.83]], thumb: [0.053, 0.046, 0.069], bow: [-0.843, 0.105, 0.527] },
    R: { at: [-0.349, -0.078, 0.028], fingers: [1, 0, 0.03], palm: [0.03, 0.099, -0.995], curl: [[0.1, 0.75, 0.38], [0.67, 1.06, 0.72], [0.7, 1.1, 0.75], [0.7, 1.1, 0.75]], thumb: [0.081, 0.074, 0.006], bow: [-0.508, 0.609, 0.609] },
  },
  mosin: {
    L: { at: [0.008, -0.013, -0.049], fingers: [0.622, 0.05, 0.782], palm: [-0.086, 0.996, 0.004], curl: [[0.73, 1.14, 0.78], [0.86, 1.32, 0.9], [0.89, 1.36, 0.93], [0.94, 1.41, 0.98]], thumb: [0.053, 0.038, 0.079], bow: [-0.843, 0.105, 0.527] },
    R: { at: [-0.403, -0.018, 0.059], fingers: [0.906, -0.262, -0.332], palm: [-0.217, 0.387, -0.896], curl: [[-0.1, 0.95, 0.48], [0.67, 1.06, 0.72], [0.64, 1.01, 0.69], [0.57, 0.92, 0.63]], thumb: [0.073, 0.096, 0.046], bow: [-0.508, 0.609, 0.609] },
  },
  mosin9130: {
    L: { at: [-0.012, -0.004, -0.058], fingers: [0.622, 0.05, 0.782], palm: [-0.086, 0.996, 0.004], curl: [[0.83, 1.28, 0.87], [0.88, 1.33, 0.92], [0.93, 1.38, 0.97], [0.98, 1.43, 1.02]], thumb: [0.069, 0.046, 0.059], bow: [-0.843, 0.105, 0.527] },
    R: { at: [-0.409, -0.012, 0.035], fingers: [0.906, -0.262, -0.332], palm: [-0.217, 0.387, -0.896], curl: [[-0.3, 0.95, 0.48], [0.86, 1.32, 0.9], [0.91, 1.37, 0.95], [0.96, 1.42, 1]], thumb: [0.081, 0.056, 0.066], bow: [-0.508, 0.609, 0.609] },
  },
  // (under its fore-end, not flat under the suppressor)
  vssk: {
    L: { at: [0.154, -0.005, -0.045], fingers: [0.707, 0, 0.707], palm: [-0.05, 0.998, 0.05], curl: [[0.32, 1.06, 0.72], [0.83, 1.28, 0.87], [0.88, 1.33, 0.92], [0.93, 1.38, 0.97]], thumb: [0.061, 0.046, 0.069], bow: [-0.843, 0.105, 0.527] },
  },
  sniper50: {
    L: { at: [0.353, 0.012, -0.035], fingers: [0.707, 0, 0.707], palm: [-0.05, 0.998, 0.05], curl: [[0.28, 1.19, 0.81], [0.92, 1.41, 0.96], [0.97, 1.46, 1.01], [1.02, 1.51, 1.06]], thumb: [0.069, 0.046, 0.069], bow: [-0.843, 0.105, 0.527] },
  },
  // (by its carrying handle, which hangs where the forearm went through it; and the .50's right hand closed on the air ahead of this grip)
  barrett: {
    L: { at: [0.289, -0.027, -0.094], fingers: [0.55, 0, 0.835], palm: [-0.049, 0.998, 0.032], curl: [[0.38, 0.66, 0.45], [0.44, 0.75, 0.51], [0.49, 0.8, 0.56], [0.54, 0.85, 0.61]], thumb: [0.077, 0.046, 0.059], bow: [-0.843, 0.105, 0.527] },
    R: { at: [-0.118, -0.013, 0.062], fingers: [0.93, -0.27, -0.25], palm: [-0.243, 0.061, -0.968], curl: [[-0.3, 1.1, 0.55], [0.44, 0.75, 1.15], [0.57, 0.92, 0.63], [0.48, 0.79, 0.54]], thumb: [0.097, 0.062, 0.036], bow: [-0.508, 0.609, 0.609] },
  },
};

/** the forward hand on a gun with the foregrip fitted: closed round it. (It went on holding the fore-end beside it, the grip against its knuckles.) */
export const FP_GRIP: Record<string, FpHold> = {
  ar15: { at: [0.069, 0.004, -0.051], fingers: [0.931, 0.1, 0.35], palm: [-0.356, 0.05, 0.933], curl: [[0.8, 1.23, 0.84], [0.86, 1.32, 0.9], [0.83, 1.28, 0.87], [0.76, 1.19, 0.81]], thumb: [0.089, 0.064, 0.025], bow: [-0.508, 0.609, 0.609] },
  mpa: { at: [0.156, -0.022, -0.059], fingers: [0.931, 0.1, 0.35], palm: [-0.356, 0.05, 0.933], curl: [[0.86, 1.32, 0.9], [0.86, 1.32, 0.9], [0.86, 1.32, 0.9], [0.83, 1.28, 0.87]], thumb: [0.105, 0.069, 0.016], bow: [-0.508, 0.609, 0.609] },
  scorpion: { at: [0.276, -0.008, -0.066], fingers: [0.931, 0.1, 0.35], palm: [-0.356, 0.05, 0.933], curl: [[0.89, 1.36, 0.93], [0.89, 1.36, 0.93], [0.86, 1.32, 0.9], [0.86, 1.32, 0.9]], thumb: [0.089, 0.044, -0.014], bow: [-0.508, 0.609, 0.609] },
};

/** our hand as it is at rest: what a hold is laid out on. `F`, `N`, `A` are along it, out of its palm, and the way its fingers turn as they close, in its own space */
export interface HandPlan {
  hand: THREE.Object3D;
  F: THREE.Vector3; N: THREE.Vector3; A: THREE.Vector3;
  /** metres to one of the hand's own units */
  size: number;
  /** + where the first finger is on the side `A` points to */
  toIndex: number;
  /** first finger to little one, each its bone in the palm and three joints; and the thumb's three */
  four: THREE.Object3D[][]; thumb: THREE.Object3D[];
  /** their turns at rest, by joint */
  rest: Map<THREE.Object3D, THREE.Quaternion>;
}

/** a joint's place in the hand's own space, everything between as it is turned now */
export function inHand(o: THREE.Object3D, hand: THREE.Object3D): THREE.Vector3 {
  const p = new THREE.Vector3();
  for (let q: THREE.Object3D | null = o; q && q !== hand; q = q.parent) p.multiply(q.scale).applyQuaternion(q.quaternion).add(q.position);
  return p;
}
const next = (o: THREE.Object3D) => o.children.find((c) => (c as THREE.Bone).isBone || c.type === 'Object3D');

export function handPlan(hand: THREE.Object3D, four: THREE.Object3D[][], thumb: THREE.Object3D[], side: HoldSide): HandPlan {
  const K = four.map((f) => inHand(f[1], hand));
  const F = K[1].clone().add(K[2]).normalize();
  const across = K[3].clone().sub(K[0]).normalize();
  const N = (side === 'R' ? F.clone().cross(across) : across.clone().cross(F)).normalize();
  const A = F.clone().cross(N);
  const size = new THREE.Vector3().setFromMatrixScale(hand.matrixWorld).x;
  const rest = new Map<THREE.Object3D, THREE.Quaternion>();
  for (const o of [...four.flat(), ...thumb]) rest.set(o, o.quaternion.clone());
  return { hand, F, N, A, size, toIndex: Math.sign(K[0].clone().sub(K[3]).dot(A)), four, thumb, rest };
}

/** The turns of a hold's joints, each in its parent's space. */
export function holdPose(p: HandPlan, h: Pick<FpHold, 'curl' | 'thumb' | 'bow'>): Map<THREE.Object3D, THREE.Quaternion> {
  const out = new Map<THREE.Object3D, THREE.Quaternion>();
  for (const [o, q] of p.rest) o.quaternion.copy(q);
  /** a chain turned joint by joint: `aim` says what turn, in the hand's space, takes a joint from how it lies to how it is to lie */
  const chain = (c: THREE.Object3D[], from: number, aim: (d: THREE.Vector3, j: number) => THREE.Quaternion) => {
    const turned = (o: THREE.Object3D) => {
      const q = new THREE.Quaternion();
      for (let n: THREE.Object3D | null = o; n && n !== p.hand; n = n.parent) q.premultiply(n.quaternion);
      return q;
    };
    // (how each lies at rest, all of them before any is turned)
    const lies = c.map((o) => { const n = next(o); return n ? inHand(n, p.hand).sub(inHand(o, p.hand)).normalize() : null; });
    const was = c.map(turned);
    for (let j = from; j < c.length; j++) {
      const d = lies[j] ?? lies[j - 1];
      if (!d) continue;
      const to = aim(d.clone(), j - from).multiply(was[j]);
      c[j].quaternion.copy(turned(c[j].parent!).invert().multiply(to));
      out.set(c[j], c[j].quaternion.clone());
    }
  };
  p.four.forEach((c, f) => {
    let sum = 0;
    chain(c, 1, (d, j) => {
      sum += h.curl[f][j];
      return new THREE.Quaternion().setFromAxisAngle(p.A, sum - Math.atan2(d.dot(p.N), d.dot(p.F)));
    });
  });
  if (h.thumb) {
    const back = (v: [number, number, number]) => p.F.clone().multiplyScalar(v[0]).addScaledVector(p.N, v[1]).addScaledVector(p.A, v[2] * p.toIndex);
    const metres = (v: [number, number, number]) => back(v).divideScalar(p.size);
    const joints = p.thumb.map((o) => inHand(o, p.hand)), end = next(p.thumb[2]);
    joints.push(end ? inHand(end, p.hand) : joints[2].clone().multiplyScalar(2).sub(joints[1]));
    const L = [0, 1, 2].map((k) => joints[k + 1].distanceTo(joints[k])), pad = metres(h.thumb), bow = back(h.bow ?? [0, -0.3, 1]).normalize();
    const j1 = bent(joints[0], pad, L[0], (L[1] + L[2]) * 0.96, bow), j2 = bent(j1, pad, L[1], L[2], bow);
    const to = [j1.clone().sub(joints[0]), j2.clone().sub(j1), pad.clone().sub(j2)].map((v) => v.normalize());
    chain(p.thumb, 0, (d, j) => new THREE.Quaternion().setFromUnitVectors(d, to[j]));
  }
  for (const [o, q] of p.rest) o.quaternion.copy(q);
  return out;
}

/** how the hand stands in the gun's space under a hold: its turn (the hand's own axes) */
export function holdTurn(p: HandPlan, h: FpHold): THREE.Quaternion {
  const F = new THREE.Vector3(...h.fingers).normalize(), N = new THREE.Vector3(...h.palm);
  N.addScaledVector(F, -N.dot(F)).normalize();
  const to = new THREE.Matrix4().makeBasis(F, N, F.clone().cross(N)), from = new THREE.Matrix4().makeBasis(p.F, p.N, p.A);
  return new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.transpose()));
}
