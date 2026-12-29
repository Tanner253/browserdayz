// The pages about everything else: entities, the server, everybody who ever played, reports, bans, roles.
// (Methods of AdminUI cut out of admin-ui.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// AdminUI.prototype as the file loads. Nothing in them was changed but `this: AdminUI` said as the first parameter.)

import { ENTITIES } from '../../net/orders';
import { shown } from '../../core/keys';
import { COUNTS, CULL, ENTITY_ICON, el, icon, type AdminUI } from '../admin-ui';
import { type Spot, viewUrl } from '../../game/spot';

/** a line of the feedback that was pinned with F9 to what its player saw (server/feedback.ts) */
type NoteRow = { n: number; from: string; text: string; pic?: boolean; pin: Spot & { when: string } };

export const pagesMethods = {
  // ---------------------------------------------------------------- what stands in the world

  /**
   * Cars and the infected: put in the world, and taken out of it (2026-10-13: "add more admin tools that might be
   * useful like spawn entities like cars and zombies and future entities would go here etc, make sure delete car is
   * on there"). A tile for every row of ENTITIES in src/net/orders.ts, the animals one between them: a kind of thing
   * added there is here by itself.
   */
  entities(this: AdminUI): HTMLElement[] {
    const st = this.lists.stats, look = this.looked, there = this.spawnAt === 'look' && !!look;
    const num = (v: number) => (Math.round(v * 10) / 10).toString();
    // (at what the view is on: with its height where that is level, and without it a pace short of a wall or a slope)
    const at = there && look ? (look.flat ? ` ${num(look.x)} ${num(look.y)} ${num(look.z)}` : ` ${num(look.x)} ${num(look.z)}`) : '';

    const where = el('div', 'adm-choice');
    const choose =(id: 'front' | 'look', label: string, ic: string) => this.button(label, () => {
      this.spawnAt = id;
      if (id === 'look') this.looked = this.act.look();
      this.draw(true);
    }, this.spawnAt === id ? 'on' : '', ic);
    where.append(choose('front', 'A few steps in front of me', 'user'), choose('look', 'Where I am looking', 'target'));
    const seen = el('div', 'adm-look');
    seen.append(icon('eye'), el('span', '', look ? `You are looking at ${look.what}, ${Math.round(look.dist)} m away, at ${Math.round(look.x)}, ${Math.round(look.z)}.` : 'Nothing within 300 metres is in the middle of your view.'));
    const again = this.button('Look again', () => {
      this.looked = this.act.look();
      this.draw(true);
    }, 'small', 'eye');
    again.title = 'Ask again what is in the middle of your view';
    seen.append(again);
    const placing = this.card('Where a new thing is put', 'pin', where, seen,
      el('div', 'dim', this.spawnAt === 'look' && !look ? 'Nothing is in the middle of your view: a new thing is put in front of you instead.' : 'What you are looking at is whatever is in the middle of your view, behind this window: shut it, look, and open it again to change that.'));

    const tiles = el('div', 'adm-ents');
    // (the animals one tile, the kind picked from a list: "make the animal spawns a dropdown option so we dont need a
    // panel for every single animal entity", 2026-10-24)
    const beasts = ENTITIES.filter((e) => e.kind === 'animal'), beast = beasts.find((e) => e.id === this.spawnBeast) ?? beasts[0];
    for (const row of ENTITIES) {
      if (row.kind === 'animal' && row !== beasts[0]) continue;
      const e = row.kind === 'animal' ? beast : row;
      const n = Math.min(this.spawnN[e.id] ?? 1, e.most), t = el('div', 'adm-ent');
      const text = el('div', 'adm-ent-text');
      if (e.kind === 'animal') {
        const pick = el('select', 'adm-pick');
        for (const b of beasts) pick.append(Object.assign(document.createElement('option'), { value: b.id, textContent: b.name, selected: b === e }));
        pick.dataset.k = 'beast';
        pick.onchange = () => {
          this.spawnBeast = pick.value;
          this.draw(true);
        };
        text.append(pick, el('small', '', e.does));
      } else text.append(el('b', '', e.name), el('small', '', e.does));
      const many = el('div', 'adm-seg');
      many.append(el('span', 'adm-label', 'How many'));
      for (const c of [...new Set([...COUNTS.filter((v) => v < e.most), e.most])]) {
        const b = this.button(String(c), () => {
          this.spawnN[e.id] = c;
          this.draw(true);
        }, n === c ? 'on' : '');
        b.dataset.k = `n:${e.id}:${c}`;
        many.append(b);
      }
      const go = this.button(`Spawn ${n > 1 ? `${n} ` : ''}${there ? 'where I am looking' : 'in front of me'}`, () => this.send(`/spawn ${e.id} ${n}${at}`), 'good wide', ENTITY_ICON[e.kind]);
      go.dataset.k = `spawn:${e.id}`;
      t.append(icon(ENTITY_ICON[e.kind], 'huge'), text, many, go);
      tiles.append(t);
    }

    const car = look?.car;
    const away = this.card('Take out of the world', 'trash',
      this.line('Cars',
        car !== undefined ? this.grave(`delcar${car}`, `Delete the car I am looking at  (number ${car})`, () => {
          this.send(`/delcar ${car}`);
          // (and what is behind it is looked at, once it has gone)
          window.setTimeout(() => {
            this.looked = this.act.look();
            if (this.isOpen) this.draw();
          }, 900);
        }, 'target') : this.off('The car I am looking at', 'You are not looking at a car. Shut this window, look at one, and open it again', 'target'),
        this.grave('delcar', 'Delete the car nearest me', () => this.send('/delcar'), 'car'),
        this.grave('wrecks', `Clear every burned-out car${st?.wrecks ? `  (${st.wrecks})` : ''}`, () => this.send('/wrecks'), 'trash'),
      ),
      this.line('Infected', el('span', '', 'Put down those within'), ...CULL.map((m) => this.grave(`delz${m}`, `${m} m`, () => this.send(`/delz ${m}`), 'infected')), el('span', '', 'of me')),
      // (2026-10-23: "admin needs a way to get rid of corpses ... and a way to delete corpses in bulk like the kill zombies in bulk vicinity control")
      this.line('Bodies',
        look?.body !== undefined ? this.grave(`delbody:${look.body}`, `Delete ${look.what}`, () => {
          this.send(`/delbody ${look.body}`);
          window.setTimeout(() => {
            this.looked = this.act.look();
            if (this.isOpen) this.draw();
          }, 900);
        }, 'target') : this.off('The body I am looking at', 'You are not looking at a body. Shut this window, look at one, and open it again', 'target'),
        this.grave('delbody', 'Delete the body nearest me', () => this.send('/delbody'), 'skull'),
      ),
      this.line('', el('span', '', 'Delete the bodies within'), ...CULL.map((m) => this.grave(`delbodies${m}`, `${m} m`, () => this.send(`/delbodies ${m}`), 'skull')), el('span', '', 'of me')),
      // (2026-10-24: "the delete key is not working on it and i cant desapawn it in the menu")
      this.line('Animals',
        look?.animal !== undefined ? this.grave(`delanimal:${look.animal}`, `Take away ${look.what}`, () => {
          this.send(`/del animal ${look.animal}`);
          window.setTimeout(() => {
            this.looked = this.act.look();
            if (this.isOpen) this.draw();
          }, 1400);
        }, 'target') : this.off('The animal I am looking at', 'You are not looking at an animal. Shut this window, look at one, and open it again', 'target'),
        el('span', '', 'Those within'), ...CULL.map((m) => this.grave(`delanimals${m}`, `${m} m`, () => this.send(`/delanimals ${m}`), 'animal')), el('span', '', 'of me'),
      ),
      el('div', 'dim', 'Nobody can be sitting in a car that is deleted. The infected lie where they fall, as any do, and those that lived there come back in their time. A body goes with whatever is on it: a player’s, or one of the infected’s. An animal taken away is gone at once, alive or dead; a herd of the map has another in its time. While you play, the Delete key takes away whatever you are looking at: a thing on the ground, a body, a stash, a car, one of the infected, an animal.'),
    );

    const counts = el('div', 'adm-tiles');
    const tile = (v: string | number, label: string, ic: string) => {
      const t = el('div', 'adm-tile');
      t.append(icon(ic), el('b', '', String(v)), el('span', '', label));
      counts.append(t);
    };
    if (st?.cars !== undefined) {
      tile(st.cars - (st.wrecks ?? 0), 'cars standing', 'car');
      tile(st.wrecks ?? 0, 'burned out', 'trash');
    }
    if (st?.infected !== undefined) tile(st.infected, 'infected on their feet', 'infected');
    if (st) tile(st.loot, 'things lying', 'box');
    const grid = el('div', 'adm-cards');
    grid.append(away);
    if (counts.childElementCount) grid.append(this.card('What stands in the world now', 'server', counts));
    return [placing, el('div', 'adm-h', 'Spawn: one press puts it in the world, for everybody'), tiles, grid];
  },

  // ---------------------------------------------------------------- the server's own pages

  server(this: AdminUI): HTMLElement[] {
    const st = this.lists.stats;
    const tell = () => {
      if (!this.toAll.trim()) return;
      this.send(`/say ${this.toAll.trim()}`);
      this.toAll = '';
      this.draw(true);
    };
    const grid = el('div', 'adm-cards');
    if (this.admin) {
      grid.append(this.card('A word to everybody', 'megaphone',
        this.input(this.toAll, 'Shown across everybody’s screen, and in the chat. Enter sends it', (v) => (this.toAll = v), 'wide', tell),
        this.line(this.button('Say it to everybody', tell, 'good', 'megaphone')),
        el('div', 'dim', 'A word to one player alone: pick them on the left.'),
      ));
      const warn = (secs: number) => this.button(`${secs < 120 ? `${secs} s` : `${secs / 60} min`}`, () => this.send(`/restart ${secs}${this.restartWhy.trim() ? ` ${this.restartWhy.trim()}` : ''}`), 'bad', 'clock');
      grid.append(this.card('Warn of a restart', 'warn',
        this.input(this.restartWhy, 'Why (it is the second line of the banner)', (v) => (this.restartWhy = v), 'wide'),
        this.line('Restarting in', warn(30), warn(60), warn(300)),
        el('div', 'dim', 'A banner across everybody’s screen, counting down. It only says so: nothing is restarted by it. (An update that restarts the server says so by itself.)'),
      ));
      // (a head admin's alone, and the server asks so too: the owner, 2026-10-26, "As admin I should be able to trigger a restart from the panel (head admins only)")
      if (this.self.top) {
        const reboot = () => {
          const why = this.restartWhy.trim();
          if (!window.confirm(`Restart the server now? Everybody is told${why ? ` "${why}"` : ''} and counted down for 30 seconds; everything is kept first.`)) return;
          this.send(`/reboot 30${why ? ` ${why}` : ''}`);
        };
        grid.append(this.card('Restart the server', 'clock',
          this.line(this.button('Restart in 30 s', reboot, 'bad', 'clock')),
          el('div', 'dim', 'It restarts: everybody is told, with the reason above, and counted down; everything kept is written as before an update, and then the server starts again. If what is kept cannot be written, it does not restart.'),
        ));
      }
    }
    const tiles = el('div', 'adm-tiles');
    const tile = (n: string | number, label: string, ic: string) => {
      const t = el('div', 'adm-tile');
      t.append(icon(ic), el('b', '', String(n)), el('span', '', label));
      tiles.append(t);
    };
    tile(this.lists.players.length, 'online', 'user');
    if (st) {
      if (st.today) tile(st.today, 'played today', 'eye');
      if (st.week) tile(st.week.players, `this week, ${st.week.fresh} new`, 'eye');
      if (st.month) tile(st.month.players, `in 30 days, ${st.month.fresh} new`, 'eye');
      tile(st.asleep, 'bodies left', 'moon');
      tile(st.up < 120 ? `${st.up} m` : `${Math.round(st.up / 60)} h`, 'running', 'clock');
      tile(st.loot, 'things lying', 'box');
      tile(st.stashes, 'stashes', 'pack');
      tile(st.kept, 'characters kept', 'user');
    }
    grid.append(this.card('What the server is doing', 'server', tiles,
      this.line('Cheat checks', el('b', '', this.lists.checks || '?'), this.button('Who has been flagged', () => this.send('/flagged'), '', 'flag'), this.button('Who left lately', () => this.send('/recent'), '', 'clock'), this.button('Reports', () => this.send('/reports'), '', 'flag')),
      el('div', 'dim', 'What these find is listed along the bottom.'),
    ));
    // (the last seven days' visitors, how far each got: server/came.ts)
    if (st?.came?.steps[0]) {
      const [opened, ...rest] = st.came.steps, share = (n: number, of: number) => `${Math.round((100 * n) / Math.max(1, of))}%`, starts = st.came.waits.reduce((a, b) => a + b, 0);
      const far = el('div', 'adm-tiles'), one = (n: number, label: string) => {
        const t = el('div', 'adm-tile');
        t.append(icon('eye'), el('b', '', String(n)), el('span', '', label));
        far.append(t);
      };
      one(opened, 'opened the page');
      for (const [k, label] of ['saw the menu', 'pressed Deploy', 'stood in the world', 'stayed 5 minutes'].entries()) one(rest[k], `${label}, ${share(rest[k], opened)}`);
      grid.append(this.card('Where visitors stop, the last 7 days', 'eye', far,
        el('div', 'dim', `How long the start took them: ${['under 10 s', '10 to 20 s', '20 to 40 s', '40 to 80 s', 'longer'].map((w, k) => `${w} ${share(st.came!.waits[k], starts)}`).join(', ')}.`)));
    }
    const keys = el('div', 'adm-keys');
    const key = (k: string, does: string) => {
      const r = el('div');
      r.append(el('kbd', '', k), el('span', '', does));
      keys.append(r);
    };
    key(shown('Backquote'), 'This panel');
    key('/', 'An order, typed: they are listed as you type');
    if (this.admin) {
      key('N', 'Noclip, on and off');
      key('K', 'The free camera, on and off');
      key('H', 'In the free camera: bring your body to the view');
      key('Del', 'Take away the thing you are looking at: a thing on the ground, a body, a buried stash, a car, one of the infected');
      key('M', 'The map: everybody is a dot on it, moving as they move. Click a dot for what can be done, right-click a place to go there');
    }
    key('Tab', 'In this window: from one button to the next (Shift and Tab, back). Enter presses it');
    grid.append(this.card('Keys', 'keys', keys));
    return [grid];
  },

  /** everybody who has played in the last 90 days, on or not, found by a name or a device, and banned from here (server/roster.ts) */
  people(this: AdminUI): HTMLElement[] {
    const find = el('div', 'adm-find');
    find.append(icon('search'), this.input(this.findAll, 'Find anybody who has played: a name, or dev:xxxxxxxx', (v) => {
      this.findAll = v;
      window.clearTimeout(this.findT);
      this.findT = window.setTimeout(() => this.search(), 400);
    }, '', () => this.search(), 'find-all'), this.button('Search', () => this.search(), 'small', 'search'));
    const list = el('div', 'adm-table people'), q = this.findAll.trim(), got = this.found && this.found.q === this.searched ? this.found.rows : null;
    if (q.length < 2) list.append(el('div', 'adm-none', 'Two or more letters of a name, or dev: and a device: anybody who has played in the last 90 days, on or not.'));
    else if (!got) list.append(el('div', 'adm-none', this.searched ? 'Looking…' : 'Press Enter or Search.'));
    else if (!got.length) list.append(el('div', 'adm-none', `Nobody who has played lately went by "${q}".`));
    else {
      const head = el('div', 'adm-tr head');
      for (const h of ['Names', 'Last on', 'Device', '']) head.append(el('span', '', h));
      list.append(head);
      for (const p of got) {
        const r = el('div', 'adm-tr');
        const last = p.on ? 'playing now' : p.mins < 60 ? `${p.mins} min ago` : p.mins < 2880 ? `${Math.round(p.mins / 60)} h ago` : `${Math.round(p.mins / 1440)} days ago`;
        for (const c of [p.names.join(' / '), last, p.dev ? `dev:${p.dev}` : '']) {
          const cell = el('span', '', c);
          cell.title = c;
          r.append(cell);
        }
        // (by the start of their key's hash, never by a name: a name could be somebody else's on now)
        r.append(p.banned ? el('span', 'adm-none', 'Banned') : this.grave(`ban:${p.ref}`, 'Ban', () => {
          this.send(`/ban k:${p.ref}`);
          // (and the search again, so that the row says Banned)
          window.setTimeout(() => this.search(), 900);
        }, 'ban'));
        list.append(r);
      }
    }
    return [find, list];
  },

  /** what comes with a note a player pinned with F9: where and what, its picture when asked for, and the way to whoever mends it */
  noteParts(this: AdminUI, s: NoteRow): HTMLElement {
    const box = el('div', 'adm-note'), v = s.pin.view, jpg = this.notePics.get(s.n);
    box.append(el('pre', 'adm-proof', [`at ${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)}`, ...Object.entries(s.pin.about).filter(([, t]) => t).map(([k, t]) => `${k}: ${t}`)].join('\n')));
    if (jpg) {
      const img = document.createElement('img');
      img.src = `data:image/jpeg;base64,${jpg}`;
      box.append(img);
    } else if (jpg === null) box.append(el('small', '', 'Its picture is no longer kept.'));
    else if (s.pic) box.append(this.button('See the picture', () => this.act.picture(s.n), 'small', 'search'));
    box.append(this.button('Go there', () => this.act.order(`/tp ${v.x.toFixed(0)} ${v.z.toFixed(0)}`), 'small', 'search'));
    // (into progress/pins on the owner's own computer, where the notes pinned there are: their local copy keeps it, server/index.ts)
    const copy = this.button('Copy to my computer', async () => {
      const post = async (to: string, body: BodyInit) => (await (await fetch(`http://localhost:8080/pin${to}`, { method: 'POST', body })).json()) as { n?: number };
      try {
        const { n } = await post('', JSON.stringify({ note: `${s.from}: ${s.text}`, ...s.pin, mark: [0.5, 0.5], url: viewUrl(s.pin) }));
        if (jpg) await post(`?n=${n}`, Uint8Array.from(atob(jpg), (c) => c.charCodeAt(0)));
        copy.textContent = `Pinned as ${n}`;
      } catch {
        copy.textContent = 'The local copy is not running';
      }
    }, 'small', 'search');
    box.append(copy);
    return box;
  },

  /** the reports from the death screen, newest first, each with how that death went (server/reports.ts) */
  reportsList(this: AdminUI): HTMLElement[] {
    const got = this.lists.reports ?? [], list = el('div', 'adm-table reports'), said = el('div', 'adm-table reports');
    const ago = (mins: number) => (mins < 60 ? `${mins} min ago` : mins < 2880 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} days ago`);
    // (what players have said from the menu's Feedback, above them: server/feedback.ts)
    for (const s of this.lists.feedback ?? []) {
      const row = el('div', 'adm-report');
      row.append(el('b', '', `#${s.n} · ${s.from} · ${s.kind}`), el('small', '', ago(s.mins)), el('p', '', s.text));
      if (s.reach || s.on) row.append(el('pre', 'adm-proof', [s.reach && `answer to: ${s.reach}`, s.on].filter(Boolean).join('\n')));
      if (s.pin) row.append(this.noteParts(s as NoteRow));
      said.append(row);
    }
    const heads = [el('h4', 'adm-h', 'Feedback'), said.childElementCount ? said : el('div', 'adm-none', 'No feedback yet.'), el('h4', 'adm-h', 'Reports from the death screen')];
    if (!got.length) return [...heads, el('div', 'adm-none', 'Nobody has made a report.')];
    for (const r of got) {
      const row = el('div', 'adm-report'), when = ago(r.mins);
      row.append(el('b', '', `#${r.n} · ${r.from} reports ${r.about ?? 'a death'} · ${r.reason}`), el('small', '', when));
      if (r.text) row.append(el('p', '', `“${r.text}”`));
      row.append(el('pre', 'adm-proof', r.death));
      // (the one reported, found in All players to ban: by key there, never by a name here)
      if (r.about) row.append(this.button(`Find ${r.about}`, () => {
        this.view = 'people';
        this.findAll = r.about!;
        this.search();
      }, 'small', 'search'));
      list.append(row);
    }
    return [...heads, list];
  },

  bans(this: AdminUI): HTMLElement[] {
    // (found by a name, or by anything else its line says: who did it, why, when. 2026-10-13: "need searchbar for
    // users and banned users in admin panel".)
    const find = el('div', 'adm-find for-bans');
    const list = el('div', 'adm-table bans');
    const sift = () => {
      const f = this.findBan.toLowerCase().trim();
      let shown = 0;
      for (const r of list.querySelectorAll<HTMLElement>('.adm-tr[data-find]')) {
        const on = !f || (r.dataset.find ?? '').includes(f);
        r.style.display = on ? '' : 'none';
        if (on) shown++;
      }
      list.querySelector<HTMLElement>('.adm-none.sift')?.remove();
      if (f && !shown && this.lists.bans.length) list.append(el('div', 'adm-none sift', `Nobody banned or kept off is "${this.findBan.trim()}".`));
    };
    find.append(icon('search'), this.input(this.findBan, 'Find somebody banned or kept off', (v) => {
      this.findBan = v;
      sift();
    }, '', undefined, 'find-ban'));
    const head = el('div', 'adm-tr head');
    for (const h of ['', 'Name', 'By', 'On', 'Why', '']) head.append(el('span', '', h));
    list.append(head);
    // (newest first: the server sends them in the order they were made, the bans and then whoever is kept off now;
    // the owner, 2026-10-15: "admin panel bans should be sorted by most recent first")
    for (const b of [...this.lists.bans].reverse()) {
      const r = el('div', 'adm-tr');
      // (Somebody the checks put off twice in an hour, or an admin timed out, is kept off for a while and is in this
      // list with the banned: lifted the same way. Marked, so that it is seen which they are: "people in this
      // state should show in the bans list so i can remove their suspension or timeout".)
      const off = b.by === 'the checks' || b.by === 'a timeout';
      if (off) r.classList.add('off');
      r.dataset.find = `${b.name} ${b.by} ${b.at} ${b.why} ${b.id ?? ''} ${off ? 'kept off suspended timeout' : 'banned'}`.toLowerCase();
      for (const c of [`${b.n}.`, b.name, b.by, b.at, b.why]) {
        const cell = el('span', '', c);
        cell.title = c;
        r.append(cell);
      }
      // (a cheat script's ban: what sprang it, the script's own lines or its source, under the row; server/proofs.ts)
      if (b.proof) {
        const pr = el('pre', 'adm-proof', b.proof);
        pr.title = 'What their page ran: the stack that read a trap, or the code that hooked the game';
        r.append(pr);
      }
      // (lifted by its own id, which is the same whatever else has been banned or lifted since this list was sent:
      // by its place in the list, a press on a list two seconds old could lift somebody else's. A server from before
      // the ids says none, and is sent the place as before.)
      const ref = b.id ?? String(b.n);
      const un = this.grave(`unban:${ref}`, off ? 'Let back in' : 'Unban', () => this.send(`/unban ${ref}`), 'check');
      un.classList.add('small');
      un.title = `Lift this one: ${b.name}${b.id ? ` (${b.id})` : ''}. Asks once more before it is done`;
      r.append(un);
      list.append(r);
    }
    if (!this.lists.bans.length) list.append(el('div', 'adm-none', 'Nobody is banned, and nobody is kept off by the checks or a timeout.'));
    sift();
    // Whoever was turned away at the door lately, with a Pardon button: everything on them lifted and they are
    // straight back in. (The owner, 2026-10-16: "admins need a way to handle when someone tries to join but is
    // wrongly banned, or kicked or rejects. we need to have a 'pardon' button for these people".)
    const turned = el('div', 'adm-table bans turned');
    const th = el('div', 'adm-tr head');
    for (const h of ['', 'Name', 'When', 'Device', 'Why', '']) th.append(el('span', '', h));
    turned.append(th);
    for (const t of this.lists.turned ?? []) {
      const r = el('div', 'adm-tr off');
      for (const c of [`p:${t.id}`, t.name, `${t.mins} min ago`, t.dev ? `dev:${t.dev}` : '', t.why]) {
        const cell = el('span', '', c);
        cell.title = c;
        r.append(cell);
      }
      const p = this.grave(`pardon:${t.id}`, 'Pardon', () => this.send(`/pardon p:${t.id}`), 'check');
      p.classList.add('small');
      p.title = `Let ${t.name} straight back in: every ban and strike on their game, address and device lifted. Asks once more before it is done`;
      r.append(p);
      turned.append(r);
    }
    if (!this.lists.turned?.length) turned.append(el('div', 'adm-none', 'Nobody has been turned away at the door lately.'));
    return [
      find,
      list,
      el('div', 'adm-group', `Turned away at the door  ${this.lists.turned?.length ?? 0}`),
      turned,
      el('div', 'dim', 'Turned away: banned, kept off, a full device, or the bot check not passed. Pardon lifts everything on that person at once (their game, their address and their device) and they can press Play again.'),
      el('div', 'dim', 'Kept off: the checks put somebody off twice in an hour (six hours), or an admin timed them out. It is in the server’s memory only: a restart lets everybody kept off back in. A ban is written down and stays.'),
      el('div', 'dim', 'To ban somebody: pick them on the left (somebody who has just left is at the foot of that list).'),
    ];
  },

  roles(this: AdminUI): HTMLElement[] {
    const list = el('div', 'adm-table roles');
    const head = el('div', 'adm-tr head');
    for (const h of ['Name', 'Role', 'Given by', 'On', 'Dog tag', '']) head.append(el('span', '', h));
    list.append(head);
    for (const r of this.lists.roles) {
      const row = el('div', 'adm-tr');
      for (const c of [r.name, r.role, r.by, r.at]) row.append(el('span', '', c));
      // (whether they leave a dog tag when they die, set here by whoever is above them and no longer theirs to choose:
      // the owner, 2026-10-19, "some admins i cannot trust to self regulate their powers ... Dogtag:on/off is fine")
      const tag = el('span', 'adm-dt');
      if (r.tag) {
        const words = `Dogtag: ${r.tag.on ? 'on' : 'off'}`, on = r.tag.on;
        const b = r.tagMine && r.id ? this.button(words, () => this.send(`/dogtag ${r.id} ${on ? 'off' : 'on'}`), `small${on ? ' good' : ''}`) : el('span', on ? 'ro' : 'ro off', words);
        b.title = `${on ? 'They leave a dog tag when they die, as anybody does' : 'They leave no dog tag when they die'}. ${r.tag.by ? `Set by ${r.tag.by}: not theirs to change.` : 'Their own choice until somebody above them sets it.'}`;
        tag.append(b);
        if (r.tag.by) tag.append(icon('lock'));
      }
      row.append(tag);
      // (taken away here, online or not, from whoever this admin is above: the owner, 2026-10-19, "as an admin i should be
      // able to click offline admins via the role panel to un admin someone, assuming i am above them")
      const act = el('span', 'adm-acts');
      if (r.low && r.id) {
        if (r.role === 'admin') act.append(this.grave(`mod:${r.id}`, 'Make a mod', () => this.send(`/mod ${r.id}`), 'star'));
        act.append(this.grave(`demote:${r.id}`, 'Take their role', () => this.send(`/demote ${r.id}`), 'x'));
        for (const b of act.children) b.classList.add('small');
      }
      row.append(act);
      list.append(row);
    }
    if (!this.lists.roles.length) list.append(el('div', 'adm-none', 'Nobody has a role.'));
    return [list, el('div', 'dim', 'A role is given from a player’s own page (pick them on the left: they have to be online), and taken away there or here, from anybody you are above, online or not. Dogtag: whether they leave a dog tag when they die. Set by you, it is no longer theirs to change (the lock), and only you or whoever is above you can change it again.')];
  },
};
