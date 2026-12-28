// One kind of thing (a tree, a rock, a prop) drawn as instanced copies at several details, each told by how far it is.

import * as THREE from 'three';
import { SHADOW_FRUSTA, anyCasts } from './atmosphere';
import { Cells } from './cells';
import type { Instance } from './worldgen';

interface Level {
  meshes: THREE.InstancedMesh[];
  near: number; // fade-in starts
  nearFull: number; // fully visible
  farFull: number; // starts fading out
  far: number; // gone
  count: number;
  /** how far each of them is, nearest first, where only its shadow is drawn (see shadeReach) */
  dists: Float32Array | null;
}

interface LodSetOpts {
  cullRadius: number;
  shadowRadius: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _sphere = new THREE.Sphere();
const _box = new THREE.Box3();
const _span = new Int32Array(4);
const _lean = new THREE.Quaternion(), _leanE = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
/** `stale`: a thing of some set shown or hidden since the sets were last gone through (see LodSet.show) */
export const sets = { stale: false };

/**
 * Things whose model stands on edge and which lie flat in the world: a tyre left in a yard
 * lies on its side. (They were always set down at half a tyre's thickness above the ground,
 * which is where one lying down has its middle, and then drawn standing up, half sunk.)
 */
const LAID_FLAT = new Set(['old_tyre']);
const _onItsSide = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
/** how a thing is turned as it is drawn: about, and laid to the ground if it is (what stops a body at it is turned the same) */
export function turnOf(it: Instance): THREE.Quaternion {
  const q = new THREE.Quaternion().setFromAxisAngle(UP, it.rot);
  return it.lean ? q.multiply(_lean.setFromEuler(_leanE.set(it.lean[0], 0, it.lean[1]))) : q;
}
/** the height its lowest point is drawn at: where it was seated, or where the plan has it */
export const footY = (it: Instance) => (it.lean ? it.lean[2] : it.y);

/**
 * How far off a tree can stand and still shade something in this one of the sun's maps. The three maps cover the ground
 * to some 15, 50 and 160 m from the eye, and every tree in reach was drawn into all three: into the nearest, a wood of
 * trees whose shadows end a hundred metres short of it. A map's ground lies within its own breadth of the eye; a shadow
 * is as long as the tallest tree is by the sun's height; and the lists are kept while the eye goes a step or two.
 */
function shadeReach(camera: THREE.OrthographicCamera) {
  const e = camera.matrixWorld.elements, up = Math.max(0.12, Math.abs(e[9]));
  return camera.right - camera.left + (26 * Math.sqrt(1 - up * up)) / up + 11;
}

/** One kind of object (tree variant, rock, prop) drawn as instanced LOD levels. */
export class LodSet {
  levels: Level[] = [];
  matrices: Float32Array;
  pos: Float32Array;
  scale: Float32Array;
  private biggest = 0;
  n: number;

  // scratch space for sorting the visible instances nearest-first
  private order: Uint32Array;
  private dist: Float32Array;
  /** the levels each thing shown is in (see update) */
  private masks: Uint8Array;
  /** per-instance draw distance */
  private far: Float32Array;
  // what is on the GPU now: which instances at which level, how many, and where the camera was
  private sig = 0;
  private shown = 0;
  private at = new THREE.Vector3(Infinity, 0, 0);

