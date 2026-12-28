// A thing that is neither gun nor club, in a body's right fist (2026-10-24, moved here out of src/game/doll.ts, where
// the inventory's figure holds a bandage, a tin, a flask or a magazine so): the way a thing to hit with is carried,
// the fist closed round the thing's length. What is too thick to close a fist round (a fuel can, a first aid kit) is
// carried from its top, hanging under the hand: hanging, so it is kept upright whichever way the hand is turned, as its
// own weight would keep it. Everybody else's body holds a torch so too (the navigator: "A lit torch must be seen in
// someone's hands by everyone near, flame and light; at night it's the biggest tell there is").

import * as THREE from 'three';
import { ITEMS } from '../sim/items';
import { KITS, kitInHand } from './held-kit';
import { glasses } from './held-mouth';
import type { Grips } from './arms';
import { HELD_FIT } from './held-size';

export type Held = { obj: THREE.Object3D; grips: Grips; kind: 'rifle' | 'pistol' | 'auto' | 'melee'; plumb?: THREE.Object3D };

/**
 * Where along its length the fist closes round a thing held so, from its foot (its middle, unless said), and how thick
 * it is there: a torch by its stick, whatever the thickness of its head.
 */
const GRIPPED_AT: Record<string, { at: number; thick: number }> = { torch: { at: 0.22, thick: 0.04 } };

