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
const NEAR: [number, number] = TOUCH ? [7, 9] : [10, 13];
const REACH = TOUCH ? 24 : 42;
/** a tuft of grass is one of thousands: its own near shape is asked for only at the feet, and beyond this the ground's blades and paint do for it */
const TUFT_NEAR: [number, number] = TOUCH ? [4, 6] : [5.5, 8];
const TUFT_REACH = TOUCH ? 14 : 28;
/** a sward: as far as the ground must be covered; past it the ground's own paint is the meadow, and a card seen from over it is a mark on a slope */
const CARD_REACH = TOUCH ? 18 : 31;
/** the view a list is made for reaches this much past the eye's on each side, degrees, so that a turn of the head sends nothing */
const SPARE = 12;

/** a plant: its shapes in the file, how large against its scan, its colour's own turn, how far it sways (metres at its top), its light through the leaf */
interface Sort { size: [number, number]; tint: number; sway: number; near?: boolean; lies?: boolean; tuft?: boolean; card?: boolean; tall?: [number, number] }
const SORTS = {
  tuft_a: { size: [1.3, 2.1], tint: 0xb9bd9a, sway: 0.05, near: true, tuft: true },
  tuft_b: { size: [1.3, 2.3], tint: 0xb4ba94, sway: 0.04, near: true, tuft: true },
  tuft_c: { size: [1.3, 2.5], tint: 0xc2bf9a, sway: 0.04, near: true, tuft: true },
  seed_a: { size: [1.1, 1.6], tint: 0xd0c8a4, sway: 0.09, near: true, tuft: true },
  seed_b: { size: [1.0, 1.5], tint: 0xcfc6a0, sway: 0.09, near: true, tuft: true },
  nettle_a: { size: [1.5, 2.1], tint: 0xa9b58e, sway: 0.03, tuft: true },
  nettle_b: { size: [1.5, 2.2], tint: 0xa4b088, sway: 0.03, tuft: true },
  weed_a: { size: [0.75, 1.1], tint: 0xa5ac80, sway: 0.03 },
  weed_b: { size: [0.8, 1.2], tint: 0xa2aa7c, sway: 0.03 },
  dandelion_a: { size: [1.0, 1.6], tint: 0xc8cbaa, sway: 0.01, tuft: true },
  dandelion_b: { size: [1.0, 1.7], tint: 0xc4c8a4, sway: 0.01, tuft: true },
  fern_a: { size: [1.0, 1.55], tint: 0xc2cc9a, sway: 0.03 },
  fern_b: { size: [1.0, 1.6], tint: 0xbcc692, sway: 0.03 },
  rosette: { size: [0.9, 1.5], tint: 0xb0b48e, sway: 0.0, tuft: true },
  sorrel: { size: [1.3, 2.3], tint: 0xa9b688, sway: 0.0, tuft: true },
  twig_a: { size: [0.7, 1.1], tint: 0xb0a898, sway: 0, near: true, lies: true },
  twig_b: { size: [0.7, 1.2], tint: 0xa89f90, sway: 0, near: true, lies: true },
  twig_c: { size: [0.7, 1.3], tint: 0xb0a694, sway: 0, near: true, lies: true },
  // a metre of growth on three crossed cards (their pictures are of the ground's own colour already)
  sward_meadow: { size: [0.8, 1.2], tint: 0xffffff, sway: 0.05, card: true },
  sward_seed: { size: [0.65, 1.0], tint: 0xffffff, sway: 0.07, card: true, tall: [0.45, 0.45] },
  sward_dry: { size: [0.8, 1.2], tint: 0xffffff, sway: 0.07, card: true },
  sward_wild: { size: [0.66, 0.96], tint: 0xffffff, sway: 0.05, card: true, tall: [0.45, 0.45] },
} satisfies Record<string, Sort>;
type SortName = keyof typeof SORTS;
const NAMES = Object.keys(SORTS) as SortName[];
const nearOf = (s: Sort) => (s.tuft ? TUFT_NEAR : NEAR), reachOf = (s: Sort) => (s.card ? CARD_REACH : s.tuft ? TUFT_REACH : REACH);
const GRASSY = NAMES.map((n) => /^(tuft|seed|sward)/.test(n));
const TUFTS = NAMES.map((n) => !!(SORTS[n] as Sort).tuft);
/** the scans were taken in dull light and are darker than the ground they are set on: brought up to it, every one alike */
const LIFT = 1.65;