  /** @param name what this is (tree or prop kind): shows up in profiles */
  constructor(public instances: Instance[], private opts: LodSetOpts, public name = '') {
    this.n = instances.length;
    this.order = new Uint32Array(this.n);
    this.dist = new Float32Array(this.n);
    this.masks = new Uint8Array(this.n);
    this.matrices = new Float32Array(this.n * 16);
    this.pos = new Float32Array(this.n * 3);
    this.scale = new Float32Array(this.n);
    this.far = new Float32Array(this.n);
    const flat = LAID_FLAT.has(name.split(/[#@]/)[0]);
    instances.forEach((it, i) => {
      this.far[i] = it.far ?? Infinity;
      _q.setFromAxisAngle(UP, it.rot);
      if (flat) _q.multiply(_onItsSide);
      if (it.lean) _q.multiply(_lean.setFromEuler(_leanE.set(it.lean[0], 0, it.lean[1])));
      _s.setScalar(it.scale);
      _p.set(it.x, it.lean ? it.lean[2] : it.y, it.z);
      _m.compose(_p, _q, _s);
      _m.toArray(this.matrices, i * 16);
      this.pos.set([it.x, it.y, it.z], i * 3);
      this.scale[i] = it.scale;
      this.biggest = Math.max(this.biggest, it.scale);
    });
    this.cells = this.allCells = new Cells(this.pos, this.n, 48, this.scale);
  }

  /** the squares gone through: of every instance, or of those `only` keeps (see `sub`) */
  private cells: Cells;
  private allCells: Cells;
  /** each kept instance's own number, where `cells` is of those `only` keeps */
  private sub: Uint32Array | null = null;

  /**
   * How far across the ground the nearest of these is from the eye, metres (Infinity past `within`): for their pictures
   * to be put on the card before the first of them is shown (see Renderer.lookAhead). A set has nothing in it till one
   * comes within its reach: coming into a town, every kind of thing in it was shown, and its pictures sent, at once.
   */
  nearest(eye: THREE.Vector3, within: number) {
    // (asked for each of the set's lists in turn, by the same eye: worked out once)
    const k = this.asked;
    if (k[0] === eye.x && k[1] === eye.z && k[2] === within) return k[3];
    k[0] = eye.x;
    k[1] = eye.z;
    k[2] = within;
    return (k[3] = this.nearestNow(eye, within));
  }
  private asked = [NaN, NaN, NaN, NaN];

  private nearestNow(eye: THREE.Vector3, within: number) {
    const c = this.cells;
    let best = within * within;
    c.span(eye.x, eye.z, within, _span);
    for (let cz = _span[2]; cz <= _span[3]; cz++) for (let cx = _span[0]; cx <= _span[1]; cx++) {
      const k = cz * c.w + cx;
      if (c.start[k] !== c.start[k + 1]) best = Math.min(best, c.near2(k, eye.x, eye.z));
    }
    return best < within * within ? Math.sqrt(best) : Infinity;
  }

  addLevel(scene: THREE.Scene, parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[], near: number, nearFull: number, farFull: number, far: number, castShadow: boolean, shadowOnly = false) {
    const at = this.levels.length;
    const meshes = parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, Math.max(1, this.n));
      im.count = 0;
      im.frustumCulled = castShadow;
      im.castShadow = castShadow;
      // (what the view holds is picked one by one in `update`; a shadow map is drawn the set only where one of its shadows can be seen)
      if (castShadow) im.intersectsFrustum = (f) => !SHADOW_FRUSTA.has(f) || anyCasts(f, im.instanceMatrix.array, im.count, this.opts.cullRadius * this.biggest);
      if (shadowOnly) {
        // in the shadow maps and not in the view: three asks this of every pass it draws
        im.frustumCulled = true;
        im.intersectsFrustum = (f) => SHADOW_FRUSTA.has(f);
        // (and of each map only those whose shadow can fall in it: they lie nearest first)
        im.onBeforeShadow = (_r, _o, _c, camera) => {
          const level = this.levels[at], d = level.dists!, reach = shadeReach(camera as THREE.OrthographicCamera);
          let a = 0, b = level.count;
          while (a < b) { const mid = (a + b) >> 1; if (d[mid] <= reach) a = mid + 1; else b = mid; }
          im.count = a;
        };
      }
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Nearest detail level is drawn first, the terrain last: whatever ends up hidden behind
      // closer trees is rejected by the depth test before its (expensive) shading runs. (And of each level what is
      // solid before what is full of holes: a trunk hides the leaves behind it at once, a leaf only once it is looked at.)
      im.renderOrder = -10 + this.levels.length + ((p.material as THREE.MeshStandardMaterial).alphaTest > 0 ? 0.5 : 0);
      im.name = `${this.name}:${this.levels.length}${shadowOnly ? 's' : ''}`;
      im.userData.nearest = (eye: THREE.Vector3, within: number) => this.nearest(eye, within);
      scene.add(im);
      return im;
    });
    this.levels.push({ meshes, near, nearFull, farFull, far, count: 0, dists: shadowOnly ? new Float32Array(Math.max(1, this.n)) : null });
  }

  /** level distances changed (graphics option): redo the buffers on the next update */
  invalidate() {
    this.at.x = Infinity;
  }

  /** only those standing where `area` says are drawn (null: all of them): a game played on part of the map, src/game/modes.ts */
  only(area: ((x: number, z: number) => boolean) | null) {
    // (the squares made again of those kept alone: the forest round the fort is not gone through tree by tree to be
    // passed over, every frame)
    if (!area) {
      this.cells = this.allCells;
      this.sub = null;
    } else {
      const keep: number[] = [];
      this.instances.forEach((it, i) => area(it.x, it.z) && keep.push(i));
      const pos = new Float32Array(keep.length * 3), scale = new Float32Array(keep.length);
      keep.forEach((i, k) => {
        pos.set(this.pos.subarray(i * 3, i * 3 + 3), k * 3);
        scale[k] = this.scale[i];
      });
      this.sub = Uint32Array.from(keep);
      this.cells = new Cells(pos, keep.length, 48, scale);
    }
    sets.stale = true;
    this.invalidate();
  }

  /** take one of them out of the world, or put it back */
  show(i: number, on: boolean) {
    if (on) this.taken.delete(i);
    else this.taken.add(i);
    this.far[i] = on ? this.instances[i].far ?? Infinity : -1;
    // (and gone through again on the next frame, however still the eye: see Vegetation.update)
    sets.stale = true;
    this.invalidate();
  }

  private taken = new Set<number>();
  /** which of them stand on a floor of the bunker, found the first time it is asked */
  private onFloors: number[] | null = null;
  /** nothing of this set is drawn: the eye is shut in under the ground (see Vegetation.under) */
  dark = false;

