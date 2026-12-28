// What the server says of the bases: laid, gone, hurt, claimed, kept up.
// (Methods of Building cut out of index.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// Building.prototype as the file loads. Nothing in them was changed but `this: Building` said as the first parameter.)

import { heard, heardSite, heardPiece, heardClaim } from '../../sim/build/bases';
import { restsOn } from '../../sim/build/snap';
import type { S2C } from '../../net/protocol';
import type { Building } from './index';

export const toldMethods = {
  // ---- what the server says

  onBase(this: Building, m: Extract<S2C, { t: 'base' }>) {
    const b = heard(m.b);
    if (!b) return;
    this.seen.bases.set(b.id, b);
    this.draw.setBase(b);
    this.draw.solidNear(this.h.me());
    this.synced(b);
    this.bump(b.id);
  },

  onGone(this: Building, m: Extract<S2C, { t: 'bgone' }>) {
    this.seen.bases.delete(m.b);
    this.draw.forget(m.b);
    this.claims.forget(m.b);
    this.boxes.forget(m.b);
  },

  /** a base's blueprint as it is now (filled some more, done, or called off) */
  onSite(this: Building, m: Extract<S2C, { t: 'bsite' }>) {
    const b = this.seen.bases.get(m.b);
    if (b) b.site = heardSite(m.s);
  },

  onPiece(this: Building, m: Extract<S2C, { t: 'bpc' }>) {
    const b = this.seen.bases.get(m.b), p = heardPiece(m.p);
    if (!b || !p) return;
    p.by = b.owner;
    b.pieces.set(p.id, p);
    p.on = restsOn(b, p.k, p).filter((id) => id !== p.id);
    b.next = Math.max(b.next, p.id + 1);
    this.draw.put(b, p);
    this.synced(b);
    this.bump(b.id);
  },

  onOut(this: Building, m: Extract<S2C, { t: 'bout' }>) {
    const b = this.seen.bases.get(m.b);
    if (!b) return;
    this.raid.broke(b, m.ids);
    for (const id of m.ids) b.pieces.delete(id);
    for (const p of b.pieces.values()) p.on = p.on.filter((q) => !m.ids.includes(q));
    this.draw.remove(m.b, m.ids);
    this.synced(b);
    if (!b.pieces.size) this.seen.bases.delete(m.b);
    this.bump(m.b);
  },

  onClaim(this: Building, m: Extract<S2C, { t: 'bclaim' }>) {
    this.claims.onClaim(m, this.seen.bases.get(m.b), heardClaim);
    this.bump(m.b);
  },

  onKeep(this: Building, m: Extract<S2C, { t: 'bkeep' }>) {
    this.claims.onKeep(m);
  },

  /** the health of a base's pieces as they rot */
  onHp(this: Building, m: Extract<S2C, { t: 'bhp' }>) {
    const b = this.seen.bases.get(m.b);
    if (!b) return;
    for (const [id, hp] of m.hp) {
      const p = b.pieces.get(id);
      if (!p) continue;
      // (struck, if it was not rot: rot is told an hour's worth at a time, and only to a base with no claim or a dry one)
      if (hp < p.hp - 1) this.raid.mark(m.b, id);
      p.hp = hp;
    }
  },

  onSpent(this: Building, m: Extract<S2C, { t: 'spent' }>) {
    for (const [id, n] of m.items) this.h.take(id, n);
    this.sp = Math.max(this.sp, m.n);
    this.h.changed();
  },

  onUp(this: Building, m: Extract<S2C, { t: 'bup' }>) {
    if (m.ok) return;
    this.h.breakOff();
    if (m.why) this.h.note(m.why, 'warn');
  },
};
