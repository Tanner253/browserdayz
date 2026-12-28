// Instanced vegetation + scatter props with distance LODs, dithered transitions,
// baked tree impostors for the far field, and physics colliders.

import { CANYON_ROCK_TINT } from './ground';
import * as THREE from 'three';
import { BED, dressBeds } from './beds';
import type RAPIER from '@dimforge/rapier3d-compat';
import { CONTAINER, containerShell, paintBlue } from './buildings';
import { isSearchable } from '../sim/storage';
import { spotKey } from './bunker';
import { assets, type TreeEntry } from '../core/assets';
import { physics, type Surface, GLASS_GROUPS } from '../core/physics';
import { netMet, type Net } from '../core/solid-later';
import { boundsOf, extractParts, groundParts, joinByPaint, type MeshPart } from '../core/gltf-utils';
import { antiFirefly, type Atmosphere } from './atmosphere';
import { hungThings } from './house/hung';
import { foliagePatch, setLodFade, wind } from './foliage';
import { blendPatch } from './rock-blend';
import { SEAT, footOf, groundLine, seat, seatKind } from './seat';
import { heightAt, onWorld, type Instance, type World } from './worldgen';
import { LodSet, footY, sets as lodSets, turnOf } from './lod-set';
import { HANDOVER, Impostors } from './tree-cards';
import { landAt, treesBeyond } from './beyond';
import { BARREL } from '../sim/barrels';
import { CRATE_SPECS, HUNG } from '../sim/crates';
import { QUICK } from '../core/quick';
import { breathe } from '../core/breathe';
import { FIRE } from '../sim/fires';
import { rockOf } from '../sim/gather';
import { RockRef, TreeRef } from './felling';

/**
 * Some Poly Haven files ship several versions of a prop side by side (a clean and a
 * rusty trash can, crate A and crate B). Kinds written as "id@n" pick one version.
 */
const VARIANTS: Record<string, ((node: string) => boolean)[]> = {
  metal_trash_can: [(n) => !n.includes('rust'), (n) => n.includes('rust')],
  old_military_crate: [(n) => /_a$/.test(n), (n) => /_b$/.test(n)],
  // (its leaves are doors, hung by src/world/buildings.ts)
  container_shell: [(n) => containerShell(n), (n) => containerShell(n)],
};

/** how high a bed is to stand on: the top of its mattress (see src/world/beds.ts) */
const BED_TOP = 0.6;
/** what has air under it, and how thick its top is, metres: a round goes through the block and stops at that (nothing searched: what is opened is aimed at by its block) */
const GAPPY: Record<string, number> = { WoodenTable_01: 0.07, painted_wooden_table: 0.07, steel_table: 0.06, autopsy_table: 0.08, lab_table: 0.08, old_bed_frame: 0.24 };
/** props that block movement and bullets: surface type + footprint shrink factor */
/** stood by its post, not by the middle of its box, and no wider to walk into than that is, metres (its arms are over one's head) */
const POST: Record<string, number> = { lamp_pole: 0.2 };
const SOLID: Record<string, [Surface, number]> = {
  card_reader: ['metal', 0.9],
  valve_stand: ['metal', 0.7],
  breaker_box: ['metal', 0.85],
  ore_cart: ['metal', 0.92],
  // (Kamenka's barricades and yards)
  zil_wreck: ['metal', 0.9], pirozhok_wreck: ['metal', 0.92], tractor_wreck: ['metal', 0.8], junk_heap: ['metal', 0.7], candle_stand: ['metal', 0.5], coat_stand: ['wood', 0.5], engine_stand: ['metal', 0.86], tool_cart: ['metal', 0.9], portable_welding_cart: ['metal', 0.8], barrel_stove: ['metal', 0.9], vintage_grandfather_clock_01: ['wood', 0.9], plastic_crate_02: ['wood', 0.95], plastic_crate_03: ['wood', 0.95], street_bench: ['wood', 0.92], sandbag_wall: ['dirt', 0.9], fire_drum: ['metal', 0.9], trade_kiosk: ['metal', 0.95],
  tree_stump_01: ['wood', 0.8],
  dead_tree_trunk: ['wood', 0.8],
  Barrel_01: ['metal', 0.9],
  barrel_03: ['metal', 0.9],
  wooden_crate_01: ['wood', 0.95],
  cardboard_box_01: ['cloth', 0.9],
  metal_trash_can: ['metal', 0.9],
  utility_box_01: ['metal', 0.95],
  covered_car: ['metal', 0.92],
  // (the jeep that lies on its roof in the cleft under the bridge: see LOOP in the generator)
  uaz_469: ['metal', 0.86],
  concrete_road_barrier: ['concrete', 0.95],
  crate_big: ['wood', 0.98],
  // (the sawmills' logs and the houses' split wood, stacked as high as a chest; the picket fences of the front gardens)
  timber_stack: ['wood', 0.94],
  firewood_stack: ['wood', 0.96],
  fence_white: ['wood', 1],
  fence_grey: ['wood', 1],
  wooden_military_crate: ['wood', 0.95],
  old_military_crate: ['wood', 0.95],
  weapons_case: ['metal', 0.95],
  stone_fire_pit: ['rock', 0.85],
  street_lamp_01: ['metal', 0.25],
  lamp_pole: ['wood', 1],
  old_bed_frame: ['metal', 0.95],
  WoodenTable_01: ['wood', 0.95],
  painted_wooden_table: ['wood', 0.95],
  Shelf_01: ['wood', 0.95],
  steel_frame_shelves_01: ['metal', 0.95],
  wooden_bookshelf_worn: ['wood', 0.95],
  painted_wooden_cabinet: ['wood', 0.95],
  scandinavian_masonry_heater: ['metal', 0.9],
  metal_office_desk: ['metal', 0.95],
  electric_stove: ['metal', 0.95],
  Television_01: ['metal', 0.9],
  bunker_terminal: ['metal', 0.92],
  bunker_machine: ['metal', 0.95],
  bunker_pipe: ['metal', 0.7],
  bunker_pipes: ['metal', 0.95],
  // (the hospital's, 2026-10-11: what stands on a floor and is big enough to be walked into)
  hospital_desk: ['wood', 0.96],
  hospital_bench: ['metal', 0.92],
  water_cooler: ['metal', 0.9],
  ward_curtain: ['cloth', 0.9],
  screen_curtain: ['cloth', 0.9],
  ventilator: ['metal', 0.7],
  computer_cart: ['metal', 0.8],
  body_lockers: ['metal', 0.98],
  autopsy_table: ['metal', 0.92],
  steel_table: ['metal', 0.92],
  lab_table: ['metal', 0.92],
  surgical_trolley: ['metal', 0.85],
  med_cabinet: ['metal', 0.95],
  // (2026-10-13: the steel locker and the two racks the owner brought in)
  steel_locker: ['metal', 0.98],
  gun_rack: ['metal', 0.98],
  rack_small: ['metal', 0.95],
  rack_wide: ['metal', 0.95],
  lab_counter: ['concrete', 0.95],
  // (2026-10-19, what the west's rooms were dressed with)
  painted_wooden_bench: ['wood', 0.95],
  painted_wooden_nightstand: ['wood', 0.95],
  painted_wooden_shelves: ['wood', 0.95],
  sofa_02: ['cloth', 0.95],
  med_sink: ['metal', 0.9],
  mop_bucket: ['metal', 0.6],
};

