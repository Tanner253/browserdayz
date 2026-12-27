// Instanced vegetation + scatter props with distance LODs, dithered transitions,
// baked tree impostors for the far field, and physics colliders.

import { CANYON_ROCK_TINT } from './ground';
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { CONTAINER, paintBlue } from './buildings';
import { isSearchable } from '../sim/storage';
import { spotKey } from './bunker';
import { assets, type TreeEntry } from '../core/assets';
import { TOUCH } from '../core/device';
import { physics, type Surface, GLASS_GROUPS } from '../core/physics';
import { boundsOf, extractParts, groundParts, joinByPaint, type MeshPart } from '../core/gltf-utils';
import { antiFirefly, SHADOW_FRUSTA, type Atmosphere } from './atmosphere';
import { foliagePatch, setLodFade, wind, snowUniforms, SNOW_LIES, SNOW_PAINT } from './foliage';
import { blendPatch } from './rock-blend';
import { SEAT, footOf, groundLine, seat, seatKind } from './seat';
import { heightAt, type Instance, type World } from './worldgen';
import { Cells, boxInside } from './cells';
import { BARREL } from '../sim/barrels';
import { CRATE_SPECS, HUNG } from '../sim/crates';
import { QUICK } from '../core/quick';
import { breathe } from '../core/breathe';
import { FIRE } from '../sim/fires';
import { rockOf } from '../sim/gather';
import { RockRef, TreeRef } from './felling';

interface Level {
  meshes: THREE.InstancedMesh[];
  near: number; // fade-in starts
  nearFull: number; // fully visible
  farFull: number; // starts fading out
  far: number; // gone
  count: number;
}

interface LodSetOpts {
  cullRadius: number;
  shadowRadius: number;
}

/**
 * Some Poly Haven files ship several versions of a prop side by side (a clean and a
 * rusty trash can, crate A and crate B). Kinds written as "id@n" pick one version.
 */
const VARIANTS: Record<string, ((node: string) => boolean)[]> = {
  metal_trash_can: [(n) => !n.includes('rust'), (n) => n.includes('rust')],
  old_military_crate: [(n) => /_a$/.test(n), (n) => /_b$/.test(n)],
};

