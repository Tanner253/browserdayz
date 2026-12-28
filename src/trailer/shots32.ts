// The thirty-second film: "The same place" (2026-12-27), the owner: "can you make an update trailer showing off all the
// changes, if you can produce before and afters with sliding screen would be cool, so i can show off the work youve been
// doing". The same camera moves are filmed in two trees, the live version (zona-lanes/main-before, `&was`) and this one,
// and scripts/film-slide.mjs lays the one over the other behind a line that slides. The words are filmed in: BEFORE in
// the one, NOW in the other, so that the line wipes them with their pictures. No survivors: theirs are being made anew.
//   node scripts/film-slide.mjs            both takes and the join
import * as THREE from 'three';
import type { Shot, Stage } from './director';
import { V, ease, frame28 } from './frame28';
import { BAR31, scoreMusic31 } from './music31';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const WAS = new URLSearchParams(location.search).has('was');
/** what is wiped, seconds from the first picture to the last; kept for the join (film-slide.mjs reads it off the log) */
let total = 0, end = 0;
const cuts: number[] = [];
export const seconds = () => total;
export function score(ctx: BaseAudioContext, out: AudioNode) {
  if (WAS) return;
  scoreMusic31(ctx, out, { hook: BAR31 * 2, end, total, slams: [0, BAR31], cuts });
  // the line heard: a rush of air each time it goes, from the right ear to the left (scripts/film-slide.mjs has its times)
  const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0);
  for (let i = 0, k = 32; i < d.length; i++) { k = (k * 1664525 + 1013904223) >>> 0; d[i] = k / 2147483648 - 1; }
  for (const c of cuts) for (const [a, len, p0, p1] of [[0.45, 0.7, 0.8, 0.05], [1.95, 0.6, 0.05, -0.85]]) {
    if (c >= end) continue;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(), pan = ctx.createStereoPanner(), t = c + a;
    src.buffer = n; src.loop = true; f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2600, t + len * 0.55); f.frequency.exponentialRampToValueAtTime(700, t + len);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.16, t + len * 0.5); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
    pan.pan.setValueAtTime(p0, t); pan.pan.linearRampToValueAtTime(p1, t + len);
    src.connect(f).connect(v).connect(pan).connect(out); src.start(t); src.stop(t + len + 0.05);
  }
}
type P6 = [number, number, number, number, number, number];
/** eye and what it looks at, at the start and at the end of a move */
interface Move { name: string; bars: number; a: P6; b: P6; hour?: number; fov?: number; fov1?: number }
const look = (x: number, y: number, z: number, yaw: number, pitch: number, d = 20): P6 => [x, y, z, x - Math.sin(yaw) * Math.cos(pitch) * d, y + Math.sin(pitch) * d, z - Math.cos(yaw) * Math.cos(pitch) * d];
/** the same look, the eye moved (right, up, ahead), metres */
const slid = (p: P6, r: number, u: number, f: number, turn = 0): P6 => {
  const dx = p[3] - p[0], dz = p[5] - p[2], l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, mx = -fz * r + fx * f, mz = fx * r + fz * f, tx = -fz * turn, tz = fx * turn;
  return [p[0] + mx, p[1] + u, p[2] + mz, p[3] + mx + tx, p[4] + u, p[5] + mz + tz];
};
const M = (name: string, bars: number, a: P6, by: [number, number, number, number?], o: Partial<Move> = {}): Move => ({ name, bars, a, b: slid(a, ...by), ...o });

