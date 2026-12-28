// World items: the Central Economy decides *what* exists where; this module gives
// each entry a mesh + an interaction trigger, rests it properly on whatever it lies on
// (shelf, table, floor, sloped ground) and manages stash crates and searchable crates.

import * as THREE from 'three';
import { finishOn, wearFinish } from './finish';
import type RAPIER from '@dimforge/rapier3d-compat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { assets } from '../core/assets';
import { physics, G_TRIGGER, groups, WORLD_GROUPS, SOLID_GROUPS } from '../core/physics';
import { extractPartsSlowly, groundPartsSlowly, restWhileHidden, saidOf, sayAlike, type MeshPart } from '../core/gltf-utils';
import { breathe, Line } from '../core/breathe';
import { ITEMS, type ItemInstance, fittedOf, pieceShown } from '../sim/items';
import { liftPack } from './rig';
import { proceduralParts } from './procedural';
import { Container } from '../sim/inventory';
import type { WorldLoot } from '../sim/economy';
import { SHADOW_FRUSTA, anyCasts, type Atmosphere } from '../world/atmosphere';
import type { LootPoint } from '../world/buildings';
import type { StoredItem } from '../net/protocol';

export interface ItemTemplate {
  group: THREE.Group;
  size: THREE.Vector3;
  /** this is the lighter copy of it, drawn from a few metres off: the whole model is got with this, when the eye comes near */
  whole?: () => Promise<ItemTemplate>;
  /** when one of it was last near enough to be drawn, seconds of this game (see LootManager.update) */
  seen?: number;
  /** its pictures have been taken off the graphics card since: they go back on the next time one of it is drawn */
  cold?: boolean;
}

/** seconds a sort of thing has to have been out of sight before its pictures are taken off the card */
const COLD_AFTER = 15;
/**
 * How near the eye comes before a thing on the ground is drawn with its whole model in place of its lighter copy,
 * and how far it goes before the lighter copy comes back (metres). The copy is the same shape and the same paint
 * with a tenth or a fiftieth of the triangles (scripts/lods.mjs): at nine metres a box of rounds is twenty-five pixels
 * across. (2026-10-12: nineteen such boxes in sight were 1.7 million triangles a frame, and the first sight of
 * each sort of thing stopped the game while a hundred thousand triangles were laid out.)
 */
const WHOLE_WITHIN = 8, WHOLE_UNTIL = 10;

const TRIGGER_GROUPS = groups(G_TRIGGER, 0xffff);
const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _ball = new THREE.Sphere();
const DOWN = { x: 0, y: -1, z: 0 };
const UP = new THREE.Vector3(0, 1, 0);

const repainted = new Map<string, THREE.Texture>();
/**
 * A model's colour picture with what is white on it painted another colour, and everything else as it was:
 * one model, two things told apart by the part of it that is plain (the injector's barrel is white, its caps
 * green, its tip red). A dye over the whole of it (`tint`) turns the caps and the tip too. Light and shade
 * are kept: each white point is given the colour at its own brightness, so the dirt on it is still there.
 */
function whiteTo(src: THREE.Texture, colour: number): THREE.Texture {
  const key = `${src.uuid}:${colour}`;
  const had = repainted.get(key);
  if (had) return had;
  const img = src.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  const c = document.createElement('canvas');
  const g = img && img.width ? c.getContext('2d', { willReadFrequently: true }) : null;
  if (!img || !g) return src;
  c.width = img.width;
  c.height = img.height;
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height), d = px.data;
  const to = new THREE.Color(colour).convertLinearToSRGB();
  const step = (x: number, a: number, b: number) => THREE.MathUtils.smoothstep(x, a, b);
  for (let i = 0; i < d.length; i += 4) {
    const hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]);
    // white: bright, and with next to no colour of its own
    const w = step(hi, 118, 172) * (1 - step(hi ? (hi - lo) / hi : 0, 0.14, 0.3));
    if (w <= 0) continue;
    const k = (hi / 232) * 255;
    d[i] += (Math.min(255, to.r * k) - d[i]) * w;
    d[i + 1] += (Math.min(255, to.g * k) - d[i + 1]) * w;
    d[i + 2] += (Math.min(255, to.b * k) - d[i + 2]) * w;
  }
  g.putImageData(px, 0, 0);
  const out = src.clone();
  // (its own picture: a clone shares the first one's)
  out.source = new THREE.Source(c);
  out.needsUpdate = true;
  repainted.set(key, out);
  return out;
}

