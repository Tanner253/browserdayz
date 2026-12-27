// What grows low: tufts gone to seed, nettles, dandelions, ferns, wood sorrel, dead twigs, strewn round the eye over
// meadow and forest floor. Poly Haven's scans, made ready by scripts/gen-undergrowth.mjs: one sheet of pictures and the
// leaves' own shader for all of them, so that a new plant is a new shape and never a new program.
//
// Where a plant stands follows from the place alone (a square of ground, its number, a dice of that number): everybody
// sees the same plant in the same spot, and nothing of it is kept or sent. None is solid, and none stands higher than
// a man lying down but the odd head of seed: they are to be walked through, never hidden behind.

import * as THREE from 'three';
import { assets } from '../core/assets';
import { TOUCH } from '../core/device';
import { extractParts } from '../core/gltf-utils';
import type { Atmosphere } from './atmosphere';
import { foliagePatch, setLodFade } from './foliage';
import { KIND_NAMES, type KindName } from './ground';
import type { Terrain } from './terrain';
import { CELL, heightAt, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0, type Instance, type World } from './worldgen';

/** a square of ground's side, metres: what is taken in and let go of at one go */
const SQUARE = 4;
/** the near shapes give way to the light ones over this stretch; then how far the light ones are seen (they thin out over its last third) */
const NEAR: [number, number] = TOUCH ? [7, 9] : [13, 16];
const REACH = TOUCH ? 24 : 42;
/** the view a list is made for reaches this much past the eye's on each side, degrees, so that a turn of the head sends nothing */
const SPARE = 12;

/** a plant: its shapes in the file, how large against its scan, its colour's own turn, how far it sways (metres at its top), its light through the leaf */
interface Sort { size: [number, number]; tint: number; sway: number; near?: boolean; lies?: boolean }
const SORTS = {
  tuft_a: { size: [1.2, 1.9], tint: 0xb9bd9a, sway: 0.05 },
  tuft_b: { size: [1.1, 1.9], tint: 0xb4ba94, sway: 0.04 },
  tuft_c: { size: [1.1, 2.0], tint: 0xc2bf9a, sway: 0.04 },
  seed_a: { size: [1.1, 1.6], tint: 0xd0c8a4, sway: 0.09 },
  seed_b: { size: [1.0, 1.5], tint: 0xcfc6a0, sway: 0.09 },
  straw_a: { size: [1.0, 1.5], tint: 0xc6bd98, sway: 0.05 },
  straw_b: { size: [0.8, 1.15], tint: 0xc8bd96, sway: 0.06 },
  nettle_a: { size: [1.5, 2.1], tint: 0xa9b58e, sway: 0.03 },
  nettle_b: { size: [1.5, 2.2], tint: 0xa4b088, sway: 0.03 },
  weed_a: { size: [0.75, 1.1], tint: 0xa5ac80, sway: 0.03 },
  weed_b: { size: [0.8, 1.2], tint: 0xa2aa7c, sway: 0.03 },
  dandelion_a: { size: [1.0, 1.6], tint: 0xc8cbaa, sway: 0.01 },
  dandelion_b: { size: [1.0, 1.7], tint: 0xc4c8a4, sway: 0.01 },
  fern_a: { size: [1.0, 1.55], tint: 0xa8b088, sway: 0.03 },
  fern_b: { size: [1.0, 1.6], tint: 0xa3ab82, sway: 0.03 },
  rosette: { size: [0.9, 1.5], tint: 0xb0b48e, sway: 0.0 },
  sorrel: { size: [1.3, 2.3], tint: 0xa9b688, sway: 0.0 },
  twig_a: { size: [0.7, 1.1], tint: 0xb0a898, sway: 0, near: true, lies: true },
  twig_b: { size: [0.7, 1.2], tint: 0xa89f90, sway: 0, near: true, lies: true },
  twig_c: { size: [0.7, 1.3], tint: 0xb0a694, sway: 0, near: true, lies: true },
} satisfies Record<string, Sort>;
type SortName = keyof typeof SORTS;
const NAMES = Object.keys(SORTS) as SortName[];

