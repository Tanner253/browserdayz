// RUDNOGORSK'S STONE, TIMBER AND IRON (the kit: timber.ts), put up once when the world is, and drawn as a mesh for each
// stuff in each part of it. The small things of a part go when nobody is near enough to tell them.

import * as THREE from 'three';
import { assets } from '../../core/assets';
import { isRudnik } from '../../sim/rudnogorsk';
import { TOWNS } from '../../sim/towns';
import { SHADOW_FRUSTA, type Atmosphere } from '../atmosphere';
import { shadowOnce } from '../batch-cull';
import { blendPatch } from '../rock-blend';
import type { Terrain } from '../terrain';
import { weathered } from '../weathered';
import { heightAt, type World } from '../worldgen';
import { signPicture } from './signs';
import { rutPaint, street } from './street';
import { aditDark, buildAdit } from './adit';
import { buildHeadframe, buildWaterTower } from './headframe';
import { buildIncline, buildTracks } from './incline';
import { buildMachines } from './machines';
import { buildTerraces } from './terraces';
import { Kit, type Stuff } from './timber';
import { drifts, townBits } from './town-bits';
import { buildBridge, buildTipple, buildTrestle } from './trestle';

/** from how far off a part's small things are drawn (m): past it a board of a deck is less than a dot */
const NEAR = 120;
/** and the adit, all of it: nothing of it is seen but from its door and its shaft's top */
const NEAR_ADIT = 60;
/** each stuff's photographs, its colour over them, and the word its weather goes by (weathering.ts reads wood, iron, roof) */
const LOOK: Record<Exclude<Stuff, 'sign' | 'rut'>, { tex: string; color?: number; /** its picture lightened so many times */ gain?: number; wear: string; metal?: number }> = {
  timber: { tex: 'weathered_planks', color: 0xb09a80, wear: 'timber' },
  plank: { tex: 'weathered_planks', color: 0xd0c3ad, gain: 1.15, wear: 'timber trodden' },
  red: { tex: 'weathered_brown_planks', color: 0xd0644a, gain: 1.7, wear: 'timber' },
  char: { tex: 'weathered_planks', color: 0x37322e, wear: 'timber' },
  steel: { tex: 'metal_plate_02', color: 0xc9c6bc, gain: 2.1, wear: 'iron', metal: 0.2 },
  rust: { tex: 'metal_plate_02', color: 0xc48a63, gain: 2.3, wear: 'iron', metal: 0.2 },
  tin: { tex: 'worn_corrugated_iron', color: 0xd8c4b0, gain: 1.1, wear: 'iron roof', metal: 0.2 },
  rail: { tex: 'metal_plate_02', color: 0x6c625a, wear: 'iron', metal: 0.5 },
  stone: { tex: 'rock_wall_10', color: 0xe6bd9c, gain: 2.4, wear: 'stone' },
  flag: { tex: 'castle_wall_slates', color: 0xcdaa90, wear: 'stone' },
  concrete: { tex: 'dirty_concrete', color: 0xcabdb0, wear: 'concrete' },
  brick: { tex: 'red_brick_03', color: 0xb7a79c, wear: 'brick' },
  bark: { tex: 'pine_bark', color: 0xb8aa9c, gain: 1.7, wear: 'timber' },
  rock: { tex: 'dry_ground_rocks', color: 0xc98f70, gain: 1.1, wear: 'stone' },
  kerb: { tex: 'dirty_concrete', color: 0xf4efe4, gain: 1.9, wear: 'concrete' },
  linen: { tex: 'floral_jacquard', color: 0xe8e2d4, gain: 6, wear: 'cloth' },
  earth: { tex: 'rocky_trail', color: 0xe0b295, wear: '' },
  sand: { tex: 'sandy_gravel_02', color: 0xe0a987, wear: '' },
};

export class RudnikWorks {
  private small: { mesh: THREE.Mesh; box: THREE.Box3; near: number }[] = [];
  /** what stands in for the adit while it is not drawn: the dark in its door and in the shaft's top */
  private shut: THREE.Mesh[] = [];
  /** the shadow of one of its meshes, shown and hidden with it */
  private shade: (mesh: THREE.Mesh, on: boolean) => void = () => {};
  /** how dark it is under ground there (Game.darkBeside) */
  readonly dark = aditDark;

  constructor(world: World, terrain: Terrain, atmo: Atmosphere, group: THREE.Group) {
    const ground = (x: number, z: number) => heightAt(world.heights, x, z), k = new Kit(6120);
    const names = TOWNS.filter(isRudnik).map((t) => `${t.name.toLowerCase()}_`), plots = world.buildings.filter((b) => names.some((n) => b.id.startsWith(n)));
    if (!plots.length) return;
    buildTerraces(k, ground, plots);
    townBits(k, ground);
    street(k, ground);
    drifts(k, ground, plots);
    buildTrestle(k, ground);
    buildTipple(k, ground);
    buildBridge(k, ground);
    buildHeadframe(k, ground);
    buildWaterTower(k, ground);
    buildIncline(k, ground);
    buildTracks(k, ground);
    buildAdit(k);
    buildMachines(k, ground, plots);

    const mats = new Map<Stuff, THREE.Material>();
    const material = (stuff: Stuff) => {
      let m = mats.get(stuff) as THREE.MeshStandardMaterial | undefined;
      if (m) return m;
      if (stuff === 'sign') m = weathered(atmo, new THREE.MeshStandardMaterial({ map: signPicture(), roughness: 0.75, metalness: 0.1 }), 'metal sign');
      else if (stuff === 'rut') m = atmo.register(rutPaint()) as THREE.MeshStandardMaterial;
      else {
        const L = LOOK[stuff], t = assets.pbr(L.tex);
        m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.armMap, aoMap: t.armMap, metalness: L.metal ?? 0, roughness: 1, color: L.color ?? 0xffffff });
        if (L.gain) m.color.multiplyScalar(L.gain);
        if (L.wear) weathered(atmo, m, L.wear);
        else { const b = blendPatch(terrain.heightTex, 'dune'); atmo.register(m, b.patch, b.key); }
      }
      m.name = `rudnik:${stuff}`;
      mats.set(stuff, m);
      return m;
    };
    const all: THREE.Mesh[] = [];
    for (const [key, s] of k.shapes) {
      if (!s.triangles) continue;
      const [part, stuff, fine] = key.split('|'), g = s.made();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, material(stuff as Stuff));
      mesh.name = `rudnik:${key}`;
      mesh.castShadow = stuff !== 'earth' && stuff !== 'sand' && stuff !== 'sign' && stuff !== 'rut';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      all.push(mesh);
      if (part === 'dark') this.shut.push(mesh);
      else if (fine === '1' || part === 'adit') this.small.push({ mesh, box: g.boundingBox!, near: part === 'adit' ? NEAR_ADIT : NEAR });
    }
    this.shade = shadowOnce(all, group, 'rudnik shadows', SHADOW_FRUSTA);
  }

  update(eye: THREE.Vector3) {
    for (const { mesh, box, near } of this.small) {
      const on = box.distanceToPoint(eye) < near;
      if (on !== mesh.visible) this.shade(mesh, (mesh.visible = on));
      if (near === NEAR_ADIT) for (const m of this.shut) if (on === m.visible) this.shade(m, (m.visible = !on));
    }
  }
}
