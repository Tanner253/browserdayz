// What the panel's pages are made of: buttons, switches, lists of switches, fields, cards.
// (Methods of AdminUI cut out of admin-ui.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// AdminUI.prototype as the file loads. Nothing in them was changed but `this: AdminUI` said as the first parameter.)

import { ANIMALS } from '../../sim/animals';
import { ANIMAL_REACH, ESP_LIST, el, icon, type Player, type AdminUI } from '../admin-ui';

export const partsMethods = {
  // ---------------------------------------------------------------- the pieces

  /**
   * Children put in place of what a part of the window held. Whatever in it had the keyboard has it again, by the
   * name it goes by (`data-k`): the lists come every two seconds, and somebody working the panel with Tab and
   * Enter was put back at its start every time they did.
   */
  swap(this: AdminUI, host: HTMLElement, kids: (HTMLElement | SVGElement)[]) {
    const a = document.activeElement as HTMLElement | null, had = !!a && a !== host && host.contains(a), k = had ? a!.dataset.k : undefined;
    host.replaceChildren(...kids);
    if (!had) return;
    const again = k ? [...host.querySelectorAll<HTMLElement>('[data-k]')].find((n) => n.dataset.k === k && !(n as HTMLButtonElement).disabled) : undefined;
    // (what it stood for is gone: the window keeps the keyboard, so that ` still shuts it)
    (again ?? this.root).focus({ preventScroll: true });
    if (again instanceof HTMLInputElement && again.type === 'text') again.setSelectionRange(again.value.length, again.value.length);
  },

  button(this: AdminUI, label: string, on: () => void, cls = '', ic = '') {
    const b = el('button', `adm-b ${cls}`.trim());
    b.type = 'button';
    if (ic) b.append(icon(ic));
    if (label) b.append(el('span', '', label));
    b.dataset.k = `${ic}|${label}`;
    b.onclick = on;
    return b;
  },

  /** a button for something that cannot be had here and now: it is shown, greyed, with why */
  off(this: AdminUI, label: string, why: string, ic = '') {
    const b = this.button(label, () => {}, '', ic);
    b.disabled = true;
    b.title = why;
    return b;
  },

  /** a button that asks once more before it does it */
  grave(this: AdminUI, key: string, label: string, on: () => void, ic = '') {
    const armed = this.sure?.key === key && this.sure.until > Date.now();
    const b = this.button(armed ? 'Click again to confirm' : label, () => {
      if (armed) {
        this.sure = null;
        on();
      } else this.sure = { key, until: Date.now() + 4000 };
      this.draw(true);
    }, armed ? 'bad armed' : 'bad', armed ? 'warn' : ic);
    // (the same button before and after it is armed: the keyboard stays on it for the second press)
    b.dataset.k = `sure:${key}`;
    if (!armed) b.title = 'Asks once more before it is done';
    return b;
  },

  /** a switch: on or off, with what it is, what it does, and the key for it if it has one */
  flip(this: AdminUI, label: string, does: string, on: boolean | undefined, toggle: () => void, ic: string, key = '') {
    const b = el('button', `adm-sw${on ? ' on' : ''}`);
    b.type = 'button';
    b.dataset.k = `sw:${label}`;
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(!!on));
    const text = el('span', 'adm-sw-text');
    text.append(el('b', '', label), el('small', '', does));
    b.append(icon(ic), text);
    if (key) b.append(el('kbd', '', key));
    b.append(el('i', 'adm-knob'));
    // (shown flipped at once; the server's word redraws it either way)
    b.onclick = () => {
      b.classList.toggle('on');
      b.setAttribute('aria-checked', String(b.classList.contains('on')));
      toggle();
    };
    return b;
  },

  /**
   * The far sight's switches in one list that opens (2026-10-24: "can we put the ESP stuff in one dropdown that when
   * oppened shows a checkbox of all the toptions for players, animals, loot, zombies etc."): shut, it says which are on.
   */
  espList(this: AdminUI) {
    const s = this.self, on = ESP_LIST.filter((e) => s[e.k]);
    const box = el('div', `adm-esp${this.espOpen ? ' open' : ''}`);
    const head = el('button', 'adm-esp-head');
    head.type = 'button';
    head.dataset.k = 'esp';
    head.setAttribute('aria-expanded', String(this.espOpen));
    const text = el('span', 'adm-sw-text');
    text.append(el('b', '', 'ESP'), el('small', '', on.length ? `On: ${on.map((e) => e.label).join(', ')}` : 'See through anything: players, loot, animals, the infected'));
    head.append(icon('eye'), text, el('i', 'adm-esp-arrow'));
    head.onclick = () => {
      this.espOpen = !this.espOpen;
      this.draw(true);
    };
    box.append(head);
    if (this.espOpen) {
      const list = el('div', 'adm-esp-list');
      for (const e of ESP_LIST) {
        const row = el('label', 'adm-esp-row');
        const tick = el('input');
        tick.type = 'checkbox';
        tick.checked = !!s[e.k];
        tick.dataset.k = `esp:${e.k}`;
        tick.onchange = () => this.act.esp(e.k, tick.checked);
        const t = el('span', 'adm-sw-text');
        t.append(el('b', '', e.label), el('small', '', e.does));
        row.append(tick, icon(e.ic), t);
        list.append(row);
      }
      box.append(list);
    }
    return box;
  },

  /**
   * How far off animals are drawn, for this admin alone (2026-10-24: "make it a setting in the admin panel so it is
   * controlled indepeneently like the render distance is"): never past the draw distance in Settings.
   */
  animalReach(this: AdminUI) {
    const s = this.self, draw = s.draw ?? ANIMAL_REACH[ANIMAL_REACH.length - 1], now = s.animalsFar ?? ANIMALS.told;
    const row = el('label', 'adm-esp-head adm-reach');
    const text = el('span', 'adm-sw-text');
    text.append(el('b', '', 'Animal distance'), el('small', '', `How far off animals are drawn and move, for you; never past your draw distance (${draw} m), so further is greyed out.`));
    const pick = el('select', 'adm-pick');
    pick.dataset.k = 'animalsFar';
    for (const m of ANIMAL_REACH) pick.append(Object.assign(document.createElement('option'), { value: String(m), textContent: `${m} m`, disabled: m > draw, selected: m === Math.min(now, draw) || (m === draw && now > draw) }));
    pick.onchange = () => this.act.animalsFar(Number(pick.value));
    row.append(icon('animal'), text, pick);
    return row;
  },

  /** @param k the name it goes by, when what it says in its box changes with who is picked */
  input(this: AdminUI, value: string, hint: string, set: (v: string) => void, cls = '', enter?: () => void, k = hint) {
    const i = el('input', `adm-i ${cls}`.trim());
    i.value = value;
    i.placeholder = hint;
    i.setAttribute('aria-label', hint);
    i.dataset.k = `i:${k}`;
    i.spellcheck = false;
    i.autocomplete = 'off';
    i.maxLength = 120;
    i.oninput = () => set(i.value);
    // (A handler set as `onkeydown` that answers false stops the key. Written `e.key === 'Enter' && enter()`, this
    // answered false to every key but Enter: nothing could be typed in any box that sends on Enter. 2026-10-13: "i
    // am unable to type into the a word for everybody panel ... when i click into the box and type nothing happens".)
    if (enter) i.onkeydown = (e) => {
      if (e.key === 'Enter') enter();
    };
    return i;
  },

  card(this: AdminUI, title: string, ic: string, ...inside: (HTMLElement | SVGElement)[]) {
    const c = el('div', 'adm-card');
    const t = el('div', 'adm-card-t');
    t.append(icon(ic), el('span', '', title));
    c.append(t, ...inside);
    return c;
  },

  line(this: AdminUI, ...inside: (HTMLElement | SVGElement | string)[]) {
    const l = el('div', 'adm-line');
    for (const c of inside) l.append(typeof c === 'string' ? el('span', 'adm-label', c) : c);
    return l;
  },

  /** who somebody is, in a round badge: their first letter, in the colour of what they are */
  face(this: AdminUI, p: Player, big = false) {
    const f = el('span', `adm-face${big ? ' big' : ''}${p.role ? ` ${p.role}` : ''}${p.alive ? '' : ' dead'}`, (p.name === 'You' ? 'Y' : p.name.trim().charAt(0) || '?').toUpperCase());
    const head = this.heads[p.id];
    if (head) {
      const img = el('img');
      img.src = head;
      img.alt = '';
      img.draggable = false;
      f.classList.add('pic');
      f.replaceChildren(img);
    }
    return f;
  },

  bar01(this: AdminUI, v: number, cls = '') {
    const b = el('span', `adm-hp ${cls}`.trim());
    const fill = el('i');
    fill.style.width = `${Math.max(0, Math.min(100, v))}%`;
    if (v < 35) fill.classList.add('low');
    b.append(fill);
    return b;
  },
};
