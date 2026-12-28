// What the years left on KAMENKA's walls and streets (2026-12-28): rain and rust run down the plaster, posters, paint from a
// brush, the plates with the streets' names, two old painted signs on blind gables, the shops' awnings, washing nobody took
// in. Each is a flat piece of one picture painted here once, so all of it is one thing to draw. (The way of the city's,
// src/world/priozerny/marks.ts; what is painted is this town's.)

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
  // (its folds: broad and faint; bold ones made it a sheet of tin)
  for (let i = 0; i < 18; i++) { const w1 = w * (0.1 + 0.16 * d()), x = d() * (w - w1), q = g.createLinearGradient(x, 0, x + w1, 0), a = 0.03 + 0.06 * d(), c = i % 3 ? '30,28,32' : '255,250,236'; q.addColorStop(0, `rgba(${c},0)`); q.addColorStop(0.45, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x, 0, w1, h); }
  if (!stripe) for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(90,70,80,0.13)'; g.beginPath(); g.arc(w * ((i % 7) / 7 + 0.07), h * (Math.floor(i / 7) / 6 + 0.08), 3, 0, 7); g.fill(); }
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(70,60,40,0.05)'); q.addColorStop(1, 'rgba(70,60,40,0.4)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
};
const shirt = (g: CanvasRenderingContext2D, w: number, h: number) => { for (const [x, y] of [[0.3, 0], [0.7, 0], [1, 0.3], [0.86, 0.42], [0.74, 0.3], [0.76, 1], [0.24, 1], [0.26, 0.3], [0.14, 0.42], [0, 0.3]]) g.lineTo(x * w, y * h); };
const trousers = (g: CanvasRenderingContext2D, w: number, h: number) => { for (const [x, y] of [[0.12, 0], [0.88, 0], [0.98, 1], [0.6, 1], [0.5, 0.36], [0.4, 1], [0.02, 1]]) g.lineTo(x * w, y * h); };
const sheet = (g: CanvasRenderingContext2D, w: number, h: number) => { g.moveTo(0, 0); for (let k = 0; k < 4; k++) g.quadraticCurveTo((w * (k + 0.5)) / 4, h * 0.075, (w * (k + 1)) / 4, 0); for (let k = 8; k >= 0; k--) g.lineTo((w * k) / 8, h * (k % 2 ? 0.985 : 0.955)); };

