// Things of one kind drawn together, however many lie about.
// (One part of loot.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import * as THREE from 'three';
import { SHADOW_FRUSTA, anyCasts } from '../../world/atmosphere';
import type { ItemTemplate } from './models';
import type { WorldItem } from './lying';

/** one piece of a kind of thing: every one of that kind in sight in one draw, and every one near enough to cast a shadow in another, drawn only into the shadow maps */
type BatchPart = { local: THREE.Matrix4; seen: THREE.InstancedMesh; cast: THREE.InstancedMesh };

export type Batch = { parts: BatchPart[]; seen: WorldItem[]; cast: WorldItem[]; room: number };

const _bm = new THREE.Matrix4();

/**
 * Things lying about, drawn a kind at a time (2026-10-12). Each thing was a thing of its own to draw, and one more
 * in each of the sun's shadow maps: in the hospital's corridor, forty-nine rolls of tape, thirty-three syringes
 * and two dozen boxes were a quarter of everything the graphics card was told to do in a frame. Every one of a
 * kind is now one line in a list, and the list is drawn in one go: the same shapes with the same paint in the same
 * places. A model with anything in it that is seen through (which has to be drawn in order of distance, a thing at
 * a time) is left a thing of its own, as before.
 */
export class LootBatches {
  private batches = new Map<ItemTemplate, Batch | null>();

  constructor(private scene: THREE.Scene) {}

  private of(tpl: ItemTemplate): Batch | null {
    let b = this.batches.get(tpl);
    if (b !== undefined) return b;
    const meshes = tpl.group.children as THREE.Mesh[];
    const plain = meshes.length > 0 && meshes.every((m) => m.isMesh && !m.children.length && !Array.isArray(m.material) && !(m.material as THREE.Material).transparent);
    b = plain
      ? {
          parts: meshes.map((m) => {
            m.updateMatrix();
            return { local: m.matrix.clone(), seen: this.list(m, 16, false), cast: this.list(m, 16, true) };
          }),
          seen: [],
          cast: [],
          room: 16,
        }
      : null;
    this.batches.set(tpl, b);
    return b;
  }

  private list(like: THREE.Mesh, room: number, cast: boolean) {
    const im = new THREE.InstancedMesh(like.geometry, like.material as THREE.Material, room);
    im.count = 0;
    im.visible = false;
    im.matrixAutoUpdate = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.castShadow = cast;
    im.receiveShadow = true;
    if (cast) {
      // (in the shadow maps and not in the view: three asks this of every pass it draws)
      im.frustumCulled = true;
      im.intersectsFrustum = (f) => SHADOW_FRUSTA.has(f) && anyCasts(f, im.instanceMatrix.array, im.count, 0.7);
    } else im.frustumCulled = false;
    im.name = `loot${cast ? ' shadows' : ''}`;
    this.scene.add(im);
    return im;
  }

  private grow(b: Batch) {
    b.room *= 2;
    for (const p of b.parts) {
      for (const key of ['seen', 'cast'] as const) {
        const old = p[key], im = this.list(old, b.room, key === 'cast');
        (im.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
        im.count = old.count;
        im.visible = old.visible;
        im.instanceMatrix.needsUpdate = true;
        this.scene.remove(old);
        old.dispose();
        p[key] = im;
      }
    }
  }

  private write(b: Batch, key: 'seen' | 'cast', at: number, item: WorldItem) {
    for (const p of b.parts) {
      const im = p[key];
      _bm.multiplyMatrices(item.obj.matrix, p.local).toArray(im.instanceMatrix.array as Float32Array, at * 16);
      im.instanceMatrix.needsUpdate = true;
    }
  }

  private put(b: Batch, key: 'seen' | 'cast', item: WorldItem) {
    const arr = b[key];
    if (arr.length >= b.room) this.grow(b);
    item.drawn![key] = arr.length;
    arr.push(item);
    this.write(b, key, arr.length - 1, item);
    for (const p of b.parts) {
      p[key].count = arr.length;
      p[key].visible = true;
    }
  }

  private take(b: Batch, key: 'seen' | 'cast', item: WorldItem) {
    const arr = b[key], at = item.drawn![key], last = arr.length - 1;
    if (at < 0) return;
    if (at !== last) {
      // (the last of the list takes its line)
      const moved = arr[last];
      arr[at] = moved;
      moved.drawn![key] = at;
      for (const p of b.parts) {
        (p[key].instanceMatrix.array as Float32Array).copyWithin(at * 16, last * 16, last * 16 + 16);
        p[key].instanceMatrix.needsUpdate = true;
      }
    }
    arr.pop();
    item.drawn![key] = -1;
    for (const p of b.parts) {
      p[key].count = arr.length;
      p[key].visible = arr.length > 0;
    }
  }

  /**
   * How one of them is drawn from now on: with which model, whether in the picture, whether in the shadow maps.
   * @returns false if that model is not one that is drawn so (the thing is then to draw itself)
   */
  draw(item: WorldItem, tpl: ItemTemplate | null, seen: boolean, cast: boolean): boolean {
    const b = tpl ? this.of(tpl) : null;
    const was = item.drawn;
    if (was && (was.batch !== b || (!seen && !cast))) {
      this.take(was.batch, 'seen', item);
      this.take(was.batch, 'cast', item);
      item.drawn = null;
    }
    if (!b) return !tpl;
    if (!seen && !cast) return true;
    const d = (item.drawn ??= { batch: b, seen: -1, cast: -1 });
    if (seen && d.seen < 0) this.put(b, 'seen', item);
    else if (!seen && d.seen >= 0) this.take(b, 'seen', item);
    if (cast && d.cast < 0) this.put(b, 'cast', item);
    else if (!cast && d.cast >= 0) this.take(b, 'cast', item);
    return true;
  }

  /**
   * The lists a model is drawn from, made now (empty) for whoever gets its shaders ready before it is first drawn:
   * a thing drawn as a line of a list is drawn by another shader than the same thing drawn by itself, and made in
   * the frame it was first needed that shader was a fifth of a second of nothing drawn, for each kind of thing.
   */
  lists(tpl: ItemTemplate): THREE.Object3D[] {
    return this.of(tpl)?.parts.flatMap((p) => [p.seen, p.cast]) ?? [];
  }

  /** it has moved (it is falling from a hand) */
  moved(item: WorldItem) {
    const d = item.drawn;
    if (!d) return;
    if (d.seen >= 0) this.write(d.batch, 'seen', d.seen, item);
    if (d.cast >= 0) this.write(d.batch, 'cast', d.cast, item);
  }
}
