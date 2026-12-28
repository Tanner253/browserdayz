// The map as it is drawn each time: the marks, what lies under the pointer, and everything on the paper.
// (Methods of BigMap cut out of bigmap.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// BigMap.prototype as the file loads. Nothing in them was changed but `this: BigMap` said as the first parameter.)

import { drawPin, bookmark, drawLabel, distanceText } from '../bookmark';
import { type Box, layNames } from '../bigmap-names';
import { TOUCH } from '../../core/device';
import { playEdge } from '../../world/outline';
import { ZONA_VOID } from '../../sim/items';
import { westAt } from '../../world/zona';
import { WORLD_X0, WORLD_Z0, SQUARE_HALF, WORLD_X1, WORLD_Z1 } from '../../world/worldgen';
import type { MenuSpot } from '../hud';
import { vehicleMark } from '../minimap';
import { traderCoin } from '../minimap';
import { ARROW, COL0, GRID, ICON, INK, NO_TAGS, REGIONS, colName, onPaper, type BigMap } from '../bigmap';

export const drawMethods = {
  /** @param yaw the way the player faces, radians (0 = north, turning left is positive) */
  update(this: BigMap, x: number, z: number, yaw: number) {
    if (!this.open || !this.sheet) return;
    const m = this.me, live = this.live(), now = performance.now() / 1000;
    if (Math.abs(m.x - x) > 0.3 || Math.abs(m.z - z) > 0.3 || Math.abs(m.yaw - yaw) > 0.02) this.dirty = true;
    m.x = x;
    m.z = z;
    m.yaw = yaw;
    const v = this.view, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(2, Math.round(v.clientWidth * dpr)), Hh = Math.max(2, Math.round(v.clientHeight * dpr));
    if (v.width !== W || v.height !== Hh) {
      v.width = W;
      v.height = Hh;
      if (this.zoom > 0) this.clamp();
    }
    if (this.zoom === 0) {
      this.zoom = this.farthest();
      this.clamp();
      this.dirty = true;
    }
    if (!this.dirty && !live.pings.length) return;
    this.dirty = false;
    const g = this.g, k = this.perMetre(), u = dpr;
    const sx = (wx: number) => W / 2 + (wx - this.at.x) * k, sy = (wz: number) => Hh / 2 + (wz - this.at.z) * k;
    const on = (px: number, py: number, r = 0) => px > -r && py > -r && px < W + r && py < Hh + r;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#15170f';
    g.fillRect(0, 0, W, Hh);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    for (const s of this.sheet) {
      g.setTransform(k / s.S, 0, 0, k / s.S, sx(s.x0), sy(s.z0));
      g.drawImage(s.c, 0, 0);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    // The Zona's west line, drawn here at one width at any distance: on the sheet it is a metre or two wide, a hair
    // at the whole map's distance, and dark red down the red canyon it runs by (the owner, 2026-10-19: "the map does
    // not show the zona boundaries?"). Its words are put with the names, below.
    // (and the Zona's own line round the towns, drawn smaller on 2026-10-24, the same red but whole, at one width at any
    // distance as the owner drew it: on the sheet alone it was a hair at the whole map's distance)
    if (ZONA_VOID) {
      this.zonaPath ??= (() => {
        const p = new Path2D();
        for (const ring of playEdge()) {
          p.moveTo(ring[0].x, ring[0].z);
          for (let i = 1; i < ring.length - 1; i++) p.lineTo(ring[i].x, ring[i].z);
          p.closePath();
        }
        return p;
      })();
      g.save();
      g.setTransform(k, 0, 0, k, sx(0), sy(0));
      g.lineJoin = 'round';
      g.lineWidth = (5 * u) / k;
      g.strokeStyle = 'rgba(20, 8, 6, 0.5)';
      g.stroke(this.zonaPath);
      g.lineWidth = (2.6 * u) / k;
      g.strokeStyle = 'rgba(255, 64, 44, 0.95)';
      g.stroke(this.zonaPath);
      g.restore();
    }
    const zx = ZONA_VOID ? sx(westAt(220)) : NaN;
    const zonaOn = ZONA_VOID && sx(-2013) < W + 60 * u && sx(-1950) > -60 * u;
    if (zonaOn) {
      g.beginPath();
      for (let z = -776; z <= 776; z += 6) (z === -776 ? g.moveTo : g.lineTo).call(g, sx(westAt(z)), sy(z));
      g.lineWidth = 5 * u;
      g.strokeStyle = 'rgba(20, 8, 6, 0.55)';
      g.stroke();
      g.setLineDash([11 * u, 6 * u]);
      g.lineWidth = 2.4 * u;
      g.strokeStyle = 'rgba(255, 64, 44, 0.95)';
      g.stroke();
      g.setLineDash([]);
    }
    // (names as the owner's picture has them: light lettering on a dark halo, spaced)
    const text = (s: string, px: number, py: number, size: number, colour = '#f4eedc', weight = 700, spacing = 0.08) => {
      g.font = `${weight} ${Math.round(size * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
      g.letterSpacing = `${(size * u * spacing).toFixed(1)}px`;
      g.lineWidth = Math.max(2.5, size * u * 0.32);
      g.strokeStyle = 'rgba(10, 9, 6, 0.82)';
      g.lineJoin = 'round';
      g.strokeText(s, px, py);
      g.fillStyle = colour;
      g.fillText(s, px, py);
      g.letterSpacing = '0px';
    };
    const measure = (s: string, size: number, weight: number, spacing: number) => this.wide(s, size, weight, spacing, u);
    // (the scale's bar: a round number of metres, about a hand's width of the picture)
    const want = (170 * u) / k, metres = [10, 20, 50, 100, 200, 500, 1000].reduce((p, q) => (Math.abs(q - want) < Math.abs(p - want) ? q : p)), bar = metres * k;
    // Where every name goes, none on another nor under what is over the sheet (layNames): the title, the compass, the
    // legend and the square's box (hud.css), the grid's bands, the scale, and the Zona's words.
    const vr = v.getBoundingClientRect(), f = W / Math.max(1, vr.width), taken: Box[] = [];
    for (const el of this.root.querySelectorAll<HTMLElement>('.hm-cart, .hm-rose, .hm-legend, .hm-sector')) {
      const r = el.getBoundingClientRect();
      if (r.width) taken.push([(r.left - vr.left) * f, (r.top - vr.top) * f, (r.right - vr.left) * f, (r.bottom - vr.top) * f]);
    }
    if (this.shown.grid) {
      const x0 = Math.max(0, sx(WORLD_X0)), y0 = Math.max(0, sy(WORLD_Z0));
      taken.push([x0, y0, W, y0 + 17 * u], [x0, y0, x0 + 19 * u, Hh]);
    }
    taken.push([W - 22 * u - bar - 14 * u, Hh - 56 * u, W, Hh]);
    const zly = Math.min(Hh - 30 * u, Math.max(34 * u, sy(220)));
    if (zonaOn) {
      const b = measure(NO_TAGS, 15, 700, 0.08) + 15 * u * ARROW;
      taken.push([zx - 9 * u - b - 4 * u, zly - 16 * u, zx + 4 * u, zly + 6 * u]);
    }
    const laid = layNames({ spots: this.spots, regions: REGIONS, gases: this.gases, sx, sy, W, H: Hh, u, k, zoom: this.zoom, touch: TOUCH, names: this.shown.names, taken, measure });
    this.laid = laid.marks;
    // the regions, large and faint behind everything else, at any distance but the nearest
    g.globalAlpha = 0.9;
    for (const r of laid.regions) {
      g.textAlign = r.align;
      text(r.text, r.x, r.y, r.size, r.colour, 700, 0.22);
    }
    g.globalAlpha = 1;

    // the gas: the ground it lies on, hatched round
    for (const gas of this.gases) {
      const qx = sx(gas.x), qz = sy(gas.z), qr = gas.r * k;
      if (on(qx, qz, qr)) {
        g.beginPath();
        g.arc(qx, qz, qr, 0, Math.PI * 2);
        g.fillStyle = 'rgba(168, 190, 40, 0.3)';
        g.fill();
        g.setLineDash([7 * u, 5 * u]);
        g.lineWidth = 2 * u;
        g.strokeStyle = 'rgba(96, 112, 10, 0.95)';
        g.stroke();
        g.setLineDash([]);
      }
    }

    // what is kept where: each building that has anything in it, outlined in the colour of its step of the map
    if (this.shown.tiers.length) {
      const line = Math.max(2 * u, Math.min(4.5 * u, k * 1.1));
      for (const h of this.held) {
        if (!this.shown.tiers.includes(h.tier)) continue;
        const px = sx(h.x), py = sy(h.z), w = h.w * k, d = h.d * k;
        if (!on(px, py, Math.max(w, d) + line * 2)) continue;
        g.save();
        g.translate(px, py);
        g.rotate(-h.rot);
        // (a dark edge under the colour, so that a pale one is seen on paper; the colour laid over the building too, thinly)
        g.lineJoin = 'miter';
        g.strokeStyle = 'rgba(20, 18, 12, 0.9)';
        g.lineWidth = line + 2 * u;
        g.strokeRect(-w / 2 - line / 2, -d / 2 - line / 2, w + line, d + line);
        g.fillStyle = onPaper(h.tier);
        g.globalAlpha = 0.35;
        g.fillRect(-w / 2, -d / 2, w, d);
        g.globalAlpha = 1;
        g.strokeStyle = onPaper(h.tier);
        g.lineWidth = line;
        g.strokeRect(-w / 2 - line / 2, -d / 2 - line / 2, w + line, d + line);
        g.restore();
      }
    }

    // a well: a drop of water
    if (this.shown.wells) {
      const r = 6.5 * u;
      for (const t of live.wells) {
        const qx = sx(t.x), qz = sy(t.z);
        if (!on(qx, qz, r * 2)) continue;
        g.beginPath();
        g.moveTo(qx, qz - r * 1.5);
        g.bezierCurveTo(qx + r * 1.3, qz - r * 0.1, qx + r, qz + r, qx, qz + r);
        g.bezierCurveTo(qx - r, qz + r, qx - r * 1.3, qz - r * 0.1, qx, qz - r * 1.5);
        g.fillStyle = '#3f8fd0';
        g.fill();
        g.lineWidth = 1.6 * u;
        g.strokeStyle = INK;
        g.stroke();
      }
    }
    // the traders: a coin of the colour of what each sells, with its letter (the corner map's mark)
    for (const t of live.traders) {
      const qx = sx(t.x), qz = sy(t.z), r = (TOUCH ? 10 : 8.5) * u;
      if (!on(qx, qz, r)) continue;
      traderCoin(g, qx, qz, r, t);
    }
    // supply drops and helicopters down: a crate, for as long as it stands
    for (const d of live.drops) {
      const qx = sx(d.x), qz = sy(d.z), h = 7 * u;
      if (!on(qx, qz, h * 2)) continue;
      g.fillStyle = '#f39a2b';
      g.strokeStyle = INK;
      g.lineWidth = 1.8 * u;
      g.beginPath();
      g.rect(qx - h, qz - h * 0.8, h * 2, h * 1.6);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(qx - h, qz - h * 0.25);
      g.lineTo(qx + h, qz - h * 0.25);
      g.moveTo(qx, qz - h * 0.8);
      g.lineTo(qx, qz + h * 0.8);
      g.lineWidth = 1.2 * u;
      g.stroke();
    }
    // whoever carries a tag they took: a ring that beats, as on the corner map
    for (const p of live.pings) {
      const age = now - p.at, beat = (age * 1.4) % 1, qx = sx(p.x), qz = sy(p.z), r0 = 8 * u;
      g.lineWidth = 2.4 * u;
      g.strokeStyle = `rgba(214, 48, 24, ${0.9 * (1 - beat)})`;
      g.beginPath();
      g.arc(qx, qz, r0 * (0.6 + beat * 1.9), 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgb(214, 48, 24)';
      g.beginPath();
      g.arc(qx, qz, r0 * 0.6, 0, Math.PI * 2);
      g.fill();
    }

    // the places: each mark, with its name where layNames found room (the towns and the places that matter at any
    // distance, the small ones nearer); and the one pointed at, named over everything by its mark
    // (the gas's words with them, over the buildings, which covered a letter of them)
    for (const n of laid.gas) {
      if (!n) continue;
      g.textAlign = n.align;
      text(n.text, n.x, n.y, n.size, '#e8f08c');
    }
    if (this.shown.names) {
      const colour = (q: MenuSpot) => (q.tier && this.shown.tiers.includes(q.tier) ? '#fbf6e6' : '#e2dccb');
      for (const m of laid.marks) {
        // (its mark: a dark disc with a rim of its tier's colour, its sign in it)
        g.beginPath();
        g.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        g.fillStyle = 'rgba(16, 14, 10, 0.88)';
        g.fill();
        g.lineWidth = 1.4 * u;
        g.strokeStyle = m.s.tier ? onPaper(m.s.tier) : '#e8d9a8';
        g.stroke();
        const icon = ICON[m.s.kind];
        if (icon) {
          g.fillStyle = '#efe4c2';
          g.font = `700 ${Math.round(m.r * 1.26)}px 'Segoe UI Symbol', 'Barlow Condensed', sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(icon, m.x, m.y + 0.5 * u);
          g.textBaseline = 'alphabetic';
        }
        if (m.name) {
          g.textAlign = m.name.align;
          text(m.name.text, m.name.x, m.name.y, m.name.size, colour(m.s), m.name.weight);
        }
      }
      const m = this.hot && laid.marks.find((q) => q.s === this.hot && !q.name);
      if (m) {
        const name = m.s.name.toUpperCase(), tx = m.x + m.r + 6 * u, ty = m.y + m.size * u * 0.34, w = measure(name, m.size, 700, 0.08);
        g.fillStyle = 'rgba(14, 13, 11, 0.86)';
        g.fillRect(tx - 4 * u, m.y - m.size * u * 0.7, w + 10 * u, m.size * u * 1.4);
        g.textAlign = 'left';
        text(name, tx, ty, m.size, '#fbf6e6');
      }
    }

    // every vehicle nobody is in, each by its kind (vehicleMark): over the places' names, so that none is hidden under one (the hospital's helicopter was)
    if (this.shown.cars) {
      const h = 8 * u;
      for (const j of live.jeeps) {
        const qx = sx(j.x), qz = sy(j.z);
        if (on(qx, qz, h * 3)) vehicleMark(g, qx, qz, h, j.k, INK, 1.8 * u);
      }
    }
    // the grid's letters and numbers, along the top and down the left of the picture
    if (this.shown.grid) {
      // (along the sheet's own edges where the whole of it is in the picture, and the picture's where it runs off it)
      // (the bands along the world's top and down its west edge; the letters and numbers the square's, as they always
      // were: the ground west of it has none as yet)
      const half = SQUARE_HALF, x0 = Math.max(0, sx(WORLD_X0)), x1 = Math.min(W, sx(WORLD_X1)), y0 = Math.max(0, sy(WORLD_Z0)), y1 = Math.min(Hh, sy(WORLD_Z1));
      g.fillStyle = 'rgba(21, 23, 15, 0.82)';
      g.fillRect(x0, y0, x1 - x0, 17 * u);
      g.fillRect(x0, y0, 19 * u, y1 - y0);
      g.font = `700 ${Math.round(11 * u)}px 'JetBrains Mono', ui-monospace, monospace`;
      g.fillStyle = '#e9e4d8';
      g.textAlign = 'center';
      // (the columns across the whole world, from its west edge: they were the square's alone, and the west had none)
      for (let k = COL0; -half + (k + 0.5) * GRID < WORLD_X1; k++) {
        const px = sx(-half + (k + 0.5) * GRID);
        if (px > x0 + 24 * u && px < x1 - 6 * u) g.fillText(colName(k), px, y0 + 12.5 * u);
      }
      for (let i = 0; (i + 0.5) * GRID < 2 * SQUARE_HALF; i++) {
        const py = sy(-half + (i + 0.5) * GRID);
        if (py > y0 + 24 * u && py < y1 - 6 * u) g.fillText(String(i + 1), x0 + 9.5 * u, py + 4 * u);
      }
    }

    // a scale: a round number of metres, about a hand's width of the picture, as a bar in four on a dark panel
    {
      const m = metres, len = bar;
      const x1 = W - 22 * u, y1 = Hh - 22 * u;
      g.fillStyle = 'rgba(14, 13, 11, 0.86)';
      g.fillRect(x1 - len - 14 * u, y1 - 34 * u, len + 28 * u, 46 * u);
      g.strokeStyle = 'rgba(200, 180, 130, 0.45)';
      g.lineWidth = 1 * u;
      g.strokeRect(x1 - len - 14 * u, y1 - 34 * u, len + 28 * u, 46 * u);
      g.fillStyle = '#e4ddcc';
      for (let q = 0; q < 4; q++) if (q % 2 === 0) g.fillRect(x1 - len + (q * len) / 4, y1 - 8 * u, len / 4, 6 * u);
      g.strokeStyle = '#e4ddcc';
      g.strokeRect(x1 - len, y1 - 8 * u, len, 6 * u);
      g.font = `600 ${Math.round(10.5 * u)}px 'JetBrains Mono', ui-monospace, monospace`;
      g.textAlign = 'center';
      for (let q = 0; q <= 4; q += 2) {
        g.textAlign = q === 0 ? 'left' : q === 4 ? 'right' : 'center';
        g.fillText(q === 4 ? `${m} M` : String((m * q) / 4), x1 - len + (q * len) / 4 + (q === 4 ? 6 * u : 0), y1 - 14 * u);
      }
    }

    // everybody else, to an admin: a dot each, and their name (how, is the admin's to choose: see `drawPeople`)
    if (this.admin && ((this.adm.on && this.people.length) || this.adm.ring)) {
      g.save();
      this.drawPeople(g, sx, sy, W, Hh, u, k);
      g.restore();
    }
    // the next stop on the way down
    if (this.next) {
      const px = sx(this.next.x), py = sy(this.next.z), r = 8 * u;
      g.save();
      drawPin(g, px, py, r, { fill: '#ff8a1f', edge: '#2a1605', halo: 'rgba(255, 248, 224, 0.9)' });
      g.font = `700 ${Math.round(14 * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.lineWidth = 3 * u;
      g.strokeStyle = 'rgba(255, 248, 224, 0.9)';
      g.strokeText(this.next.name, px, py + 15 * u);
      g.fillStyle = '#8a3f06';
      g.fillText(this.next.name, px, py + 15 * u);
      g.restore();
    }
    // the others in the player's party: green, as their dots over their heads are
    if (this.mates.length) {
      g.save();
      g.font = `600 ${Math.round(13 * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
      g.textAlign = 'left';
      g.lineJoin = 'round';
      for (const q of this.mates) {
        const px = sx(q.x), py = sy(q.z), r = 5 * u;
        if (!on(px, py, 80 * u)) continue;
        g.beginPath();
        g.arc(px, py, r, 0, Math.PI * 2);
        g.fillStyle = '#86d46f';
        g.fill();
        g.lineWidth = 1.6 * u;
        g.strokeStyle = INK;
        g.stroke();
        g.lineWidth = 3 * u;
        g.strokeStyle = 'rgba(255, 248, 224, 0.9)';
        g.strokeText(q.name, px + r + 3 * u, py + 4 * u);
        g.fillStyle = '#2e5a22';
        g.fillText(q.name, px + r + 3 * u, py + 4 * u);
      }
      g.restore();
    }

    // the player's own bookmark (bookmark.ts): a pin, and how far it is from them
    const pin = bookmark();
    if (pin) {
      const qx = sx(pin.x), qz = sy(pin.z), r = 7 * u;
      if (on(qx, qz, 40 * u)) {
        // (as the player's own arrow is drawn on this sheet: red, ringed in cream, the owner's ink round that)
        drawPin(g, qx, qz, r, { fill: '#d2311b', edge: INK, halo: '#fff8e0' });
        drawLabel(g, distanceText(Math.hypot(pin.x - x, pin.z - z)), qx, qz + 15 * u, 14 * u);
      }
    }
    // (no tags west of the line, ever; east of it, only inside the Zona's own line, drawn on the sheet: 2026-10-24)
    if (zonaOn) {
      g.textAlign = 'right';
      text(NO_TAGS, zx - 9 * u, zly, 15, '#ff7a62');
      g.textAlign = 'left';
      const e = 15 * u, ax = zx - 9 * u - measure(NO_TAGS, 15, 700, 0.08) - e * 0.2, ay = zly - e * 0.34;
      g.beginPath();
      g.moveTo(ax, ay - e * 0.22);
      g.lineTo(ax - e * 0.4, ay);
      g.lineTo(ax, ay + e * 0.22);
      g.closePath();
      g.stroke();
      g.fill();
    }

    // you: an arrow pointing the way you face
    {
      const s = 11 * u;
      g.save();
      g.translate(sx(x), sy(z));
      g.rotate(-yaw);
      g.beginPath();
      g.moveTo(0, -s);
      g.lineTo(s * 0.62, s * 0.72);
      g.lineTo(0, s * 0.34);
      g.lineTo(-s * 0.62, s * 0.72);
      g.closePath();
      g.lineWidth = 4 * u;
      g.strokeStyle = '#fff8e0';
      g.stroke();
      g.fillStyle = '#d2311b';
      g.fill();
      g.lineWidth = 1.2 * u;
      g.strokeStyle = INK;
      g.stroke();
      g.restore();
    }
  },
};