/** how high a bed is to stand on: the top of its mattress (see BED in buildings.ts) */
const BED_TOP = 0.6;
/** what has air under it, and how thick its top is, metres: a round goes through the block and stops at that (nothing searched: what is opened is aimed at by its block) */
const GAPPY: Record<string, number> = { WoodenTable_01: 0.07, painted_wooden_table: 0.07, steel_table: 0.06, autopsy_table: 0.08, lab_table: 0.08, old_bed_frame: 0.24 };
/** props that block movement and bullets: surface type + footprint shrink factor */
const SOLID: Record<string, [Surface, number]> = {
  card_reader: ['metal', 0.9],
  valve_stand: ['metal', 0.7],
  breaker_box: ['metal', 0.85],
  ore_cart: ['metal', 0.92],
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
  // (2026-10-16, the new towns: a woodcutter's stack of logs, as tall as a man; the picket fences of the front gardens)
  log_pile: ['wood', 0.92],
  fence_white: ['wood', 1],
  fence_grey: ['wood', 1],
  wooden_military_crate: ['wood', 0.95],
  old_military_crate: ['wood', 0.95],
  weapons_case: ['metal', 0.95],
  stone_fire_pit: ['rock', 0.85],
  street_lamp_01: ['metal', 0.25],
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

/**
 * Where a tree's simpler model gives way to its baked card, metres. It was 115-130, which from
 * a yard in the woods kept five or six hundred models on screen, over a million triangles
 * most of them smaller than a pixel. Past 85 m a card cannot be told from the model, and
 * handing over there took 3-11 % off the frame wherever a wood is in view.
 */
const HANDOVER: [number, number] = [85, 100];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _sphere = new THREE.Sphere();
const _box = new THREE.Box3();
const _span = new Int32Array(4);
const _turn = new THREE.Quaternion();
/** degrees the view the far trees and the cards are kept for reaches past the eye's on each side (see Vegetation.update) */
const VIEW_SPARE = 10;
/** a thing of some set shown or hidden since the sets were last gone through (see LodSet.show) */
let stale = false;
const UP = new THREE.Vector3(0, 1, 0);

/** One kind of object (tree variant, rock, prop) drawn as instanced LOD levels. */
/**
 * Things whose model stands on edge and which lie flat in the world: a tyre left in a yard
 * lies on its side. (They were always set down at half a tyre's thickness above the ground,
 * which is where one lying down has its middle, and then drawn standing up, half sunk.)
 */
const LAID_FLAT = new Set(['old_tyre']);
const _onItsSide = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
/**
 * What stands on wheels lies to the ground under them. (Set down level on a slope a car had one end in the
 * bank and a wheel at the other a foot in the air: four of the eleven that stand out of doors.)
 */
const ON_ITS_WHEELS = new Set(['covered_car']);
const _lean = new THREE.Quaternion(), _leanE = new THREE.Euler();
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
/** how a thing is turned as it is drawn: about, and laid to the ground if it is (what stops a body at it is turned the same) */
function turnOf(it: Instance): THREE.Quaternion {
  const q = new THREE.Quaternion().setFromAxisAngle(UP, it.rot);
  return it.lean ? q.multiply(_lean.setFromEuler(_leanE.set(it.lean[0], 0, it.lean[1]))) : q;
}
/** the height its lowest point is drawn at: where it was seated, or where the plan has it */
const footY = (it: Instance) => (it.lean ? it.lean[2] : it.y);

class LodSet {
  levels: Level[] = [];
  matrices: Float32Array;
  pos: Float32Array;
  scale: Float32Array;
  n: number;

  // scratch space for sorting the visible instances nearest-first
  private order: Uint32Array;
  private dist: Float32Array;
  /** the levels each thing shown is in (see update) */
  private masks: Uint8Array;
  /** per-instance draw distance */
  private far: Float32Array;
  // what is on the GPU now: which instances at which level, how many, and where the camera was
  private sig = 0;
  private shown = 0;
  private at = new THREE.Vector3(Infinity, 0, 0);

  /** @param name what this is (tree or prop kind): shows up in profiles */
  constructor(public instances: Instance[], private opts: LodSetOpts, public name = '') {
    this.n = instances.length;
    this.order = new Uint32Array(this.n);
    this.dist = new Float32Array(this.n);
    this.masks = new Uint8Array(this.n);
    this.matrices = new Float32Array(this.n * 16);
    this.pos = new Float32Array(this.n * 3);
    this.scale = new Float32Array(this.n);
    this.far = new Float32Array(this.n);
    const flat = LAID_FLAT.has(name.split(/[#@]/)[0]);
    instances.forEach((it, i) => {
      this.far[i] = it.far ?? Infinity;
      _q.setFromAxisAngle(UP, it.rot);
      if (flat) _q.multiply(_onItsSide);
      if (it.lean) _q.multiply(_lean.setFromEuler(_leanE.set(it.lean[0], 0, it.lean[1])));
      _s.setScalar(it.scale);
      _p.set(it.x, it.lean ? it.lean[2] : it.y, it.z);
      _m.compose(_p, _q, _s);
      _m.toArray(this.matrices, i * 16);
      this.pos.set([it.x, it.y, it.z], i * 3);
      this.scale[i] = it.scale;
    });
    this.cells = this.allCells = new Cells(this.pos, this.n, 48, this.scale);
  }

  /** the squares gone through: of every instance, or of those `only` keeps (see `sub`) */
  private cells: Cells;
  private allCells: Cells;
  /** each kept instance's own number, where `cells` is of those `only` keeps */
  private sub: Uint32Array | null = null;

  /**
   * How far across the ground the nearest of these is from the eye, metres (Infinity past `within`): for their pictures
   * to be put on the card before the first of them is shown (see Renderer.lookAhead). A set has nothing in it till one
   * comes within its reach: coming into a town, every kind of thing in it was shown, and its pictures sent, at once.
   */
  nearest(eye: THREE.Vector3, within: number) {
    // (asked for each of the set's lists in turn, by the same eye: worked out once)
    const k = this.asked;
    if (k[0] === eye.x && k[1] === eye.z && k[2] === within) return k[3];
    k[0] = eye.x;
    k[1] = eye.z;
    k[2] = within;
    return (k[3] = this.nearestNow(eye, within));
  }
  private asked = [NaN, NaN, NaN, NaN];

  private nearestNow(eye: THREE.Vector3, within: number) {
    const c = this.cells;
    let best = within * within;
    c.span(eye.x, eye.z, within, _span);
    for (let cz = _span[2]; cz <= _span[3]; cz++) for (let cx = _span[0]; cx <= _span[1]; cx++) {
      const k = cz * c.w + cx;
      if (c.start[k] !== c.start[k + 1]) best = Math.min(best, c.near2(k, eye.x, eye.z));
    }
    return best < within * within ? Math.sqrt(best) : Infinity;
  }

  addLevel(scene: THREE.Scene, parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[], near: number, nearFull: number, farFull: number, far: number, castShadow: boolean, shadowOnly = false) {
    const meshes = parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, Math.max(1, this.n));
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = castShadow;
      if (shadowOnly) {
        // in the shadow maps and not in the view: three asks this of every pass it draws
        im.frustumCulled = true;
        im.intersectsFrustum = (f) => SHADOW_FRUSTA.has(f);
      }
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Nearest detail level is drawn first, the terrain last: whatever ends up hidden behind
      // closer trees is rejected by the depth test before its (expensive) shading runs.
      im.renderOrder = -10 + this.levels.length;
      im.name = `${this.name}:${this.levels.length}${shadowOnly ? 's' : ''}`;
      im.userData.nearest = (eye: THREE.Vector3, within: number) => this.nearest(eye, within);
      scene.add(im);
      return im;
    });
    this.levels.push({ meshes, near, nearFull, farFull, far, count: 0 });
  }

  /** level distances changed (graphics option): redo the buffers on the next update */
  invalidate() {
    this.at.x = Infinity;
  }

  /** only those standing where `area` says are drawn (null: all of them): a game played on part of the map, src/game/modes.ts */
  only(area: ((x: number, z: number) => boolean) | null) {
    // (the squares made again of those kept alone: the forest round the fort is not gone through tree by tree to be
    // passed over, every frame)
    if (!area) {
      this.cells = this.allCells;
      this.sub = null;
    } else {
      const keep: number[] = [];
      this.instances.forEach((it, i) => area(it.x, it.z) && keep.push(i));
      const pos = new Float32Array(keep.length * 3), scale = new Float32Array(keep.length);
      keep.forEach((i, k) => {
        pos.set(this.pos.subarray(i * 3, i * 3 + 3), k * 3);
        scale[k] = this.scale[i];
      });
      this.sub = Uint32Array.from(keep);
      this.cells = new Cells(pos, keep.length, 48, scale);
    }
    stale = true;
    this.invalidate();
  }

  /** take one of them out of the world, or put it back */
  show(i: number, on: boolean) {
    if (on) this.taken.delete(i);
    else this.taken.add(i);
    this.far[i] = on ? this.instances[i].far ?? Infinity : -1;
    // (and gone through again on the next frame, however still the eye: see Vegetation.update)
    stale = true;
    this.invalidate();
  }

  private taken = new Set<number>();
  /** which of them stand on a floor of the bunker, found the first time it is asked */
  private onFloors: number[] | null = null;
  /** nothing of this set is drawn: the eye is shut in under the ground (see Vegetation.under) */
  dark = false;

  /** only what stands on a floor in sight is drawn (null: all of it) */
  floors(seen: ((floor: number) => boolean) | null) {
    this.onFloors ??= this.instances.flatMap((it, i) => (it.floor ? [i] : []));
    for (const i of this.onFloors) {
      if (this.taken.has(i)) continue;
      this.far[i] = !seen || seen(this.instances[i].floor!) ? this.instances[i].far ?? Infinity : -1;
    }
    if (this.onFloors.length) {
      stale = true;
      this.invalidate();
    }
  }

  update(cam: THREE.Vector3, frustum: THREE.Frustum) {
    if (this.dark) {
      for (const l of this.levels) for (const m of l.meshes) m.visible = false;
      return;
    }
    const { cullRadius, shadowRadius } = this.opts;
    const { order, dist, masks, levels, cells } = this;
    let m = 0;
    let sig = 0;
    // (Within the shadows' reach a thing is kept out of view for its shadow, but only in the levels that cast one. A
    // tree's full and middle copies cast none (its lighter copy's own list does), and every full tree within 34 m was
    // drawn behind the eye too: 260k triangles at the worst forest spot, 2026-10-21, the owner: "we need to reduce
    // triangles".)
    let casts = 0;
    for (let l = 0; l < levels.length; l++) if (levels[l].meshes[0]?.castShadow) casts |= 1 << l;
    // (nothing beyond the farthest level is drawn: only the squares within it are looked into, see Cells)
    let reach = 0;
    for (const l of levels) reach = Math.max(reach, l.far);
    cells.span(cam.x, cam.z, reach, _span);
    for (let cz = _span[2]; cz <= _span[3]; cz++) for (let cx = _span[0]; cx <= _span[1]; cx++) {
      const k = cz * cells.w + cx, e = cells.start[k + 1];
      if (cells.start[k] === e) continue;
      const near2 = cells.near2(k, cam.x, cam.z);
      if (near2 > reach * reach) continue;
      // (a square all of whose things are past the shadows' reach and out of view: each of them would fail the view's test below)
      if (near2 > shadowRadius * shadowRadius) {
        const b = k * 7, r = cullRadius * cells.box[b + 6];
        _box.min.set(cells.box[b] - r, cells.box[b + 2] - r, cells.box[b + 4] - r);
        _box.max.set(cells.box[b + 1] + r, cells.box[b + 3] + 1.5 * r, cells.box[b + 5] + r);
        if (!frustum.intersectsBox(_box)) continue;
      }
      for (let j = cells.start[k]; j < e; j++) {
        const i = this.sub ? this.sub[cells.idx[j]] : cells.idx[j];
        const x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
        const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > this.far[i]) continue;
        let mask = 0;
        for (let l = 0; l < levels.length; l++) if (d >= levels[l].near && d <= levels[l].far) mask |= 1 << l;
        if (!mask) continue;
        if ((mask & ~casts) || d > shadowRadius) {
          _sphere.center.set(x, y + cullRadius * this.scale[i] * 0.5, z);
          _sphere.radius = cullRadius * this.scale[i];
          if (!frustum.intersectsSphere(_sphere)) {
            if (d > shadowRadius) continue;
            mask &= casts;
            if (!mask) continue;
          }
        }
        dist[i] = d;
        masks[i] = mask;
        order[m++] = i;
        sig = (Math.imul(sig, 31) + i * 8 + mask) | 0;
      }
    }
    // The same instances at the same detail levels as last time, and the camera has barely
    // moved: what is on the GPU is still right, so nothing is sorted, copied or uploaded.
    if (sig === this.sig && m === this.shown && this.at.distanceToSquared(cam) < 6.25) return;
    this.sig = sig;
    this.shown = m;
    this.at.copy(cam);
    for (const l of levels) l.count = 0;
    // nearest first: each instance's leaves hide the ones drawn after it (see renderOrder above)
    if (m > 1) order.subarray(0, m).sort((a, b) => dist[a] - dist[b]);
    for (let k0 = 0; k0 < m; k0++) {
      const i = order[k0];
      for (let li = 0; li < levels.length; li++) {
        const l = levels[li];
        if (!((masks[i] >> li) & 1)) continue;
        const off = l.count * 16;
        const src = this.matrices;
        const so = i * 16;
        for (const m of l.meshes) {
          const dst = m.instanceMatrix.array as Float32Array;
          for (let k = 0; k < 16; k++) dst[off + k] = src[so + k];
        }
        l.count++;
      }
    }
    for (const l of this.levels) {
      for (const m of l.meshes) {
        m.count = l.count;
        // (a set with nothing in it draws nothing, and was still made ready to be drawn on every frame and for every shadow: a few hundred of them)
        m.visible = l.count > 0;
        if (l.count) {
          m.instanceMatrix.clearUpdateRanges();
          m.instanceMatrix.addUpdateRange(0, l.count * 16);
          m.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }
}

// ------------------------------------------------------------------ impostors

const FRAMES = 8;
/**
 * On a phone each frame is half the size each way. Drawn with four samples a pixel, the whole atlas was 300 MB on the
 * card while it was made, at the very moment iPhones closed the page (their start reports, 2026-10-22: most deaths at
 * "forest"; a player: "I get 'a problem occured' on ios"). A card is drawn 130 m off and more, under a hundred
 * pixels tall on a phone's screen: a frame of 192 is more than it has room to show.
 */
const CARD_K = TOUCH ? 0.5 : 1;
const FRAME_W = 256 * CARD_K;
const FRAME_H = 384 * CARD_K;

/** A picture drawn with several samples a pixel, copied texel for texel to one without them (its mipmaps made again as
 * three makes them, from the same level), and the first let go of. */
function unsampled(renderer: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget): THREE.WebGLRenderTarget {
  const f = from.texture;
  const to = new THREE.WebGLRenderTarget(from.width, from.height, { type: f.type, format: f.format as THREE.PixelFormat, depthBuffer: false, generateMipmaps: f.generateMipmaps, minFilter: f.minFilter, magFilter: f.magFilter, wrapS: f.wrapS, wrapT: f.wrapT, colorSpace: f.colorSpace as THREE.ColorSpace, anisotropy: f.anisotropy });
  const copy = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { map: { value: f } },
    vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; precision highp sampler2D; uniform sampler2D map; out vec4 o; void main() { o = texelFetch(map, ivec2(gl_FragCoord.xy), 0); }',
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy);
  quad.frustumCulled = false;
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(to);
  renderer.render(quad, new THREE.OrthographicCamera());
  renderer.setRenderTarget(was);
  copy.dispose();
  quad.geometry.dispose();
  from.dispose();
  return to;
}
/**
 * SNOW ON A TREE'S CARD. A card is a picture of the tree in leaf, lit as it stood at noon; where snow lies the
 * tree itself is white (foliagePatch lays snow on its boughs), and its card was left almost as green as it was
 * photographed, so that a wood in the snow was green from far off and turned white tree by tree as somebody walked
 * up to it. The ruling (2026-10-13): "A tree standing where snow lies shows snow from far as it does from near".
 * So the card's snow is laid as the model's is and lit as the picture is lit:
 *   laid  – on a leaf, the share of it the model lays (its own sum is the patches' 0.5 to 0.92, which the card
 *           has too, times 0.65 to 1 by how a bough faces: this is the middle of that); none on the trunk
 *   light – a point of the picture is as bright as the leaf there is in itself times the light that fell on it.
 *           Snow is laid in that same light: so many times the picture's own brightness there (one over how
 *           bright a leaf is in itself)
 *   most  – and never reckoned brighter than this: a glint on a needle is not a floodlight on the snow
 *   cold  – a picture's brightness says how much light fell and not of what colour. Half the light on a bough in
 *           a wood is the sky's, and snow shows it where a green needle does not: the card's snow is this much
 *           bluer than its paint (so much taken from the red, so much put on the blue)
 * `light` and `cold` are MEASURED, not reckoned. At the fort, in three looks along its track, one frozen moment of
 * each was drawn three ways: with no trees, with the handover pushed out so that the trees 68 to 125 m off were
 * models, and pulled in so that the same trees were cards. On the 82,000 points of the screen where a tree stood
 * in both and had changed hands, the models were (126, 131, 139) of 255 on the mean with 22% of their points
 * pale; the cards as they had been, (62, 70, 61) and 2%. Of twenty-five pairs tried, light 28 and cold 0.12 came
 * nearest: (124, 129, 135) and 19%. Measured again in two of those looks on the shader as it stands: the cards
 * within 2 of 255 of the models on the mean, and 2 in a hundred fewer of their points pale. (What it does not
 * match: the darkest tenth of a card's points are darker than the model's, 66 of 255 against 96. A bough in deep
 * shade is lit by the sky, and the picture has it dark.)
 * One number serves every kind of tree: it was measured on the pines and birches that stand there.
 */
const CARD_SNOW = { laid: 0.82, light: 28, most: 3, cold: 0.12 };

interface ImpostorVariant {
  row: number;
  w: number;
  h: number;
}

class Impostors {
  mesh!: THREE.Mesh;
  geo!: THREE.InstancedBufferGeometry;
  iPos!: THREE.InstancedBufferAttribute;
  iVar!: THREE.InstancedBufferAttribute;
  variants = new Map<string, ImpostorVariant>();
  atlas!: THREE.WebGLRenderTarget;
  private all: { x: number; y: number; z: number; s: number; v: number; r: number }[] = [];
  /** every card, wherever it stands: `all` is those drawn (see `only`) */
  private full: { x: number; y: number; z: number; s: number; v: number; r: number }[] = [];
  material!: THREE.ShaderMaterial;
  /** how much of the day's light there is (the atmosphere's own figure, once the cards have been photographed) */
  private daylight: { value: number } = { value: 1 };
  /** the seconds gone by, as the fog's own lines take them (see Atmosphere.seconds): the atmosphere's own number */
  private seconds: { value: number } = { value: 0 };

  bake(renderer: THREE.WebGLRenderer, atmo: Atmosphere, kinds: { name: string; parts: MeshPart[]; entry: TreeEntry }[]) {
    this.daylight = atmo.daylight;
    this.seconds = atmo.seconds;
    const rows = kinds.length;
    this.atlas = new THREE.WebGLRenderTarget(FRAME_W * FRAMES, FRAME_H * rows, {
      type: THREE.HalfFloatType,
      samples: 4,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const scene = new THREE.Scene();
    scene.environment = atmo.envMap;
    scene.environmentIntensity = 0.9;
    const sun = new THREE.DirectionalLight(atmo.sunColor, atmo.sunIntensity);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048 * CARD_K, 2048 * CARD_K);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);

    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.atlas);
    renderer.setClearColor(0x1b2416, 0);
    renderer.clear(true, true, true);

    kinds.forEach((k, row) => {
      const meshes = k.parts.map((p) => new THREE.Mesh(p.geometry, p.material));
      meshes.forEach((m) => {
        m.castShadow = m.receiveShadow = true;
        scene.add(m);
      });
      const aspect = FRAME_W / FRAME_H;
      const w = Math.max(k.entry.radius * 2.1, k.entry.height * 1.04 * aspect);
      const h = w / aspect;
      this.variants.set(k.name, { row, w, h });
      // light shadow frustum around this tree
      const R = Math.max(k.entry.radius, k.entry.height) * 1.2;
      sun.position.copy(atmo.sunDir).multiplyScalar(R * 3).add(new THREE.Vector3(0, k.entry.height / 2, 0));
      sun.target.position.set(0, k.entry.height / 2, 0);
      Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: R * 6 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.needsUpdate = true;

      for (let f = 0; f < FRAMES; f++) {
        const a = (f / FRAMES) * Math.PI * 2;
        cam.left = -w / 2;
        cam.right = w / 2;
        cam.top = h / 2;
        cam.bottom = -h / 2;
        cam.position.set(Math.sin(a) * 60, h / 2, Math.cos(a) * 60);
        cam.lookAt(0, h / 2, 0);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        const vx = f * FRAME_W;
        const vy = (rows - 1 - row) * FRAME_H;
        this.atlas.viewport.set(vx, vy, FRAME_W, FRAME_H);
        this.atlas.scissor.set(vx, vy, FRAME_W, FRAME_H);
        this.atlas.scissorTest = true;
        renderer.setRenderTarget(this.atlas);
        renderer.render(scene, cam);
      }
      meshes.forEach((m) => scene.remove(m));
    });
    this.atlas.scissorTest = false;
    this.atlas.viewport.set(0, 0, this.atlas.width, this.atlas.height);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    renderer.autoClear = prevAuto;
    sun.shadow.dispose();
    // (Drawn with four samples a pixel, once; what the cards are drawn with after is its resolved picture. The four
    // samples, 300 MB in half floats at 2048x3072, were kept on the card the whole game: counted by what the card was
    // given, 2026-10-20, the owner asking what fills it. The picture is copied as it is to one without them.)
    if (!(import.meta.env.DEV && (globalThis as { __atlasAsWas?: boolean }).__atlasAsWas)) this.atlas = unsampled(renderer, this.atlas);
  }

  build(scene: THREE.Scene, trees: Instance[], rows: number) {
    for (const t of trees) {
      const v = this.variants.get(t.kind);
      if (!v) continue;
      this.cardOf.set(t, this.full.length);
      // (the card stands where the tree it is a picture of is seated)
      this.full.push({ x: t.x, y: footY(t), z: t.z, s: t.scale, v: v.row, r: t.rot });
    }
    this.all = this.full;
    this.index();
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.translate(0, 0.5, 0);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    this.geo.setAttribute('uv', quad.getAttribute('uv'));
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(this.all.length * 4), 4);
    this.iVar = new THREE.InstancedBufferAttribute(new Float32Array(this.all.length), 1);
    this.iPos.setUsage(THREE.DynamicDrawUsage);
    this.iVar.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iPos', this.iPos);
    this.geo.setAttribute('iVar', this.iVar);
    this.geo.instanceCount = 0;

    const info: THREE.Vector4[] = [];
    for (const v of this.variants.values()) info[v.row] = new THREE.Vector4(v.w, v.h, v.row, 0);
    const fog = scene.fog as THREE.FogExp2;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tAtlas: { value: this.atlas.texture },
        uInfo: { value: info },
        uRows: { value: rows },
        uFade: { value: new THREE.Vector2(...HANDOVER) },
        fogColor: { value: fog.color },
        fogDensity: this.seconds,
        // (the cards were photographed by day: at night they are turned down with the rest)
        uDaylight: this.daylight,
        // (where snow lies by place and not by height, src/world/snow.ts: a tree's card is told what the tree is)
        ...snowUniforms,
        // (and how its snow is laid and lit: see CARD_SNOW)
        uCardSnow: { value: new THREE.Vector4(CARD_SNOW.laid, CARD_SNOW.light, CARD_SNOW.most, CARD_SNOW.cold) },
      },
      defines: { NV: rows, USE_FOG: '', FOG_EXP2: '' },
      vertexShader: IMPOSTOR_VS,
      fragmentShader: IMPOSTOR_FS,
      alphaToCoverage: true,
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
  }

  /** the squares and the packed lists of the cards drawn (`all`) */
  private index() {
    this.cells = new Cells(this.all.flatMap((t) => [t.x, t.y, t.z]), this.all.length, 64, this.all.map((t) => t.s));
    // every card as it goes into the buffers, square by square (see `update`)
    this.packPos = new Float32Array(this.all.length * 4);
    this.packVar = new Float32Array(this.all.length);
    this.all.forEach((_, j) => {
      const t = this.all[this.cells.idx[j]];
      this.packPos.set([t.x, t.y, t.z, t.s], j * 4);
      this.packVar[j] = t.v;
    });
    this.order = new Int32Array(this.all.length + this.cells.w * this.cells.h);
    this.packedAt = null;
    // (and the buffers written again on the next frame, whatever it draws)
    this.sig = NaN;
  }

  /** only the cards of trees standing where `area` says (null: all of them): see LodSet.only */
  only(area: ((x: number, z: number) => boolean) | null) {
    if (!this.full.length) return;
    this.all = area ? this.full.filter((t) => area(t.x, t.z)) : this.full;
    this.index();
  }

  /** each tree's card, by the tree */
  private cardOf = new Map<Instance, number>();
  /**
   * A felled tree's card is drawn at no size (and at its own again when it stands): only its number is changed in what
   * is sent to the card, never the squares made again (src/world/felling.ts).
   */
  hide(t: Instance, down: boolean) {
    const k = this.cardOf.get(t);
    if (k === undefined || !this.cells) return;
    const card = this.full[k];
    card.s = down ? 0 : t.scale;
    // (where each card is in the packed lists, worked out once: a player coming in to a server with hundreds of trees
    // down would otherwise go through every card for each of them)
    if (!this.packedAt) {
      this.packedAt = new Map();
      for (let j = 0; j < this.all.length; j++) this.packedAt.set(this.all[this.cells.idx[j]], j);
    }
    const j = this.packedAt.get(card);
    if (j !== undefined) this.packPos[j * 4 + 3] = card.s;
    this.sig = NaN;
  }
  private packedAt: Map<object, number> | null = null;

  private sig = 0;
  private cells!: Cells;
  /** the cards' places and kinds in the order of `cells.idx`: a square's are a run of them */
  private packPos!: Float32Array;
  private packVar!: Float32Array;
  /** what a frame draws, in order: a square whole (~its number), or one card (its place in the packed lists) */
  private order!: Int32Array;

  /** from how far off the cards are drawn (they come in between the two) */
  reach(from: number, full: number) {
    (this.material.uniforms.uFade.value as THREE.Vector2).set(from, full);
  }

  private isShut = false;
  /** none of them drawn: see Vegetation.under */
  shut(on: boolean) {
    this.isShut = on;
    this.mesh.visible = !on;
  }

  update(cam: THREE.Vector3, frustum: THREE.Frustum, near: number) {
    if (this.isShut) return;
    let n = 0, m = 0;
    let sig = 0;
    const { all, cells, order, packPos, packVar } = this;
    if (!cells) return;
    // (Square by square, see Cells: a square wholly out of view is passed over, one wholly in it needs no tree's own
    // test of the view, nor of the eye's nearness when the whole square is past it, and goes into the buffers whole.
    // What is to be drawn is known before anything is written: standing still, nothing is.)
    for (let k = 0; k < cells.w * cells.h; k++) {
      const s = cells.start[k], e = cells.start[k + 1];
      if (s === e) continue;
      const b = k * 7, r = 14 * cells.box[b + 6];
      _box.min.set(cells.box[b] - r, cells.box[b + 2] + 8 - r, cells.box[b + 4] - r);
      _box.max.set(cells.box[b + 1] + r, cells.box[b + 3] + 8 + r, cells.box[b + 5] + r);
      if (!frustum.intersectsBox(_box)) continue;
      const inView = boxInside(frustum, _box);
      const dy = Math.max(cells.box[b + 2] - cam.y, 0, cam.y - cells.box[b + 3]);
      const past = cells.near2(k, cam.x, cam.z) + dy * dy >= near * near;
      if (inView && past) {
        order[m++] = ~k;
        n += e - s;
        sig = (Math.imul(sig, 31) + ~k) | 0;
        continue;
      }
      for (let j = s; j < e; j++) {
        const t = all[cells.idx[j]];
        // (the same measure the model fades by: from the eye to the foot of the tree)
        if (!past) {
          const dx = t.x - cam.x, dy = t.y - cam.y, dz = t.z - cam.z;
          if (dx * dx + dy * dy + dz * dz < near * near) continue;
        }
        if (!inView) {
          _sphere.center.set(t.x, t.y + 8, t.z);
          _sphere.radius = 14 * t.s;
          if (!frustum.intersectsSphere(_sphere)) continue;
        }
        order[m++] = j;
        n++;
        sig = (Math.imul(sig, 31) + j) | 0;
      }
    }
    // the same trees as last frame, in the same order: the buffers are already right
    if (sig === this.sig && n === this.geo.instanceCount) return;
    const p = this.iPos.array as Float32Array, v = this.iVar.array as Float32Array;
    let w = 0;
    for (let q = 0; q < m; q++) {
      const o = order[q];
      if (o < 0) {
        const s = cells.start[~o], e = cells.start[~o + 1];
        p.set(packPos.subarray(s * 4, e * 4), w * 4);
        v.set(packVar.subarray(s, e), w);
        w += e - s;
      } else {
        p[w * 4] = packPos[o * 4];
        p[w * 4 + 1] = packPos[o * 4 + 1];
        p[w * 4 + 2] = packPos[o * 4 + 2];
        p[w * 4 + 3] = packPos[o * 4 + 3];
        v[w++] = packVar[o];
      }
    }
    this.sig = sig;
    this.geo.instanceCount = n;
    this.iPos.clearUpdateRanges();
    this.iPos.addUpdateRange(0, n * 4);
    this.iPos.needsUpdate = true;
    this.iVar.clearUpdateRanges();
    this.iVar.addUpdateRange(0, n);
    this.iVar.needsUpdate = true;
  }
}

