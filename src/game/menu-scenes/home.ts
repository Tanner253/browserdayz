// What the menu opens on, and comes back to between its scenes: the survivor who is picked, standing on the ridge over
// the valley with the fort below, in the low sun. (The rebrand, the owner, 2026-12-27: "like we are actually triple A".
// It was a picture on a card in the corner, in a shirt and shorts: src/ui/who.ts. A phone keeps the card: one more body
// is one more set of its pictures there.)
//
// The arrows of the picker turn through the bodies here, and going to them brings the menu back to this view if a scene
// is on (`MenuScenes.you`). In development `?home=x,z,<way the lens looks, degrees>,<way they face from the lens,
// degrees>,<hour>` stands it anywhere.

import * as THREE from 'three';
import { Avatar } from '../avatar';
import { lookFor } from '../look';
import { Extra, V, type MenuScenes, type Vignette } from '../menu-scenes';

/** where they stand, on the canyon's east rim over Orlinoye; the way the lens looks and how far their chest is turned from it, degrees (a rifle held is held across the body, some thirty of them more); the hour */
const SPOT = { x: -2146, z: -118, look: -84, turn: -44, hour: 0.71 };
/** what they have on: things found on the coast, and nothing a first hour does not find */
const WORN = ['field_jacket', 'work_trousers', 'hiking_boots', 'camping_pack'];

export async function stand(m: MenuScenes, body: number): Promise<{ who: Extra; v: Vignette } | null> {
  const a = new Avatar();
  a.wardrobe.setBody(body);
  await a.load(m.h.atmo, 0, false, lookFor(''));
  if (m.gone) return a.dispose(), null;
  await m.h.guns(['mosin']);
  await m.h.wear(a, WORN);
  await a.wardrobe.dressed();
  if (m.gone) return a.dispose(), null;
  a.root.visible = false;
  m.h.scene.add(a.root);
  const who = new Extra(a, 'rifle', false), gun = m.h.held('mosin', ['pu_scope']);
  if (gun) who.kits.set('own', { ...gun, quiet: false });
  m.arm(who);

  const s = { ...SPOT };
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search).get('home')?.split(',').map(Number);
    if (q) [s.x, s.z, s.look = s.look, s.turn = s.turn, s.hour = s.hour] = q;
  }
  const at = m.on(s.x, s.z), look = THREE.MathUtils.degToRad(s.look);
  // the way the lens looks along the ground, and its right
  const to = V(-Math.sin(look), 0, -Math.cos(look)), right = V(-to.z, 0, to.x);
  const FAR = 4.9;
  return {
    who,
    v: {
      caption: '',
      seconds: Infinity,
      hour: s.hour,
      setup: () => m.put(who, at.x, at.z, look + Math.PI + THREE.MathUtils.degToRad(s.turn)),
      tick: () => {},
      view: (t) => {
        // (a slow lean of the lens from side to side, no more than somebody standing there would sway)
        const p = at.clone().addScaledVector(to, -FAR).addScaledVector(right, 0.16 * Math.sin(t * 0.21));
        p.y = Math.max(at.y + 1.42 + 0.03 * Math.sin(t * 0.33), m.ground(p.x, p.z) + 0.5);
        return m.lens(p, at.clone().setY(at.y + 1.0), 34, 0.27);
      },
    },
  };
}