/** stable 0..1 pseudo-random numbers from an item uid, so placement survives reloads */
function hash01(s: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** every piece of a thing that is there to be seen, each with its place in the thing written into its points */
function seenParts(root: THREE.Object3D): MeshPart[] {
  root.updateMatrixWorld(true);
  const out: MeshPart[] = [];
  // (Each paint is copied, once: the thing these pieces come from is the gun that is seen in the hands, and what is
  // done to a paint for the ground, its shadows and its place in the world's light, is not to be done to the hands'.)
  const mine = new Map<THREE.Material, THREE.Material>();
  const paint = (m: THREE.Material) => mine.get(m) ?? (mine.set(m, m.clone()), mine.get(m)!);
  const walk = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && !Array.isArray(m.material)) out.push({ name: m.name, geometry: m.geometry.clone().applyMatrix4(m.matrixWorld), material: paint(m.material) });
    for (const c of o.children) walk(c);
  };
  walk(root);
  return out;
}

/** how long a thing is that is seen, along whichever way it is longest: measured where it stands, nothing copied */
function lengthSeen(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3(), one = new THREE.Box3();
  const walk = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.computeBoundingBox();
      box.union(one.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld));
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  const s = box.getSize(new THREE.Vector3());
  return Math.max(s.x, s.y, s.z);
}

export class ItemModels {
  private cache = new Map<string, Promise<ItemTemplate>>();
  /**
   * A gun as it is seen in somebody's hands, with everything that is fitted to it on it: the sight, the
   * suppressor, the light, the grip, the magazine that is in it (the game's own: `Weapons.lyingModel`). A gun with
   * anything fitted lies on the ground as that, and not as the bare gun its item's model is: a magazine, a drum or
   * a sight out of another model is no piece of the gun's own, so the ground knew nothing of it, and a rifle put
   * down with all its parts on lay there stripped (2026-10-13: "Gun models laying on the ground dont properly
   * render what attachments or magazines they have in them if any"). Null where it has no such copy of the gun.
   */
  dressed: ((id: string, mods: string[]) => Promise<THREE.Object3D | null>) | null = null;
  /** footprint of every item once preloaded (metres, scaled) */
  sizes = new Map<string, THREE.Vector3>();
  constructor(private atmo: Atmosphere) {}

  /** @param far its lighter copy, where it has one (see getFar): the model itself otherwise */
  get(id: string, mods: string[] = [], far = false): Promise<ItemTemplate> {
    const def = ITEMS[id];
    far &&= !def.model.startsWith('@') && !!assets.manifest.models[def.model]?.lods?.[0]?.far;
    const key = (mods.length ? `${id}+${[...mods].sort().join('+')}` : id) + (far ? '~far' : '');
    let p = this.cache.get(key);
    if (!p) {
      // (made, and then got ready to be drawn before anybody is handed it: see `onMade`)
      p = this.build(id, mods, far).then(async (tpl) => {
        if (far) tpl.whole = () => this.get(id, mods);
        await this.onMade(tpl).catch(() => {});
        return tpl;
      });
      this.cache.set(key, p);
      void p.then((tpl) => this.done.push(tpl), () => {});
    } else if (this.cold) {
      // (its pictures taken off the card since, a long way off (see CardKeep): put back before anybody is handed it)
      const cold = this.cold;
      p = p.then((tpl) => (cold(tpl) ? this.onMade(tpl).catch(() => {}).then(() => tpl) : tpl));
    }
    return p;
  }

  /** whether a model's pictures have been taken off the card since it was made (set by the game) */
  cold: ((tpl: ItemTemplate) => boolean) | null = null;

  /**
   * A model has just been made, and is not yet anybody's: what has to be done before it is first drawn is done
   * here (the game has its shaders made, off the frame). Every item's model used to be fetched and warmed before
   * the game could be played; now each is fetched when a thing of its kind is first near, and this is what keeps
   * the first sight of it from costing a frame.
   */
  onMade: (tpl: ItemTemplate) => Promise<void> = async () => {};

  /** every model made so far */
  made(): ItemTemplate[] {
    return this.done;
  }
  private done: ItemTemplate[] = [];

  /** the model for a specific item: a gun lies there with whatever is fitted to it, and the magazine that is in it */
  getFor(item: ItemInstance): Promise<ItemTemplate> {
    return this.get(item.id, ITEMS[item.id]?.weapon ? fittedOf(item) : []);
  }

  /** The model a thing is laid on the ground with: its lighter copy where there is one (its `whole` gets the model itself). */
  getFar(item: ItemInstance): Promise<ItemTemplate> {
    return this.get(item.id, ITEMS[item.id]?.weapon ? fittedOf(item) : [], true);
  }

  /** one model is shaped at a time, the whole model of a thing (which is asked for when the thing is near) before the lighter copies of others: see `shape` */
  private shaping = new Line();