/**
 * How many of each to a square metre, by the kind of ground (src/world/ground.ts). `a*`: only in patches, a few metres
 * across with bare ground between, as nettles, ferns and sorrel grow.
 */
const GROWS: Partial<Record<KindName, [SortName, number, 'a'?][]>> = {
  lush: [['tuft_a', 0.4], ['tuft_b', 0.3], ['seed_a', 0.16], ['seed_b', 0.12], ['dandelion_a', 0.3, 'a'], ['dandelion_b', 0.16, 'a'], ['rosette', 0.06], ['nettle_a', 0.7, 'a'], ['nettle_b', 0.5, 'a'], ['weed_a', 0.05]],
  turf: [['tuft_a', 0.24], ['tuft_b', 0.2], ['tuft_c', 0.26], ['seed_a', 0.18], ['seed_b', 0.2], ['straw_a', 0.07], ['straw_b', 0.05], ['dandelion_a', 0.2, 'a'], ['dandelion_b', 0.14, 'a'], ['rosette', 0.07], ['weed_b', 0.03], ['nettle_b', 0.16, 'a']],
  dry: [['tuft_c', 0.3], ['seed_a', 0.2], ['seed_b', 0.28], ['straw_a', 0.22], ['straw_b', 0.2], ['rosette', 0.04], ['weed_a', 0.03], ['twig_c', 0.02]],
  edge: [['tuft_a', 0.2], ['tuft_c', 0.2], ['seed_b', 0.1], ['straw_b', 0.08], ['weed_a', 0.22, 'a'], ['weed_b', 0.26, 'a'], ['nettle_a', 0.6, 'a'], ['nettle_b', 0.4, 'a'], ['fern_a', 0.1, 'a'], ['twig_b', 0.05], ['twig_c', 0.06]],
  needle: [['fern_a', 0.22, 'a'], ['fern_b', 0.26, 'a'], ['sorrel', 1.3, 'a'], ['twig_a', 0.03], ['twig_b', 0.07], ['twig_c', 0.1], ['tuft_b', 0.07], ['tuft_c', 0.05]],
  leaf: [['fern_a', 0.2, 'a'], ['fern_b', 0.16, 'a'], ['sorrel', 1.0, 'a'], ['weed_b', 0.12, 'a'], ['nettle_b', 0.3, 'a'], ['twig_a', 0.03], ['twig_b', 0.06], ['twig_c', 0.09], ['tuft_a', 0.12], ['tuft_b', 0.08]],
  moss: [['fern_a', 0.42, 'a'], ['fern_b', 0.4, 'a'], ['sorrel', 1.6, 'a'], ['twig_b', 0.05], ['twig_c', 0.07], ['tuft_b', 0.12]],
  earth: [['fern_a', 0.2, 'a'], ['fern_b', 0.24, 'a'], ['sorrel', 0.6, 'a'], ['twig_a', 0.03], ['twig_b', 0.06], ['twig_c', 0.09]],
};
/** what gathers at the foot of a trunk, where nobody treads: [kind, chance], by what stands there */
const AT_TRUNKS: [SortName, number][] = [['fern_a', 0.2], ['fern_b', 0.36], ['tuft_a', 0.5], ['weed_b', 0.6], ['sorrel', 0.78], ['nettle_b', 0.86], ['twig_c', 1]];

/** one square's plants: which sort each is, and its matrix */
interface Square { sort: Uint8Array; m: Float32Array; n: number; y: number }

const dice = (a: number, b: number, c: number) => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647 - 1640531527);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** a slow pattern over the ground, 0 to 1, its patches about `size` metres across */
function drift(x: number, z: number, size: number, seed: number) {
  const u = x / size, v = z / size, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g);
  const a = dice(i, j, seed), b = dice(i + 1, j, seed), c = dice(i, j + 1, seed), d = dice(i + 1, j + 1, seed);
  return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t;
}

