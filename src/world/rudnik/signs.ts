// THE MINING TOWN'S SIGNS: every board in one picture, painted by hand here as the buildings' own are, so that they are
// one more mesh and no more. A board is asked for by its name and hung with its face where it is said.

import * as THREE from 'three';
import type { Kit, P3 } from './timber';

/** each board: its two lines, its colours, and its place in the picture (x where it is not at the left, y, height) and width, of 1024 */
interface Drawn { text: string; sub: string; ink: string; on: string; x?: number; y: number; h: number; w: number }
const BOARDS = {
  town: { text: 'РУДНОГОРСК', sub: 'рабочий посёлок', ink: '#e9e4d2', on: '#2f5a4a', y: 0, h: 150, w: 760 },
  glory: { text: 'СЛАВА ТРУДУ', sub: 'ШАХТЁРАМ РУДНИКА · 1953', ink: '#d8c48c', on: '#4a1f1a', y: 160, h: 130, w: 600 },
  blast: { text: 'ОСТОРОЖНО', sub: 'ВЗРЫВНЫЕ РАБОТЫ', ink: '#1d1a12', on: '#c9a227', y: 300, h: 130, w: 520 },
  load: { text: 'НЕ СТОЙ ПОД ГРУЗОМ', sub: '', ink: '#efe9da', on: '#8d2a1e', y: 440, h: 90, w: 700 },
  adit: { text: 'ШТОЛЬНЯ № 3', sub: 'без каски не входить', ink: '#e6e0cc', on: '#33403f', y: 540, h: 130, w: 620 },
  mine: { text: 'РУДНИК', sub: '', ink: '#ece5d0', on: '#7a2a20', y: 680, h: 150, w: 620 },
  river: { text: 'К РЕКЕ  →', sub: '', ink: '#e9e4d2', on: '#3b4a5c', y: 840, h: 80, w: 380 },
  shut: { text: 'ПРОХОД ЗАКРЫТ', sub: '', ink: '#efe9da', on: '#8d2a1e', y: 930, h: 84, w: 520 },
  shifts: { text: 'НАРЯДЫ', sub: '1-я смена · 2-я смена · 3-я смена', ink: '#2a2620', on: '#cfc7b0', y: 690, h: 220, w: 360, x: 640 },
} satisfies Record<string, Drawn>;
export type Board = keyof typeof BOARDS;

/** the picture they are all in */
export function signPicture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6b6558';
  g.fillRect(0, 0, 1024, 1024);
  let s = 77;
  const roll = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const b of Object.values(BOARDS) as Drawn[]) {
    g.setTransform(1, 0, 0, 1, b.x ?? 0, 0);
    g.fillStyle = b.on;
    g.fillRect(0, b.y, b.w, b.h);
    g.strokeStyle = b.ink;
    g.lineWidth = 5;
    g.strokeRect(9, b.y + 9, b.w - 18, b.h - 18);
    g.fillStyle = b.ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const tall = b.sub ? b.h * 0.46 : b.h * 0.62;
    g.font = `700 ${tall}px "Arial Narrow", Arial, sans-serif`;
    g.fillText(b.text, b.w / 2, b.y + (b.sub ? b.h * 0.38 : b.h * 0.54), b.w - 50);
    if (b.sub) {
      g.font = `600 ${b.h * 0.2}px Arial, sans-serif`;
      g.fillText(b.sub, b.w / 2, b.y + b.h * 0.76, b.w - 60);
    }
    // (paint gone in chips, rust run down from the nails)
    for (let i = 0; i < 90; i++) {
      const x = roll() * b.w, y = b.y + roll() * b.h, r = 1 + roll() * 7;
      g.fillStyle = `rgba(${90 + roll() * 40},${58 + roll() * 20},${38 + roll() * 16},${0.25 + roll() * 0.5})`;
      g.fillRect(x, y, r, r * (0.4 + roll()));
    }
    for (const nx of [18, b.w - 18]) {
      const run = g.createLinearGradient(0, b.y + 16, 0, b.y + b.h);
      run.addColorStop(0, 'rgba(96,52,28,0.75)');
      run.addColorStop(1, 'rgba(96,52,28,0)');
      g.fillStyle = run;
      g.fillRect(nx - 5, b.y + 14, 9, b.h - 20);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** a board hung with its middle at `at`, looking the way `rot` turns (0: south), so wide; its height by its picture */
export function hang(k: Kit, name: Board, at: P3, rot: number, wide: number, back = true) {
  const b: Drawn = BOARDS[name], tall = (wide * b.h) / b.w, c = Math.cos(rot), s = Math.sin(rot), o = 0.02;
  const p = (x: number, y: number): P3 => [at[0] + x * c + o * s, at[1] + y, at[2] - x * s + o * c], w = wide / 2, h = tall / 2;
  const u0 = (b.x ?? 0) / 1024, u1 = u0 + b.w / 1024, v0 = 1 - (b.y + b.h) / 1024, v1 = 1 - b.y / 1024;
  k.shape('sign').quad(p(-w, -h), p(w, -h), p(w, h), p(-w, h), [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
  if (back) {
    const q = (x: number): P3 => [at[0] + x * c - 0.016 * s, at[1], at[2] - x * s - 0.016 * c];
    k.beam('rust', q(-w), q(w), 0.02, tall);
  }
  return tall;
}
