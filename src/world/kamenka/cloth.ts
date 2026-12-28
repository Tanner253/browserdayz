// What hangs on Kamenka's washing lines: cloth with folds in it, not a picture of cloth on a card. Each piece is a grid let
// down from the line, gathered at its pegs and fuller toward its hem; a shirt hangs by its tail and trousers by the waist, as
// tubes with nobody in them. Five fabrics in one picture (scripts/washing.mjs), dyed by their corners' colours: one thing to draw.

import * as THREE from 'three';
import { die, TOWN_AT, type Stock } from './mesher';

/** where each fabric is in the picture: from, to; and the dyes it comes in */
const FABRIC = {
  check: [0, 0.5, 0.5, 1, [0xffffff, 0xe6dccb]], gingham: [0.5, 0.5, 1, 1, [0xffffff, 0xd8d2c4]], damask: [0, 0, 0.5, 0.5, [0xa4584a, 0x6f8aa6, 0xb89a5c, 0x86977a, 0x9a7488]],
  linen: [0.5, 0, 0.75, 0.5, [0xf4f1e8, 0xe4e8ea, 0xe6dcc6]], denim: [0.75, 0, 1, 0.5, [0xffffff, 0x8d8d92]],
} as const satisfies Record<string, readonly [number, number, number, number, readonly number[]]>;
type Fabric = keyof typeof FABRIC;
const SHIRTS = [0x9fb4c8, 0xc4b894, 0x7f8a68, 0xb4867a, 0xe8e6de];

const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
const P = new THREE.Vector3(), C = new THREE.Color(), M = new THREE.Matrix4();

