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
