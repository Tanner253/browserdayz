// One thing lying in the world, and a box, a stash or a body things are in.
// (One part of loot.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import * as THREE from 'three';
import { finishOn, wearFinish } from '../finish';
import RAPIER from '@dimforge/rapier3d-compat';
import { physics, WORLD_GROUPS } from '../../core/physics';
import { restWhileHidden } from '../../core/gltf-utils';
import { ITEMS } from '../../sim/items';
import { Container } from '../../sim/inventory';
import type { WorldLoot } from '../../sim/economy';
import type { StoredItem } from '../../net/protocol';
import { turnedEarth } from '../loot';
import { TRIGGER_GROUPS, UP, type ItemTemplate } from './models';
import type { Batch, LootBatches } from './batches';

export class WorldItem {
  /** where it lies and which way: nothing of it hangs here unless it is a thing drawn by itself (see `redraw`) */
  obj: THREE.Object3D;
  collider: RAPIER.Collider;
  /** its own shapes, when it is drawn as a thing of its own */
  private meshes: THREE.Mesh[] = [];
  private own: ItemTemplate | null = null;
  /** which lines of which lists it is drawn from, when it is drawn with the others of its kind (see LootBatches) */
  drawn: { batch: Batch; seen: number; cast: number } | null = null;
  /** the model it is drawn with now */
  private model: ItemTemplate;
  /** near enough to be drawn at all; in the picture; in the shadow maps */
  private within = true;
  private seen = true;
  private casts = true;
  /** when a look from the eye last reached it, when it was last in view, and how many looks have been stopped since (LootManager.lookAbout) */
  sawAt = -9;
  askedAt = -9;
  looks = 0;
  /** half the size of what holds all of it, for asking whether it is in sight */
  readonly reach: number;

