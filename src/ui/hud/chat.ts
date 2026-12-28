// The chat: its channels, its lines, the orders offered as one is typed, and a line's translation.
// (Methods of HUD cut out of hud.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// HUD.prototype as the file loads. Nothing in them was changed but `this: HUD` said as the first parameter.)

import { offer, type Pick, type Role } from '../../net/orders';
import type { ChatChannel } from '../../net/protocol';
import { hideCrownTip, crownEl } from '../elite-crown';
import { CHANNEL_LABEL, THINGS, type HUD } from '../hud';

export const chatMethods = {
  onChat(this: HUD, send: (ch: ChatChannel, text: string) => void, closed: () => void) {
    this.chatSend = send;
    this.chatClosed = closed;
  },

  setChannel(this: HUD, ch: ChatChannel) {
    this.channel = ch;
    const tag = this.root.querySelector('.chat-ch') as HTMLElement;
    tag.textContent = CHANNEL_LABEL[ch];
    tag.dataset.ch = ch;
  },

  /** @param begun what is in the box to begin with (`/`, for an order) */
  openChat(this: HUD, begun = '') {
    if (this.chatOpen) return;
    this.chatOpen = true;
    this.toggle(this.el.chat, 'open', true);
    this.toggle(this.el.chat, 'staff', !!this.role);
    const input = this.root.querySelector('.chat-input') as HTMLInputElement;
    input.value = begun;
    input.focus();
    input.setSelectionRange(begun.length, begun.length);
    this.suggest();
    const log = this.root.querySelector('.chat-log') as HTMLElement;
    log.scrollTop = log.scrollHeight;
  },

  closeChat(this: HUD) {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    this.toggle(this.el.chat, 'open', false);
    hideCrownTip();
    const box = this.root.querySelector('.chat-input') as HTMLInputElement;
    // (a password that was being typed is not left in the box, nor the box left a password's)
    if (this.passMode) {
      this.passMode = false;
      box.value = '';
      box.type = 'text';
      box.placeholder = '';
    }
    box.blur();
    this.offered = null;
    this.showOffer();
    this.chatClosed();
  },

  suggest(this: HUD) {
    const box = this.root.querySelector('.chat-input') as HTMLInputElement;
    this.offered = this.passMode || !this.chatOpen ? null : offer(box.value, this.role, this.people(), this.gone, THINGS);
    this.lit = 0;
    this.showOffer();
  },

  /** one of what is offered, written into the box */
  take(this: HUD, p: Pick) {
    const box = this.root.querySelector('.chat-input') as HTMLInputElement;
    box.value = p.fill;
    box.setSelectionRange(p.fill.length, p.fill.length);
    this.suggest();
  },

  showOffer(this: HUD) {
    const panel = this.root.querySelector('.chat-orders') as HTMLElement, o = this.offered;
    panel.replaceChildren();
    this.toggle(panel, 'show', !!o);
    if (!o) return;
    // (every word of this is set as text and never as markup: a player's name is whatever they typed)
    const el = (tag: string, cls: string, text: string) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      n.textContent = text;
      return n;
    };
    if (o.order) {
      const head = el('div', 'co-head', `/${o.order.name}`);
      o.order.args.forEach((a, i) => head.append(' ', el(i === o.at ? 'u' : 'span', '', a)));
      panel.append(head);
    }
    // eight of them at a time, about the one that is lit
    const from = Math.max(0, Math.min(this.lit - 3, o.picks.length - 8));
    o.picks.slice(from, from + 8).forEach((p, i) => {
      const row = el('div', `co-row${from + i === this.lit ? ' on' : ''}`, '');
      row.append(el('b', '', p.label), el('span', '', p.note));
      // (pressed, not clicked: the box keeps the keyboard)
      row.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.take(p);
      });
      panel.append(row);
    });
    if (o.picks.length) panel.append(el('div', 'co-keys', `Tab takes it · ↑ ↓ choose${o.picks.length > 8 ? ` · ${o.picks.length} in all` : ''}${o.order ? '' : ' · Enter gives it'}`));
  },

  /** every channel lands in the one log, tagged and coloured by channel */
  /** @param role whoever said it is an admin or a mod: it is written before their name */
  /** @param tint an admin's own colour for their tag (not said: the rainbow) */
  /** @param perk from the store: [VIP] in purple before the name, a cup after it for a week after a coffee */
  chatLine(this: HUD, ch: ChatChannel | 'system' | 'pm', from: string, text: string, role?: Role | null, tint?: string, elite?: boolean, perk?: { vip?: boolean; cup?: boolean; over?: boolean; orig?: string; mid?: number; lead?: string }) {
    const log = this.root.querySelector('.chat-log') as HTMLElement;
    const n = document.createElement('div');
    n.className = 'chat-line';
    // (a party's or a nearby chat an admin overhears, not being in it: dimmer, and said so)
    if (perk?.over) {
      n.classList.add('over');
      n.title = 'Overheard: an admin sees every chat';
    }
    n.dataset.ch = ch;
    if (ch !== 'system') {
      if (role === 'admin' || role === 'mod') {
        n.dataset.role = role;
        const rank = document.createElement('em');
        rank.textContent = `[${role.toUpperCase()}]`;
        if (role === 'admin' && tint && /^#[0-9a-f]{6}$/i.test(tint)) {
          rank.className = 'plain';
          rank.style.color = tint;
        }
        n.append(rank);
      }
      if (perk?.vip) {
        const vip = document.createElement('em');
        vip.className = 'vip';
        vip.textContent = '[VIP]';
        n.append(vip);
      }
      const tag = document.createElement('i');
      tag.textContent = CHANNEL_LABEL[ch];
      const who = document.createElement('b');
      who.textContent = from;
      n.append(tag);
      if (elite) n.append(crownEl());
      n.append(who);
      if (perk?.cup) n.insertAdjacentHTML('beforeend', '<i class="cup" title="Bought the dev a coffee"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6h9v4.5a3.5 3.5 0 0 1-3.5 3.5H6a3.5 3.5 0 0 1-3.5-3.5z" fill="currentColor"/><path d="M11.5 7.2h1.2a1.8 1.8 0 0 1 0 3.6h-1.4" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 1.8c-.6.8.6 1.4 0 2.4M8 1.8c-.6.8.6 1.4 0 2.4" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/></svg></i>');
    }
    const body = document.createElement('span');
    body.textContent = text;
    // (what a player typed is theirs, or the translator's, and never the catalog's)
    if (ch !== 'system' || perk?.lead) body.dataset.raw = '';
    n.appendChild(body);
    if (perk?.lead) n.dataset.lead = perk.lead;
    if (perk?.mid !== undefined) n.dataset.mid = String(perk.mid);
    if (perk?.orig !== undefined) this.translated(n, body, (perk.lead ?? '') + perk.orig);
    log.appendChild(n);
    while (log.children.length > 60) log.firstChild?.remove();
    log.scrollTop = log.scrollHeight;
  },

  /** A line that came in another language: a mark, and a click on it (the chat open) shows what was typed. */
  translated(this: HUD, n: HTMLElement, body: HTMLElement, typed: string) {
    n.dataset.orig = typed;
    n.title = 'Translated: click to see what they typed';
    body.insertAdjacentHTML('beforebegin', '<i class="chat-tr" aria-hidden="true"></i>');
  },

  /** the translation of a line that went out as typed rather than wait for it */
  chatLate(this: HUD, mid: number, text: string) {
    const n = this.root.querySelector<HTMLElement>(`.chat-log [data-mid="${mid}"]`), body = n?.querySelector<HTMLElement>('span:last-child');
    if (!n || !body || n.dataset.orig !== undefined) return;
    this.translated(n, body, body.textContent ?? '');
    body.textContent = (n.dataset.lead ?? '') + text;
  },
};
