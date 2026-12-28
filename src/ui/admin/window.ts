// The admin panel's window: where it stands, how large it is, dragged and kept.
// (Methods of AdminUI cut out of admin-ui.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// AdminUI.prototype as the file loads. Nothing in them was changed but `this: AdminUI` said as the first parameter.)

import { GAP, MIN_H, MIN_W, OPEN_H, OPEN_W, WINDOW_KEPT, type Box, type EDGES, type AdminUI } from '../admin-ui';

export const windowMethods = {
  // ---------------------------------------------------------------- the window: where it stands, and how big

  /** where it opens when nothing is kept: most of the screen, in the middle of it, and no bigger than is any use on a very large one */
  home(this: AdminUI): Box {
    const W = window.innerWidth, H = window.innerHeight, w = Math.min(Math.round(W * 0.86), OPEN_W), h = Math.min(Math.round(H * 0.84), OPEN_H);
    return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h };
  },

  /** the least it may be made on this screen */
  least(this: AdminUI) {
    return { w: Math.min(MIN_W, Math.max(280, window.innerWidth - GAP * 2)), h: Math.min(MIN_H, Math.max(220, window.innerHeight - GAP * 2)) };
  },

  /** The window put where it was left (or where it opens): never bigger than the screen, and never off it. */
  fit(this: AdminUI) {
    const W = window.innerWidth, H = window.innerHeight, b = this.box ?? this.home(), min = this.least();
    const w = Math.max(min.w, Math.min(b.w, W - GAP * 2)), h = Math.max(min.h, Math.min(b.h, H - GAP * 2));
    const x = Math.max(GAP, Math.min(b.x, W - GAP - w)), y = Math.max(GAP, Math.min(b.y, H - GAP - h));
    this.shown = { x, y, w, h };
    const s = this.root.style;
    s.left = `${x}px`;
    s.top = `${y}px`;
    s.width = `${w}px`;
    s.height = `${h}px`;
    // (how its pages are laid out goes by its own width, not the screen's)
    this.root.classList.toggle('narrow', w < 900);
  },

  /** an edge, a corner or the bar taken hold of: the window goes with the pointer until it is let go, and is kept there */
  grab(this: AdminUI, e: PointerEvent, edge: 'move' | (typeof EDGES)[number]) {
    if (e.button !== 0) return;
    e.preventDefault();
    const at = e.currentTarget as HTMLElement, from = { ...this.shown }, x0 = e.clientX, y0 = e.clientY, min = this.least();
    try {
      at.setPointerCapture(e.pointerId);
    } catch {
      /* a pointer that is already gone */
    }
    const move = (m: PointerEvent) => {
      const W = window.innerWidth, H = window.innerHeight, dx = m.clientX - x0, dy = m.clientY - y0, b = { ...from };
      if (edge === 'move') {
        b.x = from.x + dx;
        b.y = from.y + dy;
      } else {
        if (edge.includes('e')) b.w = Math.max(min.w, Math.min(from.w + dx, W - GAP - from.x));
        if (edge.includes('s')) b.h = Math.max(min.h, Math.min(from.h + dy, H - GAP - from.y));
        if (edge.includes('w')) {
          b.x = Math.max(GAP, Math.min(from.x + dx, from.x + from.w - min.w));
          b.w = from.x + from.w - b.x;
        }
        if (edge.includes('n')) {
          b.y = Math.max(GAP, Math.min(from.y + dy, from.y + from.h - min.h));
          b.h = from.y + from.h - b.y;
        }
      }
      this.box = b;
      this.fit();
    };
    const up = () => {
      at.removeEventListener('pointermove', move);
      at.removeEventListener('pointerup', up);
      at.removeEventListener('pointercancel', up);
      this.root.classList.remove('moving');
      // (kept as it stands on the screen, not as far as the pointer was dragged past the edge of it)
      if (this.box) this.box = { ...this.shown };
      this.keepBox();
    };
    at.addEventListener('pointermove', move);
    at.addEventListener('pointerup', up);
    at.addEventListener('pointercancel', up);
    this.root.classList.add('moving');
  },

  keepBox(this: AdminUI) {
    try {
      if (this.box) localStorage.setItem(WINDOW_KEPT, JSON.stringify(this.box));
      else localStorage.removeItem(WINDOW_KEPT);
    } catch {
      /* a browser that keeps nothing: it lasts as long as the page does */
    }
  },

  /** the window back where it opens, at the size it opens */
  resetLayout(this: AdminUI) {
    this.box = null;
    this.keepBox();
    this.fit();
  },
};