/** what a round goes through (2026-10-12: "the curtains and thin stuff needs to be wallbangable"): cloth on a frame */
const THIN = new Set(['ward_curtain', 'screen_curtain']);
/**
 * Things whose solid part is not the whole of their model's box: how much of its depth is (the model's own z). The
 * cold chambers are a face and what is behind it; before the face a door lies on the floor, a door's length out,
 * and the box of the whole model stopped a body that far from the face. (And what does not stand about its own middle:
 * the shelves' foot is their back, the sofa's lies back from it.)
 */
const SOLID_DEPTH: Record<string, [number, number]> = { body_lockers: [-1.5, 0.47], painted_wooden_shelves: [0, 0.37], sofa_02: [-0.48, 0.34] };

const _turn = new THREE.Quaternion();
/** degrees the view the far trees and the cards are kept for reaches past the eye's on each side (see Vegetation.update) */
const VIEW_SPARE = 10;
/**
 * What stands on wheels lies to the ground under them. (Set down level on a slope a car had one end in the
 * bank and a wheel at the other a foot in the air: four of the eleven that stand out of doors.)
 */
const ON_ITS_WHEELS = new Set(['covered_car']);

/** how a thing `hx` by `hz` (half its width and length, its own measure) lies on the ground at its four sides */
function leanOn(world: World, it: Instance, hx: number, hz: number): [number, number, number] | undefined {
  // (only what was put on the ground: a car on a floor stays as the floor is)
  if (Math.abs(it.y - heightAt(world.heights, it.x, it.z)) > 0.05) return undefined;
  const c = Math.cos(it.rot), s = Math.sin(it.rot);
  const at = (lx: number, lz: number) => heightAt(world.heights, it.x + lx * c + lz * s, it.z - lx * s + lz * c);
  const wx = hx * it.scale * 0.8, wz = hz * it.scale * 0.8;
  const f = at(0, wz), b = at(0, -wz), l = at(-wx, 0), r = at(wx, 0);
  const nose = -Math.atan2(f - b, 2 * wz), roll = Math.atan2(r - l, 2 * wx);
  // Ground is not a plane: laid to its four sides, one wheel may still be a hand's breadth clear of a hollow. It
  // is let down until the highest of the four is on the ground (the others are then a little in it, as a weight is).
  let y = (f + b + l + r) / 4, clear = 0;
  for (const [cx, cz] of [[wx, wz * 0.78], [wx, -wz * 0.78], [-wx, wz * 0.78], [-wx, -wz * 0.78]]) clear = Math.max(clear, y + cx * Math.sin(roll) - cz * Math.sin(nose) - at(cx, cz));
  y -= clear;
  return [nose, roll, y];
}
/** every point of a thing's pieces, one after another: what its foot is told from (src/world/seat.ts) */
function pointsOf(parts: { geometry: THREE.BufferGeometry }[]): Float32Array {
  const all = parts.map((p) => p.geometry.getAttribute('position').array as Float32Array);
  const out = new Float32Array(all.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of all) { out.set(a, o); o += a.length; }
  return out;
}

// ------------------------------------------------------------------ system

/** A fuel drum (see src/sim/barrels.ts): the red barrel that goes up when a bullet finds it. */
export class Barrel {
  /** false from going up until a new one is stood in its place */
  there = true;
  collider!: RAPIER.Collider;

  /** @param i its number: the same drum has the same one in every game and on the server */
  constructor(readonly i: number, readonly x: number, readonly y: number, readonly z: number, private set: LodSet) {}

  setThere(on: boolean) {
    this.there = on;
    this.set.show(this.i, on);
    this.collider.setEnabled(on);
  }
}

/** how far from the village's middle the menu's view reaches with things in it one could tell apart, metres (they are drawn to 140 of the eye, and its eye goes round the village) */
const MENU_SEES = 420;

