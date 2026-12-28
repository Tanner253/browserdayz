// Finding somewhere to stage a scene: the ground, the roads, the buildings, what stands in the way.
// (Methods of MenuScenes cut out of menu-scenes.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// MenuScenes.prototype as the file loads. Nothing in them was changed but `this: MenuScenes` said as the first parameter.)

import * as THREE from 'three';
import { physics, SIGHT_GROUPS } from '../../core/physics';
import { heightAt, type BuildingPlot, type BuildingType, idx, sampleOf } from '../../world/worldgen';
import { SQUARE, V, _a, _b, mix, square, type MenuScenes } from '../menu-scenes';

export const findMethods = {
  /** development: why a scene is not among those shown */
  no(this: MenuScenes, id: string, why: string): null {
    if (import.meta.env.DEV) console.warn(`menu: the scene '${id}' is left out: ${why}`);
    return null;
  },

  // ------------------------------------------------------------ places

  ground(this: MenuScenes, x: number, z: number) {
    return heightAt(this.h.world.heights, x, z);
  },

  /** a place on the road so many metres along it from the middle of the village, and which way the road runs there */
  road(this: MenuScenes, metres: number) {
    const rp = this.rp, n = rp.length / 3;
    const P = (i: number, out: THREE.Vector3) => out.set(rp[i * 3], 0, rp[i * 3 + 2]);
    let i = this.mid, left = Math.abs(metres);
    const step = metres >= 0 ? 1 : -1;
    const at = new THREE.Vector3();
    P(i, at);
    while (left > 0 && i + step >= 0 && i + step < n) {
      const d = P(i, _a).distanceTo(P(i + step, _b));
      if (d >= left) {
        at.copy(_a).lerp(_b, left / d);
        break;
      }
      left -= d;
      i += step;
      at.copy(_b);
    }
    const t = P(Math.min(n - 1, i + 1), new THREE.Vector3()).sub(P(Math.max(0, i - 1), _a)).normalize();
    at.y = this.ground(at.x, at.z);
    return { at, t, n: new THREE.Vector3(t.z, 0, -t.x) };
  },

  /** a place by a building, in its own measure: so far to its right, so far to its front (its doors are at its front), so far above its floor */
  spot(this: MenuScenes, b: BuildingPlot, right: number, front: number, up = 0) {
    const co = Math.cos(b.rot), si = Math.sin(b.rot);
    return new THREE.Vector3(b.x + right * co + front * si, b.floorY + up, b.z - right * si + front * co);
  },

  /** the first building of a kind there is on the map */
  building(this: MenuScenes, type: BuildingType) {
    return this.h.world.buildings.find((q) => q.type === type) ?? null;
  },

  /** a place on the ground, at the ground's own height */
  on(this: MenuScenes, x: number, z: number) {
    return V(x, this.ground(x, z), z);
  },

  /**
   * What stands on the ground is put by the square it stands on: the trees (not the bushes, which a body goes
   * through and a lens looks over), the rocks, and whatever has been set down. How much of it is near a place is
   * asked some thousands of times while a glade or a meadow is looked for.
   */
  index(this: MenuScenes) {
    const w = this.h.world;
    const add = (o: { x: number; z: number }, tree: boolean) => {
      const k = square(o.x, o.z);
      if (!this.stood.has(k)) this.stood.set(k, []);
      this.stood.get(k)!.push({ x: o.x, z: o.z, tree });
    };
    for (const t of w.trees) if (!t.kind.startsWith('bush')) add(t, true);
    for (const r of w.rocks) add(r, false);
    for (const p of w.props) add(p, false);
  },

  /** how many trees stand within so far of a place (`all`: and the rocks and the rest with them) */
  count(this: MenuScenes, x: number, z: number, r: number, all = false) {
    let n = 0;
    for (let qx = Math.floor((x - r) / SQUARE); qx <= Math.floor((x + r) / SQUARE); qx++) {
      for (let qz = Math.floor((z - r) / SQUARE); qz <= Math.floor((z + r) / SQUARE); qz++) {
        for (const o of this.stood.get((qx + 512) * 1024 + qz + 512) ?? []) if ((all || o.tree) && Math.hypot(o.x - x, o.z - z) < r) n++;
      }
    }
    return n;
  },

  /** nothing stands within so far of the straight line from one place to another */
  open(this: MenuScenes, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / r));
    for (let k = 0; k <= n; k++) if (this.count(mix(a.x, b.x, k / n), mix(a.z, b.z, k / n), r, true)) return false;
    return true;
  },

  /** how far the ground rises and falls within a few steps of a place, metres */
  rough(this: MenuScenes, x: number, z: number, r: number) {
    let lo = this.ground(x, z), hi = lo;
    for (let k = 0; k < 8; k++) {
      const h = this.ground(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return hi - lo;
  },

  /** how thick the grass is at a place, 0..1 (a case lying in a meadow's grass is not seen from beside it) */
  grass(this: MenuScenes, x: number, z: number) {
    return this.h.world.grass[idx(...sampleOf(x, z))] / 255;
  },

  /** a road within so far of a place */
  byRoad(this: MenuScenes, x: number, z: number, r: number) {
    for (const line of [this.h.world.road, ...this.h.world.roads]) {
      const p = line.points;
      for (let i = 0; i < p.length; i += 3) if (Math.hypot(p[i] - x, p[i + 2] - z) < r) return true;
    }
    return false;
  },

  /**
   * Nothing solid between two places: no wall, no shut door, no cupboard, no trunk, no rise of the ground. A lens
   * is not carried through one, nor a body walked through it. @param short metres at the far end that are not asked about
   */
  clear(this: MenuScenes, a: THREE.Vector3, b: THREE.Vector3, short = 0) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length() - short;
    return len <= 0 || !physics.raycast(a, d.normalize(), len, SIGHT_GROUPS);
  },

  /** a line of places, each so high above the last-named height, with nothing solid between one and the next */
  way(this: MenuScenes, pts: THREE.Vector3[], up = 0) {
    for (let k = 0; k + 1 < pts.length; k++) if (!this.clear(pts[k].clone().setY(pts[k].y + up), pts[k + 1].clone().setY(pts[k + 1].y + up))) return false;
    return true;
  },

  /** room for a body to stand at a place: nothing solid where it would be, from the shins up */
  room(this: MenuScenes, p: THREE.Vector3) {
    return !physics.boxOverlaps({ x: p.x, y: p.y + 0.95, z: p.z }, 0, 0.27, 0.65, 0.27);
  },
};
