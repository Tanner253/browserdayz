// What the HUD shows of the game, frame after frame.
// (Methods of HUD cut out of hud.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// HUD.prototype as the file loads. Nothing in them was changed but `this: HUD` said as the first parameter.)

import type { Vitals } from '../../game/player';
import { BLOOD } from '../../sim/blood';
import { bleedLevel } from '../status';
import type { KeyHints } from '../../game/key-hints';
import { MAX_STAMINA } from '../../net/protocol';
import { shown, relabel } from '../../core/keys';
import { adBreak, adBox } from '../adsense';
import { half, hotbarCells, mouseSvg, page, type HandAct, type HotbarEntry, type Stance, type HUD } from '../hud';

export const eachFrameMethods = {
  update(this: HUD, s: {
    /** seconds of the game's own time this frame is: what the vitals are changing by is measured against it */
    dt: number;
    vitals: Vitals;
    /** a bag of blood or saline is running in */
    drip: boolean;
    /** out of breath: no sprinting until the bar has come back a way */
    winded: boolean;
    /** seconds of adrenaline left (0 = none) */
    boost: number;
    prompt: string | null;
    /** what the hands can do with what is in them (null: nothing to say) */
    acts?: HandAct[] | null;
    /** the keys that do something now, for the corner (src/game/key-hints.ts) */
    keys?: KeyHints | null;
    /** how the player stands, for the corner (null: in a seat, dead, or not yet playing) */
    stance?: Stance | null;
    /** a phone: the buttons are named, where a mouse is drawn */
    touch?: boolean;
    /** where on screen the thing the prompt is about sits, as fractions of the screen (null = no marker) */
    mark: [number, number] | null;
    weapon: { name: string; ammo: { loaded: number; reserve: number; cap: number; mags?: number; bare?: boolean } | null; action: string | null; mode: string | null; /** the range its sights are set for, metres, where that can be changed */ zero?: number | null } | null;
    /** looking through binoculars */
    glass: boolean;
    aiming: boolean;
    /** how wide the next shot can go, radians (0 = nothing that shoots in the hands) */
    spread: number;
    /** where the gun is pointing, off the middle of the screen, in pixels (it trails a fast turn) */
    lag: [number, number];
    /** what is left in the arms, 0..1 (see Weapons.armStamina) */
    arms: number;
    /** sat in a jeep: how fast it is going, and what it has left in the tank and in itself (0..1) */
    ride?: { kmh: number; fuel: number; hp: number; driver: boolean; seats?: { name: string; who: string | null; me: boolean }[] | null } | null;
    scoped: boolean;
    /** whose mark is in the scope: see `.ret` in the scope's picture */
    reticle?: string;
    /** the scope's rangefinder: metres to what is under the cross (null: nothing in its reach; undefined: it has none) */
    range?: number | null;
    /** how far a scope that turns is turned, times */
    zoom?: number | null;
    /** looked through a scope: the breath left to hold (1 a whole one; null not looked through), and how steady it has made the gun */
    breath?: number | null;
    steady?: number;
    /** aimed with a gun that has no sights: the mark stays on the screen */
    sightless?: boolean;
    hitMarker: number;
    kill: boolean;
    /** the hit was to the head */
    head: boolean;
    hurt: number;
    /** an open wound: what to do about it (html), or null when not bleeding */
    /** a wound is open: what it costs (ml a second), about how many seconds are left if nothing is done (Infinity: it will close first), and what to do about it, in words with the key */
    bleed: { rate: number; left: number; hint: string } | null;
    /** no wound, and little blood: what puts it back */
    lowBlood: string | null;
    /** breathing gas: with nothing over the face, or through a mask (null: clean air) */
    gas?: 'bare' | 'masked' | null;
    /** resting by a fire that is alight: mending by it, or only warm */
    fire?: 'mending' | 'warm' | null;
    heading: number | null;
    /** carrying a compass: the heading is also given in degrees */
    bearing: boolean;
    /** carrying a wrist watch: the time of the game's day, beside it (null: no watch) */
    clock: string | null;
    /**
     * `hot`: it is a fuse running down and not a thing getting done (a grenade with its pin out): drawn as a warning,
     * on a dark plate, to be read at a glance over grass, snow or a wall. `figure`: the seconds left, which are then
     * the biggest thing in the line, before its words. Every timed thing is this one ring round the crosshair, filling
     * clockwise from the top, its name under it (the owner, 2026-10-24: "for actions and things that take time like
     * eating or throwing we should render a circular progress bar rather than a flat horizontal bar, like dayz").
     */
    progress: { label: string; t: number; hot?: boolean; figure?: string } | null;
    hotbar: HotbarEntry[];
    fps: number;
    ping: number | null;
    dead: boolean;
    deadText: string;
    hidden: boolean;
  }) {
    const e = this.el;
    this.toggle(this.root, 'hidden', s.hidden);
    this.toggle(e.cross, 'off', (s.aiming && !s.sightless) || s.scoped || s.glass || s.dead || !!s.ride);
    // the four ticks stand as far out as the shot can land: half the cone, at this field of view
    this.toggle(e.cross, 'gun', s.spread > 0);
    // (to the half pixel: to the tenth, the sway of a gun held still moved it every frame, and every move was the page
    // drawn again, 0.4 ms a frame standing still, 2026-10-18)
    const lag = `${(Math.round(s.lag[0] * 2) / 2).toFixed(1)}px,${(Math.round(s.lag[1] * 2) / 2).toFixed(1)}px`;
    if (this.last.lag !== lag) {
      this.last.lag = lag;
      e.cross.style.translate = lag.replace(',', ' ');
    }
    const gap = String(Math.round(3 + s.spread * 357));
    if (s.spread > 0 && this.last.gap !== gap) {
      this.last.gap = gap;
      e.cross.style.setProperty('--gap', gap + 'px');
    }
    this.toggle(e.scope, 'show', s.scoped || s.glass);
    if (e.scope.dataset.ret !== (s.reticle ?? 'pu')) e.scope.dataset.ret = s.reticle ?? 'pu';
    // (under the ring, in the black: the range the scope's own rangefinder reads, and how far a scope that turns is turned)
    const read = s.range === undefined ? '' : s.range === null ? '- - - m' : `${Math.round(s.range)} m`, zoom = s.zoom ? `${s.zoom}\u00d7` : '';
    if (this.last.scopeRead !== read + zoom) {
      this.last.scopeRead = read + zoom;
      e.scope.querySelector('.sr-range')!.textContent = read;
      e.scope.querySelector('.sr-zoom')!.textContent = zoom;
    }
    this.toggle(e.scope, 'glass', s.glass && !s.scoped);
    // (under that: the breath to hold, and the key that holds it, a controller's own on a controller)
    const breath = s.breath == null ? '' : String(Math.round(s.breath * 40) / 40);
    if (this.last.scopeBreath !== breath) {
      this.last.scopeBreath = breath;
      const b = e.scope.querySelector<HTMLElement>('.scope-breath')!;
      b.style.setProperty('--left', breath || '0');
      b.querySelector('span')!.textContent = document.body.classList.contains('pad') ? 'hold L3 · steady' : `hold ${shown('ShiftLeft')} · steady`;
    }
    this.toggle(e.scope, 'steady', (s.steady ?? 0) > 0.5);
    this.toggle(e.hit, 'show', s.hitMarker > 0);
    this.toggle(e.hit, 'kill', s.kill);
    this.toggle(e.hit, 'head', s.head && !s.kill);

    // hotbar: rebuilt only when what is in it changes; the words under a slot (the rounds in a gun: every shot) are
    // written alone. (Rebuilt with every shot, it was every slot and its picture made again, in the middle of a fight.)
    let sig = '', words = '';
    for (const h of s.hotbar) {
      // (and a plated gun's own picture, once it has been drawn)
      sig += `${h.id ?? ''}|${h.active ? 1 : 0}${h.dim ? 1 : 0}${h.look && this.icons[`${h.id}|${h.look}`] ? h.look : ''};`;
      words += `${h.label}`;
    }
    if (sig === this.last.hotbar && words !== this.last.hotbarWords) {
      this.last.hotbarWords = words;
      const ems = e.hotbar.querySelectorAll('.hb > em');
      s.hotbar.forEach((h, i) => {
        if (ems[i] && ems[i].innerHTML !== h.label) ems[i].innerHTML = h.label;
      });
    }
    if (sig !== this.last.hotbar) {
      this.last.hotbar = sig;
      this.last.hotbarWords = words;
      e.hotbar.innerHTML = hotbarCells(s.hotbar, this.icons);
    }

    this.set('prompt', e.prompt, s.prompt ? relabel(s.prompt) : '', 'html');
    this.toggle(e.prompt, 'show', !!s.prompt);
    const acts = s.acts?.length ? s.acts : null;
    if (acts) {
      // (the mouse, drawn with the button that does it; or the key, if the player has put it on one)
      const put = (a: HandAct) => (a.on === 'l' ? shown('Mouse0') : a.on === 'r' ? shown('Mouse2') : '');
      const key = (a: HandAct) => (s.touch ? `<span class="act-key">${a.on === 'l' ? 'Fire' : a.on === 'w' ? 'Swap' : 'Aim'}</span>` : put(a) && !/^(LMB|RMB)$/.test(put(a)) ? `<kbd>${put(a)}</kbd>` : mouseSvg(a.on));
      this.set('acts', e.acts, acts.map((a) => `<div class="hud-act${a.hold ? ' hold' : ''}"><div class="hud-act-text"><b>${a.text}</b>${a.sub ? `<small>${a.sub}</small>` : ''}</div>${key(a)}</div>`).join(''), 'html');
    }
    this.toggle(e.acts, 'show', !!acts);
    this.keys.show(s.keys);
    this.setStance(s.stance ?? null);
    this.toggle(e.mark, 'show', !!s.mark);
    if (s.mark) {
      const at = `${half(s.mark[0] * page.w)}px ${half(s.mark[1] * page.h)}px`;
      if (this.last.mark !== at) e.mark.style.translate = this.last.mark = at;
    }

    // The body's state, as DayZ shows it: a symbol each for health, blood, food and water, in the colour of how it
    // stands, with arrows while it is changing, and a badge for each thing that is the matter. No bars and no
    // numbers (2026-10-13: "We dont need to show the players blood unless its dropping, dayz just does icons and
    // symbols"). What each looks like, and when blood is there at all, is reckoned in src/ui/status.ts.
    const v = s.vitals;
    if (this.status.due(s.dt, s.dead)) this.status.show({ health: v.health, blood: v.blood, bleed: v.bleeding ? v.bleed : 0, energy: v.energy, water: v.water, broken: !!v.broken, drip: s.drip, gas: s.gas ?? null, fire: s.fire ?? null, ill: v.ill ?? 0, guard: v.guard ?? 0 });
    // What to do about it, in words with the key to press, over the hotbar: the one thing a symbol cannot say. It
    // is there only for what will not wait: an open wound, and blood so low that health no longer mends on it (the
    // drop is red by then). How bad the wound is and how long there is, which this card also said, the badge says.
    // And the wound is seen, as blood on the glass (2026-10-13: "we need some sort of blood on the screen when
    // bleeding like dayz has").
    const todo = s.bleed ? s.bleed.hint : s.lowBlood !== null && v.blood < BLOOD.grey[1] ? s.lowBlood : null;
    this.toggle(e.bleed, 'show', todo !== null);
    this.toggle(e.bleed, 'low', todo !== null && !s.bleed);
    if (todo !== null) this.set('bleed', e.bleed.lastElementChild as HTMLElement, todo, 'html');
    this.toggle(e.bleedfx, 'show', s.bleed !== null);
    const lvl = s.bleed ? String(bleedLevel(s.bleed.rate)) : '';
    if (lvl && this.last.bleedfx !== lvl) e.bleedfx.dataset.lvl = this.last.bleedfx = lvl;
    this.bloodOnGlass(s.bleed?.rate ?? 0);
    const reserve = (v.stamina / MAX_STAMINA) * 100;
    // (the bars are scaled, and only as they change: their width set every frame of a sprint was the page laid out again)
    const bar = (key: string, el: Element, k: number) => {
      const t = Math.max(0, Math.min(1, k)).toFixed(3);
      if (this.last[key] !== t) (el as HTMLElement).style.transform = `scaleX(${(this.last[key] = t)})`;
    };
    bar('stamina', e.stamina.firstElementChild!, s.boost > 0 ? Math.min(100, s.boost * 10) / 100 : reserve / 100);
    this.toggle(e.stamina, 'show', reserve < 99.5 || s.boost > 0);
    this.toggle(e.stamina, 'spent', s.winded);
    // (on adrenaline the bar is full and yellow, and runs down as the ten seconds do)
    this.toggle(e.stamina, 'boost', s.boost > 0);
    bar('arms', e.arms.firstElementChild!, s.arms);
    this.toggle(e.arms, 'show', s.arms < 0.995);
    this.toggle(e.arms, 'spent', s.arms < 0.15);
    this.toggle(e.ride, 'show', !!s.ride);
    // (figures that change all the time but are read now and then are written ten times a second, all on the same
    // frames: written as they changed, the speed in a helicopter and the fps were the page drawn again most frames)
    const slow = performance.now() - this.slowAt >= 100;
    if (slow) this.slowAt = performance.now();
    if (s.ride && slow) {
      this.set('kmh', e.ride.firstElementChild as HTMLElement, String(Math.round(s.ride.kmh)));
      const [fuel, hp] = [...e.ride.querySelectorAll('i')] as HTMLElement[];
      bar('rfuel', fuel, Math.round(s.ride.fuel * 100) / 100);
      bar('rhp', hp, Math.round(s.ride.hp * 100) / 100);
      this.toggle(fuel.parentElement!, 'low', s.ride.fuel < 0.15);
      this.toggle(hp.parentElement!, 'low', s.ride.hp < 0.4);
      // the seats, as DayZ shows them: each by what it is and who is in it, this player's own lit, Ctrl and its number to move to it
      const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      const seats = s.ride.seats ?? [];
      // (who sits where, and no more: how to move to another seat is in the corner with every other key, src/game/key-hints.ts)
      this.set('rseats', e.ride.lastElementChild as HTMLElement, seats.map((q) => `<div class="${q.me ? 'me' : q.who === null ? 'free' : ''}"><span>${q.name}</span><em>${q.who === null ? 'empty' : esc(q.who)}</em></div>`).join(''), 'html');
    }

    if (s.weapon) {
      this.toggle(e.weapon, 'show', true);
      this.set('wname', e.weapon.firstElementChild as HTMLElement, s.weapon.name + (s.weapon.mode ? ` · ${s.weapon.mode === 'auto' ? 'AUTO' : 'SEMI'}` : '') + (s.weapon.zero ? ` · ${s.weapon.zero} M` : ''));
      const a = s.weapon.ammo;
      // (a gun fed by a magazine: what is in it over what its magazine holds, then the magazines carried for it and the rounds in them)
      const txt = a ? (a.mags !== undefined ? `<b>${a.loaded}</b><span>/${a.bare ? 'no mag' : a.cap}</span> <em>${a.mags ? `${a.mags} mag${a.mags === 1 ? '' : 's'} · ${a.reserve}` : 'no spare'}</em>` : `<b>${a.loaded}</b><span>/${a.cap}</span> <em>${a.reserve}</em>`) : '';
      this.set('wammo', e.weapon.lastElementChild as HTMLElement, txt + (s.weapon.action === 'reload' || s.weapon.action === 'magswap' ? ' <i>reloading</i>' : ''), 'html');
    } else this.toggle(e.weapon, 'show', false);

    if (s.heading !== null) {
      this.toggle(e.compass, 'show', true);
      const deg = ((s.heading % 360) + 360) % 360;
      // (moved only when it has moved a tenth of a pixel: written every frame, a still view restyled the page every frame)
      const x = `${(-deg * 4).toFixed(1)}|${this.compassMates.join(',')}`;
      if (this.last.compass !== x) {
        this.last.compass = x;
        this.drawCompass(deg);
      }
      this.toggle(e.bearing, 'show', s.bearing || !!s.clock);
      const said = [s.bearing ? `${String(Math.round(deg) % 360).padStart(3, '0')}°` : '', s.clock ?? ''].filter(Boolean).join('  ·  ');
      if (said) this.set('bearing', e.bearing, said);
    } else {
      this.toggle(e.compass, 'show', false);
      this.toggle(e.bearing, 'show', false);
    }

    if (s.progress) {
      this.toggle(e.progress, 'show', true);
      // (nothing under way yet: words and no bar)
      this.toggle(e.progress, 'idle', s.progress.t < 0);
      this.toggle(e.progress, 'hot', !!s.progress.hot);
      // (a figure before the words: the seconds of a fuse, large. Both are the game's own words, never a player's.)
      if (s.progress.figure !== undefined) this.set('plabel', e.progress.firstElementChild as HTMLElement, `<b>${s.progress.figure}<i>s</i></b><span>${s.progress.label}</span>`, 'html');
      else this.set('plabel', e.progress.firstElementChild as HTMLElement, s.progress.label);
      // (how much of the ring is filled: written only as it changes, a hundredth at a time)
      const off = Math.round(100 - Math.min(100, Math.max(0, s.progress.t) * 100));
      if (off !== this.ringOff) {
        this.ringOff = off;
        (e.progress.querySelector('.ring-fill') as SVGElement).style.strokeDashoffset = String(off);
      }
    } else {
      // (put off, or done: gone at once, and the next begins empty)
      this.toggle(e.progress, 'show', false);
      if (this.ringOff !== 100) (e.progress.querySelector('.ring-fill') as SVGElement).style.strokeDashoffset = String((this.ringOff = 100));
    }

    // (the beat of a body near death is the page's own animation, run by the card, and the flash of a hit is written
    // only as it changes: written every frame, it was a restyle and repaint of the page every frame, 2026-10-18)
    this.toggle(e.damage, 'low', v.health < 25);
    this.set('hurt', e.damage, Math.min(1, s.hurt * 0.9).toFixed(2), 'hurt');
    if (slow) {
      this.set('fps', e.fps, `${Math.round(s.fps)} fps`);
      this.set('net', e.net, this.netText + (s.ping !== null ? ` · ${s.ping} ms` : ''));
    }
    this.toggle(e.dead, 'show', s.dead);
    this.toggle(this.root, 'gone', s.dead);
    if (s.dead) this.set('dead', e.dead.querySelector('.dead-sub') as HTMLElement, s.deadText);
    // (at each death in ZONA a break, and where none was shown the death screen's own unit, filled once and kept for
    // every death after; none for VIP: src/ui/adsense.ts)
    if (s.dead && !this.deadAd && this.adsHere()) {
      this.deadAd = true;
      void adBreak('next', 'death').then((st) => {
        if (st === 'viewed' || st === 'dismissed' || this.adTried) return;
        this.adTried = true;
        void adBox(e.dead.querySelector('.dead-ad') as HTMLElement);
      });
    }
    if (!s.dead) this.deadAd = false;
  },
};
