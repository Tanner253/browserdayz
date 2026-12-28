// A shot, picture by picture: each gun's flame over one's own barrel, and the same shot by somebody else, coming at the eye
// and across it. `node scripts/flash-sheet.mjs ak,ar15,m9 [out dir]` on the small page of src/dev/gunbench.ts. The owner,
// 2026-12-28: "the muzzle flashes for guns looks like it needs work, missing animations". Not in the built site.
import * as THREE from 'three';
import { ITEMS } from '../sim/items';
import { LOAD } from './held-sheet';
import type { Bench } from './gunbench';

/** which sixtieths after the shot are drawn */
const AT = [0, 1, 2, 3, 5, 9];

/** @param what the gun, and what is on it: `ar15+can`, the suppressor that fits it @param where a place of the page's, and `night` after a comma */
export async function flashSheet(what: string, W: number, H: number, where = 'sun'): Promise<string> {
  const [id, ...on] = what.split('+'), [place, hour] = where.split(',');
  const mods = on.map((m) => (m === 'can' ? Object.keys(ITEMS).find((k) => ITEMS[k].attach?.quiet && ITEMS[k].attach!.fits.includes(id)) ?? m : m)), hushed = mods.some((m) => ITEMS[m]?.attach?.quiet);
  const b = (window as unknown as { B: Bench }).B, w = b.weapons as unknown as Record<string, any>;
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = W * AT.length;
  c.height = H * 3;
  const put = (col: number, row: number, label: string) => {
    b.draw();
    const from = document.getElementById('game') as HTMLCanvasElement, part = row ? 0.5 : 0.62;
    // (the middle of it, the lower right for one's own gun: the flame is a small part of the picture)
    const sw = from.width * part, sh = sw * (H / W);
    g.drawImage(from, (from.width - sw) / 2 + (row ? 0 : from.width * 0.06), (from.height - sh) / 2 + (row ? 0 : from.height * 0.06), sw, sh, col * W, row * H, W, H);
    g.fillStyle = '#fff';
    g.font = '13px sans-serif';
    g.fillText(label, col * W + 6, row * H + 16);
  };
  b.hour(hour === 'night' ? 0 : 1, 0);
  b.place(place);
  const [mag, loaded] = LOAD[id] ?? [null, 5];
  await b.hold(id, { ...(mag ? { mag } : {}), loaded, mods });
  b.step(60);
  b.key('Mouse0', true);
  for (let f = 0, k = 0; k < AT.length; f++) {
    b.step(1);
    if (f === 0) b.key('Mouse0', false);
    if (f === AT[k]) put(k++, 0, `${what}, own, ${f}/60 s`);
  }
  await b.hold(null);
  b.step(90);
  const eye = new THREE.Vector3(), ahead = new THREE.Vector3(), right = new THREE.Vector3();
  const cam = w.mainCam as THREE.Camera;
  for (const [row, turn] of [[1, 0.35], [2, 1.45]] as const) {
    b.step(60);
    cam.getWorldPosition(eye);
    cam.getWorldDirection(ahead);
    right.set(-ahead.z, 0, ahead.x).normalize();
    const pos = eye.clone().addScaledVector(ahead, 2.6).addScaledVector(right, row === 2 ? -0.3 : 0);
    const dir = ahead.clone().multiplyScalar(-Math.cos(turn)).addScaledVector(right, Math.sin(turn)).normalize();
    for (let f = 0, k = 0; k < AT.length; f++) {
      if (f === 0) w.remoteShot(pos.clone().addScaledVector(dir, -0.6), dir, id, hushed, { pos, dir }, {});
      b.step(1);
      if (f === AT[k]) put(k++, row, `${row === 1 ? 'at the eye' : 'across'}, ${f}/60 s`);
    }
  }
  return c.toDataURL('image/jpeg', 0.92).split(',')[1];
}
