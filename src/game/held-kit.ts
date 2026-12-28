import * as THREE from 'three';
import { ITEMS } from '../sim/items';
import type { Grips, HandGrip } from './arms';
import { pieces } from './pieces';

/**
 * Wounds seen to. A first aid kit was a shut box a hand went over every second and a half, and a roll of dressing never
 * grew shorter (the owner, 2026-12-27: "make sure to go over all weapons and tools and items as well and their in hand
 * placement etc... really work on animations quality here please"). The box is opened, what is in it is taken out and
 * used, and it is shut again; a roll gives off its cloth as it is drawn.
 */

/** what is worked from in both hands: how big it is drawn there, of its model (whose box is half a metre long), and what is taken out of it */
export const KITS: Record<string, { size: number; things: string[]; lid?: boolean }> = {
  firstaid: { size: 0.6, things: ['bandage', 'saline', 'splint'], lid: true },
  aid_pouch: { size: 1, things: ['bandage', 'saline'] },
};
/** `size` for a thing that comes at its size on the ground (`scale` in its item), so that it is not made smaller twice */
export const kitScale = (id: string) => KITS[id].size / (ITEMS[id].scale ?? 1);
/** the box's lid in its model's own metres: where its hinge is, how deep it is, and what lies wholly above `over` is it */
const LID = { hinge: new THREE.Vector3(0, 0.07, -0.166), deep: 0.332, over: 0.062, open: 1.95 };
/** where each thing lies in the box, of its width, height and depth, and how big it is there */
const IN_BOX: Record<string, { at: [number, number, number]; size: number }> = {
  bandage: { at: [-0.28, 0.02, -0.14], size: 1.5 },
  splint: { at: [-0.28, -0.05, 0.24], size: 1.3 },
  saline: { at: [0.17, -0.18, 0.02], size: 0.72 },
};

export interface Kit {
  lid: THREE.Object3D | null;
  /** the hinge, and how far the lid's front edge is from it, in the space of what is held */
  hinge: THREE.Vector3;
  deep: number;
  things: { obj: THREE.Object3D; at: THREE.Vector3 }[];
}

const CUT = new WeakMap<THREE.BufferGeometry, [THREE.BufferGeometry, THREE.BufferGeometry] | null>();

/** `obj` (the model as it stands in `root`, its middle at the root's own) made to open, and the `things` it holds laid in it; `size` as it is drawn */
export function openKit(id: string, root: THREE.Object3D, obj: THREE.Object3D, size: THREE.Vector3, things: [string, THREE.Object3D][]): Kit {
  const k = KITS[id], kit: Kit = { lid: null, hinge: LID.hinge.clone().multiplyScalar(k.size).setY(LID.hinge.y * k.size - size.y / 2), deep: LID.deep * k.size, things: [] };
  if (k.lid) {
    const all: THREE.Mesh[] = [];
    obj.traverse((o) => void ((o as THREE.Mesh).isMesh && all.push(o as THREE.Mesh)));
    for (const m of all) {
      let cut = CUT.get(m.geometry);
      if (cut === undefined) {
        const over = (b: THREE.Box3) => b.min.y > LID.over;
        const lid = pieces(m.geometry, over), box = pieces(m.geometry, (b) => !over(b));
        CUT.set(m.geometry, (cut = lid && box ? [box, lid] : null));
      }
      if (!cut) continue;
      const pivot = (kit.lid = new THREE.Group()), lid = new THREE.Mesh(cut[1], m.material);
      pivot.position.copy(LID.hinge);
      lid.position.copy(LID.hinge).negate();
      pivot.add(lid);
      m.parent!.add(pivot);
      m.geometry = cut[0];
    }
  }
  for (const [name, model] of things) {
    const b = IN_BOX[name], g = new THREE.Group();
    model.scale.multiplyScalar(b.size);
    model.updateMatrixWorld(true);
    model.position.sub(new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()));
    g.add(model);
    // (out of a pouch it comes by its mouth, at the top: it is not seen in it)
    const at = kit.lid ? new THREE.Vector3(b.at[0] * size.x, b.at[1] * size.y, b.at[2] * size.z) : new THREE.Vector3(0, size.y / 2 - 0.02, 0);
    g.position.copy(at);
    g.visible = !!kit.lid;
    root.add(g);
    kit.things.push({ obj: g, at });
  }
  return kit;
}

/** as it is carried: shut, and everything in it */
export function shutKit(kit: Kit) {
  if (kit.lid) kit.lid.rotation.x = 0;
  for (const h of kit.things) {
    h.obj.position.copy(h.at);
    h.obj.visible = !!kit.lid;
  }
}

