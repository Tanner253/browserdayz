// The map's paper: the sheet it is drawn on once, ahead of time, and its words.
// (Methods of BigMap cut out of bigmap.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// BigMap.prototype as the file loads. Nothing in them was changed but `this: BigMap` said as the first parameter.)

import { breathe } from '../../core/breathe';
import { layNames } from '../bigmap-names';
import { TOUCH } from '../../core/device';
import { playEdge } from '../../world/outline';
import { ZONA_VOID } from '../../sim/items';
import { swampShore } from '../../world/worldgen/west-water';
import { SQUARE_HALF, WORLD_X0, WORLD_Z0, WORLD_Z1, WORLD_NX, CELL, SEA_LEVEL, BUILDING_FOOTPRINT } from '../../world/worldgen';
import type { MenuSpot } from '../hud';
import { CONTOUR, GRID, NO_TAGS, PAPER, REGIONS, SNOW_ON, colName, mix, vnoise, type Area, type Sheet, type BigMap } from '../bigmap';

export const sheetMethods = {
  hold(this: BigMap, s: MenuSpot | null) {
    if (s === this.hot) return;
    this.hot = s;
    this.dirty = true;
  },

  /**
   * The sheet is printed before anybody opens the map, a strip of it in each frame's spare time. Printed whole
   * the first time M was pressed, it was a quarter of a second in which nothing moved (257 and 284 ms measured).
   */
  ahead(this: BigMap) {
    if (this.sheet || this.press) return;
    const press = (this.press = this.printing());
    void (async () => {
      for (;;) {
        await breathe();
        // (opened before it was done: it was finished there and then, in `print`)
        if (this.press !== press) return;
        const step = press.next();
        if (!step.done) continue;
        this.sheet = step.value;
        this.press = null;
        this.dirty = true;
        return void this.wordsAhead();
      }
    })();
  },

  /** the sheet whole, now: what is left of it, if it was being printed ahead */
  print(this: BigMap): Sheet[] {
    const press = this.press ?? this.printing();
    for (;;) {
      const step = press.next();
      if (step.done) return step.value;
    }
  },

  /**
   * The square at the sheet's own fineness, as it was printed before the world grew west; and the ground west of it
   * (ground only, as yet: 2026-10-16) at half that, which is half the memory again and not a third of it.
   */
  *printing(this: BigMap): Generator<void, Sheet[]> {
    const square = yield* this.printed({ x0: -SQUARE_HALF, z0: -SQUARE_HALF, x1: SQUARE_HALF, z1: SQUARE_HALF, S: this.S });
    const west = yield* this.printed({ x0: WORLD_X0, z0: WORLD_Z0, x1: -SQUARE_HALF, z1: WORLD_Z1, S: this.S / 2 });
    return [west, square];
  },

  *printed(this: BigMap, a: Area): Generator<void, Sheet> {
    const world = this.world, S = a.S, NW = Math.round((a.x1 - a.x0) * S), NH = Math.round((a.z1 - a.z0) * S);
    const c = document.createElement('canvas');
    c.width = NW;
    c.height = NH;
    const g = c.getContext('2d')!;
    const img = g.createImageData(NW, NH), D = img.data;
    // (the samples of the world's net the part covers: `nx` across from column `ox`, `nz` down from row `oz`)
    const H = world.heights, R = WORLD_NX, ox = (a.x0 - WORLD_X0) / CELL, oz = (a.z0 - WORLD_Z0) / CELL, nx = (a.x1 - a.x0) / CELL + 1, nz = (a.z1 - a.z0) / CELL + 1;
    // (how high and low the ground goes, read over the square as it always was, so that every part is coloured alike)
    let lo = 1e9, hi = -1e9;
    const side = (2 * SQUARE_HALF) / CELL + 1, sx0 = (-SQUARE_HALF - WORLD_X0) / CELL, sz0 = (-SQUARE_HALF - WORLD_Z0) / CELL;
    for (let i = 0; i < side * side; i += 5) {
      const h = H[(sz0 + Math.floor(i / side)) * R + sx0 + (i % side)];
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    // the ground's height under every point of a row of the sheet
    const row = (py: number, out: Float32Array) => {
      const fz = (Math.min(NH - 1, py) / (NH - 1)) * (nz - 1), z0 = Math.min(nz - 2, fz | 0), tz = fz - z0;
      for (let px = 0; px <= NW; px++) {
        const fx = (Math.min(NW - 1, px) / (NW - 1)) * (nx - 1), x0 = Math.min(nx - 2, fx | 0), tx = fx - x0, i = (oz + z0) * R + ox + x0;
        out[px] = (H[i] * (1 - tx) + H[i + 1] * tx) * (1 - tz) + (H[i + R] * (1 - tx) + H[i + R + 1] * tx) * tz;
      }
    };
    let prev = new Float32Array(NW + 1), cur = new Float32Array(NW + 1), next = new Float32Array(NW + 1);
    const sand = world.sand;
    row(0, cur);
    prev.set(cur);
    for (let y = 0; y < NH; y++) {
      row(y + 1, next);
      const wz = a.z0 + (y + 0.5) / S;
      for (let x = 0; x < NW; x++) {
        const h = cur[x], wx = a.x0 + (x + 0.5) / S;
        // how steep, metres in a metre, across and down the sheet
        const dx = (cur[x + 1] - cur[x > 0 ? x - 1 : 0]) * 0.5 * S, dz = (next[x] - prev[x]) * 0.5 * S;
        // The light: from the north-west and high, on ground made 2.6 times as steep as it is, so that the valley's low
        // hills read as well as the ridge and the dunes (the owner's picture: the land stands up off the sheet).
        const ux = -dx * 2.6, uz = -dz * 2.6, lam = Math.max(0, (-0.58 * ux + 0.67 - 0.58 * uz) / Math.hypot(ux, 1, uz));
        const lit = Math.min(1.28, Math.max(0.42, 0.32 + lam * 1.0));
        const steep = Math.hypot(dx, dz), k = (h - lo) / Math.max(1, hi - lo);
        const si = sand ? ((oz + Math.round((Math.min(NH - 1, y) / (NH - 1)) * (nz - 1))) * R + ox + Math.round((x / (NW - 1)) * (nx - 1))) * 4 : -1;
        const desert = si >= 0 ? sand![si] / 255 : 0;
        const n1 = vnoise(wx, wz, 90), n2 = vnoise(wx + 913, wz - 377, 23);
        // the country: lush low down and in the wet, olive and drier up the hills, in patches as fields and meadows are
        let c = mix(mix(PAPER.lush, PAPER.dry, Math.min(1, Math.max(0, k * 1.1 + (n1 - 0.5) * 0.7))), PAPER.field, n2 > 0.72 ? (n2 - 0.72) * 2 : 0);
        c = mix(c, mix(PAPER.sand, PAPER.dune, n1), desert);
        // rock where it is steep: the desert's and the canyon's red, in beds a metre or so thick; elsewhere grey stone
        if (steep > 0.7) {
          const band = 0.94 + 0.07 * Math.sin(h * 0.85 + n2 * 2.4);
          c = mix(c, desert > 0.3 ? PAPER.red.map((v) => v * band) : PAPER.stone, Math.min(1, (steep - 0.7) * 1.4));
        }
        if (h > SNOW_ON) c = mix(c, PAPER.snow, Math.min(1, (h - SNOW_ON) / 12));
        let shade = lit * (0.94 + k * 0.1);
        // the sea: deeper further out, and no light or shade on it
        if (h < SEA_LEVEL) {
          c = mix(PAPER.shallow, PAPER.deep, Math.min(1, (SEA_LEVEL - h) / 10));
          shade = 1;
        }
        let r = c[0] * shade, gr = c[1] * shade, bl = c[2] * shade;
        // a contour every twenty-five metres, faint: the light and shade say the rest
        const a0 = Math.floor(h / CONTOUR), ar = Math.floor(cur[x + 1] / CONTOUR), ad = Math.floor(next[x] / CONTOUR);
        if (h >= SEA_LEVEL && steep < 0.45 && (a0 !== ar || a0 !== ad)) {
          r += (40 - r) * 0.22;
          gr += (32 - gr) * 0.22;
          bl += (20 - bl) * 0.22;
        }
        const i = (y * NW + x) * 4;
        D[i] = r;
        D[i + 1] = gr;
        D[i + 2] = bl;
        D[i + 3] = 255;
      }
      const t = prev;
      prev = cur;
      cur = next;
      next = t;
      // (a strip of sixteen rows put down, and a pause)
      if ((y & 15) === 15 || y === NH - 1) {
        const from = y - (y & 15);
        g.putImageData(img, 0, 0, 0, from, NW, y - from + 1);
        yield;
      }
    }
    const X = (wx: number) => (wx - a.x0) * S, Y = (wz: number) => (wz - a.z0) * S;
    // The woods: every tree a canopy (the owner's picture: woods that read as forest, not a faint wash), its shadow
    // to the south-east, its crown, and its lit north-west side, each laid for all the trees at once.
    const crowns = world.trees.filter((t) => !t.kind.startsWith('bush'));
    const pass = (fill: string, r: number, off: number) => {
      g.fillStyle = fill;
      g.beginPath();
      for (const t of crowns) {
        const px = X(t.x) + off * S, py = Y(t.z) + off * S;
        g.moveTo(px + r * S, py);
        g.arc(px, py, r * S, 0, Math.PI * 2);
      }
      g.fill();
    };
    pass('rgba(12, 22, 8, 0.22)', 3.6, 1.1);
    yield;
    pass('rgba(38, 66, 30, 0.62)', 3.1, 0);
    yield;
    pass('rgba(96, 134, 58, 0.32)', 1.5, -0.9);
    yield;
    // the lakes, the swamp and the river, deep blue with a light bank (the swamp's water greener, as its reeds are through it)
    for (const lake of world.water?.lakes ?? []) {
      g.beginPath();
      // (the swamp by its own shore, as its ground is made: its water's outline is the plan's box, a rectangle on the sheet)
      (lake.swamp ? swampShore : lake.outline).forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
      g.closePath();
      g.fillStyle = lake.swamp ? 'rgba(52, 96, 84, 0.72)' : 'rgba(34, 84, 128, 0.94)';
      g.fill();
      g.strokeStyle = lake.swamp ? 'rgba(150, 186, 150, 0.5)' : 'rgba(150, 196, 220, 0.75)';
      g.lineWidth = 1.6 * S;
      g.stroke();
    }
    g.lineJoin = g.lineCap = 'round';
    for (const [extra, colour] of [[2.4, 'rgba(18, 40, 64, 0.85)'], [0, 'rgba(64, 128, 182, 0.95)']] as [number, string][]) {
      g.strokeStyle = colour;
      for (const river of world.water?.rivers ?? []) {
        for (let i = 1; i < river.pts.length; i++) {
          const [ax, az, , aw] = river.pts[i - 1], [bx, bz] = river.pts[i];
          g.lineWidth = Math.max(1.5, (aw + extra) * S);
          g.beginPath();
          g.moveTo(X(ax), Y(az));
          g.lineTo(X(bx), Y(bz));
          g.stroke();
        }
      }
    }
    yield;
    // the grid: hundred-metre squares, plain to see on the darker land (the owner, 2026-10-16: "make the grid lines more
    // prominent by default so its easier for people to tell where the grids are")
    g.strokeStyle = 'rgba(8, 12, 8, 0.32)';
    g.lineWidth = Math.max(1, S * 0.7);
    // (laid from the square's corner, wherever the part is: one grid the world over)
    const gx = (((-SQUARE_HALF - a.x0) % GRID) + GRID) % GRID, gz = (((-SQUARE_HALF - a.z0) % GRID) + GRID) % GRID;
    for (let m = gx; m <= a.x1 - a.x0; m += GRID) {
      g.beginPath();
      g.moveTo(m * S, 0);
      g.lineTo(m * S, NH);
      g.stroke();
    }
    for (let m = gz; m <= a.z1 - a.z0; m += GRID) {
      g.beginPath();
      g.moveTo(0, m * S);
      g.lineTo(NW, m * S);
      g.stroke();
    }
    // and each square's name faint in its top corner ("im in C12 for example is helpful to people")
    g.fillStyle = 'rgba(248, 242, 222, 0.42)';
    g.font = `600 ${Math.max(7, Math.round(GRID * S * 0.11))}px 'JetBrains Mono', ui-monospace, monospace`;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    for (let m = gx - GRID; m <= a.x1 - a.x0; m += GRID) {
      const k = Math.round((a.x0 + m + SQUARE_HALF) / GRID);
      for (let n = gz - GRID; n <= a.z1 - a.z0; n += GRID) {
        const row = Math.round((a.z0 + n + SQUARE_HALF) / GRID) + 1;
        if (row < 1 || a.x0 + m + GRID <= WORLD_X0) continue;
        g.fillText(`${colName(k)}${row}`, Math.max(m, 0) * S + 3, Math.max(n, 0) * S + 3);
      }
    }
    g.textBaseline = 'alphabetic';
    // the roads: cream, cased in dark (the owner's picture)
    g.lineJoin = g.lineCap = 'round';
    for (const [extra, colour] of [[3, '#211c14'], [0, '#e6d8b0']] as [number, string][]) {
      for (const road of [world.road, ...world.roads]) {
        const pts = road.points;
        g.strokeStyle = colour;
        g.lineWidth = (road.width + extra) * S;
        g.beginPath();
        for (let i = 0; i < pts.length; i += 3) {
          if (i === 0) g.moveTo(X(pts[i]), Y(pts[i + 2]));
          else g.lineTo(X(pts[i]), Y(pts[i + 2]));
        }
        g.stroke();
      }
    }
    // the ways that are not roads, each as a map draws what it is (`Way`): a cart track in long strokes, a foot
    // path in a finer broken line, as a way that is walked and not driven (and one few come by, finer still); pale on
    // a thin dark line, to be seen on the dark country
    for (const [extra, colour] of [[1.2, 'rgba(24, 20, 14, 0.7)'], [0, 'rgba(232, 218, 178, 0.9)']] as [number, string][]) {
      g.strokeStyle = colour;
      for (const path of world.paths) {
        g.lineWidth = ((path.driven ? 1.9 : path.faint ? 1.1 : 1.4) + extra) * S;
        g.setLineDash(path.driven ? [9 * S, 3 * S] : path.faint ? [2 * S, 4 * S] : [3 * S, 3 * S]);
        g.beginPath();
        path.line.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
        g.stroke();
      }
    }
    g.setLineDash([]);
    yield;
    // every building, by its own footprint: a dark roof with a lit edge
    for (const [grow, colour] of [[0.8, 'rgba(226, 214, 180, 0.55)'], [0, '#29241e']] as [number, string][]) {
      g.fillStyle = colour;
      for (const b of world.buildings) {
        const [w, d] = BUILDING_FOOTPRINT[b.type];
        g.save();
        g.translate(X(b.x), Y(b.z));
        g.rotate(-b.rot);
        g.fillRect((-w / 2 - grow) * S, (-d / 2 - grow) * S, (w + grow * 2) * S, (d + grow * 2) * S);
        g.restore();
      }
    }
    g.fillStyle = '#29241e';
    for (const s of world.solids) {
      g.beginPath();
      g.arc(X(s.x), Y(s.z), Math.max(1.2, s.r) * S, 0, Math.PI * 2);
      g.fill();
    }
    yield;
    // The line round the Zona: tags are earned inside it. It is drawn as a boundary is printed: one thin line
    // the whole way round, and a band of its colour laid along the inside of it, fading inward, which says at
    // any point of it which side is the Zona. (It was a dashed arc for each round the Zona is made of, and read
    // as a row of circles: "i dont like the segmented circles".)
    g.beginPath();
    // (no line while the Zona voids nothing: ZONA_VOID, off until there are bases)
    for (const ring of ZONA_VOID ? playEdge() : []) {
      g.moveTo(X(ring[0].x), Y(ring[0].z));
      for (let i = 1; i < ring.length - 1; i++) g.lineTo(X(ring[i].x), Y(ring[i].z));
      g.closePath();
    }
    // (the band: the same line stroked wider and wider, faintly, with all of it that falls outside cut away)
    g.save();
    g.clip('evenodd');
    g.strokeStyle = 'rgba(150, 38, 28, 0.024)';
    for (let k = 1; k <= 12; k++) {
      g.lineWidth = k * 3 * S;
      g.stroke();
    }
    g.restore();
    g.strokeStyle = 'rgba(150, 38, 28, 0.9)';
    g.lineWidth = 1.4 * S;
    g.stroke();
    return { c, x0: a.x0, z0: a.z0, S };
  },

  wide(this: BigMap, s: string, size: number, weight: number, spacing: number, u: number) {
    const key = `${weight}|${size * u}|${spacing}|${s}`, had = this.widths.get(key), g = this.g;
    if (had !== undefined) return had;
    g.font = `${weight} ${Math.round(size * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
    g.letterSpacing = `${(size * u * spacing).toFixed(1)}px`;
    const w = g.measureText(s).width;
    g.letterSpacing = '0px';
    if (this.widths.size > 4000) this.widths.clear();
    this.widths.set(key, w);
    return w;
  },

  /**
   * The words the map opens with, measured before anybody opens it, one in a frame's spare time (2026-12-27). The names
   * are laid once with every place in the middle of the picture, their widths guessed, for the list of what will be asked.
   */
  async wordsAhead(this: BigMap) {
    await document.fonts?.ready;
    const u = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth * u, H = window.innerHeight * u, zoom = this.zoom || this.farthest(W, H);
    const k = (Math.min(W, H) / (2 * SQUARE_HALF)) * zoom, asked = new Map<string, [string, number, number, number]>([['', [NO_TAGS, 15, 700, 0.08]]]);
    const measure = (s: string, size: number, weight: number, spacing: number) => (asked.set(`${weight}|${size}|${spacing}|${s}`, [s, size, weight, spacing]), s.length * size * u * 0.5);
    layNames({ spots: this.spots, regions: REGIONS, gases: this.gases, sx: () => W / 2, sy: () => H / 2, W, H, u, k, zoom, touch: TOUCH, names: this.shown.names, taken: [], measure });
    for (const [s, size, weight, spacing] of asked.values()) {
      await breathe();
      this.wide(s, size, weight, spacing, u);
    }
  },
};