/** `model` (the thing as it lies, a copy the hand may keep) held in the right fist, in the hand's own frame */
export function inFist(model: THREE.Object3D, id: string): Held | null {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  if (box.isEmpty()) return null;
  // (a building material at a tin's size, as the hands hold it in first person: src/game/held-size.ts)
  const fit = HELD_FIT[id];
  if (fit) {
    const s = box.getSize(new THREE.Vector3());
    model.scale.multiplyScalar(fit / Math.max(s.x, s.y, s.z));
    model.updateMatrixWorld(true);
    box.setFromObject(model);
  }
  const size = box.getSize(new THREE.Vector3()).toArray();
  model.position.sub(box.getCenter(new THREE.Vector3()));
  // (the hand's own frame, as a club's is said: the handle along y, the fingers toward -z, the palm facing -x)
  const turned = new THREE.Group();
  turned.add(model);
  /** the thing's own three ways are laid along the hand's: `along` the handle, `through` the fist, `across` the fingers */
  const lay = (along: number, across: number, through: number, up: THREE.Vector3, out: THREE.Vector3) => {
    const to: THREE.Vector3[] = [];
    to[along] = up;
    to[through] = out;
    to[across] = up.clone().cross(out);
    // (turned, and not turned inside out)
    if (to[0].clone().cross(to[1]).dot(to[2]) < 0) to[across].negate();
    turned.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(to[0], to[1], to[2]));
  };
  const obj = new THREE.Group();
  obj.add(turned);
  const fist = (x: number, curl: number) => ({ pos: new THREE.Vector3(x, 0, 0.05), fingers: new THREE.Vector3(-0.2, -0.3, -1), palm: new THREE.Vector3(-1, 0, 0), curl: [curl, curl + 0.04, curl + 0.08, curl + 0.1] as [number, number, number, number], thumb: 0.9, tuck: 0.8 });
  const order = [0, 1, 2].sort((a, b) => size[b] - size[a]), gripped = GRIPPED_AT[id], thick = gripped?.thick ?? size[order[2]];
  if (thick <= 0.095) {
    lay(order[0], order[1], order[2], new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
    // (held low on its length where it is held so: a torch by its stick, its head up out of the fist)
    turned.position.y = (0.5 - (gripped?.at ?? 0.5)) * size[order[0]];
    const right = fist(0.012 + thick / 2, THREE.MathUtils.clamp(1.2 - (thick - 0.03) * 9, 0.6, 1.3));
    // (a torch is held up, its flame at the shoulder's height and clear of the body, as DayZ and Rust hold one)
    return { obj, grips: { right: id === 'torch' ? { ...right, raise: true } : right, left: null }, kind: 'melee' };
  }
  // (Said in the room's own frame, which the part that hangs is kept to. Its thinnest way is across the leg, as
  // a case is carried. What stands upright as it comes, a fuel can, hangs upright; what lies flat as it comes, a
  // first aid kit, is stood on its edge, its longest side fore and aft. It is under the fist by half its height,
  // and out from the leg by as much of it as would have been inside the leg.)
  const thin = order[2], tall = thin === 1 ? order[1] : 1, long = 3 - thin - tall;
  lay(tall, long, thin, new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
  turned.position.set(Math.max(0, size[thin] / 2 - 0.05), -(size[tall] / 2 + 0.02), 0);
  const plumb = new THREE.Group();
  plumb.add(turned);
  obj.add(plumb);
  return { obj, grips: { right: fist(0.03, 1.12), left: null }, kind: 'melee', plumb };
}

/**
 * A thing being used (a tin, an apple, a bottle, a dressing, an injector) in the right fist, upright as it comes, its
 * middle in the palm and its thin way through the fist: the hand's own frame as `inFist` says it, its top along y.
 * Everybody else saw an empty fist bob to the chin to eat or drink, 2026-11-11 (the owner: "the first person as well as
 * 3rd perosn interactions for som eitems are not looking very good, or realistic").
 */
/** how far behind the middle of a thing in the palm the wrist is, along the fingers, metres */
export const PALM_BACK = 0.05;
/** and behind the middle of a pair of glasses: at their eyepieces, so that the barrels are seen past the hands */
export const LOOK_BACK = 0.085;
/** @param look a pair of glasses: level, its barrels ahead and its eyepieces to the one holding it */
export function inPalm(model: THREE.Object3D, look = false): (Held & { size: THREE.Vector3 }) | null {
  if (look) model = glasses(model).obj;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  model.position.sub(box.getCenter(new THREE.Vector3()));
  const obj = new THREE.Group(), turned = new THREE.Group(), stood = new THREE.Group();
  stood.add(model);
  turned.add(stood);
  obj.add(turned);
  // (a thing that lies long as it comes, an injector, stood up on its length)
  if (look) turned.rotation.y = Math.PI;
  else if (Math.max(size.x, size.z) > size.y * 1.6) {
    if (size.x >= size.z) (stood.rotation.z = Math.PI / 2), size.set(size.y, size.x, size.z);
    else (stood.rotation.x = Math.PI / 2), size.set(size.x, size.z, size.y);
  }
  if (!look && size.x > size.z * 1.15) (turned.rotation.y = Math.PI / 2), size.set(size.z, size.y, size.x);
  // (too thick to close round, a jug: the hand open on its side)
  const thick = size.x, curl = THREE.MathUtils.clamp(1.2 - (thick - 0.03) * 9, 0.45, 1.3);
  // (the fingers square across its top's way, so the poses that turn it (gestures.ts `palmed`) turn the hand by it)
  const right = { pos: new THREE.Vector3(0.012 + thick / 2, 0, look ? LOOK_BACK : PALM_BACK), fingers: new THREE.Vector3(0, 0, -1), palm: new THREE.Vector3(-1, 0, 0), curl: [curl, curl + 0.04, curl + 0.08, curl + 0.1] as [number, number, number, number], thumb: 0.9, tuck: thick > 0.095 ? 0.2 : 0.8 };
  return { obj, grips: { right, left: null }, kind: 'melee', size };
}

/** what others see in the hands of whoever eats, drinks or sees to a wound (Avatar.useThing), or null: nothing small enough to be seen in a fist */
export async function inUse(id: string, act: string, get: (id: string) => Promise<{ group: THREE.Object3D }>) {
  if (KITS[id]) {
    const [kit, ...things] = await Promise.all([id, ...KITS[id].things].map(get));
    return kitInHand(id, kit.group.clone(), things.map((t, i) => [KITS[id].things[i], t.group.clone()]));
  }
  const held = inPalm((await get(id)).group.clone(), !!ITEMS[id].look);
  // (what the other hand works at, a magazine being filled, a box torn open, is held in the left; a card goes in with the right)
  if (held && act === 'work') {
    if (Math.max(held.size.x, held.size.y, held.size.z) > 0.34) return null;
    const r = held.grips.right!;
    // (held by its lower edge, the rest of it out of the fist)
    if (id === 'keycard') return { ...held, grips: { left: null, right: { ...r, pos: r.pos.clone().setY(-held.size.y * 0.62), curl: [0.7, 0.85, 1, 1.1] as [number, number, number, number] } } };
    const m = (v: THREE.Vector3) => v.clone().setX(-v.x);
    return { ...held, left: true as const, grips: { right: null as never, left: { ...r, pos: m(r.pos), palm: m(r.palm) } } };
  }
  return held && (act !== 'bandage' || Math.max(held.size.x, held.size.z) < 0.14) ? held : null;
}

/** where the head of a torch held up is in the world: the top of it (it stands in the fist: RAISE in src/game/avatar.ts) */
export function torchHead(obj: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 | null {
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return null;
  // (the middle of its top end: the head's, a hand under the very top, where the rag is)
  return box.getCenter(out).setY(box.max.y - 0.03);
}
