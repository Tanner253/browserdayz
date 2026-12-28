// The plank house on piles came as six pictures of all of it, a blur from a few steps off ("this building is too low
// quality", the owner, 2026-12-27). Its shape stays what stops a body; what is seen of it is laid again here in the
// paints the houses have, by the metre: corrugated iron round its two rooms on the ground, lapped boards over them, each
// post and tread sawn from its own piece of the picture. What stands proud of that is src/world/house/shanty.ts.
// Its pieces are told apart by their size and place, measured from its file (metres over its own foot).
import * as THREE from 'three';
import type { MatKey } from './buildings';
import { WEAR_SPAN } from './wear-data';

const near = (list: number[], v: number) => list.some((q) => Math.abs(q - v) < 0.013);
type Ways = Record<string, number[]>;
/** the faces outside of the two rooms on the ground, of the band over them, and of the floor above */
const BELOW: Ways = { x: [-2.8, -2.79], X: [4.67, 4.68], z: [-7.56, 1.85], Z: [-4.35, 5.05] };
const BAND: Ways = { x: [-2.88, -2.87], X: [4.75, 4.76], z: [-7.64, 1.77], Z: [-4.27, 5.13] };
const ABOVE: Ways = { x: [-2.84, -2.85], X: [4.72, 4.73, 4.77], z: [-7.62], Z: [5.12] };
/** the faces in its rooms, and what each room is lined with: from and to, up and along z */
const ROOMS: [MatKey, number, number, number, number, Ways][] = [
  ['boards_pale', 0, 3.27, -7.7, -4.3, { X: [-2.77], x: [4.64], Z: [-7.53], z: [-4.38] }],
  ['planks', 0, 3.27, 1.8, 5.2, { X: [-2.76], x: [4.65], Z: [1.88], z: [5.02] }],
  ['paper_bare', 3.27, 6.6, -7.7, -4.3, { X: [-2.78], x: [4.67], Z: [-7.56], z: [-4.35] }],
  ['boards_pale', 3.27, 6.6, 1.81, 5.2, { X: [-2.79], x: [4.66], Z: [1.84, 1.85], z: [5.05, 5.06] }],
  ['planks', 3.19, 6.6, -4.35, 1.85, { X: [-2.74], x: [4.66], Z: [-4.29, -2.19], z: [1.79, -2.25] }],
];
/** pictures whose boards lie along u: every other one's stand along v */
const ALONG_U = new Set<MatKey>(['planks_ext']);

interface Piece { mat: string; tris: number[]; lo: THREE.Vector3; hi: THREE.Vector3 }

/** the pieces of one mesh, by what touches what. @param c its corners, in the model's frame */
function piecesOf(mat: string, c: THREE.Vector3[], index: ArrayLike<number>): Piece[] {
  const up = new Map<string, string>(), key = c.map((p) => `${Math.round(p.x * 500)},${Math.round(p.y * 500)},${Math.round(p.z * 500)}`);
  const root = (k: string) => {
    while (up.get(k) !== k) k = up.get(k)!;
    return k;
  };
  for (const k of key) up.set(k, k);
  for (let t = 0; t < index.length; t += 3) for (const j of [1, 2]) up.set(root(key[index[t + j]]), root(key[index[t]]));
  const all = new Map<string, Piece>();
  for (let t = 0; t < index.length; t += 3) {
    const r = root(key[index[t]]);
    if (!all.has(r)) all.set(r, { mat, tris: [], lo: new THREE.Vector3(1e9, 1e9, 1e9), hi: new THREE.Vector3(-1e9, -1e9, -1e9) });
    const q = all.get(r)!;
    q.tris.push(t);
    for (let j = 0; j < 3; j++) (q.lo.min(c[index[t + j]]), q.hi.max(c[index[t + j]]));
  }
  return [...all.values()];
}