  private async build(id: string, mods: string[], far = false): Promise<ItemTemplate> {
    const def = ITEMS[id];
    const scene = def.model.startsWith('@') ? null : await assets.model(def.model, far ? 1 : 0);
    // (A gun with something fitted: as it is in the hands, where there is such a copy of it. It is brought to the
    // length the bare gun lies at, so that a rifle is the one size on the ground with its parts on and off.)
    let worn: { parts: MeshPart[]; scale: number } | null = null;
    if (def.weapon && mods.length && !far && this.dressed) {
      const dressed = await this.dressed(id, mods), bare = dressed && (await this.dressed(id, []));
      if (dressed && bare) {
        const lying = (await this.get(id)).size, long = lengthSeen(bare);
        if (long > 1e-4) worn = { parts: seenParts(dressed), scale: Math.max(lying.x, lying.y, lying.z) / long };
      }
    }
    return this.shaping.take(!far, () => this.shape(id, mods, far, scene, worn));
  }

  /**
   * The model as it came, made into the thing that lies on the ground: its points unpacked, turned, set down,
   * its pieces joined. A little of it in each frame (see ../core/breathe.ts): done in one go it was fifty
   * milliseconds for a rifle, with nothing drawn the while, the first time one came near.
   */
  private async shape(id: string, mods: string[], far: boolean, scene: THREE.Group | null, worn: { parts: MeshPart[]; scale: number } | null = null): Promise<ItemTemplate> {
    const def = ITEMS[id];
    let parts: MeshPart[];
    if (worn) parts = worn.parts;
    else if (!scene) parts = proceduralParts(def.model);
    else {
      const re = def.nodeRe ? new RegExp(def.nodeRe) : null;
      parts = await (re ? extractPartsSlowly(scene, (n) => re.test(n)) : def.node ? extractPartsSlowly(scene, (n) => n === def.node) : extractPartsSlowly(scene));
      // a gun lies there as it is: bare, or with whatever is fitted to it
      if (def.weapon) parts = parts.filter((p) => pieceShown(id, p.name.replace(/_\d+$/, ''), mods));
      // (what came out of a weapon pack is painted near black: lifted once, for the ground and the icon alike)
      if (assets.manifest.models[def.model]?.holds) {
        for (const p of parts) {
          if (!p.material.userData.lifted) liftPack(p.material).userData.lifted = true;
        }
      }
    }
    // (dyed: its own copy of each material, so that the other things made of the same model keep their colours)
    if (def.tint !== undefined) {
      const dye = new THREE.Color(def.tint);
      parts = parts.map((p) => {
        const m = (p.material as THREE.MeshStandardMaterial).clone();
        m.color.multiply(dye);
        return { ...p, material: m };
      });
    }
    if (def.paint !== undefined) {
      await breathe();
      parts = parts.map((p) => {
        const m = (p.material as THREE.MeshStandardMaterial).clone();
        // (its own picture, made here: not changed for the model's as it came when the thing is close)
        delete m.userData.hi;
        if (m.map) m.map = whiteTo(m.map, def.paint!);
        return { ...p, material: m };
      });
    }
    // guns rest on their side when dropped, not balanced on the magazine
    if (def.category === 'weapon') {
      let lay = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
      if (worn) {
        // (the copy out of the hands is not turned the way the item's model is: it is laid on whichever of its
        // sides is its thinnest, which is a gun's side whichever way it points)
        const box = new THREE.Box3();
        for (const p of parts) {
          p.geometry.computeBoundingBox();
          box.union(p.geometry.boundingBox!);
        }
        const sz = box.getSize(new THREE.Vector3());
        lay = sz.y <= sz.x && sz.y <= sz.z ? new THREE.Matrix4() : sz.x <= sz.z ? new THREE.Matrix4().makeRotationZ(Math.PI / 2) : lay;
      }
      for (const p of parts) {
        await breathe();
        p.geometry = p.geometry.clone().applyMatrix4(lay);
      }
    }
    let box = await groundPartsSlowly(parts);
    // Things the model stands on end or on a thin edge lie down in the world: bats,
    // crowbars, machetes, knives, stick grenades, magazines, a vest, upright cartridges.
    // Cans, bottles, boxes and boots stay standing.
    {
      const sz = box.getSize(new THREE.Vector3());
      const k = worn?.scale ?? def.scale ?? 1;
      const minH = Math.min(sz.x, sz.z);
      const stick = sz.y > Math.max(sz.x, sz.z) * 2 && (sz.y * k > 0.34 || !!def.pile);
      const onEdge = sz.y > minH * 1.5 && (minH * k < 0.05 || (sz.y / minH > 4 && sz.y * k > 0.34));
      // (and a tool with a broad head, which is no stick across its head: a claw hammer, a pickaxe, stood on its butt
      // as it came. 2026-10-25: the hammer and the pickaxe stood up on end where they were dropped.)
      const tool = def.category === 'melee' && sz.y > Math.max(sz.x, sz.z) * 1.6 && sz.y * k > 0.3;
      // (and a blade lying along the ground as it came but up on its edge: the panel saw, 2026-10-25)
      const blade = def.category === 'melee' && Math.max(sz.x, sz.z) > sz.y && minH < sz.y * 0.4;
      if (def.category !== 'weapon' && (stick || onEdge || tool || blade)) {
        // tip it over its thinnest side so it rests on its biggest face
        const lay = sz.x <= sz.z ? new THREE.Matrix4().makeRotationZ(Math.PI / 2) : new THREE.Matrix4().makeRotationX(-Math.PI / 2);
        for (const p of parts) {
          await breathe();
          p.geometry = p.geometry.clone().applyMatrix4(lay);
        }
        box = await groundPartsSlowly(parts);
      }
    }
    if (def.pile) {
      // loose rounds: a small scatter of cartridges lying side by side
      const sz = box.getSize(new THREE.Vector3());
      const alongX = sz.x >= sz.z;
      const d = Math.min(sz.x, sz.z) * 1.25;
      for (const p of parts) {
        const copies: THREE.BufferGeometry[] = [];
        for (let i = 0; i < def.pile; i++) {
          const g = p.geometry.clone();
          // (a clip's rounds stand side by side in a row, as they are held in it)
          const yaw = def.mag ? 0 : (hash01(id, i) - 0.5) * 0.9;
          const off = (i - (def.pile - 1) / 2) * d * (def.mag ? 0.85 : 1);
          const slide = def.mag ? 0 : (hash01(id, i + 31) - 0.5) * Math.max(sz.x, sz.z) * 0.35;
          g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(alongX ? slide : off, 0, alongX ? off : slide));
          copies.push(g);
        }
        p.geometry = mergeGeometries(copies, false)!;
        await breathe();
      }
      box = await groundPartsSlowly(parts);
    }
    // A pair, one gun for each hand: two of it, the one lying on the other a little turned and along, as a pair of
    // gloves lies (the owner: "akimbo weapons and icons and 3d models in game should have the akimbos stacked like
    // the gloves are"). On the ground and in its picture alike, which are drawn from this.
    if (ITEMS[id]?.weapon?.akimbo) {
      const sz = box.getSize(new THREE.Vector3());
      const on = new THREE.Matrix4().makeRotationY(0.22).setPosition(sz.x * 0.07, sz.y * 0.9, sz.z * 0.2);
      for (const p of parts) p.geometry = mergeGeometries([p.geometry, p.geometry.clone().applyMatrix4(on)], false)!;
      await breathe();
      box = await groundPartsSlowly(parts);
    }
    // The pieces of it that are painted with the one paint are made one piece: a box of rounds came as fifty-three
    // (every round of it its own), a rifle as twenty-nine, and each piece is a thing for the card to be told of
    // on every frame it is in sight, and again for every shadow it casts. (Pieces that cannot be made one, having
    // different things said of their points, are left as they were.)
    {
      const by = new Map<THREE.Material, MeshPart[]>();
      for (const p of parts) by.set(p.material, [...(by.get(p.material) ?? []), p]);
      const made: MeshPart[] = [];
      for (const [material, list] of by) {
        // (they can be made one if the same things are said of every point of each, and each says its triangles the same way)
        const shapes = sayAlike(list.map((p) => p.geometry)), said = saidOf(shapes[0]);
        await breathe();
        const one = list.length > 1 && shapes.every((g) => saidOf(g) === said) ? mergeGeometries(shapes, false) : null;
        if (one) made.push({ ...list[0], geometry: one, material });
        else made.push(...list);
      }
      parts = made;
    }
    const group = new THREE.Group();
    for (const p of parts) {
      const mesh = new THREE.Mesh(p.geometry, p.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // (its part's name kept: a torch's head is where its flame burns, src/game/weapons.ts heldTip)
      if (p.name === 'head') mesh.name = p.name;
      this.atmo.register(p.material);
      group.add(mesh);
    }
    const s = worn?.scale ?? def.scale ?? 1;
    group.scale.setScalar(s);
    const size = box.getSize(new THREE.Vector3()).multiplyScalar(s);
    if (!mods.length && !far) this.sizes.set(id, size);
    return { group, size };
  }
}