const IMPOSTOR_VS = /* glsl */ `
attribute vec4 iPos;
attribute float iVar;
uniform vec4 uInfo[NV];
uniform float uRows;
varying vec2 vUv;
varying float vFrame;
varying float vRow;
varying float vDist;
varying float vSnow;
varying vec3 vCard;
varying vec3 vFogWorldPos;
${SNOW_LIES}
void main() {
  vec4 info = uInfo[int(iVar + 0.5)];
  vec3 base = iPos.xyz;
  vSnow = snowLies(base);
  // (where on the card a point is, metres across from its middle and up from its foot; and a number of the tree's own)
  vCard = vec3(position.x * info.x * iPos.w, position.y * info.y * iPos.w, mod(dot(base.xz, vec2(0.71, 1.13)), 6.2831853));
  vec3 toCam = cameraPosition - base;
  vec3 flatDir = normalize(vec3(toCam.x, 0.0, toCam.z) + vec3(1e-5, 0.0, 0.0));
  vec3 right = vec3(flatDir.z, 0.0, -flatDir.x);
  float ang = atan(flatDir.x, flatDir.z);
  vFrame = mod(ang / 6.2831853 * ${FRAMES}.0 + ${FRAMES}.0, ${FRAMES}.0);
  vec3 wp = base + right * position.x * info.x * iPos.w + vec3(0.0, position.y * info.y * iPos.w, 0.0);
  // nudge toward the camera so the card doesn't sink into slopes
  wp += flatDir * 1.5;
  vUv = uv;
  vRow = info.z;
  vDist = length(toCam);
  vFogWorldPos = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const IMPOSTOR_FS = /* glsl */ `
