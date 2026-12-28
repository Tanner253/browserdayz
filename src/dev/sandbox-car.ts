// Every vehicle with its seats filled (src/dev/sandbox.ts `&car=`): the game's own models (garage/models.ts), its own
// bodies and its own seats (SEATS_OF, SIT_OF in garage.ts), so that a body put in a seat is judged, and measured, before
// the world is up (the owner, 2026-12-28: "need to make sure our new player models fit in vehicles now, and dont
// protrude from them").
//
//   &car=jeep,police,heli          which, a row of the picture each
//   &sit=b0.wear-parka,b2          who sits there, seat by seat, round again when they run out: the words of `&bodies=`
//                                  (sandbox-body.ts): b0..b3, wear-parka-smock_pants-assault_pack, back-ak; slump, as
//                                  the dead who ride on are (riders.ts); none: nobody
//   &cviews=left,right,q,top       the cameras: left and right with that side of it cut away, top with its roof cut
//                                  away, q and back whole, wheel over the driver's shoulder, hands from ahead
//   &cut=0.4                       how far from its middle the side is cut (0.4: through the seats themselves)
//   &seats=0,1                     only those seats filled
//   &measure=1                     what of each body has gone through something of the vehicle, in stageInfo (Shell)

import * as THREE from 'three';
import { assets } from '../core/assets';
import { Avatar, GEAR, GEAR_SHOWN, facepiece } from '../game/avatar';
import { fromHeli, fromModel } from '../game/garage/models';
import { SEATS_OF, SIT_OF } from '../game/garage';
import { ItemModels } from '../game/loot';
import { lookFor } from '../game/look';
import { SLUMP } from '../game/riders';
import { sortWorn } from '../game/survivors';
import { Weapons } from '../game/weapons';
import { HELI } from '../sim/heli';
import { JEEP, POLICE_CAR, RIDE_HEIGHT } from '../sim/vehicles';
import { atmosphereOf, specOf } from './sandbox-body';

interface Stage {
  q: URLSearchParams;
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  sun: THREE.DirectionalLight;
  cw: number;
  ch: number;
  cols: number;
  rows: number;
  say: (i: number, text: string) => void;
}

const KINDS: Record<string, { kind: number; model: string; side: number; roof: number; look: [number, number, number]; far: number }> = {
  jeep: { kind: 0, model: JEEP.model, side: 0.66, roof: 0.72, look: [0, 0.2, 0.35], far: 4.6 },
  police: { kind: POLICE_CAR.kind, model: POLICE_CAR.model, side: 0.66, roof: 0.42, look: [0, 0.05, 0.3], far: 4.4 },
  heli: { kind: HELI.kind, model: HELI.model, side: 0.6, roof: 0.95, look: [0, 0.3, -0.7], far: 4.8 },
};

export const CAR_VIEWS = 'left,right,q,top';

/** a vehicle's own faces, in a grid of small boxes, to be asked what a short line goes through */
class Shell {
  private cells = new Map<number, number[]>();
  private tri: number[] = [];
  private part: string[] = [];
  private static S = 0.12;

  constructor(root: THREE.Object3D) {
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const P = m.geometry.getAttribute('position'), I = m.geometry.index, n = I ? I.count : P.count, name = (m.material as THREE.Material).name || m.name;
      for (let i = 0; i < n; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
        const t = this.part.length;
        this.part.push(name);
        for (const p of v) this.tri.push(p.x, p.y, p.z);
        const lo = v[0].clone().min(v[1]).min(v[2]), hi = v[0].clone().max(v[1]).max(v[2]);
        this.each(lo, hi, (key) => void (this.cells.get(key)?.push(t) ?? this.cells.set(key, [t])));
      }
    });
  }

  private each(lo: THREE.Vector3, hi: THREE.Vector3, f: (key: number) => void) {
    const S = Shell.S, i = (x: number) => Math.floor(x / S) + 512;
    for (let x = i(lo.x); x <= i(hi.x); x++) for (let y = i(lo.y); y <= i(hi.y); y++) for (let z = i(lo.z); z <= i(hi.z); z++) f(x + y * 1024 + z * 1048576);
  }

  /** the first face the line from a to b goes through: how far along it (0..1), and what it is part of */
  cross(a: THREE.Vector3, b: THREE.Vector3): { t: number; part: string } | null {
    const seen = new Set<number>(), d = b.clone().sub(a), T = this.tri;
    let best = 2, part = '';
    this.each(a.clone().min(b), a.clone().max(b), (key) => {
      for (const t of this.cells.get(key) ?? []) {
        if (seen.has(t)) continue;
        seen.add(t);
        // (Möller and Trumbore's)
        const o = t * 9, e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2], e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
        const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-12) continue;
        const sx = a.x - T[o], sy = a.y - T[o + 1], sz = a.z - T[o + 2], u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (d.x * qx + d.y * qy + d.z * qz) / det;
        if (w < 0 || u + w > 1) continue;
        const at = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (at > 0 && at <= 1 && at < best) (best = at), (part = this.part[t]);
      }
    });
    return best <= 1 ? { t: best, part } : null;
  }
}