/** paint on a wall forty winters old: the wall shows through all of it, and in places there is only the wall */
const faded = (draw: Draw): Draw => (g, w, h, d) => {
  draw(g, w, h, d);
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const x = d() * w, y = d() * h, r = 4 + d() * d() * w * 0.09, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(0,0,0,${0.25 + 0.6 * d()})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (let i = 0; i < 26; i++) { const x = d() * w; g.fillStyle = `rgba(0,0,0,${0.1 + 0.3 * d()})`; g.fillRect(x, h * 0.4 * d(), 1 + d() * 5, h); }
  g.globalCompositeOperation = 'source-over';
  wear(g, w, h, d, 500);
};
const IRON = '900 %px Impact, "Arial Black", Arial';
/** a miner's hammers, crossed */
const hammers = (g: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string) => {
  for (const s of [-1, 1]) { g.save(); g.translate(x, y); g.rotate(s * 0.78); g.fillStyle = ink; g.fillRect(-r * 0.06, -r * 0.8, r * 0.12, r * 1.8); if (s > 0) g.fillRect(-r * 0.4, -r, r * 0.8, r * 0.3); else { g.beginPath(); g.moveTo(-r * 0.62, -r * 0.72); g.quadraticCurveTo(0, -r * 1.2, r * 0.62, -r * 0.72); g.quadraticCurveTo(0, -r * 0.96, -r * 0.62, -r * 0.72); g.fill(); } g.restore(); }
};
/** a street's plate: enamel, its name and what that is in English */
const plate = (name: string, sub: string): Draw => (g, w, h, d) => { fill('#23365c')(g, w, h, d); g.strokeStyle = '#d9d6c8'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); text(g, name, w / 2, h * 0.4, w - 34, h * 0.42, '#eceade', NARROW); text(g, sub, w / 2, h * 0.76, w - 60, h * 0.2, '#c9c8bc', NARROW); for (let i = 0; i < 9; i++) { const x = d() * w, y = d() < 0.5 ? d() * 12 : h - d() * 12, r = 5 + d() * 14, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(84,40,18,0.9)'); q.addColorStop(1, 'rgba(84,40,18,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } };
/** an awning's cloth, its stripes down it, its foot cut in tongues: sun-bleached, and torn */
const awning = (a: string, b: string): Draw => (g, w, h, d) => {
  const n = 10;
  for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? a : b; g.beginPath(); g.rect((w * k) / n, 0, w / n + 1, h * 0.86); g.ellipse((w * (k + 0.5)) / n, h * 0.86, w / n / 2, h * 0.13, 0, 0, Math.PI); g.fill(); }
  g.globalCompositeOperation = 'source-atop';
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(60,52,38,0.42)'); q.addColorStop(0.5, 'rgba(120,108,84,0.16)'); q.addColorStop(1, 'rgba(50,44,32,0.4)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(30,26,18,0.2)'; g.fillRect(0, h * 0.77, w, 4);
  g.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 3; k++) { const x = w * (0.1 + 0.8 * d()), y = h * (0.25 + 0.6 * d()); g.beginPath(); for (let i = 0; i < 9; i++) g.lineTo(x + Math.cos(i * 0.7) * w * 0.03 * (0.4 + d()), y + Math.sin(i * 0.7) * h * 0.13 * (0.4 + d())); g.fill(); }
  g.globalCompositeOperation = 'source-over';
};
/** wild vine up a wall from its foot: stems, and leaves on them, thinner the higher */
const vine: Draw = (g, w, h, d) => {
  const leaf = (x: number, y: number, r: number) => { const t = d(); g.fillStyle = `rgb(${Math.round(44 + 46 * t)},${Math.round(62 + 44 * t)},${Math.round(26 + 16 * t)})`; g.save(); g.translate(x, y); g.rotate(d() * 6.3); g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 1.1, -r * 0.6, r * 0.55, r * 0.35); g.lineTo(0, r); g.lineTo(-r * 0.55, r * 0.35); g.quadraticCurveTo(-r * 1.1, -r * 0.6, 0, -r); g.fill(); g.strokeStyle = 'rgba(20,28,10,0.35)'; g.lineWidth = 1; g.stroke(); g.restore(); };
  const grow = (x: number, y: number, a: number, n: number, thick: number) => {
    for (let i = 0; i < n; i++) {
      const X = x + Math.cos(a) * 9, Y = y + Math.sin(a) * 9; g.strokeStyle = 'rgba(58,44,28,0.95)'; g.lineWidth = Math.max(1, thick * (1 - i / n)); g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
      x = X; y = Y; a += (d() - 0.5) * 0.55 + (-1.57 - a) * 0.08; a += ((w / 2 - x) / w) * 0.16 * (0.4 + d());
      if (y < 14 || x < 16 || x > w - 16) return;
      for (let k = 0; k < 4; k++) if (d() < 0.85) leaf(x + (d() - 0.5) * 34, Math.min(h - 6, y + (d() - 0.5) * 26), 5 + d() * 7);
      if (thick > 2 && d() < 0.13) grow(x, y, a + (d() < 0.5 ? -0.9 : 0.9), Math.round(n * (0.35 + 0.3 * d())), thick * 0.6);
    }
  };
  for (let k = 0; k < 6; k++) grow(w * (0.3 + 0.08 * k), h, -1.57 + (k - 2.5) * 0.2 + (d() - 0.5) * 0.3, 34 + Math.round(d() * 38), 5);
};

