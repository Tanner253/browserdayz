// What forty years and the last one left on PRIOZERNY's walls and streets (2026-12-28; the coordinator of the first pictures:
// "far too clean and even"): soot over a burnt flat's window, rust run down from a balcony, the damp under a parapet,
// posters, chalk and paint, shop boards, laundry nobody took in, a crossing's bars, a manhole. Every one is a flat piece
// of one picture, painted here once and lying a finger off what it is on, so that all of it is one thing to draw.
//
// Put down while the houses are planned (src/world/priozerny/dress.ts) and the streets laid; made into one piece by city.ts.

import * as THREE from 'three';

export interface Mark { p: THREE.Vector3[]; cell: string; alpha: number; /** drawn after the rest: it hangs before them */ late?: boolean }
export const marks: Mark[] = [];

/** one on a wall: `m` the wall's own frame (x along it, y up, z out of it), from x0 to x1 and y0 to y1 */
export function mark(m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, cell: string, alpha = 1, z = 0.012, late = false) {
  marks.push({ p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => new THREE.Vector3(x, y, z).applyMatrix4(m)), cell, alpha, late });
}
/** one on the ground: its middle, half its size each way, turned (its top toward (sin, cos)) */
export function ground(H: (x: number, z: number) => number, x: number, z: number, hx: number, hz: number, rot: number, cell: string, alpha = 1, lift = 0.065) {
  const c = Math.cos(rot), s = Math.sin(rot);
  marks.push({ p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const u = a * hx, v = b * hz, px = x - u * c + v * s, pz = z + u * s + v * c; return new THREE.Vector3(px, H(px, pz) + lift, pz); }), cell, alpha });
}