const REGION: [RegExp, string][] = [[/^(Head|neck)/, 'head'], [/^(spine|pelvis|clavicle)/, 'trunk'], [/^upperarm/, 'upper arm'], [/^lowerarm/, 'forearm'], [/^(hand|index|middle|ring|pinky|thumb)/, 'hand'], [/^thigh/, 'thigh'], [/^calf/, 'shin'], [/^(foot|ball)/, 'foot']];
const regionOf = (bone: string) => REGION.find(([r]) => r.test(bone))?.[1] ?? bone;

/**
 * What of a body has gone through the vehicle: each point of its skin, its clothes and what hangs on it, joined by a
 * line to the bone that carries it; a face of the vehicle between the two is one it has gone through, by what is left
 * of the line past it. By the part of the body and the part of the vehicle: [the most, cm; points through, of a hundred].
 * (A back or a thigh a few centimetres into a cushion is a body sat in it.)
 */
function through(a: Avatar, shell: Shell) {
  const out: Record<string, [number, number]> = {}, all: Record<string, number> = {};
  const v = new THREE.Vector3(), from = new THREE.Vector3(), line = new THREE.Line3();
  a.root.updateMatrixWorld(true);
  const joint = (b: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  const boneLine = (b: THREE.Object3D): [THREE.Vector3, THREE.Vector3] => {
    const p = joint(b), next = b.children.find((c) => (c as THREE.Bone).isBone);
    if (/^Head/.test(b.name)) return [p, p.clone().add(new THREE.Vector3(0, 0.1, 0))];
    return [p, next ? joint(next) : p];
  };
  const add = (what: string, hit: { t: number; part: string } | null, long: number) => {
    all[what] = (all[what] ?? 0) + 1;
    if (!hit || (1 - hit.t) * long < 0.005) return;
    const e = (out[`${what} > ${hit.part}`] ??= [0, 0]);
    e[0] = Math.max(e[0], (1 - hit.t) * long * 100);
    e[1]++;
  };
  a.root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh || !m.layers.mask) return;
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) return;
    const P = m.geometry.getAttribute('position'), step = Math.max(1, Math.floor(P.count / 4000));
    if (m.isSkinnedMesh) {
      const J = m.geometry.getAttribute('skinIndex'), W = m.geometry.getAttribute('skinWeight'), lines = m.skeleton.bones.map(boneLine);
      for (let i = 0; i < P.count; i += step) {
        let most = -1, b = 0;
        for (let c = 0; c < 4; c++) if (W.getComponent(i, c) > most) (most = W.getComponent(i, c)), (b = J.getComponent(i, c));
        m.localToWorld(m.getVertexPosition(i, v));
        line.set(...lines[b]).closestPointToPoint(v, true, from);
        add(regionOf(m.skeleton.bones[b].name), shell.cross(from, v), from.distanceTo(v));
      }
    } else {
      let b: THREE.Object3D | null = m, id = '';
      for (; b && !(b as THREE.Bone).isBone; b = b.parent) id = (b.userData.gearId as string) ?? id;
      if (!b) return;
      const l = boneLine(b);
      for (let i = 0; i < P.count; i += step) {
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        line.set(...l).closestPointToPoint(v, true, from);
        add(`${id || 'hung'} (${regionOf(b.name)})`, shell.cross(from, v), from.distanceTo(v));
      }
    }
  });
  // (and the bones themselves: a whole shin under the floor has nothing between it and its bone)
  const bone = (n: string) => a.root.getObjectByName(n);
  for (const s of ['l', 'r']) for (const chain of [['pelvis', `thigh_${s}`, `calf_${s}`, `foot_${s}`, `ball_${s}`], ['neck_01', `upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`], ['pelvis', 'spine_03', 'neck_01', 'Head']]) {
    for (let i = 1; i < chain.length; i++) {
      const p = bone(chain[i - 1]), n = bone(chain[i]), hit = p && n && shell.cross(joint(p), joint(n));
      if (hit) out[`BONE ${chain[i - 1]}-${chain[i]} > ${hit.part}`] = [+(joint(p).distanceTo(joint(n)) * (1 - hit.t) * 100).toFixed(1), 100];
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, [most, n]]): [string, [number, number]] => [k, [+most.toFixed(1), k.startsWith('BONE') ? n : +((100 * n) / all[k.split(' > ')[0]]).toFixed(1)]]).filter(([, [most, n]]) => most > 1 && n > 0.2).sort((x, y) => y[1][0] - x[1][0]));
}