const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const _box = new THREE.Box3(), _turn = new THREE.Quaternion();

export class Undergrowth {
  readonly group = new THREE.Group();
  /** each sort's shapes as they are drawn: near and far */
  private drawn: { mesh: THREE.InstancedMesh; sort: number; lod: number }[] = [];
  private bySort: (THREE.InstancedMesh | null)[][] = NAMES.map(() => [null, null]);
  private squares = new Map<string, Square>();
  private trunks = new Map<string, Instance[]>();
  private frustum = new THREE.Frustum();
  private wide = new THREE.PerspectiveCamera();
  private pv = new THREE.Matrix4();
  private lastAt = new THREE.Vector3(Infinity, 0, 0);
  private lastTurn = new THREE.Quaternion();
  private lastFov = 0;
  private sig = 0;
  /** how far it is seen, as a share of REACH (the foliage option) */
  private far = 1;
  private fades: { value: THREE.Vector4 }[] = [];

  constructor(private world: World, private terrain: Terrain, private atmo: Atmosphere) {
    this.group.name = 'undergrowth';
    this.group.matrixAutoUpdate = false;
    for (const t of world.trees) {
      if (t.kind.startsWith('bush')) continue;
      const k = `${Math.floor(t.x / SQUARE)},${Math.floor(t.z / SQUARE)}`;
      const l = this.trunks.get(k);
      if (l) l.push(t);
      else this.trunks.set(k, [t]);
    }
  }

