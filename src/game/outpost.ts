// A trader's outpost as it is seen and walked into (2026-12-27; the owner: "our trader outpost and recyclers need to be
// higher quality as well or redone ... make the game look as good and realistic as possible"): a container cut into a shop,
// its shelves full of what that trader sells, in a yard walled with more of them, scrap and sandbags, with a fire in a
// drum, a generator and a lamp to be found by at night. Where a trader stands, faces and is spoken to is src/sim/camp.ts,
// and nothing here moves it: the shop is as wide as the stall it stands in place of. Everything else is laid by hand in
// the trader's own metres, u to his front and v to his left as he looks out, and set down on the ground as it is there.

import * as THREE from 'three';
import { assets } from '../core/assets';
import { breathe } from '../core/breathe';
import { pen } from '../core/pen';
import { physics, type Surface } from '../core/physics';
import { FACE_TURN, type StallId, type StallSpot } from '../sim/camp';
import { makeItem } from '../sim/items';
import { castsInto, type Atmosphere } from '../world/atmosphere';
import { poleLamp } from '../world/wires';
import type { Effects } from './effects';
import type { Fire } from './flames';
import { ItemModels } from './loot/models';

export interface OutpostHost {
  scene: THREE.Scene;
  atmo: Atmosphere;
  effects: Effects | null;
  ground: (x: number, z: number) => number;
  /** said every frame: a lamp that shines all round */
  glow: (at: THREE.Vector3, colour: THREE.Color, power: number, reach: number) => void;
}

/** the shop, read off its model (x to its front, foot at 0): its floor, its counter's top, the hole over that, what its sign is bolted to */
const SHOP = { model: 'trade_kiosk', floor: 0.2, counter: 1.07, back: -1.55, lip: [1.735, 2.36] as const };
/** and what of it stops a body and a round: back, sides, the front under the counter with the counter, either side of the hole, over it, the roof, the awning */
const SHOP_SOLID: Box[] = [
  [[-1.66, 1.35, 0], [0.08, 1.35, 2.1]], [[-0.5, 1.35, 2.02], [1.17, 1.35, 0.08]], [[-0.5, 1.35, -2.02], [1.17, 1.35, 0.08]],
  [[0.6, 0.53, 0], [0.06, 0.53, 1.6]], [[0.82, 1.02, 0], [0.26, 0.05, 1.54]], [[0.6, 1.35, 1.82], [0.06, 1.35, 0.28]], [[0.6, 1.35, -1.82], [0.06, 1.35, 0.28]],
  [[0.58, 2.48, 0], [0.08, 0.2, 1.6]], [[-0.55, 2.64, 0], [1.2, 0.07, 2.1]], [[1.18, 2.34, 0], [0.55, 0.03, 1.52]], [[-0.5, 0.1, 0], [1.15, 0.1, 2.05]],
];

/** a box that stops things, in a model's own metres: its middle and its half size */
type Box = [THREE.Vector3Tuple, THREE.Vector3Tuple];
interface Kind {
  /** what stops a body: the model's own bounds, drawn in a little, if nothing is said; none at all for what is kicked aside */
  solid?: Box[] | null;
  surface: Surface;
  /** how steep it may lie, along its x and along its z, metres in a metre: a wall leans only the way it runs */
  lean: [number, number];
  /** how far it is sunk, m */
  sink: number;
  /** drawn whole nearer than this, m; its far copy past it; and not at all past `gone` */
  near: number;
  gone: number;
}
const small = (surface: Surface, solid: Box[] | null | undefined = undefined): Kind => ({ surface, solid, lean: [0.25, 0.25], sink: 0.012, near: 9, gone: 90 });
const KINDS: Record<string, Kind> = {
  cargo_container: { surface: 'metal', lean: [0.045, 0.045], sink: 0.05, near: 24, gone: 900 },
  scrap_wall: { surface: 'metal', lean: [0, 0.16], sink: 0.06, near: 17, gone: 600, solid: [[[-0.3, 1.1, 0], [0.16, 1.1, 2.18]], [[0.18, 0.2, 0], [0.34, 0.2, 1.7]]] },
  sandbag_wall: { surface: 'dirt', lean: [0.16, 0.12], sink: 0.05, near: 15, gone: 300, solid: [[[-0.12, 0.46, -0.1], [0.98, 0.46, 0.42]]] },
  fire_drum: { surface: 'metal', lean: [0.06, 0.06], sink: 0.02, near: 11, gone: 200 },
  tent_military: { surface: 'cloth', lean: [0.05, 0.05], sink: 0.06, near: 26, gone: 700, solid: [] },
  junk_heap: { surface: 'metal', lean: [0.2, 0.2], sink: 0.08, near: 15, gone: 250, solid: [[[0, 0.4, 0], [0.8, 0.4, 1.15]]] },
  portable_generator: { ...small('metal'), lean: [0.12, 0.12], near: 10, gone: 140 },
  lamp_pole: { surface: 'wood', lean: [0, 0], sink: 0.25, near: 30, gone: 1200, solid: [[[0, 4.2, 0], [0.13, 4.2, 0.13]]] },
  barrel_03: small('metal'), old_tyre: small('dirt', null), trashbag: small('cloth', null), cardboard_box_01: small('wood', null), planks: small('wood', null), sheet_metal: small('metal', null), metal_jerrycan_green: small('metal', null),
  wooden_military_crate: small('wood'), old_military_crate: small('wood'), wooden_crate_01: small('wood'), painted_wooden_bench: small('wood'), painted_wooden_table: small('wood'), bed_cot: small('cloth'), propane_tank: small('metal'), log: small('wood'), crate_big: small('wood'),
};
const PLAIN = small('wood');