/** the highest point of a body and what it wears */
function highest(a: Avatar) {
  const v = new THREE.Vector3();
  let top = -Infinity;
  a.root.updateMatrixWorld(true);
  a.root.traverseVisible((o) => {
    const m = o as THREE.SkinnedMesh, P = m.isMesh && m.geometry.getAttribute('position');
    if (!P) return;
    for (let i = 0; i < P.count; i += 2) top = Math.max(top, (m.isSkinnedMesh ? m.localToWorld(m.getVertexPosition(i, v)) : v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)).y);
  });
  return top;
}

export async function stageCars(o: Stage) {
  const { q, scene, renderer, sun, cw, ch, cols, say } = o;
  const cars = (q.get('car') ?? '').split(',').filter((c) => KINDS[c]), views = (q.get('cviews') ?? CAR_VIEWS).split(',');
  const sits = (q.get('sit') ?? 'b0,b2,b1,b3').split(','), only = q.get('seats')?.split(',').map(Number);
  const atmo = atmosphereOf(scene, sun);
  Avatar.ground = () => 0;
  const weapons = sits.some((s) => s.includes('back-')) ? new Weapons(new THREE.Scene(), new THREE.PerspectiveCamera(), atmo, {} as never, { slots: {}, held: () => null } as never, {} as never) : null;
  if (weapons) await weapons.needAll();
  const models = new ItemModels(atmo), still = new THREE.Vector3();
  renderer.localClippingEnabled = true;
  renderer.setScissorTest(true);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -4;
  sun.shadow.camera.right = sun.shadow.camera.top = 4;
  sun.shadow.camera.updateProjectionMatrix();
  const camera = new THREE.PerspectiveCamera(30, cw / ch, 0.03, 200), info: Record<string, unknown> = {};
  const staged: { a: Avatar; car: string; seat: number }[] = [];
  Object.assign((window as unknown as { stage: object }).stage, { sat: staged });
  for (const [row, name] of cars.entries()) {
    const K = KINDS[name], gltf = await assets.model(K.model), at = new THREE.Vector3(row * 20, RIDE_HEIGHT, 0);
    const made = K.kind === HELI.kind ? fromHeli(gltf) : fromModel(gltf, K.kind);
    const car = new THREE.Group(), cut = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e6);
    car.position.copy(at);
    car.add(made.body);
    if (K.kind === HELI.kind) {
      made.body.position.y = -RIDE_HEIGHT;
      for (const w of made.wheels) w.position.y -= RIDE_HEIGHT;
    } else {
      const { track, radius, base } = made as ReturnType<typeof fromModel>;
      made.wheels.forEach((w, i) => w.position.set(i % 2 ? track : -track, radius - RIDE_HEIGHT, i < 2 ? -base : base));
    }
    car.add(...made.wheels);
    car.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (mesh.isMesh) (mesh.material = (mesh.material as THREE.Material).clone()), ((mesh.material as THREE.Material).clippingPlanes = [cut]);
    });
    scene.add(car);
    const shell = q.get('measure') === '1' ? new Shell(made.body) : null;
    const seats = SEATS_OF[K.kind], told: Record<string, unknown> = {};
    for (const [k, s] of seats.entries()) {
      const words = sits[k % sits.length], spec = specOf(words);
      if (words === 'none' || (only && !only.includes(k))) continue;
      const a = new Avatar();
      await a.load(atmo, 0, false, lookFor('Sable'));
      const { worn, gear } = sortWorn(spec.wear ?? ['tshirt', 'jeans', 'sneakers']);
      a.wardrobe.setBody(spec.body ?? 0);
      await a.wardrobe.ready();
      a.wardrobe.setWorn(worn);
      await a.wardrobe.dressed();
      const items: { id: string; obj: THREE.Object3D }[] = [];
      for (const id of gear.filter((g) => GEAR_SHOWN.has(g))) {
        const model = GEAR[id] ? (await models.get(id)).group.clone() : new THREE.Group();
        items.push({ id, obj: id === 'gasmask' ? facepiece(model) : model });
      }
      a.setGear(items);
      a.gearObjs.forEach((g, i) => (g.userData.gearId = items.filter((it) => GEAR[it.id])[i]?.id));
      const back = words.split('.').filter((w) => w.startsWith('back-')).map((w): [string, string[]] => [w.slice(5), []]);
      if (back.length && weapons) a.setSlung(weapons.slungOf(back));
      a.slung.userData.gearId = 'slung';
      scene.add(a.root);
      a.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.frustumCulled = false; } });
      // (sat down as the game does it: told its seat, and posed there until it has settled)
      a.setSeat(true, SIT_OF[K.kind][k]);
      if (words.includes('slump')) a.setLean(k % 2 ? -SLUMP : SLUMP);
      const p = new THREE.Vector3(...s).add(at);
      for (let i = 0; i < 90; i++) a.update(1 / 60, p, still, 0, false, false, false, 0, true, false);
      staged.push({ a, car: name, seat: k });
      const joint = (n: string) => a.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()).sub(at).toArray().map((v) => +v.toFixed(3));
      told[`${k} ${words}`] = { hips: joint('pelvis'), head: joint('Head'), top: +(highest(a) - at.y).toFixed(3), foot: joint('foot_l'), hand: joint('hand_l'), ...(shell ? { through: through(a, shell) } : {}) };
    }
    info[name] = told;
    sun.position.copy(at).add(new THREE.Vector3(-5, 9, -4));
    sun.target.position.copy(at);
    sun.target.updateMatrixWorld();
    for (const [col, view] of views.entries()) {
      const side = +(q.get('cut') ?? K.side), look = new THREE.Vector3(...K.look), from = new THREE.Vector3();
      camera.up.set(0, 1, 0);
      camera.fov = 30;
      cut.set(new THREE.Vector3(1, 0, 0), 1e6);
      if (view === 'left') cut.set(new THREE.Vector3(1, 0, 0), side - at.x), from.set(-1, 0.12, 0);
      else if (view === 'right') cut.set(new THREE.Vector3(-1, 0, 0), side + at.x), from.set(1, 0.12, 0);
      else if (view === 'top') cut.set(new THREE.Vector3(0, -1, 0), K.roof + at.y), from.set(0, 1, 0), camera.up.set(0, 0, -1);
      else if (view === 'back') from.set(0.7, 0.35, 1);
      else from.set(-0.75, 0.3, -1);
      let far = K.far;
      if (view === 'wheel' || view === 'hands') {
        // (on the wheel or the stick: over the driver's shoulder, and from ahead)
        const s = SIT_OF[K.kind][0];
        look.fromArray(s.wheel?.at ?? s.stick ?? s.seat);
        from.set(view === 'wheel' ? 0.35 : 0.5, 0.75, view === 'wheel' ? 0.7 : -0.7);
        far = 0.9;
        camera.fov = 40;
        cut.set(new THREE.Vector3(0, -1, 0), look.y + 0.18 + at.y);
      }
      look.add(at);
      camera.position.copy(look).addScaledVector(from.normalize(), far);
      camera.updateProjectionMatrix();
      camera.lookAt(look);
      const cell = row * cols + col, vy = (o.rows - 1 - row) * ch;
      renderer.setViewport(col * cw, vy, cw, ch);
      renderer.setScissor(col * cw, vy, cw, ch);
      renderer.render(scene, camera);
      say(cell, `${name} ${view}`);
    }
  }
  return info;
}
