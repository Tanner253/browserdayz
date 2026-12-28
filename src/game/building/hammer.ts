// The hammer and the wheel: what is mended, upgraded, picked up and taken down, and what each choice on the wheel does.
// (Methods of Building cut out of index.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// Building.prototype as the file loads. Nothing in them was changed but `this: Building` said as the first parameter.)

import { audio } from '../../core/audio';
import { Radial } from '../../ui/radial';
import { mendOf, repairOf } from '../../sim/build/bases';
import { PIECES, topOf, type Tier, TIERS, hpOf, costOf, TIER_S, byHand, PLACED, laidAt } from '../../sim/build/pieces';
import { type Base, type Piece, toWorld } from '../../sim/build/snap';
import { worn, condition } from '../../sim/gather';
import { type ItemInstance, makeItem, ITEMS } from '../../sim/items';
import { ROMAN, CATS, hammerEntries, planEntries, HAMMER_WHEEL, nameOf, pieceAt, itemsOf } from './wheel';
import { printOf, printCost } from '../../sim/build/blueprints';
import { NAIL, RING, amount, card, type Building } from './index';

export const hammerMethods = {
  hammerFrame(this: Building, hammer: ItemInstance) {
    const t = this.target();
    if (!t) return;
    const p = t.base.pieces.get(t.id)!, K = PIECES[p.k];
    // (a workbench goes up in levels, the rest in tiers to armoured: the progression plan)
    const top = topOf(p.k), next = Math.min(top, p.t + 1) as Tier, said = (n: number) => (K.levels ? `level ${ROMAN[n]}` : TIERS[n]);
    const head = `${K.name} · ${K.levels ? `Level ${ROMAN[p.t]} · ` : K.only !== undefined ? '' : `${TIERS[p.t]} · `}${Math.round(p.hp)}/${hpOf(p.k, p.t)}`;
    const goesUp = !((K.only !== undefined && !K.levels) || p.t >= top);
    const cost = costOf(p.k, next), why = goesUp ? (this.store.canUpgrade(t.base.id, p.id, next, this.h.creative()) ?? this.short(cost)) : null;
    // (an upgrade that can be had is offered before mending: it leaves the piece whole anyway, and a base left without
    // upkeep wears every piece a little, so that mending was all the hammer offered and nothing went up, the owner,
    // 2026-10-26: "building hammer upgrade in creative is not working now, on walls and windows")
    if (!(goesUp && !why) && this.mendFrame(hammer, t.base, p, head)) return;
    if (!goesUp) {
      this.prompt = card(head, '', 'hold the right button to take it down');
      return;
    }
    this.prompt = card(head, `${why ? `<span class="no">${why}</span> · ` : ''}up to ${said(next)}: ${this.costHtml(cost)}`, 'hold the right button for more', why ? undefined : 'LMB');
    if (this.h.input.pressed('Mouse0') && !this.h.busy() && !why) this.upgrade(hammer, t.base, t.id, next);
  },

  /** a hurt piece at the hammer: the left button held mends it a bit a blow, out of the pockets (Rust's) */
  mendFrame(this: Building, hammer: ItemInstance, base: Base, p: Piece, head: string): boolean {
    if (p.hp >= hpOf(p.k, p.t) - 0.5) return false;
    const free = this.h.creative(), bit = mendOf(p), why = free ? null : this.store.canRepair(base.id, p.id, this.raid.struckAt(base.id, p.id), Date.now()) ?? this.short(bit.cost);
    this.prompt = card(head, `${why ? `<span class="no">${why}</span> · ` : ''}repair, a blow: ${free ? '<span class="ok">Creative</span>' : this.costHtml(bit.cost)}`, 'hold the left button to mend it · the right button for more', why ? undefined : 'LMB');
    const input = this.h.input, now = performance.now();
    if (!input.held('Mouse0') || this.h.busy() || now < this.mendAt) return true;
    this.mendAt = now + NAIL.blow * 1000 + 90;
    if (why) {
      if (input.pressed('Mouse0')) this.h.note(why, 'warn');
      return true;
    }
    this.h.work(NAIL.blow);
    const [x, y, z] = toWorld(base, p.x, p.y + 1, p.z);
    setTimeout(() => audio.built('nail', { x, y, z }, 0.9, 0.94 + Math.random() * 0.12), NAIL.lands * NAIL.blow * 1000);
    if (this.h.online()) return void this.h.send({ t: 'bfix', b: base.id, p: p.id, u: hammer.uid, bit: 1 }), true;
    for (const [k, n] of Object.entries(bit.cost)) this.h.take(k, n);
    p.hp = Math.min(hpOf(p.k, p.t), p.hp + bit.gain);
    hammer.cond = worn(hammer.id, hammer.cond);
    this.draw.put(base, p);
    this.bump(base.id);
    this.h.changed();
    return true;
  },

  /** the hammer at a piece for its tier's seconds, then up a tier (the server says whether, online) */
  upgrade(this: Building, hammer: ItemInstance, base: Base, id: number, to: Tier) {
    if (condition(hammer.cond).ruined) return void this.h.note('Your hammer is ruined', 'warn');
    const p = base.pieces.get(id);
    if (!p) return;
    const still = () => this.h.held()?.uid === hammer.uid && this.target()?.id === id && this.target()?.base === base;
    if (this.h.online()) this.h.send({ t: 'bup', b: base.id, p: id, to, go: 1, u: hammer.uid });
    // (creative: at once, no hold)
    if (this.h.creative()) return void this.h.send({ t: 'bup', b: base.id, p: id, to, go: 2, u: hammer.uid });
    this.nail(base, p);
    this.h.begin(PIECES[p.k].levels ? `Bringing the ${PIECES[p.k].name.toLowerCase()} up to level ${ROMAN[to]}` : `Nailing the ${PIECES[p.k].name.toLowerCase()} up to ${TIERS[to].toLowerCase()}`, TIER_S[to], still, () => {
      if (!still()) return;
      if (this.h.online()) return void this.h.send({ t: 'bup', b: base.id, p: id, to, go: 2, u: hammer.uid });
      const cost = costOf(p.k, to), why = this.short(cost);
      if (why) return void this.h.note(why, 'warn');
      for (const [k, n] of Object.entries(cost)) this.h.take(k, n);
      this.local.upgrade(base.id, id, to);
      hammer.cond = worn(hammer.id, hammer.cond);
      this.draw.put(base, p);
      this.bump(base.id);
      this.h.changed();
    }, 'You stopped: it is as it was');
  },

  nail(this: Building, base: Base, p: { x: number; y: number; z: number; k: string }) {
    const [x, y, z] = toWorld(base, p.x, p.y + (PIECES[p.k].role === 'floor' ? 0 : 1.2), p.z);
    this.nailing = { at: { x, y, z }, next: 0, ring: 0 };
  },

  /** pieces of a base broken in this game's own copy of it (alone: a raid, src/game/building/raid.ts), with what stood only on them */
  brokeAlone(this: Building, base: Base, ids: number[]) {
    for (const id of ids) {
      if (!base.pieces.has(id)) continue;
      this.draw.remove(base.id, this.local.remove(base.id, id));
    }
    this.synced(base);
    this.bump(base.id);
  },

  /** whether a thing looked at is picked up by hand: set down from an item, in a base the player may work */
  mineByHand(this: Building, t: { base: Base; id: number }) {
    const p = t.base.pieces.get(t.id);
    return !!p && byHand(p.k) && (this.h.admin() || this.store.mayWork(t.base, this.me));
  },

  /** a thing set down, picked up whole by hand (F held at it): a box only when it is empty, a workbench with its levels */
  pickUpByHand(this: Building, base: Base, id: number) {
    const p = base.pieces.get(id);
    if (!p) return;
    if (this.boxes.byCid(`bbox:${base.id}:${id}`)?.container.serialize().items.length) return void this.h.note('Empty it first', 'warn');
    if (this.h.online()) return void this.h.send({ t: 'bdel', b: base.id, p: id, u: '', hand: 1 });
    const back = this.local.refund(base.id, id), gone = this.local.remove(base.id, id);
    this.draw.remove(base.id, gone);
    this.synced(base);
    this.bump(base.id);
    const items = Object.entries(back).map(([k, n]) => makeItem(k, n));
    if (items.length) this.h.give(items, Object.entries(back).map(([k, n]) => `${n} ${ITEMS[k].name}`).join(', '));
    this.h.changed();
  },

  /** @param scrap broken up for some of its materials, not picked up whole (a thing set down from the hands) */
  takeDown(this: Building, hammer: ItemInstance, base: Base, id: number, scrap = false) {
    const p = base.pieces.get(id);
    if (!p) return;
    if (!scrap && this.boxes.byCid(`bbox:${base.id}:${id}`)?.container.serialize().items.length) return void this.h.note('Empty it first, or deconstruct it', 'warn');
    const still = () => this.h.held()?.uid === hammer.uid && !!base.pieces.get(id);
    const up = (PIECES[p.k].role === 'deploy' && p.k !== 'claim') || !!PLACED[p.k], name = PIECES[p.k].name.toLowerCase();
    this.h.begin(scrap ? `Deconstructing the ${name}` : up ? `Picking the ${name} up` : `Taking the ${name} down`, 2, still, () => {
      if (!still()) return;
      if (this.h.online()) return void this.h.send({ t: 'bdel', b: base.id, p: id, u: hammer.uid, ...(scrap ? { scrap: 1 as const } : {}) });
      const back = scrap ? this.local.salvage(base.id, id) : this.local.refund(base.id, id), gone = this.local.remove(base.id, id);
      this.draw.remove(base.id, gone);
      this.synced(base);
      this.bump(base.id);
      const items = Object.entries(back).map(([k, n]) => makeItem(k, n));
      if (items.length) this.h.give(items, Object.entries(back).map(([k, n]) => `${n} ${ITEMS[k].name}`).join(', '));
      hammer.cond = worn(hammer.id, hammer.cond);
      this.h.changed();
    }, 'You stopped: it stands');
  },

  // ---- the wheels

  openWheel(this: Building, what: 'plan' | 'hammer') {
    this.wheel = this.wheels[what];
    if (!this.wheel.el.parentElement) this.h.hud().appendChild(this.wheel.el);
    this.wheelFor = what;
    this.wheelAt.set(0, 0);
    this.wheelPick = -1;
    if (what === 'plan') this.wheelCat = Math.max(0, CATS.findIndex((c) => c.cat === (printOf(this.kind) ? 'found' : PIECES[this.kind].cat)));
    this.fillWheel();
    this.wheel.open();
    this.say(this.hubFor(-1));
  },

  fillWheel(this: Building) {
    if (this.wheelFor === 'hammer') {
      const t = this.target();
      this.wheel.set(hammerEntries(t ? t.base.pieces.get(t.id) ?? null : null));
    } else this.wheel.set(planEntries(this.wheelCat, this.kind));
  },

  /** the hub says the name only; what it costs or gives is the line under the wheel */
  say(this: Building, [title, foot]: [string, string]) {
    this.wheel.hub(title, '');
    const el = this.wheel.el.querySelector('.radial-foot') ?? this.wheel.el.appendChild(Object.assign(document.createElement('div'), { className: 'radial-foot' }));
    el.textContent = foot;
  },

  wheelFrame(this: Building, ok: boolean) {
    const input = this.h.input, at = this.wheelAt;
    at.x += input.mouseDX / RING.reach;
    at.y += input.mouseDY / RING.reach;
    if (at.length() > 1) at.normalize();
    const pick = this.wheel.pickAt([at.x, at.y]);
    // (onto another group: its pieces come round the outside)
    if (this.wheelFor === 'plan' && pick >= 0 && pick < CATS.length && pick !== this.wheelCat) {
      this.wheelCat = pick;
      this.fillWheel();
    }
    if (pick !== this.wheelPick) {
      this.wheelPick = pick;
      this.say(this.hubFor(pick));
    }
    this.wheel.point(pick, [at.x, at.y]);
    if (ok && input.held('Mouse2')) return;
    // (let go: what is under the pointer is done; on Cancel or the hub, nothing)
    const what = this.wheelFor;
    this.wheelFor = null;
    const chose = pick >= 0 && this.choose(what, pick);
    this.wheel.close(chose || pick === Radial.CANCEL ? pick : -1);
  },

  /** the hub's word for wedge `pick`, and the line under the wheel */
  hubFor(this: Building, pick: number): [string, string] {
    if (pick === Radial.CANCEL) return ['Cancel', ''];
    const costs = (c: Record<string, number>) => Object.entries(c).map(([k, n]) => `${amount(k, n)} (${this.h.count(k)})`).join(' · ');
    if (this.wheelFor === 'hammer') {
      const w = pick >= 0 ? HAMMER_WHEEL[pick] : '';
      const t = this.target(), p = t ? t.base.pieces.get(t.id) : null;
      if (!w) return ['Hammer', p ? `${PIECES[p.k].name} · ${PIECES[p.k].levels ? `Level ${ROMAN[p.t]}` : TIERS[p.t]}` : 'Look at a piece'];
      if (w === 'remove') return [(PIECES[p?.k ?? '']?.role === 'deploy' && p?.k !== 'claim') || PLACED[p?.k ?? ''] ? 'Pick up' : 'Take down', p ? `Back: ${Object.entries(this.store.refund(t!.base.id, t!.id)).map(([k, n]) => amount(k, n)).join(' · ') || 'nothing'}` : ''];
      if (w === 'scrap') return ['Deconstruct', p && PLACED[p.k] ? `Back: ${Object.entries(this.store.salvage(t!.base.id, t!.id)).map(([k, n]) => amount(k, n)).join(' · ') || 'nothing'}` : 'Only what is set down from the hands'];
      if (w.startsWith('up') && p) {
        const to = Number(w.slice(2)) as Tier, why = this.store.canUpgrade(t!.base.id, t!.id, to, this.h.creative());
        return [PIECES[p.k].levels ? `Level ${ROMAN[to] ?? ''}` : TIERS[to], why && !why.startsWith('It is') ? why : costs(costOf(p.k, to))];
      }
      if (w === 'unlock') return ['Take the lock off', p?.lock ? `The ${p.lock.k === 'code' ? 'code' : 'key'} lock back in your pockets` : 'There is no lock on it'];
      if (!p || !t) return [w === 'repair' ? 'Repair' : 'Turn', 'Look at a piece'];
      if (w === 'repair') return ['Repair', this.store.canRepair(t.base.id, t.id, this.raid.struckAt(t.base.id, t.id), Date.now()) ?? costs(repairOf(p))];
      return ['Turn', this.store.canTurn(t.base.id, t.id, Date.now()) ?? (PIECES[p.k].role === 'deploy' ? 'a quarter round' : 'the other way about')];
    }
    if (pick < 0) return [nameOf(this.kind), 'Let go on a piece'];
    if (pick < CATS.length) return [CATS[pick].cat === 'found' ? 'Foundations' : CATS[pick].label, ''];
    const id = pieceAt(this.wheelCat, pick);
    return id ? [nameOf(id), costs(printOf(id) ? printCost(id) : costOf(id, laidAt(id)))] : [nameOf(this.kind), ''];
  },

  /** what the wheel's wedge `pick` does; true when it did something */
  choose(this: Building, what: 'plan' | 'hammer' | null, pick: number): boolean {
    if (what === 'plan') {
      const id = pieceAt(this.wheelCat, pick);
      if (id) {
        this.kind = id;
        this.turn = 0;
        return true;
      }
      // (a group let go on: its first piece)
      if (pick >= CATS.length) return false;
      const cat = CATS[pick].cat;
      this.kind = itemsOf(cat).includes(this.kind) ? this.kind : itemsOf(cat)[0];
      return true;
    }
    const w = HAMMER_WHEEL[pick], held = this.h.held(), t = this.target();
    if (!w || !held || !t) return false;
    if (w === 'remove' || w === 'scrap') {
      const p = t.base.pieces.get(t.id);
      if (w === 'scrap' && !(p && PLACED[p.k])) return false;
      this.takeDown(held, t.base, t.id, w === 'scrap');
      return true;
    }
    if (w === 'unlock') {
      const p = t.base.pieces.get(t.id);
      if (!p?.lock) return false;
      this.locks.unfit(t.base, p, held);
      return true;
    }
    if (w.startsWith('up')) {
      const to = Number(w.slice(2)) as Tier, p = t.base.pieces.get(t.id)!;
      const why = this.store.canUpgrade(t.base.id, t.id, to, this.h.creative()) ?? this.short(costOf(p.k, to));
      if (why) {
        this.h.note(why, 'warn');
        return false;
      }
      this.upgrade(held, t.base, t.id, to);
      return true;
    }
    return this.mend(held, t.base, t.id, w === 'rotate');
  },

  /** the hammer at a piece: mended whole for a share of its cost, or turned about (the server says whether, online) */
  mend(this: Building, hammer: ItemInstance, base: Base, id: number, turn: boolean): boolean {
    const p = base.pieces.get(id);
    if (!p) return false;
    const now = Date.now(), why = this.h.creative() ? null : turn ? this.store.canTurn(base.id, id, now) : this.store.canRepair(base.id, id, this.raid.struckAt(base.id, id), now) ?? this.short(repairOf(p));
    if (why) {
      this.h.note(why, 'warn');
      return false;
    }
    const name = PIECES[p.k].name.toLowerCase(), still = () => this.h.held()?.uid === hammer.uid && !!base.pieces.get(id);
    if (this.h.creative()) {
      this.h.send({ t: 'bfix', b: base.id, p: id, u: hammer.uid, ...(turn ? { turn: true } : {}) });
      return true;
    }
    this.nail(base, p);
    this.h.begin(turn ? `Turning the ${name} about` : `Mending the ${name}`, turn ? 1.5 : 3, still, () => {
      if (!still()) return;
      if (this.h.online()) return void this.h.send({ t: 'bfix', b: base.id, p: id, u: hammer.uid, ...(turn ? { turn: true } : {}) });
      if (turn) this.local.turn(base.id, id);
      else {
        const cost = repairOf(p), no = this.short(cost);
        if (no) return void this.h.note(no, 'warn');
        for (const [k, n] of Object.entries(cost)) this.h.take(k, n);
        this.local.repair(base.id, id);
      }
      hammer.cond = worn(hammer.id, hammer.cond);
      this.draw.put(base, p);
      this.bump(base.id);
      this.h.changed();
    }, 'You stopped: it is as it was');
    return true;
  },
};