/**
 * How many of each to a square metre, by the kind of ground (src/world/ground.ts). `a*`: only in patches, a few metres
 * across with bare ground between, as nettles, ferns and sorrel grow.
 */
const GROWS: Partial<Record<KindName, [SortName, number, 'a'?][]>> = {
  lush: [['sward_meadow', 2.6], ['sward_seed', 0.3], ['sward_wild', 0.4, 'a'], ['tuft_a', 0.32], ['tuft_b', 0.26], ['tuft_c', 0.14], ['seed_a', 0.12], ['seed_b', 0.12], ['dandelion_a', 0.3, 'a'], ['dandelion_b', 0.16, 'a'], ['rosette', 0.06], ['nettle_a', 0.2, 'a'], ['nettle_b', 0.16, 'a'], ['weed_a', 0.05]],
  turf: [['sward_meadow', 1.4], ['sward_seed', 0.5], ['sward_dry', 1.0], ['sward_wild', 0.2, 'a'], ['tuft_a', 0.3], ['tuft_b', 0.35], ['tuft_c', 0.45], ['seed_a', 0.16], ['seed_b', 0.18], ['dandelion_a', 0.2, 'a'], ['dandelion_b', 0.14, 'a'], ['rosette', 0.07], ['weed_b', 0.03], ['nettle_b', 0.08, 'a']],
  dry: [['sward_dry', 2.2], ['sward_seed', 0.3], ['tuft_b', 0.15], ['tuft_c', 0.4], ['seed_a', 0.16], ['seed_b', 0.2], ['rosette', 0.04], ['weed_a', 0.03], ['twig_c', 0.02]],
  edge: [['sward_wild', 0.4, 'a'], ['sward_dry', 0.6], ['sward_meadow', 0.5], ['sward_seed', 0.1], ['tuft_a', 0.5], ['tuft_c', 0.5], ['seed_b', 0.1], ['weed_a', 0.22, 'a'], ['weed_b', 0.26, 'a'], ['nettle_a', 0.3, 'a'], ['nettle_b', 0.22, 'a'], ['fern_a', 0.1, 'a'], ['twig_b', 0.05], ['twig_c', 0.06]],
  needle: [['fern_a', 0.5, 'a'], ['fern_b', 0.6, 'a'], ['sorrel', 2.2, 'a'], ['twig_a', 0.03], ['twig_b', 0.07], ['twig_c', 0.1], ['tuft_b', 0.4, 'a'], ['tuft_c', 0.3, 'a']],
  leaf: [['sward_wild', 0.08, 'a'], ['fern_a', 0.45, 'a'], ['fern_b', 0.4, 'a'], ['sorrel', 1.8, 'a'], ['weed_b', 0.12, 'a'], ['nettle_b', 0.3, 'a'], ['twig_a', 0.03], ['twig_b', 0.06], ['twig_c', 0.09], ['tuft_a', 0.5, 'a'], ['tuft_b', 0.4, 'a']],
  moss: [['sward_meadow', 0.2, 'a'], ['fern_a', 0.8, 'a'], ['fern_b', 0.8, 'a'], ['sorrel', 2.4, 'a'], ['twig_b', 0.05], ['twig_c', 0.07], ['tuft_b', 0.12]],
  earth: [['fern_a', 0.45, 'a'], ['fern_b', 0.5, 'a'], ['sorrel', 1.2, 'a'], ['twig_a', 0.03], ['twig_b', 0.06], ['twig_c', 0.09]],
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
  private grass = true;
  private fades: { fade: { value: THREE.Vector4 }; near: [number, number] | null; reach: number }[] = [];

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
    // (a model's own picture: laid as it lies, not turned over as a loose one is)
    map.flipY = false;
    NAMES.forEach((name, sort) => {
      const s: Sort = SORTS[name];
      for (let lod = 0; lod < 2; lod++) {
        if (s.card ? !lod : lod && s.near) continue;
        const geometry = extractParts(g.scene, (n) => n === `${name}_${lod}`)[0].geometry;
        geometry.computeBoundingBox();
        const b = geometry.boundingBox!, h = b.max.y, r = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z);
        // (as the trees' leaves are, setting for setting: it is their program)
        const near = nearOf(s), reach = reachOf(s);
        const mat = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(s.tint).multiplyScalar(s.card ? 1 : LIFT), alphaTest: lod ? 0.35 : 0.42, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, alphaToCoverage: true });
        const { patch, lod: fade } = foliagePatch({
          height: h, sway: s.sway, flutter: s.lies ? 0.0001 : 0.004, snow: 'leaf', translucency: s.lies ? 0.0001 : 0.32,
          crown: [0, 0, 0, Math.max(r, h) * 0.9], of: s.lies ? 'oak' : 'ash', sunDir: this.atmo.sunDir, sunColor: this.atmo.sunColor,
        });
        setLodFade(fade, lod && !s.card ? near : null, lod ? [reach * 0.68, reach] : s.lies ? [NEAR[1] + 3, NEAR[1] + 8] : near);
        if (lod) this.fades.push({ fade, near: s.card ? null : near, reach });
        this.atmo.register(mat, patch, 'leaves');
        const mesh = new THREE.InstancedMesh(geometry, mat, s.card ? 5200 : s.tuft ? (lod ? 900 : 420) : lod ? 700 : 260);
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
    for (const f of this.fades) setLodFade(f.fade, f.near, [f.reach * k * 0.68, f.reach * k]);
    this.lastAt.x = Infinity;
    this.sig = 0;
  }

  /** how thick the grass is where `kindAt` last looked, 0 to 1 */
  private thick = 1;
  private kindAt(x: number, z: number): KindName | null {
    const ix = Math.round((x - WORLD_X0) / CELL), iz = Math.round((z - WORLD_Z0) / CELL);
    if (ix < 1 || iz < 1 || ix >= WORLD_NX - 1 || iz >= WORLD_NZ - 1) return null;
    const i = iz * WORLD_NX + ix, grass = this.terrain.grassTex.image.data as Uint8Array;
    // (where no grass may stand nothing does: a road, a yard, a floor, rock, snow; all round it, as a plant is wider than a blade)
    if (Math.min(grass[i], grass[i - 1], grass[i + 1], grass[i - WORLD_NX], grass[i + WORLD_NX]) <= 12) return null;
    this.thick = Math.min(1, 0.25 + grass[i] / 170);
    return KIND_NAMES[this.terrain.ground!.top[i]];
  }

  private grow(cx: number, cz: number): Square {
    const sort: number[] = [], m: number[] = [], H = this.world.surface, x0 = cx * SQUARE, z0 = cz * SQUARE;
    let k = 0;
    const roll = () => dice(cx, cz, ++k);
    const put = (name: SortName, x: number, z: number) => {
      const s: Sort = SORTS[name], y = heightAt(H, x, z), size = s.size[0] + (s.size[1] - s.size[0]) * roll() ** 1.5;
      const e = s.lies || s.card ? 0.4 : 0.5;
      _n.set(heightAt(H, x - e, z) - heightAt(H, x + e, z), 2 * e, heightAt(H, x, z - e) - heightAt(H, x, z + e)).normalize();
      if (_n.y < 0.72) return;
      // (a plant grows up and leans with the ground a little; a branch lies on it, and a metre of meadow is as the ground is)
      const [low, more] = s.tall ?? [0.3, 0.5];
      if (!s.lies) _n.lerp(_up, s.card ? 0.12 : 0.6).normalize();
      _q.setFromUnitVectors(_up, _n).multiply(_t.setFromAxisAngle(_up, roll() * 6.2831853));
      _m.compose(_p.set(x, y - (s.card ? 0.035 : s.lies ? 0.01 : 0.015), z), _q, _s.set(size, size * (s.card ? low + more * roll() : 1), size)).toArray(m, m.length);
      sort.push(NAMES.indexOf(name));
    };
    // (by the kind of ground at a quarter of the square at a time: the net is two metres)
    for (let q = 0; q < 4; q++) {
      const qx = x0 + (q & 1) * 2, qz = z0 + (q >> 1) * 2, kind = this.kindAt(qx + 1, qz + 1), list = kind && GROWS[kind], thick = this.thick;
      if (!list) continue;
      for (const [name, per, patchy] of list) {
        let want = per * 4 * thick;
        if (patchy) {
          const n = drift(qx + 1, qz + 1, name.startsWith('nettle') ? 9 : name.startsWith('fern') ? 7 : 5, name.startsWith('nettle') ? 31 : NAMES.indexOf(name) * 7 + 3);
          want *= Math.max(0, (n - 0.5) / 0.5) * 2.6;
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

  /** @param shown whether this ground is played on @param gfx the graphics menu: its foliage, and whether grass is drawn at all (its tufts and swards are grass: the ferns, weeds and branches are not) */
  update(eye: THREE.Vector3, camera: THREE.Camera, shown: boolean, gfx: { foliage: 'low' | 'medium' | 'high'; grass: boolean }) {
    if (!this.up) return;
    // (and none of it from under the ground: the bunkers, the mine)
    this.group.visible = shown && eye.y > heightAt(this.world.surface, eye.x, eye.z) - 4;
    if (!this.group.visible) return;
    const k = { low: 0.55, medium: 0.8, high: 1 }[gfx.foliage];
    if (k !== this.far) this.setReach(k);
    if (gfx.grass !== this.grass) { this.grass = gfx.grass; this.lastAt.x = Infinity; this.sig = 0; }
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
    const list: { s: Square; d: number }[] = [], tufts = TUFT_REACH * this.far + SQUARE * 0.7;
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
      sig = (Math.imul(sig, 31) + Math.imul(cx, 73) + Math.imul(cz, 19) + (d < NEAR[1] + 3 ? 1 : 0) + (d > NEAR[0] - 3 ? 2 : 0) + (d < TUFT_NEAR[1] + 3 ? 4 : 0) + (d > TUFT_NEAR[0] - 3 ? 8 : 0) + (d < tufts ? 16 : 0)) | 0;
    }
    if (this.squares.size > 4000) this.squares.clear();
    if (sig === this.sig) return;
    this.sig = sig;
    // nearest first: what stands in front hides what is behind it before its leaves are looked at
    list.sort((a, b) => a.d - b.d);
    for (const { mesh } of this.drawn) mesh.count = 0;
    for (const { s, d } of list) {
      const nearAt = [d < NEAR[1] + 3, d < TUFT_NEAR[1] + 3], farAt = [d > NEAR[0] - 3, d > TUFT_NEAR[0] - 3 && d < tufts];
      for (let i = 0; i < s.n; i++) {
        if (!this.grass && GRASSY[s.sort[i]]) continue;
        const t = +TUFTS[s.sort[i]], near = nearAt[t], far = farAt[t];
        const [a, b] = this.bySort[s.sort[i]];
        // (a branch has the one shape, drawn a little farther than the near ones are; a sward the one, at any distance)
        for (const mesh of [near || (!b && !t && d < NEAR[1] + 10) ? a : null, far || !a ? b : null]) {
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
