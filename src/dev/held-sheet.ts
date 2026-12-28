// One picture for one thing in the hands: what it is like to hold and to use, first person above, everybody else's
// view of it below, the same moments every time (scripts/held-sheet.mjs <things> runs it on the small page of
// src/dev/gunbench.ts). The owner, 2026-12-27: "go over all weapons and tools and items as well and their in hand
// placement". Not in the built site.

import { ITEMS, makeItem } from '../sim/items';
import type { Bench } from './gunbench';

type Put = (label: string) => void;
type Any = Record<string, any>;
const B = () => (window as unknown as { B: Bench }).B;
const COLS = 5;
/** how far from a hand the eye is that looks at it alone, from its own side and a little before it */
const CLOSE = { R: [-0.5, 0.08, 0.2], L: [0.5, -0.02, 0.24] } as const;

/** what each gun is loaded from, how full, and what is fitted to it */
export const LOAD: Record<string, [string | null, number, string[]?]> = {
  ak: ['mag_ak', 31], ar15: ['mag_ar', 31, ['red_dot', 'foregrip']], a91: ['mag_a91', 21], aks74u: ['mag_ak', 31], mpa: ['mag_mpa', 31], scorpion: ['mag_scorpion', 31],
  mp7a1: ['mag_mp7', 31], m9: ['mag_m9', 16], colt: ['mag_colt', 8], deagle: ['mag_deagle', 8], mosin: ['mag_sniper', 5], mosin9130: ['clip_mosin', 5], sniper50: ['mag_sniper50', 5],
  barrett: ['mag_barrett', 10], vssk: ['mag_vssk', 5], benelli: [null, 6], db12: [null, 14], m32: [null, 6], flare_gun: [null, 1], dual_smg: ['mag_dual_smg', 60],
  dual_mac10: ['mag_dual_mac10', 60], dual_sawnoff: [null, 4],
};

/** where the eye stands to look at a body in front of the origin, and what at: its right is to our left */
const VIEWS: Record<string, [[number, number, number], [number, number, number], number]> = {
  front: [[-1.0, 1.5, -3.1], [0, 1.15, -5], 38],
  right: [[-2.3, 1.45, -4.7], [0, 1.15, -4.8], 38],
  left: [[2.3, 1.45, -4.7], [0, 1.15, -4.8], 38],
  sight: [[0.75, 1.6, -4.85], [0, 1.52, -4.85], 34],
  back: [[-0.9, 1.6, -7.2], [0, 1.2, -5], 38],
  low: [[-1.5, 1.2, -3.6], [0, 0.8, -4.9], 42],
};

/** what is on it, as others are told it: its magazine too (fittedOf) */
const fitted = (id: string) => [...(LOAD[id]?.[2] ?? []), ...(LOAD[id]?.[0] ? [LOAD[id][0] as string] : [])];

async function first(id: string, put: Put, kind: string, act: string) {
  const b = B(), w = b.weapons as unknown as Any, d = ITEMS[id];
  const key = (k: string, n = 1) => (b.key(k, true), b.step(n), b.key(k, false));
  /** on until the action in hand is this far through (or a few seconds are up) */
  const until = (u: number, name?: string) => {
    for (let i = 0; i < 480 && w.action && (!name || w.action.name === name) && w.action.t / w.action.dur < u; i++) b.step(1);
  };
  const rest = () => {
    for (let i = 0; i < 600 && w.action; i++) b.step(1);
    b.step(40);
  };
  b.place('sun');
  b.clear();
  if (d.weapon) {
    const [mag, loaded, mods] = LOAD[id] ?? [null, 5];
    const it = (await b.hold(id, { ...(mag ? { mag } : {}), loaded, mods })) as Any;
    if (!mag) b.inv.add(Object.assign(makeItem(d.weapon.ammo), { qty: 12 }));
    put('held');
    w.take(null);
    b.step(60);
    w.take(it);
    for (let i = 0; i < 60 && w.action?.name !== 'equip'; i++) b.step(1);
    until(0.4);
    put('coming up');
    rest();
    b.key('Mouse2', true);
    b.step(80);
    put('aimed');
    b.key('Mouse2', false);
    b.step(60);
    b.key('Mouse0', true);
    b.step(1);
    put('fired');
    b.key('Mouse0', false);
    b.step(d.weapon.kind === 'rifle' ? 24 : 3);
    put(d.weapon.kind === 'rifle' ? 'after it, 0.4 s' : 'after it, 0.07 s');
    await b.wait(300);
    rest();
    it.loaded = Math.min(2, loaded);
    key('KeyR');
    for (const u of [0.22, 0.45, 0.7]) until(u), put(`reload ${u * 100}%`);
    await b.wait(300);
    rest();
    it.loaded = 0;
    key('KeyR');
    until(0.85);
    put('reload, empty 85%');
    rest();
  } else if (d.melee) {
    const it = (await b.hold(id)) as Any;
    put('held');
    w.take(null);
    b.step(60);
    w.take(it);
    for (let i = 0; i < 60 && w.action?.name !== 'equip'; i++) b.step(1);
    until(0.4);
    put('coming up');
    rest();
    b.key('Mouse2', true);
    b.step(50);
    put('guard');
    b.key('Mouse2', false);
    b.step(60);
    for (const [n, us] of [[1, [0.15, 0.36, 0.6]], [2, [0.15, 0.36, 0.6]]] as [number, number[]][]) {
      key('Mouse0');
      for (const u of us) until(u, 'swing'), put(`blow ${n} ${Math.round(u * 100)}%`);
      for (let i = 0; i < 90 && w.action; i++) b.step(1);
      b.step(4);
    }
  } else {
    const dur = d.use?.time ?? 2;
    await b.hold(null);
    w.beginUse(id, kind, dur, true);
    for (let k = 0; k < 20 && w.held?.id !== id; k++) await b.wait(250), b.step(2);
    b.step(10);
    put('coming up');
    b.step(70);
    put('in the hands');
    w.beginUse(id, kind, dur);
    let t = 0;
    for (const u of [0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.96]) {
      const n = Math.round((u * dur - t) * 60);
      b.step(n);
      t += n / 60;
      put(`${act} ${Math.round(u * 100)}%`);
    }
    w.endUse();
    b.step(60);
  }
  if (d.weapon || d.melee) {
    b.key('KeyW', true);
    b.key('ShiftLeft', true);
    b.step(75);
    put('at a run');
    for (const k of ['KeyW', 'ShiftLeft']) b.key(k, false);
    b.step(60);
  } else b.step(20), put('put away');
}