uniform sampler2D tAtlas;
uniform float uRows;
uniform vec2 uFade;
uniform float uDaylight;
// (a card's snow: how much of a leaf it is laid on, how many times the picture's own brightness it is lit by, the most that is reckoned, and how much bluer than that the light is)
uniform vec4 uCardSnow;
varying vec2 vUv;
varying float vFrame;
varying float vRow;
varying float vDist;
varying float vSnow;
varying vec3 vCard;
#include <fog_pars_fragment>
vec4 frameSample(float f) {
  float fi = mod(floor(f), ${FRAMES}.0);
  vec2 uv = vec2((fi + clamp(vUv.x, 0.004, 0.996)) / ${FRAMES}.0, (uRows - 1.0 - vRow + vUv.y) / uRows);
  return texture2D(tAtlas, uv);
}
void main() {
  float t = fract(vFrame);
  vec4 a = frameSample(vFrame);
  vec4 b = frameSample(vFrame + 1.0);
  vec4 c = mix(a, b, smoothstep(0.25, 0.75, t));
  float fade = smoothstep(uFade.x, uFade.y, vDist);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // the model dissolves over the same stretch by the same pattern (see foliagePatch): the card
  // takes just the pixels it gives up, so the two never leave a hole or draw twice
  if (c.a < 0.45 || (fade < 0.999 && ign < 1.0 - fade)) discard;
  // Snow on it, as on the tree it is a picture of (see CARD_SNOW): on its leaves, in patches of the grain the
  // model's own snow lies in, and none on its trunk, which is told from a leaf by being redder than it is green.
  // (The patches are fixed to the card, and each tree has its own: laid by where in the world a point of the card
  // is, as the model's are, they would creep over the boughs as the card turned to face whoever walked past.) The
  // picture is of a lit tree, so the snow is lit as the tree was: where a bough stood in the sun the snow on it is
  // bright, and under the boughs it is in their shade. A card with no snow on it is the picture and nothing else.
  if (vSnow > 0.0) {
    float lit = dot(c.rgb, vec3(0.3, 0.59, 0.11));
    float leaf = smoothstep(-0.04, 0.08, (c.g - c.r) / max(lit, 1e-4));
    float patchy = 0.5 + 0.5 * sin(vCard.x * 3.1 + vCard.y * 5.3 + vCard.z) * sin(vCard.x * 2.7 - vCard.y * 4.1 + vCard.z * 1.7);
    vec3 cold = vec3(1.0 - uCardSnow.w, 1.0 - 0.2 * uCardSnow.w, 1.0 + uCardSnow.w);
    c.rgb = mix(c.rgb, ${SNOW_PAINT} * cold * min(lit * uCardSnow.y, uCardSnow.z), vSnow * mix(0.5, 0.92, patchy) * uCardSnow.x * leaf);
  }
  gl_FragColor = vec4(c.rgb * uDaylight, 1.0);
  #include <fog_fragment>
}`;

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

export class Vegetation {
  private sets: LodSet[] = [];
  /** trees and bushes: the range of the full-detail model, which the foliage option scales */
  private detail: { set: LodSet; full: { value: THREE.Vector4 }[]; simple: { value: THREE.Vector4 }[]; base: [number, number]; mid: [number, number] }[] = [];
  private impostors = new Impostors();
  private frustum = new THREE.Frustum();
  private projView = new THREE.Matrix4();
  barkMats = new Map<string, THREE.MeshStandardMaterial>();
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
    const leafTint = entry.leaf === 'pine' ? 0x8fa07a : entry.leaf === 'aspen' ? 0xa8b88a : 0x9aab80;
    const leaves = new THREE.MeshStandardMaterial({
      map: leafTex,
      color: leafTint,
      alphaTest: Math.max(0.35, entry.alphaTest),
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0,
      alphaToCoverage: true,
    });
    const barkP = foliagePatch({ height: entry.height, sway: sway * 0.6, snow: 'solid', foot: [SEAT.tree.more, SEAT.tree.drift] });
    const leafP = foliagePatch({
      height: entry.height,
      sway,
      snow: 'leaf',
      flutter: entry.leaf === 'pine' ? 0.012 : 0.03,
      translucency: 0.32,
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
    add(this.world.rocks);
    add(this.world.props);
    // (each tree and rock by its number in the world's lists: the server says which was felled or struck by it)
    const treeNo = new Map(this.world.trees.map((t, i) => [t, i]));
    const rockNo = new Map(this.world.rocks.map((r, i) => [r, i]));
    /** the ground that is seen: what a thing set down on it is seated in (src/world/seat.ts) */
    const ground = (x: number, z: number) => heightAt(this.world.surface, x, z);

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
      for (const g of [lod0.bark, lod0.leaves, lod1.bark, lod1.leaves]) g.computeBoundingSphere();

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
      const base: [number, number] = isBush ? [32, 40] : [40, 50];
      const out: [number, number] = isBush ? [95, 110] : [115, 130];
      const mid = isBush ? out : HANDOVER;
      setLodFade(m0.barkLod, null, base);
      setLodFade(m0.leafLod, null, base);
      setLodFade(m1.barkLod, base, mid);
      setLodFade(m1.leafLod, base, mid);
      const simple = [{ geometry: lod1.bark, material: m1.bark }, { geometry: lod1.leaves, material: m1.leaves }];
      // Shadows come from the simpler model, drawn into the shadow maps and nowhere else: from
      // the foot of the tree (the full-detail canopy would cost several times as much to draw
      // there a second time) out to 130 m, well past where a tree has become its card, so the
      // ground under a far wood stays shaded.
      set.addLevel(scene, [{ geometry: lod0.bark, material: m0.bark }, { geometry: lod0.leaves, material: m0.leaves }], 0, 0, base[0], base[1], false);
      set.addLevel(scene, simple, base[0], base[1], mid[0], mid[1], false);
      set.addLevel(scene, simple, 0, 0, out[0], out[1], true, true);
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
          const no = treeNo.get(t)!;
          const col = physics.addStatic(physics.R.ColliderDesc.cylinder(h / 2, r), 'wood', { x: t.x, y: footY(t) + h / 2, z: t.z }, 0, new TreeRef(no));
          this.treeAt.set(no, { set, n, col });
        });
      }
      this.sets.push(set);
    }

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
          // (the other container of the two: the same shell, in the blue of the other half of its picture)
          if (kind === CONTAINER.blue) for (const p of p0) paintBlue(p.geometry);
          // (how far under its own ground line the model goes: what it was made to have in the earth)
          const own = Math.max(0, -boundsOf(p0).min.y);
          const box = groundParts(p0);
          const p1 = s1 ? pick(s1, true) : null;
          if (p1) {
            // align LOD1 to the same origin as LOD0
            const b1 = new THREE.Box3();
            p1.forEach((p) => { p.geometry.computeBoundingBox(); b1.union(p.geometry.boundingBox!); });
            const c1 = b1.getCenter(new THREE.Vector3());
            p1.forEach((p) => p.geometry.translate(-c1.x, -b1.min.y, -c1.z));
          }
          const instances = byKind.get(kind)!;
          const size = box.getSize(new THREE.Vector3());
          // (and the desert's scanned rocks: coast-kit's Namaqualand boulders and cliffs, progress/map3/kit/hookup.md)
          const isRock = id.startsWith('rock') || id.startsWith('boulder') || id.startsWith('namaqualand') || id.startsWith('mountainside');
          const isFern = id.startsWith('fern') || id.startsWith('dry_branches');
          if (ON_ITS_WHEELS.has(id)) for (const it of instances) it.lean = leanOn(this.world, it, size.x / 2, size.z / 2);
          // SEATED IN THE GROUND (src/world/seat.ts): a stone, a stump and a fallen trunk are laid to the ground under
          // them, let down until all of their foot is in it and sunk by what is their kind's own. ("the tree stumps
          // all around the castle look terrible and dont blend in with the ground at all. Same with some of the
          // boulders around.") What stops a body at each, below, is turned and let down with it.
          const how = seatKind(id), foot = how ? footOf(pointsOf(p0), own) : null;
          if (how && foot) for (const it of instances) it.lean = seat(ground, it, foot, SEAT[how]);
          const set = new LodSet(instances, { cullRadius: Math.max(size.x, size.y, size.z), shadowRadius: 20 }, kind);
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
              const fp = foliagePatch(isFern ? { height: 1, sway: 0.05, flutter: 0.01, translucency: 0.25, sunDir: this.atmo.sunDir, sunColor: this.atmo.sunColor, snow: 'leaf' } : how && foot && !blend ? { snow: 'solid', foot: [groundLine(foot, SEAT[how]), SEAT[how].drift] } : {});
              setLodFade(fp.lod, fadeIn, fadeOut);
              if (blend) this.atmo.register(m, (sh) => { fp.patch(sh); blend.patch(sh); }, `prop+${blend.key}`);
              else this.atmo.register(m, fp.patch, `${isFern ? 'fern' : how ? 'rock' : 'prop'}`);
              return { geometry: p.geometry, material: m as THREE.Material };
            });
          // Full detail up close, the far version (a few hundred triangles) beyond. How soon
          // depends on how big the thing is: a crate can swap at 18 m, a car not before 60.
          const biggest = instances.reduce((a, it) => Math.max(a, it.scale), 0) || 1;
          const swap = THREE.MathUtils.clamp(Math.max(size.x, size.y, size.z) * biggest * 20, 18, 60);
          const fade: [number, number] = [swap, swap + Math.max(4, swap * 0.18)];
          const out: [number, number] = isRock || id === CONTAINER.id ? [330, 350] : isFern ? [58, 70] : [128, 140];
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
            for (const it of instances) {
              if (it.scale * size.y < 0.35) continue;
              // (made solid when somebody is near or a shot passes: src/core/solid-later.ts)
              const y = footY(it);
              physics.later.add({ x: it.x, y, z: it.z }, reach * it.scale, () => {
                const verts = new Float32Array(posAttr.count * 3);
                for (let v = 0; v < posAttr.count; v++) {
                  verts[v * 3] = posAttr.getX(v) * it.scale;
                  verts[v * 3 + 1] = posAttr.getY(v) * it.scale;
                  verts[v * 3 + 2] = posAttr.getZ(v) * it.scale;
                }
                const indices = idxAttr ? new Uint32Array(idxAttr.array) : new Uint32Array(posAttr.count).map((_, i) => i);
                // (a boulder a pickaxe breaks stone off is told by its number: src/sim/gather.ts)
                const no = rockOf(it) ? rockNo.get(it) : undefined;
                return physics.addStaticQuat(physics.R.ColliderDesc.trimesh(verts, indices), 'rock', { x: it.x, y, z: it.z }, turnOf(it), no === undefined ? undefined : new RockRef(no));
              });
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
              const up = how && it.lean ? new THREE.Vector3(0, low, 0).applyQuaternion(turnOf(it)) : null;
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
            stale = true;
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
    const all = [...groups.entries()];
    await Promise.all(all.filter((g) => !waits(g)).map(stand));
    this.rest = new Promise<void>((done) =>
      assets.later(() => {
        this.begun = true;
        void Promise.all(all.filter(waits).map((g) => stand(g).catch((e) => console.error('standing', g[0], e)))).then(() => done());
      }),
    );

    // ---- impostors for the far forest (baked under the real sun + sky)
    this.impostors.bake(renderer, this.atmo, bakeKinds);
    this.impostors.build(scene, this.world.trees, bakeKinds.length);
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
    stale = true;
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
    if (!always && !stale && this.since < 0.5 && cam.distanceToSquared(this.lastAt) < 0.0625 && _turn.angleTo(this.lastTurn) < turned && p.fov === this.lastFov && p.aspect === this.lastAspect) return;
    this.since = 0;
    stale = false;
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
