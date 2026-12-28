// The pages about one player: what can be done to them, what they can be given, what they carry.
// (Methods of AdminUI cut out of admin-ui.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// AdminUI.prototype as the file loads. Nothing in them was changed but `this: AdminUI` said as the first parameter.)

import { ITEMS, tagOwner, tagClock, TAG_HOLD_MIN } from '../../sim/items';
import { KITS } from '../../sim/kits';
import { type CarryPower, CARRY_POWERS } from '../../sim/powers';
import type { ItemInstance } from '../../sim/items';
import { GIVE_KEPT, KIND, KINDS, POCKET_NAME, SLOT_NAME, el, given, icon, type Player, type AdminUI } from '../admin-ui';

export const playerMethods = {
  // ---------------------------------------------------------------- somebody else

  actions(this: AdminUI, p: Player): HTMLElement[] {
    const who = `#${p.id}`, admin = this.admin, why = () => (this.why.trim() ? ` ${this.why.trim()}` : '');
    const grid = el('div', 'adm-cards');
    if (admin) {
      grid.append(this.card('Body', 'heart',
        this.line(
          this.button('Heal', () => this.send(`/heal ${who}`), 'good', 'heart'),
          this.grave(`slay${p.id}`, 'Kill', () => this.send(`/slay ${who}`), 'skull'),
          this.button('What they carry', () => this.send(`/inv ${who}`), '', 'pack'),
        ),
        el('div', 'dim', 'What they carry is listed along the bottom.'),
      ));
      grid.append(this.carry(p));
    }
    const talk = () => {
      if (!this.words.trim()) return;
      this.send(`/msg ${who} ${this.words.trim()}`);
      this.words = '';
      this.draw(true);
    };
    grid.append(this.card('Say something to them', 'mail',
      this.input(this.words, `A message for ${p.name} alone. Enter sends it`, (v) => (this.words = v), 'wide', talk, 'message'),
      this.line(
        this.button('Send as a message', talk, '', 'mail'),
        this.button('Send as a warning', () => {
          this.send(`/warn ${who} ${this.words.trim() || 'keep to the rules'}`);
          this.words = '';
          this.draw(true);
        }, 'bad', 'warn'),
      ),
      el('div', 'dim', 'A warning is shown to them across the screen, and written down.'),
    ));
    grid.append(this.card('Discipline', 'kick',
      this.input(this.why, 'Why (they are shown this)', (v) => (this.why = v), 'wide'),
      this.line('Mute',
        p.muted ? this.button('Unmute', () => this.send(`/unmute ${who}`), 'good', 'sound') : this.button('10 min', () => this.send(`/mute ${who} 10`), '', 'mute'),
        ...(p.muted ? [] : [this.button('60 min', () => this.send(`/mute ${who} 60`), '', 'mute')]),
      ),
      // (the name and wallet fixed at their first cashed tag: server/pinned.ts)
      ...(p.pinned ? [this.line('Name and wallet', this.button('Let them change', () => this.send(`/unlock ${who}`), '', 'check'))] : []),
      // (putting somebody off the server asks once more, as a ban does: a slip of the hand is somebody's evening)
      this.line('Kick', this.grave(`kick${p.id}`, 'Kick off the server', () => this.send(`/kick ${who}${why()}`), 'kick')),
      this.line('Keep off', ...[5, 10, 30, 60].map((m) => this.grave(`out${m}_${p.id}`, `${m} min`, () => this.send(`/timeout ${who} ${m}${why()}`), 'clock'))),
      ...(admin ? [this.line('For good', this.grave(`ban${p.id}`, 'Ban: their game and their address', () => this.send(`/ban ${who}${why()}`), 'ban'))] : []),
    ));
    if (admin) {
      grid.append(this.card('Role', 'star',
        this.line(
          this.button('Make a mod', () => this.send(`/mod ${who}`), '', 'star'),
          this.grave(`adm${p.id}`, 'Make an admin', () => this.send(`/admin ${who}`), 'shield'),
          ...(p.role ? [this.grave(`demote${p.id}`, 'Take their role', () => this.send(`/demote ${who}`), 'x')] : []),
        ),
        el('div', 'dim', p.role ? `${p.name} is ${p.role === 'admin' ? 'an admin' : 'a mod'}.` : `${p.name} has no role.`),
      ));
      // (an admin's powers are another admin's to put on and off)
      if (p.role === 'admin') {
        const sw = (label: string, does: string, order: string, on: boolean | undefined, ic: string) => this.flip(label, does, on, () => this.send(`/${order} ${who} ${on ? 'off' : 'on'}`), ic);
        const theirs = el('div', 'adm-sws');
        theirs.append(
          sw('God mode', 'Nothing hurts them', 'god', p.god, 'shield'),
          sw('Vanish', 'Nobody but an admin sees them', 'vanish', p.hidden, 'ghost'),
          sw('Noclip', 'They fly, through anything', 'noclip', p.clip, 'fly'),
          sw('Void inventory', 'Nothing they carried is left on their body', 'voidinv', p.voidInv, 'trash'),
          sw('Void dog tag', 'No tag of theirs is left to cash in', 'voidtag', p.voidTag, 'trash'),
        );
        grid.append(this.card(`${p.name}'s powers`, 'bolt', theirs));
      }
    }
    return [grid];
  },

  // ---------------------------------------------------------------- what is carried, and fired

  /**
   * "Carry and ammunition" (2026-10-13: "admins should have infinite weight toggle", "reload mags button and no
   * ammo consumtion otpion ... intuitive"): the two powers that are about what is carried and the refill, together
   * in one card, each with what it does in a sentence. On one's own page, and on the page of whoever is picked: the
   * two switches are an admin's (another admin's are an admin's to put on and off, as the other powers are), and
   * the refill is for anybody. The words are the one list's (CARRY_POWERS), which the server answers in too.
   * @param p whoever is picked (null: oneself)
   */
  carry(this: AdminUI, p: Player | null): HTMLElement {
    const s = this.self, who = p ? ` #${p.id}` : '';
    const sw = (k: CarryPower, on: boolean | undefined, ic: string) => this.flip(CARRY_POWERS[k].label, p ? CARRY_POWERS[k].theirs : CARRY_POWERS[k].mine, on, () => this.send(`/${CARRY_POWERS[k].order}${who} ${on ? 'off' : 'on'}`), ic);
    const sws = el('div', 'adm-sws');
    // (beside "weightless", the inventory that never fills: 2026-10-13, "admins need an infinite inventory option")
    if (!p || p.role === 'admin') sws.append(sw('weightless', p ? p.weightless : s.weightless, 'weight'), sw('bottomless', p ? p.bottomless : s.bottomless, 'hold'), sw('endless', p ? p.endless : s.endless, 'rounds'));
    const fill = this.button(p ? `Refill ${p.name}’s magazines` : 'Refill my magazines', () => this.send(`/refill${who}`), 'good', 'refill');
    return this.card(p ? `${p.name}: carry and ammunition` : 'Carry and ammunition', 'rounds',
      ...(sws.childElementCount ? [sws] : []),
      this.line(fill),
      el('div', 'dim', `Refill: every magazine and every gun ${p ? 'they carry' : 'you carry'} is filled at once, wherever it is: in the hands, on the back, in the holster, in a pocket, in a pack, in a bag in a pack. A gun with no magazine in it is given its own.${p && p.role !== 'admin' ? ' (Weightless, the bottomless inventory and endless ammunition are an admin’s powers: they are not one.)' : ''}`),
      ...(sws.childElementCount ? [el('div', 'dim', `Bottomless inventory: the hold is on the inventory screen, under what is worn. Put off, what fits what ${p ? 'they wear' : 'you wear'} stays and the rest is put at ${p ? 'their' : 'your'} feet. It weighs what it weighs, unless weightless is on too.`)] : []),
    );
  },

  // ---------------------------------------------------------------- oneself

  me(this: AdminUI): HTMLElement[] {
    const s = this.self;
    const grid = el('div', 'adm-cards');
    // (the switches side by side where the card is wide enough for two of them)
    const powers = el('div', 'adm-sws');
    powers.append(
      this.flip('God mode', 'Nothing hurts you', s.god, () => this.send(`/god ${s.god ? 'off' : 'on'}`), 'shield'),
      this.flip('Vanish', 'Nobody but an admin sees you; the infected ignore you', s.hidden, () => this.send(`/vanish ${s.hidden ? 'off' : 'on'}`), 'ghost'),
      this.flip('Noclip', 'Fly, through anything', s.clip, () => this.send(`/noclip ${s.clip ? 'off' : 'on'}`), 'fly', 'N'),
      // (the owner, 2026-10-25: "as admin i want to build and upgrade instantly and spawn anything i want")
      this.flip('Creative', 'Build, upgrade, mend and make for nothing and at once, no bench or blueprint asked', !!s.creative, () => this.send(`/creative ${s.creative ? 'off' : 'on'}`), 'bolt'),
      this.flip('Free camera', 'The view leaves your body (H brings the body to it)', s.freecam, () => {
        this.act.freecam(!s.freecam);
        this.act.close();
      }, 'camera', 'K'),
      this.flip('Night vision', 'It is day, for you alone, in the bunker too', s.night, () => this.act.night(!s.night), 'sun'),
      this.espList(),
      this.animalReach(),
    );
    grid.append(this.card('Powers', 'bolt', powers,
      el('div', 'dim', 'Flying, and in the free camera: W A S D, Space up, Ctrl down, Shift fast, Alt slow. No tag is cashed in while god mode, vanish or noclip is on. God mode is proof against the gas as well.'),
    ));
    // (under the powers, the ones that are about what is carried, and the refill)
    if (this.admin) grid.append(this.carry(null));
    const coords = el('div', 'adm-line');
    const jump = () => {
      const [x, z] = this.where.map(Number);
      if (this.where.every((v) => v.trim() !== '') && Number.isFinite(x) && Number.isFinite(z)) this.send(`/tp ${x} ${z}`);
    };
    coords.append(el('span', 'adm-label', 'To'), this.input(this.where[0], 'x', (v) => (this.where[0] = v), 'num', jump), this.input(this.where[1], 'z', (v) => (this.where[1] = v), 'num', jump), this.button('Go', jump, '', 'goto'));
    const places = el('div', 'adm-travel');
    const group = (id: string, title: string, list: typeof this.places, ic: string) => {
      if (!list.length) return;
      const open = this.openPlaces.has(id);
      const head = this.button(title, () => {
        if (open) this.openPlaces.delete(id);
        else this.openPlaces.add(id);
        this.draw(true);
      }, `fold${open ? ' on' : ''}`, open ? 'down' : 'right');
      head.append(el('em', '', String(list.length)));
      places.append(head);
      if (!open) return;
      const g = el('div', 'adm-places');
      for (const p of list) g.append(this.button(p.name, () => this.send(`/tp ${Math.round(p.x)} ${Math.round(p.z)}`), 'place', ic));
      places.append(g);
    };
    group('places', 'Places', this.places.filter((p) => p.kind !== 'spawn'), 'pin');
    group('starts', 'Starts: where new survivors drop in', this.places.filter((p) => p.kind === 'spawn'), 'flag');
    grid.append(this.card(`Travel   (you are at ${Math.round(s.x)}, ${Math.round(s.z)})`, 'map',
      this.button('Open the map, and right-click where to go', () => this.act.map(), 'wide', 'map'),
      places,
      coords,
      el('div', 'dim', 'To a player, or a player to you: pick them on the left. You are set down on top of whatever is there: noclip goes inside.'),
    ));
    grid.append(this.card('Your body', 'heart',
      this.line(this.button('Heal me', () => this.send('/heal'), 'good', 'heart'), this.grave('die', 'Kill me', () => this.send('/die'), 'skull')),
      this.flip('Void inventory when you die', 'Nothing you carried is left on your body', s.voidInv, () => this.send(`/voidinv ${s.voidInv ? 'off' : 'on'}`), 'trash'),
      this.flip('Void dog tag when you die', 'No tag of yours is left to be cashed in', s.voidTag, () => this.send(`/voidtag ${s.voidTag ? 'off' : 'on'}`), 'trash'),
    ));
    // the colour of the word ADMIN before this admin's name in the chat: the rainbow, or one of their own
    const tag = el('div', 'adm-line');
    const off = s.tint === 'off';
    const sample = el('span', `adm-tag${s.tint ? '' : ' rgb'}${off ? ' off' : ''}`, '[ADMIN]');
    if (s.tint && !off) sample.style.color = s.tint;
    const colour = el('input', 'adm-colour');
    colour.type = 'color';
    colour.value = s.tint && !off ? s.tint : '#c8a8ff';
    colour.title = 'Any other colour';
    colour.setAttribute('aria-label', 'Any other colour for the tag');
    colour.dataset.k = 'i:tag colour';
    colour.onchange = () => this.act.tint(colour.value);
    // (no tag at all: read as anybody is where everybody talks; the staff channel still says who is who)
    tag.append(sample, this.button('No tag', () => this.act.tint(off ? null : 'off'), off ? 'on' : '', 'x'), this.button('RGB', () => this.act.tint(null), s.tint ? '' : 'on'),
      ...['#ff5a4d', '#ffb02e', '#ffe45c', '#5fe36b', '#35d6ff', '#6f8cff', '#c97bff', '#ffffff'].map((c) => {
        const b = this.button('', () => this.act.tint(c), `swatch${s.tint === c ? ' on' : ''}`);
        b.style.background = c;
        b.title = c;
        b.setAttribute('aria-label', `Tag colour ${c}`);
        b.dataset.k = `swatch:${c}`;
        return b;
      }), colour);
    grid.append(this.card('Your tag in the chat', 'star', tag, el('div', 'dim', 'The colour of the word ADMIN before your name, or no tag at all. In the staff channel (Tab, in the chat box) you are always named as what you are.')));
    return [grid];
  },

  // ---------------------------------------------------------------- things to give

  /** the line that says who a thing goes to: on every page that gives anything */
  forWhom(this: AdminUI, p: Player, what: string) {
    const b = el('div', 'adm-for');
    b.append(icon('goto'), el('span', '', what), this.face(p), el('b', '', this.mine ? 'you' : `#${p.id} ${p.name}`), el('span', 'dim', this.mine ? '(pick a player on the left to give to them instead)' : '(pick yourself on the left to give to you instead)'));
    return b;
  },

  items(this: AdminUI, p: Player): HTMLElement[] {
    const { all, count: counts } = given();
    const tools = el('div', 'adm-tools');
    const find = el('div', 'adm-find wide');
    find.append(icon('search'), this.input(this.thing, 'Find a thing by its name', (v) => {
      this.thing = v;
      this.filterItems();
    }));
    const amount = el('div', 'adm-seg');
    amount.append(el('span', 'adm-label', 'How many'));
    for (const n of [1, 5, 10, 30]) amount.append(this.button(String(n), () => {
      this.count = n;
      this.draw(true);
    }, this.count === n ? 'on' : ''));
    const fed = el('button', `adm-check${this.fed ? ' on' : ''}`);
    fed.type = 'button';
    fed.dataset.k = 'fed';
    fed.setAttribute('aria-pressed', String(this.fed));
    fed.append(icon(this.fed ? 'check' : 'x'), el('span', '', 'A gun comes with magazines and rounds'));
    fed.onclick = () => {
      this.fed = !this.fed;
      this.draw(true);
    };
    // Where it goes: a switch of two, into the inventory unless this admin chose the ground, and kept as they left
    // it. Every tile, and the line over them, says which it will do.
    const ground = this.giveTo === 'ground', whose = this.mine ? 'your' : 'their';
    const where = el('div', 'adm-seg adm-where');
    where.setAttribute('role', 'radiogroup');
    where.setAttribute('aria-label', 'Where a thing given goes');
    const way = (id: 'inventory' | 'ground', label: string, ic: string) => {
      const b = this.button(label, () => {
        this.giveTo = id;
        try {
          localStorage.setItem(GIVE_KEPT, id);
        } catch {
          /* a browser that keeps nothing: it lasts as long as the page does */
        }
        this.draw(true);
      }, this.giveTo === id ? 'on' : '', ic);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(this.giveTo === id));
      b.dataset.k = `give-to:${id}`;
      return b;
    };
    where.append(way('inventory', 'Into inventory', 'pack'), way('ground', `At ${whose} feet`, 'down'));
    tools.append(find, amount, where, fed);
    const goes = el('div', 'dim', ground ? `A thing clicked is put on the ground at ${whose} feet, as /give with the word ground does.` : `A thing clicked goes into ${whose} inventory: onto the body where there is a free place for it, then into pockets, vest and pack. What finds no room lies at ${whose} feet${this.mine && this.self.bottomless ? ' (none will: your bottomless inventory is on)' : ''}.`);
    const kinds = el('div', 'adm-kinds');
    const count = (k: string) => counts[k] ?? 0;
    kinds.append(this.button(`All  ${all.length}`, () => {
      this.kind = '';
      this.draw(true);
    }, this.kind ? '' : 'on'), ...KINDS.filter((k) => count(k)).map((k) => this.button(`${k}  ${count(k)}`, () => {
      this.kind = k;
      this.draw(true);
    }, this.kind === k ? 'on' : '')));
    const grid = el('div', 'adm-grid');
    for (const d of all) {
      const kind = KIND[d.category] ?? 'Other';
      if (this.kind && kind !== this.kind) continue;
      const t = el('button', 'adm-item');
      t.type = 'button';
      t.dataset.k = `give:${d.id}`;
      t.dataset.find = `${d.name} ${d.id} ${kind}`.toLowerCase();
      t.title = `${d.name}  (${d.id})${d.stack ? `  ·  piles of ${d.stack}` : ''}  ·  ${ground ? `at ${whose} feet` : `into ${whose} inventory`}`;
      const pic = this.pictures[d.id];
      if (pic) {
        const img = el('img');
        img.loading = 'lazy';
        img.draggable = false;
        img.src = pic;
        img.alt = '';
        t.append(img);
      } else t.append(icon('box', 'huge'));
      t.append(el('span', '', d.name));
      t.onclick = () => {
        // (the word that puts it at their feet; with no word, the server puts it into their inventory)
        const n = Math.max(1, this.count), to = `${this.ref}${ground ? ' ground' : ''}`;
        this.send(`/give ${d.id} ${n}${to}`);
        // (a gun, and what it is fed with: two of its magazines and a pile of its rounds)
        if (this.fed && d.weapon) {
          if (d.weapon.mag) this.send(`/give ${d.weapon.mag} ${2 * n}${to}`);
          if (d.weapon.ammo) this.send(`/give ${d.weapon.ammo} ${ITEMS[d.weapon.ammo]?.stack ?? 30}${to}`);
        }
        t.classList.remove('did');
        void t.offsetWidth;
        t.classList.add('did');
      };
      grid.append(t);
    }
    window.setTimeout(() => this.filterItems(), 0);
    return [this.forWhom(p, ground ? 'Click a thing to put it at the feet of' : 'Click a thing to put it into the inventory of'), tools, goes, kinds, grid];
  },

  filterItems(this: AdminUI) {
    const f = this.thing.toLowerCase().trim();
    for (const r of this.body.querySelectorAll<HTMLElement>('.adm-item')) r.style.display = !f || (r.dataset.find ?? '').includes(f) ? '' : 'none';
  },

  kits(this: AdminUI, p: Player): HTMLElement[] {
    const kit = (k: (typeof KITS)[number]) => {
      const c = el('div', 'adm-kit');
      const strip = el('div', 'adm-strip');
      for (const id of [...new Set(k.things.map((t) => t.id))].slice(0, 12)) {
        const pic = this.pictures[id];
        if (!pic) continue;
        const img = el('img');
        img.src = pic;
        img.alt = '';
        img.title = ITEMS[id]?.name ?? id;
        img.draggable = false;
        strip.append(img);
      }
      const b = this.button(`${k.adds ? 'Add' : 'Give'} ${k.name} to ${this.mine ? 'me' : p.name}`, () => this.send(`/kit ${k.id}${this.ref}`), 'good wide', 'pack');
      c.append(el('b', '', k.name), el('small', k.adds ? 'adds' : '', k.adds ? 'Added to what is carried' : 'Takes the place of everything carried and worn'), el('p', '', k.does), strip, b);
      return c;
    };
    // (Those that take the place of everything, and apart from them what is only added: one click on "Supplies" after a
    // kit left both in the pockets, and read as a kit that had not taken the last one's place.)
    const sets = el('div', 'adm-kits'), adds = el('div', 'adm-kits');
    sets.append(...KITS.filter((k) => !k.adds).map(kit));
    adds.append(...KITS.filter((k) => k.adds).map(kit));
    const none = this.line(this.grave('clear', `Empty everything ${this.mine ? 'I carry' : `${p.name} carries`}`, () => this.send(`/clear${this.ref}`), 'trash'), el('span', 'dim', 'Pockets, packs, what is worn and what is held: all of it gone. Dog tags are kept.'));
    // (and beside the kits, what keeps one going: every magazine and gun of it full again)
    const again = this.line(this.button(this.mine ? 'Refill my magazines' : `Refill ${p.name}’s magazines`, () => this.send(`/refill${this.ref}`), 'good', 'refill'), el('span', 'dim', 'Every magazine and every gun carried is filled, wherever it is. Nothing else is touched.'));
    return [this.forWhom(p, 'A kit, in one click, for'), el('div', 'adm-h', 'Sets: each takes the place of everything carried and worn'), sets, el('div', 'dim', 'Clicked again, it is the same kit made new. Dog tags are kept. What finds no room is put at the feet.'),
      el('div', 'adm-h', 'Added to what is carried'), adds, el('div', 'adm-h', 'Magazines and guns, filled'), again, el('div', 'adm-h', 'Nothing at all'), none];
  },

  // ---------------------------------------------------------------- what somebody carries

  /** Everything somebody has on them, thing by thing, as the server last had it from their game: worn, slung, in each pocket, and in whatever is in those. A thing hovered over has a bin on it. */
  carried(this: AdminUI, p: Player): HTMLElement[] {
    const who = this.target, m = this.pockets?.id === who ? this.pockets : null;
    // (asked for when the tab is opened on somebody, and again whenever it is opened on them after a few seconds)
    if (!m || Date.now() - this.pocketsAsked > 4000) {
      this.pocketsAsked = Date.now();
      this.act.order(`/pockets${this.ref}`);
    }
    const head = this.line(this.button('Look again', () => {
      this.pocketsAsked = Date.now();
      this.act.order(`/pockets${this.ref}`);
    }, '', 'eye'), this.grave('clear', 'Empty everything', () => {
      this.send(`/clear${this.ref}`);
      window.setTimeout(() => this.act.order(`/pockets${this.ref}`), 900);
    }, 'trash'), el('span', 'dim', 'What their game last told the server. Point at a thing and press the bin to take it away for good.'));
    if (!m) return [this.forWhom(p, 'Everything carried by'), head, el('div', 'adm-empty', 'Asking the server…')];
    if (!m.inv) return [this.forWhom(p, 'Everything carried by'), head, el('div', 'adm-empty', 'The server has not been told what they carry yet.')];
    const tile = (it: ItemInstance, where: string) => {
      const d = ITEMS[it.id], t = el('div', 'adm-item adm-held');
      const count = d?.stack && it.qty > 1 ? `×${it.qty}` : it.loaded !== undefined ? `${it.loaded} in it` : it.rounds !== undefined ? `${it.rounds} rounds` : '';
      // (a dog tag: whose it is, and how long before it cashes in, by what their game last said: 2026-10-14, the owner,
      // "as admin when im investigating a players inventory and i hover my mouse over a dogtag ... i should see the
      // timer on it for that tag, and who's tag it is (owner)")
      const tag = it.id === 'dogtag' ? `  ·  ${tagOwner(it)}'s  ·  ${tagOwner(it) === p.name ? 'their own: never cashed in' : it.holder ? `cashes in in ${tagClock(it)}` : `not counting (cashes in after ${TAG_HOLD_MIN} min carried)`}` : '';
      t.title = `${d?.name ?? it.id}${tag}${count ? `  ·  ${count}` : ''}${it.mods?.length ? `  ·  ${it.mods.map((x) => ITEMS[x]?.name ?? x).join(', ')}` : ''}  ·  ${where}`;
      const pic = this.pictures[it.id];
      if (pic) {
        const img = el('img');
        img.draggable = false;
        img.src = pic;
        img.alt = '';
        t.append(img);
      } else t.append(icon('box', 'huge'));
      t.append(el('span', '', d?.name ?? it.id));
      if (count) t.append(el('i', 'adm-qty', count));
      const bin = el('button', 'adm-bin');
      bin.type = 'button';
      bin.dataset.k = `bin:${it.uid}`;
      bin.setAttribute('aria-label', `Take the ${d?.name ?? it.id} away`);
      bin.title = `Take the ${d?.name ?? it.id} away`;
      bin.append(icon('trash'));
      bin.onclick = () => {
        t.classList.add('going');
        this.act.order(`/trash #${who} ${it.uid}`);
      };
      t.append(bin);
      return t;
    };
    /** a thing, and under it whatever is in it */
    const out: HTMLElement[] = [];
    const group = (title: string, items: ItemInstance[], note = '') => {
      if (!items.length) return;
      const g = el('div', 'adm-pocket'), grid = el('div', 'adm-grid held');
      g.append(el('div', 'adm-h', `${title}  ·  ${items.length}${note ? `  ·  ${note}` : ''}`), grid);
      for (const it of items) grid.append(tile(it, title));
      out.push(g);
    };
    const slots = Object.entries(m.inv.slots).filter(([, it]) => it) as [string, ItemInstance][];
    group('Worn, slung and held', slots.map(([, it]) => it), slots.map(([k]) => SLOT_NAME[k] ?? k).filter((v, i, all) => all.indexOf(v) === i).join(', '));
    for (const [, it] of slots) if (it.cargo?.length) group(`In the ${(ITEMS[it.id]?.name ?? it.id).toLowerCase()}`, it.cargo.map((q) => q.item));
    for (const c of m.inv.containers) {
      group(POCKET_NAME[String(c.id)] ?? String(c.id), c.items);
      for (const it of c.items) if (it.cargo?.length) group(`In the ${(ITEMS[it.id]?.name ?? it.id).toLowerCase()}`, it.cargo.map((q) => q.item));
    }
    if (!out.length) out.push(el('div', 'adm-empty', 'Nothing at all.'));
    const list = el('div', 'adm-pockets');
    list.append(...out);
    return [this.forWhom(p, 'Everything carried by'), head, list];
  },
};