/** one piece of a kind of thing: every one of that kind in sight in one draw, and every one near enough to cast a shadow in another, drawn only into the shadow maps */
type BatchPart = { local: THREE.Matrix4; seen: THREE.InstancedMesh; cast: THREE.InstancedMesh };
type Batch = { parts: BatchPart[]; seen: WorldItem[]; cast: WorldItem[]; room: number };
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
    this.obj.visible = this.within;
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

/** how near the eye a thing lying in the world is made, metres: well beyond the 55 at which it is first drawn, so that it is there by then */
const MAKE_WITHIN = 90;
/** and down the bunker, where three floors of it lie one over the other: this near, and on a floor in sight (the owner, 2026-11-01: "spawning for the entire bunker instead of proximity based") */
const UNDER_WITHIN = 34;
/**
 * How many things lying in the world are made in a frame, the nearest first (2026-10-19). Everything within
 * MAKE_WITHIN was made in the one look, a town's worth in a frame as somebody ran into it (the owner: "instead of
 * loading textures all at once at certain ranges can we not periodically load in loot?").
 */
const MAKE_PER_FRAME = 3;

/**
 * Where something has been buried: a low heap of the ground's own mud, a little uneven, as a spade leaves it.
 * (One of the ground's own pictures, so that it is earth of the place and not a thing set down on it.)
 */