/** a kit as others see it worked from: open, on the left hand laid flat, its latches to the one who holds it */
export function kitInHand(id: string, model: THREE.Object3D, things: [string, THREE.Object3D][]): { obj: THREE.Object3D; size: THREE.Vector3; grips: Grips; left: true } {
  const obj = new THREE.Group(), size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).multiplyScalar(kitScale(id));
  model.scale.multiplyScalar(kitScale(id));
  model.position.y = -size.y / 2;
  obj.add(model);
  const kit = openKit(id, obj, model, size, things);
  if (kit.lid) kit.lid.rotation.x = -LID.open;
  const c = kit.lid ? 0.12 : 0.5;
  return { obj, size, left: true, grips: { right: null as never, left: { pos: new THREE.Vector3(0, -size.y / 2 - 0.028, 0.06), fingers: new THREE.Vector3(0, 0, -1), palm: new THREE.Vector3(0, 1, 0), curl: [c, c, c + 0.03, c + 0.06], thumb: 0.3 } } };
}

const ease = THREE.MathUtils.smoothstep;
/** the right hand at the lid's edge, and at what is in the box: which way its fingers point and its palm faces, as the eye sees them */
const EDGE = { fingers: new THREE.Vector3(-0.45, 0.12, -0.88), palm: new THREE.Vector3(-0.35, 0.9, 0.3) };
const INTO = { fingers: new THREE.Vector3(-0.42, -0.62, -0.66), palm: new THREE.Vector3(-0.1, -0.7, 0.6) };
const PRESS = { fingers: new THREE.Vector3(-0.5, 0.05, -0.86), palm: new THREE.Vector3(0, -1, 0.1) };
const REACH = 0.125;

/**
 * One's own hands at a kit, `t` of `dur` seconds in: the lid is lifted by its edge, each thing is taken out and down to
 * the wound (low on the right, out of the picture), and the lid is shut. Every key says where the fingertips are when.
 */
export function workKit(kit: Kit, root: THREE.Object3D, size: THREE.Vector3, t: number, dur: number): { right: HandGrip; left: HandGrip } {
  const inv = root.quaternion.clone().invert();
  const from = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).sub(root.position).applyQuaternion(inv);
  const away = from(0.24, -0.42, -0.3), open = kit.lid ? 1.05 : 0.1, shut = kit.lid ? 0.8 : 0.1;
  const n = Math.max(1, Math.min(kit.things.length, Math.floor((dur - open - shut) / 1.1))), every = (dur - open - shut) / n;
  const angle = kit.lid ? LID.open * ease(t, 0.42, 1.0) * (1 - ease(t, dur - 0.45, dur - 0.1)) : 0;
  if (kit.lid) kit.lid.rotation.x = -angle;
  const edge = () => kit.hinge.clone().add(new THREE.Vector3(size.x * 0.2, Math.sin(angle) * kit.deep, Math.cos(angle) * kit.deep));
  type Key = [at: number, tip: THREE.Vector3, how: typeof EDGE];
  const keys: Key[] = [[0, away, EDGE]];
  if (kit.lid) keys.push([0.38, edge(), EDGE], [0.78, edge(), EDGE]);
  const taken: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = open + i * every, at = kit.things[i].at, over = at.clone().add(new THREE.Vector3(0.02, 0.09, 0.02));
    if (i) keys.push([s, away, INTO]);
    keys.push([s + 0.16 * every, over, INTO], [s + 0.27 * every, at, INTO], [s + 0.36 * every, at, INTO], [s + 0.48 * every, over, INTO], [s + 0.68 * every, away, INTO]);
    taken.push(s + 0.33 * every);
  }
  keys.push([dur - shut, away, PRESS]);
  if (kit.lid) keys.push([dur - 0.45, edge(), PRESS], [dur - 0.08, edge(), PRESS]);
  keys.push([dur + 0.2, away, PRESS]);
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [ta, a, A] = keys[i], [tb, b, B] = keys[i + 1], u = ease(t, ta, tb);
  const tip = a.clone().lerp(b, u);
  const fingers = A.fingers.clone().lerp(B.fingers, u).applyQuaternion(inv).normalize();
  const palm = A.palm.clone().lerp(B.palm, u).applyQuaternion(inv);
  palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
  let pinch = 0;
  for (let j = 0; j < kit.things.length; j++) {
    const h = kit.things[j], s = taken[j];
    const gone = s !== undefined && t > s, home = s !== undefined && t > s + 0.36 * every;
    if (s !== undefined) pinch = Math.max(pinch, ease(t, s - 0.1 * every, s) * (1 - ease(t, s + 0.4 * every, s + 0.6 * every)));
    h.obj.visible = !home && (gone || !!kit.lid);
    h.obj.position.copy(gone ? tip : h.at);
  }
  const c = 0.45 + 0.35 * pinch;
  return {
    right: { pos: tip.clone().addScaledVector(fingers, -REACH).addScaledVector(palm, -0.035), fingers, palm, curl: [c, c + 0.08, c + 0.18, c + 0.26], thumb: 0.6 + 0.25 * pinch, spread: 0.55 },
    // (the left has it from underneath, by its far side; the box, which is flat, on the open hand: round it the fingers came up through the lid)
    left: kit.lid ? { pos: new THREE.Vector3(-(size.x / 2 + 0.015), -size.y * 0.5 - 0.034, 0.06), fingers: new THREE.Vector3(0.62, -0.06, -0.78), palm: new THREE.Vector3(0.08, 1, 0), curl: [-0.28, -0.4, -0.6, -0.85], fold: [1, 0.5, 1.3], thumb: 0.15 } : { pos: new THREE.Vector3(-(size.x / 2 + 0.03), -size.y * 0.5 - 0.02, 0.07), fingers: new THREE.Vector3(0.55, 0.25, -0.8), palm: new THREE.Vector3(0.3, 0.95, 0), curl: [0.5, 0.55, 0.6, 0.65], thumb: 0.3 },
  };
}