/** a thing in the yard: which, where (u, v), how it is turned; `on`: what lies on it, in its own metres [which, x, y, z, turned] */
interface Piece { id: string; u: number; v: number; turn?: number; on?: [string, number, number, number, number?][]; lay?: [number, number, number] }
const Q = Math.PI / 2;
/** what every yard has: two containers in an L about the shop, the fire, the generator by the shop's wall and the lamp */
const YARD: Piece[] = [
  { id: 'cargo_container', u: -3.85, v: 0.35, turn: 0.03 },
  { id: 'cargo_container', u: -0.75, v: 5.15, turn: Q + 0.05 },
  { id: 'sandbag_wall', u: 6.4, v: 4.6, turn: Q + 0.12 },
  { id: 'fire_drum', u: 3.7, v: 3.3, turn: 1 },
  { id: 'painted_wooden_bench', u: 2.75, v: 5.0, turn: Q + 0.1 },
  { id: 'wooden_crate_01', u: 4.6, v: 4.35, turn: 0.7 },
  { id: 'portable_generator', u: -0.55, v: -2.72, turn: 0.06 },
  { id: 'metal_jerrycan_green', u: 0.12, v: -2.55, turn: 1.2 }, { id: 'metal_jerrycan_green', u: 0.28, v: -2.78, turn: 0.5 },
  { id: 'lamp_pole', u: -0.2, v: -3.75, turn: -Q },
  // (the way between the shop and the container, filled with what came in it)
  { id: 'wooden_military_crate', u: -0.1, v: 2.75, turn: 0.05, on: [['wooden_military_crate', 0.06, 0.46, 0.02, 0.09], ['cardboard_box_01', -0.3, 0.92, 0, 0.4]] },
  { id: 'wooden_military_crate', u: -1.45, v: 2.7, turn: -0.04 },
  { id: 'cardboard_box_01', u: 0.95, v: 2.5, turn: 1.3 }, { id: 'cardboard_box_01', u: 0.85, v: 3.0, turn: 0.3 },
  { id: 'trashbag', u: -2.1, v: 3.45, turn: 0.4 }, { id: 'trashbag', u: -1.65, v: 3.6, turn: 2.2 },
];
/** the shredder's corner: a wall behind it, a wall beside it, and what has not been through it yet */
const SCRAPYARD: Piece[] = [
  { id: 'scrap_wall', u: -2.5, v: -6.7, turn: 0.04 },
  { id: 'scrap_wall', u: 0.35, v: -9.35, turn: -Q - 0.05 },
  { id: 'junk_heap', u: 4.35, v: -9.0, turn: 1.1 },
  { id: 'barrel_03', u: -1.75, v: -4.05, turn: 0.4 }, { id: 'barrel_03', u: -1.6, v: -4.75, turn: 2 }, { id: 'barrel_03', u: -1.05, v: -4.3, turn: 4, },
  { id: 'old_tyre', u: 3.1, v: -7.4, turn: 0.3, lay: [Q, 0, 0] },
];
const YARDS: Record<StallId, Piece[]> = {
  building: [
    ...YARD, ...SCRAPYARD,
    { id: 'log', u: 3.3, v: 6.9, turn: 0.1 }, { id: 'log', u: 3.4, v: 7.5, turn: -0.06 },
    ...[0, 1, 2, 3].map((i): Piece => ({ id: 'planks', u: 5.0, v: 6.1 + i * 0.21, turn: 0.02 * (i - 1), on: [['planks', 0.01, 0.17, 0, 0.02], ...(i % 3 ? [['planks', -0.03, 0.34, 0.01, -0.03] as [string, number, number, number, number]] : [])] })),
    { id: 'sheet_metal', u: 3.0, v: 8.4, turn: 0.4 },
    { id: 'sandbag_wall', u: 6.6, v: -3.2, turn: Q - 0.1 },
  ],
  weapons: [
    ...YARD, ...SCRAPYARD,
    { id: 'sandbag_wall', u: 6.5, v: -2.9, turn: Q - 0.12 }, { id: 'sandbag_wall', u: 4.95, v: 6.35, turn: 0.1 },
    { id: 'old_military_crate', u: 2.6, v: 1.9, turn: Q, on: [['old_military_crate', 0.03, 0.3, 0.01, 0.05]] },
  ],
  medical: [
    ...YARD,
    { id: 'tent_military', u: -0.6, v: -7.4, turn: Q },
    { id: 'wooden_military_crate', u: 4.3, v: -4.6, turn: 0.5, on: [['wooden_military_crate', 0.02, 0.46, 0.01, -0.08]] },
    { id: 'sandbag_wall', u: 6.7, v: -3.0, turn: Q - 0.1 },
  ],
  clothing: [
    ...YARD,
    { id: 'scrap_wall', u: -2.5, v: -5.4, turn: 0.04 },
    { id: 'scrap_wall', u: 0.3, v: -8.0, turn: -Q - 0.05 },
    { id: 'painted_wooden_table', u: 1.2, v: -5.6, turn: 0.1, on: [['cardboard_box_01', -0.8, 0.79, 0.05, 0.3], ['cardboard_box_01', 0.75, 0.79, -0.05, 1.8]] },
    { id: 'sandbag_wall', u: 6.5, v: -3.4, turn: Q - 0.1 },
  ],
};
/** a second container on the first, askew, where the ground is firm enough to be seen from: what a trader is found by from afar */
const STACKED: StallId[] = ['building', 'weapons'];