  /** its shapes and pictures fetched and got ready; nothing waits for it, and nothing shows till it is done */
  async build(ready: (o: THREE.Object3D) => Promise<void>) {
    const g = await assets.loadGLTF('assets/plants/plants.glb');
    const map = assets.texture('assets/plants/plants.webp', { srgb: true });
    NAMES.forEach((name, sort) => {
      const s: Sort = SORTS[name];
      for (let lod = 0; lod < 2; lod++) {
        if (lod && s.near) continue;
        const geometry = extractParts(g.scene, (n) => n === `${name}_${lod}`)[0].geometry;
        geometry.computeBoundingBox();
        const b = geometry.boundingBox!, h = b.max.y, r = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z);
        // (as the trees' leaves are, setting for setting: it is their program)
        const mat = new THREE.MeshStandardMaterial({ map, color: s.tint, alphaTest: lod ? 0.35 : 0.42, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, alphaToCoverage: true });
        const { patch, lod: fade } = foliagePatch({
          height: h, sway: s.sway, flutter: s.lies ? 0.0001 : 0.004, snow: 'leaf', translucency: s.lies ? 0.0001 : 0.32,
          crown: [0, h * 0.7, 0, Math.max(r, h) * 1.1], of: s.lies ? 'oak' : 'ash', sunDir: this.atmo.sunDir, sunColor: this.atmo.sunColor,
        });
        setLodFade(fade, lod ? NEAR : null, lod ? [REACH * 0.68, REACH] : s.near ? [NEAR[1] + 3, NEAR[1] + 8] : NEAR);
        if (lod) this.fades.push(fade);
        this.atmo.register(mat, patch, 'leaves');
        const mesh = new THREE.InstancedMesh(geometry, mat, lod ? 700 : 260);
        mesh.name = `under:${name}:${lod}`;
        mesh.count = 0;
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = lod ? -5 : -6;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(mesh);
        this.bySort[sort][lod] = mesh;
        this.drawn.push({ mesh, sort, lod });
      }
    });
    await ready(this.group);
    this.lastAt.x = Infinity;
    this.up = true;
  }
  private up = false;

  /** (the graphics menu's foliage) */
  private setReach(k: number) {
    this.far = k;
    for (const f of this.fades) setLodFade(f, NEAR, [REACH * k * 0.68, REACH * k]);
    this.lastAt.x = Infinity;
    this.sig = 0;
  }

  private kindAt(x: number, z: number): KindName | null {
    const ix = Math.round((x - WORLD_X0) / CELL), iz = Math.round((z - WORLD_Z0) / CELL);
    if (ix < 1 || iz < 1 || ix >= WORLD_NX - 1 || iz >= WORLD_NZ - 1) return null;
    const i = iz * WORLD_NX + ix, grass = this.terrain.grassTex.image.data as Uint8Array;
    // (where no grass may stand nothing does: a road, a yard, a floor, rock, snow; all round it, as a plant is wider than a blade)
    if (Math.min(grass[i], grass[i - 1], grass[i + 1], grass[i - WORLD_NX], grass[i + WORLD_NX]) <= 12) return null;
    return KIND_NAMES[this.terrain.ground!.top[i]];
  }

  private grow(cx: number, cz: number): Square {
    const sort: number[] = [], m: number[] = [], H = this.world.surface, x0 = cx * SQUARE, z0 = cz * SQUARE;
    let k = 0;
    const roll = () => dice(cx, cz, ++k);
    const put = (name: SortName, x: number, z: number) => {
      const s: Sort = SORTS[name], y = heightAt(H, x, z), size = s.size[0] + (s.size[1] - s.size[0]) * roll() ** 1.5;
      const e = s.lies ? 0.35 : 0.5;
      _n.set(heightAt(H, x - e, z) - heightAt(H, x + e, z), 2 * e, heightAt(H, x, z - e) - heightAt(H, x, z + e)).normalize();
      if (_n.y < 0.72) return;
      // (a plant grows up and leans with the ground a little; a branch lies on it)
      if (!s.lies) _n.lerp(_up, 0.6).normalize();
      _q.setFromUnitVectors(_up, _n).multiply(_t.setFromAxisAngle(_up, roll() * 6.2831853));
      _m.compose(_p.set(x, y - (s.lies ? 0.01 : 0.015), z), _q, _s.setScalar(size)).toArray(m, m.length);
      sort.push(NAMES.indexOf(name));
    };
    // (by the kind of ground at a quarter of the square at a time: the net is two metres)
    for (let q = 0; q < 4; q++) {
      const qx = x0 + (q & 1) * 2, qz = z0 + (q >> 1) * 2, kind = this.kindAt(qx + 1, qz + 1), list = kind && GROWS[kind];
      if (!list) continue;
      for (const [name, per, patchy] of list) {
        let want = per * 4;
        if (patchy) {
          const n = drift(qx + 1, qz + 1, name.startsWith('nettle') ? 9 : name.startsWith('fern') ? 7 : 5, name.startsWith('nettle') ? 31 : NAMES.indexOf(name) * 7 + 3);
          want *= Math.max(0, (n - 0.56) / 0.44) * 2.4;
        }
        for (let c = Math.floor(want + roll()); c > 0; c--) put(name, qx + roll() * 2, qz + roll() * 2);
      }
    }
    for (const t of this.trunks.get(`${cx},${cz}`) ?? []) {
      if (!this.kindAt(t.x, t.z)) continue;
      for (let c = 1 + Math.floor(roll() * 3); c > 0; c--) {
        const a = roll() * 6.2831853, d = 0.35 + roll() * 0.7, r = roll();
        put(AT_TRUNKS.find(([, to]) => r <= to)![0], t.x + Math.cos(a) * d, t.z + Math.sin(a) * d);
      }
    }
    return { sort: Uint8Array.from(sort), m: Float32Array.from(m), n: sort.length, y: heightAt(H, x0 + SQUARE / 2, z0 + SQUARE / 2) };
  }

  /** @param shown whether this ground is played on @param foliage the graphics menu's own setting */
  update(eye: THREE.Vector3, camera: THREE.Camera, shown: boolean, foliage: 'low' | 'medium' | 'high') {
    if (!this.up) return;
    // (and none of it from under the ground: the bunkers, the mine)
    this.group.visible = shown && eye.y > heightAt(this.world.surface, eye.x, eye.z) - 4;
    if (!this.group.visible) return;
    const reachOf = { low: 0.55, medium: 0.8, high: 1 }[foliage];
    if (reachOf !== this.far) this.setReach(reachOf);
    const p = camera as THREE.PerspectiveCamera;
    camera.getWorldQuaternion(_turn);
    if (eye.distanceToSquared(this.lastAt) < 0.5 && _turn.angleTo(this.lastTurn) < THREE.MathUtils.degToRad(SPARE - 2) && p.fov === this.lastFov) return;
    this.lastAt.copy(eye);
    this.lastTurn.copy(_turn);
    this.lastFov = p.fov;
    this.wide.fov = Math.min(150, p.getEffectiveFOV() + 2 * SPARE);
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(p.getEffectiveFOV() / 2)) * p.aspect) + THREE.MathUtils.degToRad(SPARE);
    this.wide.aspect = Math.tan(Math.min(half, 1.45)) / Math.tan(THREE.MathUtils.degToRad(this.wide.fov / 2));
    this.wide.near = p.near;
    this.wide.far = REACH * 2;
    this.wide.updateProjectionMatrix();
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(this.wide.projectionMatrix, camera.matrixWorldInverse));
    const reach = REACH * this.far, c0 = Math.floor((eye.x - reach) / SQUARE), c1 = Math.floor((eye.x + reach) / SQUARE), d0 = Math.floor((eye.z - reach) / SQUARE), d1 = Math.floor((eye.z + reach) / SQUARE);
    const list: { s: Square; d: number }[] = [];
    let sig = 0;
    for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) {
      const x = (cx + 0.5) * SQUARE, z = (cz + 0.5) * SQUARE, across = Math.hypot(x - eye.x, z - eye.z);
      if (across - SQUARE * 0.7 > reach) continue;
      const key = `${cx},${cz}`;
      let s = this.squares.get(key);
      if (!s) this.squares.set(key, (s = this.grow(cx, cz)));
      if (!s.n) continue;
      const d = Math.hypot(across, eye.y - s.y);
      if (d - SQUARE * 0.7 > reach) continue;
      _box.min.set(x - SQUARE / 2 - 0.5, s.y - 1.5, z - SQUARE / 2 - 0.5);
      _box.max.set(x + SQUARE / 2 + 0.5, s.y + 2, z + SQUARE / 2 + 0.5);
      if (!this.frustum.intersectsBox(_box)) continue;
      list.push({ s, d });
      // (which of the two shapes a square is in goes by its distance: in the sum, so that walking up to one is seen)
      sig = (Math.imul(sig, 31) + Math.imul(cx, 73) + Math.imul(cz, 19) + (d < NEAR[1] + 3 ? 1 : 0) + (d > NEAR[0] - 3 ? 2 : 0)) | 0;
    }
    if (this.squares.size > 4000) this.squares.clear();
    if (sig === this.sig) return;
    this.sig = sig;
    // nearest first: what stands in front hides what is behind it before its leaves are looked at
    list.sort((a, b) => a.d - b.d);
    for (const { mesh } of this.drawn) mesh.count = 0;
    for (const { s, d } of list) {
      const near = d < NEAR[1] + 3, far = d > NEAR[0] - 3;
      for (let i = 0; i < s.n; i++) {
        const [a, b] = this.bySort[s.sort[i]];
        // (a branch has the one shape, drawn a little farther than the near ones are)
        for (const mesh of [near || (!b && d < NEAR[1] + 10) ? a : null, far ? b : null]) {
          if (!mesh || mesh.count >= mesh.instanceMatrix.count) continue;
          (mesh.instanceMatrix.array as Float32Array).set(s.m.subarray(i * 16, i * 16 + 16), mesh.count++ * 16);
        }
      }
    }
    for (const { mesh } of this.drawn) {
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