/**
 * A crown's shade with gaps in it, so that sun falls through a wood onto its floor in patches (2026-12-27: under the new
 * sky's lower sun the crowns closed over it, and the floor of the woods was one even dusk). Whole sprays are left out,
 * those that hang together, as a crown opens between its boughs: gaps the size of a leaf are lost in a shadow map.
 */
function gapped(g: THREE.BufferGeometry, size = 2.2, share = 0.62) {
  const index = g.index, pos = g.getAttribute('position');
  if (!index) return g;
  // (the sprays: triangles that share a corner)
  const of = Int32Array.from({ length: pos.count }, (_, i) => i);
  const root = (i: number) => {
    while (of[i] !== i) i = of[i] = of[of[i]];
    return i;
  };
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i));
    of[root(index.getX(i + 1))] = a;
    of[root(index.getX(i + 2))] = a;
  }
  const hash = (x: number, y: number, z: number) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const keep: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const r = root(index.getX(i));
    if (hash(Math.floor(pos.getX(r) / size), Math.floor(pos.getY(r) / size), Math.floor(pos.getZ(r) / size)) >= share) keep.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const out = g.clone();
  out.setIndex(keep);
  return out;
}

export class Vegetation {
  private sets: LodSet[] = [];
  /** trees and bushes: the range of the full-detail model, which the foliage option scales */
  private detail: { set: LodSet; full: { value: THREE.Vector4 }[]; simple: { value: THREE.Vector4 }[]; base: [number, number]; mid: [number, number] }[] = [];
  private impostors = new Impostors();
  private frustum = new THREE.Frustum();
  private projView = new THREE.Matrix4();
  /** crate props (with their colliders) that the game turns into searchable containers */
  crates: { kind: string; x: number; y: number; z: number; rot: number; collider: RAPIER.Collider }[] = [];
  /** what stops a body, for each solid thing stood in the world: by where it stands (see spotKey) */
  readonly solidAt = new Map<string, RAPIER.Collider>();
  /** the fuel drums, by number */
  barrels: Barrel[] = [];

  /** `heightTex`: the terrain's heights as it draws them, for the desert's rocks to fade into the ground (src/world/rock-blend.ts) */
  constructor(private world: World, private atmo: Atmosphere, private heightTex?: THREE.Texture) {}

  private barkTextures(type: 'pine' | 'birch' | 'oak') {
    if (type === 'birch') {
      return {
        map: assets.texture('assets/trees/birch_color.webp', { srgb: true, repeat: true }),
        normalMap: assets.texture('assets/trees/birch_normal.webp', { repeat: true }),
        roughnessMap: assets.texture('assets/trees/birch_roughness.webp', { repeat: true }),
        aoMap: assets.texture('assets/trees/birch_ao.webp', { repeat: true }),
      };
    }
    const set = assets.pbr(type === 'pine' ? 'pine_bark' : 'bark_brown_02');
    return { map: set.map, normalMap: set.normalMap, roughnessMap: set.armMap, aoMap: set.armMap };
  }

  private treeMaterials(entry: TreeEntry, withCsm: boolean, sway: number) {
    const barkT = this.barkTextures(entry.bark);
    const bark = new THREE.MeshStandardMaterial({ ...barkT, roughness: 1, metalness: 0, color: entry.bark === 'birch' ? 0xe8e6e0 : 0xb8aea0 });
    const leafTex = assets.texture(`assets/trees/leaf_${entry.leaf}.webp`, { srgb: true });
    const leafTint = entry.leaf === 'pine' ? 0xa4b68a : entry.leaf === 'aspen' ? 0xa8b88a : 0x9aab80;
    const leaves = new THREE.MeshStandardMaterial({
      map: leafTex,
      color: leafTint,
      alphaTest: Math.max(0.35, entry.alphaTest),
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0,
      alphaToCoverage: true,
    });
    const crown: [number, number, number, number] = [entry.center[0], entry.center[1], entry.center[2], entry.radius];
    const barkP = foliagePatch({ height: entry.height, sway: sway * 0.6, snow: 'solid', foot: [SEAT.tree.more, SEAT.tree.drift], crown, of: entry.bark });
    const leafP = foliagePatch({
      height: entry.height,
      sway,
      snow: 'leaf',
      crown,
      of: entry.leaf,
      flutter: entry.leaf === 'pine' ? 0.012 : 0.03,
      translucency: entry.leaf === 'pine' ? 0.6 : 0.42,
      sunDir: this.atmo.sunDir,
      sunColor: this.atmo.sunColor,
    });
    if (withCsm) {
      this.atmo.register(bark, barkP.patch, 'bark');
      this.atmo.register(leaves, leafP.patch, 'leaves');
    } else {
      // (The light that comes through a leaf is told the hour by a number every lit thing is handed when it is
      // registered. These two are not registered: they are what a tree is photographed in for its far-off card.
      // Without that number the leaves' shader did not compile, nothing of them was drawn, and every tree past
      // the handover was a card of bare branches. The card is a picture of the tree at noon: the number is one.)
      const noon = (sh: Parameters<THREE.Material['onBeforeCompile']>[0]) => {
        sh.uniforms.uDaylight = { value: 1 };
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDaylight;');
      };
      bark.onBeforeCompile = (sh) => { noon(sh); barkP.patch(sh); antiFirefly(sh); };
      leaves.onBeforeCompile = (sh) => { noon(sh); leafP.patch(sh); antiFirefly(sh); };
      bark.customProgramCacheKey = () => 'bake-bark';
      leaves.customProgramCacheKey = () => 'bake-leaves';
    }
    return { bark, leaves, barkLod: barkP.lod, leafLod: leafP.lod };
  }