/** a row on a shelf: what (after an @, a model that is not for sale and fills the shelf), how many side by side, one behind another, on one another */
type Row = [string, number, number?, number?];
/** each shop's eight shelves, the top two first, his right then his left: what he sells (STALLS), and the boxes it came in */
const SHELVES: Record<StallId, Row[][]> = {
  building: [
    [['@cardboard_box_01', 3]], [['stash_kit', 2]],
    [['nails', 4, 2, 2], ['key_lock', 3], ['code_lock', 2, 1, 2]], [['building_plan', 3, 1, 2], ['@hardware', 3], ['@metal_pipe', 4, 1, 2]],
    [['planks', 1, 3, 2]], [['@wooden_crate_01', 2]],
    [['@wooden_crate_01', 2]], [['@cardboard_box_01', 4]],
  ],
  weapons: [
    [['@weapons_case', 1]], [['@weapons_case', 1]],
    [['mosin9130', 1, 3]], [['colt', 3], ['mag_colt', 4, 3], ['mag_m9', 4, 3]],
    [['@ammo_box', 4, 2], ['@ammo_box_762', 5, 4, 3]], [['@ammo_box_762', 6, 4, 4], ['@ammo_box_50', 4, 3, 3], ['gun_light', 2], ['red_dot', 2]],
    [['@ammo_box', 9, 2]], [['@cardboard_box_01', 3]],
  ],
  medical: [
    [['@cardboard_box_01', 2], ['@folded_blanket', 3, 2, 2]], [['@medical_box', 4, 1, 3]],
    [['saline', 3, 2, 2], ['blood_bag', 3, 2, 2], ['rubbing_alcohol', 4, 2]], [['aid_pouch', 3, 2], ['bandage', 6, 4, 2], ['rags', 2]],
    [['beans', 7, 4, 2], ['tomatoes', 4, 3, 2]], [['water_jug', 6, 2]],
    [['@cardboard_box_01', 4]], [['water_jug', 6, 2]],
  ],
  clothing: [
    [['@folded_blanket', 5, 2, 2]], [['fishermans_hat', 3], ['beanie', 2]],
    [['work_boots', 3], ['trainers', 4]], [['tshirt', 2, 1, 3], ['flannel_shirt', 1, 1, 4]],
    [['sack_pack', 4]], [['jeans', 1, 1, 2], ['hoodie', 1, 1, 2]],
    [['hip_pack', 4]], [['@cardboard_box_01', 4]],
  ],
};
/** and what is out on its counter: what, x and z in the shop's metres, turned */
const COUNTER: Record<StallId, [string, number, number, number][]> = {
  building: [['nails', 0.8, -1.2, 0.3], ['nails', 0.82, -1.02, -0.2], ['building_plan', 0.78, 1.1, 1.8]],
  weapons: [['mosin9130', 0.78, -0.8, 0.06 + Math.PI / 2], ['colt', 0.8, 0.85, 0.5], ['ammo_45', 0.82, 1.12, 1.2], ['ammo_9mm', 0.76, 1.24, 0.4]],
  medical: [['bandage', 0.8, -1.2, 0.3], ['bandage', 0.74, -1.1, 1.1], ['rubbing_alcohol', 0.72, 1.2, 0.2], ['beans', 0.84, 1.02, 0.5]],
  clothing: [['leather_gloves', 0.8, -1.1, 1.9], ['binoculars', 0.78, 1.15, 1.2], ['compass', 0.84, 0.85, 0.4]],
};

