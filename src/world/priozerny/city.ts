// PRIOZERNY as it is drawn out of doors (2026-12-28): what is not a house of `Buildings`, a prop or a tree. One thing to
// draw for each stuff in each part of the city; what stops a body is made with it, whether it is seen or not. The small
// (a kerb, a rail, a poster) is drawn within NEAR of the part it is in; what makes the outline as far as the houses are.

import * as THREE from 'three';
import { assets } from '../../core/assets';
import { TOUCH } from '../../core/device';
import { BUILDING_FOOTPRINT, heightAt, type World } from '../worldgen';
import { CITY, cityPlots } from '../../sim/priozerny';
import { PRIOZERNY } from '../../sim/priozerny-ground';
import { tallStacks } from '../../sim/ladders';
import type { Atmosphere } from '../atmosphere';
import type { Buildings, MatKey } from '../buildings';
import { weathered } from '../weathered';
import { groundPaint } from './ground-paint';
import { culture } from './culture';
import { cultureInside } from './culture-inside';
import { marksMade } from './marks';
import { type GroundKey, Stock, type Zone, frame } from './mesher';
import { skyline } from './skyline';
import { boilers } from './boilers';
import { chimney, flights, fountain, quay, retaining, shelters, stele } from './stone';
import { doorsteps } from './doorsteps';
import { rubble } from './rubble';
import { crossing, pavements, yards } from './streets';
import { cityYards } from './yard';

/** the parts' middles, how big each is, and how far past its edge the small of it is drawn */
const PART: Record<Zone, [number, number, number]> = { upper: [-1092, -205, 95], lower: [-985, -170, 100], south: [-1030, 25, 115], far: [PRIOZERNY.x, PRIOZERNY.z, 230] };
const NEAR = 260;
/** what lies on the ground: its picture, how many metres it covers, its colour and how much lighter */
const GROUND: Record<GroundKey, [string, number, number, number]> = {
  // (cooler than their pictures, which are of warmer countries' stone)
  pavement: ['asphalt_02', 4, 0xe8e8e8, 1.6], yard: ['asphalt_02', 5, 0xd8d4cc, 1], slabs: ['concrete_tiles_02', 3.2, 0xd6dfee, 1.5], cast_ground: ['cracked_concrete', 3.6, 0xc2cde2, 1.25], rubble: ['concrete_debris', 3, 0xe4e0d8, 1.05],
  velvet: ['floral_jacquard', 0.8, 0xa3231c, 4],
};
/** (those that are laid flat on the ground: the others only have a picture of their own) */
const flat = (k: string) => isGround(k) && k !== 'rubble' && k !== 'velvet';
const isGround = (k: string): k is GroundKey => k in GROUND;

export function buildCity(world: World, atmo: Atmosphere, scene: THREE.Object3D, buildings: Buildings) {
  if (!world.towns?.some((t) => t.town.name === PRIOZERNY.name)) return;
  const H = (x: number, z: number) => heightAt(world.heights, x, z), plots = cityPlots(BUILDING_FOOTPRINT);
  const built = (x: number, z: number) => plots.reduce((d, p) => { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.rot), s = Math.sin(p.rot); return Math.min(d, Math.max(Math.abs(dx * c - dz * s) - p.hw, Math.abs(dx * s + dz * c) - p.hd)); }, 1e9);
  // (the main road, by which nothing is laid: its points near the city)
  const main = world.roads.filter((r) => !r.side).flatMap((r) => { const out: number[][] = []; for (let i = 0; i + 5 < r.points.length; i += 3) if (Math.abs(r.points[i] + 1020) < 160 && Math.abs(r.points[i + 2] + 78) < 50) out.push([r.points[i], r.points[i + 2], r.points[i + 3], r.points[i + 5], r.width / 2]); return out; });
  const road = (x: number, z: number) => (Math.abs(z + 80) > 30 ? 99 : main.reduce((d, [ax, az, bx, bz, w]) => { const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); return Math.min(d, Math.hypot(x - ax - ex * u, z - az - ez * u) - w); }, 99));

  const st = new Stock((k) => (isGround(k) ? GROUND[k][1] : buildings.paintOf(k as Exclude<MatKey, 'glass'>).tile));
  pavements(st, H, built, road);
  yards(st, H, built);
  for (const [k, x, z] of [[0, -1083, -181], [0, -1095, -90], [3, -1005.6, -111], [3, -1003, -152], [4, -978, -128], [1, -1113, -203]] as const) crossing(H, k, x, z);
  quay(st); flights(st, H); retaining(st, H); fountain(st, H); stele(st, H); shelters(st, H); chimney(st, H, tallStacks({ solids: [], towns: world.towns }, H)[0]);
  boilers(st); rubble(st, H); cityYards(st, H); doorsteps(st, H, world);
  const front = CITY.find((b) => b.type === 'culture_front')!;
  const hall = CITY.find((b) => b.type === 'culture_hall')!, F = frame(front.x, front.floor, front.z, front.rot);
  culture(st, F); cultureInside(st, F, frame(hall.x, hall.floor, hall.z, hall.rot));

  const groups = new Map<Zone, THREE.Group>();
  const part = (zone: Zone) => {
    let g = groups.get(zone);
    if (!g) {
      const [x, z, r] = PART[zone], made = (g = new THREE.Group());
      made.name = `priozerny ${zone}`;
      groups.set(zone, made);
      scene.add(made);
      buildings.keepFar((on) => (made.visible = on), x, z, r, zone === 'far' ? Infinity : NEAR);
    }
    return g;
  };
  const paints = new Map<string, THREE.Material>();
  const paint = (k: MatKey | GroundKey) => {
    if (!isGround(k)) return buildings.paintOf(k as Exclude<MatKey, 'glass'>).mat;
    if (!paints.has(k)) {
      const [tex, , color, gain] = GROUND[k], t = assets.pbr(tex, true, true);
      const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, aoMap: t.armMap, roughness: 1, metalness: 0, color, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 });
      m.color.multiplyScalar(gain);
      m.onBeforeRender = () => { for (const p of [t.map, t.normalMap, t.armMap]) assets.want(p); delete (m as { onBeforeRender?: unknown }).onBeforeRender; };
      if (!flat(k)) { m.polygonOffset = false; if (k === 'rubble') weathered(atmo, m, 'concrete'); else atmo.register(m); paints.set(k, m); }
      else { const p = groundPaint(k === 'slabs'); atmo.register(m, p.patch, p.key); paints.set(k, m); }
    }
    return paints.get(k)!;
  };
  for (const { zone, key, l } of st.laid.values()) {
    if (!l.idx.length) continue;
    const g = l.made(), lies = flat(key);
    // (a pavement's normals are the ground's own under it)
    if (lies) g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, paint(key));
    mesh.name = `priozerny ${zone} ${key}`;
    mesh.receiveShadow = true;
    mesh.castShadow = !lies && (zone === 'far' || key === 'planks' || key === 'wall_concrete');
    mesh.matrixAutoUpdate = false;
    if (lies) mesh.renderOrder = -7;
    part(zone).add(mesh);
  }
  skyline(atmo, scene, buildings, world);
  const marked = marksMade(TOUCH ? 1024 : 2048);
  if (marked) {
    const mesh = new THREE.Mesh(marked.geometry, weathered(atmo, marked.material, 'mark'));
    mesh.name = 'priozerny marks';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 1;
    // (drawn as far off as a stain on a house is anything: from the far shore it is not)
    scene.add(mesh);
    buildings.keepFar((on) => (mesh.visible = on), PART.far[0], PART.far[1], PART.far[2], 420);
  }
}