const NARROW = 'bold %px "Arial Narrow", Arial';
/** every picture there is: how big, and how it is painted */
const CELLS: Record<string, [number, number, Draw]> = {
  soot0: [240, 360, soot],
  grime0: [256, 200, runs('42,38,30', 26, 0.8)], grime1: [256, 200, runs('48,42,32', 17, 1)], grime2: [256, 200, runs('36,36,30', 34, 0.6)],
  rust0: [256, 220, runs('104,52,22', 13, 1)], damp0: [512, 256, runs('44,44,36', 46, 0.9)], damp1: [512, 256, runs('52,46,34', 30, 1)],
  tall: [90, 700, runs('38,42,32', 22, 1)], vine: [460, 640, vine],
  manhole: [128, 128, (g, w, h) => {
    g.fillStyle = '#26241f'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.49, 0, 7); g.fill(); g.fillStyle = '#4a4238'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.43, 0, 7); g.fill();
    g.strokeStyle = '#2b2720'; g.lineWidth = 3; for (let k = -4; k <= 4; k++) { const e = Math.sqrt(Math.max(0, 0.16 - (k * 0.09) ** 2)); g.beginPath(); g.moveTo(w * (0.5 + k * 0.09), h * (0.5 - e)); g.lineTo(w * (0.5 + k * 0.09), h * (0.5 + e)); g.moveTo(w * (0.5 - e), h * (0.5 + k * 0.09)); g.lineTo(w * (0.5 + e), h * (0.5 + k * 0.09)); g.stroke(); }
  }],
  drain: [128, 96, (g, w, h) => { g.fillStyle = '#3c342a'; g.fillRect(0, 0, w, h); g.fillStyle = '#0d0c0a'; for (let k = 0; k < 7; k++) g.fillRect(w * (0.08 + k * 0.125), h * 0.1, w * 0.07, h * 0.8); }],
  cracks: [256, 256, (g, w, h, d) => {
    for (let k = 0; k < 5; k++) { let x = w * (0.5 + (d() - 0.5) * 0.2), y = h * (0.5 + (d() - 0.5) * 0.2), a = d() * 6.3; g.lineCap = 'round'; for (let i = 0; i < 26; i++) { a += (d() - 0.5) * 0.9; const nx = x + Math.cos(a) * 7, ny = y + Math.sin(a) * 7; g.strokeStyle = `rgba(16,15,12,${0.85 * (1 - i / 26)})`; g.lineWidth = 3.4 * (1 - i / 30); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); if (d() < 0.4) { g.fillStyle = `rgba(${58 + d() * 30},${72 + d() * 26},34,0.8)`; g.beginPath(); g.ellipse(nx + (d() - 0.5) * 6, ny + (d() - 0.5) * 6, 1 + d() * 4, 1 + d() * 3, d() * 3, 0, 7); g.fill(); } x = nx; y = ny; } }
  }],
  oil: [256, 256, (g, w, h, d) => { for (let i = 0; i < 60; i++) { const a = d() * 6.3, r = d() * d() * w * 0.36, x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r * 0.8, q = g.createRadialGradient(x, y, 0, x, y, 22); q.addColorStop(0, 'rgba(12,11,10,0.2)'); q.addColorStop(1, 'rgba(12,11,10,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } }],
  poster0: [200, 290, poster('ВОСКРЕСЕНЬЕ · 18 ЧАСОВ', 'ТАНЦЫ', 'КЛУБ ГОРНЯКОВ · пос. КАМЕНКА', '#c9b98e', '#7a2219', (g, w, h, d) => { fill('#a63a26')(g, w, h, d); star(g, w / 2, h / 2, h * 0.42, '#d8b65a'); })],
  poster1: [200, 290, poster('СЕГОДНЯ', 'КИНО', 'ДЕТЯМ ДО 16 · ВХОД 25 КОП.', '#bfc3b0', '#22384a', (g, w, h, d) => { fill('#22384a')(g, w, h, d); g.fillStyle = '#d9cfa6'; g.beginPath(); g.moveTo(w * 0.1, h * 0.5); g.lineTo(w, h * 0.1); g.lineTo(w, h * 0.9); g.fill(); g.fillStyle = '#0f1b25'; g.beginPath(); g.arc(w * 0.62, h * 0.42, h * 0.14, 0, 7); g.fill(); g.fillRect(w * 0.5, h * 0.55, w * 0.24, h * 0.45); })],
  poster2: [200, 290, poster('ТОВАРИЩ!', 'БЕРЕГИ ЛЕС', 'ОТ ОГНЯ', '#d0c39a', '#24402c', (g, w, h, d) => { fill('#d2873a')(g, w, h, d); for (let k = 0; k < 6; k++) { g.fillStyle = '#23402c'; g.beginPath(); g.moveTo((w * (k + 0.5)) / 6, h * (0.1 + 0.2 * d())); g.lineTo((w * (k + 1.1)) / 6, h); g.lineTo((w * (k - 0.1)) / 6, h); g.fill(); } })],
  poster3: [200, 290, poster('ШАХТЁР!', 'НАДЕНЬ КАСКУ', 'БЕЗ НЕЁ НЕ СПУСКАЙСЯ', '#cfc7ac', '#1f3448', (g, w, h, d) => { fill('#c9882c')(g, w, h, d); g.fillStyle = '#1f3448'; g.beginPath(); g.arc(w / 2, h * 0.52, h * 0.27, Math.PI, 0); g.fill(); g.fillRect(w * 0.22, h * 0.5, w * 0.56, h * 0.07); g.fillStyle = '#efe2b0'; g.beginPath(); g.arc(w / 2, h * 0.38, h * 0.07, 0, 7); g.fill(); })],
  notice: [180, 240, (g, w, h, d) => { fill('#cfc9b4')(g, w, h, d); text(g, 'ВНИМАНИЕ!', w / 2, h * 0.11, w * 0.84, h * 0.12, '#8c1f1f', '900 %px Arial'); text(g, 'ЭВАКУАЦИЯ', w / 2, h * 0.23, w * 0.84, h * 0.09, '#222'); g.fillStyle = 'rgba(30,30,30,0.72)'; for (let k = 0; k < 11; k++) g.fillRect(w * 0.1, h * (0.33 + k * 0.05), w * (0.55 + 0.25 * d()), h * 0.016); wear(g, w, h, d, 40); }],
  write0: [512, 150, scrawl(['НЕ ВХОДИ'], '#8c2018')], write1: [420, 240, scrawl(['МОСТ', 'ЗАКРЫТ'], '#d9d4c4')], write2: [420, 130, scrawl(['ПО КРЫШАМ  →'], '#dcd8ca')], write3: [420, 130, scrawl(['ЖДЁМ В ШКОЛЕ'], '#23262b')],
  write4: [360, 120, scrawl(['ОЛЯ + КОЛЯ'], '#2b4a7c')], write5: [420, 130, scrawl(['ТУТ ЖИВЫЕ'], '#1d1c1a')], write6: [420, 130, scrawl(['ВОДЫ НЕТ'], '#23262b')],
  upper: [360, 110, plate('ВЕРХНЯЯ ул.', 'UPPER ST')], miners: [360, 110, plate('ШАХТЁРСКАЯ ул.', 'MINERS ST')], square: [360, 110, plate('пл. ГОРНЯКОВ', 'PITMEN SQUARE')],
  plaque: [560, 220, (g, w, h, d) => { fill('#3a3128')(g, w, h, d); hammers(g, w * 0.13, h * 0.5, h * 0.24, '#b79b5c'); text(g, 'ШАХТЁРАМ КАМЕНКИ', w * 0.6, h * 0.32, w * 0.68, h * 0.22, '#b79b5c', 'bold %px Georgia, serif'); text(g, 'TO THE MINERS OF KAMENKA', w * 0.6, h * 0.57, w * 0.62, h * 0.13, '#b79b5c', '%px Georgia, serif'); text(g, '1934 – 1964', w * 0.6, h * 0.8, w * 0.4, h * 0.15, '#b79b5c', '%px Georgia, serif'); }],
  glory: [900, 620, faded((g, w, h, d) => { fill('#cdbf97')(g, w, h, d); g.fillStyle = '#8f2f22'; g.fillRect(0, h * 0.71, w, h * 0.29); g.fillRect(0, 0, w, h * 0.04); hammers(g, w / 2, h * 0.25, h * 0.17, '#3c3a36'); text(g, 'СЛАВА ШАХТЁРАМ!', w / 2, h * 0.58, w * 0.9, h * 0.2, '#8f2f22', IRON); text(g, 'GLORY TO THE MINERS', w / 2, h * 0.86, w * 0.7, h * 0.12, '#dccfa8', IRON); })],
  forest: [900, 330, faded((g, w, h, d) => { fill('#355040')(g, w, h, d); g.fillStyle = '#c9732c'; g.beginPath(); g.arc(w * 0.13, h * 0.46, h * 0.28, 0, 7); g.fill(); for (let k = 0; k < 4; k++) { g.fillStyle = '#1f3226'; g.beginPath(); g.moveTo(w * (0.05 + k * 0.055), h * (0.3 + 0.1 * (k % 2))); g.lineTo(w * (0.095 + k * 0.055), h * 0.88); g.lineTo(w * (0.005 + k * 0.055), h * 0.88); g.fill(); } text(g, 'БЕРЕГИТЕ ЛЕС ОТ ОГНЯ', w * 0.62, h * 0.4, w * 0.68, h * 0.34, '#dccfa8', IRON); text(g, 'KEEP FIRE OUT OF THE FOREST', w * 0.62, h * 0.74, w * 0.6, h * 0.15, '#dccfa8', IRON); })],
  awn0: [420, 200, awning('#8a3a2c', '#c9bf9f')], awn1: [420, 200, awning('#42604a', '#c6bd9f')], awn2: [420, 200, awning('#48607c', '#c9c3ac')],
  sheet: [150, 190, cloth(sheet, '#c9c6ba')], sheet2: [150, 190, cloth(sheet, '#b9a98e', '#8f4a3c')], shirt: [130, 150, cloth(shirt, '#7f8fa3', '#b8c0c8')], shirt2: [130, 150, cloth(shirt, '#8c8470')], trousers: [110, 190, cloth(trousers, '#3d4452')], towel: [80, 140, cloth(sheet, '#a8623e', '#d6cdb6')],
};

/** the one picture, and where each is in it */
function paint(size: number) {
  const canvas = document.createElement('canvas'), at = new Map<string, [number, number, number, number]>(), W = 2048, T = 2700, k = size / W;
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
  if (y + row > T) console.warn(`[kamenka] its marks' picture is too small: ${y + row}`);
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