/** what is painted over each shop: as the towns' own signs are, the word and what it means */
const SIGN: Record<StallId, [string, string, string]> = {
  building: ['СТРОЙТОВАРЫ', 'BUILDING SUPPLIES', '#6b2b1c'],
  weapons: ['ОРУЖИЕ', 'GUNS AND ROUNDS', '#2f3a2a'],
  medical: ['АПТЕКА', 'MEDICINE AND FOOD', '#1f4a3a'],
  clothing: ['ОДЕЖДА', 'CLOTHES AND GEAR', '#23405a'],
};
const BULB = new THREE.Color(1, 0.74, 0.42);

const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _p = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

/** every one of a model in a yard: each drawn whole or as its far copy by how far off it is, all of them in two draws a material */
class Lot {
  private sets: THREE.InstancedMesh[][] = [[], []];
  private at: THREE.Vector3[];
  private how = '';
  constructor(private kind: { near: number; gone: number }, private places: THREE.Matrix4[]) {
    this.at = places.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  }

  /** its models come: whole, and the far copy */
  fill(into: THREE.Object3D, models: THREE.Object3D[], round: THREE.Sphere, atmo: Atmosphere) {
    models.forEach((root, lod) => {
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        // (the generator's gauge is glass the light bends through, for which the game would draw the whole world twice)
        const glass = m.material as THREE.MeshPhysicalMaterial;
        if (glass.isMeshPhysicalMaterial && glass.transmission > 0) glass.transmission = 0;
        // (lit as the world is, and by its lamps: a model as it comes knows neither)
        atmo.register(glass);
        const all = new THREE.InstancedMesh(m.geometry, m.material, this.places.length);
        all.userData.own = m.matrixWorld.clone();
        all.castShadow = all.receiveShadow = true;
        all.boundingSphere = round;
        // (each piece asked about by itself, and for a shadow only where one of its own can be seen: by the whole yard's
        // ball the thirty-one pieces in sight were drawn into every one of the sun's maps, ninety-three draws, 2026-12-28)
        const ball = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere!), balls = this.places.map((at) => ball.clone().applyMatrix4(_m.multiplyMatrices(at, m.matrixWorld)));
        all.intersectsFrustum = (f) => {
          for (let i = 0; i < balls.length; i++) if (this.how[i] === String(lod) && f.intersectsSphere(balls[i]) && castsInto(f, balls[i].center, balls[i].radius)) return true;
          return false;
        };
        all.count = 0;
        all.visible = false;
        into.add(all);
        this.sets[lod].push(all);
      });
    });
    this.how = '';
  }

  update(eye: THREE.Vector3) {
    let how = '';
    for (const p of this.at) {
      const d = p.distanceTo(eye);
      how += d < this.kind.near ? '0' : d < this.kind.gone ? '1' : '-';
    }
    if (how === this.how) return;
    this.how = how;
    this.sets.forEach((set, lod) => {
      for (const all of set) {
        let n = 0;
        this.places.forEach((m, i) => how[i] === String(lod) && all.setMatrixAt(n++, _m.multiplyMatrices(m, all.userData.own as THREE.Matrix4)));
        all.count = n;
        all.visible = n > 0;
        all.instanceMatrix.needsUpdate = true;
      }
    });
  }
}