let earth: THREE.MeshStandardMaterial | null = null;
function turnedEarth(): THREE.Mesh {
  if (!earth) {
    const t = assets.pbr('brown_mud_leaves_01');
    earth = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughness: 1, metalness: 0, color: 0x74685a });
  }
  const g = new THREE.SphereGeometry(0.72, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // (low, longer than it is wide, and lumpy: clods, not a dome)
    const lump = 1 + 0.16 * Math.sin(x * 9.1 + z * 4.3) * Math.cos(z * 7.7 - x * 2.9);
    p.setXYZ(i, x * 1.12 * lump, y * 0.2 * lump, z * 0.82 * lump);
    uv.setXY(i, x * 0.9 + 0.5, z * 0.9 + 0.5);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, earth);
  m.receiveShadow = true;
  return m;
}

export class LootManager {
  items = new Map<string, WorldItem>();
  stashes: Stash[] = [];
  /** searchable crates that are part of the map */
  crates: Stash[] = [];
  models: ItemModels;
  /** called once an item has been laid down at its final resting place */
  onPlaced: (l: WorldLoot) => void = () => {};
  private pending = new Set<string>();

  private batches: LootBatches;

  constructor(private scene: THREE.Scene, atmo: Atmosphere, private points: LootPoint[]) {
    this.models = new ItemModels(atmo);
    this.batches = new LootBatches(scene);
    // (a thing repainted from its model's picture reads that picture when it is first made, whenever that is)
    for (const d of Object.values(ITEMS)) if (d.paint !== undefined && !d.model.startsWith('@')) assets.keepPictures(d.model);
  }

  /**
   * Things that lie too far off to be seen, waiting to be made. A thing is drawn within 55 m of the eye. Its
   * model is sent for, and it is laid on its place, when the eye first comes within MAKE_WITHIN of it: the models
   * of everything lying anywhere on the map (twenty-four megabytes of them) used to be fetched before the game
   * could be played, most of them for things at the far end of it.
   */
  private waiting = new Map<string, WorldLoot>();
  /** near enough, and to be made: a few a frame, the nearest first (see MAKE_PER_FRAME) */
  private due = new Map<string, WorldLoot>();
  private eye: THREE.Vector3 | null = null;
  private looked = 0;

  /** what a model is drawn with in the world, besides itself: the lists every one of its kind is a line of (see LootBatches) */
  drawnWith(tpl: ItemTemplate): THREE.Object3D[] {
    return this.batches.lists(tpl);
  }

  /** every thing lying in the world, made or not (what looks for one of a kind anywhere on the map asks this) */
  lying(): WorldLoot[] {
    return [...[...this.items.values()].map((w) => w.loot), ...this.waiting.values(), ...this.due.values()];
  }

  /** where each item about to appear was let go of (uid -> hand position): it falls from there */
  hands = new Map<string, THREE.Vector3>();
  private falling = new Set<WorldItem>();

  /** extra height of the visible surface over the ground that is collided with (the road's asphalt) */
  lift: (x: number, z: number) => number = () => 0;

  spawn(l: WorldLoot) {
    // (what a hand has just let go of is made at once; anything near joins those to be made; the rest waits for the eye)
    const e = this.eye;
    if (this.hands.has(l.uid)) this.make(l);
    else if (e && (l.x - e.x) ** 2 + (l.z - e.z) ** 2 < MAKE_WITHIN * MAKE_WITHIN) this.due.set(l.uid, l);
    else this.waiting.set(l.uid, l);
  }

  private make(l: WorldLoot) {
    this.pending.add(l.uid);
    // (what a hand has just let go of is at arm's length: its whole model at once)
    void (this.hands.has(l.uid) ? this.models.getFor(l.item) : this.models.getFar(l.item)).then((tpl) => {
      if (!this.pending.has(l.uid)) return; // despawned before the model loaded
      this.pending.delete(l.uid);
      const normal = this.place(l, tpl);
      const w = new WorldItem(l, tpl, this.scene, normal, this.batches);
      this.items.set(l.uid, w);
      const hand = this.hands.get(l.uid);
      if (hand) {
        this.hands.delete(l.uid);
        w.tossFrom(hand);
        this.falling.add(w);
      }
      this.onPlaced(l);
    });
  }

  // ------------------------------------------------------------ placement

