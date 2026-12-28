import * as THREE from 'three';
import { ballOf } from './box-geo';
import { wearPiece, WEAR_SPAN, type WearFace, type WearHouse } from './wear-data';

// The walls, floors and roofs laid straight into the shapes the card is given, a paint and a building at a time
// (2026-12-27, "the initial load in time is still taking forever"). A box was a shape of its own with eight lists of
// numbers, tens of thousands of them kept until the last wall stood and then written out again corner by corner: the
// making, the copying and the clearing away of those were most of what the houses took under the loading screen. The
// numbers are the same to the last bit, in the same order (progress/up/smooth-walls-print.js has the prints).

const f32 = Math.fround, i8 = (v: number) => Math.round(v * 127) & 255;
const put = (v: number) => Math.round(Math.max(-1, Math.min(1, v / WEAR_SPAN)) * 32767);

/**
 * What one building has of one paint: its corners, and which of them each triangle names; each list twice as long whenever
 * it is full. A box is 24 corners and 36 names, and in the shadows' shape, which asks where and nothing else, 8 corners.
 * (Until 2026-12-28 every triangle had its corners to itself: 1728 bytes a box where these are 1248, and with the towns
 * grown the buildings were 120 MB more on a phone's card than in October. The card works a shared corner out once, too.)
 */
class Bin {
  n = 0;
  m = 0;
  private room = 192;
  private names = 288;
  ix = new Uint32Array(this.names);
  /** the shadows' shape: how many corners, how many names, and the two lists */
  sn = 0;
  sm = 0;
  spos = new Float32Array(192);
  six = new Uint32Array(288);
  pos = new Float32Array(this.room * 3);
  nor = new Uint32Array(this.room);
  uv = new Float32Array(this.room * 2);
  wear = new Uint32Array(this.room * 2);
  of = new Uint32Array(this.room);
  /** room for so many more corners and names, and so many corners in the shadows' shape (as many names there) */
  want(corners: number, names: number, shade: number) {
    const wide = <T extends Float32Array | Uint32Array>(a: T, n: number) => { const b = new (a.constructor as new (n: number) => T)(n); b.set(a); return b; };
    while (this.m + names > this.names) this.ix = wide(this.ix, (this.names *= 2));
    while ((this.sn + shade) * 3 > this.spos.length) this.spos = wide(this.spos, this.spos.length * 2);
    while (this.sm + names > this.six.length) this.six = wide(this.six, this.six.length * 2);
    if (this.n + corners <= this.room) return;
    while (this.n + corners > this.room) this.room *= 2;
    const wider = <T extends Float32Array | Uint32Array>(a: T, size: number) => wide(a, this.room * size);
    this.pos = wider(this.pos, 3);
    this.nor = wider(this.nor, 1);
    this.uv = wider(this.uv, 2);
    this.wear = wider(this.wear, 2);
    this.of = wider(this.of, 1);
  }
  /** as a shape: the lists themselves, cut to what is in them */
  shape() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.subarray(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nor.buffer, 0, n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.subarray(0, n * 2), 2));
    g.setAttribute('aWear', new THREE.BufferAttribute(new Int16Array(this.wear.buffer, 0, n * 4), 4, true));
    g.setAttribute('aHouse', new THREE.BufferAttribute(new Uint8Array(this.of.buffer, 0, n * 4), 4, true));
    return g.setIndex(new THREE.BufferAttribute(this.ix.subarray(0, this.m), 1));
  }
  /** the same for the sun's shadow maps: only where its corners are */
  shade() {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.spos.subarray(0, this.sn * 3), 3));
    return g.setIndex(new THREE.BufferAttribute(this.six.subarray(0, this.sm), 1));
  }
}

/** a face's four corners as the two triangles name them (box-geo.ts) */
const TWO = [0, 2, 1, 2, 3, 1];
/** the corners of each face as three lays them: which of the eight, x its ones, y its twos, z its fours */
const EIGHT = [7, 3, 5, 1, 2, 6, 0, 4, 2, 3, 6, 7, 4, 5, 0, 1, 6, 7, 4, 5, 3, 2, 1, 0];
const FACES = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];

