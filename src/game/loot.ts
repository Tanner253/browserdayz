// World items: the Central Economy decides *what* exists where; this module gives
// each entry a mesh + an interaction trigger, rests it properly on whatever it lies on
// (shelf, table, floor, sloped ground) and manages stash crates and searchable crates.

import * as THREE from 'three';
import { assets } from '../core/assets';
import { TOUCH } from '../core/device';
import { physics, SOLID_GROUPS } from '../core/physics';
import { ITEMS } from '../sim/items';
import type { WorldLoot } from '../sim/economy';
import type { Atmosphere } from '../world/atmosphere';
import type { LootPoint } from '../world/buildings';
import { COLD_AFTER, DOWN, ItemModels, WHOLE_UNTIL, WHOLE_WITHIN, _ball, _frustum, _inv, _pv, hash01, type ItemTemplate } from './loot/models';
import { LootBatches } from './loot/batches';
import { WorldItem, type Stash } from './loot/lying';
import { onBedding } from '../world/beds';

export { ItemModels } from './loot/models';
export type { ItemTemplate } from './loot/models';
export { LootBatches } from './loot/batches';
export { WorldItem, Stash } from './loot/lying';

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

export function turnedEarth(): THREE.Mesh {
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
    // (and on a phone every thing's: the page lets go of a picture there once the card has it, and the inventory's are taken off the card and put back)
    for (const d of Object.values(ITEMS)) if ((TOUCH || d.paint !== undefined) && !d.model.startsWith('@')) assets.keepPictures(d.model);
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
    const s = pt.spare ?? pt.surf!;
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
    // (on a bed: on the pillow or the blanket, not in it)
    l.y = pt.y + onBedding(l.x, pt.y, l.z, Math.max(ax, az));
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