  /**
   * Moves a loot entry to a spot where it rests on its surface without clipping into
   * walls, furniture or other props, and returns the ground normal if it lies on a slope.
   */
  private place(l: WorldLoot, tpl: ItemTemplate): THREE.Vector3 | null {
    const hx = tpl.size.x / 2, hy = tpl.size.y / 2, hz = tpl.size.z / 2;
    const pt = l.point >= 0 ? this.points[l.point] : undefined;
    if (pt?.surf) {
      this.placeOnSurface(l, pt, hx, hz);
      return null;
    }
    return this.settleOnGround(l, hx, hy, hz, pt ? 1.2 : 0.9);
  }

  /** Furniture tops and shelves: keep the whole footprint on the board, square to it unless there is room to turn. */
  private placeOnSurface(l: WorldLoot, pt: LootPoint, hx: number, hz: number) {
    const s = pt.surf!;
    const over = 0.03;
    const r0 = hash01(l.uid, 1), r1 = hash01(l.uid, 2), r2 = hash01(l.uid, 3);
    const fitA = hx <= s.hx + over && hz <= s.hz + over;
    const fitB = hz <= s.hx + over && hx <= s.hz + over;
    let rot = s.rot;
    let ax = hx, az = hz; // footprint half extents along the surface's own axes
    // (what fits neither way lies along the board, long side to long side, and overhangs its two ends alike)
    if ((!fitA && fitB) || (fitA && fitB && r0 < 0.35) || (!fitA && !fitB && hx > hz !== s.hx >= s.hz)) {
      rot = s.rot + Math.PI / 2;
      ax = hz;
      az = hx;
    }
    const diag = Math.hypot(hx, hz);
    if (diag <= Math.min(s.hx, s.hz)) {
      // small enough to lie at any angle
      rot = r0 * Math.PI * 2;
      ax = az = diag;
    } else {
      // (A little askew, where there is room for it askew: the room is reckoned of the thing AS TURNED. It was
      // reckoned of it square, and a rifle turned on a narrow shelf had its two ends off the edge: "they hang off
      // the sides in an ugly way", 2026-10-13.)
      const slack = Math.min(s.hx - ax, s.hz - az);
      const turn = slack > 0.02 ? (r1 - 0.5) * Math.min(0.5, slack * 4) : 0;
      const ct = Math.abs(Math.cos(turn)), st = Math.abs(Math.sin(turn));
      const tx = ax * ct + az * st, tz = ax * st + az * ct;
      if (turn && tx <= s.hx && tz <= s.hz) {
        rot += turn;
        ax = tx;
        az = tz;
      }
    }
    const lx = Math.max(0, s.hx - ax), lz = Math.max(0, s.hz - az);
    const ox = (r1 * 2 - 1) * lx * 0.8, oz = (r2 * 2 - 1) * lz * 0.8;
    const c = Math.cos(s.rot), sn = Math.sin(s.rot);
    l.x = s.x + ox * c + oz * sn;
    l.z = s.z - ox * sn + oz * c;
    l.y = pt.y;
    l.rot = rot;
  }