export class Outpost {
  /** the shop's own place: its foot, turned and leant as it stands */
  readonly shop = new THREE.Matrix4();
  /** the head of the lamp on its pole (lit with the street lamps) */
  readonly lamp = new THREE.Vector3();
  private group = new THREE.Group();
  private places = new Map<string, THREE.Matrix4[]>();
  private lots: Lot[] = [];
  private turn: number;
  private fire: Fire | null = null;
  private drum = new THREE.Vector3();
  private bulb = new THREE.Vector3();
  private asked = false;
  private inside = new THREE.Group();

  constructor(private h: OutpostHost, readonly spot: StallSpot) {
    this.turn = spot.rot + FACE_TURN;
    this.group.name = `outpost:${spot.id}`;
    // (its front foot on the ground, as people walk up to it: at the back it stands a little in the slope or clear of it,
    // where the container behind it hides that)
    this.shop.copy(this.seat({ id: SHOP.model, u: 0, v: 0 }, 1.45, 2.1, { lean: [0.045, 0.045], sink: 0.03 }, true));
    this.put(SHOP.model, this.shop);
    this.solid(this.shop, SHOP_SOLID, 'metal');
    // (a bulb before him and to one side: behind him, his face was the one dark thing in the shop)
    this.bulb.set(0.38, 2.27, 0.6).applyMatrix4(this.shop);
    this.put('pull_chain_light_socket', _m.makeTranslation(0.38, 2.55, 0.6).premultiply(this.shop));
    for (const p of YARDS[spot.id]) this.lay(p);
    this.group.updateMatrixWorld(true);
  }

  /** the height of the shop's floor where the trader stands */
  floor(): number {
    return _p.set(this.spot.at[0], this.spot.y, this.spot.at[2]).applyMatrix4(_n.copy(this.shop).invert()).setY(SHOP.floor).applyMatrix4(this.shop).y;
  }

  /**
   * Where a thing stands: on the ground under it, leant as the ground is as far as its kind may lean, and no part of its
   * foot clear of the ground. (`front`: the foot is judged along its +x side alone.)
   */
  private seat(p: Piece, hx: number, hz: number, k: Pick<Kind, 'lean' | 'sink'>, front = false): THREE.Matrix4 {
    const c0 = Math.cos(this.turn), s0 = Math.sin(this.turn), x = this.spot.x + p.u * c0 + p.v * s0, z = this.spot.z - p.u * s0 + p.v * c0;
    const th = this.turn + (p.turn ?? 0), c = Math.cos(th), s = Math.sin(th), g = (a: number, b: number) => this.h.ground(x + a * c + b * s, z - a * s + b * c);
    const f = [g(hx, hz), g(hx, -hz), g(-hx, hz), g(-hx, -hz)], clamp = THREE.MathUtils.clamp;
    const sx = clamp((f[0] + f[1] - f[2] - f[3]) / (4 * hx), -k.lean[0], k.lean[0]), sz = clamp((f[0] - f[1] + f[2] - f[3]) / (4 * hz), -k.lean[1], k.lean[1]);
    let y = Infinity;
    for (const a of front ? [1] : [-1, 0, 1]) for (const b of [-1, -0.5, 0, 0.5, 1]) y = Math.min(y, g(a * hx, b * hz) - a * hx * sx - b * hz * sz);
    _x.set(c, sx, -s).normalize();
    _z.set(s, sz, c).normalize();
    _y.crossVectors(_z, _x).normalize();
    _z.crossVectors(_x, _y);
    return new THREE.Matrix4().makeBasis(_x, _y, _z).setPosition(x, y - k.sink, z);
  }

  private put(id: string, at: THREE.Matrix4) {
    (this.places.get(id) ?? this.places.set(id, []).get(id)!).push(at.clone());
  }

  private solid(at: THREE.Matrix4, boxes: Box[], surface: Surface) {
    _q.setFromRotationMatrix(at);
    for (const [mid, half] of boxes) physics.addStaticQuat(physics.R.ColliderDesc.cuboid(...half), surface, _p.set(...mid).applyMatrix4(at), _q);
  }