/** a grid of cloth: where each spot of it is (s across, t down, 0 to 1) and how light, and how much of its fabric it is cut from */
function piece(nx: number, ny: number, fabric: Fabric, dye: number, su: number, sv: number, at: (s: number, t: number) => [number, number, number, number]) {
  const [u0, v0, u1, v1] = FABRIC[fabric], first = pos.length / 3, e = 0.006;
  C.setHex(dye);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const s = i / nx, t = j / ny, [x, y, z, light] = at(s, t);
    P.set(x, y, z).applyMatrix4(M);
    pos.push(P.x, P.y, P.z); uv.push(u0 + e + (u1 - u0 - 2 * e) * s * su, v1 - e - (v1 - v0 - 2 * e) * t * sv); col.push(C.r * light, C.g * light, C.b * light);
    if (i < nx && j < ny) { const a = first + j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
}
/** the shade in a fold (-1 to 1) and the dirt of its hem */
const shade = (f: number, t: number) => (0.86 + 0.14 * f) * (1 - 0.22 * t ** 5);

export type Hung = 'sheet' | 'cover' | 'table' | 'towel' | 'shirt' | 'trousers';
/** how wide each is and how long, as `d` falls (0 to 1) */
export const sizeOf = (kind: Hung, d: number): [number, number] => (kind === 'sheet' ? [1.25 + d * 0.35, 1.3] : kind === 'cover' ? [1.15 + d * 0.3, 1.22] : kind === 'table' ? [0.95, 0.92] : kind === 'towel' ? [0.42, 0.72] : kind === 'shirt' ? [0.56, 0.68] : [0.42, 0.98]);

/** one thing pegged to a line: `m` where the middle of its top is (x along the line), `blow` how far its hem is blown out */
export function hang(st: Stock, m: THREE.Matrix4, kind: Hung, w: number, h: number, seed: number, blow: number) {
  M.multiplyMatrices(TOWN_AT, m);
  const d = (k: number) => die(seed, k, 5.3), one = <T>(l: readonly T[], k: number) => l[Math.floor(d(k) * l.length * 0.9999)];
  for (const x of w > 0.8 ? [-w / 2 + 0.03, 0, w / 2 - 0.03] : [-w / 2 + 0.04, w / 2 - 0.04]) st.near('planks').slab(m, x - 0.007, x + 0.007, -0.05, 0.035, -0.016, 0.016);
  if (kind === 'shirt' || kind === 'trousers') {
    const shirt = kind === 'shirt', fabric: Fabric = shirt ? (d(1) < 0.3 ? 'gingham' : 'linen') : 'denim', dye = fabric === 'linen' ? one(SHIRTS, 2) : one(FABRIC[fabric][4], 2);
    /** a limb, or the body: from y0 down by `l`, about x, as wide and as thick as said at each height */
    const tube = (x: number, y0: number, l: number, wide: (t: number) => number, thick: (t: number) => number, lean: number, k: number, n = 12) => piece(n, 7, fabric, dye, 0.9, 0.9, (s, t) => {
      const a = s * Math.PI * 2, f = Math.sin(a * 3 + d(k) * 6 + t * 2) * 0.6 + Math.sin(a * 5 + d(k + 1) * 6) * 0.4, r = 1 + 0.13 * f * (0.3 + t);
      return [x + Math.cos(a) * wide(t) * r + lean * t, y0 - l * t, Math.sin(a) * thick(t) * r + blow * 0.7 * ((-y0 + l * t) / h) ** 1.4 * h, shade(f, 0) * (0.93 + 0.07 * Math.abs(Math.sin(a)))];
    });
    if (shirt) {
      tube(0, 0, h, (t) => (w / 2) * (t < 0.8 ? 1 - 0.05 * t : 0.96 - (t - 0.8) * 2.5), (t) => 0.014 + 0.05 * t * (1 - t * 0.5), 0, 3, 16);
      for (const q of [-1, 1]) tube(q * (w / 2 - 0.06), -h * 0.7, 0.54, (t) => 0.085 - 0.035 * t, () => 0.03, q * 0.035, 6 + q);
    } else {
      tube(0, 0, 0.27, (t) => (w / 2) * (1 + 0.06 * t), (t) => 0.012 + 0.05 * t, 0, 3, 14);
      for (const q of [-1, 1]) tube(q * w * 0.265, -0.2, h - 0.2 - 0.03 * d(9 + q), (t) => 0.115 - 0.02 * t, (t) => 0.045 - 0.012 * t, q * 0.012, 6 + q);
    }
    return;
  }
  const fabric: Fabric = kind === 'sheet' ? 'linen' : kind === 'cover' ? 'damask' : kind === 'table' ? 'check' : d(1) < 0.55 ? 'gingham' : 'linen', dye = one(FABRIC[fabric][4], 2), pegs = w > 0.8 ? 2 : 1, waves = w * 2.1, a1 = d(3) * 6.28, a2 = d(4) * 6.28, small = kind === 'towel';
  const drop = (side: number, len: number) => piece(small ? 7 : 20, small ? 7 : 9, fabric, dye, small ? 0.45 : 1, len / h, (s, t) => {
    const down = (len / h) * t, f = Math.sin(waves * 6.28 * s + a1 + down * 1.1) * 0.62 + Math.sin(waves * 11.7 * s + a2 - down * 1.9) * 0.38, full = (small ? 0.006 : 0.012) + (small ? 0.018 : 0.052) * down ** 0.8;
    // (between its pegs the edge hangs a little under the line)
    const slack = Math.sin(Math.PI * s * pegs) ** 2 * 0.045 * (1 - down) ** 2;
    return [(s - 0.5) * w * (1 - 0.05 * down) + Math.sin(a2 + down * 3) * 0.012 * down, -slack - len * t * (1 - 0.012 * Math.sin(5 * s + a1)), side * (0.006 + 0.012 * t) + f * full + blow * down ** 1.5 * h, shade(f * side, down)];
  });
  drop(1, h);
  // (its end turned over the line, on the other side)
  if (!small) drop(-1, h * (0.16 + 0.2 * d(5)));
}

/** all that was hung, in one piece, or nothing. The list is emptied */
export function washingMade(): THREE.BufferGeometry | null {
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  pos.length = uv.length = col.length = idx.length = 0;
  return g;
}