  /**
   * Floor loot and dropped items: find the surface under the spot, then the nearest
   * position + heading where the item's box is clear of every solid collider and all
   * four corners are supported. Falls back to the plain drop position.
   */
  private settleOnGround(l: WorldLoot, hx: number, hy: number, hz: number, maxR: number): THREE.Vector3 | null {
    const probe = (x: number, z: number) => {
      const hit = physics.raycast({ x, y: l.y + 0.45, z }, DOWN, 2.5, SOLID_GROUPS);
      // a ray that starts inside a solid (table, crate) reports a hit at distance zero
      return hit && hit.toi > 1e-3 ? hit : null;
    };
    const base = l.rot;
    const a0 = hash01(l.uid, 4) * Math.PI * 2;
    const rings = [0, 0.15, 0.3, 0.5, 0.75, 1.0, 1.25].filter((r) => r <= maxR);
    for (const ring of rings) {
      const steps = ring === 0 ? 1 : 8;
      for (let k = 0; k < steps; k++) {
        const a = a0 + (k / steps) * Math.PI * 2;
        const x = l.x + Math.cos(a) * ring, z = l.z + Math.sin(a) * ring;
        const hit = probe(x, z);
        if (!hit) continue;
        const y = hit.point.y;
        // stay on the same level: never hop onto furniture or off a ledge
        if (ring > 0 && Math.abs(y - l.y) > 0.25) continue;
        const n = new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
        if (n.y < 0.75) continue;
        const slope = (Math.abs(n.x) + Math.abs(n.z)) / n.y;
        const lift = 0.04 + slope * Math.max(hx, hz);
        for (let j = 0; j < 6; j++) {
          const rot = base + (j * Math.PI) / 6;
          if (physics.boxOverlaps({ x, y: y + hy + lift, z }, rot, hx + 0.015, Math.max(0.01, hy), hz + 0.015)) continue;
          const c = Math.cos(rot), s = Math.sin(rot);
          let supported = true;
          for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const dx = sx * hx * 0.85 * c + sz * hz * 0.85 * s;
            const dz = -sx * hx * 0.85 * s + sz * hz * 0.85 * c;
            const h = probe(x + dx, z + dz);
            const expect = y - (n.x * dx + n.z * dz) / n.y;
            if (!h || Math.abs(h.point.y - expect) > 0.06) {
              supported = false;
              break;
            }
          }
          if (!supported) continue;
          l.x = x;
          l.y = y + 0.004 + this.lift(x, z);
          l.z = z;
          l.rot = rot;
          return n;
        }
      }
    }
    // nothing better found: at least rest on the surface directly below
    const hit = probe(l.x, l.z);
    if (hit) {
      l.y = hit.point.y + 0.004;
      return new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
    }
    return null;
  }

  despawn(l: WorldLoot) {
    this.waiting.delete(l.uid);
    this.due.delete(l.uid);
    this.pending.delete(l.uid);
    const w = this.items.get(l.uid);
    if (w) {
      w.dispose(this.scene);
      this.items.delete(l.uid);
    }
  }

  async addStash(s: Stash) {
    const tpl = await this.models.get(ITEMS[s.item] ? s.item : 'stash_kit');
    s.spawn(tpl, this.scene);
    this.stashes.push(s);
  }

  /**
   * A supply drop: the crate a stash kit puts down, but nobody's own. It is not kept with the
   * player's stashes (those are saved, and can be packed up and carried off).
   */
  async addDrop(s: Stash) {
    const tpl = await this.models.get('stash_kit');
    s.spawn(tpl, this.scene);
    s.fixed = true;
  }

  removeStash(s: Stash) {
    s.dispose(this.scene);
    this.stashes = this.stashes.filter((x) => x !== s);
  }

  near(p: THREE.Vector3, r: number): WorldItem[] {
    const out: WorldItem[] = [];
    for (const w of this.items.values()) {
      const dx = w.loot.x - p.x, dy = w.loot.y - p.y, dz = w.loot.z - p.z;
      if (dx * dx + dz * dz < r * r && dy > -1 && dy < 2.2) out.push(w);
    }
    return out;
  }

  /** beyond this distance small items stop casting shadows (a graphics option shortens it) */
  shadowDist = 26;

  /**
   * Distance culling. Every item is its own draw call, and one more in each shadow
   * cascade: a tin of beans is a few pixels at 55 m and its shadow is less than one at 26.
   */
  /** is a height on a floor of the bunker out of the eye's sight? (null: the eye is not down there) */
  offFloor: ((y: number) => boolean) | null = null;

  update(cam: THREE.Vector3, dt = 0, view?: THREE.Camera) {
    // (what the eye can see of them: a thing behind it is not told to the card. Asked of a view a metre and a half
    // wider than the thing: the eye turns between this and the picture being drawn.)
    if (view) {
      view.updateMatrixWorld();
      _frustum.setFromProjectionMatrix(_pv.multiplyMatrices((view as THREE.PerspectiveCamera).projectionMatrix, _inv.copy(view.matrixWorld).invert()));
    }
    for (const w of this.falling) {
      w.update(dt);
      if (!w.flying) this.falling.delete(w);
    }
    this.clock += dt;
    // what the eye has come near enough to is made (looked for four times a second: there are a thousand and more)
    const first = !this.eye;
    (this.eye ??= new THREE.Vector3()).copy(cam);
    if (first || this.clock - this.looked > 0.25) {
      this.looked = this.clock;
      const off = this.offFloor, reach = off ? UNDER_WITHIN : MAKE_WITHIN;
      for (const l of this.waiting.values()) {
        if ((l.x - cam.x) ** 2 + (l.z - cam.z) ** 2 >= reach * reach || off?.(l.y)) continue;
        this.waiting.delete(l.uid);
        this.due.set(l.uid, l);
      }
    }
    // (a few a frame, the nearest first)
    for (let n = 0; n < MAKE_PER_FRAME && this.due.size; n++) {
      let best: WorldLoot | null = null, bd = Infinity;
      for (const l of this.due.values()) {
        const d = (l.x - cam.x) ** 2 + (l.z - cam.z) ** 2;
        if (d < bd) [best, bd] = [l, d];
      }
      this.due.delete(best!.uid);
      this.make(best!);
    }
    this.lookAbout(cam);
    const s2 = this.shadowDist * this.shadowDist;
    for (const w of this.items.values()) {
      // (the height counted too: from a helicopter sixty metres up, everything lying in the town below was drawn, a
      // speck of a pixel each, some forty draws a frame and their shadows, 2026-10-18)
      const d2 = (w.loot.x - cam.x) ** 2 + (w.loot.y - cam.y) ** 2 + (w.loot.z - cam.z) ** 2;
      const near = this.offFloor ? d2 < UNDER_WITHIN * UNDER_WITHIN && !this.offFloor(w.loot.y) : d2 < 55 * 55;
      let seen = near;
      if (near && view && d2 > 16) {
        _ball.center.set(w.loot.x, w.loot.y, w.loot.z);
        _ball.radius = w.reach + 1.5;
        seen = _frustum.intersectsSphere(_ball);
      }
      const open = !seen || d2 < 36 || !this.behindWall(w);
      w.show(near, seen && open, d2 < s2 && open);
      if (near) {
        w.tpl.seen = this.clock;
        w.tpl.cold = false;
      }
      // its whole model when the eye is near it, its lighter copy again when the eye has gone
      const far = w.tpl.whole;
      if (!far) continue;
      if (d2 < WHOLE_WITHIN * WHOLE_WITHIN) {
        const had = this.wholes.get(w.tpl);
        if (had) {
          had.seen = this.clock;
          had.cold = false;
          w.useModel(had, true);
        } else if (!w.asked) {
          w.asked = true;
          void far().then((tpl) => {
            this.wholes.set(w.tpl, tpl);
            w.asked = false;
          }, () => {});
        }
      } else if (w.whole && d2 > WHOLE_UNTIL * WHOLE_UNTIL) w.useModel(w.tpl, false);
      else if (w.whole) {
        const had = this.wholes.get(w.tpl);
        if (had) had.seen = this.clock;
      }
    }
    // What has not been near for a while has its pictures taken off the graphics card: every sort of thing a walk
    // through a town had passed stayed there for good, a gigabyte of it by the far end of the street. They are
    // kept by the page (they are small: see scripts/tiers.mjs), and go back on the next time one of it is drawn.
    if (this.clock - this.swept > 3) {
      this.swept = this.clock;
      for (const p of this.models.made()) {
        if (p.cold || this.clock - (p.seen ?? -COLD_AFTER) < COLD_AFTER) continue;
        p.cold = true;
        p.group.traverse((o) => {
          const m = (o as THREE.Mesh).material as (THREE.MeshStandardMaterial & { userData: { hi?: unknown } }) | undefined;
          if (!m || Array.isArray(m)) return;
          for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap, m.emissiveMap]) {
            // (only a picture the page still has, to put back: a big one is let go of once it is on the card, and is left there)
            const img = t?.image as { width: number; height: number } | undefined;
            if (t && img && img.width > 0 && Math.max(img.width, img.height) <= 1024) t.dispose();
          }
        });
      }
    }
  }
  private clock = 0;
  private swept = 0;

  /** what is in view and may lie behind a wall, and how far down the list has been asked about */
  private doubtful: WorldItem[] = [];
  private asking = 0;
  /**
   * What lies in a house the eye is not in is not drawn, nor its shadow (2026-12-27: a village's cupboards were forty
   * to sixty draws a frame, nearly all of them behind walls). A few looks a frame go from the eye to one thing after
   * another, straight at it and from two feet to either side, so that a thing is there before the door it lies behind
   * is quite passed; it goes only when no look has reached it for a second. A wall, a floor or a shut door hides it
   * (`wall` in core/physics.ts); furniture, trees and the ground do not, as they are not the shape they are solid as.
   */
  private lookAbout(cam: THREE.Vector3) {
    const list = this.doubtful, n = Math.min(10, list.length);
    for (let i = 0; i < n; i++) {
      const w = list[this.asking++ % list.length], l = w.loot;
      const dx = l.x - cam.x, dy = l.y + Math.min(0.2, w.reach) - cam.y, dz = l.z - cam.z, flat = Math.hypot(dx, dz) || 1;
      const side = ((w.looks++ % 3) - 1) * 0.6, sx = (-dz / flat) * side, sz = (dx / flat) * side;
      const tx = dx - sx, tz = dz - sz, d = Math.hypot(tx, dy, tz);
      const hit = physics.raycast({ x: cam.x + sx, y: cam.y, z: cam.z + sz }, { x: tx / d, y: dy / d, z: tz / d }, d - 0.3, SOLID_GROUPS);
      if (!hit?.tag?.wall) {
        w.sawAt = this.clock;
        w.looks = 0;
      }
    }
    list.length = 0;
  }

  private behindWall(w: WorldItem) {
    // (come back into view: seen, till it has been asked about again, from every side)
    if (this.clock - w.askedAt > 0.3) {
      w.sawAt = this.clock;
      w.looks = 0;
    }
    w.askedAt = this.clock;
    this.doubtful.push(w);
    return w.looks > 2 && this.clock - w.sawAt > 1;
  }
  /** the whole model of each lighter copy that has been needed so far */
  private wholes = new Map<ItemTemplate, ItemTemplate>();
}
