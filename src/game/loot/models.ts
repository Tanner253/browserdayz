// What each thing is drawn by as it lies on the ground: its model made ready once, whole, and lighter for afar.
// (One part of loot.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { assets } from '../../core/assets';
import { groups, G_TRIGGER } from '../../core/physics';
import { type MeshPart, extractPartsSlowly, groundPartsSlowly } from '../../core/gltf-utils';
import { Line, breathe } from '../../core/breathe';
import { ITEMS, type ItemInstance, fittedOf, pieceShown } from '../../sim/items';
import { liftPack } from '../rig';
import { proceduralParts } from '../procedural';
import type { Atmosphere } from '../../world/atmosphere';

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
export const COLD_AFTER = 15;

/**
 * How near the eye comes before a thing on the ground is drawn with its whole model in place of its lighter copy,
 * and how far it goes before the lighter copy comes back (metres). The copy is the same shape and the same paint
 * with a tenth or a fiftieth of the triangles (scripts/lods.mjs): at nine metres a box of rounds is twenty-five pixels
 * across. (2026-10-12: nineteen such boxes in sight were 1.7 million triangles a frame, and the first sight of
 * each sort of thing stopped the game while a hundred thousand triangles were laid out.)
 */
export const WHOLE_WITHIN = 8, WHOLE_UNTIL = 10;

export const TRIGGER_GROUPS = groups(G_TRIGGER, 0xffff);

export const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _ball = new THREE.Sphere();

export const DOWN = { x: 0, y: -1, z: 0 };

export const UP = new THREE.Vector3(0, 1, 0);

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
export function hash01(s: string, salt: number) {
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
        const said = (g: THREE.BufferGeometry) => `${!!g.index}|${Object.keys(g.attributes).sort().map((k) => `${k}${g.attributes[k].itemSize}${g.attributes[k].array.constructor.name}${g.attributes[k].normalized}`).join()}|${Object.keys(g.morphAttributes).length}`;
        const alike = list.every((p) => said(p.geometry) === said(list[0].geometry));
        await breathe();
        const one = list.length > 1 && alike ? mergeGeometries(list.map((p) => p.geometry), false) : null;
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