  /** a thing of the yard set down, what lies on it, and what either stops */
  private lay(p: Piece) {
    const k = KINDS[p.id] ?? PLAIN, e = assets.manifest.models[p.id];
    if (!e?.min || !e.max) return;
    const half = e.max.map((v, i) => (v - e.min![i]) / 2), mid = e.max.map((v, i) => (v + e.min![i]) / 2);
    const at = this.seat(p, half[0] * 0.9, (p.lay ? half[1] : half[2]) * 0.9, k);
    if (p.lay) at.multiply(_m.makeTranslation(0, half[2], 0)).multiply(_n.makeRotationFromEuler(_e.set(...p.lay)));
    this.put(p.id, at);
    const box: Box[] = [[mid as THREE.Vector3Tuple, half.map((v) => v * 0.94) as THREE.Vector3Tuple]];
    if (k.solid !== null) this.solid(at, k.solid ?? box, k.surface);
    for (const [id, x, y, z, turn = 0] of p.on ?? []) {
      const on = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z).premultiply(at), o = KINDS[id] ?? PLAIN, m = assets.manifest.models[id];
      this.put(id, on);
      if (o.solid !== null && m?.min && m.max) this.solid(on, o.solid ?? [[m.max.map((v, i) => (v + m.min![i]) / 2) as THREE.Vector3Tuple, m.max.map((v, i) => ((v - m.min![i]) / 2) * 0.94) as THREE.Vector3Tuple]], o.surface);
    }
    if (p.id === 'cargo_container' && p.u < -3 && STACKED.includes(this.spot.id)) {
      const up = new THREE.Matrix4().makeRotationY(0.09).setPosition(0.1, e.max[1] - 0.02, 0.55).premultiply(at);
      this.put(p.id, up);
      this.solid(up, box, k.surface);
    }
    if (p.id === 'fire_drum') this.drum.set(0, 0.6, 0).applyMatrix4(at);
    if (p.id === 'lamp_pole') {
      _p.setFromMatrixPosition(at);
      this.lamp.copy(poleLamp({ x: _p.x, y: _p.y, z: _p.z, rot: this.turn + (p.turn ?? 0) }));
    }
  }

  private async load() {
    this.asked = true;
    const round = new THREE.Sphere(new THREE.Vector3(this.spot.x, this.spot.y + 3, this.spot.z), 16);
    this.h.scene.add(this.group);
    this.group.add(this.inside);
    void this.sign();
    this.cable();
    await Promise.all([...this.places].map(async ([id, places]) => {
      const models = await Promise.all([assets.model(id), assets.model(id, 1)]).catch(() => null);
      if (!models) return;
      const k = id === SHOP.model ? { near: 26, gone: 900 } : (KINDS[id] ?? PLAIN), lot = new Lot(k, places);
      lot.fill(this.group, models, round, this.h.atmo);
      this.lots.push(lot);
    }));
    await this.stock(round);
  }

  /** each frame. `eye`: where it is seen from; `night`: 0 day to 1 */
  update(eye: THREE.Vector3) {
    const off = _p.set(this.spot.x, this.spot.y, this.spot.z).distanceTo(eye);
    if (off > 900) return void (this.group.visible = false);
    if (!this.asked) void this.load();
    this.group.visible = true;
    this.inside.visible = off < 24;
    for (const l of this.lots) l.update(eye);
    // (burning by day too, and brighter: the shop faces away from the sun as often as not, and what is on its shelves is what people come to see)
    if (off < 70) this.h.glow(this.bulb, BULB, 0.75 - 0.35 * this.h.atmo.night, 7);
    // (the drum burns day and night: the warmth is for the trader)
    const fx = this.h.effects;
    if (off < 260 && fx && !this.fire) {
      this.fire = fx.fire.add(this.drum, { size: 0.42, turn: 0.4, smoke: 0.55, far: 2 });
      this.fire.strength = 0.85;
    } else if (off > 280 && this.fire) {
      fx?.fire.remove(this.fire);
      this.fire = null;
    }
  }

  // ---- what it sells, on the shelves

  /** two racks along the back wall, filled by hand (SHELVES), and a few things out on the counter */
  private async stock(round: THREE.Sphere) {
    const items = new ItemModels(this.h.atmo), id = this.spot.id, box = new THREE.Box3();
    /** a thing for sale as it lies on the ground; or, after an @, a model that only fills a shelf */
    const goods = new Map<string, Promise<{ group: THREE.Object3D; size: THREE.Vector3 } | null>>();
    const good = (what: string) => {
      const had = goods.get(what) ?? (what[0] === '@' ? assets.model(what.slice(1), 1).then((group) => ({ group, size: box.setFromObject(group).getSize(new THREE.Vector3()) })) : items.getFar(makeItem(what))).catch(() => null);
      goods.set(what, had);
      return had;
    };
    const lists = new Map<THREE.Object3D, THREE.Matrix4[]>(), hash = (n: number) => { const s = Math.sin(n * 127.1 + this.spot.x) * 43758.5453; return s - Math.floor(s); };
    const set = (group: THREE.Object3D, x: number, y: number, z: number, turn: number) => void (lists.get(group) ?? lists.set(group, []).get(group)!).push(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z).premultiply(this.shop));
    const racks = [-0.93, 0.93], heights = [1.84, 1.27, 0.74, 0.19];
    let n = 0;
    for (const [i, row] of SHELVES[id].entries()) {
      const rack = racks[i % 2], y = SHOP.floor + heights[i >> 1], laid: { g: NonNullable<Awaited<ReturnType<typeof good>>>; across: number; deep: number; up: number; wide: number; far: number; turned: boolean }[] = [];
      for (const [what, across, deep = 1, up = 1] of row) {
        const g = await good(what);
        if (!g) continue;
        // (narrow side to the front, but what is too long to go in that way lies along the shelf)
        const s = g.size, turned = Math.max(s.x, s.z) > 0.56 ? s.x > s.z : s.x < s.z;
        laid.push({ g, across, deep, up, turned, wide: turned ? s.x : s.z, far: turned ? s.z : s.x });
      }
      const full = laid.reduce((w, l) => w + l.across * (l.wide + 0.025), 0), gap = laid.length > 1 ? Math.min(0.16, Math.max(0.02, (1.68 - full) / (laid.length - 1))) : 0;
      let from = rack - (full + gap * (laid.length - 1)) / 2;
      for (const l of laid) {
        for (let a = 0; a < l.across; a++, from += l.wide + 0.025) for (let d = 0; d < l.deep; d++) {
          // (some of it is sold: the rows are not all as deep, nor the piles as high)
          const high = l.up - (hash(++n) < 0.4 ? Math.floor(hash(n + 0.5) * l.up) : 0);
          if (d < l.deep - 1 && hash(n + 0.2) < 0.12) continue;
          for (let u = 0; u < high; u++) set(l.g.group, SHOP.back + 0.31 + (d - (l.deep - 1) / 2) * (l.far + 0.015) + (hash(n + 0.3 + u) - 0.5) * 0.02, y + u * l.g.size.y, from + l.wide / 2, (l.turned ? Q : 0) + (hash(n + 0.7 + u) - 0.5) * (l.wide > 0.5 ? 0.04 : 0.14));
        }
        from += gap;
      }
    }
    for (const [what, x, z, turn] of COUNTER[id]) {
      const g = await good(what);
      if (g) set(g.group, x, SHOP.counter, z, turn);
    }
    const both = new Lot({ near: 9, gone: 60 }, racks.map((z) => new THREE.Matrix4().makeRotationY(Q).setPosition(SHOP.back + 0.31, SHOP.floor, z).premultiply(this.shop)));
    both.fill(this.inside, await Promise.all([assets.model('rack_wide'), assets.model('rack_wide', 1)]), round, this.h.atmo);
    this.lots.push(both);
    for (const [group, at] of lists) {
      const lot = new Lot({ near: 60, gone: 60 }, at);
      lot.fill(this.inside, [group], round, this.h.atmo);
      this.lots.push(lot);
    }
  }

  // ---- its sign, and the wire

  /** a paint of its own, lit as the world is */
  private lit<M extends THREE.Material>(m: M): M {
    this.h.atmo.register(m);
    return m;
  }

  /** a painted board bolted to the awning's lip */
  private async sign() {
    const [word, means, field] = SIGN[this.spot.id], W = 1024, H = 208, c = document.createElement('canvas'), g = (c.width = W, c.height = H, pen(c));
    g.fillStyle = field;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#d8d0ba';
    g.textAlign = 'center';
    g.font = '700 128px "Arial Narrow", Arial, sans-serif';
    g.fillText(word, W / 2, 122, W - 90);
    g.font = '600 44px "Arial Narrow", Arial, sans-serif';
    g.letterSpacing = '8px';
    g.fillText(means, W / 2, 180, W - 120);
    g.strokeStyle = '#d8d0ba';
    g.lineWidth = 5;
    g.strokeRect(13, 13, W - 26, H - 26);
    // (years of weather on the paint: gone in flakes, more at the edges, and run with rust below the bolts)
    // (each whole place's number is worked out once and kept: seven million sines, and a third of a second of the menu, before)
    const px = g.getImageData(0, 0, W, H), told = new Float64Array(352 * 72).fill(-1);
    const hash = (x: number, y: number) => { const k = y * 352 + x; if (told[k] >= 0) return told[k]; const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return (told[k] = s - Math.floor(s)); };
    const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, k = y - j, u = f * f * (3 - 2 * f), v = k * k * (3 - 2 * k); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!x && y % 6 === 0) await breathe(true);
      const o = (y * W + x) * 4, edge = Math.min(x, y, W - 1 - x, H - 1 - y) / 40, flake = noise(x / 26, y / 15) * 0.5 + noise(x / 9, y / 7) * 0.3 + noise(x / 3, y / 3) * 0.2;
      const kept = THREE.MathUtils.smoothstep(flake + Math.min(1, edge) * 0.16, 0.33, 0.43), grime = 0.72 + 0.28 * noise(x / 90, y / 30), run = [60, W - 60].reduce((k, b) => k + Math.max(0, 1 - Math.abs(x - b + (noise(3, y / 18) - 0.5) * 9) / 9) * (y > 30 ? Math.max(0, 1 - y / H) : 0), 0) * 0.6;
      px.data[o] = px.data[o] * grime * (1 - run) + 96 * run;
      px.data[o + 1] = px.data[o + 1] * grime * (1 - run) + 52 * run;
      px.data[o + 2] = px.data[o + 2] * grime * (1 - run) + 28 * run;
      px.data[o + 3] = 255 * kept * (0.94 - 0.12 * noise(x / 40, y / 40));
    }
    g.putImageData(px, 0, 0);
    const paint = new THREE.CanvasTexture(c);
    paint.colorSpace = THREE.SRGBColorSpace;
    paint.anisotropy = 8;
    const t = assets.pbr('metal_plate_02'), long = 2.8, high = 0.57, board = new THREE.BoxGeometry(0.03, high, long);
    const tin = this.lit(new THREE.MeshStandardMaterial({ name: 'sign', map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, metalnessMap: t.armMap, metalness: 0.6, color: 0x8d8378 }));
    const coat = this.lit(new THREE.MeshStandardMaterial({ name: 'sign paint', map: paint, transparent: true, roughness: 0.78, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const back = new THREE.Mesh(board, tin), front = new THREE.Mesh(new THREE.PlaneGeometry(long - 0.02, high - 0.02).rotateY(Q), coat);
    front.position.x = 0.017;
    back.add(front);
    back.castShadow = back.receiveShadow = front.receiveShadow = true;
    // (leant forward a little, as it is read from below)
    back.applyMatrix4(_m.makeTranslation(SHOP.lip[0] + 0.03, SHOP.lip[1] + 0.17, 0).multiply(_n.makeRotationZ(-0.06)).premultiply(this.shop));
    this.group.add(back);
  }

  /** the wire from the generator over the ground, up the shop's wall and in under the roof */
  private cable() {
    const gen = this.places.get('portable_generator')?.[0];
    if (!gen) return;
    const wall = (x: number, y: number, out: number) => new THREE.Vector3(x, y, -2.1 - out).applyMatrix4(this.shop), a = new THREE.Vector3(0.3, 0.3, 0.27).applyMatrix4(gen), foot = wall(-1.1, 0.3, 0.05);
    const lie = (k: number, side: number) => { const p = a.clone().lerp(foot, k); p.x += side * 0.12; p.z += side * 0.1; p.y = this.h.ground(p.x, p.z) + 0.014; return p; };
    const way = new THREE.CatmullRomCurve3([a, lie(0.15, 0.8), lie(0.45, -0.7), lie(0.75, 0.9), foot, wall(-1.12, 1.2, 0.02), wall(-1.08, 2.2, 0.02), wall(-1.1, 2.62, 0.02), wall(-1.1, 2.73, -0.2)], false, 'centripetal');
    const wire = new THREE.Mesh(new THREE.TubeGeometry(way, 70, 0.011, 5), this.lit(new THREE.MeshStandardMaterial({ name: 'cable', color: 0x15130f, roughness: 0.75, metalness: 0 })));
    wire.castShadow = wire.receiveShadow = true;
    this.group.add(wire);
  }
}
