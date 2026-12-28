import * as THREE from 'three';

// A wall's box, laid out at once: the same twenty-four corners, in the same order and to the last bit, as a BoxGeometry
// moved, painted by its sides and then set in place, without the four passes over it and the dozen arrays thrown away
// for each. The buildings are laid from tens of thousands of these while the loading screen is up (2026-12-27).

/** the corners of each face as three lays them: which end of x, y and z each is at (0 the low one, 1 the high) */
const CORNERS = [
  1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, // +x
  0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, // -x
  0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, // +y
  0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, // -y
  0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1, // +z
  1, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, // -z
];
const FACES = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];
const INDEX = new Uint16Array(36);
for (let f = 0; f < 6; f++) INDEX.set([0, 2, 1, 2, 3, 1].map((i) => f * 4 + i), f * 6);

const turn = new THREE.Matrix3(), way = new THREE.Vector3(), f32 = Math.fround;

/** a box from corner to corner in `frame`, its picture laid over it by the metre, `tile` metres to one of it */
export function boxGeo(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile: number, frame: THREE.Matrix4) {
  const pos = new Float32Array(72), nrm = new Float32Array(72), uv = new Float32Array(48), e = frame.elements;
  // (rounded where the four passes rounded: a wall is one with the wall beside it to the last bit)
  const ends = (a: number, b: number) => [f32(f32(-(b - a) / 2) + (a + b) / 2), f32(f32((b - a) / 2) + (a + b) / 2)];
  const X = ends(x0, x1), Y = ends(y0, y1), Z = ends(z0, z1);
  turn.getNormalMatrix(frame);
  for (let f = 0, i = 0; f < 6; f++) {
    way.set(FACES[f * 3], FACES[f * 3 + 1], FACES[f * 3 + 2]).applyNormalMatrix(turn);
    for (let c = 0; c < 4; c++, i++) {
      const x = X[CORNERS[i * 3]], y = Y[CORNERS[i * 3 + 1]], z = Z[CORNERS[i * 3 + 2]], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      pos[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
      pos[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
      pos[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      nrm[i * 3] = way.x;
      nrm[i * 3 + 1] = way.y;
      nrm[i * 3 + 2] = way.z;
      uv[i * 2] = (f < 2 ? z : x) / tile;
      uv[i * 2 + 1] = (f === 2 || f === 3 ? z : y) / tile;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(INDEX.slice(), 1));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // (how wide, high and deep: `grain` in buildings.ts turns a board's picture by it)
  g.userData.box = [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)];
  return g;
}

type Numbers = THREE.TypedArray;
/** the same bytes read as whole words of four: a copy need not know what they stand for, and one loop does for every sort */
const words = (a: Numbers) => new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2);
/** each corner's words (`W` of them) put down in the order its triangles name them, from `o` on; where it left off */
function spread(into: Uint32Array, o: number, src: Uint32Array, ix: Uint16Array | Uint32Array, W: number) {
  const n = ix.length;
  if (W === 1) for (let i = 0; i < n; i++) into[o++] = src[ix[i]];
  else if (W === 2)
    for (let i = 0; i < n; i++, o += 2) {
      const k = ix[i] * 2;
      into[o] = src[k];
      into[o + 1] = src[k + 1];
    }
  else if (W === 3)
    for (let i = 0; i < n; i++, o += 3) {
      const k = ix[i] * 3;
      into[o] = src[k];
      into[o + 1] = src[k + 1];
      into[o + 2] = src[k + 2];
    }
  else for (let i = 0; i < n; i++) for (let c = 0, k = ix[i] * W; c < W; c++) into[o++] = src[k + c];
  return o;
}

/** `computeBoundingSphere` for a shape whose points are plain numbers: the same sums in the same order, without a call for each number */
export function ballOf(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position').array, n = p.length;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
  let far = 0;
  for (let i = 0; i < n; i += 3) {
    const x = cx - p[i], y = cy - p[i + 1], z = cz - p[i + 2], d = x * x + y * y + z * z;
    if (d > far) far = d;
  }
  return (g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.sqrt(far)));
}

/**
 * Pieces laid one after another as one shape with every triangle's corners its own: what `toNonIndexed` for each and
 * `mergeGeometries` of them all give, written once and not three times over. Null where there is nothing, or the pieces
 * do not hold the same. @param bare only where its points are (for a shadow)
 */
export function laidOut(pieces: THREE.BufferGeometry[], bare = false): THREE.BufferGeometry | null {
  if (!pieces.length) return null;
  // (laid out already, wall-lay.ts)
  if (pieces.length === 1 && !pieces[0].index && !bare) return pieces[0].getAttribute('position').count ? pieces[0] : null;
  const names = bare ? ['position'] : Object.keys(pieces[0].attributes), out = new THREE.BufferGeometry();
  let n = 0;
  for (const p of pieces) n += p.index ? p.index.count : p.getAttribute('position').count;
  if (!n) return null;
  for (const name of names) {
    const first = pieces[0].getAttribute(name) as THREE.BufferAttribute, S = first.itemSize;
    const into = new (first.array.constructor as new (n: number) => Float32Array<ArrayBuffer>)(n * S);
    // (in whole words where each corner's numbers make some: all of a wall's do)
    const W = (S * into.BYTES_PER_ELEMENT) / 4, wide = W % 1 ? null : words(into);
    let o = 0;
    for (const p of pieces) {
      const a = p.getAttribute(name) as THREE.BufferAttribute | undefined;
      if (!a || a.itemSize !== S || a.normalized !== first.normalized || a.array.constructor !== first.array.constructor || (!bare && Object.keys(p.attributes).length !== names.length)) {
        console.error(`pieces that do not hold the same (${name})`);
        return null;
      }
      const src = a.array, ix = p.index?.array;
      if (!ix) {
        into.set(src, o);
        o += src.length;
      } else if (wide && src.byteOffset % 4 === 0) o = (spread(wide, (o / S) * W, words(src), ix as Uint16Array, W) / W) * S;
      else for (let i = 0; i < ix.length; i++) {
        const k = ix[i] * S;
        for (let c = 0; c < S; c++) into[o++] = src[k + c];
      }
    }
    out.setAttribute(name, new THREE.BufferAttribute(into, S, first.normalized));
  }
  return out;
}