/** what a piece is made of; `keep`: its own picture; null: not drawn (what is laid proud of the walls takes its place) */
function stuffOf(p: Piece): MatKey | 'keep' | 'shell' | null {
  const s = [p.hi.x - p.lo.x, p.hi.y - p.lo.y, p.hi.z - p.lo.z].sort((a, b) => b - a), n = p.tris.length, [L, M, N] = s, { lo, hi } = p;
  if (n >= 100 && L > 5) return 'shell';
  // (its downpipe, its fan, what stands behind it)
  if (p.mat === 'ID_06' && n !== 12 && n !== 14) return 'keep';
  if (p.mat === 'ID_03' && L > 3 && M > 3) return 'shell';
  // (the orange iron nailed round its roof, open at every corner, and the rail that was nailed to; a sign with nothing on it)
  if (lo.y > 5.88 && hi.y < 6.5 && (N < 0.05 || (lo.y > 5.95 && hi.y < 6.03))) return null;
  if (p.mat === 'ID_05' && n === 26) return null;
  // (the casings of its windows and doors upstairs)
  if (/0[234]$/.test(p.mat) && lo.y > 3.28 && hi.y < 5.82 && N < 0.18 && M < 0.18) return null;
  if (n === 2) return null;
  if (hi.y < 0.63 && lo.y < 0.3 && M > 0.3) return N < 0.05 ? 'concrete' : 'planks';
  if ((N < 0.03 && L > 3 && M > 2) || (lo.y > 6.55 && M > 1.2)) return 'roof_iron';
  if (M < 0.061) return 'steel';
  if (N < 0.03 && M > 0.5) return 'planks_ext';
  return M > 0.25 ? 'planks' : 'trim';
}

/** a wall's or a floor's face, by the way it looks and how far out it lies: its paint, and the wall it is part of */
function faceOf(way: string, off: number, y: number, z: number): { key: MatKey; outer?: [number, number]; inner?: [number, number] } {
  if (way === 'Y') return { key: off > 6 ? 'roof_iron' : off < 1 ? 'floor_wood' : 'planks' };
  if (way === 'y') return { key: 'planks' };
  if (y < 3.2 && near(BELOW[way], off)) return { key: 'roof_iron', outer: [0.62, 3.18] };
  if (y > 3.29 && near(ABOVE[way], off)) return { key: 'planks_ext', outer: [3.29, 6.49] };
  if (y < 3.3 && near(BAND[way], off)) return { key: 'trim' };
  for (const [key, a, b, c, d, ways] of ROOMS) if (y > a && y < b && z > c && z < d && near(ways[way], off)) return { key, inner: [a < 1 ? 0.65 : 3.35, a < 1 ? 3.26 : 6.43] };
  return { key: 'trim' };
}

export interface Laid { rest: { g: THREE.BufferGeometry; m: THREE.Matrix4; of: THREE.Mesh }[]; laid: [MatKey, THREE.BufferGeometry][]; shade: THREE.BufferGeometry }