  /** only what stands on a floor in sight is drawn (null: all of it) */
  floors(seen: ((floor: number) => boolean) | null) {
    this.onFloors ??= this.instances.flatMap((it, i) => (it.floor ? [i] : []));
    for (const i of this.onFloors) {
      if (this.taken.has(i)) continue;
      this.far[i] = !seen || seen(this.instances[i].floor!) ? this.instances[i].far ?? Infinity : -1;
    }
    if (this.onFloors.length) {
      sets.stale = true;
      this.invalidate();
    }
  }

  update(cam: THREE.Vector3, frustum: THREE.Frustum) {
    if (this.dark) {
      for (const l of this.levels) for (const m of l.meshes) m.visible = false;
      return;
    }
    const { cullRadius, shadowRadius } = this.opts;
    const { order, dist, masks, levels, cells } = this;
    let m = 0;
    let sig = 0;
    // (Within the shadows' reach a thing is kept out of view for its shadow, but only in the levels that cast one. A
    // tree's full and middle copies cast none (its lighter copy's own list does), and every full tree within 34 m was
    // drawn behind the eye too: 260k triangles at the worst forest spot, 2026-10-21, the owner: "we need to reduce
    // triangles".)
    let casts = 0;
    for (let l = 0; l < levels.length; l++) if (levels[l].meshes[0]?.castShadow) casts |= 1 << l;
    // (nothing beyond the farthest level is drawn: only the squares within it are looked into, see Cells)
    let reach = 0;
    for (const l of levels) reach = Math.max(reach, l.far);
    cells.span(cam.x, cam.z, reach, _span);
    for (let cz = _span[2]; cz <= _span[3]; cz++) for (let cx = _span[0]; cx <= _span[1]; cx++) {
      const k = cz * cells.w + cx, e = cells.start[k + 1];
      if (cells.start[k] === e) continue;
      const near2 = cells.near2(k, cam.x, cam.z);
      if (near2 > reach * reach) continue;
      // (a square all of whose things are past the shadows' reach and out of view: each of them would fail the view's test below)
      if (near2 > shadowRadius * shadowRadius) {
        const b = k * 7, r = cullRadius * cells.box[b + 6];
        _box.min.set(cells.box[b] - r, cells.box[b + 2] - r, cells.box[b + 4] - r);
        _box.max.set(cells.box[b + 1] + r, cells.box[b + 3] + 1.5 * r, cells.box[b + 5] + r);
        if (!frustum.intersectsBox(_box)) continue;
      }
      for (let j = cells.start[k]; j < e; j++) {
        const i = this.sub ? this.sub[cells.idx[j]] : cells.idx[j];
        const x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
        const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > this.far[i]) continue;
        let mask = 0;
        for (let l = 0; l < levels.length; l++) if (d >= levels[l].near && d <= levels[l].far) mask |= 1 << l;
        if (!mask) continue;
        if ((mask & ~casts) || d > shadowRadius) {
          _sphere.center.set(x, y + cullRadius * this.scale[i] * 0.5, z);
          _sphere.radius = cullRadius * this.scale[i];
          if (!frustum.intersectsSphere(_sphere)) {
            if (d > shadowRadius) continue;
            mask &= casts;
            if (!mask) continue;
          }
        }
        dist[i] = d;
        masks[i] = mask;
        order[m++] = i;
        sig = (Math.imul(sig, 31) + i * 8 + mask) | 0;
      }
    }
    // The same instances at the same detail levels as last time, and the camera has barely
    // moved: what is on the GPU is still right, so nothing is sorted, copied or uploaded.
    if (sig === this.sig && m === this.shown && this.at.distanceToSquared(cam) < 6.25) return;
    this.sig = sig;
    this.shown = m;
    this.at.copy(cam);
    for (const l of levels) l.count = 0;
    // nearest first: each instance's leaves hide the ones drawn after it (see renderOrder above)
    if (m > 1) order.subarray(0, m).sort((a, b) => dist[a] - dist[b]);
    for (let k0 = 0; k0 < m; k0++) {
      const i = order[k0];
      for (let li = 0; li < levels.length; li++) {
        const l = levels[li];
        if (!((masks[i] >> li) & 1)) continue;
        const off = l.count * 16;
        const src = this.matrices;
        const so = i * 16;
        for (const m of l.meshes) {
          const dst = m.instanceMatrix.array as Float32Array;
          for (let k = 0; k < 16; k++) dst[off + k] = src[so + k];
        }
        if (l.dists) l.dists[l.count] = dist[i];
        l.count++;
      }
    }
    for (const l of this.levels) {
      for (const m of l.meshes) {
        m.count = l.count;
        // (a set with nothing in it draws nothing, and was still made ready to be drawn on every frame and for every shadow: a few hundred of them)
        m.visible = l.count > 0;
        if (l.count) {
          m.instanceMatrix.clearUpdateRanges();
          m.instanceMatrix.addUpdateRange(0, l.count * 16);
          m.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }
}