  constructor(public loot: WorldLoot, public tpl: ItemTemplate, private scene: THREE.Scene, normal: THREE.Vector3 | null, private batches: LootBatches) {
    this.model = tpl;
    this.reach = tpl.size.length() / 2;
    this.obj = new THREE.Group();
    this.obj.scale.copy(tpl.group.scale);
    this.obj.position.set(loot.x, loot.y, loot.z);
    const q = new THREE.Quaternion().setFromAxisAngle(UP, loot.rot);
    // on sloped ground the item lies flat on the slope
    if (normal && normal.y < 0.9995) q.premultiply(new THREE.Quaternion().setFromUnitVectors(UP, normal));
    this.obj.quaternion.copy(q);
    // (it lies where it lies: where it is, is worked out when it is put there, and not again on every frame)
    this.obj.matrixAutoUpdate = false;
    this.obj.updateMatrix();
    restWhileHidden(this.obj);
    this.redraw();
    const hx = Math.max(0.08, tpl.size.x / 2 + 0.03);
    const hy = Math.max(0.06, tpl.size.y / 2 + 0.02);
    const hz = Math.max(0.08, tpl.size.z / 2 + 0.03);
    const desc = physics.R.ColliderDesc.cuboid(hx, hy, hz)
      .setSensor(true)
      .setTranslation(loot.x, loot.y + hy, loot.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setCollisionGroups(TRIGGER_GROUPS);
    this.collider = physics.world.createCollider(desc);
    physics.tag(this.collider, { surface: 'cloth', owner: this });
  }

  // a dropped item leaves the hand, turns over in the air and comes to rest
  private toss: { from: THREE.Vector3; to: THREE.Vector3; rest: THREE.Quaternion; spin: THREE.Quaternion; t: number } | null = null;

  /** Dropped from `from` (the hands): fall to the resting place instead of appearing on it. */
  tossFrom(from: THREE.Vector3) {
    const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 2.4, Math.random() * 3, (Math.random() - 0.5) * 2.4));
    this.toss = { from: from.clone(), to: this.obj.position.clone(), rest: this.obj.quaternion.clone(), spin: spin.multiply(this.obj.quaternion), t: 0 };
    this.obj.position.copy(from);
    this.obj.quaternion.copy(this.toss.spin);
    this.obj.updateMatrix();
    this.batches.moved(this);
  }

  /** advance the fall; true once it has landed */
  private fly(dt: number) {
    const a = this.toss;
    if (!a) return;
    a.t = Math.min(1, a.t + dt / 0.42);
    const k = a.t;
    // out and down like something let go of: steady sideways, speeding up as it falls
    this.obj.position.lerpVectors(a.from, a.to, k);
    this.obj.position.y = a.from.y + (a.to.y - a.from.y) * k * k + Math.sin(k * Math.PI) * 0.08;
    this.obj.quaternion.slerpQuaternions(a.spin, a.rest, 1 - (1 - k) * (1 - k));
    if (k >= 1) {
      this.obj.position.copy(a.to);
      this.obj.quaternion.copy(a.rest);
      this.toss = null;
    }
    this.obj.updateMatrix();
    this.batches.moved(this);
  }

  get flying() {
    return !!this.toss;
  }

  update(dt: number) {
    this.fly(dt);
  }

  /** it is drawn with its whole model now, not its lighter copy (see WHOLE_WITHIN) */
  whole = false;
  /** the whole model has been sent for */
  asked = false;

  /** Drawn with another model of the same thing: its whole one in place of its lighter copy, or back. */
  useModel(tpl: ItemTemplate, whole: boolean) {
    if (this.whole === whole) return;
    this.whole = whole;
    this.model = tpl;
    this.redraw();
  }

  /**
   * Whether it is drawn: near enough to be drawn at all, in the picture (in front of the eye), and in the shadow
   * maps (a shadow is only worth it up close, and is cast from behind the eye as well as before it).
   */
  show(within: boolean, seen: boolean, casts: boolean) {
    if (within === this.within && seen === this.seen && casts === this.casts) return;
    this.within = within;
    this.seen = seen;
    this.casts = casts;
    this.redraw();
  }

  /** what it is painted with now (for whoever wants its pictures at the size they came) */
  paints(): THREE.Material[] {
    return (this.model.group.children as THREE.Mesh[]).flatMap((m) => (m.isMesh ? (Array.isArray(m.material) ? m.material : [m.material]) : []));
  }

  private redraw() {
    // (a gun with a store finish on it is drawn by itself, plated: src/game/finish.ts)
    const plate = finishOn(this.loot.item);
    if (plate) this.batches.draw(this, null, false, false);
    else if (this.batches.draw(this, this.model, this.within && this.seen, this.within && this.casts)) {
      if (this.own) {
        this.scene.remove(this.obj);
        for (const m of this.meshes) this.obj.remove(m);
        this.meshes = [];
        this.own = null;
      }
      return;
    }
    // (a model with something in it that is seen through: a thing of its own, as every thing used to be)
    if (this.own !== this.model) {
      for (const m of this.meshes) this.obj.remove(m);
      this.meshes = [];
      for (const c of this.model.group.children) {
        if (!(c as THREE.Mesh).isMesh) continue;
        const m = (c as THREE.Mesh).clone();
        m.matrixAutoUpdate = false;
        m.updateMatrix();
        this.obj.add(m);
        this.meshes.push(m);
      }
      if (plate) wearFinish(this.obj, this.loot.item.id, plate);
      if (!this.own) this.scene.add(this.obj);
      this.own = this.model;
      this.obj.updateMatrixWorld(true);
    }
    // (behind a wall it is neither, as every other thing lying about: thirty-six bags of saline in Kamenka's hospital were
    // drawn through its walls, sixty-six of the street's draws, 2026-12-28. Out of the eye's view three leaves it out itself.)
    this.obj.visible = this.within && (this.seen || this.casts);
    for (const m of this.meshes) m.castShadow = this.casts;
  }

  dispose(scene: THREE.Scene) {
    this.batches.draw(this, null, false, false);
    if (this.own) scene.remove(this.obj);
    physics.tags.delete(this.collider.handle);
    physics.world.removeCollider(this.collider, false);
  }
}

/**
 * A container standing in the world. Either a stash crate the player put down (can be
 * packed up again when empty) or a crate that is part of the map (`fixed`, searched for loot).
 */
export class Stash {
  container: Container;
  obj?: THREE.Object3D;
  collider!: RAPIER.Collider;
  fixed = false;
  /** multiplayer: contents were fetched from the server at least once */
  known = false;
  /** multiplayer: what the server last said is in it, or what this game last told it: its moves are reckoned from this (src/sim/box-ops.ts) */
  sent: StoredItem[] | null = null;
  /** a dead player's body: searched like a crate, gone once it despawns */
  corpse = false;
  /** this player's own body, as the server said on opening it: its gear theirs to take back at one press */
  own = false;
  /** prop kind of a map crate (selects its loot table) */
  kind = '';
  /** game time when a map crate was last found empty (drives restocking) */
  emptiedAt = -1;
  /** a stash somebody put down: what it is (the stash case, or a pack by its item) */
  item = 'stash_kit';
  /** it is under the ground: turned earth is all that is seen of it, and a shovel brings it up */
  buried = false;
  private scene?: THREE.Scene;
  /** how big what stands there is */
  private box?: THREE.Vector3;
  private mound?: THREE.Mesh;
  constructor(public uid: string, public x: number, public y: number, public z: number, public rot: number, w = 8, h = 6, public label = 'Stash Crate') {
    this.container = new Container(`stash:${uid}`, label, w, h, [], true);
  }