const N = 9;
/** a length of cloth or tape run off a roll that stands on its end, in the roll's own paint (which is drawn on both its sides): from the roll's side to where it is drawn */
export class Strip {
  readonly mesh: THREE.Mesh;
  private at: THREE.BufferAttribute;
  private up: THREE.BufferAttribute;

  /** @param roll its shape, and `r` and `high` how big it is drawn */
  constructor(roll: THREE.Mesh, private r: number, private high: number) {
    const geo = new THREE.BufferGeometry(), uv = new Float32Array(N * 2 * 2), idx: number[] = [];
    const [o, a, b] = wall(roll.geometry);
    for (let i = 0; i < N; i++) for (let e = 0; e < 2; e++) {
      const v = i * 2 + e, s = i / (N - 1) / 2, w = e / 2;
      uv[v * 2] = o.x + a.x * s + b.x * w;
      uv[v * 2 + 1] = o.y + a.y * s + b.y * w;
    }
    for (let i = 0; i < N - 1; i++) {
      const p = i * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
    geo.setAttribute('position', (this.at = new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3)));
    geo.setAttribute('normal', (this.up = new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3)));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, roll.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** `to`: its end, in the roll's space (null: none is out); `eye` where it is seen from, there; `slack` how far it hangs, metres */
  set(to: THREE.Vector3 | null, eye = _b, slack = 0) {
    this.mesh.visible = !!to;
    if (!to) return;
    const d = _a.set(to.x, 0, to.z).normalize(), start = _b.set(-d.z, 0, d.x).multiplyScalar(-this.r * 0.97), along = _c.copy(to).sub(start);
    const wide = _d, n = _e, p = _f;
    const line = along.clone().normalize();
    // (it stands on its edge as it leaves the roll, and has turned its face to whoever draws it before it is far off)
    const edge = new THREE.Vector3(0, 1, 0), face = eye.clone().addScaledVector(line, -eye.dot(line)).normalize().cross(line).normalize();
    edge.addScaledVector(line, -edge.dot(line)).normalize();
    if (face.dot(edge) < 0) face.negate();
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), half = (this.high * (0.94 - 0.3 * u * u)) / 2;
      wide.copy(edge).lerp(face, ease(u, 0, 0.4)).normalize();
      n.crossVectors(wide, line);
      p.copy(start).addScaledVector(along, u);
      p.y -= slack * 4 * u * (1 - u);
      for (let e = 0; e < 2; e++) {
        const h = e ? half : -half;
        this.at.setXYZ(i * 2 + e, p.x + wide.x * h, p.y + wide.y * h, p.z + wide.z * h);
        this.up.setXYZ(i * 2 + e, n.x, n.y, n.z);
      }
    }
    this.at.needsUpdate = this.up.needsUpdate = true;
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();

/** where the outer side of a roll is in its picture: a corner of one of its faces, and that face's two sides */
function wall(geo: THREE.BufferGeometry): [THREE.Vector2, THREE.Vector2, THREE.Vector2] {
  const at = geo.getAttribute('position'), uv = geo.getAttribute('uv'), idx = geo.index!;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const r = geo.boundingBox!.max.x, p = [0, 1, 2].map(() => new THREE.Vector3());
  let best = 0, face = 0;
  for (let i = 0; i < idx.count; i += 3) {
    p.forEach((v, j) => v.fromBufferAttribute(at, idx.getX(i + j)));
    if (p.some((v) => Math.hypot(v.x, v.z) < r * 0.94)) continue;
    const area = p[1].sub(p[0]).cross(p[2].sub(p[0])).length();
    if (area > best) (best = area), (face = i);
  }
  const c = [0, 1, 2].map((j) => new THREE.Vector2(uv.getX(idx.getX(face + j)), uv.getY(idx.getX(face + j))));
  return [c[0], c[1].clone().sub(c[0]), c[2].clone().sub(c[0])];
}

/** a roll being used up, `t` of `dur` seconds in: how far the right hand is on to it (1) and away with a length of it (0), whether a length runs to the wound, and how far the roll has turned */
export function drawn(t: number, dur: number): { on: number; first: boolean; off: boolean; k: number; turned: number } {
  const last = 0.45, times = Math.max(1, Math.round((dur - last) / 1.45)), every = (dur - last) / times;
  if (t >= dur - last) return { on: ease(t, dur - last, dur - last + 0.22), first: false, off: t > dur - 0.16, k: 0, turned: times };
  const n = Math.floor(t / every), k = t / every - n;
  return { on: ease(k, 0.02, 0.24) * (1 - ease(k, 0.5, 0.76)), first: n === 0, off: false, k, turned: n + ease(k, 0.5, 0.76) };
}
