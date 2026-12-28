// Where a piece would go: the plan held up, what it lines up with, and the ghost of it.
// (Methods of Building cut out of index.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// Building.prototype as the file loads. Nothing in them was changed but `this: Building` said as the first parameter.)

import { doorsOf } from '../../sim/build/doors';
import { shapeOf } from '../../sim/build/solids';
import * as THREE from 'three';
import { physics, SOLID_GROUPS } from '../../core/physics';
import { audio } from '../../core/audio';
import { heightAt } from '../../world/worldgen';
import { PIECES, costOf, laidAt } from '../../sim/build/pieces';
import { type Base, type Spot, toLocal, nearestToRay, nearestSpot, toWorld, FREE_LEAN, leanAt, deployAt, rigid, deployTurn, worldYaw, footOf, spots } from '../../sim/build/snap';
import type { ItemInstance } from '../../sim/items';
import { PieceRef } from './draw';
import { ghostGeometry } from './look';
import { printOf } from '../../sim/build/blueprints';
import { GHOST, PLACE, SAID_AGAIN, _dir, amount, card, type Building } from './index';

export const aimMethods = {
  // ---- the plan

  planFrame(this: Building, plan: ItemInstance) {
    const input = this.h.input, cam = this.h.camera();
    if (this.placing) return this.turnFrame(plan);
    if (input.pressed('KeyR')) this.turn = (this.turn + 1) % 12;
    cam.getWorldDirection(_dir);
    const from = cam.getWorldPosition(new THREE.Vector3());
    const hit = physics.raycast(from, _dir, 9, SOLID_GROUPS, this.h.player()) ?? this.ontoGround(from);
    const at = hit ? new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z) : from.clone().addScaledVector(_dir, 6);
    // (a blueprint: its own ghost, whole)
    if (printOf(this.kind)) {
      this.hideGhost();
      this.prompt = this.prints.frame(plan, this.kind, hit ? at : null);
      return;
    }
    this.prints.hide();
    const K = PIECES[this.kind];
    // (the base aimed at: the nearest with a piece near the aim)
    const near = this.store.near(at.x, at.z, 14);
    let best: { base: Base; s: Spot; d: number } | null = null;
    // (the place nearest the line of sight, out to a little past what the aim meets; else the nearest where it meets)
    const far = (hit ? from.distanceTo(at) : 6) + 1.5;
    for (const b of near) {
      const [fx, fy, fz] = toLocal(b, from.x, from.y, from.z), [tx, ty, tz] = toLocal(b, from.x + _dir.x, from.y + _dir.y, from.z + _dir.z);
      const list = this.spotsOf(b), [lx, ly, lz] = toLocal(b, at.x, at.y, at.z);
      const s = nearestToRay(list, this.kind, { x: fx, y: fy, z: fz }, { x: tx - fx, y: ty - fy, z: tz - fz }, far) ?? nearestSpot(list, this.kind, { x: lx, y: ly, z: lz }, 3.4);
      if (!s) continue;
      const [wx, wy, wz] = toWorld(b, s.x, s.y, s.z), d = Math.hypot(wx - at.x, wy - at.y, wz - at.z);
      if (!best || d < best.d) best = { base: b, s, d };
    }
    // (the place held, while it is still a place for this piece and near the aim, unless another is clearly nearer)
    const kept = this.kept, same = (q: Spot, s: Spot) => q.x === s.x && q.y === s.y && q.z === s.z && q.r === s.r;
    if (kept && kept.k === this.kind && K.role !== 'deploy' && !FREE_LEAN.has(this.kind)) {
      const kb = this.store.bases.get(kept.b);
      if (kb && near.includes(kb) && this.spotsOf(kb).some((q) => same(q, kept.s))) {
        const [wx, wy, wz] = toWorld(kb, kept.s.x, kept.s.y, kept.s.z), d = Math.hypot(wx - at.x, wy - at.y, wz - at.z);
        if (d < GHOST.far && (!best || d < best.d + GHOST.stick)) best = { base: kb, s: kept.s, d };
      }
    }
    // (a torch held: hung where the aim meets a wall's face, anywhere on it, with no places to snap to)
    if (FREE_LEAN.has(this.kind)) {
      best = null;
      for (const b of near) {
        const [lx, ly, lz] = toLocal(b, at.x, at.y, at.z), s = leanAt(b, this.kind, { x: lx, y: ly, z: lz });
        if (s) best = { base: b, s, d: 0 };
      }
    }
    if (best && K.role !== 'deploy' && !FREE_LEAN.has(this.kind)) this.kept = { b: best.base.id, k: this.kind, s: best.s, at: performance.now() };
    let ask: { b?: number; k: string; x: number; y: number; z: number; r: number; yaw?: number } | null = null;
    // (a thing set down goes where the aim meets a floor: its front to whoever sets it down, a box's back to the wall
    // behind it if there is one; R turns it on from there, a step, or a box a quarter)
    if (K.role === 'deploy') {
      best = null;
      for (const b of near) {
        const [lx, ly, lz] = toLocal(b, at.x, at.y, at.z), first = deployAt(b, this.kind, { x: lx, y: ly, z: lz });
        if (!first) continue;
        const s = deployAt(b, this.kind, first, this.facing(b, first, from) + (rigid(this.kind) ? 3 : 1) * this.turn);
        if (s) best = { base: b, s, d: 0 };
      }
    }
    // (a foundation or a high wall begun on its own: square to the way the player looks, and R turns it a quarter, a
    // triangle a sixth)
    const turned = K.shape === 'tri' ? (this.turn % 6) * (Math.PI / 3) : (this.turn % 4) * (Math.PI / 2);
    if (best) ask = { b: best.base.id, k: this.kind, x: best.s.x, y: best.s.y, z: best.s.z, r: best.s.r };
    else if (K.ground || K.role === 'free') {
      const own = this.alone(from, hit);
      if (own) ask = { k: this.kind, x: own.x, y: K.ground ? own.y : 0, z: own.z, r: 0, yaw: this.h.yaw() + Math.PI + turned };
    }
    if (!ask) {
      // (a frame or two with nothing found: the ghost stays where it was)
      if (this.kept && performance.now() - this.kept.at < GHOST.grace) return;
      this.hideGhost();
      this.prompt = card(K.name, near.length ? 'aim at where it goes on your base' : K.ground ? 'aim at open ground' : 'lay a foundation first', 'hold the right button for the pieces');
      return;
    }
    const c = this.store.check(ask, this.me, this.h.creative(), this.h.admin());
    let why = typeof c === 'string' ? c : null;
    const cost = costOf(this.kind, laidAt(this.kind));
    if (!why) why = this.short(cost);
    // the ghost, where it would stand
    const base = typeof c === 'string' ? (ask.b !== undefined ? this.store.bases.get(ask.b)! : null) : c.base;
    const spot = typeof c === 'string' ? (ask.b !== undefined ? { x: ask.x, y: ask.y, z: ask.z, r: ask.r } : null) : c.spot;
    if (base && spot) this.showGhost(base, spot, !why);
    else this.showGhostAt(ask.b === undefined ? new THREE.Vector3(ask.x, Math.max(ask.y, heightAt(this.h.world.heights, ask.x, ask.z)), ask.z) : at, ask.yaw ?? 0, false);
    if (K.role === 'deploy') {
      // (the first click holds it where it is, to be turned: `turnFrame`)
      this.prompt = why ? card(K.name, `<span class="no">${why}</span>`, this.costHtml(cost)) : card(`Place ${K.name}`, this.costHtml(cost), 'then turn it with the aim · R turns it · hold the right button for the pieces', 'LMB');
      if (input.pressed('Mouse0') && !this.h.busy()) {
        if (why || ask.b === undefined) return void this.lay(plan, ask, why);
        this.placing = { k: this.kind, b: ask.b, x: ask.x, y: ask.y, z: ask.z, r: ask.r, quarters: 0, locked: input.locked };
        audio.click(900, 0.12, 0.015);
      }
      return;
    }
    this.prompt = why ? card(K.name, `<span class="no">${why}</span>`, this.costHtml(cost)) : card(`Lay ${K.name}`, this.costHtml(cost), 'R turns it · hold the right button for the pieces', 'LMB');
    if (input.pressed('Mouse0') && !this.h.busy()) this.lay(plan, ask, why);
  },

  /**
   * How a thing about to be set down at `s` (in base `b`'s frame) is first turned, in steps: a box's back to the
   * nearest wall within a metre and a half of it, squared; anything else, and a box with no wall by it, its front to
   * the eye (`from`).
   */
  facing(this: Building, b: Base, s: { x: number; y: number; z: number }, from: THREE.Vector3): number {
    const STEP = Math.PI / 6;
    if (rigid(this.kind)) {
      let wall: { x: number; z: number; d: number } | null = null;
      for (const p of b.pieces.values()) {
        if (PIECES[p.k].role !== 'wall' || Math.abs(p.y - s.y) > 0.5) continue;
        const d = Math.hypot(p.x - s.x, p.z - s.z);
        if (d < 1.5 && (!wall || d < wall.d)) wall = { x: p.x, z: p.z, d };
      }
      if (wall) return Math.round(Math.atan2(s.x - wall.x, s.z - wall.z) / STEP / 3) * 3;
    }
    const [ex, , ez] = toLocal(b, from.x, from.y, from.z);
    return Math.atan2(ex - s.x, ez - s.z) / STEP;
  },

  /**
   * The second step of setting a thing down: held at its spot, its front turned to where the aim meets the floor about
   * it (a box in quarter turns, squared to its base; R turns a box a quarter more), an arrow under it the way it faces,
   * and a click to set it there. The right button takes it back to the first click; so does letting go of the mouse (Esc).
   */
  turnFrame(this: Building, plan: ItemInstance) {
    const input = this.h.input, cam = this.h.camera(), pl = this.placing!, b = this.store.bases.get(pl.b), K = PIECES[pl.k];
    if (!b || input.pressed('Mouse2')) {
      this.placing = null;
      audio.click(500, 0.1, 0.015);
      return;
    }
    if (input.pressed('KeyR') && rigid(pl.k)) pl.quarters = (pl.quarters + 1) % 4;
    cam.getWorldDirection(_dir);
    const from = cam.getWorldPosition(new THREE.Vector3());
    const hit = physics.raycast(from, _dir, 12, SOLID_GROUPS, this.h.player()) ?? this.ontoGround(from);
    if (hit) {
      const [lx, , lz] = toLocal(b, hit.point.x, hit.point.y, hit.point.z), dx = lx - pl.x, dz = lz - pl.z;
      // (near its own spot the way is no way at all: it keeps the last)
      if (Math.hypot(dx, dz) > 0.35) {
        const steps = Math.atan2(dx, dz) / (Math.PI / 6);
        pl.r = rigid(pl.k) ? deployTurn(pl.k, Math.round(steps / 3) * 3 + 3 * pl.quarters) : deployTurn(pl.k, steps);
      }
    }
    const ask = { b: pl.b, k: pl.k, x: pl.x, y: pl.y, z: pl.z, r: pl.r };
    const c = this.store.check(ask, this.me, this.h.creative(), this.h.admin());
    let why = typeof c === 'string' ? c : null;
    const cost = costOf(pl.k, laidAt(pl.k));
    if (!why) why = this.short(cost);
    this.showGhost(b, ask, !why);
    // (the arrow: from its middle out past its front, flat on what it stands on)
    const [wx, wy, wz] = toWorld(b, pl.x, pl.y, pl.z), yaw = worldYaw(b, ask.r);
    this.placeArrow(pl.k, wx, wy + 0.03, wz, yaw, !why);
    const deg = Math.round((ask.r * 30) % 360);
    this.prompt = why
      ? card(K.name, `<span class="no">${why}</span>`, 'the right button: back')
      : card(`Set ${K.name} down`, `facing ${deg}° · ${this.costHtml(cost)}`, rigid(pl.k) ? 'the aim turns it a quarter at a time · R a quarter more · the right button: back' : 'the aim turns it · the right button: back', 'LMB');
    if (input.pressed('Mouse0') && !this.h.busy()) {
      this.lay(plan, ask, why);
      if (!why) this.placing = null;
    }
  },

  /** the arrow under a thing being turned: flat, from its middle out half a metre past its front, the way the front faces */
  placeArrow(this: Building, kind: string, x: number, y: number, z: number, yaw: number, good: boolean) {
    if (!this.arrow) {
      // (a metre long, pointing +z: stretched to each thing's own depth)
      const s = new THREE.Shape();
      s.moveTo(-0.07, 0);
      s.lineTo(0.07, 0);
      s.lineTo(0.07, 0.68);
      s.lineTo(0.24, 0.68);
      s.lineTo(0, 1);
      s.lineTo(-0.24, 0.68);
      s.lineTo(-0.07, 0.68);
      s.closePath();
      this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), this.arrowOk);
      this.arrow.renderOrder = 6;
      this.h.scene.add(this.arrow);
    }
    const front = Math.max(...footOf(kind, 0, 0, 0).map(([, fz]) => Math.abs(fz)));
    this.arrow.scale.set(1, 1, front + 0.5);
    this.arrow.material = good ? this.arrowOk : this.arrowBad;
    this.arrow.position.set(x, y, z);
    this.arrow.rotation.set(0, yaw, 0);
    this.arrow.visible = true;
  },

  /** where the aim meets the ground, walked along it a quarter metre at a time (the ground's own height, which the rules go by) */
  /**
   * Where a foundation begun on its own goes, Rust's way: where the aim meets the ground within PLACE.reach of the eye
   * (along the ground), its top over the ground there; past that, held at that distance along the aim, its top as high
   * as the aim is there, so that looking up raises it on its footing (the owner, 2026-10-25: "as the player looks
   * further away we cap the distance ... then as the player continues looking up the height of the foundation is
   * adjusted"). A height under the ground's least is the least (src/sim/build/bases.ts).
   */
  alone(this: Building, from: THREE.Vector3, hit: { point: { x: number; y: number; z: number } } | null): { x: number; y: number; z: number } | null {
    if (hit && Math.hypot(hit.point.x - from.x, hit.point.z - from.z) <= PLACE.reach) return { x: hit.point.x, y: 0, z: hit.point.z };
    const flat = Math.hypot(_dir.x, _dir.z);
    if (flat < 0.05) return null;
    const t = PLACE.reach / flat;
    return { x: from.x + _dir.x * t, y: from.y + _dir.y * t, z: from.z + _dir.z * t };
  },

  ontoGround(this: Building, from: THREE.Vector3): { point: { x: number; y: number; z: number } } | null {
    for (let d = 0.5; d <= 9; d += 0.25) {
      const x = from.x + _dir.x * d, y = from.y + _dir.y * d, z = from.z + _dir.z * d;
      if (y <= heightAt(this.h.world.heights, x, z)) return { point: { x, y: heightAt(this.h.world.heights, x, z), z } };
    }
    return null;
  },

  /** a cost against what is carried, each thing in green when there is enough of it and in red when not */
  costHtml(this: Building, cost: Record<string, number>) {
    if (this.h.creative()) return '<span class="ok">Creative</span>';
    return Object.entries(cost).map(([id, n]) => `<span class="${this.h.count(id) >= n ? 'ok' : 'no'}">${amount(id, n)}</span> <small>(${this.h.count(id)})</small>`).join(' · ');
  },

  short(this: Building, cost: Record<string, number>): string | null {
    if (this.h.creative()) return null;
    const missing = Object.entries(cost).filter(([id, n]) => this.h.count(id) < n);
    return missing.length ? `Needs ${missing.map(([id, n]) => `${amount(id, n - this.h.count(id), 'more ')}`).join(' and ')}` : null;
  },

  lay(this: Building, plan: ItemInstance, ask: { b?: number; k: string; x: number; y: number; z: number; r: number; yaw?: number }, why: string | null) {
    if (why) {
      if (this.told !== why || performance.now() - this.toldAt > SAID_AGAIN) this.h.note(why, 'warn');
      this.told = why;
      this.toldAt = performance.now();
      audio.click(420, 0.12, 0.02);
      return;
    }
    this.kept = null;
    const [x, y, z] = this.ghost ? [this.ghost.position.x, this.ghost.position.y, this.ghost.position.z] : [ask.x, 0, ask.z];
    audio.impact('wood', { x, y, z }, 1);
    // (a frame nailed together; a sleeping bag or a bed's bedding laid out)
    audio.built(PIECES[ask.k].sleep ? 'cloth' : 'nail', { x, y: y + 0.5, z }, 0.9);
    if (this.h.online()) return void this.h.send({ t: 'blay', ...ask, u: plan.uid });
    const r = this.local.lay(ask, this.me, Date.now(), this.h.name());
    if (typeof r === 'string') return void this.h.note(r, 'warn');
    for (const [id, n] of Object.entries(costOf(ask.k, laidAt(ask.k)))) this.h.take(id, n);
    this.bump(r.base.id);
    this.draw.put(r.base, r.piece);
    this.synced(r.base);
    this.h.changed();
  },

  spotsOf(this: Building, b: Base): Spot[] {
    const key = `${b.id}:${this.versions.get(b.id) ?? 0}:${this.kind}:${this.turn}`;
    if (this.cache?.key !== key) this.cache = { key, list: spots(b, this.kind, this.turn) };
    return this.cache.list;
  },

  bump(this: Building, b: number) {
    this.versions.set(b, (this.versions.get(b) ?? 0) + 1);
  },

  showGhost(this: Building, base: Base, s: { x: number; y: number; z: number; r: number }, good: boolean) {
    const [x, y, z] = toWorld(base, s.x, s.y, s.z);
    this.placeGhost(x, y, z, worldYaw(base, s.r), good);
  },

  showGhostAt(this: Building, at: THREE.Vector3, yaw: number, good: boolean) {
    this.placeGhost(at.x, at.y, at.z, yaw, good);
  },

  placeGhost(this: Building, x: number, y: number, z: number, yaw: number, good: boolean) {
    if (!this.ghost || this.ghostKind !== this.kind) {
      this.hideGhost();
      this.ghost = new THREE.Mesh(ghostGeometry(this.kind), good ? this.ok : this.bad);
      this.ghost.renderOrder = 5;
      this.ghostKind = this.kind;
      this.h.scene.add(this.ghost);
    }
    this.ghost.material = good ? this.ok : this.bad;
    this.ghost.visible = true;
    // (it glides to a new place rather than jumping: sixty milliseconds)
    const to = new THREE.Vector3(x, y, z);
    if (this.ghost.position.distanceTo(to) > 6) this.ghost.position.copy(to);
    else this.ghost.position.lerp(to, 0.5);
    this.ghost.rotation.set(0, yaw, 0);
  },

  hideGhost(this: Building) {
    if (this.ghost) this.ghost.visible = false;
  },

  // ---- the hammer

  target(this: Building): { base: Base; id: number } | null {
    const cam = this.h.camera();
    cam.getWorldDirection(_dir);
    const from = cam.getWorldPosition(new THREE.Vector3()), hit = physics.raycast(from, _dir, 3.2, SOLID_GROUPS, this.h.player());
    const ref = hit?.tag?.owner;
    if (!(ref instanceof PieceRef)) return this.doorway(from, hit?.toi ?? 3.2);
    const base = this.store.bases.get(ref.b);
    return base?.pieces.has(ref.p) ? { base, id: ref.p } : null;
  },

  /**
   * A door that has rolled away is gone from sight and from the way, so what is looked at is the opening it shuts: F there brings it down, as in Rust (the owner, 2026-11-01: "i can
   * still close the garage door right even after it dissapears?"). The aim is taken into the door's own frame, and asked whether it crosses the opening before it hits anything else.
   */
  doorway(this: Building, from: THREE.Vector3, reach: number): { base: Base; id: number } | null {
    let best: { base: Base; id: number } | null = null, near = reach;
    for (const base of this.store.bases.values()) {
      if (Math.abs(base.ox - from.x) > 90 || Math.abs(base.oz - from.z) > 90) continue;
      for (const p of doorsOf(base)) {
        const leaf = shapeOf(p.k).leaves?.[0];
        if (!p.open || !leaf?.rolls) continue;
        const [wx, wy, wz] = toWorld(base, p.x, p.y, p.z), a = worldYaw(base, p.r), c = Math.cos(a), s = Math.sin(a), dx = from.x - wx, dz = from.z - wz;
        const t = -(dx * s + dz * c) / (_dir.x * s + _dir.z * c);
        if (!(t > 0) || t >= near) continue;
        const x = dx * c - dz * s + (_dir.x * c - _dir.z * s) * t, y = from.y - wy + _dir.y * t;
        if (Math.abs(x) > 1.2 || y < 0 || y > leaf.hinge[1]) continue;
        near = t;
        best = { base, id: p.id };
      }
    }
    return best;
  },
};