async function others(id: string, put: Put, act: string) {
  const b = B(), d = ITEMS[id], T = b.THREE;
  await b.people([{ wear: ['tshirt', 'jeans', 'trainers'], body: 0 }]);
  const a = b.bodies[0] as unknown as Any, at = new T.Vector3(0, 0, -5), v = new T.Vector3();
  // (the later movements, the two-handed blow among them, are fetched the first time one is wanted)
  for (let i = 0; i < 40 && a.deeds && !a.deeds.get('hammer'); i++) await b.wait(250);
  const on = (n: number, speed = 0, aim = false) => {
    v.set(0, 0, speed);
    for (let i = 0; i < n; i++) a.update(1 / 60, at, v, Math.PI, false, false, false, 0, true, aim);
  };
  const from = (view: string, label: string) => {
    const side = view === 'handR' ? 'R' : view === 'handL' ? 'L' : null;
    if (side) {
      const h = (side === 'R' ? a.armR : a.armL).fingers[1][0].getWorldPosition(new T.Vector3()) as { x: number; y: number; z: number }, c = CLOSE[side];
      b.eye([h.x + c[0], h.y + c[1], h.z + c[2]], [h.x, h.y, h.z], 40);
    } else b.eye(...VIEWS[view]);
    put(label);
  };
  if (d.weapon || d.melee) {
    b.arm(0, id, fitted(id));
    on(120);
    from('front', 'carried');
    from('right', 'carried, its right');
  }
  if (d.weapon) {
    on(90, 0, true);
    from('right', 'aimed');
    from('handR', 'the trigger hand');
    from('handL', 'the other hand');
    from('sight', 'the eye and the sight');
    a.act('reload', 3);
    on(75);
    from('front', 'reload');
    on(150);
    on(60, 6.2);
    from('left', 'at a run');
  } else if (d.melee) {
    from('handR', 'the right hand');
    from('handL', 'the left hand');
    a.swing(false);
    let t = 0;
    for (const u of [0.15, 0.36, 0.6]) on(Math.round((u - t) * 0.62 * 60)), (t = u), from('front', `blow ${Math.round(u * 100)}%`);
    on(60);
    on(60, 6.2);
    from('left', 'at a run');
  } else {
    // (a pair of glasses is up for as long as it is looked through)
    const dur = d.look ? 2 : (d.use?.time ?? 2);
    on(60);
    await b.use(0, act as never, dur, id);
    let t = 0;
    for (const [u, view] of [[0.08, 'front'], [0.2, 'front'], [0.35, 'front'], [0.35, 'handR'], [0.5, 'right'], [0.5, 'handL'], [0.65, 'front'], [0.8, 'front'], [0.8, 'low'], [1.05, 'front']] as [number, string][]) {
      const n = Math.round((u * dur - t) * 60);
      on(n);
      t += n / 60;
      from(view, `${act} ${Math.round(u * 100)}%`);
    }
    return;
  }
  if (d.slot !== 'long') return;
  a.setHeld(null, null, 'rifle');
  b.sling(0, [[id, fitted(id)]]);
  on(60);
  from('back', 'on the back');
  from('left', 'on the back, its left');
}