  async build(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    const byKind = new Map<string, Instance[]>();
    const add = (list: Instance[]) => {
      for (const it of list) {
        if (!byKind.has(it.kind)) byKind.set(it.kind, []);
        byKind.get(it.kind)!.push(it);
      }
    };
    add(this.world.trees);
    // (and past the map's edge, src/world/beyond.ts: models as far as one is seen from inside it, cards the rest of the way)
    const beyond = treesBeyond(this.world, 900);
    add(beyond.filter((t) => onWorld(t.x, t.z, -110)));
    add(this.world.rocks);
    // (every bed as it is drawn: its bedding, or a wooden bed or a cot in its place)
    const beds = dressBeds(this.world, this.world.props);
    add(beds.props);
    add(hungThings);
    // (each tree and rock by its number in the world's lists: the server says which was felled or struck by it)
    const treeNo = new Map(this.world.trees.map((t, i) => [t, i]));
    const rockNo = new Map(this.world.rocks.map((r, i) => [r, i]));
    /** the ground that is seen: what a thing set down on it is seated in (src/world/seat.ts) */
    const ground = (x: number, z: number) => landAt(this.world.surface, x, z);

    // ---- trees
    const treeKinds = Object.keys(assets.trees);
    const loaded = await Promise.all(
      treeKinds.map(async (k) => {
        const e = assets.trees[k];
        const [g0, g1] = await Promise.all([assets.loadGLTF(e.url), assets.loadGLTF(e.lod1)]);
        return { k, e, g0, g1 };
      }),
    );
    const bakeKinds: { name: string; parts: MeshPart[]; entry: TreeEntry }[] = [];
    for (const { k, e, g0, g1 } of loaded) {
      const isBush = k.startsWith('bush');
      const sway = isBush ? 0.05 : e.height * 0.012;
      const geo = (g: typeof g0, name: string) => extractParts(g.scene, (n) => n === name)[0].geometry;
      const lod0 = { bark: geo(g0, 'bark'), leaves: geo(g0, 'leaves') };
      const lod1 = { bark: geo(g1, 'bark'), leaves: geo(g1, 'leaves') };
      // (what its shadow is drawn with: an eighth of the leaves, see gen-trees.mjs)
      const shade = { bark: geo(g1, 'shade_bark'), leaves: isBush ? geo(g1, 'shade_leaves') : gapped(geo(g1, 'shade_leaves')) };
      for (const g of [lod0.bark, lod0.leaves, lod1.bark, lod1.leaves, shade.bark, shade.leaves]) g.computeBoundingSphere();

      const m0 = this.treeMaterials(e, true, sway);
      const m1 = this.treeMaterials(e, true, sway);
      const instances = byKind.get(k) ?? [];
      // SEATED IN THE GROUND (src/world/seat.ts): by the ring its trunk ends in, on the lowest ground under that
      // ring and a hand more. ("trees sometimes dont sit inthe ground properly when on a steep angle": a trunk
      // stood by the ground at its middle hung its open end out of the hillside on the low side.)
      const trunk = footOf(lod0.bark.getAttribute('position').array as Float32Array, 0, true);
      for (const t of instances) t.lean = seat(ground, t, trunk, SEAT.tree);
      const set = new LodSet(instances, { cullRadius: Math.max(e.radius, e.height) * 0.8, shadowRadius: 34 }, k);
      // full-detail model up close, the simpler one beyond; a tree is then handed over to its
      // baked card (a bush has none, and is simply gone past 110 m)
      // (each over a long stretch, so that it melts and does not switch: over five metres a man at a run saw every tree of a
      // wood change before him. The owner, 2026-12-27: "the trees are changing too many times as i approach them")
      const base: [number, number] = isBush ? [26, 46] : [32, 56];
      const out: [number, number] = isBush ? [85, 125] : [115, 130];
      const mid = isBush ? out : HANDOVER;
      setLodFade(m0.barkLod, null, base);
      setLodFade(m0.leafLod, null, base);
      setLodFade(m1.barkLod, base, mid);
      setLodFade(m1.leafLod, base, mid);
      const simple = [{ geometry: lod1.bark, material: m1.bark }, { geometry: lod1.leaves, material: m1.leaves }];
      // Shadows come from a model of their own, drawn into the shadow maps and nowhere else: from the foot of the tree
      // out to 130 m, well past where a tree has become its card, so the ground under a far wood stays shaded.
      set.addLevel(scene, [{ geometry: lod0.bark, material: m0.bark }, { geometry: lod0.leaves, material: m0.leaves }], 0, 0, base[0], base[1], false);
      set.addLevel(scene, simple, base[0], base[1], mid[0], mid[1], false);
      set.addLevel(scene, [{ geometry: shade.bark, material: m1.bark }, { geometry: shade.leaves, material: m1.leaves }], 0, 0, out[0], out[1], true, true);
      this.detail.push({ set, full: [m0.barkLod, m0.leafLod], simple: [m1.barkLod, m1.leafLod], base, mid });
      if (!isBush) {
        const bm = this.treeMaterials(e, false, 0);
        bakeKinds.push({ name: k, parts: [{ name: 'bark', geometry: lod0.bark, material: bm.bark }, { name: 'leaves', geometry: lod0.leaves, material: bm.leaves }], entry: e });
        this.kinds.set(k, { lod0, entry: e, sway, fall: null });
        // trunk colliders (a blow that lands on one is told which tree it was: felled for its logs, src/sim/gather.ts)
        instances.forEach((t, n) => {
          // (one young pine is measured across its lowest boughs, not its trunk: without the cap
          // every one of them stood inside an unseen pillar four metres across)
          const r = Math.max(0.12, Math.min(e.trunkRadius, 0.5) * t.scale * 0.9);
          const h = Math.min(8, e.height * t.scale * 0.5);
          const no = treeNo.get(t);
          if (no === undefined) return;
          const col = physics.addStatic(physics.R.ColliderDesc.cylinder(h / 2, r), 'wood', { x: t.x, y: footY(t) + h / 2, z: t.z }, 0, new TreeRef(no));
          this.treeAt.set(no, { set, n, col });
        });
      }
      this.sets.push(set);
    }

    // (their far cards' shaders asked for now, and the cards made last: see Impostors.ask)
    this.impostors.ask(renderer, this.atmo, bakeKinds);

    // ---- rocks and scatter props from Poly Haven
    const propKinds = [...byKind.keys()].filter((k) => !assets.trees[k]);
    const groups = new Map<string, string[]>(); // model id -> kinds
    for (const k of propKinds) {
      const id = k.split(/[#@]/)[0];
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id)!.push(k);
    }
    const stand = async ([id, kinds]: [string, string[]]) => {
        const entry = assets.manifest.models[id];
        const [s0, s1] = await Promise.all([assets.model(id, 0), entry.lods.length ? assets.model(id, 1) : Promise.resolve(null)]);
        for (const kind of kinds) {
          if (this.begun) await breathe();
          const sub = kind.includes('#') ? Number(kind.split('#')[1]) : -1;
          const variant = kind.includes('@') ? VARIANTS[id]?.[Number(kind.split('@')[1])] : undefined;
          const pick = (scene: THREE.Group, whole = false) => {
            if (variant) return extractParts(scene, variant);
            // (A thing with doors that swing, or a lid, is drawn here without them: they are hung and turned by
            // src/game/lockers.ts. Its lighter copy for far off is drawn `whole`, lid and all: nothing swings there.)
            if (sub < 0) return extractParts(scene, HUNG[id] && !whole ? (n) => !HUNG[id].leaf.test(n) : undefined);
            const name = scene.children[sub % scene.children.length].name;
            return extractParts(scene, (n) => n === name);
          };
          const p0 = pick(s0);
          // (the other container of the two: the same shell, in the blue of the other half of its picture; far off too)
          if (this.begun) await breathe();
          const far = s1 ? pick(s1, true) : null;
          if (kind === CONTAINER.blue) for (const p of [...p0, ...(far ?? [])]) paintBlue(p.geometry);
          // (how far under its own ground line the model goes: what it was made to have in the earth)
          const asMade = boundsOf(p0), own = Math.max(0, -asMade.min.y), middle = asMade.getCenter(new THREE.Vector3());
          if (this.begun) await breathe();
          const box = groundParts(p0);
          if (POST[id]) p0.forEach((p) => p.geometry.translate(middle.x, 0, middle.z));
          const p1 = far;
          if (p1) {
            // align LOD1 to the same origin as LOD0
            const b1 = new THREE.Box3();
            p1.forEach((p) => { p.geometry.computeBoundingBox(); b1.union(p.geometry.boundingBox!); });
            const c1 = b1.getCenter(new THREE.Vector3());
            if (!POST[id]) p1.forEach((p) => p.geometry.translate(-c1.x, -b1.min.y, -c1.z));
          }
          const instances = byKind.get(kind)!;
          const size = box.getSize(new THREE.Vector3());
          if (POST[id]) size.x = size.z = POST[id];
          // (and the desert's scanned rocks: coast-kit's Namaqualand boulders and cliffs, progress/map3/kit/hookup.md)
          const isRock = id.startsWith('rock') || id.startsWith('boulder') || id.startsWith('namaqualand') || id.startsWith('mountainside');
          const isFern = id.startsWith('fern') || id.startsWith('dry_branches');
          if (ON_ITS_WHEELS.has(id)) for (const it of instances) it.lean = leanOn(this.world, it, size.x / 2, size.z / 2);
          // SEATED IN THE GROUND (src/world/seat.ts): a stone, a stump and a fallen trunk are laid to the ground under
          // them, let down until all of their foot is in it and sunk by what is their kind's own. ("the tree stumps
          // all around the castle look terrible and dont blend in with the ground at all. Same with some of the
          // boulders around.") What stops a body at each, below, is turned and let down with it.
          if (this.begun) await breathe();
          const how = seatKind(id), foot = how ? footOf(pointsOf(p0), own) : null;
          if (how && foot) for (const it of instances) it.lean = seat(ground, it, foot, SEAT[how]);
          const set = new LodSet(id === BED ? instances.filter((it) => !beds.bare.has(it)) : instances, { cullRadius: Math.max(size.x, size.y, size.z), shadowRadius: 20 }, kind);
          // (drawn a paint at a time, not a piece at a time: see joinByPaint. What it is solid as, below, is still its pieces.)
          const desertRock = id.startsWith('namaqualand') || id.startsWith('mountainside');
          // (and they fade into the ground under them, its scree and the canyon's rock, as the pass's walls and the
          // outcrops do; their foot not painted damp and dark as well: that stacked a dark band on the ground's picture,
          // and the desert is dry)
          const blend = desertRock && this.heightTex ? blendPatch(this.heightTex, 'grit') : null;
          const mats = (parts: MeshPart[], fadeIn: [number, number] | null, fadeOut: [number, number] | null) =>
            joinByPaint(parts).map((p) => {
              const m = (p.material as THREE.MeshStandardMaterial).clone();
              // (glass that lets light through, as its maker drew it for a studio (the generator's dials, 2026-10-23):
              // with the props' patch its shader did not build, the camera's matrix declared twice. A pane seen through.)
              const glass = m as THREE.MeshPhysicalMaterial;
              if (glass.isMeshPhysicalMaterial && glass.transmission > 0) {
                glass.transmission = 0;
                glass.transparent = true;
                glass.opacity = Math.min(glass.opacity, 0.35);
              }
              // (the canyon country's rocks washed with its beds' red: src/world/ground.ts)
              if (desertRock) m.color.multiply(new THREE.Color(...CANYON_ROCK_TINT));
              if (isFern) {
                m.side = THREE.DoubleSide;
                m.alphaToCoverage = true;
              }
              // (snow lies on a fern and on a rock that stand above the snow line. Not on the other things stood about
              // the world: many of those are indoors, and a bed is not snowed on.)
              // (And on whatever is seated in the ground, a stump and a fallen trunk with the rocks: they lie out
              // of doors and nowhere else. Those are painted where they meet the ground too: see `foot` there.)
              const fp = foliagePatch(isFern ? { height: 1, sway: 0.05, flutter: 0.01, translucency: 0.25, sunDir: this.atmo.sunDir, sunColor: this.atmo.sunColor, snow: 'leaf' } : how && foot && !blend ? { snow: 'solid', icyRock: how === 'rock', foot: [groundLine(foot, SEAT[how]), SEAT[how].drift] } : blend ? {} : { wear: id });
              setLodFade(fp.lod, fadeIn, fadeOut);
              if (blend) this.atmo.register(m, (sh) => { fp.patch(sh); blend.patch(sh); }, `prop+${blend.key}`);
              else this.atmo.register(m, fp.patch, `${isFern ? 'fern' : how ? 'rock' : 'prop'}`);
              return { geometry: p.geometry, material: m as THREE.Material };
            });
          // Full detail up close, the far version (a few hundred triangles) beyond. How soon
          // depends on how big the thing is: a crate can swap at 18 m, a car not before 60.
          const biggest = instances.reduce((a, it) => Math.max(a, it.scale), 0) || 1;
          const swap = THREE.MathUtils.clamp(Math.max(size.x, size.y, size.z) * biggest * 20, 18, 60);
          const fade: [number, number] = [swap, swap + Math.max(7, swap * 0.45)];
          const out: [number, number] = isRock || id === CONTAINER.id ? [330, 350] : isFern ? [48, 76] : [110, 145];
          if (id === FIRE.kind) {
            // (A fireplace is not drawn here: the ring that stands there, cold or alight, is the fires' own to draw,
            // src/game/fires.ts. It is in the world for where it is, and for what stops a body there, below.)
          } else if (p1) {
            set.addLevel(scene, mats(p0, null, fade), 0, 0, fade[0], fade[1], !isFern);
            set.addLevel(scene, mats(p1, fade, out), fade[0], fade[1], out[0], out[1], !isFern);
          } else {
            set.addLevel(scene, mats(p0, null, out), 0, 0, out[0], out[1], !isFern);
          }
          this.sets.push(set);

          // colliders
          if (isRock) {
            const src = (p1 ?? p0)[0].geometry;
            const posAttr = src.getAttribute('position');
            const idxAttr = src.getIndex();
            const far = src.boundingSphere ?? (src.computeBoundingSphere(), src.boundingSphere!), reach = far.center.length() + far.radius;
            // (its points and triangles, read out of the model once for all its copies, when the first is wanted)
            let net: Net | null = null;
            const netOf = () => {
              if (net) return net;
              const at = new Float64Array(posAttr.count * 3), index = idxAttr ? new Uint32Array(idxAttr.array) : new Uint32Array(posAttr.count).map((_, i) => i);
              for (let v = 0; v < posAttr.count; v++) {
                at[v * 3] = posAttr.getX(v);
                at[v * 3 + 1] = posAttr.getY(v);
                at[v * 3 + 2] = posAttr.getZ(v);
              }
              return (net = { at, index });
            };
            for (const it of instances) {
              if (it.scale * size.y < 0.35) continue;
              // (made solid when somebody is near or a shot passes: src/core/solid-later.ts)
              const y = footY(it);
              physics.later.add({ x: it.x, y, z: it.z }, reach * it.scale, () => {
                const { at, index } = netOf(), verts = new Float32Array(at.length);
                for (let v = 0; v < verts.length; v++) verts[v] = at[v] * it.scale;
                // (a boulder a pickaxe breaks stone off is told by its number: src/sim/gather.ts)
                const no = rockOf(it) ? rockNo.get(it) : undefined;
                return physics.addStaticQuat(physics.R.ColliderDesc.trimesh(verts, index as Uint32Array), 'rock', { x: it.x, y, z: it.z }, turnOf(it), no === undefined ? undefined : new RockRef(no));
              }, (from, dir, len) => netMet(netOf(), { x: it.x, y, z: it.z }, turnOf(it), it.scale, from, dir, len));
            }
          } else if (SOLID[id]) {
            const [surface, shrink] = SOLID[id];
            instances.forEach((it, n) => {
              const hx = (size.x * it.scale) / 2, hy = (size.y * it.scale) / 2, hz = (size.z * it.scale) / 2;
              // a bullet that lands on a fuel drum has to know which one it was
              const drum = kind === BARREL.kind ? (this.barrels[n] = new Barrel(n, it.x, it.y, it.z, set)) : undefined;
              // (A bed is solid as high as its mattress, so that it can be got up on, and its head and its foot stand
              // up from that as boards of their own: as one box the height of its head, it was a wall a bed long.)
              const low = id === 'old_bed_frame' ? (BED_TOP * it.scale) / 2 : hy;
              const deep = SOLID_DEPTH[id], dz = deep ? ((deep[0] + deep[1]) / 2) * it.scale : 0, half = deep ? ((deep[1] - deep[0]) / 2) * it.scale : hz * shrink;
              // (what is seated in the ground stops a body where it is drawn: laid over and let down as it is)
              const up = (how || it.tipped) && it.lean ? new THREE.Vector3(0, low, 0).applyQuaternion(turnOf(it)) : null;
              const col = up
                ? physics.addStaticQuat(physics.R.ColliderDesc.cuboid(hx * shrink, low, half), surface, { x: it.x + up.x, y: it.lean![2] + up.y, z: it.z + up.z }, turnOf(it))
                : physics.addStatic(physics.R.ColliderDesc.cuboid(hx * shrink, low, half), surface, { x: it.x + Math.sin(it.rot) * dz, y: it.y + low, z: it.z + Math.cos(it.rot) * dz }, it.rot, drum);
              if (THIN.has(id)) physics.tagOf(col)!.thin = true;
              // (what is mostly air stops a body as one block and a round only at its top: the owner, 2026-11-01, "you cant shoot through the gaps in the beds and chairs and tables")
              const gap = GAPPY[id];
              if (gap && !up) {
                col.setCollisionGroups(GLASS_GROUPS);
                col.setSolverGroups(GLASS_GROUPS);
                const top = id === 'old_bed_frame' ? BED_TOP * it.scale : size.y * it.scale;
                physics.addStatic(physics.R.ColliderDesc.cuboid(hx * shrink, gap / 2, half), surface, { x: it.x + Math.sin(it.rot) * dz, y: it.y + top - gap / 2, z: it.z + Math.cos(it.rot) * dz }, it.rot);
              }
              if (low < hy) {
                for (const [end, tall] of [[-1, size.y], [1, size.y * 0.68]] as const) {
                  const dz = end * (hz - 0.03), half = (tall * it.scale) / 2;
                  physics.addStatic(physics.R.ColliderDesc.cuboid(hx * shrink, half, 0.03), surface, { x: it.x + Math.sin(it.rot) * dz, y: it.y + half, z: it.z + Math.cos(it.rot) * dz }, it.rot);
                }
              }
              if (drum) drum.collider = col;
              this.solidAt.set(spotKey(it.x, it.z), col);
              // (a crate, a locker, or furniture that holds things: src/sim/storage.ts)
              if (isSearchable(id)) this.crates.push({ kind: id, x: it.x, y: it.y, z: it.z, rot: it.rot, collider: col });
            });
          }
          if (this.begun) {
            if (this.area) set.only(this.area);
            this.shade(set);
            lodSets.stale = true;
          }
        }
    };
    // What the menu cannot show is sent for when the menu is up, and nobody goes into the world before it stands and stops
    // a body (Game.isLoaded): what is in rooms, and what is nowhere near the village the menu looks at. Eighty of a hundred
    // and twenty models, twenty megabytes (2026-12-27). Never a thing the game itself takes hold of as it starts: what is
    // searched, what has doors hung on it, the drums, the fires.
    const eye = this.world.pois[0];
    const inView = (it: Instance) => !(it.far !== undefined && it.far < 50) && it.floor === undefined && Math.hypot(it.x - eye.x, it.z - eye.z) < MENU_SEES;
    const waits = ([id, kinds]: [string, string[]]) =>
      !QUICK && !isSearchable(id) && !CRATE_SPECS[id] && !HUNG[id] && id !== FIRE.kind && id !== BARREL.kind && id !== CONTAINER.id && kinds.every((k) => !byKind.get(k)!.some(inView));
    const all = [...groups.entries()], late = all.filter(waits);
    await Promise.all(all.filter((g) => !late.includes(g)).map(stand));
    if (late.length) this.rest = new Promise<void>((done) =>
      assets.later(() => {
        this.begun = true;
        void Promise.all(late.map((g) => stand(g).catch((e) => console.error('standing', g[0], e)))).then(() => done());
      }),
    );

    // ---- impostors for the far forest (baked under the real sun + sky)
    this.impostors.bake(renderer, this.atmo, bakeKinds);
    this.impostors.build(scene, [...this.world.trees, ...beyond], bakeKinds.length);
  }

  /** over when everything that stands in the world does (see `build`) */
  rest: Promise<void> = Promise.resolve();
  /** the menu is up, and what is still to be stood is stood a little to a frame */
  private begun = false;
  private area: ((x: number, z: number) => boolean) | null = null;
  private seen: ((floor: number) => boolean) | null = null;

  private detailK = 1;
  private reachK = 1;

  /** each tree that can be felled: where it is drawn and its trunk's collider, by its number in world.trees */
  private treeAt = new Map<number, { set: LodSet; n: number; col: RAPIER.Collider }>();
  /** each kind of tree's full model, for one falling (its materials made the first time one falls, see `falling`) */
  private kinds = new Map<string, { lod0: { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry }; entry: TreeEntry; sway: number; fall: { bark: THREE.Material; leaves: THREE.Material } | null }>();

  /** tree `i` taken out of the world (felled) or stood again: its models, its card and its trunk's collider */
  fell(i: number, down: boolean) {
    const at = this.treeAt.get(i);
    if (!at) return;
    at.set.show(at.n, !down);
    at.col.setEnabled(!down);
    this.impostors.hide(this.world.trees[i], down);
  }

  /**
   * Tree `i` as it stands, to be drawn falling (src/world/felling.ts): its full model with materials of their own that
   * never fade with distance, and where it stands (its matrix). Null: not a tree that falls.
   */
  falling(i: number): { parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[]; matrix: THREE.Matrix4 } | null {
    const at = this.treeAt.get(i), t = this.world.trees[i], k = t && this.kinds.get(t.kind);
    if (!at || !k) return null;
    if (!k.fall) {
      const m = this.treeMaterials(k.entry, true, k.sway);
      for (const lod of [m.barkLod, m.leafLod]) setLodFade(lod, null, null);
      k.fall = { bark: m.bark, leaves: m.leaves };
    }
    return { parts: [{ geometry: k.lod0.bark, material: k.fall.bark }, { geometry: k.lod0.leaves, material: k.fall.leaves }], matrix: new THREE.Matrix4().fromArray(at.set.matrices, at.n * 16) };
  }

  /** Graphics option: how far the full-detail trees and bushes reach (1 = as built). */
  /** only what stands where `area` says is drawn (null: everything): a game played on part of the map, src/game/modes.ts */
  only(area: ((x: number, z: number) => boolean) | null) {
    this.area = area;
    for (const s of this.sets) s.only(area);
    this.impostors.only(area);
  }

  setDetail(k: number) {
    this.detailK = k;
    this.applyLods();
  }

  /**
   * How many times further than built every tree is drawn as itself before its card takes over. A long lens
   * brings far trees as near as near ones: through the menu's (30 to 45 degrees, against the game's 62) the wood
   * on the far hill was a stand of cards, and a card of a tree at that size is bare poles. With this at the
   * lens's own magnification they are trees, in leaf, as far as the lens makes them large.
   */
  setReach(k: number) {
    if (Math.abs(k - this.reachK) < 0.03) return;
    this.reachK = k;
    this.applyLods();
  }

  private applyLods() {
    const k = this.detailK * this.reachK, r = this.reachK;
    for (const d of this.detail) {
      const fade: [number, number] = [d.base[0] * k, d.base[1] * k], mid: [number, number] = [d.mid[0] * r, d.mid[1] * r];
      for (const u of d.full) setLodFade(u, null, fade);
      for (const u of d.simple) setLodFade(u, fade, mid);
      const [full, simple] = d.set.levels;
      full.farFull = simple.near = fade[0];
      full.far = simple.nearFull = fade[1];
      simple.farFull = mid[0];
      simple.far = mid[1];
      d.set.invalidate();
    }
    this.impostors.reach(HANDOVER[0] * r, HANDOVER[1] * r);
  }

  /**
   * Down the bunker: no tree or rock of the surface is drawn, nor the far cards of them, and of what stands down there only what is on a floor in sight.
   * @param seen is a floor in sight (null: the eye is not down there, and all of it is drawn as it was)
   */
  under(seen: ((floor: number) => boolean) | null) {
    this.outdoors ??= new Set([...this.world.trees, ...this.world.rocks].map((t) => t.kind));
    this.seen = seen;
    for (const s of this.sets) this.shade(s);
    this.impostors.shut(!!seen);
    lodSets.stale = true;
  }
  private outdoors: Set<string> | null = null;
  private shade(s: LodSet) {
    s.dark = !!this.seen && !!this.outdoors?.has(s.instances[0]?.kind ?? '');
    s.floors(this.seen);
  }

  update(dt: number, camera: THREE.Camera) {
    wind.uTime.value += dt;
    const cam = camera.position;
    // (what is drawn at what detail follows from where the eye is and which way it looks, nothing else: an eye that
    // has not gone a quarter of a metre is shown what it was, the sets not gone through again; looked over twice a
    // second all the same. Which way it looks: the far trees and the cards are kept for a view ten degrees wider than
    // the eye's on every side, and gone through again when it has turned nine. Kept for the eye's own view, every turn
    // of a third of a degree was every set sorted and sent to the card again, three to nine megabytes a frame all
    // through a fight in the woods, found shooting there in the game, 2026-10-20.)
    this.since += dt;
    const p = camera as THREE.PerspectiveCamera;
    const always = import.meta.env.DEV && (globalThis as { __vegAlways?: boolean }).__vegAlways;
    // (development: kept for the eye's own view again, as it was, to measure the difference)
    const exact = import.meta.env.DEV && !!(globalThis as { __vegExact?: boolean }).__vegExact;
    const turned = exact ? 0.0063 : THREE.MathUtils.degToRad(VIEW_SPARE - 1);
    camera.getWorldQuaternion(_turn);
    if (!always && !lodSets.stale && this.since < 0.5 && cam.distanceToSquared(this.lastAt) < 0.0625 && _turn.angleTo(this.lastTurn) < turned && p.fov === this.lastFov && p.aspect === this.lastAspect) return;
    this.since = 0;
    lodSets.stale = false;
    this.lastAt.copy(cam);
    this.lastTurn.copy(_turn);
    this.lastFov = p.fov;
    this.lastAspect = p.aspect;
    if (p.isPerspectiveCamera && !exact) {
      // (the eye's view, its four sides each turned out by VIEW_SPARE)
      const s = THREE.MathUtils.degToRad(VIEW_SPARE), half = THREE.MathUtils.degToRad(p.getEffectiveFOV()) / 2;
      const across = Math.atan(Math.tan(half) * p.aspect) + s, up = Math.min(half + s, 1.5);
      const t = p.near * Math.tan(up), r = p.near * Math.tan(Math.min(across, 1.5));
      this.wide.makePerspective(-r, r, t, -t, p.near, p.far);
      this.projView.multiplyMatrices(this.wide, camera.matrixWorldInverse);
    } else this.projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projView);
    for (const s of this.sets) s.update(cam, this.frustum);
    this.impostors.update(cam, this.frustum, HANDOVER[0] * this.reachK);
  }
  private since = Infinity;
  private lastAt = new THREE.Vector3(Infinity, 0, 0);
  private lastTurn = new THREE.Quaternion();
  private lastFov = 0;
  private lastAspect = 0;
  private wide = new THREE.Matrix4();
}