export const MOVES: Move[] = [
  M('THE DESERT', 2, [-1960.7, 0.4, -412.5, -2070, 25.5, -363], [5, 0.6, 3]),
  M('THE CANYON', 2, look(-2437.9, 37.7, -431.6, -1.0973, -0.3), [7, 1, 5]),
  M('THE WOODS', 2, [-288.4, 11.2, -258.5, -292, 9.9, -262], [0.9, 0.1, 1.2]),
  M('THE MOUNTAINS', 2, [479.3, 91.7, -322.5, 440, 93.4, -330], [3, 0.2, 4]),
  M('THE FORT', 2, [538.6, 87.4, -221, 537, 104.8, -371], [6, 1.5, 8]),
  M('THE TOWNS', 2, [44, -0.9, 66, 30, -0.6, 0], [2.5, 0.1, 5]),
  M('THE LAKE', 2, [-1318, 20.3, -122, -1240, 17.5, -215], [5, 0.4, 3]),
  M('THE SWAMP', 2, [-1844.6, 19.6, 515.8, -1855, 19.3, 585], [3, 0.2, 4]),
  M('THE SHANTIES', 2, look(-3544.9, -10.3, 513.7, 1.565, 0.12), [1.5, 0.4, -4]),
  M('THE ROOMS', 2, look(-3460.2, -10.3, 76.7, -1.3406, -0.35), [0.3, 0.05, 0.25]),
  M('THE JEEP', 2, look(-1704.6, 9.9, 31, -0.785, -0.1), [1.6, 0, 1.4, -0.12]),
  M('THE VILLAGES', 2, look(-1786, 17, 62, 0.663, -0.1), [3, 0.4, 6]),
  M('THE MEADOWS', 2, [-1120, 10.9, 247.6, -1180, 10.4, 250], [3, 0.2, 4]),
];
const CSS = `
.x32 { position: absolute; inset: 0; font-family: var(--trailer-font); color: #f2ede2; text-shadow: 0 0.1vw 1.4vw rgba(0,0,0,0.75), 0 0 0.3vw rgba(0,0,0,0.5); }
.x32 b { position: absolute; bottom: 5.2vh; font-weight: 700; font-size: 1.75vw; letter-spacing: 0.34em; }
.x32 b.was { left: 3.2vw; } .x32 b.now { right: calc(3.2vw - 0.34em); }
.x32 i { position: absolute; left: 0; right: 0; bottom: 5.0vh; text-align: center; font-style: normal; font-weight: 800; font-size: 2.5vw; letter-spacing: 0.22em; text-indent: 0.22em; }
.x32-end { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; text-align: center; background: rgba(4,5,4,0.5); font-family: var(--trailer-font); color: #f2ede2; }
.x32-end b { font-weight: 800; font-size: 13vw; line-height: 0.95; letter-spacing: 0.1em; text-indent: 0.1em; text-shadow: 0 0.6vw 4vw rgba(0,0,0,0.7); }
.x32-end u { text-decoration: none; font-weight: 700; font-size: 1.9vw; letter-spacing: 0.42em; text-indent: 0.42em; margin-bottom: 1.2vw; }
.x32-end em { font-style: normal; font-weight: 700; font-size: 2vw; letter-spacing: 0.3em; text-indent: 0.3em; margin-top: 1.4vw; }
`;

export function buildShots(S: Stage): Shot[] {
  const c = frame28(S, (s) => { total = s; }), { g, piece, show, cleaners } = c, st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  const word = piece('x32', `<b class="${WAS ? 'was' : 'now'}">${WAS ? 'BEFORE' : 'NOW'}</b><i></i>`), last = piece('x32-end', '<u>THE NEXT UPDATE</u><b>ZONA</b><em>ZONAPVP.FUN</em>');
  cleaners.push(() => { word.style.display = last.style.display = 'none'; });
  const pick = new URLSearchParams(location.search).get('only')?.split(',').map(Number), moves = pick ? pick.map((i) => MOVES[i]) : MOVES;
  let at = 0;
  const film = (m: Move, end = false) => {
    const len = m.bars * BAR31;
    cuts.push(at);
    at += len;
    const eye = V(0, 0, 0), to = V(0, 0, 0);
    c.add(len, {
      name: m.name, m: 'board', hour: m.hour ?? 0.4,
      setup: () => { const dx = m.a[3] - m.a[0], dz = m.a[5] - m.a[2], l = Math.hypot(dx, dz) || 1; S.me(m.a[0] - (dx / l) * 1.5, m.a[2] - (dz / l) * 1.5, Math.atan2(-dx, -dz), 0); (S as Any).kitless?.(); },
      cam: (t: number) => { const k = 0.5 * (t / len) + 0.5 * ease(t / len); eye.set(m.a[0], m.a[1], m.a[2]).lerp(new THREE.Vector3(m.b[0], m.b[1], m.b[2]), k); to.set(m.a[3], m.a[4], m.a[5]).lerp(new THREE.Vector3(m.b[3], m.b[4], m.b[5]), k); return { p: eye, l: to, fov: m.fov ?? 58 }; },
      after: (t: number) => {
        if (end) { show(last, Math.min(1, t / 0.12)); return; }
        const i = word.querySelector('i')!;
        if (i.textContent !== m.name) i.textContent = m.name;
        show(word, 1);
        i.style.opacity = String(Math.min(1, t / 0.15, (len - t) / 0.15));
      },
      ...(end ? { fadeOut: 0.8 } : {}),
    } as Any);
  };
  void g;
  for (const m of moves) film(m);
  end = at;
  if (!pick) film({ ...MOVES[0], bars: 3, a: slid(MOVES[0].a, 5, 0.6, 3), b: slid(MOVES[0].a, 9, 1.4, 6) }, true);
  c.say(`JOIN ${JSON.stringify({ was: WAS, total, end, cuts })}`);
  return c.shots;
}