/** A gun's movements in one's own hands, a row to each and eight moments of it: raised, walked with, run with, aimed, fired, loaded with a round left and with none, looked over. */
async function moves(id: string, put: Put) {
  const b = B(), w = b.weapons as unknown as Any, d = ITEMS[id], [mag, loaded, mods] = LOAD[id] ?? [null, 5];
  const over = () => {
    for (let i = 0; i < 700 && w.action; i++) b.step(1);
    b.step(40);
  };
  /** eight pictures over an action from where it begins, however long it is */
  const through = async (name: string, start: () => void) => {
    start();
    for (let i = 0; i < 30 && !w.action; i++) b.step(1);
    for (let k = 0; k < 8; k++) {
      for (let i = 0; i < 700 && w.action && w.action.t / w.action.dur < 0.05 + k * 0.128; i++) b.step(1);
      put(`${name} ${w.action ? Math.round((100 * w.action.t) / w.action.dur) + '%' : 'over'}`);
    }
    await b.wait(300);
    over();
  };
  const frames = (name: string, at: number[], at0?: Record<number, () => void>) => {
    let n = 0;
    for (const f of at) {
      while (n < f) at0?.[n]?.(), b.step(1), n++;
      put(`${name} ${(f / 60).toFixed(2)}`);
    }
  };
  const tap = (k: string) => (b.key(k, true), b.step(1), b.key(k, false));
  b.place('sun');
  b.clear();
  const it = (await b.hold(id, { ...(mag ? { mag } : {}), loaded, mods })) as Any;
  if (!mag) b.inv.add(Object.assign(makeItem(d.weapon!.ammo), { qty: 40 }));
  over();
  w.take(null);
  b.step(60);
  await through('raise', () => w.take(it));
  frames('walk', [30, 37, 44, 51, 58, 65, 72, 79], { 0: () => b.key('KeyW', true) });
  frames('run', [6, 14, 24, 50, 60, 70, 86, 98], { 0: () => b.key('ShiftLeft', true), 72: () => (b.key('ShiftLeft', false), b.key('KeyW', false)) });
  b.step(60);
  frames('aim', [2, 6, 10, 16, 50, 54, 60, 70], { 0: () => b.key('Mouse2', true), 50: () => b.key('Mouse2', false) });
  b.step(40);
  b.key('Mouse2', true);
  b.step(60);
  frames('fire', [1, 2, 4, 7, 12, 20, 34, 60], { 0: () => b.key('Mouse0', true), 1: () => b.key('Mouse0', false) });
  b.key('Mouse2', false);
  await b.wait(300);
  over();
  it.loaded = d.weapon!.capacity === 2 ? 1 : Math.min(2, loaded - 1);
  await through('load', () => tap('KeyR'));
  it.loaded = 0;
  await through('load, dry', () => tap('KeyR'));
  await through('look over', () => tap('KeyI'));
}

/** `id:moves`, a gun's movements; else `id`, or `id:kind:act`: how the hands use it (UseKind) and what others are shown (Gesture) */
export async function sheet(what: string, w: number, h: number): Promise<string> {
  const [id, kind = ITEMS[id]?.use?.sound ?? 'open', act = kind] = what.split(':');
  if (!ITEMS[id]) throw new Error('no such thing: ' + id);
  const b = B(), cv = b.r.renderer.domElement, c = document.createElement('canvas');
  const film = kind === 'moves', cols = film ? 8 : COLS;
  c.width = w * cols;
  c.height = h * (film ? 8 : 4);
  const x = c.getContext('2d')!;
  x.font = '15px Arial';
  let n = 0;
  const put = (row: number): Put => (label) => {
    b.draw();
    const px = (n % cols) * w, py = (Math.floor(n / cols) + row) * h, k = Math.min(cv.width / w, cv.height / h);
    n++;
    x.drawImage(cv, (cv.width - w * k) / 2, (cv.height - h * k) / 2, w * k, h * k, px, py, w - 2, h - 2);
    const text = n === 1 && !row ? `${id}: ${label}` : label;
    x.lineWidth = 3;
    x.strokeStyle = '#000';
    x.fillStyle = '#fff';
    x.strokeText(text, px + 6, py + 17);
    x.fillText(text, px + 6, py + 17);
  };
  if (film) await moves(id, put(0));
  else {
    await first(id, put(0), kind, act);
    n = 0;
    await others(id, put(2), act);
  }
  b.clear();
  return c.toDataURL('image/jpeg', 0.92).split(',')[1];
}