  spawn(tpl: ItemTemplate, scene: THREE.Scene) {
    this.obj = tpl.group.clone();
    // (it stands as big as it is, which is bigger than it is carried: see `place` in src/sim/items.ts)
    const def = ITEMS[this.item] ?? ITEMS.stash_kit, big = def.place ?? 1;
    this.obj.scale.setScalar(big);
    this.obj.position.set(this.x, this.y, this.z);
    this.obj.rotation.y = this.rot;
    scene.add(this.obj);
    this.scene = scene;
    this.box = tpl.size.clone().multiplyScalar(big / (def.scale ?? 1));
    this.stand();
    if (this.buried) this.setBuried(true);
  }

  /** what stands there is in the way of feet and of rounds */
  private stand() {
    const s = this.box!;
    const half = this.rot / 2;
    const desc = physics.R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2)
      .setTranslation(this.x, this.y + s.y / 2, this.z)
      .setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) })
      .setCollisionGroups(WORLD_GROUPS)
      .setSolverGroups(WORLD_GROUPS);
    this.collider = physics.world.createCollider(desc);
    physics.tag(this.collider, { surface: this.item === 'black_bag' ? 'cloth' : 'wood', owner: this });
  }

  /**
   * Under the ground, or up out of it. Buried, nothing of it is seen but a low heap of turned earth, which is
   * walked over, and looked at by whoever has a shovel.
   */
  setBuried(on: boolean) {
    this.buried = on;
    if (!this.obj || !this.scene || !this.box) return;
    this.obj.visible = !on;
    physics.tags.delete(this.collider.handle);
    physics.world.removeCollider(this.collider, false);
    if (!on) {
      this.stand();
      if (this.mound) this.scene.remove(this.mound);
      return;
    }
    const desc = physics.R.ColliderDesc.cuboid(0.6, 0.16, 0.6).setSensor(true).setTranslation(this.x, this.y + 0.1, this.z).setCollisionGroups(TRIGGER_GROUPS);
    this.collider = physics.world.createCollider(desc);
    physics.tag(this.collider, { surface: 'grass', owner: this });
    this.mound ??= turnedEarth();
    this.mound.position.set(this.x, this.y - 0.03, this.z);
    this.mound.rotation.y = this.rot;
    this.scene.add(this.mound);
  }

  /** interaction-only volume (bodies): you can look at it and search it, but walk through it */
  /** @param back how far behind the container's own position the middle of the box lies (a body falls backwards) */
  /** @param back how far behind where it stands the box sits (negative = ahead); @param left how far to its left */
  trigger(hx: number, hy: number, hz: number, back = 0, left = 0) {
    const half = this.rot / 2;
    const desc = physics.R.ColliderDesc.cuboid(hx, hy, hz)
      .setSensor(true)
      .setTranslation(this.x + Math.sin(this.rot) * back - Math.cos(this.rot) * left, this.y + hy, this.z + Math.cos(this.rot) * back + Math.sin(this.rot) * left)
      .setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) })
      .setCollisionGroups(TRIGGER_GROUPS);
    this.collider = physics.world.createCollider(desc);
    this.fixed = true;
    physics.tag(this.collider, { surface: 'flesh', owner: this });
  }

  /** take over a crate prop that already stands in the world */
  adopt(collider: RAPIER.Collider) {
    this.collider = collider;
    this.fixed = true;
    physics.tag(collider, { surface: 'wood', owner: this });
  }

  dispose(scene: THREE.Scene) {
    if (this.obj) scene.remove(this.obj);
    if (this.mound) scene.remove(this.mound);
    physics.tags.delete(this.collider.handle);
    physics.world.removeCollider(this.collider, false);
  }

  serialize() {
    return { uid: this.uid, x: this.x, y: this.y, z: this.z, rot: this.rot, container: this.container.serialize(), ...(this.item !== 'stash_kit' ? { item: this.item } : {}), ...(this.buried ? { buried: true } : {}) };
  }
}