/** @returns what keeps its picture, what is laid anew (in the model's frame), and all of it as it throws its shade */
export function layShanty(meshes: THREE.Mesh[], tile: (key: MatKey) => number): Laid {
  const made = new Map<MatKey, { pos: number[]; nor: number[]; uv: number[]; wear: number[]; of: number[] }>(), rest: Laid['rest'] = [], dark: number[] = [];
  const n = new THREE.Vector3(), e = new THREE.Vector3(), mid = new THREE.Vector3(), put = (v: number) => Math.round(Math.max(-1, Math.min(1, v / WEAR_SPAN)) * 32767);
  const corner = (key: MatKey, p: THREE.Vector3, u: number, v: number, wear: number[], of: number[]) => {
    if (!made.has(key)) made.set(key, { pos: [], nor: [], uv: [], wear: [], of: [] });
    const to = made.get(key)!;
    to.pos.push(p.x, p.y, p.z);
    to.nor.push(Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127), 0);
    to.uv.push(u, v);
    to.wear.push(...wear);
    to.of.push(...of);
  };
  for (const m of meshes) {
    const P = m.geometry.getAttribute('position'), I = m.geometry.index!.array, c = Array.from({ length: P.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld));
    for (let i = 0; i < I.length; i++) dark.push(...c[I[i]].toArray());
    const kept: number[] = [];
    for (const p of piecesOf((m.material as THREE.Material).name.slice(-5), c, I)) {
      const stuff = stuffOf(p);
      if (stuff === null) continue;
      if (stuff === 'keep') {
        for (const t of p.tris) kept.push(I[t], I[t + 1], I[t + 2]);
        continue;
      }
      const size = p.hi.clone().sub(p.lo).toArray(), long = size.indexOf(Math.max(...size)), slip = [Math.abs(p.lo.x * 7.31 + p.lo.y * 3.7) % 1, Math.abs(p.lo.z * 5.17 + p.lo.y * 1.9) % 1];
      // (a stair's cheek leans: its grain runs up it)
      const lean = stuff === 'planks' && size[0] > 5 && size[1] > 3 && size[2] < 0.2 ? Math.atan2(-2.93, 5.14) : 0;
      for (const t of p.tris) {
        const k = [c[I[t]], c[I[t + 1]], c[I[t + 2]]];
        n.subVectors(k[1], k[0]).cross(e.subVectors(k[2], k[0])).normalize();
        mid.copy(k[0]).add(k[1]).add(k[2]).divideScalar(3);
        const a = n.toArray(), ax = a.map(Math.abs).indexOf(Math.max(...a.map(Math.abs)));
        if (stuff === 'shell') {
          const f = faceOf(a[ax] > 0 ? 'XYZ'[ax] : 'xyz'[ax], mid.getComponent(ax), mid.y, mid.z), q = 1 / tile(f.key), wall = ax !== 1, [y0, y1] = f.outer ?? f.inner ?? [0, 0];
          for (const v of k) {
            const along = ax === 0 ? -v.z * a[0] : v.x * (ax === 2 ? a[2] : 1), up = wall ? v.y - y0 : v.z;
            corner(f.key, v, (f.key === 'trim' ? up : along) * q, (f.key === 'trim' ? along : up) * q, [put(y1 - v.y), put(f.outer ? -1 : v.y - y0), put(along), put(7)], [128, f.outer ? 255 : 0, f.outer ? 0 : 255, f.inner ? 255 : 0]);
          }
          continue;
        }
        // (its grain along its longest way; a sheet's flutes down its fall)
        const q = 1 / tile(stuff), others = [0, 1, 2].filter((j) => j !== ax), grain = stuff === 'roof_iron' ? (p.lo.y > 6.55 && size[0] > 5 ? 0 : 2) : long;
        const g = others.includes(grain) ? grain : size[others[0]] > size[others[1]] ? others[0] : others[1], o = others.find((j) => j !== g)!;
        for (const v of k) {
          let along = v.getComponent(g), over = v.getComponent(o);
          if (lean && ax === 2) [along, over] = [v.x * Math.cos(lean) + v.y * Math.sin(lean), v.y * Math.cos(lean) - v.x * Math.sin(lean)];
          const flat = ALONG_U.has(stuff);
          corner(stuff, v, (flat ? along : over) * q + (stuff === 'roof_iron' ? 0 : slip[0]), (flat ? over : along) * q + slip[1], [0, put(-1), 0, 0], [128, 0, 0, 0]);
        }
      }
    }
    if (kept.length) {
      const g = m.geometry.clone();
      g.setIndex(kept);
      g.computeBoundingSphere();
      rest.push({ g, m: m.matrixWorld, of: m });
    }
  }
  // the edge of its roof, out past the walls all round, as it is seen from far off (near by: sheets, src/world/house/shanty.ts)
  const q = 1 / tile('roof_iron');
  for (const [x0, x1, z0, z1] of EAVES) {
    const b = new THREE.BoxGeometry(x1 - x0, 0.05, z1 - z0).toNonIndexed().translate((x0 + x1) / 2, 6.465, (z0 + z1) / 2), P = b.getAttribute('position'), N = b.getAttribute('normal');
    for (let i = 0; i < P.count; i++) {
      e.fromBufferAttribute(P, i);
      n.fromBufferAttribute(N, i);
      dark.push(e.x, e.y, e.z);
      corner('roof_iron', e, e.z * q, (Math.abs(n.y) > 0.5 ? e.x : e.y) * q, [0, put(-1), 0, 0], [128, 0, 0, 0]);
    }
  }
  const shade = new THREE.BufferGeometry();
  shade.setAttribute('position', new THREE.Float32BufferAttribute(dark, 3));
  shade.setIndex(Array.from({ length: dark.length / 3 }, (_, i) => i));
  shade.computeBoundingSphere();
  return {
    rest, shade,
    laid: [...made].map(([key, d]) => {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
      b.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(d.nor), 4, true));
      b.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
      b.setAttribute('aWear', new THREE.BufferAttribute(new Int16Array(d.wear), 4, true));
      b.setAttribute('aHouse', new THREE.BufferAttribute(new Uint8Array(d.of), 4, true));
      b.setIndex(Array.from({ length: d.pos.length / 3 }, (_, i) => i));
      b.computeBoundingSphere();
      return [key, b];
    }),
  };
}

/** its roof past its walls: x and z, from and to */
export const EAVES: [number, number, number, number][] = [[4.7, 5.15, -7.9, 5.4], [-3.25, -2.8, -7.9, 5.4], [-2.8, 4.7, -7.9, -7.55], [-2.8, 4.7, 5.05, 5.4]];
