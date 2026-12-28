// KAMENKA as it is drawn out of doors (2026-12-28): what is not one of its houses (src/world/kamenka/plans.ts), a prop
// (src/sim/kamenka-things.ts) or a tree. One thing to draw for each stuff; what stops a body is made with it.

import * as THREE from 'three';
import { assets } from '../../core/assets';
import { TOUCH } from '../../core/device';
import { KAM, kamToWorld } from '../../sim/kamenka-ground';
import { kamPlot } from '../../sim/kamenka';
import type { Atmosphere } from '../atmosphere';
import type { Buildings, MatKey } from '../buildings';
import { onionDomes } from '../domes';
import { weathered } from '../weathered';
import { heightAt, type World } from '../worldgen';
import { KAM_FLOOR } from '../worldgen/kamenka';
import { washingMade } from './cloth';
import { marksMade } from './marks';
import { Stock, type StreetKey, type Stuff } from './mesher';
import { cobbles, flights, kerbs, masses, pavements, planks } from './street';
import { yards } from './yard';

/** how far the town reaches from its middle */
const REACH = 105;
/** the streets' paints: the picture, how many metres it covers, its colour, how much lighter, whether it lies on the ground */
const PAINT: Record<StreetKey, [string, number, number, number, boolean]> = {
  cobbles: ['cobblestone_floor_08', 3, 0xd8d6d2, 1.15, true], setts: ['floor_pattern_02', 3.4, 0xdedad2, 1.1, true], flags: ['concrete_tiles_02', 3, 0xd9d8d4, 1.3, true],
  stone: ['castle_wall_slates', 3, 0xe6e2da, 1.05, false], kerb: ['dirty_concrete', 1.8, 0xe4e0d8, 1.25, false],
};
const street = (k: Stuff): k is StreetKey => k in PAINT;

export function buildKamenka(world: World, atmo: Atmosphere, scene: THREE.Object3D, buildings: Buildings) {
  if (!world.buildings.some((b) => b.type === 'kam_gate')) return;
  const H = (u: number, v: number) => { const [x, z] = kamToWorld(u, v); return heightAt(world.heights, x, z) - KAM_FLOOR; };
  const st = new Stock((k) => (street(k) ? PAINT[k][1] : buildings.paintOf(k as Exclude<MatKey, 'glass'>).tile));
  cobbles(st, H); kerbs(st, H); pavements(st, H); masses(st); flights(st); planks(st); yards(st, H, world);

  const near = new THREE.Group(), far = new THREE.Group(), made = new Map<string, THREE.Material>();
  near.name = 'kamenka near'; far.name = 'kamenka';
  scene.add(far, near);
  buildings.keepFar((on) => (far.visible = on), KAM.x, KAM.z, REACH);
  buildings.keepFar((on) => (near.visible = on), KAM.x, KAM.z, REACH);
  const paint = (k: Stuff) => {
    if (!street(k)) return buildings.paintOf(k as Exclude<MatKey, 'glass'>).mat;
    if (!made.has(k)) {
      const [tex, , color, gain, lies] = PAINT[k], t = assets.pbr(tex, true, true);
      const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, aoMap: t.armMap, roughness: 1, metalness: 0, color, vertexColors: true, ...(lies ? { polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 } : {}) });
      m.color.multiplyScalar(gain);
      m.onBeforeRender = () => { for (const p of [t.map, t.normalMap, t.armMap]) assets.want(p); delete (m as { onBeforeRender?: unknown }).onBeforeRender; };
      if (lies) atmo.register(m); else weathered(atmo, m, 'concrete');
      made.set(k, m);
    }
    return made.get(k)!;
  };
  for (const { key, near: small, l } of st.laid.values()) {
    if (!l.idx.length) continue;
    const lies = street(key) && PAINT[key][4], mesh = new THREE.Mesh(l.made(), paint(key));
    mesh.name = `kamenka ${key}`;
    mesh.receiveShadow = true;
    mesh.castShadow = !lies && !small;
    mesh.matrixAutoUpdate = false;
    if (lies) mesh.renderOrder = -7;
    (small ? near : far).add(mesh);
  }

  // the stains, papers, signs and cloth of the houses and the yards, one thing to draw (a house is a speck where they go)
  const marked = marksMade(TOUCH ? 1024 : 2048);
  if (marked) {
    const mesh = new THREE.Mesh(marked.geometry, weathered(atmo, marked.material, 'mark'));
    mesh.name = 'kamenka marks';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
    buildings.keepFar((on) => (mesh.visible = on), KAM.x, KAM.z, REACH, 330);
  }

  // the washing: folds of its own, and it throws a shadow (gone where a house is a speck)
  const hung = washingMade();
  if (hung) {
    const map = assets.texture('assets/tex/washing_diff.webp', { srgb: true, whenDrawn: true }), mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
    mat.onBeforeRender = () => { assets.want(map); delete (mat as { onBeforeRender?: unknown }).onBeforeRender; };
    atmo.register(mat);
    const mesh = new THREE.Mesh(hung, mat);
    mesh.name = 'kamenka washing';
    mesh.receiveShadow = mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    buildings.keepFar((on) => (mesh.visible = on), KAM.x, KAM.z, REACH, 260);
  }

  // the church's domes: one over the nave's middle, one on the belfry
  const at = (type: 'kam_nave' | 'kam_belfry', y: number) => { const p = kamPlot(type), [x, z] = kamToWorld(p.u, p.v); return new THREE.Vector3(x, KAM_FLOOR + p.floor + y, z); };
  far.add(onionDomes(atmo, [{ at: at('kam_nave', 7.9), size: 0.72, gilt: false }, { at: at('kam_belfry', 15.6), size: 0.8, gilt: true }]));
}
