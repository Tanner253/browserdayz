// The front page: its Deploy button, its sheets, the news, the map of where to start, the name, who is on and who waits.
// (Methods of HUD cut out of hud.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// HUD.prototype as the file loads. Nothing in them was changed but `this: HUD` said as the first parameter.)

import { TOUCH } from '../../core/device';
import { TIERS } from '../../sim/tiers';
import { LOG_SHOWN, NEWS_OPEN, NEWS_SEEN, SET_TABS, X_HANDLE, changelog, type LogEntry, type MenuSpot, type HUD } from '../hud';

export const frontMethods = {
  /**
   * The way in (before a game) and the pause (during one).
   * @param text what the button says while something is going on: connecting, in line
   */
  showStart(this: HUD, on: boolean, paused = false, text = '') {
    this.toggle(this.el.start, 'show', on);
    this.toggle(this.el.start, 'paused', paused);
    // (something is going on: the button says what, and is not to be pressed again)
    this.toggle(this.el.start, 'busy', on && !paused && !!text);
    this.set('startBtn', this.root.querySelector('.start-btn span') as HTMLElement, text || (paused ? 'Resume' : 'Deploy'));
    this.set('startKick', this.root.querySelector('.start-kicker span') as HTMLElement, paused ? 'Paused' : 'PvP survival shooter');
    this.set('startSub', this.root.querySelector('.start-sub') as HTMLElement, paused ? (this.live ? 'The Zone does not stop for you: you can still be killed. Log out to leave safely: close the game without it and your body stays here for five minutes, to be killed and searched.' : 'The Zone does not stop for you: you can still be killed.') : 'Players hunt you. So do the infected.');
    if (!on) {
      this.el.start.classList.remove('enter');
      this.sheet('play');
    }
    this.onStartShown(on, paused, text);
  },

  /** Deploy (or Resume) pressed, as by the button: for the Arena's menu, whose own buttons go in the same way */
  deploy(this: HUD) {
    this.startClicked();
  },

  /**
   * The settings lent to another screen (the Arena's menu), and given back (null): the very sheet, moved, so that
   * what is set there is set here. Shown as the settings tab shows it, on its first page.
   */
  settingsInto(this: HUD, host: HTMLElement | null) {
    const pane = this.root.querySelector('.pane-gfx') as HTMLElement, home = this.root.querySelector('.start-brief') as HTMLElement;
    if (host) {
      if (pane.parentElement === host) return;
      this.setTab(SET_TABS[0][0]);
      host.appendChild(pane);
    } else if (pane.parentElement !== home) home.appendChild(pane);
  },

  /**
   * How to play, as a card over the screen (the owner: "how to play should be a popup modal shown on first visit,
   * and maybe an option at the esc menu once youre in the game"): the brief that was a tab, lent to the card.
   * `asked`: from the button; otherwise only on this browser's first visit.
   */
  howTo(this: HUD, asked: boolean) {
    const SEEN = 'zona-howto-seen';
    try {
      if (!asked && localStorage.getItem(SEEN)) return;
      localStorage.setItem(SEEN, '1');
    } catch {
      if (!asked) return;
    }
    let card = this.root.querySelector('.hud-howto') as HTMLElement | null;
    if (!card) {
      card = document.createElement('div');
      card.className = 'hud-howto';
      card.innerHTML = '<div class="howto-card"><div class="howto-head"><h2>How to play</h2><button type="button" class="howto-x" aria-label="Close">&times;</button></div><div class="howto-body"></div><button type="button" class="howto-ok">Got it</button></div>';
      this.root.appendChild(card);
      (card.querySelector('.howto-body') as HTMLElement).appendChild(this.root.querySelector('.pane-brief') as HTMLElement);
      card.addEventListener('click', (e) => {
        const t = e.target as HTMLElement;
        if (t === card || t.closest('.howto-x') || t.closest('.howto-ok')) card!.classList.remove('on');
      });
    }
    card.classList.add('on');
  },

  /** Why the server will not have this player, said under the way in for as long as it is so ('' takes it away). */
  refused(this: HUD, text: string) {
    let n = this.root.querySelector('.start-refused') as HTMLElement | null;
    if (!n) {
      if (!text) return;
      n = Object.assign(document.createElement('div'), { className: 'start-refused' });
      this.root.querySelector('.sm-enter')?.after(n);
    }
    n.textContent = text;
    n.hidden = !text;
  },

  /** Which sheet is open beside the way in: the map, how to play, the controls, the settings; 'play' is none. */
  sheet(this: HUD, tab: string) {
    // (a thing left waiting for a key is not left waiting behind another sheet)
    if (this.binding) {
      this.binding = null;
      this.renderKeys();
    }
    const card = this.root.querySelector('.start-brief') as HTMLElement;
    if (card.dataset.tab === tab && tab !== 'play') tab = 'play';
    card.dataset.tab = tab;
    this.toggle(this.el.start, 'sheet', tab !== 'play');
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.start-tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
    (card.querySelector('h2') as HTMLElement).textContent = { map: 'The map', brief: 'How to play', gfx: 'Settings' }[tab] ?? '';
    // (the settings open on their first page; the page chosen is kept for as long as they stay open)
    if (tab === 'gfx') this.setTab(SET_TABS[0][0]);
    (this.root.querySelector('.mm-tip') as HTMLElement).classList.remove('on');
  },

  /**
   * What goes on behind the way in, said in a corner of it, and the cut between one scene and
   * the next (see src/game/menu-scenes.ts).
   * @param fade how far the picture is faded out, 0..1
   */
  menuScene(this: HUD, caption: string, fade: number) {
    const live = this.root.querySelector('.sm-live') as HTMLElement;
    this.toggle(live, 'on', !!caption);
    if (caption) this.set('scene', live.lastElementChild as HTMLElement, caption);
    // (a scene that is new to whoever is looking has "New" said before its caption, by menu-scenes.ts: its line and its dot are lit for it)
    if (caption) this.toggle(live, 'new', caption.startsWith('New · '));
    const v = fade <= 0.004 ? '0' : fade.toFixed(2);
    if (this.last.cut !== v) {
      this.last.cut = v;
      (this.root.querySelector('.sm-cut') as HTMLElement).style.opacity = v;
    }
    // (Nothing else: three films used to be played over the world in turn with its scenes, and the menu has none
    // now. 2026-10-13: "i want it to all be in game footage high quality".)
  },

  /**
   * The Updates panel, bottom right of the way in (2026-10-13: "the main menu updates panel needs to be collapsable
   * and collapsed by default and updated regularly with the front end"). Shut, which it is until somebody opens it,
   * it is a pill that says Updates and how many of them are new since it was last open (a dot and no number for
   * somebody who never opened it). Open, it lists the newest entries of the game's own changelog and, under them,
   * the asking and the posts from X that src/ui/updates.ts put there. Either may be missing; with neither there is
   * no panel. Which way it was left is kept in the browser.
   */
  async mountNews(this: HUD) {
    const start = this.el.start;
    const kept = (k: string) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    };
    const keep = (k: string, v: string) => {
      try {
        localStorage.setItem(k, v);
      } catch {
        /* not kept: the next time it is shut, and everything in it is new */
      }
    };
    const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      return e;
    };
    const link = (a: HTMLAnchorElement, href: string) => {
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener';
      return a;
    };
    /** the newest entry and the newest post that were in the panel when it was last open (null: it never was) */
    let seen: { log: string; x: number } | null = null;
    try {
      const s = JSON.parse(kept(NEWS_SEEN) ?? 'null') as { log?: unknown; x?: unknown } | null;
      if (s) seen = { log: typeof s.log === 'string' ? s.log : '', x: Number(s.x) || 0 };
    } catch {
      /* what was kept cannot be read: as if it never was */
    }
    const was = seen;
    const log: LogEntry[] = [];
    /** how many entries are newer than the one named (all that are shown, if it is not among them) */
    const newer = (id: string) => {
      const k = log.findIndex((e) => e.id === id);
      return Math.min(k < 0 ? log.length : k, LOG_SHOWN);
    };
    /** The panel is given the handle it is opened and shut by, and one body that scrolls, and is put as it was left. */
    const dress = (panel: HTMLElement) => {
      const head = panel.querySelector('header') as HTMLElement;
      const tab = mk('button', 'sm-news-tab');
      tab.type = 'button';
      const badge = mk('i');
      tab.append(mk('b', '', 'Updates'), badge, mk('span'));
      const word = head.querySelector(':scope > b');
      if (word) word.replaceWith(tab);
      else head.prepend(tab);
      const body = mk('div', 'sm-news-body');
      body.append(...[...panel.children].filter((c) => c !== head));
      panel.append(body);
      if (body.firstElementChild) body.prepend(mk('h3', 'sm-news-h', 'On X'));
      /** when each post from X was made */
      const posted = () => [...panel.querySelectorAll<HTMLTimeElement>('.sn-post time')].map((t) => Date.parse(t.dateTime) || 0);
      const set = (open: boolean, byHand = false) => {
        panel.classList.toggle('shut', !open);
        tab.setAttribute('aria-expanded', String(open));
        tab.title = open ? 'Hide the updates' : 'Show the updates: what changed in the game, and its posts on X';
        if (byHand) keep(NEWS_OPEN, open ? '1' : '0');
        if (open) {
          // (what is in it now has been seen: the next count is of what comes after)
          seen = { log: log[0]?.id ?? seen?.log ?? '', x: Math.max(seen?.x ?? 0, ...posted()) };
          keep(NEWS_SEEN, JSON.stringify(seen));
        }
        const last = seen;
        const n = open ? 0 : last ? newer(last.log) + posted().filter((t) => t > last.x).length : -1;
        badge.textContent = n > 0 ? String(n) : '';
        badge.classList.toggle('on', n !== 0);
      };
      tab.onclick = () => set(panel.classList.contains('shut'), true);
      set(kept(NEWS_OPEN) === '1');
      return { body, again: () => set(!panel.classList.contains('shut')) };
    };
    // (the panel X's posts came in is shut at once: none of it is seen open while the changelog is sent for)
    const made = start.querySelector<HTMLElement>('.sm-news');
    let ui = made ? dress(made) : null;
    log.push(...(await changelog()));
    if (!log.length) return;
    if (!ui) {
      // (X did not answer: the panel is the changelog's alone)
      const panel = mk('aside', 'sm-news');
      const head = mk('header');
      head.append(mk('b', '', 'Updates'), link(mk('a', '', `@${X_HANDLE}`), `https://x.com/${X_HANDLE}`));
      panel.append(head);
      start.append(panel);
      ui = dress(panel);
    }
    const list = mk('section', 'sm-log');
    const h = mk('h3', 'sm-news-h', 'In the game');
    h.append(link(mk('a', '', 'All updates'), '/changelog/'));
    list.append(h);
    // (an entry that was not there when the panel was last open says so, for as long as this page is up)
    const unseen = was ? newer(was.log) : 0;
    log.slice(0, LOG_SHOWN).forEach((e, k) => {
      const a = link(mk('a', k < unseen ? 'sm-log-item new' : 'sm-log-item'), `/changelog/#${e.id}`);
      a.append(mk('time', '', e.when), mk('b', '', e.title));
      if (e.lead) a.append(mk('span', '', e.lead));
      list.append(a);
    });
    ui.body.prepend(list);
    ui.again();
  },

  /** The loading screen is lifting: play the entrance (title, panels) once. */
  entrance(this: HUD) {
    if (this.el.start.classList.contains('show')) this.el.start.classList.add('enter');
  },

  /**
   * The map sheet: the game's own map (the picture the M key shows), with what is where said
   * when a mark is pointed at or tapped.
   * @param picture the whole map, drawn once (see Minimap.poster)
   * @param size how many metres across it is
   */
  setMenuMap(this: HUD, picture: HTMLCanvasElement, size: number, spots: MenuSpot[], gases: { x: number; z: number; r: number }[]) {
    const c = this.root.querySelector('.mm canvas') as HTMLCanvasElement;
    const g = c.getContext('2d')!, W = c.width, k = W / size;
    g.imageSmoothingEnabled = true;
    g.drawImage(picture, 0, 0, picture.width, picture.height, 0, 0, W, W);
    for (const gas of gases) {
      g.beginPath();
      g.arc((gas.x + size / 2) * k, (gas.z + size / 2) * k, gas.r * k, 0, Math.PI * 2);
      g.fillStyle = 'rgba(178, 198, 52, 0.26)';
      g.fill();
      g.setLineDash([7, 5]);
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(218, 236, 98, 0.92)';
      g.stroke();
    }
    const at = (v: number) => (((v + size / 2) / size) * 100).toFixed(2);
    (this.root.querySelector('.mm-spots') as HTMLElement).innerHTML = spots
      .map((sp, i) => `<button type="button" class="mm-spot k-${sp.kind}" data-i="${i}" style="left:${at(sp.x)}%;top:${at(sp.z)}%" aria-label="${sp.name}">${sp.label ? `<span>${sp.name}</span>` : ''}</button>`)
      .join('');
    this.spots = spots;
    (this.root.querySelector('.mm-hint') as HTMLElement).textContent = TOUCH ? 'Tap a mark to see what is there.' : 'Point at a mark to see what is there.';
  },

  /** the map's marks say what they are: under the mouse, or when tapped */
  mapTips(this: HUD) {
    const map = this.root.querySelector('.mm') as HTMLElement, tip = map.querySelector('.mm-tip') as HTMLElement;
    // (on a phone the map is small and a finger is on it: there it is said beside the map)
    const said = this.root.querySelector('.mm-said') as HTMLElement;
    let stuck: HTMLElement | null = null;
    const show = (el: HTMLElement | null) => {
      const sp = el ? this.spots[Number(el.dataset.i)] : null;
      tip.classList.toggle('on', !!sp);
      said.classList.toggle('on', !!sp);
      map.querySelectorAll('.mm-spot.on').forEach((o) => o.classList.remove('on'));
      if (!sp || !el) return;
      el.classList.add('on');
      // (its step of the map in that step's own colour, and what is kept there)
      const step = sp.tier ? `<i style="color:${TIERS[sp.tier].colour}">${TIERS[sp.tier].name}</i>` : '';
      tip.innerHTML = said.innerHTML = `<b>${sp.name}</b>${step}<span>${sp.tip}</span>${sp.finds ? `<em><u style="color:${sp.tier ? TIERS[sp.tier].colour : 'inherit'}">Here:</u> ${sp.finds}</em>` : ''}`;
      // beside the mark, on whichever side of it has the room
      const x = parseFloat(el.style.left), y = parseFloat(el.style.top);
      tip.style.left = x < 55 ? `calc(${x}% + 16px)` : 'auto';
      tip.style.right = x < 55 ? 'auto' : `calc(${100 - x}% + 16px)`;
      tip.style.top = y < 70 ? `calc(${y}% - 10px)` : 'auto';
      tip.style.bottom = y < 70 ? 'auto' : `calc(${100 - y}% - 10px)`;
    };
    const spotOf = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('.mm-spot');
    map.addEventListener('pointerover', (e) => {
      if ((e as PointerEvent).pointerType !== 'touch' && spotOf(e)) show(spotOf(e));
    });
    map.addEventListener('pointerout', (e) => {
      if ((e as PointerEvent).pointerType !== 'touch' && spotOf(e)) show(stuck);
    });
    map.addEventListener('focusin', (e) => show(spotOf(e)));
    map.addEventListener('click', (e) => {
      // (a tap, or a click: it stays up until another is picked, or the map itself is pressed)
      const el = spotOf(e);
      stuck = el && el !== stuck ? el : null;
      show(stuck);
    });
  },

  setName(this: HUD, name: string) {
    const input = this.root.querySelector('.start-name') as HTMLInputElement;
    input.value = name;
    // (set from outside, not typed: the tag and the count are told)
    input.dispatchEvent(new Event('input'));
  },

  /** the name fixed since the first cashed tag (server/pinned.ts): shown, and not to be typed over. null: free to change */
  pinName(this: HUD, name: string | null) {
    const input = this.root.querySelector('.start-name') as HTMLInputElement;
    input.readOnly = name !== null;
    input.title = name !== null ? 'Fixed since your first cashed tag. An admin can let you change it.' : '';
    if (name !== null && input.value !== name) this.setName(name);
  },

  nameValue(this: HUD) {
    return (this.root.querySelector('.start-name') as HTMLInputElement).value.trim().slice(0, 16);
  },

  /** Who is talking near: the player themselves (the key is down), and whoever of the others is being heard. */
  voice(this: HUD, self: boolean, names: string[]) {
    const key = (self ? '1' : '0') + names.join('|');
    if (key === this.voiceKey) return;
    this.voiceKey = key;
    if (!this.voiceEl) {
      this.voiceEl = document.createElement('div');
      this.voiceEl.className = 'hud-voice';
      this.root.appendChild(this.voiceEl);
    }
    this.voiceEl.replaceChildren(...[...(self ? ['You'] : []), ...names.slice(0, 5)].map((n, i) => {
      const row = document.createElement('div');
      row.className = self && i === 0 ? 'me' : '';
      row.textContent = n;
      return row;
    }));
  },

  /**
   * Playing with no server: said where the number of players is said, for as long as it is so. (Somebody the
   * server could not be reached for, or who left the line, was told once, in a note that goes after four seconds,
   * and then had a world with nobody in it and nothing to say why.)
   */
  setOffline(this: HUD, on: boolean) {
    const e = this.el.online;
    this.toggle(e, 'off', on);
    if (!on) return;
    this.toggle(e, 'show', true);
    (e.querySelector('b') as HTMLElement).textContent = 'OFFLINE';
    (e.querySelector('span') as HTMLElement).textContent = ' · alone, nothing here is kept · reload to connect';
  },

  /** players connected to the server right now (null = playing offline) */
  setOnline(this: HUD, count: number | null, max = 0) {
    const e = this.el.online;
    if (e.classList.contains('off') && count === null) return;
    this.toggle(e, 'off', false);
    this.toggle(e, 'show', count !== null);
    if (count === null) return;
    (e.querySelector('b') as HTMLElement).textContent = String(count);
    (e.querySelector('span') as HTMLElement).textContent = `${max ? ` / ${max}` : ''} online`;
    this.setStartOnline(count);
  },

  /**
   * The same number on the start / pause screen.
   * @param max how many the server holds, when known: a full server says so, and how long the line is
   * @param waiting how many are in line for it
   * @param asleep bodies of those who just left, still in the world: in the number shown (as in the game's own count), not
   *   in whether it is full (the server's cap counts only those playing)
   */
  setStartOnline(this: HUD, count: number | null, max = 0, waiting = 0, asleep = 0) {
    const e = this.root.querySelector('.start-online') as HTMLElement;
    const full = max > 0 && count !== null && count >= max;
    const shown = (count ?? 0) + asleep;
    e.textContent =
      count === null ? ''
      : full ? `Full (${count}/${max})${waiting ? ` · ${waiting} waiting` : ''} · you will be put in line`
      : shown === 0 ? 'Nobody else online yet'
      : `${shown}${max ? ` / ${max}` : ''} online`;
    this.toggle(e, 'show', count !== null);
    this.toggle(e, 'full', full);
  },

  /**
   * Waiting in line for a full server: the place in it, and a way out. Null puts it away.
   * @param leave the player would rather play on their own than wait
   */
  setQueue(this: HUD, q: { pos: number; of: number; max: number } | null, leave?: () => void) {
    const e = this.root.querySelector('.start-queue') as HTMLElement;
    this.toggle(e, 'show', !!q);
    this.toggle(this.el.start, 'queued', !!q);
    if (!q) return;
    const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
    (e.querySelector('.sq-pos') as HTMLElement).textContent = q.pos === 1 ? 'You are next in line' : `You are ${nth(q.pos)} in line`;
    (e.querySelector('.sq-sub') as HTMLElement).textContent = `The server is full (${q.max} playing, ${q.of} waiting). Keep this tab open: you go in the moment a place is free.`;
    const b = e.querySelector('.sq-leave') as HTMLButtonElement;
    b.onclick = (ev) => {
      ev.stopPropagation();
      leave?.();
    };
  },
};