type Draw = (g: CanvasRenderingContext2D, w: number, h: number, d: () => number) => void;
const dice = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** black smoke gone up a wall from a window's head: thick at the foot, spread and thin at the top */
const soot: Draw = (g, w, h, d) => {
  for (let i = 0; i < 900; i++) {
    const t = d() ** 1.4, y = h * (1 - t), x = w / 2 + (d() - 0.5) * w * (0.42 + 0.42 * t) * (0.7 + 0.3 * Math.sin(t * 9 + i)), r = w * (0.05 + 0.1 * d());
    const q = g.createRadialGradient(x, y, 0, x, y, r), a = 0.13 * (1 - t) ** 1.3 * (0.4 + d());
    q.addColorStop(0, `rgba(14,12,10,${a})`); q.addColorStop(1, 'rgba(14,12,10,0)');
    g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
};
/** runs of rain and rust from an edge above: `rgb` its colour, how many, and how far down */
const runs = (rgb: string, many: number, deep: number): Draw => (g, w, h, d) => {
  for (let i = 0; i < many; i++) {
    const x = w * (0.04 + 0.92 * d()), W = 2 + d() * d() * w * 0.09, L = h * (0.2 + 0.8 * d() * deep), a = 0.10 + 0.34 * d(), q = g.createLinearGradient(0, 0, 0, L);
    q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.35, `rgba(${rgb},${a * 0.7})`); q.addColorStop(1, `rgba(${rgb},0)`);
    for (let k = 0; k < 4; k++) { g.fillStyle = q; g.globalAlpha = 0.4; g.fillRect(x - (W * (4 - k)) / 8, 0, (W * (4 - k)) / 4, L * (1 - k * 0.06)); }
  }
  g.globalAlpha = 1;
  const q = g.createLinearGradient(0, 0, 0, h * 0.22);
  q.addColorStop(0, `rgba(${rgb},0.42)`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(w * 0.02, 0, w * 0.96, h * 0.22);
  // (its two sides fade: a run has no edge)
  g.globalCompositeOperation = 'destination-out';
  for (const s of [0, 1]) { const e = g.createLinearGradient(s ? w : 0, 0, s ? w * 0.86 : w * 0.14, 0); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(s ? w * 0.86 : 0, 0, w * 0.14, h); }
  g.globalCompositeOperation = 'source-over';
};
/** scratches and bald spots through what is painted, by which it is old */
const wear = (g: CanvasRenderingContext2D, w: number, h: number, d: () => number, much: number) => {
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < much; i++) { g.globalAlpha = 0.25 + 0.75 * d(); g.beginPath(); g.ellipse(d() * w, d() * h, 1 + d() * d() * w * 0.05, 1 + d() * d() * h * 0.05, d() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
};
/** letters as large as fit */
const text = (g: CanvasRenderingContext2D, s: string, x: number, y: number, w: number, h: number, ink: string, font = 'bold %px "Arial Narrow", Arial, sans-serif', space = 0) => {
  g.font = font.replace('%', String(h));
  if (space) (g as unknown as { letterSpacing: string }).letterSpacing = `${space}px`;
  const m = g.measureText(s).width;
  g.save(); g.translate(x, y); g.scale(Math.min(1, w / m), 1); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, space / 2, 0); g.restore();
  if (space) (g as unknown as { letterSpacing: string }).letterSpacing = '0px';
};
/** a shop's board: painted tin, its edge, its letters, rust at its rivets */
const board = (s: string, field: string, ink: string, font?: string): Draw => (g, w, h, d) => {
  g.fillStyle = field; g.fillRect(0, 0, w, h);
  g.strokeStyle = ink; g.globalAlpha = 0.5; g.lineWidth = 3; g.strokeRect(7, 7, w - 14, h - 14); g.globalAlpha = 1;
  text(g, s, w / 2, h / 2 + 2, w - 46, h * 0.66, ink, font);
  for (let i = 0; i < 16; i++) { const x = d() * w, y = d() < 0.5 ? d() * 14 : h - d() * 14, r = 4 + d() * 20, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(84,40,18,0.85)'); q.addColorStop(1, 'rgba(84,40,18,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  g.fillStyle = 'rgba(40,36,28,0.22)'; g.fillRect(0, 0, w, h);
};
/** paint from a brush or a can, as somebody in a hurry writes */
const scrawl = (lines: string[], ink: string): Draw => (g, w, h, d) => {
  lines.forEach((s, i) => { g.save(); g.translate(w / 2 + (d() - 0.5) * 10, (h * (i + 0.5)) / lines.length); g.rotate((d() - 0.5) * 0.09); text(g, s, 0, 0, w * 0.94, (h / lines.length) * 0.78, ink, 'italic 900 %px "Comic Sans MS", "Segoe Print", cursive'); g.restore(); });
  g.fillStyle = ink;
  for (let i = 0; i < 7; i++) { const x = w * (0.1 + 0.8 * d()), y = h * (0.3 + 0.4 * d()); g.globalAlpha = 0.6; g.fillRect(x, y, 2 + d() * 2, 8 + d() * h * 0.24); }
  g.globalAlpha = 1;
  wear(g, w, h, d, 120);
};
const poster = (top: string, big: string, foot: string, field: string, ink: string, art: Draw): Draw => (g, w, h, d) => {
  g.fillStyle = field; g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.rect(w * 0.06, h * 0.13, w * 0.88, h * 0.56); g.clip(); g.translate(w * 0.06, h * 0.13); art(g, w * 0.88, h * 0.56, d); g.restore();
  text(g, top, w / 2, h * 0.07, w * 0.86, h * 0.07, ink); text(g, big, w / 2, h * 0.78, w * 0.88, h * 0.13, ink, '900 %px Impact, "Arial Black", Arial'); text(g, foot, w / 2, h * 0.92, w * 0.86, h * 0.06, ink);
  g.fillStyle = 'rgba(90,74,44,0.28)'; g.fillRect(0, 0, w, h);
  // (torn: a corner gone, a strip off its edge)
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); const c = Math.floor(d() * 4), sx = c % 2, sy = c >> 1, tx = w * (0.2 + 0.4 * d()), ty = h * (0.12 + 0.26 * d());
  g.moveTo(sx * w, sy * h); for (let k = 0; k <= 9; k++) { const t = k / 9; g.lineTo(sx * w + (sx ? -1 : 1) * tx * (1 - t) * (0.85 + 0.3 * d()), sy * h + (sy ? -1 : 1) * ty * t * (0.85 + 0.3 * d())); } g.fill();
  g.globalCompositeOperation = 'source-over'; wear(g, w, h, d, 50);
};
const fill = (c: string): Draw => (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); };
const star = (g: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string) => { g.fillStyle = ink; g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, q = k % 2 ? r * 0.4 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
/** cloth on a line: what it is drawn as, its creases, its shade */
const cloth = (shape: (g: CanvasRenderingContext2D, w: number, h: number) => void, colour: string, stripe?: string): Draw => (g, w, h, d) => {
  g.fillStyle = colour; g.beginPath(); shape(g, w, h); g.fill();
  g.globalCompositeOperation = 'source-atop';
  if (stripe) { g.fillStyle = stripe; for (let k = 0; k < 9; k += 2) g.fillRect(0, (h * k) / 9, w, h / 18); }
  for (let i = 0; i < 14; i++) { const x = d() * w, q = g.createLinearGradient(x, 0, x + w * 0.12, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, `rgba(20,20,26,${0.1 + 0.16 * d()})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x, 0, w * 0.12, h); }
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(70,60,40,0.05)'); q.addColorStop(1, 'rgba(70,60,40,0.4)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
};
const shirt = (g: CanvasRenderingContext2D, w: number, h: number) => { for (const [x, y] of [[0.3, 0], [0.7, 0], [1, 0.3], [0.86, 0.42], [0.74, 0.3], [0.76, 1], [0.24, 1], [0.26, 0.3], [0.14, 0.42], [0, 0.3]]) g.lineTo(x * w, y * h); };
const trousers = (g: CanvasRenderingContext2D, w: number, h: number) => { for (const [x, y] of [[0.12, 0], [0.88, 0], [0.98, 1], [0.6, 1], [0.5, 0.36], [0.4, 1], [0.02, 1]]) g.lineTo(x * w, y * h); };
const sheet = (g: CanvasRenderingContext2D, w: number, h: number) => { g.moveTo(0, 0); for (let k = 0; k <= 8; k++) g.lineTo((w * k) / 8, k % 2 ? 6 : 0); g.lineTo(w, h * 0.97); g.lineTo(0, h); };

/** a mosaic of smalti on a house's blind end: the lake, the sun over it, a gull, the town's name */
const mosaic: Draw = (g, w, h, d) => {
  const n = 74, s = w / n;
  for (let j = 0; j * s < h; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n, y = ((j + 0.5) * s) / h, r = Math.hypot(x - 0.62, (y - 0.32) * (h / w)), wave = y - 0.56 - 0.03 * Math.sin(x * 19 + Math.floor((y - 0.5) * 16) * 1.9), hill = 0.52 - 0.16 * Math.max(0, 1 - Math.abs(x - 0.2) * 4.2) - 0.1 * Math.max(0, 1 - Math.abs(x - 0.42) * 5);
    const fish = Math.hypot((x - 0.34) * 1.0, (y - 0.77) * 2.4) < 0.17 || (x > 0.48 && x < 0.58 && Math.abs(y - 0.77) < (x - 0.48) * 0.7);
    let c = r < 0.15 ? [206, 88, 40] : r < 0.25 && Math.floor(Math.atan2(y - 0.32, x - 0.62) * 5.1) % 2 ? [214, 150, 60] : [196, 178, 130];
    if (y > hill) c = [88, 104, 72];
    if (wave > 0) c = Math.floor((y - 0.5) * 16) % 2 ? [52, 100, 128] : [84, 140, 156];
    if (fish) c = [208, 206, 190];
    if (Math.hypot(x - 0.24, (y - 0.76) * (h / w)) < 0.012) c = [30, 30, 30];
    const k = 0.72 + 0.36 * d();
    if (d() < 0.035) continue;
    g.fillStyle = `rgb(${c.map((v) => Math.round(v * k * 0.86)).join()})`; g.fillRect(i * s + 0.6, j * s + 0.6, s - 1.2, s - 1.2);
  }
  for (let i = 0; i < 5; i++) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); const x = d() * w, y = d() * h, r = w * (0.03 + 0.05 * d()); for (let k = 0; k < 12; k++) g.lineTo(x + Math.cos(k / 2) * r * (0.5 + 0.7 * d()), y + Math.sin(k / 2) * r * (0.5 + 0.7 * d())); g.fill(); g.globalCompositeOperation = 'source-over'; }
};

const NARROW = 'bold %px "Arial Narrow", Arial';
/** every picture there is: how big, and how it is painted */
const CELLS: Record<string, [number, number, Draw]> = {
  soot0: [240, 360, soot], soot1: [240, 360, soot],
  grime0: [256, 200, runs('42,38,30', 26, 0.8)], grime1: [256, 200, runs('48,42,32', 17, 1)], grime2: [256, 200, runs('36,36,30', 34, 0.6)],
  rust0: [256, 220, runs('104,52,22', 13, 1)], rust1: [256, 220, runs('92,48,24', 8, 1)],
  damp0: [512, 256, runs('44,44,36', 46, 0.9)], damp1: [512, 256, runs('52,46,34', 30, 1)],
  tall: [90, 700, runs('38,42,32', 22, 1)],
  manhole: [128, 128, (g, w, h) => {
    g.fillStyle = '#26241f'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.49, 0, 7); g.fill(); g.fillStyle = '#4a4238'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.43, 0, 7); g.fill();
    g.strokeStyle = '#2b2720'; g.lineWidth = 3; for (let k = -4; k <= 4; k++) { const e = Math.sqrt(Math.max(0, 0.16 - (k * 0.09) ** 2)); g.beginPath(); g.moveTo(w * (0.5 + k * 0.09), h * (0.5 - e)); g.lineTo(w * (0.5 + k * 0.09), h * (0.5 + e)); g.moveTo(w * (0.5 - e), h * (0.5 + k * 0.09)); g.lineTo(w * (0.5 + e), h * (0.5 + k * 0.09)); g.stroke(); }
  }],
  drain: [128, 96, (g, w, h) => { g.fillStyle = '#3c342a'; g.fillRect(0, 0, w, h); g.fillStyle = '#0d0c0a'; for (let k = 0; k < 7; k++) g.fillRect(w * (0.08 + k * 0.125), h * 0.1, w * 0.07, h * 0.8); }],
  cracks: [256, 256, (g, w, h, d) => {
    for (let k = 0; k < 5; k++) { let x = w * (0.5 + (d() - 0.5) * 0.2), y = h * (0.5 + (d() - 0.5) * 0.2), a = d() * 6.3; g.lineCap = 'round'; for (let i = 0; i < 26; i++) { a += (d() - 0.5) * 0.9; const nx = x + Math.cos(a) * 7, ny = y + Math.sin(a) * 7; g.strokeStyle = `rgba(16,15,12,${0.85 * (1 - i / 26)})`; g.lineWidth = 3.4 * (1 - i / 30); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); if (d() < 0.4) { g.fillStyle = `rgba(${58 + d() * 30},${72 + d() * 26},34,0.8)`; g.beginPath(); g.ellipse(nx + (d() - 0.5) * 6, ny + (d() - 0.5) * 6, 1 + d() * 4, 1 + d() * 3, d() * 3, 0, 7); g.fill(); } x = nx; y = ny; } }
  }],
  oil: [256, 256, (g, w, h, d) => { for (let i = 0; i < 60; i++) { const a = d() * 6.3, r = d() * d() * w * 0.36, x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r * 0.8, q = g.createRadialGradient(x, y, 0, x, y, 22); q.addColorStop(0, 'rgba(12,11,10,0.2)'); q.addColorStop(1, 'rgba(12,11,10,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } }],
  bar0: [512, 80, (g, w, h, d) => { fill('rgba(206,202,188,0.8)')(g, w, h, d); wear(g, w, h, d, 420); }], bar1: [512, 80, (g, w, h, d) => { fill('rgba(198,194,180,0.7)')(g, w, h, d); wear(g, w, h, d, 620); }],
  culture: [1400, 150, (g, w, h, d) => { text(g, 'ДОМ КУЛЬТУРЫ', w / 2 + 4, h / 2 + 7, w - 30, h * 0.9, 'rgba(40,30,20,0.55)', 'bold %px Georgia, "Times New Roman", serif', 26); text(g, 'ДОМ КУЛЬТУРЫ', w / 2, h / 2 + 3, w - 30, h * 0.9, '#5a2f22', 'bold %px Georgia, "Times New Roman", serif', 26); wear(g, w, h, d, 60); }],
  labour: [1100, 130, (g, w, h) => { text(g, 'СЛАВА ТРУДУ', w / 2, h / 2 + 4, w - 20, h * 1.02, '#8d2b20', '900 %px Impact, "Arial Black", Arial', 22); }],
  poster0: [200, 290, poster('9 МАЯ · НАЧАЛО В 19 ЧАСОВ', 'КОНЦЕРТ', 'ДОМ КУЛЬТУРЫ г. ПРИОЗЕРНЫЙ', '#c9b98e', '#7a2219', (g, w, h, d) => { fill('#a63a26')(g, w, h, d); star(g, w / 2, h / 2, h * 0.42, '#d8b65a'); })],
  poster1: [200, 290, poster('СЕГОДНЯ', 'КИНО', 'ДЕТЯМ ДО 16 · ВХОД 25 КОП.', '#bfc3b0', '#22384a', (g, w, h, d) => { fill('#22384a')(g, w, h, d); g.fillStyle = '#d9cfa6'; g.beginPath(); g.moveTo(w * 0.1, h * 0.5); g.lineTo(w, h * 0.1); g.lineTo(w, h * 0.9); g.fill(); g.fillStyle = '#0f1b25'; g.beginPath(); g.arc(w * 0.62, h * 0.42, h * 0.14, 0, 7); g.fill(); g.fillRect(w * 0.5, h * 0.55, w * 0.24, h * 0.45); })],
  poster2: [200, 290, poster('ТОВАРИЩ!', 'БЕРЕГИ ЛЕС', 'ОТ ОГНЯ', '#d0c39a', '#24402c', (g, w, h, d) => { fill('#d2873a')(g, w, h, d); for (let k = 0; k < 6; k++) { g.fillStyle = '#23402c'; g.beginPath(); g.moveTo((w * (k + 0.5)) / 6, h * (0.1 + 0.2 * d())); g.lineTo((w * (k + 1.1)) / 6, h); g.lineTo((w * (k - 0.1)) / 6, h); g.fill(); } })],
  notice: [180, 240, (g, w, h, d) => { fill('#cfc9b4')(g, w, h, d); text(g, 'ВНИМАНИЕ!', w / 2, h * 0.11, w * 0.84, h * 0.12, '#8c1f1f', '900 %px Arial'); text(g, 'ЭВАКУАЦИЯ', w / 2, h * 0.23, w * 0.84, h * 0.09, '#222'); g.fillStyle = 'rgba(30,30,30,0.72)'; for (let k = 0; k < 11; k++) g.fillRect(w * 0.1, h * (0.33 + k * 0.05), w * (0.55 + 0.25 * d()), h * 0.016); wear(g, w, h, d, 40); }],
  write0: [512, 150, scrawl(['ЖИВЫХ НЕТ'], '#8c2018')], write1: [420, 240, scrawl(['НЕ ХОДИ', 'НА ПЛОЩАДЬ'], '#d9d4c4')], write2: [420, 130, scrawl(['ВОДА  →'], '#dcd8ca')], write3: [420, 130, scrawl(['МЫ УШЛИ В ОЗЕРКИ'], '#23262b')],
  write4: [360, 120, scrawl(['ЛЕНА + САША'], '#2b4a7c')], write5: [300, 120, scrawl(['ЗОНА'], '#1d1c1a')], write6: [420, 130, scrawl(['ХЛЕБА НЕТ'], '#23262b')],
  bread: [420, 90, board('ХЛЕБ', '#7a4b22', '#efe2bf')], shoes: [512, 90, board('РЕМОНТ ОБУВИ', '#23465c', '#e8e4d4')], barber: [560, 90, board('ПАРИКМАХЕРСКАЯ', '#5c2440', '#efe2d0')], books: [420, 90, board('КНИГИ', '#30502f', '#e8e4d4')],
  pharmacy: [420, 90, board('АПТЕКА', '#d8d6c8', '#22633a')], bank: [512, 90, board('СБЕРКАССА', '#2c3b34', '#d9c68a')], beer: [360, 90, board('ПИВО', '#8a6a24', '#f2e8c8')],
  busstop: [360, 110, board('ПРИОЗЕРНЫЙ', '#d6d2c2', '#23365c', NARROW)],
  lenin: [330, 70, board('ул. ЛЕНИНА', '#23365c', '#eceade', NARROW)], stroit: [330, 70, board('ул. СТРОИТЕЛЕЙ', '#23365c', '#eceade', NARROW)], podgor: [330, 70, board('ПОДГОРНАЯ ул.', '#23365c', '#eceade', NARROW)], zavod: [330, 70, board('ЗАВОДСКАЯ ул.', '#23365c', '#eceade', NARROW)], shkol: [330, 70, board('ШКОЛЬНАЯ ул.', '#23365c', '#eceade', NARROW)],
  ryb: [330, 70, board('РЫБАЦКАЯ ул.', '#23365c', '#eceade', NARROW)],
  plaque: [512, 200, (g, w, h, d) => { fill('#3a3128')(g, w, h, d); text(g, '1941 – 1945', w / 2, h * 0.34, w * 0.8, h * 0.4, '#b79b5c', 'bold %px Georgia, serif'); text(g, 'НИКТО НЕ ЗАБЫТ, НИЧТО НЕ ЗАБЫТО', w / 2, h * 0.75, w * 0.88, h * 0.16, '#b79b5c', '%px Georgia, serif'); }],
  mosaic: [620, 620, mosaic],
  sheet: [150, 190, cloth(sheet, '#c9c6ba')], sheet2: [150, 190, cloth(sheet, '#b9a98e', '#8f4a3c')], shirt: [130, 150, cloth(shirt, '#7f8fa3', '#b8c0c8')], shirt2: [130, 150, cloth(shirt, '#8c8470')], trousers: [110, 190, cloth(trousers, '#3d4452')], towel: [80, 140, cloth(sheet, '#a8623e', '#d6cdb6')],
};

/** the one picture, and where each is in it */
function paint(size: number) {
  const canvas = document.createElement('canvas'), at = new Map<string, [number, number, number, number]>(), W = 2048, T = 2400, k = size / W;
  canvas.width = size; canvas.height = T * k;
  const g = canvas.getContext('2d')!;
  let x = 0, y = 0, row = 0;
  const order = Object.entries(CELLS).sort((a, b) => b[1][1] - a[1][1]);
  order.forEach(([name, [w, h, draw]], n) => {
    if (x + w + 8 > W) (x = 0, y += row + 8, row = 0);
    row = Math.max(row, h);
    const one = document.createElement('canvas');
    one.width = w; one.height = h;
    draw(one.getContext('2d', { willReadFrequently: false })!, w, h, dice(n * 977 + 31));
    g.drawImage(one, x * k, y * k, w * k, h * k);
    at.set(name, [x / W, 1 - (y + h) / T, (x + w) / W, 1 - y / T]);
    x += w + 8;
  });
  if (y + row > T) console.warn(`[priozerny] its marks' picture is too small: ${y + row}`);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { t, at };
}

/** all that was put down, in one piece; and its paint. The list is emptied */
export function marksMade(size: number): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial } | null {
  if (!marks.length) return null;
  const { t, at } = paint(size), n = marks.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 16), idx: number[] = [], N = new THREE.Vector3(), E = new THREE.Vector3();
  [...marks.filter((m) => !m.late), ...marks.filter((m) => m.late)].forEach((m, i) => {
    const [u0, v0, u1, v1] = at.get(m.cell) ?? [0, 0, 0, 0], [a, b, , d] = m.p;
    N.subVectors(b, a).cross(E.subVectors(d, a)).normalize();
    m.p.forEach((p, k) => { p.toArray(pos, (i * 4 + k) * 3); N.toArray(nor, (i * 4 + k) * 3); uv.set([k === 1 || k === 2 ? u1 : u0, k > 1 ? v1 : v0], (i * 4 + k) * 2); col.set([1, 1, 1, m.alpha], (i * 4 + k) * 4); });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setIndex(idx);
  marks.length = 0;
  return { geometry: g, material: new THREE.MeshStandardMaterial({ map: t, transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.94, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }) };
}