const turn = new THREE.Matrix3(), way = new THREE.Vector3(), box = new THREE.Box3(), mid = new THREE.Vector3();
/** the eight corners, rounded as they are kept, and what the weather goes by at each */
const C = new Float32Array(24), ALONG = new Int32Array(8), UP = new Float64Array(8), TOP = new Int32Array(8);
const UV = new Float32Array(2), INDOORS = new Uint8Array(4);

export class WallLay<Key extends string> {
  readonly paints = new Map<Key, Map<string, Bin>>();
  /** @param square metres of the squares that pieces of no building are kept by */
  constructor(private square: number) {}

  private bin(key: Key, owner: number, x: number, z: number) {
    const who = owner >= 0 ? `b${owner}` : `s${Math.floor(x / this.square)},${Math.floor(z / this.square)}`;
    let of = this.paints.get(key);
    if (!of) this.paints.set(key, (of = new Map()));
    let b = of.get(who);
    if (!b) of.set(who, (b = new Bin()));
    return b;
  }

  /**
   * A box from corner to corner in `frame` (as `boxGeo` and `wearPiece` make it).
   * @param lay 0 its picture as it is, 1 along the piece's length on each face (`grain`), 2 turned on end on all of them (`onEnd`)
   */
  box(key: Key, owner: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile: number, frame: THREE.Matrix4, house: WearHouse | null, face: WearFace | null, lay: 0 | 1 | 2) {
    const e = frame.elements;
    // (rounded where three's passes rounded: a wall is one with the wall beside it to the last bit)
    const X0 = f32(f32(-(x1 - x0) / 2) + (x0 + x1) / 2), X1 = f32(f32((x1 - x0) / 2) + (x0 + x1) / 2);
    const Y0 = f32(f32(-(y1 - y0) / 2) + (y0 + y1) / 2), Y1 = f32(f32((y1 - y0) / 2) + (y0 + y1) / 2);
    const Z0 = f32(f32(-(z1 - z0) / 2) + (z0 + z1) / 2), Z1 = f32(f32((z1 - z0) / 2) + (z0 + z1) / 2);
    const f = face?.inv.elements, h = house?.inv.elements;
    let lx = Infinity, lz = Infinity, hx = -Infinity, hz = -Infinity;
    for (let c = 0; c < 8; c++) {
      const x = c & 1 ? X1 : X0, y = c & 2 ? Y1 : Y0, z = c & 4 ? Z1 : Z0, w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      C[c * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
      const px = (C[c * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w), pz = (C[c * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w);
      if (owner < 0) {
        lx = Math.min(lx, f32(px));
        hx = Math.max(hx, f32(px));
        lz = Math.min(lz, f32(pz));
        hz = Math.max(hz, f32(pz));
      }
      if (!h || !face || !f) continue;
      const ax = C[c * 3], ay = C[c * 3 + 1], az = C[c * 3 + 2], v = 1 / (f[3] * ax + f[7] * ay + f[11] * az + f[15]);
      ALONG[c] = put((f[0] * ax + f[4] * ay + f[8] * az + f[12]) * v - face.length / 2);
      UP[c] = (f[1] * ax + f[5] * ay + f[9] * az + f[13]) * v;
      TOP[c] = put(face.height - UP[c]);
    }
    const b = this.bin(key, owner, (lx + hx) * 0.5, (lz + hz) * 0.5);
    b.want(24, 36, 8);
    const width = Math.abs(x1 - x0), height = Math.abs(y1 - y0), depth = Math.abs(z1 - z0);
    const tone = house ? Math.max(1, Math.round(house.tone * 255)) : 0, third = 1 / 3, half = face ? put(face.length / 2) & 65535 : 0;
    turn.getNormalMatrix(frame);
    const { pos, nor, uv, wear, of } = b;
    b.spos.set(C, b.sn * 3);
    let o = b.n;
    for (let s = 0; s < 6; s++) {
      for (let i = 0; i < 6; i++) {
        b.six[b.sm++] = b.sn + EIGHT[s * 4 + TWO[i]];
        b.ix[b.m++] = o + TWO[i];
      }
      way.set(FACES[s * 3], FACES[s * 3 + 1], FACES[s * 3 + 2]).applyNormalMatrix(turn);
      const nx = f32(way.x), ny = f32(way.y), nz = f32(way.z), facing = (i8(nx) | (i8(ny) << 8) | (i8(nz) << 16)) >>> 0;
      let told = false, outer = false;
      if (house && h) {
        // (is what each corner looks out on a room? a hand off it, and drawn in from the corners, which lie in the walls)
        for (let t = 0; t < 2; t++) {
          const p = EIGHT[s * 4 + TWO[t * 3]] * 3, q = EIGHT[s * 4 + TWO[t * 3 + 1]] * 3, r = EIGHT[s * 4 + TWO[t * 3 + 2]] * 3;
          const cx = (C[p] + C[q] + C[r]) * third, cy = (C[p + 1] + C[q + 1] + C[r + 1]) * third, cz = (C[p + 2] + C[q + 2] + C[r + 2]) * third;
          for (let k = 0; k < 3; k++) {
            const j = k === 0 ? p : k === 1 ? q : r, px = C[j], py = C[j + 1], pz = C[j + 2];
            const x = px + (cx - px) * 0.1 + nx * 0.12, y = py + (cy - py) * 0.1 + ny * 0.12, z = pz + (cz - pz) * 0.1 + nz * 0.12;
            const w = 1 / (h[3] * x + h[7] * y + h[11] * z + h[15]);
            const qx = (h[0] * x + h[4] * y + h[8] * z + h[12]) * w, qy = (h[1] * x + h[5] * y + h[9] * z + h[13]) * w, qz = (h[2] * x + h[6] * y + h[10] * z + h[14]) * w;
            INDOORS[TWO[t * 3 + k]] = Math.abs(qx) < house.hw && Math.abs(qz) < house.hd && qy > -0.05 && qy < house.h + 0.4 ? 255 : 0;
          }
        }
        if (face && f) {
          const ox = f[0] * nx + f[4] * ny + f[8] * nz, oy = f[1] * nx + f[5] * ny + f[9] * nz, oz = f[2] * nx + f[6] * ny + f[10] * nz;
          const out = oz * (1 / (Math.sqrt(ox * ox + oy * oy + oz * oz) || 1));
          told = !(Math.abs(out) < 0.5);
          outer = face.outer && out > 0;
        }
      }
      const flip = lay === 2 || (lay === 1 && (s < 2 ? depth > height : s < 4 ? width > depth : width > height));
      for (let at = 0; at < 4; at++, o++) {
        const c = EIGHT[s * 4 + at];
        pos[o * 3] = C[c * 3];
        pos[o * 3 + 1] = C[c * 3 + 1];
        pos[o * 3 + 2] = C[c * 3 + 2];
        nor[o] = facing;
        UV[0] = (s < 2 ? (c & 4 ? Z1 : Z0) : c & 1 ? X1 : X0) / tile;
        UV[1] = (s === 2 || s === 3 ? (c & 4 ? Z1 : Z0) : c & 2 ? Y1 : Y0) / tile;
        uv[o * 2] = UV[flip ? 1 : 0];
        uv[o * 2 + 1] = UV[flip ? 0 : 1];
        if (!house) {
          wear[o * 2] = wear[o * 2 + 1] = of[o] = 0;
          continue;
        }
        let who = tone | (INDOORS[at] << 16);
        if (told) {
          who |= outer ? 255 << 8 : 255 << 24;
          const y = put(outer ? (face!.sill === undefined ? -1 : face!.sill - UP[c]) : UP[c]);
          wear[o * 2] = ((TOP[c] & 65535) | (y << 16)) >>> 0;
          wear[o * 2 + 1] = ((ALONG[c] & 65535) | (half << 16)) >>> 0;
        } else wear[o * 2] = wear[o * 2 + 1] = 0;
        of[o] = who >>> 0;
      }
    }
    b.n = o;
    b.sn += 8;
  }

  /** Any other piece: its weather put on it, `lay` told of it, and its corners written after the rest. */
  piece(key: Key, owner: number, g: THREE.BufferGeometry, house: WearHouse | null, face: WearFace | null, lay: (g: THREE.BufferGeometry) => void) {
    wearPiece(g, house, face);
    lay(g);
    const P = g.getAttribute('position'), U = g.getAttribute('uv'), ix = g.index?.array, n = P.count, names = ix ? ix.length : n;
    if (owner < 0) box.setFromBufferAttribute(P as THREE.BufferAttribute).getCenter(mid);
    const b = this.bin(key, owner, mid.x, mid.z), word = (name: string) => { const a = g.getAttribute(name).array; return new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2); };
    const N = word('normal'), W = word('aWear'), H = word('aHouse');
    b.want(n, names, n);
    for (let i = 0; i < names; i++) {
      const k = ix ? ix[i] : i;
      b.ix[b.m++] = b.n + k;
      b.six[b.sm++] = b.sn + k;
    }
    for (let k = 0, o = b.n, s = b.sn * 3; k < n; k++, o++) {
      b.spos[s++] = b.pos[o * 3] = P.getX(k);
      b.spos[s++] = b.pos[o * 3 + 1] = P.getY(k);
      b.spos[s++] = b.pos[o * 3 + 2] = P.getZ(k);
      b.nor[o] = N[k];
      b.uv[o * 2] = U.getX(k);
      b.uv[o * 2 + 1] = U.getY(k);
      b.wear[o * 2] = W[k * 2];
      b.wear[o * 2 + 1] = W[k * 2 + 1];
      b.of[o] = H[k];
    }
    b.n += n;
    b.sn += n;
  }
}

/** a building's shadow shapes, one for each of its paints, as one: a shadow map takes no notice of paint */
export function shadesJoined(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (pieces.length === 1) return pieces[0];
  let n = 0, m = 0;
  for (const g of pieces) {
    n += g.getAttribute('position').count;
    m += g.index!.count;
  }
  const pos = new Float32Array(n * 3), ix = new Uint32Array(m);
  let o = 0, i = 0;
  for (const g of pieces) {
    const from = g.index!.array, p = g.getAttribute('position');
    for (let k = 0; k < from.length; k++) ix[i++] = o + from[k];
    pos.set(p.array, o * 3);
    o += p.count;
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setIndex(new THREE.BufferAttribute(ix, 1));
}

/** a joined shape's parts, each where it is put: what packing, moving, joining and packing again made of them, at once */
export function joinedParts(parts: { g: THREE.BufferGeometry; at: THREE.Matrix4 }[]): THREE.BufferGeometry {
  let n = 0, m = 0;
  for (const { g } of parts) {
    n += g.getAttribute('position').count;
    m += g.index ? g.index.count : g.getAttribute('position').count;
  }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), index = new Uint32Array(m);
  let o = 0, i = 0;
  for (const { g, at } of parts) {
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), U = g.getAttribute('uv'), ix = g.index?.array, e = at.elements, count = P.count;
    const t = turn.getNormalMatrix(at).elements;
    for (let k = 0; k < (ix ? ix.length : count); k++) index[i++] = o + (ix ? ix[k] : k);
    for (let k = 0; k < count; k++, o++) {
      const x = P.getX(k), y = P.getY(k), z = P.getZ(k), w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      pos[o * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
      pos[o * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
      pos[o * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      // (turned from the four bytes it would be kept in, as it always was)
      const a = Math.max(Math.round(N.getX(k) * 127) / 127, -1), b = Math.max(Math.round(N.getY(k) * 127) / 127, -1), c = Math.max(Math.round(N.getZ(k) * 127) / 127, -1);
      const nx = t[0] * a + t[3] * b + t[6] * c, ny = t[1] * a + t[4] * b + t[7] * c, nz = t[2] * a + t[5] * b + t[8] * c, s = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      nor[o * 4] = Math.round(nx * s * 127);
      nor[o * 4 + 1] = Math.round(ny * s * 127);
      nor[o * 4 + 2] = Math.round(nz * s * 127);
      uv[o * 2] = U.getX(k);
      uv[o * 2 + 1] = U.getY(k);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  ballOf(out);
  return out;
}
